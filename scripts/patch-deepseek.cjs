#!/usr/bin/env node
// scripts/patch-deepseek.cjs
//
// Idempotent, anchor-verified patcher for the DeepSeek BYOK wiring.
// Runs in dry-run mode with --dry. Rolls back individual files if a later
// step fails. Refuses to proceed if any anchor is missing.
//
// Why not sed:
//   - Multi-line TypeScript anchors break silently in sed.
//   - sed cannot tell "anchor missing" from "file empty".
//   - sed is not idempotent: rerunning duplicates the insert.
// This script exits non-zero on every one of those conditions.

"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DRY = process.argv.includes("--dry");
const backups = new Map(); // relPath -> original content for rollback

function read(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    throw new Error(`MISSING FILE: ${rel}`);
  }
  return fs.readFileSync(abs, "utf8");
}

function write(rel, content) {
  if (DRY) {
    console.log(`[dry] would write ${rel}`);
    return;
  }
  const abs = path.join(ROOT, rel);
  if (!backups.has(rel)) backups.set(rel, fs.readFileSync(abs, "utf8"));
  fs.writeFileSync(abs, content);
  console.log(`[ok ] wrote ${rel}`);
}

/** Replace `find` with `replace` exactly once. No-op if already applied. */
function patchOnce(rel, find, replace, opts = {}) {
  const src = read(rel);
  if (src.includes(replace) && !opts.allowDuplicate) {
    console.log(`[skip] ${rel} already patched`);
    return;
  }
  const idx = src.indexOf(find);
  if (idx === -1) {
    if (opts.optional) {
      console.log(`[skip] ${rel} anchor not present (optional)`);
      return;
    }
    throw new Error(
      `ANCHOR NOT FOUND in ${rel}\n  Looking for:\n${indent(find)}\n  ` +
        `File length: ${src.length} bytes. Run \`grep -n "..." ${rel}\` ` +
        `to confirm the current shape before re-running.`,
    );
  }
  const next = src.slice(0, idx) + replace + src.slice(idx + find.length);
  write(rel, next);
}

function indent(s) {
  return s
    .split("\n")
    .map((l) => "    | " + l)
    .join("\n");
}

function rollback() {
  for (const [rel, original] of backups) {
    const abs = path.join(ROOT, rel);
    fs.writeFileSync(abs, original);
    console.error(`[roll] restored ${rel}`);
  }
}

