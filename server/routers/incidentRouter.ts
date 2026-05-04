import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "../_core/trpc";
import {
  createAuditLog,
  createIncident,
  getIncidentById,
  getIncidents,
  updateIncident,
} from "../db"; // Используем функции из вашего db.ts
import { classifyIncidentWithML } from "../automation/mlClassifier";
import { publishIncident } from "../_core/incidentsStream";

const INCIDENT_LABELS = [
  "brute-force",
  "sql-injection",
  "phishing",
  "malware",
  "ddos",
  "privilege-escalation",
  "data-exfiltration",
  "unauthorized-access",
  "port-scanning",
  "vulnerability-exploit",
] as const;

const UserMlClassSchema = z.enum(INCIDENT_LABELS);
const IncidentIdsSchema = z
  .array(z.number().int().positive())
  .min(1, "Select at least one incident");

const IngestLogSchema = z.object({
  sourceIp: z.string().min(1),
  destinationIp: z.string().optional().nullable(),
  eventType: z.string().min(1),
  rawLog: z.string().min(1),
  timestamp: z.string().datetime().optional(),
});

function severityFromPrediction(type: string, confidence: number): "low" | "medium" | "high" | "critical" {
  // Simple, explainable mapping for demo purposes.
  if (type === "ddos" || type === "malware" || type === "data-exfiltration") return "critical";
  if (type === "sql-injection" || type === "privilege-escalation" || type === "vulnerability-exploit") return "high";
  if (confidence >= 0.85) return "high";
  if (confidence >= 0.65) return "medium";
  return "low";
}

export const incidentRouter = router({
  // Метод для получения списка всех инцидентов
  list: publicProcedure.query(async () => {
    try {
      const data = await getIncidents();
      return data;
    } catch (error) {
      console.error("Ошибка при получении инцидентов из БД:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to fetch incidents",
      });
    }
  }),

  /**
   * Analyst feedback loop: save analyst-confirmed incident type label.
   */
  label: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        userMlClass: UserMlClassSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const role = ctx.user?.role;
      if (role !== "analyst" && role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Analyst access required",
        });
      }

      try {
        await updateIncident(input.id, {
          userMlClass: input.userMlClass,
          labeledAt: new Date(),
          labeledBy: ctx.user!.id,
          // If label changes, allow exporting again for retraining.
          labelExportedAt: null as any,
        } as any);

        const updated = await getIncidentById(input.id);
        if (!updated) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Incident not found",
          });
        }

        await createAuditLog({
          action: "incident_labeled",
          entityType: "incident",
          entityId: input.id,
          userId: ctx.user!.id,
          details: `Incident labeled by ${ctx.user!.openId}`,
          newValue: JSON.stringify({
            mlClass: updated.mlClass,
            userMlClass: updated.userMlClass,
          }),
        });

        return updated;
      } catch (error) {
        if (error instanceof TRPCError) throw error;

        console.error("[Incident] Failed to save incident label:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to save incident label",
        });
      }
    }),

  resolveMany: protectedProcedure
    .input(
      z.object({
        ids: IncidentIdsSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const role = ctx.user?.role;
      if (role !== "analyst" && role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Analyst access required",
        });
      }

      try {
        for (const id of input.ids) {
          await updateIncident(id, {
            status: "resolved" as any,
            updatedBy: ctx.user!.id,
          });

          await createAuditLog({
            action: "incident_resolved_bulk",
            entityType: "incident",
            entityId: id,
            userId: ctx.user!.id,
            details: `Resolved in bulk by ${ctx.user!.openId}`,
            newValue: JSON.stringify({ status: "resolved" }),
          });
        }

        return { success: true, count: input.ids.length };
      } catch (error) {
        console.error("[Incident] Failed to bulk resolve incidents:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to resolve selected incidents",
        });
      }
    }),

  exportMany: protectedProcedure
    .input(
      z.object({
        ids: IncidentIdsSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const role = ctx.user?.role;
      if (role !== "analyst" && role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Analyst access required",
        });
      }

      try {
        const exportedAt = new Date();
        for (const id of input.ids) {
          await updateIncident(id, {
            labelExportedAt: exportedAt as any,
            updatedBy: ctx.user!.id,
          } as any);

          await createAuditLog({
            action: "incident_export_marked_bulk",
            entityType: "incident",
            entityId: id,
            userId: ctx.user!.id,
            details: `Marked for export in bulk by ${ctx.user!.openId}`,
            newValue: JSON.stringify({ labelExportedAt: exportedAt.toISOString() }),
          });
        }

        return { success: true, count: input.ids.length };
      } catch (error) {
        console.error("[Incident] Failed to bulk mark incidents exported:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to mark selected incidents exported",
        });
      }
    }),

  /**
   * Real-time ingest endpoint for log simulators / agents:
   * - Accepts a raw log event
   * - Runs ML classification
   * - Writes an incident into MySQL
   * - Publishes it to SSE stream (/api/incidents/stream)
   */
  ingest: publicProcedure
    .input(IngestLogSchema)
    .mutation(async ({ input }) => {
      try {
        const ts = input.timestamp ? new Date(input.timestamp) : new Date();
        const classification = await classifyIncidentWithML(input.rawLog);
        const severity = severityFromPrediction(classification.type, Number(classification.confidence));

        const created = await createIncident({
          timestamp: ts,
          sourceIp: input.sourceIp,
          destinationIp: input.destinationIp ?? null,
          eventType: input.eventType,
          rawLog: input.rawLog,
          mlClass: classification.type as any,
          severity: severity as any,
          confidence: Number(classification.confidence) as any,
          status: "new" as any,
          analystNotes: null,
          responseActions: null,
          isBlocked: false as any,
          escalationLevel: 0,
          escalatedAt: null,
          createdBy: null,
          updatedBy: null,
        } as any);

        publishIncident(created);

        return created;
      } catch (error) {
        console.error("[Incident] ingest failed:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to ingest log",
        });
      }
    }),
});
