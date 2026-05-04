/**
 * tRPC Router for Automation Features
 * Handles rules, playbooks, notifications, and escalation management
 */

import { router, protectedProcedure } from "../_core/trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  createResponseRule,
  getResponseRules,
  getResponseRuleById,
  updateResponseRule,
  deleteResponseRule,
  createResponsePlaybook,
  getResponsePlaybooks,
  getResponsePlaybookById,
  updateResponsePlaybook,
  deleteResponsePlaybook,
  createPlaybookAction,
  getPlaybookActions,
  deletePlaybookAction,
  getNotifications,
  getUserNotificationPreferences,
  updateUserNotificationPreferences,
  createUserNotificationPreference,
  getEscalationPolicies,
  createEscalationPolicy,
  updateEscalationPolicy,
  getIncidentById,
  getResponseActionLogs,
} from "../db";
import { evaluateAllRules } from "../automation/rulesEngine";
import { executePlaybook, getPlaybookDetails } from "../automation/playbookExecutor";
import { processEscalations } from "../automation/escalationManager";
import { ENV } from "../_core/env";

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const CreateRuleSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  enabled: z.boolean().default(true),
  conditions: z.record(z.string(), z.any()),
  actions: z.array(z.object({
    type: z.enum(["block_ip", "notify", "escalate", "update_status", "create_ticket"]),
    params: z.record(z.string(), z.any()),
  })),
  priority: z.number().default(0),
});

const UpdateRuleSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  enabled: z.boolean().optional(),
  conditions: z.record(z.string(), z.any()).optional(),
  actions: z.array(z.any()).optional(),
  priority: z.number().optional(),
});

const CreatePlaybookSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  incidentType: z.string().min(1),
  enabled: z.boolean().default(true),
});

const CreatePlaybookActionSchema = z.object({
  playbookId: z.number(),
  sequence: z.number(),
  actionType: z.string(),
  actionParams: z.record(z.string(), z.any()).optional(),
  description: z.string().optional(),
});

const NotificationPreferencesSchema = z.object({
  emailNotifications: z.boolean().optional(),
  inAppNotifications: z.boolean().optional(),
  notifyOnCritical: z.boolean().optional(),
  notifyOnHigh: z.boolean().optional(),
  notifyOnMedium: z.boolean().optional(),
  notifyOnStatusChange: z.boolean().optional(),
  notifyOnEscalation: z.boolean().optional(),
  quietHoursEnabled: z.boolean().optional(),
  quietHoursStart: z.string().optional(),
  quietHoursEnd: z.string().optional(),
});

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function requireAdmin(role?: string) {
  // In local/dev environments we relax admin checks to speed up testing.
  if (!ENV.isProduction) return;

  if (role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Admin access required",
    });
  }
}

function requireAnalyst(role?: string) {
  if (role !== "analyst" && role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Analyst access required",
    });
  }
}

// ============================================================================
// RESPONSE RULES ROUTER
// ============================================================================

const rulesRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    requireAdmin(ctx.user?.role);
    return await getResponseRules(false);
  }),

  getById: protectedProcedure.input(z.number()).query(async ({ ctx, input }) => {
    requireAdmin(ctx.user?.role);
    const rule = await getResponseRuleById(input);
    if (!rule) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Rule not found" });
    }
    return rule;
  }),

  create: protectedProcedure.input(CreateRuleSchema).mutation(async ({ ctx, input }) => {
    requireAdmin(ctx.user?.role);

    try {
      const rule = await createResponseRule({
        name: input.name,
        description: input.description,
        enabled: input.enabled,
        conditions: JSON.stringify(input.conditions, null, 2),
        actions: JSON.stringify(input.actions, null, 2),
        priority: input.priority,
        createdBy: ctx.user!.id,
      });

      return rule;
    } catch (error) {
      console.error("[Rules] Error creating rule:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create rule",
      });
    }
  }),

  update: protectedProcedure
    .input(z.object({ id: z.number(), data: UpdateRuleSchema }))
    .mutation(async ({ ctx, input }) => {
      requireAdmin(ctx.user?.role);

      try {
        const updateData: any = { ...input.data, updatedBy: ctx.user!.id };
        
        if (input.data.conditions) {
          updateData.conditions = JSON.stringify(input.data.conditions, null, 2);
        }
        if (input.data.actions) {
          updateData.actions = JSON.stringify(input.data.actions, null, 2);
        }

        await updateResponseRule(input.id, updateData);
        return await getResponseRuleById(input.id);
      } catch (error) {
        console.error("[Rules] Error updating rule:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update rule",
        });
      }
    }),

  delete: protectedProcedure.input(z.number()).mutation(async ({ ctx, input }) => {
    requireAdmin(ctx.user?.role);

    try {
      await deleteResponseRule(input);
      return { success: true };
    } catch (error) {
      console.error("[Rules] Error deleting rule:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to delete rule",
      });
    }
  }),

  testRule: protectedProcedure
    .input(z.object({ ruleId: z.number(), incidentId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      requireAnalyst(ctx.user?.role);

      try {
        const rule = await getResponseRuleById(input.ruleId);
        if (!rule) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Rule not found" });
        }

        const incident = await getIncidentById(input.incidentId);
        if (!incident) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Incident not found" });
        }

        const results = await evaluateAllRules([rule], incident, ctx.user!.id);
        return results[0];
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        console.error("[Rules] Error testing rule:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to test rule",
        });
      }
    }),
});

// ============================================================================
// RESPONSE PLAYBOOKS ROUTER
// ============================================================================

const playbooksRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    requireAnalyst(ctx.user?.role);
    return await getResponsePlaybooks(false);
  }),

  getById: protectedProcedure.input(z.number()).query(async ({ ctx, input }) => {
    requireAnalyst(ctx.user?.role);
    return await getPlaybookDetails(input);
  }),

  create: protectedProcedure.input(CreatePlaybookSchema).mutation(async ({ ctx, input }) => {
    requireAdmin(ctx.user?.role);

    try {
      const playbook = await createResponsePlaybook({
        name: input.name,
        description: input.description,
        incidentType: input.incidentType,
        enabled: input.enabled,
        createdBy: ctx.user!.id,
      });

      return playbook;
    } catch (error) {
      console.error("[Playbooks] Error creating playbook:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create playbook",
      });
    }
  }),

  update: protectedProcedure
    .input(z.object({
      id: z.number(),
      data: z.object({
        name: z.string().optional(),
        description: z.string().optional(),
        enabled: z.boolean().optional(),
      }),
    }))
    .mutation(async ({ ctx, input }) => {
      requireAdmin(ctx.user?.role);

      try {
        await updateResponsePlaybook(input.id, { ...input.data, updatedBy: ctx.user!.id });
        return await getPlaybookDetails(input.id);
      } catch (error) {
        console.error("[Playbooks] Error updating playbook:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update playbook",
        });
      }
    }),

  delete: protectedProcedure.input(z.number()).mutation(async ({ ctx, input }) => {
    requireAdmin(ctx.user?.role);

    try {
      await deleteResponsePlaybook(input);
      return { success: true };
    } catch (error) {
      console.error("[Playbooks] Error deleting playbook:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to delete playbook",
      });
    }
  }),

  execute: protectedProcedure
    .input(z.object({ playbookId: z.number(), incidentId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      requireAnalyst(ctx.user?.role);

      try {
        const playbook = await getResponsePlaybookById(input.playbookId);
        if (!playbook) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Playbook not found" });
        }

        const incident = await getIncidentById(input.incidentId);
        if (!incident) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Incident not found" });
        }

        const result = await executePlaybook(playbook, incident, ctx.user!.id);
        return result;
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        console.error("[Playbooks] Error executing playbook:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to execute playbook",
        });
      }
    }),

  addAction: protectedProcedure
    .input(CreatePlaybookActionSchema)
    .mutation(async ({ ctx, input }) => {
      requireAdmin(ctx.user?.role);

      try {
      const action = await createPlaybookAction({
        playbookId: input.playbookId,
        sequence: input.sequence,
        actionType: input.actionType,
        actionParams: input.actionParams ? JSON.stringify(input.actionParams, null, 2) : null,
        description: input.description,
      });

        return action;
      } catch (error) {
        console.error("[Playbooks] Error adding action:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to add action",
        });
      }
    }),

  removeAction: protectedProcedure.input(z.number()).mutation(async ({ ctx, input }) => {
    requireAdmin(ctx.user?.role);

    try {
      await deletePlaybookAction(input);
      return { success: true };
    } catch (error) {
      console.error("[Playbooks] Error removing action:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to remove action",
      });
    }
  }),
});