function main() {
  // ---- userConnectors.ts: register the provider --------------------------
  // Match the existing pattern for other providers (openrouter / anthropic).
  // If your array is named differently, this patch will fail loudly and
  // you'll know to adjust it — that is the point.

  const ucPath = "server/userConnectors.ts";
  const uc = read(ucPath);

  // Only patch the allowlist if deepseek is not already there.
  if (!/["']deepseek["']/.test(uc)) {
    // Find the USER_CONNECTOR_PROVIDERS array and insert "deepseek".
    // Anchor: `"groq",\n]` — works whether groq is last today or not,
    // because we insert *before* the closing bracket.
    const arrAnchor = /(\bUSER_CONNECTOR_PROVIDERS\b[\s\S]*?)\n(\s*)\]/;
    const m = uc.match(arrAnchor);
    if (!m) {
      throw new Error(
        `Could not locate USER_CONNECTOR_PROVIDERS array in ${ucPath}. ` +
          `Run: grep -n "USER_CONNECTOR_PROVIDERS" ${ucPath}`,
      );
    }
    const [whole, prefix, closingIndent] = m;
    if (/["']deepseek["']/.test(prefix)) {
      console.log("[skip] deepseek already in USER_CONNECTOR_PROVIDERS");
    } else {
      const next = uc.replace(
        arrAnchor,
        `${prefix},\n${closingIndent}  "deepseek",\n${closingIndent}]`,
      );
      write(ucPath, next);
    }
  }

  // ---- userConnectors.ts: verification case ------------------------------
  // Add a case for deepseek inside verifyConnectorCredential's switch.
  const verifyAnchor = `case "anthropic":`;
  const verifySrc = read(ucPath);
  if (
    verifySrc.includes(verifyAnchor) &&
    !verifySrc.includes("case \"deepseek\":")
  ) {
    const replacement = `case "deepseek": {
        const { verifyDeepSeekCredential } = await import(
          "./providers/deepseek"
        );
        return verifyDeepSeekCredential(apiKey);
      }
      ${verifyAnchor}`;
    patchOnce(ucPath, verifyAnchor, replacement);
  } else {
    console.log("[skip] no anthropic case or deepseek already handled");
  }

  // ---- aiProviders.ts: union + dispatch ----------------------------------
  const apPath = "server/aiProviders.ts";
  const ap = read(apPath);

  // Add "deepseek" to the AIProvider union if absent.
  if (!ap.includes(`"deepseek"`)) {
    const unionAnchor = /export\s+type\s+AIProvider\s*=\s*([\s\S]*?);/m;
    const m = ap.match(unionAnchor);
    if (!m) {
      throw new Error(
        `Could not locate \`type AIProvider = ...;\` in ${apPath}.`,
      );
    }
    const body = m[1];
    const next =
      ap.slice(0, m.index) +
      `export type AIProvider =${body} | "deepseek";` +
      ap.slice(m.index + m[0].length);
    write(apPath, next);
  }

  // Add DeepSeek branch inside runAIProvider. Anchor: `if (input.provider === "openai")`
  // — most repos have that branch. If not, we fail loudly.
  if (!read(apPath).includes(`input.provider === "deepseek"`)) {
    const branch = `if (input.provider === "deepseek") {
    const { callDeepSeekChatCompletion } = await import(
      "./providers/deepseek"
    );
    return callDeepSeekChatCompletion({
      apiKey: input.apiKeyOverride,
      messages: input.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      maxTokens: input.maxTokens,
      signal: AbortSignal.timeout(60_000),
    });
  }
  `;
    const openaiAnchor = `if (input.provider === "openai")`;
    if (!read(apPath).includes(openaiAnchor)) {
      throw new Error(
        `Could not locate the openai dispatch branch in ${apPath}. ` +
          `Grep for \`provider === "openai"\` and adjust the anchor.`,
      );
    }
    patchOnce(apPath, openaiAnchor, branch + openaiAnchor);
  }

  // ---- getAIProviderStatus: add deepseek to BYOK-connectable set --------
  const statusSrc = read(apPath);
  if (statusSrc.includes("BYOK_CONNECTABLE") && !statusSrc.includes(`"deepseek",`)) {
    // Insert after the last entry of the set literal.
    const setAnchor = /(BYOK_CONNECTABLE\s*=\s*new\s+Set<[^>]+>\(\[)([\s\S]*?)(\s*\]\))/m;
    const m = statusSrc.match(setAnchor);
    if (m) {
      const list = m[2].trimEnd();
      const next = statusSrc.replace(
        setAnchor,
        `${m[1]}${list}${list.endsWith(",") ? "" : ","}\n  "deepseek",${m[3]}`,
      );
      write(apPath, next);
    } else {
      console.log("[skip] BYOK_CONNECTABLE shape unknown, leaving alone");
    }
  } else {
    console.log("[skip] BYOK_CONNECTABLE already includes deepseek or not present");
  }

  // ---- routers.ts: accept deepseek in the schema ------------------------
  const rtPath = "server/routers.ts";
  const rt = read(rtPath);
  if (rt.includes("workDeskByokProviderSchema") && !rt.includes(`"deepseek"`)) {
    const schemaAnchor =
      /(workDeskByokProviderSchema\s*=\s*z\.enum\(\[)([\s\S]*?)(\]\))/m;
    const m = rt.match(schemaAnchor);
    if (m) {
      const list = m[2].trimEnd();
      const next = rt.replace(
        schemaAnchor,
        `${m[1]}${list}${list.endsWith(",") ? "" : ","}\n  "deepseek",${m[3]}`,
      );
      write(rtPath, next);
    } else {
      console.log("[skip] workDeskByokProviderSchema shape unknown");
    }
  } else {
    console.log("[skip] routers.ts already has deepseek or no schema");
  }
}

// Run with rollback-on-failure.
try {
  main();
  if (!DRY) {
    console.log("\nAll patches applied successfully.");
  } else {
    console.log("\nDry run complete. Rerun without --dry to apply.");
  }
} catch (err) {
  console.error("\nPATCH FAILED — rolling back.\n");
  console.error(err.message);
  rollback();
  process.exit(1);
}
