import type { Express, Request, Response } from "express";
import { z } from "zod";
import { recordClientErrorEvent } from "./db";
import { notifyOwner } from "./_core/notification";

export const telemetrySchema = z.object({
  category: z.enum(["window_error", "unhandled_promise", "react_boundary", "network_failure"]),
  route: z.string().regex(/^\/[a-zA-Z0-9/_-]{0,179}$/),
});

const reportWindowMs = 15 * 60 * 1000;
const lastNotificationByCategory = new Map<string, number>();
const lastReportByFingerprint = new Map<string, number>();

/**
 * Accepts only production, rate-limited category/route signals. Deliberately
 * excludes error messages, stacks, identities, query parameters, and wellness text.
 */
export function registerClientErrorTelemetry(app: Express) {
  app.post("/api/client-errors", async (req: Request, res: Response) => {
    if (process.env.NODE_ENV !== "production") {
      res.status(204).end();
      return;
    }

    const parsed = telemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(204).end();
      return;
    }

    const { category, route } = parsed.data;
    const now = Date.now();
    const fingerprint = `${req.ip}:${category}:${route}`;
    if (now - (lastReportByFingerprint.get(fingerprint) ?? 0) < reportWindowMs) {
      res.status(204).end();
      return;
    }
    lastReportByFingerprint.set(fingerprint, now);

    try {
      await recordClientErrorEvent({ category, route });
      if (now - (lastNotificationByCategory.get(category) ?? 0) >= reportWindowMs) {
        lastNotificationByCategory.set(category, now);
        void notifyOwner({
          title: `Peace With Prince production reliability alert: ${category}`,
          content: `A sanitized client reliability event was reported on ${route}. No reflection, message, identity, error message, or stack trace was captured.`,
        });
      }
    } catch (error) {
      console.warn("[Client telemetry] Failed to record sanitized event", error);
    }

    res.status(204).end();
  });
}
