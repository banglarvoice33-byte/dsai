import { describe, expect, it } from "vitest";
import { buttonVariants } from "./button";

describe("Button design-system contract", () => {
  it("supports primary, secondary, ghost, destructive and success variants", () => {
    expect(buttonVariants({ variant: "primary" })).toContain("bg-primary");
    expect(buttonVariants({ variant: "secondary" })).toContain("bg-secondary");
    expect(buttonVariants({ variant: "ghost" })).toContain("hover:bg-accent");
    expect(buttonVariants({ variant: "destructive" })).toContain("bg-destructive");
    expect(buttonVariants({ variant: "success" })).toContain("bg-success");
  });

  it("supports sm, md and lg sizes", () => {
    expect(buttonVariants({ size: "sm" })).toContain("h-8");
    expect(buttonVariants({ size: "md" })).toContain("h-9");
    expect(buttonVariants({ size: "lg" })).toContain("h-10");
  });
});