// ============================================================================
// NOTIFICATIONS ROUTER
// ============================================================================

const notificationsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return await getNotifications(ctx.user!.id, 50);
  }),

  getPreferences: protectedProcedure.query(async ({ ctx }) => {
    let prefs = await getUserNotificationPreferences(ctx.user!.id);

    if (!prefs) {
      // Create default preferences
      const defaultPrefs = {
        userId: ctx.user!.id,
        emailNotifications: true,
        inAppNotifications: true,
        notifyOnCritical: true,
        notifyOnHigh: true,
        notifyOnMedium: false,
        notifyOnStatusChange: true,
        notifyOnEscalation: true,
        quietHoursEnabled: false,
      } as any as any;
      prefs = (await createUserNotificationPreference(defaultPrefs)) as any;
    }

    return prefs || null;
  }),

  updatePreferences: protectedProcedure
    .input(NotificationPreferencesSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const updateData = { ...input } as any;
        await updateUserNotificationPreferences(ctx.user!.id, updateData);
        return await getUserNotificationPreferences(ctx.user!.id) || null;
      } catch (error) {
        console.error("[Notifications] Error updating preferences:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update preferences",
        });
      }
    }),
});

// ============================================================================
// ESCALATION ROUTER
// ============================================================================

const escalationRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    requireAdmin(ctx.user?.role);
    return await getEscalationPolicies(false);
  }),

  create: protectedProcedure
    .input(z.object({
      name: z.string(),
      description: z.string().optional(),
      conditions: z.record(z.string(), z.any()),
      escalationLevels: z.array(z.object({
        minutes: z.number(),
        action: z.string(),
        recipients: z.array(z.number()).optional(),
      })),
    }))
    .mutation(async ({ ctx, input }) => {
      requireAdmin(ctx.user?.role);

      try {
        const policy = await createEscalationPolicy({
          name: input.name,
          description: input.description,
          enabled: true,
          conditions: JSON.stringify(input.conditions, null, 2),
          escalationLevels: JSON.stringify(input.escalationLevels, null, 2),
          createdBy: ctx.user!.id,
        });

        return policy;
      } catch (error) {
        console.error("[Escalation] Error creating policy:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create escalation policy",
        });
      }
    }),

  processEscalations: protectedProcedure.mutation(async ({ ctx }) => {
    requireAdmin(ctx.user?.role);

    try {
      const policies = await getEscalationPolicies(true);
      const result = await processEscalations(policies as any, ctx.user!.id);
      return result;
    } catch (error) {
      console.error("[Escalation] Error processing escalations:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to process escalations",
      });
    }
  }),
});

// ============================================================================
// RESPONSE ACTION LOGS ROUTER
// ============================================================================

const actionLogsRouter = router({
  getByIncident: protectedProcedure.input(z.number()).query(async ({ ctx, input }) => {
    requireAnalyst(ctx.user?.role);
    return await getResponseActionLogs(input);
  }),
});

// ============================================================================
// MAIN AUTOMATION ROUTER
// ============================================================================

export const automationRouter = router({
  rules: rulesRouter,
  playbooks: playbooksRouter,
  notifications: notificationsRouter,
  escalation: escalationRouter,
  actionLogs: actionLogsRouter,
});
