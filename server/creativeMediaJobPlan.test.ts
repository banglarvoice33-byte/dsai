import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";

describe("creative media job readiness trust boundary", () => {
  it("does not trust a client-supplied providerConfigured=true flag", async () => {
    const caller = appRouter.createCaller({
      req: {} as any,
      res: {} as any,
      user: { id: 42 } as any,
    });

    const plan = await caller.creative.jobPlan({
      requestId: "spoofed-provider-readiness",
      mode: "text-to-image",
      prompt: "A simple Bengali typography poster",
      estimatedCredits: 2,
      rightsConfirmed: true,
      safetyAcknowledged: true,
      // Deliberately simulate a modified browser request. The public input
      // schema must ignore this untrusted field and the server must remain
      // provider-gated until a real server-owned adapter/health check exists.
      providerConfigured: true,
    } as any);

    expect(plan.status).toBe("blocked");
    expect(plan.blockedReasons).toContain("provider");
    expect(plan.providerMode).toBe("provider-gated");
    expect(plan.output).toBeUndefined();
  });

  it("keeps the media plan blocked when all user confirmations are true", async () => {
    const caller = appRouter.createCaller({
      req: {} as any,
      res: {} as any,
      user: { id: 42 } as any,
    });

    const plan = await caller.creative.jobPlan({
      requestId: "normal-provider-gated-request",
      mode: "text-to-image",
      prompt: "A simple Bengali typography poster",
      estimatedCredits: 2,
      rightsConfirmed: true,
      safetyAcknowledged: true,
    });

    expect(plan.status).toBe("blocked");
    expect(plan.blockedReasons).toContain("provider");
  });
});
