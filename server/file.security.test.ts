import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { scanWithYara } from "./fileUploadService";
import { shouldOpenYaraScannerCircuit } from "./yaraScanAudit";
const userFileUploadPanel = readFileSync(new URL("../client/src/components/FileUploadPanel.tsx", import.meta.url), "utf8");
const adminOperationsPage = readFileSync(new URL("../client/src/pages/AdminOperations.tsx", import.meta.url), "utf8");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
import { readFileSync } from "node:fs";
import { FILE_MAX_BYTES, FILE_RETENTION_DAYS, fileUploadAvailability, isFileAssetAvailableForUse, malwareScannerStatus, normalizeUploadName, quarantineStorageKey, toUserFileAssetView, validateUploadMetadata } from "./fileSecurity";
import { DSAI_R2_LIMITS } from "./r2Quota";

const server = readFileSync(new URL("./_core/index.ts", import.meta.url), "utf8");
const vercelServer = readFileSync(new URL("./_core/vercelApp.ts", import.meta.url), "utf8");
const routers = readFileSync(new URL("./routers.ts", import.meta.url), "utf8");
const storageService = readFileSync(new URL("./fileUploadService.ts", import.meta.url), "utf8");
const yaraAuditSource = readFileSync(new URL("./yaraScanAudit.ts", import.meta.url), "utf8");
const disableMalwareBazaarCronMigration = readFileSync(new URL("../supabase/migrations/20261202001000_disable_malwarebazaar_cron.sql", import.meta.url), "utf8");
const yaraCircuitBreakerMigration = readFileSync(new URL("../supabase/migrations/20261202002000_yara_circuit_breaker_index.sql", import.meta.url), "utf8");
const vercelConfig = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as { crons?: Array<{ path: string; schedule: string }> };
const securitySource = readFileSync(new URL("./fileSecurity.ts", import.meta.url), "utf8");
const vercelFileRoutes = readFileSync(new URL("./_core/fileUploadRoutes.ts", import.meta.url), "utf8");
const vercelApp = readFileSync(new URL("./_core/vercelApp.ts", import.meta.url), "utf8");
const fileUploadPanel = readFileSync(new URL("../client/src/components/FileUploadPanel.tsx", import.meta.url), "utf8");
const yaraScannerServer = readFileSync(new URL("../scanner-yara/server.py", import.meta.url), "utf8");
const restrictiveRlsMigration = readFileSync(new URL("../supabase/migrations/20261116003434_dsai_restrictive_server_only_rls_policies.sql", import.meta.url), "utf8");
const quarantineConstraintMigration = readFileSync(new URL("../supabase/migrations/20261116004016_dsai_disallow_unscanned_validated_files.sql", import.meta.url), "utf8");

