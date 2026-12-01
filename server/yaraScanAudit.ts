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

export const YARA_CIRCUIT_FAILURE_THRESHOLD = 5;

export function shouldOpenYaraScannerCircuit(failureCount: unknown): boolean {
  const count = Number(failureCount);
  return Number.isFinite(count) && count >= YARA_CIRCUIT_FAILURE_THRESHOLD;
}

/** Shared, database-backed circuit breaker: five non-circuit failures in sixty seconds opens it. */
export async function isYaraScannerCircuitOpen(): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const rows = await db.execute(sql`
    SELECT count(*)::int AS failure_count
    FROM private.file_scan_history
    WHERE stage = 'yara'
      AND verdict IN ('unavailable', 'error')
      AND created_at > now() - interval '60 seconds'
      AND COALESCE(metadata->>'failureCategory', '') <> 'circuit_open'
  `);
  const row = rows[0] as Record<string, unknown> | undefined;
  return shouldOpenYaraScannerCircuit(row?.failure_count);
}
