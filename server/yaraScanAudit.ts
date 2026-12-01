import { sql } from "drizzle-orm";
import { getDb } from "./db";
import type { YaraRuleAttribution } from "./fileUploadService";

export async function recordYaraScan(input: {
  userId: number;
  fileAssetId: number;
  sha256: string;
  verdict: "clean" | "malicious" | "unavailable" | "error";
  requestId?: string;
  scannerVersion?: string;
  yaraVersion?: string;
  durationMs?: number;
  failureCategory?: string;
  rulesVersion?: string;
  matchedRules?: YaraRuleAttribution[];
}) {
  const hash = input.sha256.toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Invalid SHA-256");
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const metadata = {
    engine: "yara",
    requestId: input.requestId && /^[A-Za-z0-9_-]{8,128}$/.test(input.requestId) ? input.requestId : null,
    scannerVersion: input.scannerVersion ?? null,
    yaraVersion: input.yaraVersion ?? null,
    durationMs: Number.isFinite(input.durationMs) ? input.durationMs : null,
    failureCategory: input.failureCategory ?? null,
    rulesVersion: input.rulesVersion ?? null,
    interpretation: input.verdict === "clean" ? "no_matching_rule"
      : input.verdict === "malicious" ? "signature_match"
      : input.failureCategory ?? input.verdict,
    matchedRules: input.matchedRules?.slice(0, 50) ?? [],
  };
  await db.execute(sql`
    INSERT INTO private.file_scan_history
      (user_id, file_asset_id, sha256, stage, verdict, provider, metadata)
    VALUES
      (${input.userId}, ${input.fileAssetId}, ${hash}, 'yara', ${input.verdict},
       'yara', ${JSON.stringify(metadata)}::jsonb)
  `);
}
