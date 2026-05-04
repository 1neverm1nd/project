import { eq, and, desc, asc, gte, lte, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  InsertIncident,
  incidents,
  InsertBlockedIp,
  blockedIps,
  InsertAuditLog,
  auditLogs,
  InsertResponseRule,
  responseRules,
  InsertResponsePlaybook,
  responsePlaybooks,
  InsertPlaybookAction,
  playbookActions,
  InsertNotification,
  notifications,
  InsertEscalationPolicy,
  escalationPolicies,
  InsertNotificationTemplate,
  notificationTemplates,
  InsertUserNotificationPreference,
  userNotificationPreferences,
  InsertResponseActionLog,
  responseActionLogs,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ============================================================================
// USER OPERATIONS
// ============================================================================

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod", "language"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = (value ?? null) as any;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(userId: number) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ============================================================================
// INCIDENT OPERATIONS
// ============================================================================

export async function createIncident(data: InsertIncident) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(incidents).values(data);
  const incidentId = (result as any).insertId;
  return { ...data, id: incidentId };
}

export async function getIncidents(filters: {
  status?: string;
  severity?: string;
  mlClass?: string;
  sourceIp?: string;
  limit?: number;
  offset?: number;
} = {}) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [];

  if (filters.status) conditions.push(eq(incidents.status, filters.status as any));
  if (filters.severity) conditions.push(eq(incidents.severity, filters.severity as any));
  if (filters.mlClass) conditions.push(eq(incidents.mlClass, filters.mlClass));
  if (filters.sourceIp) conditions.push(eq(incidents.sourceIp, filters.sourceIp));

  let baseQuery = db.select().from(incidents);
  let query: any = baseQuery;

  if (conditions.length > 0) {
    query = baseQuery.where(and(...conditions));
  }

  query = query.orderBy(desc(incidents.timestamp));

  if (filters.limit) query = query.limit(filters.limit);
  if (filters.offset) query = query.offset(filters.offset);

  return await query;
}

export async function getIncidentById(id: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function updateIncident(id: number, data: Partial<InsertIncident>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(incidents).set(data).where(eq(incidents.id, id));
}

export async function getIncidentStats() {
  const db = await getDb();
  if (!db) return null;

  const allIncidents = await db.select().from(incidents);

  const stats = {
    total: allIncidents.length,
    byStatus: {} as Record<string, number>,
    bySeverity: {} as Record<string, number>,
    byType: {} as Record<string, number>,
    avgConfidence: 0,
  };

  let totalConfidence = 0;
  for (const incident of allIncidents) {
    stats.byStatus[incident.status] = (stats.byStatus[incident.status] || 0) + 1;
    stats.bySeverity[incident.severity] = (stats.bySeverity[incident.severity] || 0) + 1;
    stats.byType[incident.mlClass] = (stats.byType[incident.mlClass] || 0) + 1;
    totalConfidence += Number(incident.confidence);
  }

  stats.avgConfidence = allIncidents.length > 0 ? totalConfidence / allIncidents.length : 0;

  return stats;
}

// ============================================================================
// ML FEEDBACK LOOP (LABELED DATA EXPORT)
// ============================================================================

/**
 * Returns incidents that were labeled by analysts and not yet exported for retraining.
 * We keep DB-side filtering minimal and finalize in-memory filtering for `userMlClass`.
 */
export async function getUnexportedLabeledIncidents(limit = 1000) {
  const db = await getDb();
  if (!db) return [];

  // labelExportedAt IS NULL => not exported yet.
  const rows = await db
    .select()
    .from(incidents)
    .where(eq(incidents.labelExportedAt, null as any))
    .orderBy(desc(incidents.labeledAt))
    .limit(limit);

  return (rows as any[]).filter((r) => Boolean(r.userMlClass));
}

/**
 * Marks incidents as exported so the bridge exports only "new" labeled samples.
 */
export async function markIncidentsLabelExported(ids: number[], exportedAt: Date = new Date()) {
  if (ids.length === 0) return;

  const db = await getDb();
  if (!db) return;

  await db
    .update(incidents)
    .set({ labelExportedAt: exportedAt })
    .where(inArray(incidents.id, ids));
}

// ============================================================================
// BLOCKED IP OPERATIONS
// ============================================================================

export async function blockIp(data: InsertBlockedIp) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(blockedIps).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getBlockedIps(activeOnly = true) {
  const db = await getDb();
  if (!db) return [];

  if (activeOnly) {
    return (await db
      .select()
      .from(blockedIps)
      .where(eq(blockedIps.isActive, true))
      .orderBy(desc(blockedIps.blockedAt))) as any;
  }
  return (await db.select().from(blockedIps).orderBy(desc(blockedIps.blockedAt))) as any;
}

export async function isIpBlocked(ipAddress: string) {
  const db = await getDb();
  if (!db) return false;

  const result = await db
    .select()
    .from(blockedIps)
    .where(and(eq(blockedIps.ipAddress, ipAddress), eq(blockedIps.isActive, true)))
    .limit(1);

  return result.length > 0;
}

export async function unblockIp(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(blockedIps)
    .set({ isActive: false, unblockedAt: new Date() })
    .where(eq(blockedIps.id, id));
}

// ============================================================================
// AUDIT LOG OPERATIONS
// ============================================================================

export async function createAuditLog(data: InsertAuditLog) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(auditLogs).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getAuditLogs(entityType?: string, entityId?: number, limit = 100) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [];

  if (entityType) conditions.push(eq(auditLogs.entityType, entityType));
  if (entityId) conditions.push(eq(auditLogs.entityId, entityId));

  let baseQuery = db.select().from(auditLogs);
  let query: any = baseQuery;

  if (conditions.length > 0) {
    query = baseQuery.where(and(...conditions));
  }

  return await query.orderBy(desc(auditLogs.createdAt)).limit(limit);
}

