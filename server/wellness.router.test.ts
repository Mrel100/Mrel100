import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({
  listWellnessSessions: vi.fn(),
  getWellnessSession: vi.fn(),
  listWellnessMessages: vi.fn(),
  getWellnessProfile: vi.fn(),
  saveWellnessProfile: vi.fn(),
  deleteUserWellnessData: vi.fn(),
  getAnonymousWellnessStats: vi.fn(),
  createResourceItem: vi.fn(),
}));

import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const mockedDb = vi.mocked(db);

function createContext(userId: number | null, role: "user" | "admin" = "user"): TrpcContext {
  const user = userId === null
    ? null
    : {
        id: userId,
        openId: `user-${userId}`,
        name: "Test User",
        email: "test@example.com",
        loginMethod: "manus",
        role,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      };
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("wellness router privacy boundaries", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects an unauthenticated request before any private session query", async () => {
    const caller = appRouter.createCaller(createContext(null));
    await expect(caller.wellness.sessions()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mockedDb.listWellnessSessions).not.toHaveBeenCalled();
  });

  it("returns null rather than an undefined API result for a first-time wellness profile", async () => {
    mockedDb.getWellnessProfile.mockResolvedValueOnce(null);
    const caller = appRouter.createCaller(createContext(11));

    await expect(caller.wellness.profile()).resolves.toBeNull();
    expect(mockedDb.getWellnessProfile).toHaveBeenCalledWith(11);
  });

  it("does not return messages when the requested session is not owned by the caller", async () => {
    mockedDb.getWellnessSession.mockResolvedValueOnce(undefined);
    const caller = appRouter.createCaller(createContext(11));

    const result = await caller.wellness.messages({ sessionId: 92 });

    expect(mockedDb.getWellnessSession).toHaveBeenCalledWith(92, 11);
    expect(result).toEqual({ session: null, messages: [] });
    expect(mockedDb.listWellnessMessages).not.toHaveBeenCalled();
  });

  it("returns messages only after the session is resolved with the caller account id", async () => {
    const session = { id: 92, userId: 11, title: "A private reflection" } as any;
    const messages = [{ id: 1, sessionId: 92, userId: 11, role: "user", content: "Private", createdAt: new Date() }] as any;
    mockedDb.getWellnessSession.mockResolvedValueOnce(session);
    mockedDb.listWellnessMessages.mockResolvedValueOnce(messages);
    const caller = appRouter.createCaller(createContext(11));

    const result = await caller.wellness.messages({ sessionId: 92 });

    expect(mockedDb.getWellnessSession).toHaveBeenCalledWith(92, 11);
    expect(mockedDb.listWellnessMessages).toHaveBeenCalledWith(92, 11);
    expect(result).toEqual({ session, messages });
  });

  it("persists a validated onboarding intensity only under the authenticated account", async () => {
    mockedDb.saveWellnessProfile.mockResolvedValueOnce({ userId: 11, situationIntensity: 8 } as any);
    const caller = appRouter.createCaller(createContext(11));

    await caller.wellness.saveProfile({
      supportNeed: "conflict",
      situationIntensity: 8,
      responseTone: "structured",
      responseGoal: "solution",
      spiritualPrinciples: false,
      onboardingComplete: true,
      consented: true,
    });

    expect(mockedDb.saveWellnessProfile).toHaveBeenCalledWith(expect.objectContaining({
      userId: 11,
      situationIntensity: 8,
      responseTone: "structured",
      responseGoal: "solution",
    }));
  });

  it("rejects an onboarding intensity outside the permitted 1–10 range", async () => {
    const caller = appRouter.createCaller(createContext(11));
    await expect(caller.wellness.saveProfile({
      supportNeed: "decompress",
      situationIntensity: 11,
      responseTone: "balanced",
      responseGoal: "reflect",
      spiritualPrinciples: false,
    } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mockedDb.saveWellnessProfile).not.toHaveBeenCalled();
  });

  it("deletes wellness records only for the authenticated account after explicit confirmation", async () => {
    mockedDb.deleteUserWellnessData.mockResolvedValueOnce(undefined);
    const caller = appRouter.createCaller(createContext(11));
    await expect(caller.wellness.deleteMyData({ confirm: true })).resolves.toEqual({ success: true });
    expect(mockedDb.deleteUserWellnessData).toHaveBeenCalledWith(11);
  });

  it("rejects a standard user from Steady Ground administrative data", async () => {
    const caller = appRouter.createCaller(createContext(11, "user"));
    await expect(caller.admin.overview()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("allows an authorized Steady Ground administrator to retrieve aggregate-only overview data", async () => {
    const overview = { totalSessions: 12, totalCheckins: 8, publishedResources: 4 };
    mockedDb.getAnonymousWellnessStats.mockResolvedValueOnce(overview);
    const caller = appRouter.createCaller(createContext(1, "admin"));
    await expect(caller.admin.overview()).resolves.toEqual(overview);
    expect(mockedDb.getAnonymousWellnessStats).toHaveBeenCalledTimes(1);
  });

  it("allows an administrator to publish a curated resource without accessing private wellness records", async () => {
    const resource = { id: 3, kind: "support", title: "Crisis support", description: "Contact support", published: true } as any;
    mockedDb.createResourceItem.mockResolvedValueOnce(resource);
    const caller = appRouter.createCaller(createContext(1, "admin"));

    await expect(caller.admin.createResource({
      kind: "support",
      title: "Crisis support",
      description: "Contact support",
      actionLabel: "Open support",
      actionUrl: "https://example.test/support",
      published: true,
    })).resolves.toEqual(resource);
    expect(mockedDb.createResourceItem).toHaveBeenCalledWith(expect.objectContaining({ title: "Crisis support", published: true }));
  });
});