describe("DSAI file security pipeline", () => {
  it("forbids checksum-only validated state at the database boundary", () => {
    expect(quarantineConstraintMigration).toContain('CHECK ("scanStatus" <> \'validated\')');
    expect(securitySource).not.toContain("markUserFileValidated");
    expect(vercelFileRoutes).not.toContain("markUserFileValidated");
  });

  it("keeps the server-only Data API guard restrictive across all live public tables", () => {
    expect((restrictiveRlsMigration.match(/CREATE POLICY dsai_server_only_deny_direct_client_access/g) ?? []).length).toBe(27);
    expect((restrictiveRlsMigration.match(/DROP POLICY IF EXISTS dsai_server_only_deny_direct_client_access/g) ?? []).length).toBe(27);
    expect(restrictiveRlsMigration).toContain("AS RESTRICTIVE FOR ALL TO anon, authenticated");
    expect(restrictiveRlsMigration).toContain("USING (false) WITH CHECK (false)");
    expect(restrictiveRlsMigration).not.toContain("AS PERMISSIVE");
  });

  it("normalizes names and only accepts bounded, allowlisted metadata", () => {
    expect(normalizeUploadName(" ../report\\final\n.pdf ")).toBe(".._report_final_.pdf");
    expect(() => validateUploadMetadata({ originalName: "x.exe", mimeType: "application/x-msdownload", byteSize: 10, sha256: "a".repeat(64) })).toThrow("Unsupported file type");
    expect(() => validateUploadMetadata({ originalName: "x.pdf", mimeType: "application/pdf", byteSize: FILE_MAX_BYTES + 1, sha256: "a".repeat(64) })).toThrow("safe upload limit");
    expect(() => validateUploadMetadata({ originalName: "x.pdf", mimeType: "application/pdf", byteSize: 10, sha256: "not-a-hash" })).toThrow("SHA-256");
    expect(validateUploadMetadata({ originalName: "archive.zip", mimeType: "application/zip", byteSize: 10, sha256: "a".repeat(64) }).mimeType).toBe("application/zip");
  });

  it("enforces less than half of the published R2 free allowance with atomic counters", () => {
    expect(DSAI_R2_LIMITS.storedBytes).toBe(4_500_000_000);
    expect(DSAI_R2_LIMITS.classA).toBe(450_000);
    expect(DSAI_R2_LIMITS.classB).toBe(4_500_000);
    expect(storageService).toContain('reserveR2Usage("class_a"');
    expect(storageService).toContain('reserveR2Usage("stored_bytes"');
    expect(storageService).toContain('reserveR2Usage("class_b"');
    expect(storageService).toContain('IfNoneMatch: "*"');
  });

  it("pins R2 to the DSAI bucket and DSAI/<user>/quarantine namespace", () => {
    expect(storageService).toContain('const DSAI_R2_BUCKET = "dsai-user-file"');
    expect(storageService).toContain('const DSAI_R2_PREFIX = "DSAI"');
    expect(storageService).toContain('bucket !== DSAI_R2_BUCKET || prefix !== DSAI_R2_PREFIX');
    expect(storageService).toContain('`${DSAI_R2_PREFIX}/${userId}/quarantine/');
  });

  it("uses a user quarantine namespace and fail-closed scanner status", () => {
    expect(quarantineStorageKey(42, "নথি.pdf", "nonce123")).toContain("42/quarantine/");
    expect(malwareScannerStatus().failClosed).toBe(true);
    expect(["auto", "r2", "supabase"]).toContain(malwareScannerStatus().mode);
    expect(FILE_RETENTION_DAYS).toBeGreaterThan(0);
    expect(routers).toContain("fileUploadAvailability(scanner)");
    const quarantinedOnly = { ...malwareScannerStatus(), configured: false, scannerConfigured: false, storageConfigured: true };
    expect(fileUploadAvailability(quarantinedOnly)).toMatchObject({
      uploadsEnabled: true,
      uploadMode: "quarantine",
      scannerAvailable: false,
      unavailableReason: null,
    });
    expect(fileUploadAvailability(quarantinedOnly).scanNotice).toContain("ব্যক্তিগত quarantine");
    expect(fileUploadAvailability(quarantinedOnly).scanNotice).toContain("ডাউনলোড");
    expect(fileUploadAvailability(quarantinedOnly)).not.toHaveProperty("storageConfigured");
    expect(fileUploadAvailability(quarantinedOnly)).not.toHaveProperty("storageProvider");
    const fullyScannable = { ...malwareScannerStatus(), configured: true, scannerConfigured: true, storageConfigured: true };
    expect(fileUploadAvailability(fullyScannable)).toMatchObject({
      uploadsEnabled: true,
      scannerAvailable: true,
      unavailableReason: null,
      scanNotice: "নিরাপত্তা যাচাইয়ে YARA পরিচিত signature খোঁজে। কোনো signature না মিললেও ফাইলটি শতভাগ malware-free প্রমাণিত হয় না; scanner ব্যর্থ হলে নথি quarantine-এ থাকবে।",
    });
    const noStorage = { ...malwareScannerStatus(), configured: false, scannerConfigured: false, storageConfigured: false };
    expect(fileUploadAvailability(noStorage)).toMatchObject({
      uploadsEnabled: false,
      uploadMode: "disabled",
      scannerAvailable: false,
      unavailableReason: "নথি সংরক্ষণের ব্যবস্থা প্রস্তুত নয়। পরে আবার চেষ্টা করুন।",
      scanNotice: null,
    });
  });

  it("treats scanner-unavailable uploads as quarantined, not failed, and accepts the clean API status", () => {
    expect(fileUploadPanel).toContain('finalized.status === "clean"');
    expect(fileUploadPanel).toContain('finalized.status === "quarantined"');
    expect(fileUploadPanel).toContain('result.status === "clean"');
    expect(fileUploadPanel).toContain('result.status === "pending"');
    expect(fileUploadPanel).toContain('finalized.status === "pending"');
    expect(vercelFileRoutes).toContain('status: "pending"');
    expect(vercelFileRoutes).toContain('error: "security-check-pending"');
    expect(vercelFileRoutes).toContain("নথিটি যোগ হয়েছে। নিরাপত্তা যাচাই শেষ হলে");
  });

  it("registers the authenticated file routes on the actual Vercel production entrypoint", () => {
    expect(vercelApp).toContain('import { registerFileUploadRoutes } from "./fileUploadRoutes"');
    expect(vercelApp).toContain("registerFileUploadRoutes(app)");
    expect(vercelApp.indexOf("registerFileUploadRoutes(app)")).toBeLessThan(vercelApp.indexOf('app.use("/api/trpc"'));
  });

  it("returns only a user-safe file view without ownership, storage or scanner internals", () => {
    const expires = new Date("2026-12-01T00:00:00.000Z");
    const asset = {
      id: 7,
      originalName: "report.pdf",
      mimeType: "application/pdf",
      byteSize: 128,
      scanStatus: "clean" as const,
      retentionExpiresAt: expires,
      userId: 42,
      storageKey: "r2:DSAI/42/quarantine/report.pdf",
      sha256: "a".repeat(64),
      scanProvider: "yara",
      scanMessage: "clean",
    };
    const view = toUserFileAssetView(asset);
    expect(view).toEqual({
      id: 7,
      originalName: "report.pdf",
      mimeType: "application/pdf",
      byteSize: 128,
      // A historical clean verdict is not usable while the mandatory scanner is unconfigured.
      status: "unavailable",
      retentionExpiresAt: expires,
    });
    expect(isFileAssetAvailableForUse("clean", false)).toBe(false);
    expect(isFileAssetAvailableForUse("clean", true)).toBe(true);
    for (const scanStatus of ["quarantined", "scanning", "validated", "infected", "error", "expired"] as const) {
      expect(isFileAssetAvailableForUse(scanStatus, true)).toBe(false);
      expect(isFileAssetAvailableForUse(scanStatus, false)).toBe(false);
    }
    expect(toUserFileAssetView({ id: 8, originalName: "pending.pdf", mimeType: "application/pdf", byteSize: 128, scanStatus: "quarantined", retentionExpiresAt: expires }).status).toBe("pending");
    expect(toUserFileAssetView({ id: 9, originalName: "blocked.pdf", mimeType: "application/pdf", byteSize: 128, scanStatus: "infected", retentionExpiresAt: expires }).status).toBe("unavailable");
  });

  it("supports owner-scoped self-service deletion and transparent retention", () => {
    expect(vercelFileRoutes).toContain('app.delete("/api/files/:id"');
    expect(vercelFileRoutes).toContain("deleteUserFileAsset(user.id, id)");
    expect(securitySource).toContain("eq(fileAssets.id, id), eq(fileAssets.userId, userId)");
    expect(securitySource).toContain("await deletePrivateFile(asset.storageKey)");
    expect(securitySource).toContain("public.dsai_r2_release_storage");
    expect(fileUploadPanel).toContain('method: "DELETE"');
    expect(fileUploadPanel).toContain("retentionExpiresAt.toLocaleDateString");
    expect(fileUploadPanel).toContain("window.confirm");
    expect(fileUploadPanel).toContain("policy.data.unavailableReason");
    expect(fileUploadPanel).toContain("{policy.data.scanNotice}");
    expect(fileUploadPanel).toContain('file.status === "ready" && <Button');
    expect(fileUploadPanel).not.toContain('(file.scanStatus === "clean" || file.scanStatus === "validated")');
    expect(fileUploadPanel).toContain('file.status === "pending" && policy.data?.scannerAvailable');
    expect(fileUploadPanel).not.toContain("file.scanStatus");
    expect(fileUploadPanel).not.toContain("storageProvider");

  });

  it("releases R2 retention quota atomically with expired-file metadata deletion", () => {
    const cleanup = securitySource.slice(securitySource.indexOf("export async function cleanupExpiredFileAssets"));
    expect(cleanup).toContain("db.transaction(async tx =>");
    expect(cleanup).toContain("public.dsai_r2_release_storage");
    expect(cleanup).not.toContain("releaseR2StorageUsage(asset.byteSize)");
  });

  it("releases R2 retention quota atomically with expired-file metadata deletion", () => {
    const cleanup = securitySource.slice(securitySource.indexOf("export async function cleanupExpiredFileAssets"));
    expect(cleanup).toContain("db.transaction(async tx =>");
    expect(cleanup).toContain("public.dsai_r2_release_storage");
    expect(cleanup).not.toContain("releaseR2StorageUsage(asset.byteSize)");
  });

  it("registers the full authenticated upload pipeline in both Node and Vercel runtimes", () => {
    expect(vercelServer).toContain("registerFileUploadRoutes(app)");
    for (const runtime of [server, vercelFileRoutes]) {
      expect(runtime).toContain('app.post("/api/files/upload/init"');
      expect(runtime).toContain('app.post("/api/files/:id/finalize"');
      expect(runtime).toContain('app.get("/api/files/:id/download"');
      expect(runtime).toContain("createSignedPrivateUpload");
      expect(runtime).toContain("createSignedPrivateDownload");
      expect(runtime).toContain("registerQuarantinedFileAsset");
      expect(runtime).toContain("getCleanFileAsset(user.id, id)");
      expect(runtime).toContain("isSameOriginFileRequest");
      expect(runtime).toContain("scanWithYara(data, scanRequestId)");
    }
    expect(vercelServer).not.toContain('app.post("/api/files/upload",');
    expect(vercelFileRoutes).toContain('app.use("/api/files", createRateLimit');
    expect(vercelFileRoutes).toContain('app.get("/api/scheduled/cleanupFileAssets"');
  });

  it("keeps YARA rule authorship, source and license in the admin audit only", () => {
    expect(yaraScannerServer).toContain("def rule_attribution");
    expect(yaraScannerServer).toContain("licenseUrl");
    expect(storageService).toContain("class YaraSignatureMatchError");
    expect(storageService).toContain("parseYaraAttributions");
    expect(storageService).toContain("licenseUrl");
    expect(vercelFileRoutes).toContain("matchedRules: error.attributions");
    expect(vercelFileRoutes).toContain('res.status(422).json({ error: "malware-detected", requestId: scanRequestId })');
    expect(userFileUploadPanel).not.toMatch(/YARA|attributions|scanAttributions/);
    expect(adminOperationsPage).toContain("scan.matchedRules.join");
    expect(adminOperationsPage).toContain("scan.scannerVersion");
  });

  it("keeps internal task error codes and backend exception text out of Bengali file UX", () => {
    expect(fileUploadPanel).not.toContain("task.errorCode");
    expect(fileUploadPanel).not.toContain("error.message");
    expect(fileUploadPanel).toContain("কাজটি সম্পন্ন হয়নি। নথির অবস্থা পরীক্ষা করে আবার চেষ্টা করুন।");
    expect(fileUploadPanel).toContain("অবস্থা যাচাই করা যাচ্ছে না");
  });

  it("protects upload ownership, validation, quota, and retention cleanup", () => {
    expect(server).toContain("await deletePrivateFile(signed.objectKey)");
    expect(server).toContain("releaseR2StorageUsage(metadata.byteSize)");
    expect(server).toContain("await markUserFileRejected(user.id, id");
    expect(server).toContain("uploaded-content-mismatch");
    expect(server).toContain('if (asset.storageKey.startsWith("r2:")) await releaseR2StorageUsage(asset.byteSize);');
    expect(server).toContain("file-signature-mismatch");
    expect(securitySource).toContain('scanStatus: "error"');
    expect(server).toContain("markUserFileRejected(user.id, id");
    expect(securitySource).toContain('eq(fileAssets.scanStatus, "clean")');
    expect(securitySource).not.toContain('or(eq(fileAssets.scanStatus, "clean"), eq(fileAssets.scanStatus, "validated"))');
    expect(vercelFileRoutes).toContain('security-check-pending');
    expect(vercelFileRoutes).not.toContain("private Supabase Storage");
    expect(vercelFileRoutes).not.toContain("Cloudflare R2");
    expect(vercelFileRoutes).not.toContain("ClamAV antivirus scanner যুক্ত নেই");
    expect(vercelFileRoutes).not.toContain('storageProvider: signed.provider');
    expect(vercelFileRoutes).not.toContain('scanProvider: "yara"');
    expect(routers).toContain("map(toUserFileAssetView)");
    expect(routers).not.toContain("        scanner,");
    expect(vercelFileRoutes).not.toContain('markUserFileValidated');
    expect(vercelFileRoutes).toContain('asset.scanStatus !== "quarantined" && asset.scanStatus !== "validated"');
    expect(server).toContain("createSignedPrivateUpload");
    expect(server).toContain("markUserFileClean");
    expect(server).toContain('app.get("/api/files/:id/download"');
    expect(server).toContain("createSignedPrivateDownload(asset.storageKey, asset.originalName)");
    expect(server).toContain("res.status(200).json(signed)");
    expect(storageService).toContain("ResponseContentDisposition: disposition");
    expect(storageService).toContain("expiresIn: expiresInSeconds");
    expect(storageService).toContain("/storage/v1/object/sign/");
    expect(storageService).toContain('downloadUrl.searchParams.set("download", safeName)');
    expect(server).not.toContain("res.status(200).send(data)");
    expect(server).toContain("scanWithYara(data, scanRequestId)");
    expect(vercelFileRoutes).not.toContain("markUserFileValidated(user.id, id)");
    expect(server).toContain('mime === "application/zip"');
    expect(server).toContain("app.post(\"/api/files/:id/finalize\"");
    expect(server).toContain('app.get("/api/scheduled/cleanupFileAssets"');
    expect(server).toContain("req.headers.authorization !== `Bearer ${cronSecret}`");
    expect(vercelConfig.crons).toContainEqual({ path: "/api/scheduled/cleanupFileAssets", schedule: "0 3 * * *" });
    expect(server).toContain('app.post("/api/scheduled/cleanupFileAssets"');
    expect(server).toContain("if (!user?.isCron || !user.taskUid)");
    expect(server).toContain("cleanupExpiredFileAssets()");
    expect(server).not.toContain("req.body.fileId");
    expect(server).not.toContain("req.body.userId");
    // Production deploys the Vercel adapter, not the long-running Node entrypoint.
    // Guard against regressions where upload handlers exist only in index.ts.
    expect(vercelFileRoutes).toContain('app.post("/api/files/upload/init"');
    expect(vercelFileRoutes).toContain('app.post("/api/files/:id/finalize"');
    expect(vercelFileRoutes).toContain('app.get("/api/files/:id/download"');
    expect(vercelFileRoutes).toContain("registerQuarantinedFileAsset");
    expect(vercelFileRoutes).toContain("createSignedPrivateDownload(asset.storageKey, asset.originalName)");
    expect(vercelFileRoutes).toContain("if (!malwareScannerStatus().scannerConfigured)");
    expect(vercelFileRoutes).toContain('app.get("/api/scheduled/cleanupFileAssets"');
    expect(vercelFileRoutes).toContain("req.headers.authorization !== `Bearer ${cronSecret}`");
    expect(vercelFileRoutes).not.toContain('app.post("/api/files/upload",');
  });
  it("uses Render-hosted YARA as the sole active malware provider and disables the legacy feed scheduler", () => {
    expect(vercelFileRoutes).not.toContain("checkMalwareHashIntelligence");
    expect(server).not.toContain("checkMalwareHashIntelligence");
    expect(vercelApp).not.toContain("syncMalwareBazaar");
    expect(vercelApp).not.toContain("/api/scheduled/syncMalwareBazaar");
    expect(yaraAuditSource).toContain("INSERT INTO private.file_scan_history");
    expect(yaraAuditSource).toContain('"yara"');
    expect(securitySource).not.toContain('"hash-intel"');
    expect(securitySource).not.toContain('"malwarebazaar"');
    expect(disableMalwareBazaarCronMigration).toContain("cron.alter_job");
    expect(disableMalwareBazaarCronMigration).toContain("active := false");
  });


  it("opens the shared YARA circuit only after the failure threshold", () => {
    expect(shouldOpenYaraScannerCircuit(0)).toBe(false);
    expect(shouldOpenYaraScannerCircuit(4)).toBe(false);
    expect(shouldOpenYaraScannerCircuit(5)).toBe(true);
    expect(shouldOpenYaraScannerCircuit("6")).toBe(true);
    expect(shouldOpenYaraScannerCircuit("invalid")).toBe(false);
  });

  it("retries only explicitly retryable scanner-busy responses and binds the scan request ID", async () => {
    const scanId = "scan-test-12345678";
    const bytes = Buffer.from("DSAI bounded retry fixture");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    vi.stubEnv("MALWARE_SCANNER_URL", "https://scanner.example/scan");
    vi.stubEnv("MALWARE_SCANNER_API_KEY", "x".repeat(48));
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: "scanner_busy", retryable: true, requestId: scanId,
      }), { status: 429, headers: { "content-type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        clean: true, engine: "yara", verdict: "no_match", sha256,
        rulesVersion: "rules-test-1", scannerVersion: "dsai-yara/1",
        yaraVersion: "4.5.4", durationMs: 4, requestId: scanId,
      }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await scanWithYara(bytes, scanId);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ "X-Request-ID": scanId });
    expect(result).toMatchObject({
      clean: true, sha256, scannerVersion: "dsai-yara/1", yaraVersion: "4.5.4",
      durationMs: 4, requestId: scanId,
    });
  });

  it("fails closed on scanner outage, timeout, malformed JSON and hash mismatch", async () => {
    const scanId = "scan-failure-12345678";
    const bytes = Buffer.from("DSAI failure-path fixture");
    vi.stubEnv("MALWARE_SCANNER_URL", "https://scanner.example/scan");
    vi.stubEnv("MALWARE_SCANNER_API_KEY", "x".repeat(48));
    const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), {
      status, headers: { "content-type": "application/json" },
    });
    const failures: Array<Response | Error> = [
      json({ error: "scan_timeout", retryable: true, requestId: scanId }, 503),
      new Response("not-json", { status: 200, headers: { "content-type": "application/json" } }),
      json({
        clean: true, engine: "yara", verdict: "no_match", sha256: "0".repeat(64),
        rulesVersion: "rules-test-1", scannerVersion: "dsai-yara/1",
        yaraVersion: "4.5.4", durationMs: 1, requestId: scanId,
      }),
    ];
    for (const failure of failures) {
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
        if (failure instanceof Error) throw failure;
        return failure;
      });
      vi.stubGlobal("fetch", fetchMock);
      await expect(scanWithYara(bytes, scanId)).rejects.toThrow();
      vi.unstubAllGlobals();
    }
    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(
      Object.assign(new Error("The operation timed out"), { name: "TimeoutError" }),
    );
    vi.stubGlobal("fetch", timeoutFetch);
    await expect(scanWithYara(bytes, scanId)).rejects.toThrow(/timed out/i);
  });

  it("stops after the configured maximum number of busy responses", async () => {
    const scanId = "scan-busy-12345678";
    vi.stubEnv("MALWARE_SCANNER_URL", "https://scanner.example/scan");
    vi.stubEnv("MALWARE_SCANNER_API_KEY", "x".repeat(48));
    const busy = () => new Response(JSON.stringify({
      error: "scanner_busy", retryable: true, requestId: scanId,
    }), { status: 429, headers: { "content-type": "application/json" } });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => busy());
    vi.stubGlobal("fetch", fetchMock);
    await expect(scanWithYara(Buffer.from("busy fixture"), scanId)).rejects.toThrow(/bounded retries/i);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("retains YARA matches in private quarantine and records bounded scan diagnostics", () => {
    const matchBranch = vercelFileRoutes.slice(
      vercelFileRoutes.indexOf("if (error instanceof YaraSignatureMatchError)"),
      vercelFileRoutes.indexOf("const clean = await markUserFileClean"),
    );
    const nodeMatchBranch = server.slice(
      server.indexOf("if (error instanceof YaraSignatureMatchError)"),
      server.indexOf("const clean = await markUserFileClean"),
    );
    expect(nodeMatchBranch).toContain("markUserFileInfected(user.id, id)");
    expect(nodeMatchBranch).not.toContain("deletePrivateFile");
    expect(nodeMatchBranch).not.toContain("releaseR2StorageUsage");
    expect(securitySource).not.toContain("registerCleanFileAsset");
    expect(matchBranch).toContain("markUserFileInfected(user.id, id)");
    expect(matchBranch).not.toContain("deletePrivateFile");
    expect(matchBranch).not.toContain("releaseR2StorageUsage");
    expect(matchBranch).toContain("requestId: scanRequestId");
    expect(matchBranch).toContain('res.status(422).json({ error: "malware-detected", requestId: scanRequestId })');
    expect(matchBranch).not.toContain("attributions:");
    expect(userFileUploadPanel).not.toMatch(/YARA|scanAttributions|attributions/);
    expect(userFileUploadPanel).toContain("নিরাপত্তা যাচাই সম্পন্ন");
    expect(matchBranch).toContain("durationMs: error.durationMs");
    expect(securitySource).toContain('eq(fileAssets.scanStatus, "clean")');
    expect(securitySource).not.toContain('eq(fileAssets.scanStatus, "infected")');
    expect(storageService).toContain('"X-Request-ID": scanId');
    expect(storageService).toContain("attempt <= 2");
    expect(storageService).toContain("busy.retryable !== true");
    expect(storageService).toContain("scannerVersion");
    expect(storageService).toContain("yaraVersion");
    expect(yaraAuditSource).toContain("requestId: input.requestId");
    expect(yaraAuditSource).toContain("durationMs: Number.isFinite(input.durationMs)");
    expect(yaraAuditSource).toContain("YARA_CIRCUIT_FAILURE_THRESHOLD = 5");
    expect(yaraAuditSource).toContain("interval '60 seconds'");
    expect(yaraCircuitBreakerMigration).toContain("CREATE INDEX IF NOT EXISTS file_scan_history_yara_failure_window_idx");
    expect(yaraCircuitBreakerMigration).toContain("stage = 'yara'");
    expect(server).toContain("isYaraScannerCircuitOpen()");
    expect(vercelFileRoutes).toContain("isYaraScannerCircuitOpen()");
    expect(yaraScannerServer).toContain("SCANNER_VERSION =");
    expect(yaraScannerServer).toContain('"requestId": request_id');
    expect(yaraScannerServer).toContain('"scannerVersion": SCANNER_VERSION');
  });
});
