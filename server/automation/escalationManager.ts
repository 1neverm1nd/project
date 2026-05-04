/**
 * Escalation Manager for Time-Based Incident Escalation
 * Automatically escalates unresolved high-severity incidents
 */

import { Incident, EscalationPolicy } from "../../drizzle/schema";
import { getIncidents, updateIncident } from "../db";
import { notifyEscalation } from "./notificationService";

export interface EscalationLevel {
  minutes: number;
  action: "notify_manager" | "page_oncall" | "create_ticket" | "escalate_severity";
  recipients?: number[];
  message?: string;
}

/**
 * Check if incident should be escalated based on policy
 */
export function shouldEscalate(
  incident: Incident,
  policy: EscalationPolicy,
  currentTime: Date
): { shouldEscalate: boolean; nextLevel?: EscalationLevel } {
  try {
    const conditions = JSON.parse(policy.conditions);
    const escalationLevels = JSON.parse(policy.escalationLevels) as EscalationLevel[];

    // Check if incident matches policy conditions
    if (conditions.minSeverity) {
      const severityOrder: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };
      const incidentLevel = severityOrder[incident.severity];
      const minLevel = severityOrder[conditions.minSeverity as string];

      if (incidentLevel < minLevel) {
        return { shouldEscalate: false };
      }
    }

    if (conditions.incidentTypes && !conditions.incidentTypes.includes(incident.mlClass)) {
      return { shouldEscalate: false };
    }

    // Check if incident is in a state that should be escalated
    if (incident.status === "resolved" || incident.status === "false_positive") {
      return { shouldEscalate: false };
    }

    // Calculate time since incident creation
    const incidentAge = currentTime.getTime() - incident.timestamp.getTime();
    const incidentAgeMinutes = Math.floor(incidentAge / (1000 * 60));

    // Find the next escalation level
    const sortedLevels = [...escalationLevels].sort((a, b) => a.minutes - b.minutes);

    for (let i = 0; i < sortedLevels.length; i++) {
      const level = sortedLevels[i];
      if (incidentAgeMinutes >= level.minutes && incident.escalationLevel < i) {
        return { shouldEscalate: true, nextLevel: level };
      }
    }

    return { shouldEscalate: false };
  } catch (error) {
    console.error("[Escalation] Error checking escalation conditions:", error);
    return { shouldEscalate: false };
  }
}

/**
 * Execute escalation action
 */
export async function executeEscalationAction(
  incident: Incident,
  level: EscalationLevel,
  userId: number
): Promise<boolean> {
  try {
    const newEscalationLevel = (incident.escalationLevel || 0) + 1;

    switch (level.action) {
      case "notify_manager": {
        if (level.recipients && level.recipients.length > 0) {
          await notifyEscalation(
            incident,
            newEscalationLevel,
            level.recipients,
            "en"
          );
        }
        break;
      }

      case "page_oncall": {
        // TODO: Integrate with on-call management system (PagerDuty, Opsgenie, etc.)
        console.log(`[Escalation] Paging on-call for incident ${incident.id}`);
        break;
      }

      case "create_ticket": {
        // TODO: Integrate with ticket system (Jira, ServiceNow, etc.)
        console.log(`[Escalation] Creating ticket for incident ${incident.id}`);
        break;
      }

      case "escalate_severity": {
        // Escalate incident severity
        const severityOrder: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };
        const severityLevels = ["low", "medium", "high", "critical"];
        const currentLevel = severityOrder[incident.severity];
        const newSeverity = severityLevels[Math.min(currentLevel + 1, 3)] as any;

        await updateIncident(incident.id, {
          severity: newSeverity,
          escalationLevel: newEscalationLevel,
          escalatedAt: new Date(),
        });
        break;
      }
    }

    // Update escalation level
    await updateIncident(incident.id, {
      escalationLevel: newEscalationLevel,
      escalatedAt: new Date(),
    });

    return true;
  } catch (error) {
    console.error("[Escalation] Error executing escalation action:", error);
    return false;
  }
}

/**
 * Process escalations for all incidents
 */
export async function processEscalations(
  policies: EscalationPolicy[],
  userId: number
): Promise<{ escalated: number; errors: number }> {
  const results = { escalated: 0, errors: 0 };
  const currentTime = new Date();

  try {
    // Get all non-resolved incidents
    const incidents = await getIncidents({
      status: "new",
      limit: 1000,
    });

    const investigatingIncidents = await getIncidents({
      status: "investigating",
      limit: 1000,
    });

    const allIncidents = [...incidents, ...investigatingIncidents];

    for (const incident of allIncidents) {
      try {
        // Check against all policies
        for (const policy of policies) {
          if (!policy.enabled) continue;

          const escalationCheck = shouldEscalate(incident, policy, currentTime);

          if (escalationCheck.shouldEscalate && escalationCheck.nextLevel) {
            const success = await executeEscalationAction(
              incident,
              escalationCheck.nextLevel,
              userId
            );

            if (success) {
              results.escalated++;
            } else {
              results.errors++;
            }
          }
        }
      } catch (error) {
        console.error(`[Escalation] Error processing incident ${incident.id}:`, error);
        results.errors++;
      }
    }
  } catch (error) {
    console.error("[Escalation] Error processing escalations:", error);
  }

  return results;
}

/**
 * Get escalation status for incident
 */
export function getEscalationStatus(incident: Incident): {
  level: number;
  isEscalated: boolean;
  timeSinceEscalation?: number;
} {
  const status = {
    level: incident.escalationLevel || 0,
    isEscalated: (incident.escalationLevel || 0) > 0,
    timeSinceEscalation: undefined as number | undefined,
  };

  if (incident.escalatedAt) {
    status.timeSinceEscalation = Date.now() - incident.escalatedAt.getTime();
  }

  return status;
}
