/**
 * Rules Engine for Automated Incident Response
 * Evaluates conditions and executes automated actions based on incident attributes
 */

import { Incident, ResponseRule } from "../../drizzle/schema";
import { blockIp, createResponseActionLog, updateIncident } from "../db";
import { notifyAnalysts } from "./notificationService";

export interface RuleCondition {
  incidentTypes?: string[];
  minSeverity?: "low" | "medium" | "high" | "critical";
  maxSeverity?: "low" | "medium" | "high" | "critical";
  sourceIpPattern?: string;
  minConfidence?: number;
}

export interface RuleAction {
  type: "block_ip" | "notify" | "escalate" | "update_status" | "create_ticket";
  params: Record<string, any>;
}

export interface RuleEvaluationResult {
  matched: boolean;
  rule: ResponseRule | null;
  actionsExecuted: string[];
  errors: string[];
}

/**
 * Evaluate if an incident matches a rule's conditions
 */
export function evaluateRuleCondition(incident: Incident, conditions: RuleCondition): boolean {
  // Check incident types
  if (conditions.incidentTypes && conditions.incidentTypes.length > 0) {
    if (!conditions.incidentTypes.includes(incident.mlClass)) {
      return false;
    }
  }

  // Check severity range
  const severityOrder = { low: 0, medium: 1, high: 2, critical: 3 };
  const incidentSeverityLevel = severityOrder[incident.severity];

  if (conditions.minSeverity) {
    const minLevel = severityOrder[conditions.minSeverity];
    if (incidentSeverityLevel < minLevel) {
      return false;
    }
  }

  if (conditions.maxSeverity) {
    const maxLevel = severityOrder[conditions.maxSeverity];
    if (incidentSeverityLevel > maxLevel) {
      return false;
    }
  }

  // Check confidence threshold
  if (conditions.minConfidence) {
    if (Number(incident.confidence) < conditions.minConfidence) {
      return false;
    }
  }

  // Check source IP pattern (simple regex matching)
  if (conditions.sourceIpPattern) {
    const pattern = new RegExp(conditions.sourceIpPattern);
    if (!pattern.test(incident.sourceIp)) {
      return false;
    }
  }

  return true;
}

/**
 * Execute a single action from a rule
 */
export async function executeAction(
  action: RuleAction,
  incident: Incident,
  userId: number,
  ruleId: number
): Promise<{ success: boolean; message: string }> {
  try {
    switch (action.type) {
      case "block_ip": {
        const reason = action.params.reason || `Auto-blocked by rule ${ruleId}`;
        const severity = action.params.severity || incident.severity;
        
        await blockIp({
          ipAddress: incident.sourceIp,
          reason,
          severity: severity as any,
          incidentId: incident.id,
          blockedBy: userId,
          notes: `Automatically blocked by rule: ${action.params.description || reason}`,
        });

        await createResponseActionLog({
          incidentId: incident.id,
          ruleId,
          actionType: "block_ip",
          actionStatus: "success",
          actionParams: JSON.stringify(action.params),
          result: JSON.stringify({ ipAddress: incident.sourceIp, blocked: true }),
          executedBy: userId,
        });

        return { success: true, message: `IP ${incident.sourceIp} blocked successfully` };
      }

      case "notify": {
        const recipients = action.params.recipients || [];
        const notificationType = action.params.notificationType || "critical_incident";
        
        await notifyAnalysts(
          recipients,
          incident,
          notificationType,
          action.params.message || `Critical incident detected: ${incident.mlClass}`
        );

        await createResponseActionLog({
          incidentId: incident.id,
          ruleId,
          actionType: "notify",
          actionStatus: "success",
          actionParams: JSON.stringify(action.params),
          result: JSON.stringify({ notified: recipients.length }),
          executedBy: userId,
        });

        return { success: true, message: `Notification sent to ${recipients.length} analysts` };
      }

      case "escalate": {
        const escalationLevel = (action.params.level || 1) as number;
        
        await updateIncident(incident.id, {
          escalationLevel: Math.min(escalationLevel, 5),
          escalatedAt: new Date(),
        });

        await createResponseActionLog({
          incidentId: incident.id,
          ruleId,
          actionType: "escalate",
          actionStatus: "success",
          actionParams: JSON.stringify(action.params),
          result: JSON.stringify({ escalationLevel }),
          executedBy: userId,
        });

        return { success: true, message: `Incident escalated to level ${escalationLevel}` };
      }

      case "update_status": {
        const newStatus = action.params.status || "investigating";
        
        await updateIncident(incident.id, {
          status: newStatus as any,
        });

        await createResponseActionLog({
          incidentId: incident.id,
          ruleId,
          actionType: "update_status",
          actionStatus: "success",
          actionParams: JSON.stringify(action.params),
          result: JSON.stringify({ status: newStatus }),
          executedBy: userId,
        });

        return { success: true, message: `Incident status updated to ${newStatus}` };
      }

      default:
        return { success: false, message: `Unknown action type: ${action.type}` };
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    
    await createResponseActionLog({
      incidentId: incident.id,
      ruleId,
      actionType: action.type,
      actionStatus: "failed",
      actionParams: JSON.stringify(action.params),
      errorMessage,
      executedBy: userId,
    });

    return { success: false, message: `Action failed: ${errorMessage}` };
  }
}

/**
 * Evaluate and execute a rule against an incident
 */
export async function evaluateAndExecuteRule(
  rule: ResponseRule,
  incident: Incident,
  userId: number
): Promise<RuleEvaluationResult> {
  const result: RuleEvaluationResult = {
    matched: false,
    rule,
    actionsExecuted: [],
    errors: [],
  };

  try {
    // Parse rule conditions
    const conditions = JSON.parse(rule.conditions) as RuleCondition;

    // Evaluate conditions
    if (!evaluateRuleCondition(incident, conditions)) {
      return result;
    }

    result.matched = true;

    // Parse and execute actions
    const actions = JSON.parse(rule.actions) as RuleAction[];

    for (const action of actions) {
      const actionResult = await executeAction(action, incident, userId, rule.id);
      
      if (actionResult.success) {
        result.actionsExecuted.push(action.type);
      } else {
        result.errors.push(actionResult.message);
      }
    }

    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    result.errors.push(`Rule evaluation error: ${errorMessage}`);
    return result;
  }
}

/**
 * Evaluate all enabled rules against an incident
 */
export async function evaluateAllRules(
  rules: ResponseRule[],
  incident: Incident,
  userId: number
): Promise<RuleEvaluationResult[]> {
  const results: RuleEvaluationResult[] = [];

  // Sort rules by priority (higher priority first)
  const sortedRules = [...rules].sort((a, b) => (b.priority || 0) - (a.priority || 0));

  for (const rule of sortedRules) {
    if (!rule.enabled) continue;

    const result = await evaluateAndExecuteRule(rule, incident, userId);
    results.push(result);

    // Stop processing if a rule matched and has stopOnMatch flag
    if (result.matched && result.errors.length === 0) {
      // Continue to next rule by default (can be configured)
    }
  }

  return results;
}