// ============================================================================
// RESPONSE RULES OPERATIONS
// ============================================================================

export async function createResponseRule(data: InsertResponseRule) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(responseRules).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getResponseRules(enabledOnly = true) {
  const db = await getDb();
  if (!db) return [];

  if (enabledOnly) {
    return (await db
      .select()
      .from(responseRules)
      .where(eq(responseRules.enabled, true))
      .orderBy(desc(responseRules.priority))) as any;
  }
  return (await db.select().from(responseRules).orderBy(desc(responseRules.priority))) as any;
}

export async function getResponseRuleById(id: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select().from(responseRules).where(eq(responseRules.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function updateResponseRule(id: number, data: Partial<InsertResponseRule>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(responseRules).set(data).where(eq(responseRules.id, id));
}

export async function deleteResponseRule(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(responseRules).where(eq(responseRules.id, id));
}

// ============================================================================
// RESPONSE PLAYBOOKS OPERATIONS
// ============================================================================

export async function createResponsePlaybook(data: InsertResponsePlaybook) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(responsePlaybooks).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getResponsePlaybooks(enabledOnly = true) {
  const db = await getDb();
  if (!db) return [];

  if (enabledOnly) {
    return (await db
      .select()
      .from(responsePlaybooks)
      .where(eq(responsePlaybooks.enabled, true))
      .orderBy(asc(responsePlaybooks.incidentType))) as any;
  }
  return (await db.select().from(responsePlaybooks).orderBy(asc(responsePlaybooks.incidentType))) as any;
}

export async function getResponsePlaybookById(id: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db.select().from(responsePlaybooks).where(eq(responsePlaybooks.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function getPlaybooksByIncidentType(incidentType: string) {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(responsePlaybooks)
    .where(and(eq(responsePlaybooks.incidentType, incidentType), eq(responsePlaybooks.enabled, true)));
}

export async function updateResponsePlaybook(id: number, data: Partial<InsertResponsePlaybook>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(responsePlaybooks).set(data).where(eq(responsePlaybooks.id, id));
}

export async function deleteResponsePlaybook(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(responsePlaybooks).where(eq(responsePlaybooks.id, id));
}

// ============================================================================
// PLAYBOOK ACTIONS OPERATIONS
// ============================================================================

export async function createPlaybookAction(data: InsertPlaybookAction) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(playbookActions).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getPlaybookActions(playbookId: number) {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(playbookActions)
    .where(eq(playbookActions.playbookId, playbookId))
    .orderBy(asc(playbookActions.sequence));
}

export async function deletePlaybookAction(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(playbookActions).where(eq(playbookActions.id, id));
}

// ============================================================================
// NOTIFICATIONS OPERATIONS
// ============================================================================

export async function createNotification(data: InsertNotification) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(notifications).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function createNotificationTemplate(data: InsertNotificationTemplate) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(notificationTemplates).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getNotificationTemplates(notificationType: string, language: string) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(notificationTemplates)
    .where(and(eq(notificationTemplates.notificationType, notificationType), eq(notificationTemplates.language, language)))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

export async function getNotifications(recipientId?: number, limit = 50) {
  const db = await getDb();
  if (!db) return [];

  if (recipientId) {
    return (await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientId, recipientId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)) as any;
  }
  return (await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(limit)) as any;
}

export async function updateNotification(id: number, data: Partial<InsertNotification>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(notifications).set(data).where(eq(notifications.id, id));
}

// ============================================================================
// ESCALATION POLICIES OPERATIONS
// ============================================================================

export async function createEscalationPolicy(data: InsertEscalationPolicy) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(escalationPolicies).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getEscalationPolicies(enabledOnly = true) {
  const db = await getDb();
  if (!db) return [];

  if (enabledOnly) {
    return (await db.select().from(escalationPolicies).where(eq(escalationPolicies.enabled, true))) as any;
  }
  return (await db.select().from(escalationPolicies)) as any;
}

export async function updateEscalationPolicy(id: number, data: Partial<InsertEscalationPolicy>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(escalationPolicies).set(data).where(eq(escalationPolicies.id, id));
}

// ============================================================================
// USER NOTIFICATION PREFERENCES OPERATIONS
// ============================================================================

export async function createUserNotificationPreference(data: InsertUserNotificationPreference) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(userNotificationPreferences).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getUserNotificationPreferences(userId: number) {
  const db = await getDb();
  if (!db) return null;

  const result = await db
    .select()
    .from(userNotificationPreferences)
    .where(eq(userNotificationPreferences.userId, userId))
    .limit(1);

  return result.length > 0 ? result[0] : null;
}

export async function updateUserNotificationPreferences(
  userId: number,
  data: Partial<InsertUserNotificationPreference>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .update(userNotificationPreferences)
    .set(data)
    .where(eq(userNotificationPreferences.userId, userId));
}

// ============================================================================
// RESPONSE ACTION LOGS OPERATIONS
// ============================================================================

export async function createResponseActionLog(data: InsertResponseActionLog) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(responseActionLogs).values(data);
  return { ...data, id: (result as any).insertId };
}

export async function getResponseActionLogs(incidentId: number) {
  const db = await getDb();
  if (!db) return [];

  return (await db
    .select()
    .from(responseActionLogs)
    .where(eq(responseActionLogs.incidentId, incidentId))
    .orderBy(desc(responseActionLogs.createdAt))) as any;
}

export async function updateResponseActionLog(
  id: number,
  data: Partial<InsertResponseActionLog>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(responseActionLogs).set(data).where(eq(responseActionLogs.id, id));
}