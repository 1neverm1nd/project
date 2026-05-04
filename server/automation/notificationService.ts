/**
 * Notification Service for Incident Alerts
 * Handles email and in-app notifications to security analysts
 */

import { Incident } from "../../drizzle/schema";
import {
  createNotification,
  getNotificationTemplates,
  getUserNotificationPreferences,
  getUserById,
} from "../db";
import { notifyOwner } from "../_core/notification";

export interface NotificationPayload {
  recipientId: number;
  incidentId: number;
  notificationType: "critical_incident" | "status_change" | "escalation" | "rule_triggered";
  channel: "email" | "in_app";
  language?: string;
}

/**
 * Render notification template with incident data
 */
export function renderTemplate(template: string, incident: Incident, data?: Record<string, any>): string {
  let rendered = template;

  // Replace incident placeholders
  rendered = rendered.replace(/{{incidentType}}/g, incident.mlClass);
  rendered = rendered.replace(/{{severity}}/g, incident.severity.toUpperCase());
  rendered = rendered.replace(/{{sourceIp}}/g, incident.sourceIp);
  rendered = rendered.replace(/{{destinationIp}}/g, incident.destinationIp || "N/A");
  rendered = rendered.replace(/{{confidence}}/g, `${(Number(incident.confidence) * 100).toFixed(1)}%`);
  rendered = rendered.replace(/{{timestamp}}/g, incident.timestamp.toISOString());
  rendered = rendered.replace(/{{status}}/g, incident.status);
  rendered = rendered.replace(/{{eventType}}/g, incident.eventType);

  // Replace custom data placeholders
  if (data) {
    Object.entries(data).forEach(([key, value]) => {
      const placeholder = new RegExp(`{{${key}}}`, "g");
      rendered = rendered.replace(placeholder, String(value));
    });
  }

  return rendered;
}

/**
 * Send notification to a single analyst
 */
export async function sendNotificationToAnalyst(
  recipientId: number,
  incident: Incident,
  notificationType: string,
  subject: string,
  content: string,
  channel: "email" | "in_app" = "email"
): Promise<boolean> {
  try {
    // Get user preferences
    const preferences = await getUserNotificationPreferences(recipientId);
    const user = await getUserById(recipientId);

    if (!user) {
      console.warn(`[Notification] User ${recipientId} not found`);
      return false;
    }

    // Check if user has notifications enabled for this channel
    if (channel === "email" && !preferences?.emailNotifications) {
      console.log(`[Notification] Email notifications disabled for user ${recipientId}`);
      return false;
    }

    if (channel === "in_app" && !preferences?.inAppNotifications) {
      console.log(`[Notification] In-app notifications disabled for user ${recipientId}`);
      return false;
    }

    // Check severity-based preferences
    const severityKey = `notifyOn${incident.severity.charAt(0).toUpperCase()}${incident.severity.slice(1)}`;
    if (preferences && !preferences[severityKey as keyof typeof preferences]) {
      console.log(`[Notification] Notifications disabled for ${incident.severity} severity for user ${recipientId}`);
      return false;
    }

    // Check quiet hours
    if (preferences?.quietHoursEnabled && preferences.quietHoursStart && preferences.quietHoursEnd) {
      const now = new Date();
      const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      if (currentTime >= preferences.quietHoursStart && currentTime <= preferences.quietHoursEnd) {
        console.log(`[Notification] Quiet hours active for user ${recipientId}`);
        // Still create notification but mark as pending for later delivery
      }
    }

    // Create notification record
    const notification = await createNotification({
      recipientId,
      incidentId: incident.id,
      notificationType: notificationType as any,
      channel,
      subject,
      content,
      status: "pending",
    });

    // For email notifications, send immediately
    if (channel === "email" && user.email) {
      try {
        // TODO: Integrate with email service (SendGrid, AWS SES, etc.)
        // For now, notify owner as fallback
        await notifyOwner({
          title: `[${incident.severity.toUpperCase()}] ${subject}`,
          content: `Incident: ${incident.mlClass}\nSeverity: ${incident.severity}\nIP: ${incident.sourceIp}\n\n${content}`,
        });

        // Update notification status
        await updateNotificationStatus(notification.id, "sent");
      } catch (error) {
        console.error(`[Notification] Failed to send email to ${user.email}:`, error);
        await updateNotificationStatus(notification.id, "failed", error instanceof Error ? error.message : "Unknown error");
        return false;
      }
    }

    return true;
  } catch (error) {
    console.error(`[Notification] Error sending notification to user ${recipientId}:`, error);
    return false;
  }
}

