/**
 * Playbook Executor for Automated Response Sequences
 * Executes predefined action sequences for common incident types
 */

import { Incident, ResponsePlaybook, PlaybookAction } from "../../drizzle/schema";
import { getPlaybookActions, createResponseActionLog, updateIncident } from "../db";
import { executeAction } from "./rulesEngine";
import { RuleAction } from "./rulesEngine";

export interface PlaybookExecutionResult {
  playbookId: number;
  playbookName: string;
  incidentId: number;
  actionsExecuted: number;
  actionsFailed: number;
  errors: string[];
  executionTime: number;
}

/**
 * Execute a playbook against an incident
 */
export async function executePlaybook(
  playbook: ResponsePlaybook,
  incident: Incident,
  userId: number
): Promise<PlaybookExecutionResult> {
  const startTime = Date.now();
  const result: PlaybookExecutionResult = {
    playbookId: playbook.id,
    playbookName: playbook.name,
    incidentId: incident.id,
    actionsExecuted: 0,
    actionsFailed: 0,
    errors: [],
    executionTime: 0,
  };

  try {
    // Get playbook actions
    const actions = await getPlaybookActions(playbook.id);

    if (actions.length === 0) {
      result.errors.push("No actions defined in playbook");
      result.executionTime = Date.now() - startTime;
      return result;
    }

    // Sort actions by sequence
    actions.sort((a, b) => a.sequence - b.sequence);

    // Execute each action in sequence
    for (const action of actions) {
      try {
        const actionParams = action.actionParams ? JSON.parse(action.actionParams) : {};
        const ruleAction: RuleAction = {
          type: action.actionType as any,
          params: actionParams,
        };

        const actionResult = await executeAction(ruleAction, incident, userId, playbook.id);

        if (actionResult.success) {
          result.actionsExecuted++;
        } else {
          result.actionsFailed++;
          result.errors.push(`Action ${action.actionType} failed: ${actionResult.message}`);
        }
      } catch (error) {
        result.actionsFailed++;
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        result.errors.push(`Action execution error: ${errorMessage}`);
      }
    }

    // Log playbook execution
    await createResponseActionLog({
      incidentId: incident.id,
      playbookId: playbook.id,
      actionType: "playbook_execution",
      actionStatus: result.actionsFailed === 0 ? "success" : "failed",
      actionParams: JSON.stringify({ playbookName: playbook.name }),
      result: JSON.stringify({
        actionsExecuted: result.actionsExecuted,
        actionsFailed: result.actionsFailed,
      }),
      executedBy: userId,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    result.errors.push(`Playbook execution error: ${errorMessage}`);
  }

  result.executionTime = Date.now() - startTime;
  return result;
}

/**
 * Execute playbook by incident type
 */
export async function executePlaybookByIncidentType(
  incidentType: string,
  incident: Incident,
  userId: number,
  playbooks: ResponsePlaybook[]
): Promise<PlaybookExecutionResult[]> {
  const results: PlaybookExecutionResult[] = [];

  // Find playbooks for this incident type
  const matchingPlaybooks = playbooks.filter(
    (p) => p.incidentType === incidentType && p.enabled
  );

  if (matchingPlaybooks.length === 0) {
    console.log(`[Playbook] No playbooks found for incident type: ${incidentType}`);
    return results;
  }

  // Execute each playbook
  for (const playbook of matchingPlaybooks) {
    const result = await executePlaybook(playbook, incident, userId);
    results.push(result);
  }

  return results;
}

/**
 * Get playbook details with actions
 */
export async function getPlaybookDetails(playbookId: number) {
  const { getResponsePlaybookById } = await import("../db");

  const playbook = await getResponsePlaybookById(playbookId);
  if (!playbook) return null;

  const actions = await getPlaybookActions(playbookId);
  actions.sort((a, b) => a.sequence - b.sequence);

  return {
    ...playbook,
    actions,
  };
}
