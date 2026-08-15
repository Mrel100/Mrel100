import { boolean, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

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
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** A private Prince of Peace conversation owned by one authenticated account. */
export const wellnessSessions = mysqlTable(
  "wellness_sessions",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    title: varchar("title", { length: 120 }).notNull().default("Untitled session"),
    mode: varchar("mode", { length: 48 }).notNull().default("decompress"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("wellness_sessions_user_updated_idx").on(table.userId, table.updatedAt)]
);

/** A message in a private wellness session. Content is never shared across accounts. */
export const wellnessMessages = mysqlTable(
  "wellness_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    sessionId: int("sessionId").notNull(),
    userId: int("userId").notNull(),
    role: mysqlEnum("role", ["user", "assistant", "system"]).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [
    index("wellness_messages_session_created_idx").on(table.sessionId, table.createdAt),
    index("wellness_messages_user_session_idx").on(table.userId, table.sessionId),
  ]
);

export type WellnessSession = typeof wellnessSessions.$inferSelect;
export type WellnessMessage = typeof wellnessMessages.$inferSelect;

/** Minimal, changeable guidance preferences captured during consent-based onboarding. */
export const wellnessProfiles = mysqlTable(
  "wellness_profiles",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    onboardingComplete: boolean("onboardingComplete").notNull().default(false),
    supportNeed: varchar("supportNeed", { length: 64 }),
    situationIntensity: int("situationIntensity"),
    responseTone: varchar("responseTone", { length: 32 }).notNull().default("balanced"),
    responseGoal: varchar("responseGoal", { length: 32 }).notNull().default("reflect"),
    spiritualPrinciples: boolean("spiritualPrinciples").notNull().default(false),
    personalGoals: text("personalGoals"),
    consentAt: timestamp("consentAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [uniqueIndex("wellness_profiles_user_idx").on(table.userId)]
);

/** A private daily wellbeing snapshot, never exposed to administrators by individual identity. */
export const dailyCheckins = mysqlTable(
  "daily_checkins",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    checkinDate: varchar("checkinDate", { length: 10 }).notNull(),
    mood: int("mood").notNull(),
    stress: int("stress").notNull(),
    trigger: text("trigger"),
    gratitude: text("gratitude"),
    win: text("win"),
    intention: text("intention"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [
    uniqueIndex("daily_checkins_user_date_idx").on(table.userId, table.checkinDate),
    index("daily_checkins_user_created_idx").on(table.userId, table.createdAt),
  ]
);

/** A user-owned freeform reflection. */
export const journalEntries = mysqlTable(
  "journal_entries",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    title: varchar("title", { length: 140 }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("journal_entries_user_updated_idx").on(table.userId, table.updatedAt)]
);

/** A private action plan produced by the user or their guided conversation. */
export const peacePlans = mysqlTable(
  "peace_plans",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("userId").notNull(),
    title: varchar("title", { length: 140 }).notNull(),
    situation: text("situation"),
    plan: text("plan").notNull(),
    status: mysqlEnum("status", ["draft", "active", "complete"]).notNull().default("active"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("peace_plans_user_updated_idx").on(table.userId, table.updatedAt)]
);

/** Curated education, exercises, programs, and support links managed by authorized Steady Ground staff. */
export const resourceItems = mysqlTable(
  "resource_items",
  {
    id: int("id").autoincrement().primaryKey(),
    kind: mysqlEnum("kind", ["exercise", "article", "program", "support"]).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull(),
    actionLabel: varchar("actionLabel", { length: 64 }).notNull().default("Explore"),
    actionUrl: varchar("actionUrl", { length: 500 }),
    published: boolean("published").notNull().default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => [index("resource_items_published_kind_idx").on(table.published, table.kind)]
);

/** Sanitized production reliability signals. Never stores a user, message, reflection, stack trace, or query string. */
export const clientErrorEvents = mysqlTable(
  "client_error_events",
  {
    id: int("id").autoincrement().primaryKey(),
    category: varchar("category", { length: 48 }).notNull(),
    route: varchar("route", { length: 180 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("client_error_events_category_created_idx").on(table.category, table.createdAt)]
);

export type WellnessProfile = typeof wellnessProfiles.$inferSelect;
export type DailyCheckin = typeof dailyCheckins.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type PeacePlan = typeof peacePlans.$inferSelect;
export type ResourceItem = typeof resourceItems.$inferSelect;
export type ClientErrorEvent = typeof clientErrorEvents.$inferSelect;
