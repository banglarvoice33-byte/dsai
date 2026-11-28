import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const migrationPath = new URL("../supabase/migrations/20261129120000_workdesk_message_persistence.sql", import.meta.url);
const migrationSql = readFileSync(migrationPath, "utf8");
const providerAttributionMigrationPath = new URL("../supabase/migrations/20261129130000_workdesk_usage_provider_attribution.sql", import.meta.url);
const providerAttributionMigrationSql = readFileSync(providerAttributionMigrationPath, "utf8");
const providerOutcomeMigrationPath = new URL("../supabase/migrations/20261129140000_workdesk_provider_outcome_guard.sql", import.meta.url);
const providerOutcomeMigrationSql = readFileSync(providerOutcomeMigrationPath, "utf8");
const dockerAvailable = spawnSync("docker", ["info"], { stdio: "ignore" }).status === 0;
const containerName = `dsai-message-migration-${process.pid}-${randomUUID().slice(0, 8)}`;

function waitForFinalPostgresStartup() {
  // The official Postgres image starts a temporary server to run init scripts.
  // That server can briefly pass pg_isready before shutting down. Require the
  // final post-init server's own readiness log before accepting pg_isready.
  const deadline = Date.now() + 30_000;
  const initComplete = "PostgreSQL init process complete; ready for start up.";
  const serverReady = "database system is ready to accept connections";

  while (Date.now() < deadline) {
    const logs = spawnSync("docker", ["logs", containerName], { encoding: "utf8" });
    const output = `${logs.stdout ?? ""}\n${logs.stderr ?? ""}`;
    const initCompleteAt = output.lastIndexOf(initComplete);
    const finalReadyAt = initCompleteAt < 0 ? -1 : output.indexOf(serverReady, initCompleteAt + initComplete.length);

    if (finalReadyAt >= initCompleteAt && initCompleteAt >= 0) {
      const ready = spawnSync("docker", [
        "exec", containerName, "pg_isready", "-U", "postgres", "-d", "dsai_message_test",
      ], { stdio: "ignore" });
      if (ready.status === 0) return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
  }
  throw new Error("POSTGRES_FINAL_STARTUP_TIMEOUT");
}

function psql(statement: string) {
  // Never replay a SQL batch after an uncertain connection failure: earlier
  // statements in a multi-statement batch may already have committed.
  waitForFinalPostgresStartup();
  return execFileSync("docker", [
    "exec", "-i", containerName,
    "psql", "-v", "ON_ERROR_STOP=1", "-A", "-t", "-F", "|",
    "-U", "postgres", "-d", "dsai_message_test",
  ], { input: statement, encoding: "utf8", maxBuffer: 2 * 1024 * 1024 }).trim();
}

describe.skipIf(!dockerAvailable)("WorkDesk message persistence migration (isolated PostgreSQL)", () => {
  beforeAll(async () => {
    execFileSync("docker", [
      "run", "--detach", "--rm", "--name", containerName,
      "-e", "POSTGRES_PASSWORD=ci-message-test-password",
      "-e", "POSTGRES_DB=dsai_message_test",
      "postgres:17.6-alpine",
    ], { stdio: "ignore" });

    let ready = false;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      try {
        execFileSync("docker", ["exec", containerName, "pg_isready", "-U", "postgres", "-d", "dsai_message_test"], { stdio: "ignore" });
        ready = true;
        break;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }
    if (!ready) throw new Error("ISOLATED_POSTGRES_NOT_READY");

    psql(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE TABLE public.users (id integer PRIMARY KEY);
      INSERT INTO public.users (id) VALUES (1), (2);
      CREATE SCHEMA private;
      CREATE TABLE private.workdesk_text_conversations (
        id uuid PRIMARY KEY,
        user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        title text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (id, user_id)
      );
      CREATE TABLE private.workdesk_text_tasks (
        id uuid PRIMARY KEY,
        user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        conversation_id uuid NOT NULL,
        prompt text NOT NULL,
        status text NOT NULL,
        provider_charge_status text NOT NULL DEFAULT 'not_applicable',
        result_text text,
        provider text,
        model text,
        error_code text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY (conversation_id, user_id)
          REFERENCES private.workdesk_text_conversations(id, user_id) ON DELETE CASCADE
      );
      INSERT INTO private.workdesk_text_conversations (id, user_id, title)
      VALUES ('11111111-1111-4111-8111-111111111111', 1, 'বাংলা গবেষণা');
      INSERT INTO private.workdesk_text_tasks
        (id, user_id, conversation_id, prompt, status, result_text, provider, model)
      VALUES
        ('22222222-2222-4222-8222-222222222222', 1,
         '11111111-1111-4111-8111-111111111111',
         'বাংলাদেশের কৃষি বিশ্লেষণ করুন', 'completed',
         'কৃষি খাতের বিশ্লেষণ', 'openrouter', 'deepseek/example:free'),
        ('33333333-3333-4333-8333-333333333333', 1,
         '11111111-1111-4111-8111-111111111111',
         'নিরাপদে পুনরায় চেষ্টা', 'failed', NULL, 'openrouter', 'deepseek/example:free'),
        ('44444444-4444-4444-8444-444444444444', 1,
         '11111111-1111-4111-8111-111111111111',
         'অজানা ফলাফল', 'failed', NULL, 'openrouter', 'deepseek/example:free'),
        ('55555555-5555-4555-8555-555555555555', 1,
         '11111111-1111-4111-8111-111111111111',
         'চলমান অনুরোধ', 'running', NULL, 'openrouter', 'deepseek/example:free');
      UPDATE private.workdesk_text_tasks
      SET provider_charge_status = 'not_submitted'
      WHERE id = '33333333-3333-4333-8333-333333333333';
    `);

    psql(migrationSql);
    psql(providerAttributionMigrationSql);
    psql(providerOutcomeMigrationSql);
  }, 90_000);

  afterAll(() => {
    try {
      execFileSync("docker", ["rm", "--force", containerName], { stdio: "ignore" });
    } catch {
      // Cleanup is best-effort; the container is also started with --rm.
    }
  });

  it("backfills distinct user and assistant messages from a completed task", () => {
    const rows = psql(`
      SELECT role || '|' || status || '|' || content
      FROM private.workdesk_conversation_messages
      WHERE task_id = '22222222-2222-4222-8222-222222222222'
      ORDER BY CASE role WHEN 'user' THEN 0 ELSE 1 END;
    `).split("\n");
    expect(rows).toEqual([
      "user|completed|বাংলাদেশের কৃষি বিশ্লেষণ করুন",
      "assistant|completed|কৃষি খাতের বিশ্লেষণ",
    ]);
  });

  it("forces RLS, blocks browser table privileges, and keeps usage events append-only", () => {
    const result = psql(`
      SELECT
        messages.relrowsecurity::text,
        messages.relforcerowsecurity::text,
        has_table_privilege('anon', 'private.workdesk_conversation_messages', 'SELECT')::text,
        has_table_privilege('authenticated', 'private.workdesk_conversation_messages', 'SELECT')::text,
        has_table_privilege('service_role', 'private.workdesk_conversation_messages', 'INSERT')::text,
        has_table_privilege('service_role', 'private.workdesk_usage_events', 'INSERT')::text,
        has_table_privilege('service_role', 'private.workdesk_usage_events', 'UPDATE')::text,
        has_table_privilege('service_role', 'private.workdesk_usage_events', 'DELETE')::text
      FROM pg_class AS messages
      INNER JOIN pg_namespace AS ns ON ns.oid = messages.relnamespace
      WHERE ns.nspname = 'private'
        AND messages.relname = 'workdesk_conversation_messages';
    `);
    expect(result).toBe("true|true|false|false|true|true|false|false");
  });

  it("keeps usage events server-only, owner-linked, and append-only", () => {
    const result = psql(`
      SELECT
        usage_events.relrowsecurity::text,
        usage_events.relforcerowsecurity::text,
        has_table_privilege('anon', usage_events.oid, 'SELECT')::text,
        has_table_privilege('anon', usage_events.oid, 'INSERT')::text,
        has_table_privilege('anon', usage_events.oid, 'UPDATE')::text,
        has_table_privilege('anon', usage_events.oid, 'DELETE')::text,
        has_table_privilege('authenticated', usage_events.oid, 'SELECT')::text,
        has_table_privilege('authenticated', usage_events.oid, 'INSERT')::text,
        has_table_privilege('authenticated', usage_events.oid, 'UPDATE')::text,
        has_table_privilege('authenticated', usage_events.oid, 'DELETE')::text,
        has_table_privilege('service_role', usage_events.oid, 'SELECT')::text,
        has_table_privilege('service_role', usage_events.oid, 'INSERT')::text,
        has_table_privilege('service_role', usage_events.oid, 'UPDATE')::text,
        has_table_privilege('service_role', usage_events.oid, 'DELETE')::text,
        EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = usage_events.oid
            AND conname = 'workdesk_usage_events_task_owner_fk'
        )::text
      FROM pg_class AS usage_events
      INNER JOIN pg_namespace AS ns ON ns.oid = usage_events.relnamespace
      WHERE ns.nspname = 'private'
        AND usage_events.relname = 'workdesk_usage_events';
    `);
    expect(result).toBe("true|true|false|false|false|false|false|false|false|false|true|true|false|false|true");
  });

  it("rejects a message whose user does not own its conversation and task", () => {
    // Use a fresh task id so the task/role unique constraint cannot mask
    // the composite owner foreign-key violation this test is intended to prove.
    psql(`
      INSERT INTO private.workdesk_text_tasks
        (id, user_id, conversation_id, prompt, status)
      VALUES
        ('66666666-6666-4666-8666-666666666666', 1,
         '11111111-1111-4111-8111-111111111111', 'owner isolation test', 'failed');
    `);
    const result = psql(`
      DO $owner_test$
      BEGIN
        BEGIN
          INSERT INTO private.workdesk_conversation_messages
            (user_id, conversation_id, task_id, role, content)
          VALUES
            (2, '11111111-1111-4111-8111-111111111111',
             '66666666-6666-4666-8666-666666666666', 'user', 'spoofed');
          RAISE EXCEPTION 'OWNER_SCOPE_WAS_BYPASSED';
        EXCEPTION WHEN foreign_key_violation THEN
          RAISE NOTICE 'OWNER_COMPOSITE_FK=PASS';
        END;
      END $owner_test$;
    `);
    expect(result).toContain("DO");
    expect(psql("SELECT COUNT(*) FROM private.workdesk_conversation_messages;")).toBe("8");
  });


  it("backfills ambiguous failed and running tasks as non-replayable", () => {
    const result = psql(`
      SELECT id::text || '|' || provider_outcome_status
      FROM private.workdesk_text_tasks
      WHERE id IN (
        '33333333-3333-4333-8333-333333333333',
        '44444444-4444-4444-8444-444444444444',
        '55555555-5555-4555-8555-555555555555'
      )
      ORDER BY id;
    `);
    expect(result).toBe([
      "33333333-3333-4333-8333-333333333333|not_started",
      "44444444-4444-4444-8444-444444444444|unknown",
      "55555555-5555-4555-8555-555555555555|unknown",
    ].join("\n"));
  });

  it("adds archive, pin, soft-delete, and usage metadata without a wallet balance", () => {
    const result = psql(`
      SELECT
        (SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'private'
           AND table_name = 'workdesk_text_conversations'
           AND column_name IN ('pinned_at', 'archived_at', 'deleted_at')),
        (SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'private'
           AND table_name = 'workdesk_text_tasks'
           AND column_name = 'usage_json'),
        (SELECT COUNT(*) FROM information_schema.tables
         WHERE table_schema = 'private'
           AND table_name = 'workdesk_usage_events'),
        (SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = 'private'
           AND table_name = 'workdesk_usage_events'
           AND column_name IN ('upstream_provider', 'provider_request_id'));
    `);
    expect(result).toBe("3|1|1|2");
  });
  it("rolls back task, transcript, and usage writes when provider-completion persistence fails", () => {
    const taskId = "55555555-5555-4555-8555-555555555555";

    // Model a provider request that is in flight before its response is persisted.
    psql(`
      UPDATE private.workdesk_text_tasks
      SET status = 'running',
          provider_charge_status = 'submitted',
          provider_outcome_status = 'in_flight'
      WHERE id = '${taskId}';
      CREATE OR REPLACE FUNCTION private.reject_usage_event_insert()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $failure$
      BEGIN
        RAISE EXCEPTION 'injected_usage_write_failure';
      END;
      $failure$;
      CREATE TRIGGER workdesk_usage_failure_injection
      BEFORE INSERT ON private.workdesk_usage_events
      FOR EACH ROW EXECUTE FUNCTION private.reject_usage_event_insert();
    `);

    // The usage insert fails after task and transcript writes have run. PostgreSQL
    // must roll the entire transaction back; the caller then records the
    // response-received outcome without replaying the provider request.
    expect(() => psql(`
      BEGIN;
      UPDATE private.workdesk_text_tasks
      SET status = 'completed',
          result_text = 'provider response',
          provider_outcome_status = 'response_received',
          provider_charge_status = 'submitted',
          completed_at = now()
      WHERE id = '${taskId}';
      UPDATE private.workdesk_conversation_messages
      SET content = 'provider response', status = 'completed', updated_at = now()
      WHERE task_id = '${taskId}' AND role = 'assistant';
      INSERT INTO private.workdesk_usage_events
        (user_id, task_id, provider, billing_scope, reported, usage_json)
      VALUES
        (1, '${taskId}', 'openrouter', 'platform', false, '{}'::jsonb);
      COMMIT;
    `)).toThrow(/injected_usage_write_failure/);

    // Simulate the worker's fail-closed catch path: preserve the ambiguous
    // provider outcome, but do not mark the task complete or fabricate usage.
    psql(`
      UPDATE private.workdesk_text_tasks
      SET status = 'failed',
          provider_outcome_status = 'response_received',
          provider_charge_status = 'submitted',
          error_code = 'COMPLETION_PERSISTENCE_FAILED',
          updated_at = now()
      WHERE id = '${taskId}';
    `);

    expect(psql(`
      SELECT status || '|' || COALESCE(result_text, '<null>') || '|' ||
        provider_outcome_status || '|' || provider_charge_status
      FROM private.workdesk_text_tasks WHERE id = '${taskId}';
    `)).toBe("failed|<null>|response_received|submitted");
    expect(psql(`
      SELECT status || '|' || content
      FROM private.workdesk_conversation_messages
      WHERE task_id = '${taskId}' AND role = 'assistant';
    `)).toBe("running|");
    expect(psql(`
      SELECT COUNT(*)::text FROM private.workdesk_usage_events WHERE task_id = '${taskId}';
    `)).toBe("0");
    expect(psql(`
      SELECT COUNT(*)::text
      FROM private.workdesk_text_tasks AS task
      WHERE task.id = '${taskId}'
        AND task.provider_outcome_status IN ('unknown', 'response_received')
        AND NOT EXISTS (
          SELECT 1 FROM private.workdesk_usage_events AS event
          WHERE event.task_id = task.id AND event.user_id = task.user_id
        );
    `)).toBe("1");

    psql(`
      DROP TRIGGER workdesk_usage_failure_injection ON private.workdesk_usage_events;
      DROP FUNCTION private.reject_usage_event_insert();
    `);
  });

});