import { describe, expect, it } from "vitest";
import { telemetrySchema } from "./clientErrorTelemetry";

describe("client error telemetry privacy contract", () => {
  it("accepts a categorical event and route without any private content", () => {
    expect(telemetrySchema.safeParse({ category: "network_failure", route: "/" }).success).toBe(true);
  });

  it("rejects categories, routes, and query strings outside the sanitized contract", () => {
    expect(telemetrySchema.safeParse({ category: "raw_error_message", route: "/" }).success).toBe(false);
    expect(telemetrySchema.safeParse({ category: "window_error", route: "/?reflection=private" }).success).toBe(false);
    expect(telemetrySchema.safeParse({ category: "window_error", route: "/chat", message: "private reflection" }).success).toBe(true);
    expect(telemetrySchema.parse({ category: "window_error", route: "/chat" })).toEqual({ category: "window_error", route: "/chat" });
  });
});
