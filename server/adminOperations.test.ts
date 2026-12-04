import { describe, expect, it } from "vitest";
import { normalizeOperationsCount, normalizeYaraScanAuditRows } from "./adminOperations";

describe("normalizeOperationsCount", () => {
  it("normalizes PostgreSQL integer and bigint representations", () => {
    expect(normalizeOperationsCount(7)).toBe(7);
    expect(normalizeOperationsCount("12")).toBe(12);
    expect(normalizeOperationsCount("12.9")).toBe(12);
  });

  it("does not expose invalid, negative, or non-finite counts", () => {
    expect(normalizeOperationsCount(null)).toBe(0);
    expect(normalizeOperationsCount("not-a-count")).toBe(0);
    expect(normalizeOperationsCount(-4)).toBe(0);
    expect(normalizeOperationsCount(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("normalizeYaraScanAuditRows", () => {
  it("exposes bounded scanner diagnostics without user IDs or full file hashes", () => {
    const [row] = normalizeYaraScanAuditRows([{
      scan_id: "12", file_asset_id: "34", user_id: 99, sha256: "a".repeat(64),
      verdict: "malicious", request_id: "scan-12345678", scanner_version: "dsai-yara/1",
      yara_version: "4.5.4", rules_version: "rules-1", duration_ms: "7",
      failure_category: null, matched_rules: [{ rule: "DSAI_EICAR_Test_Signature" }],
      created_at: "2026-12-02T00:00:00.000Z",
    }]);
    expect(row).toMatchObject({
      scanId: 12, fileAssetId: 34, sha256Prefix: "a".repeat(12),
      verdict: "malicious", requestId: "scan-12345678",
      scannerVersion: "dsai-yara/1", yaraVersion: "4.5.4",
      rulesVersion: "rules-1", durationMs: 7,
      matchedRules: ["DSAI_EICAR_Test_Signature"],
    });
    expect(row).not.toHaveProperty("userId");
    expect(row?.sha256Prefix).toHaveLength(12);
  });

  it("rejects malformed request IDs and caps rows and matched rules", () => {
    const rows = normalizeYaraScanAuditRows([{
      scan_id: 1, file_asset_id: 2, sha256: "b".repeat(64), verdict: "unexpected",
      request_id: "invalid request id", matched_rules: Array.from({ length: 20 }, (_, i) => ({ rule: "rule-" + i })),
    }]);
    expect(rows[0]?.verdict).toBe("unknown");
    expect(rows[0]?.requestId).toBeNull();
    expect(rows[0]?.matchedRules).toHaveLength(10);
  });
});
