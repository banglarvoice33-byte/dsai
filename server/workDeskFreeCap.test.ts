import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const source = readFileSync(fileURLToPath(new URL("./workDeskTextTasks.ts", import.meta.url)), "utf8");

describe("Free-route daily question cap", () => {
  it("limits DSAI-funded questions to 20 per rolling 24 hours", () => {
    expect(source).toContain("export const FREE_ROUTE_DAILY_QUESTION_LIMIT = 20;");
    expect(source).toContain("requested_provider IS NULL");
    expect(source).toContain("created_at > now() - interval '24 hours'");
    expect(source).toContain("status NOT IN ('failed', 'cancelled')");
    expect(source).toContain("used >= FREE_ROUTE_DAILY_QUESTION_LIMIT");
  });

  it("checks the cap only for new, non-personal-connector requests", () => {
    const check = source.indexOf("used >= FREE_ROUTE_DAILY_QUESTION_LIMIT");
    const guardStart = source.lastIndexOf("if (!input.provider && !(priorRequest as unknown as unknown[]).length)", check);
    const insert = source.indexOf("INSERT INTO private.workdesk_text_tasks");
    expect(guardStart).toBeGreaterThan(-1);
    expect(insert).toBeGreaterThan(check);
  });
});
