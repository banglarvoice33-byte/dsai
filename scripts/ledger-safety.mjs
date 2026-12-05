/**
 * Safety helpers for the read-only commit/PR ledger.
 *
 * PR text is untrusted input: redact common credential formats before writing
 * evidence artifacts, and neutralize spreadsheet formulas in CSV cells.
 */
const SECRET_PATTERNS = [
  /\\b(?:sk-(?:ant|proj|svcacct|or-v1)-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{24,})\\b/g,
  /\\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\\b/g,
  /\\bAIza[0-9A-Za-z_-]{30,}\\b/g,
  /\\bxox[baprs]-[A-Za-z0-9-]{10,}\\b/g,
  /\\bBearer\\s+[A-Za-z0-9._~+/-]{20,}={0,2}/gi,
  /\\b(?:postgres(?:ql)?|mysql):\\/\\/[^\\s/@:]+(?::[^\\s/@]*)?@[^\\s/]+/gi,
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\\s\\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  /\\bAKIA[0-9A-Z]{16}\\b/g,
];

export function redactSensitiveText(value) {
  let text = String(value ?? "");
  for (const pattern of SECRET_PATTERNS) text = text.replace(pattern, "[REDACTED]");
  return text;
}

/** Quote a CSV cell and neutralize formula-leading values for spreadsheet users. */
export function csvCell(value) {
  let text = redactSensitiveText(value);
  if (/^[\\s]*[=+\\-@]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
