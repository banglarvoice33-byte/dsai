import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261202093449_revoke_client_workspace_membership_writes.sql", import.meta.url), "utf8");
const dockerAvailable = spawnSync("docker", ["info"], { stdio: "ignore" }).status === 0;
const containerName = `dsai-workspace-membership-${process.pid}-${randomUUID().slice(0, 8)}`;

function waitForFinalPostgresStartup() {
  const deadline = Date.now() + 30_000;
  const initComplete = "PostgreSQL init process complete; ready for start up.";
  const serverReady = "database system is ready to accept connections";

  while (Date.now() < deadline) {
    const logs = spawnSync("docker", ["logs", containerName], { encoding: "utf8" });
    const output = `${logs.stdout ?? ""}\\n${logs.stderr ?? ""}`;
    const initCompleteAt = output.lastIndexOf(initComplete);
    const finalReadyAt = initCompleteAt < 0 ? -1 : output.indexOf(serverReady, initCompleteAt + initComplete.length);

    if (finalReadyAt >= initCompleteAt && initCompleteAt >= 0) {
      const ready = spawnSync("docker", ["exec", containerName, "pg_isready", "-U", "postgres", "-d", "dsai_workspace_test"], { stdio: "ignore" });
      if (ready.status === 0) return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  }
  throw new Error("POSTGRES_FINAL_STARTUP_TIMEOUT");
}

function psql(statement: string, database = "dsai_workspace_test") {
  waitForFinalPostgresStartup();
  return execFileSync("docker", [
    "exec", "-i", containerName,
    "psql", "-q", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-F", "|",
    "-U", "postgres", "-d", database,
  ], { input: statement, encoding: "utf8", maxBuffer: 1024 * 1024 }).trim();
}

describe.skipIf(!dockerAvailable)("workspace membership authorization migration", () => {
  beforeAll(async () => {
    execFileSync("docker", [
      "run", "--detach", "--rm", "--name", containerName,
      "-e", "POSTGRES_PASSWORD=ci-workspace-test-password",
      "-e", "POSTGRES_DB=dsai_workspace_test",
      "postgres:17.6-alpine",
    ], { stdio: "ignore" });

    waitForFinalPostgresStartup();

    psql(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      CREATE TABLE public.workspaces (
        id uuid PRIMARY KEY,
        created_by uuid NOT NULL
      );
      CREATE TABLE public.workspace_members (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        user_id uuid NOT NULL,
        role text NOT NULL CHECK (role IN ('owner', 'member')),
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (workspace_id, user_id)
      );
      ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_members TO authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_members TO service_role;
      CREATE POLICY insert_own_memberships ON public.workspace_members
        FOR INSERT TO authenticated
        WITH CHECK (user_id = auth.uid() AND role = 'owner');
      CREATE POLICY select_own_memberships ON public.workspace_members
        FOR SELECT TO authenticated
        USING (user_id = auth.uid());
      INSERT INTO public.workspaces (id, created_by) VALUES
        ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111'),
        ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222');
      INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES
        ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner'),
        ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'owner');
    `);
    psql("CREATE DATABASE dsai_workspace_missing;");
    psql(migration);
    psql(migration, "dsai_workspace_missing");
  }, 90_000);

  afterAll(() => {
    try {
      execFileSync("docker", ["rm", "--force", containerName], { stdio: "ignore" });
    } catch {
      // The container is also started with --rm.
    }
  });

  it("removes browser write privileges while retaining owner-scoped reads", () => {
    const privileges = psql(`
      SELECT
        has_table_privilege('authenticated', 'public.workspace_members', 'SELECT')::text,
        has_table_privilege('authenticated', 'public.workspace_members', 'INSERT')::text,
        has_table_privilege('authenticated', 'public.workspace_members', 'UPDATE')::text,
        has_table_privilege('authenticated', 'public.workspace_members', 'DELETE')::text,
        has_table_privilege('anon', 'public.workspace_members', 'INSERT')::text,
        has_table_privilege('service_role', 'public.workspace_members', 'INSERT')::text,
        has_table_privilege('service_role', 'public.workspace_members', 'UPDATE')::text,
        has_table_privilege('service_role', 'public.workspace_members', 'DELETE')::text;
    `);
    expect(privileges).toBe("true|false|false|false|false|true|true|true");

    const ownRows = psql(`
      SET ROLE authenticated;
      SET request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
      SELECT count(*) FROM public.workspace_members;
      RESET ROLE;
    `);
    expect(ownRows).toBe("1");
  });

  it("rejects an authenticated user's attempt to self-assign owner in another workspace", () => {
    expect(() => psql(`
      SET ROLE authenticated;
      SET request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
      INSERT INTO public.workspace_members (workspace_id, user_id, role)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              '11111111-1111-4111-8111-111111111111', 'owner');
    `)).toThrow();
  });

  it("is safe on a clean install before workspace_members exists", () => {
    const missing = psql(
      "SELECT (to_regclass('public.workspace_members') IS NULL)::text;",
      "dsai_workspace_missing",
    );
    expect(missing).toBe("true");
    expect(migration).toContain("to_regclass('public.workspace_members')");
  });

  it("removes the vulnerable owner-self-insert policy", () => {
    const policy = psql(`
      SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'workspace_members'
        AND policyname = 'insert_own_memberships';
    `);
    expect(policy).toBe("0");
    expect(migration).toContain("REVOKE INSERT, UPDATE, DELETE");
    expect(migration).toContain("DROP POLICY IF EXISTS insert_own_memberships");
  });
});
