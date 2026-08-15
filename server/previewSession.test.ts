import { describe, expect, it } from "vitest";
import { getPreviewSessionToken } from "../client/src/lib/previewSession";

describe("preview session token forwarding", () => {
  it("extracts the configured session from a mirrored cookie string", () => {
    expect(getPreviewSessionToken("theme=light; app_session_id=secure-token; other=value", "app_session_id")).toBe("secure-token");
  });

  it("does not treat an unrelated raw cookie mirror as an authorization token", () => {
    expect(getPreviewSessionToken("theme=light; other=value", "app_session_id")).toBeNull();
    expect(getPreviewSessionToken(null, "app_session_id")).toBeNull();
  });
});
