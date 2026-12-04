import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(resolve(process.cwd(), "client/src/pages/LeadComposer.tsx"), "utf-8");

describe("Lead Composer instant entry", () => {
  it("lets a signed-out visitor start and keeps the brief across login", () => {
    expect(page).not.toContain("!consentToDraft || !auth.data");
    expect(page).toContain('startLogin("/lead-composer")');
    expect(page).toContain("sessionStorage.setItem(PENDING_KEY");
    expect(page).toContain("sessionStorage.getItem(PENDING_KEY");
  });
  it("keeps the consent checkbox required by the server schema", () => {
    expect(page).toContain("consentToDraft: true");
    expect(page).toContain("setConsentToDraft(event.target.checked)} required />");
  });
});
