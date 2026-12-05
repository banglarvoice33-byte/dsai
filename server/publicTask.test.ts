import { describe, expect, it } from "vitest";
import { toPublicTask } from "./publicTask";
import { PUBLIC_ERROR_MESSAGES_BN } from "../shared/publicError";

const RAW = "ai_provider_fallback_failed:openai:Incorrect API key provided: REDACTED|groq:timeout";

describe("toPublicTask", () => {
  it("replaces raw signals with a public kind and Bengali copy", () => {
    const out = toPublicTask({ id: "t1", errorCode: "AI_PROVIDER_FALLBACK_FAILED", errorMessage: RAW });
    expect(out.errorCode).toBe("provider_unavailable");
    expect(out.errorMessage).toBe(PUBLIC_ERROR_MESSAGES_BN.provider_unavailable);
    expect(JSON.stringify(out)).not.toMatch(/REDACTED|openai|groq|fallback_failed/i);
  });
  it("is idempotent", () => {
    const once = toPublicTask({ errorCode: "AI_RATE_LIMITED", errorMessage: "quota" });
    expect(toPublicTask(once)).toEqual(once);
    expect(once.errorCode).toBe("rate_limited");
  });
  it("returns the same reference when there is no error", () => {
    const task = { id: "t2", errorCode: null, errorMessage: null };
    expect(toPublicTask(task)).toBe(task);
  });
  it("does not mutate its input", () => {
    const task = { errorCode: "X_Y", errorMessage: RAW };
    toPublicTask(task);
    expect(task.errorMessage).toBe(RAW);
  });
});
