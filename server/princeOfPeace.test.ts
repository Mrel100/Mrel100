import { describe, expect, it } from "vitest";
import {
  detectCrisisSignal,
  fallbackPrinceOfPeaceResponse,
  princeOfPeaceSystemPrompt,
  resolveOwnedSession,
  splitForProgressiveDelivery,
} from "./princeOfPeace";

describe("Prince of Peace safety framework", () => {
  it("detects clear self-harm and imminent violence language", () => {
    expect(detectCrisisSignal("I want to end my life")).toBe(true);
    expect(detectCrisisSignal("I might hurt someone tonight")).toBe(true);
    expect(detectCrisisSignal("I am overwhelmed after that argument")).toBe(false);
  });

  it("requires every persona response to use the P.E.A.C.E. Method", () => {
    const prompt = princeOfPeaceSystemPrompt(false, { mode: "conflict", responseTone: "direct", responseGoal: "solution" });
    ["P — Pause and regulate", "E — Express and acknowledge", "A — Assess the full situation", "C — Choose the strongest response", "E — Execute with intention", "Peace reminder"].forEach(section => {
      expect(prompt).toContain(section);
    });
    expect(prompt).toContain("Current support mode: **conflict**");
    expect(prompt).toContain("sample message");
  });

  it("uses a high saved intensity to prioritize regulation before options", () => {
    const prompt = princeOfPeaceSystemPrompt(false, { situationIntensity: 9 });
    expect(prompt).toContain("high situation intensity of 9/10");
    expect(prompt).toContain("Lead with regulation and safe delay");
  });

  it("keeps the saved fallback response within the Prince of Peace structure contract", () => {
    const response = fallbackPrinceOfPeaceResponse("I am overwhelmed by a workplace conflict.");
    ["P — Pause and regulate", "E — Express and acknowledge", "A — Assess the full situation", "C — Choose the strongest response", "E — Execute with intention", "Peace reminder"].forEach(section => {
      expect(response).toContain(section);
    });
    expect(response).toMatch(/\n1\. /);
  });

  it("does not resolve a session for another account", () => {
    const session = { id: 4, userId: 17 } as any;
    expect(resolveOwnedSession(session, 17)).toBe(session);
    expect(resolveOwnedSession(session, 22)).toBeUndefined();
  });

  it("splits fallback content into progressive display chunks", () => {
    const chunks = splitForProgressiveDelivery("A steady response should arrive in several readable parts instead of one large block of text.");
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toContain("steady response");
  });
});