/**
 * Send notifications to multiple analysts
 */
export async function notifyAnalysts(
  recipientIds: number[],
  incident: Incident,
  notificationType: string,
  message: string,
  language: string = "en"
): Promise<{ sent: number; failed: number }> {
  const results = { sent: 0, failed: 0 };

  // Get notification template
  const template = await getNotificationTemplates(notificationType, language);

  if (!template) {
    console.warn(`[Notification] Template not found for ${notificationType} in ${language}`);
    // Use default template
    const subject = `[${incident.severity.toUpperCase()}] ${incident.mlClass} Incident`;
    const content = message;

    for (const recipientId of recipientIds) {
      const success = await sendNotificationToAnalyst(recipientId, incident, notificationType, subject, content);
      if (success) results.sent++;
      else results.failed++;
    }

    return results;
  }

  // Render template with incident data
  const subject = renderTemplate(template.subject, incident);
  const content = renderTemplate(template.bodyTemplate, incident, { message });

  // Send to all recipients
  for (const recipientId of recipientIds) {
    const success = await sendNotificationToAnalyst(recipientId, incident, notificationType, subject, content);
    if (success) results.sent++;
    else results.failed++;
  }

  return results;
}

/**
 * Update notification status
 */
export async function updateNotificationStatus(
  notificationId: number,
  status: "pending" | "sent" | "failed" | "read",
  failureReason?: string
): Promise<void> {
  const { updateNotification } = await import("../db");

  const updateData: any = {
    status,
  };

  if (status === "sent") {
    updateData.sentAt = new Date();
  } else if (status === "read") {
    updateData.readAt = new Date();
  } else if (status === "failed" && failureReason) {
    updateData.failureReason = failureReason;
  }

  await updateNotification(notificationId, updateData);
}

/**
 * Send critical incident alert to all analysts
 */
export async function alertCriticalIncident(
  incident: Incident,
  analystIds: number[],
  language: string = "en"
): Promise<void> {
  console.log(`[Notification] Alerting ${analystIds.length} analysts about critical incident ${incident.id}`);

  await notifyAnalysts(
    analystIds,
    incident,
    "critical_incident",
    `Critical security incident detected: ${incident.mlClass} from ${incident.sourceIp}`,
    language
  );
}

/**
 * Send escalation notification
 */
export async function notifyEscalation(
  incident: Incident,
  escalationLevel: number,
  managerIds: number[],
  language: string = "en"
): Promise<void> {
  console.log(`[Notification] Escalating incident ${incident.id} to level ${escalationLevel}`);

  await notifyAnalysts(
    managerIds,
    incident,
    "escalation",
    `Incident ${incident.id} escalated to level ${escalationLevel}. Unresolved for extended period.`,
    language
  );
}

/**
 * Send status change notification
 */
export async function notifyStatusChange(
  incident: Incident,
  oldStatus: string,
  newStatus: string,
  analystIds: number[],
  language: string = "en"
): Promise<void> {
  console.log(`[Notification] Notifying status change for incident ${incident.id}: ${oldStatus} -> ${newStatus}`);

  await notifyAnalysts(
    analystIds,
    incident,
    "status_change",
    `Incident status changed from ${oldStatus} to ${newStatus}`,
    language
  );
}
