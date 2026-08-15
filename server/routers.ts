import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import { z } from "zod";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  wellness: router({
    sessions: protectedProcedure.query(({ ctx }) => db.listWellnessSessions(ctx.user.id)),
    messages: protectedProcedure
      .input(z.object({ sessionId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const session = await db.getWellnessSession(input.sessionId, ctx.user.id);
        if (!session) return { session: null, messages: [] };
        return { session, messages: await db.listWellnessMessages(session.id, ctx.user.id) };
      }),
    profile: protectedProcedure.query(async ({ ctx }) => (await db.getWellnessProfile(ctx.user.id)) ?? null),
    saveProfile: protectedProcedure
      .input(z.object({
        supportNeed: z.string().max(64).nullable().optional(),
        situationIntensity: z.number().int().min(1).max(10).nullable().optional(),
        responseTone: z.enum(["gentle", "balanced", "direct", "structured"]),
        responseGoal: z.enum(["listen", "reflect", "solution"]),
        spiritualPrinciples: z.boolean(),
        personalGoals: z.string().max(2000).nullable().optional(),
        onboardingComplete: z.boolean().optional(),
        consented: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => db.saveWellnessProfile({
        userId: ctx.user.id,
        supportNeed: input.supportNeed,
        situationIntensity: input.situationIntensity,
        responseTone: input.responseTone,
        responseGoal: input.responseGoal,
        spiritualPrinciples: input.spiritualPrinciples,
        personalGoals: input.personalGoals,
        onboardingComplete: input.onboardingComplete,
        consentAt: input.consented ? new Date() : undefined,
      })),
    checkins: protectedProcedure.query(({ ctx }) => db.listDailyCheckins(ctx.user.id)),
    saveCheckin: protectedProcedure
      .input(z.object({
        mood: z.number().int().min(1).max(10),
        stress: z.number().int().min(1).max(10),
        trigger: z.string().max(2000).nullable().optional(),
        gratitude: z.string().max(2000).nullable().optional(),
        win: z.string().max(2000).nullable().optional(),
        intention: z.string().max(2000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => db.saveDailyCheckin({
        userId: ctx.user.id,
        checkinDate: new Date().toISOString().slice(0, 10),
        ...input,
      })),
    journalEntries: protectedProcedure.query(({ ctx }) => db.listJournalEntries(ctx.user.id)),
    createJournalEntry: protectedProcedure
      .input(z.object({ title: z.string().trim().min(1).max(140), content: z.string().trim().min(1).max(12000) }))
      .mutation(({ ctx, input }) => db.createJournalEntry({ userId: ctx.user.id, ...input })),
    peacePlans: protectedProcedure.query(({ ctx }) => db.listPeacePlans(ctx.user.id)),
    createPeacePlan: protectedProcedure
      .input(z.object({ title: z.string().trim().min(1).max(140), situation: z.string().max(5000).nullable().optional(), plan: z.string().trim().min(1).max(12000) }))
      .mutation(({ ctx, input }) => db.createPeacePlan({ userId: ctx.user.id, ...input })),
    deleteMyData: protectedProcedure
      .input(z.object({ confirm: z.literal(true) }))
      .mutation(({ ctx }) => db.deleteUserWellnessData(ctx.user.id).then(() => ({ success: true }))),
  }),
  resources: router({
    published: publicProcedure.query(() => db.listPublishedResources()),
  }),
  admin: router({
    overview: adminProcedure.query(() => db.getAnonymousWellnessStats()),
    resources: adminProcedure.query(() => db.listAdminResources()),
    createResource: adminProcedure
      .input(z.object({
        kind: z.enum(["exercise", "article", "program", "support"]),
        title: z.string().trim().min(1).max(160),
        description: z.string().trim().min(1).max(4000),
        actionLabel: z.string().trim().min(1).max(64),
        actionUrl: z.string().url().nullable().optional(),
        published: z.boolean(),
      }))
      .mutation(({ input }) => db.createResourceItem(input)),
  }),
});

export type AppRouter = typeof appRouter;
