import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, redactSensitiveText } from "./ledger-safety.mjs";

test("redacts common provider and source-control credentials", () => {
  const samples = [
    "sk-ant-api03-" + "A".repeat(40),
    "sk-proj-" + "B".repeat(40),
    "ghp_" + "C".repeat(36),
    "github_pat_" + "D".repeat(36),
    "AIza" + "E".repeat(35),
    "xoxb-" + "F".repeat(30),
    "Bearer " + "G".repeat(40),
    ["postgres://", "audit", ":", "secret", "@db.example.test:5432/app"].join(""),
    ["AK", "IA", "1234567890ABCDEF"].join(""),
  ];
  for (const secret of samples) {
    assert.equal(redactSensitiveText("leak=" + secret).includes(secret), false);
  }
});

test("redacts PEM private-key blocks without leaking their body", () => {
  const begin = ["-----BEGIN ", "PRIVATE KEY", "-----"].join("");
  const end = ["-----END ", "PRIVATE KEY", "-----"].join("");
  const key = begin + "\\n" + "PRIVATE_MATERIAL\\n" + end;
  const result = redactSensitiveText("prefix " + key + " suffix");
  assert.equal(result.includes("PRIVATE_MATERIAL"), false);
  assert.match(result, /\[REDACTED\]/);
});

test("neutralizes formula injection after leading whitespace", () => {
  assert.equal(csvCell("=1+1"), "\"'=1+1\"");
  assert.equal(csvCell("  @SUM(A1:A2)"), "\"'  @SUM(A1:A2)\"");
  assert.equal(csvCell("\t-HYPERLINK(\"https://bad.test\")"), "\"'\t-HYPERLINK(\"\"https://bad.test\"\")\"");
});

test("quotes CSV delimiters and preserves safe text", () => {
  assert.equal(csvCell('safe "quoted", value'), '"safe ""quoted"", value"');
  assert.equal(csvCell("normal commit title"), '"normal commit title"');
});
