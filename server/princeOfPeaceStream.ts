import type { Express, Request, Response } from "express";
import { z } from "zod";
import * as db from "./db";
import { streamLLM } from "./_core/llm";
import { sdk } from "./_core/sdk";
import {
  buildPrinceOfPeaceMessages,
  crisisResourceMessage,
  detectCrisisSignal,
  fallbackPrinceOfPeaceResponse,
  resolveOwnedSession,
  splitForProgressiveDelivery,
} from "./princeOfPeace";

const streamRequestSchema = z.object({
  message: z.string().trim().min(1).max(5000),
  sessionId: z.number().int().positive().optional(),
  mode: z.enum(["decompress", "conflict", "talk_down", "prepare", "perspective", "plan", "check_in", "mastery", "mediation", "listen"]).optional(),
});

function sendEvent(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function registerPrinceOfPeaceStream(app: Express) {
  app.post("/api/prince-of-peace/stream", async (req: Request, res: Response) => {
    const parsed = streamRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Please share a short message to begin this session." });
      return;
    }

    let user;
    try {
      user = await sdk.authenticateRequest(req);
    } catch {
      res.status(401).json({ error: "Please sign in to begin your private session." });
      return;
    }

    const { message, sessionId, mode = "decompress" } = parsed.data;
    const generatedTitle = message.replace(/\s+/g, " ").slice(0, 76) || "Untitled session";
    const requestedSession = sessionId
      ? resolveOwnedSession(await db.getWellnessSession(sessionId, user.id), user.id)
      : undefined;

    if (sessionId && !requestedSession) {
      res.status(404).json({ error: "That private session was not found." });
      return;
    }

    const session = requestedSession ?? (await db.createWellnessSession(user.id, generatedTitle, mode));
    await db.addWellnessMessage({ sessionId: session.id, userId: user.id, role: "user", content: message });

    res.status(200);
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();

    let finished = false;
    const controller = new AbortController();
    res.on("close", () => {
      if (!finished) controller.abort();
    });

    const writeChunks = (text: string, complete: { value: string }) => {
      for (const chunk of splitForProgressiveDelivery(text)) {
        sendEvent(res, "delta", { content: chunk });
        complete.value += chunk;
      }
    };

    try {
      sendEvent(res, "session", {
        id: session.id,
        title: session.title,
        mode: session.mode,
        createdAt: session.createdAt,
      });

      const crisisDetected = detectCrisisSignal(message);
      if (crisisDetected) {
        const safetyMessage = crisisResourceMessage();
        await db.addWellnessMessage({
          sessionId: session.id,
          userId: user.id,
          role: "assistant",
          content: safetyMessage,
        });
        sendEvent(res, "safety", { content: safetyMessage });
      }

      sendEvent(res, "assistant_start", { sessionId: session.id });
      const history = await db.listRecentWellnessMessages(session.id, user.id);
      const profile = await db.getWellnessProfile(user.id);
      const complete = { value: "" };

      try {
        for await (const delta of streamLLM(
          {
            model: "gpt-5-mini",
            maxTokens: 1200,
            messages: buildPrinceOfPeaceMessages(history, crisisDetected, {
              mode: session.mode,
              responseTone: profile?.responseTone,
              responseGoal: profile?.responseGoal,
              spiritualPrinciples: profile?.spiritualPrinciples,
              situationIntensity: profile?.situationIntensity,
            }),
          },
          controller.signal
        )) {
          writeChunks(delta.content, complete);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("[Prince of Peace] Model response failed", error);
        writeChunks(fallbackPrinceOfPeaceResponse(message), complete);
      }

      if (!complete.value.trim()) writeChunks(fallbackPrinceOfPeaceResponse(message), complete);
      await db.addWellnessMessage({
        sessionId: session.id,
        userId: user.id,
        role: "assistant",
        content: complete.value,
      });
      sendEvent(res, "done", { sessionId: session.id });
    } catch (error) {
      console.error("[Prince of Peace] Streaming session failed", error);
      sendEvent(res, "error", { error: "The channel was interrupted. Your message is saved; please try again." });
    } finally {
      finished = true;
      res.end();
    }
  });
}
