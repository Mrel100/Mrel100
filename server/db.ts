import { and, count, desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  clientErrorEvents,
  dailyCheckins,
  InsertUser,
  journalEntries,
  peacePlans,
  resourceItems,
  wellnessProfiles,
  wellnessMessages,
  wellnessSessions,
  type WellnessMessage,
  type WellnessSession,
  users,
} from "../drizzle/schema";
import { ENV } from './_core/env';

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

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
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
      values.role = 'admin';
      updateSet.role = 'admin';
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

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function createWellnessSession(userId: number, title: string, mode = "decompress"): Promise<WellnessSession> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const result = await db.insert(wellnessSessions).values({ userId, title, mode });
  const insertedId = Number(result[0].insertId);
  const session = await getWellnessSession(insertedId, userId);
  if (!session) throw new Error("Failed to create wellness session");
  return session;
}

/** Ownership is enforced in the SQL predicate, not merely in the UI. */
export async function getWellnessSession(sessionId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const result = await db
    .select()
    .from(wellnessSessions)
    .where(and(eq(wellnessSessions.id, sessionId), eq(wellnessSessions.userId, userId)))
    .limit(1);
  return result[0];
}

export async function listWellnessSessions(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  return db
    .select()
    .from(wellnessSessions)
    .where(eq(wellnessSessions.userId, userId))
    .orderBy(desc(wellnessSessions.updatedAt))
    .limit(50);
}

export async function listWellnessMessages(sessionId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  return db
    .select()
    .from(wellnessMessages)
    .where(
      and(
        eq(wellnessMessages.sessionId, sessionId),
        eq(wellnessMessages.userId, userId)
      )
    )
    .orderBy(wellnessMessages.createdAt);
}

export async function listRecentWellnessMessages(sessionId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  const newestFirst = await db
    .select()
    .from(wellnessMessages)
    .where(
      and(
        eq(wellnessMessages.sessionId, sessionId),
        eq(wellnessMessages.userId, userId)
      )
    )
    .orderBy(desc(wellnessMessages.createdAt))
    .limit(14);
  return newestFirst.reverse();
}

export async function addWellnessMessage(input: {
  sessionId: number;
  userId: number;
  role: "user" | "assistant" | "system";
  content: string;
}): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");

  await db.insert(wellnessMessages).values(input);
  await db
    .update(wellnessSessions)
    .set({ updatedAt: new Date() })
    .where(and(eq(wellnessSessions.id, input.sessionId), eq(wellnessSessions.userId, input.userId)));
}

export async function getWellnessProfile(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const profile = (await db.select().from(wellnessProfiles).where(eq(wellnessProfiles.userId, userId)).limit(1))[0];
  // tRPC cannot serialize `undefined` for a procedure result. A new account has
  // no profile yet, which is a normal onboarding state rather than an API error.
  return profile ?? null;
}

export async function saveWellnessProfile(input: {
  userId: number;
  supportNeed?: string | null;
  situationIntensity?: number | null;
  responseTone: string;
  responseGoal: string;
  spiritualPrinciples: boolean;
  personalGoals?: string | null;
  onboardingComplete?: boolean;
  consentAt?: Date | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(wellnessProfiles).values(input).onDuplicateKeyUpdate({
    set: {
      supportNeed: input.supportNeed,
      situationIntensity: input.situationIntensity,
      responseTone: input.responseTone,
      responseGoal: input.responseGoal,
      spiritualPrinciples: input.spiritualPrinciples,
      personalGoals: input.personalGoals,
      onboardingComplete: input.onboardingComplete,
      consentAt: input.consentAt,
    },
  });
  return getWellnessProfile(input.userId);
}

export async function saveDailyCheckin(input: {
  userId: number;
  checkinDate: string;
  mood: number;
  stress: number;
  trigger?: string | null;
  gratitude?: string | null;
  win?: string | null;
  intention?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(dailyCheckins).values(input).onDuplicateKeyUpdate({
    set: {
      mood: input.mood,
      stress: input.stress,
      trigger: input.trigger,
      gratitude: input.gratitude,
      win: input.win,
      intention: input.intention,
    },
  });
  return (await db.select().from(dailyCheckins)
    .where(and(eq(dailyCheckins.userId, input.userId), eq(dailyCheckins.checkinDate, input.checkinDate))).limit(1))[0];
}

export async function listDailyCheckins(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db.select().from(dailyCheckins).where(eq(dailyCheckins.userId, userId)).orderBy(desc(dailyCheckins.checkinDate)).limit(30);
}

export async function listJournalEntries(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db.select().from(journalEntries).where(eq(journalEntries.userId, userId)).orderBy(desc(journalEntries.updatedAt)).limit(50);
}

export async function createJournalEntry(input: { userId: number; title: string; content: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const result = await db.insert(journalEntries).values(input);
  const id = Number(result[0].insertId);
  return (await db.select().from(journalEntries).where(and(eq(journalEntries.id, id), eq(journalEntries.userId, input.userId))).limit(1))[0];
}

export async function listPeacePlans(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db.select().from(peacePlans).where(eq(peacePlans.userId, userId)).orderBy(desc(peacePlans.updatedAt)).limit(50);
}

export async function createPeacePlan(input: { userId: number; title: string; situation?: string | null; plan: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const result = await db.insert(peacePlans).values(input);
  const id = Number(result[0].insertId);
  return (await db.select().from(peacePlans).where(and(eq(peacePlans.id, id), eq(peacePlans.userId, input.userId))).limit(1))[0];
}

export async function listPublishedResources() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db.select().from(resourceItems).where(eq(resourceItems.published, true)).orderBy(desc(resourceItems.updatedAt));
}

export async function listAdminResources() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  return db.select().from(resourceItems).orderBy(desc(resourceItems.updatedAt));
}

export async function createResourceItem(input: {
  kind: "exercise" | "article" | "program" | "support";
  title: string;
  description: string;
  actionLabel: string;
  actionUrl?: string | null;
  published: boolean;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const result = await db.insert(resourceItems).values(input);
  const id = Number(result[0].insertId);
  return (await db.select().from(resourceItems).where(eq(resourceItems.id, id)).limit(1))[0];
}

/** Aggregate counts only: private message and journal content never leaves a user scope. */
export async function getAnonymousWellnessStats() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [sessionCount] = await db.select({ total: count() }).from(wellnessSessions);
  const [checkinCount] = await db.select({ total: count() }).from(dailyCheckins);
  const [publishedResourceCount] = await db.select({ total: count() }).from(resourceItems).where(eq(resourceItems.published, true));
  return {
    totalSessions: sessionCount?.total ?? 0,
    totalCheckins: checkinCount?.total ?? 0,
    publishedResources: publishedResourceCount?.total ?? 0,
  };
}

/** Account-level deletion request; intentionally deletes only rows owned by this user. */
export async function deleteUserWellnessData(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.delete(wellnessMessages).where(eq(wellnessMessages.userId, userId));
  await db.delete(wellnessSessions).where(eq(wellnessSessions.userId, userId));
  await db.delete(dailyCheckins).where(eq(dailyCheckins.userId, userId));
  await db.delete(journalEntries).where(eq(journalEntries.userId, userId));
  await db.delete(peacePlans).where(eq(peacePlans.userId, userId));
  await db.delete(wellnessProfiles).where(eq(wellnessProfiles.userId, userId));
}

/** Stores only a categorical reliability signal; private user content is intentionally excluded. */
export async function recordClientErrorEvent(input: { category: string; route: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(clientErrorEvents).values(input);
}
