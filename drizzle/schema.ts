import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, decimal, boolean } from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin", "analyst"]).default("analyst").notNull(),
  language: varchar("language", { length: 10 }).default("en").notNull(), // User's preferred language
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Incidents table - stores security incidents detected and classified by the ML model
 */
export const incidents = mysqlTable("incidents", {
  id: int("id").autoincrement().primaryKey(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  sourceIp: varchar("sourceIp", { length: 45 }).notNull(), // Support IPv4 and IPv6
  destinationIp: varchar("destinationIp", { length: 45 }),
  eventType: text("eventType").notNull(), // Original event description
  rawLog: text("rawLog").notNull(), // Full raw log entry
  mlClass: varchar("mlClass", { length: 64 }).notNull(), // ML-predicted incident type
  // Analyst-confirmed label (feedback loop). When null, the ML prediction is used.
  userMlClass: varchar("userMlClass", { length: 64 }),
  labeledAt: timestamp("labeledAt"),
  labeledBy: int("labeledBy"),
  // Marks whether this label was already exported for ML retraining.
  labelExportedAt: timestamp("labelExportedAt"),
  severity: mysqlEnum("severity", ["low", "medium", "high", "critical"]).notNull(),
  confidence: decimal("confidence", { precision: 5, scale: 4 }).notNull(), // 0.0000 to 1.0000
  status: mysqlEnum("status", ["new", "investigating", "resolved", "false_positive"]).default("new").notNull(),
  analystNotes: text("analystNotes"),
  responseActions: text("responseActions"), // JSON array of actions taken
  isBlocked: boolean("isBlocked").default(false).notNull(),
  escalationLevel: int("escalationLevel").default(0).notNull(), // Current escalation level
  escalatedAt: timestamp("escalatedAt"), // When escalation occurred
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  createdBy: int("createdBy"), // User ID who created/reported
  updatedBy: int("updatedBy"), // User ID who last updated
});

export type Incident = typeof incidents.$inferSelect;
export type InsertIncident = typeof incidents.$inferInsert;

/**
 * Blocked IPs table - stores IP addresses that have been automatically or manually blocked
 */
export const blockedIps = mysqlTable("blockedIps", {
  id: int("id").autoincrement().primaryKey(),
  ipAddress: varchar("ipAddress", { length: 45 }).notNull().unique(),
  reason: varchar("reason", { length: 255 }).notNull(),
  severity: mysqlEnum("severity", ["low", "medium", "high", "critical"]).notNull(),
  blockedAt: timestamp("blockedAt").defaultNow().notNull(),
  unblockedAt: timestamp("unblockedAt"),
  isActive: boolean("isActive").default(true).notNull(),
  incidentId: int("incidentId"), // Reference to triggering incident
  blockedBy: int("blockedBy").notNull(), // User ID or system ID
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type BlockedIp = typeof blockedIps.$inferSelect;
export type InsertBlockedIp = typeof blockedIps.$inferInsert;

/**
 * Audit logs table - tracks all actions performed on incidents for compliance and auditing
 */
export const auditLogs = mysqlTable("auditLogs", {
  id: int("id").autoincrement().primaryKey(),
  action: varchar("action", { length: 64 }).notNull(), // e.g., "incident_created", "status_changed", "ip_blocked"
  entityType: varchar("entityType", { length: 64 }).notNull(), // e.g., "incident", "blocked_ip", "user"
  entityId: int("entityId").notNull(),
  userId: int("userId").notNull(),
  oldValue: text("oldValue"), // Previous state (JSON)
  newValue: text("newValue"), // New state (JSON)
  details: text("details"), // Additional context
  ipAddress: varchar("ipAddress", { length: 45 }), // IP of user performing action
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;

/**
 * Response Rules table - stores automated response rules that trigger actions based on incident patterns
 */
export const responseRules = mysqlTable("responseRules", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  enabled: boolean("enabled").default(true).notNull(),
  // Conditions: JSON object with conditions (e.g., { incidentTypes: ["brute_force"], minSeverity: "high" })
  conditions: text("conditions").notNull(), // JSON
  // Actions: JSON array of actions (e.g., [{ type: "block_ip", params: {...} }, { type: "notify", params: {...} }])
  actions: text("actions").notNull(), // JSON
  priority: int("priority").default(0).notNull(), // Higher priority rules execute first
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ResponseRule = typeof responseRules.$inferSelect;
export type InsertResponseRule = typeof responseRules.$inferInsert;

/**
 * Response Playbooks table - predefined action sequences for common incident types
 */
export const responsePlaybooks = mysqlTable("responsePlaybooks", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  incidentType: varchar("incidentType", { length: 64 }).notNull(), // e.g., "brute_force", "sql_injection"
  enabled: boolean("enabled").default(true).notNull(),
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ResponsePlaybook = typeof responsePlaybooks.$inferSelect;
export type InsertResponsePlaybook = typeof responsePlaybooks.$inferInsert;

/**
 * Playbook Actions table - individual actions within a playbook
 */
export const playbookActions = mysqlTable("playbookActions", {
  id: int("id").autoincrement().primaryKey(),
  playbookId: int("playbookId").notNull(),
  sequence: int("sequence").notNull(), // Order of execution
  actionType: varchar("actionType", { length: 64 }).notNull(), // e.g., "block_ip", "escalate", "notify", "update_status"
  actionParams: text("actionParams"), // JSON with action-specific parameters
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type PlaybookAction = typeof playbookActions.$inferSelect;
export type InsertPlaybookAction = typeof playbookActions.$inferInsert;

/**
 * Notifications table - stores sent notifications and their status
 */
export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  recipientId: int("recipientId").notNull(), // User ID of recipient
  incidentId: int("incidentId").notNull(), // Related incident
  notificationType: varchar("notificationType", { length: 64 }).notNull(), // e.g., "critical_incident", "status_change", "escalation"
  channel: varchar("channel", { length: 64 }).notNull(), // e.g., "email", "in_app"
  subject: varchar("subject", { length: 255 }),
  content: text("content"),
  status: mysqlEnum("status", ["pending", "sent", "failed", "read"]).default("pending").notNull(),
  sentAt: timestamp("sentAt"),
  readAt: timestamp("readAt"),
  failureReason: text("failureReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

/**
 * Escalation Policies table - defines escalation rules based on time thresholds
 */
export const escalationPolicies = mysqlTable("escalationPolicies", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  enabled: boolean("enabled").default(true).notNull(),
  // Conditions for when escalation applies (JSON)
  conditions: text("conditions").notNull(), // JSON: { minSeverity: "high", incidentTypes: [...] }
  // Escalation levels: time in minutes before escalation
  escalationLevels: text("escalationLevels").notNull(), // JSON: [{ minutes: 60, action: "notify_manager" }, ...]
  createdBy: int("createdBy").notNull(),
  updatedBy: int("updatedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type EscalationPolicy = typeof escalationPolicies.$inferSelect;
export type InsertEscalationPolicy = typeof escalationPolicies.$inferInsert;

/**
 * Notification Templates table - email/alert templates with i18n support
 */
export const notificationTemplates = mysqlTable("notificationTemplates", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  notificationType: varchar("notificationType", { length: 64 }).notNull(), // e.g., "critical_incident", "escalation"
  language: varchar("language", { length: 10 }).notNull(), // e.g., "en", "ru", "kk"
  subject: varchar("subject", { length: 255 }).notNull(),
  bodyTemplate: text("bodyTemplate").notNull(), // Template with placeholders like {{incidentType}}, {{severity}}
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type NotificationTemplate = typeof notificationTemplates.$inferSelect;
export type InsertNotificationTemplate = typeof notificationTemplates.$inferInsert;

/**
 * User Notification Preferences table - per-analyst notification settings
 */
export const userNotificationPreferences = mysqlTable("userNotificationPreferences", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  emailNotifications: boolean("emailNotifications").default(true).notNull(),
  inAppNotifications: boolean("inAppNotifications").default(true).notNull(),
  notifyOnCritical: boolean("notifyOnCritical").default(true).notNull(),
  notifyOnHigh: boolean("notifyOnHigh").default(true).notNull(),
  notifyOnMedium: boolean("notifyOnMedium").default(false).notNull(),
  notifyOnStatusChange: boolean("notifyOnStatusChange").default(true).notNull(),
  notifyOnEscalation: boolean("notifyOnEscalation").default(true).notNull(),
  quietHoursEnabled: boolean("quietHoursEnabled").default(false).notNull(),
  quietHoursStart: varchar("quietHoursStart", { length: 5 }), // HH:MM format
  quietHoursEnd: varchar("quietHoursEnd", { length: 5 }), // HH:MM format
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type UserNotificationPreference = typeof userNotificationPreferences.$inferSelect;
export type InsertUserNotificationPreference = typeof userNotificationPreferences.$inferInsert;

/**
 * Response Action Execution Log - tracks all automated response actions
 */
export const responseActionLogs = mysqlTable("responseActionLogs", {
  id: int("id").autoincrement().primaryKey(),
  incidentId: int("incidentId").notNull(),
  ruleId: int("ruleId"), // Reference to triggering rule (if rule-based)
  playbookId: int("playbookId"), // Reference to playbook (if playbook-based)
  actionType: varchar("actionType", { length: 64 }).notNull(), // e.g., "block_ip", "notify", "escalate"
  actionStatus: mysqlEnum("actionStatus", ["pending", "executing", "success", "failed"]).default("pending").notNull(),
  actionParams: text("actionParams"), // JSON with action parameters
  result: text("result"), // JSON with action result/response
  errorMessage: text("errorMessage"),
  executedBy: int("executedBy"), // User ID or system ID
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ResponseActionLog = typeof responseActionLogs.$inferSelect;
export type InsertResponseActionLog = typeof responseActionLogs.$inferInsert;
