#!/usr/bin/env node
/**
 * Read-only DSAI commit / pull-request impact ledger.
 * Writes Markdown and CSV artifacts only; never changes refs, PRs, deployments,
 * databases, user data, or provider settings.
 *
 * git cherry measures patch equivalence, not semantic equivalence. A unique
 * patch is a review signal, never an automatic merge recommendation.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { csvCell, redactSensitiveText } from "./ledger-safety.mjs";

const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;
const api = process.env.GITHUB_API_URL || "https://api.github.com";
const outputDir = process.env.LEDGER_OUTPUT || "artifacts/commit-pr-impact";
const commitLimit = Number.parseInt(process.env.COMMIT_LIMIT || "41", 10);

if (!repo || !token) throw new Error("GITHUB_REPOSITORY and GITHUB_TOKEN are required");
if (!Number.isInteger(commitLimit) || commitLimit < 1 || commitLimit > 500) {
  throw new Error("COMMIT_LIMIT must be an integer between 1 and 500");
}

function git(args, options = {}) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  }).trimEnd();
}

async function github(path, attempt = 0) {
  const response = await fetch(new URL(path, api), {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "dsai-read-only-impact-ledger",
    },
    signal: AbortSignal.timeout(25000),
  });
  if ((response.status === 429 || response.status >= 500) && attempt < 3) {
    const retryAfter = Number(response.headers.get("retry-after") || 0);
    await new Promise(resolve => setTimeout(resolve, Math.max(retryAfter * 1000, 1000 * 2 ** attempt)));
    return github(path, attempt + 1);
  }
  if (!response.ok) {
    const body = (await response.text()).slice(0, 1000);
    throw new Error("GitHub API " + response.status + " for " + path + ": " + body);
  }
  return response.json();
}

function classify(paths, subject = "") {
  const categories = new Set();
  for (const path of paths) {
    if (/^client\/(src\/)?(pages|components|contexts|hooks|lib)\//.test(path)) categories.add("UI/UX");
    if (/^(server|api|shared)\//.test(path)) categories.add("Backend/API");
    if (/^supabase\//.test(path) || /\.(sql|prisma)$/.test(path)) categories.add("Database/Migrations");
    if (/security|auth|permission|policy|secret|scanner|yara|cors|rate.?limit/i.test(path)) categories.add("Security");
    if (/^\.github\/workflows\//.test(path) || /^(scripts|\.github)\//.test(path)) categories.add("CI/Automation");
    if (/^(docs|README|CHANGELOG|.*\.md$)/i.test(path)) categories.add("Documentation");
    if (/^(android|desktop|ios|electron|native|release)\//.test(path)) categories.add("Native/Release");
    if (/test|spec\./i.test(path)) categories.add("Tests");
    if (/package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock/.test(path)) categories.add("Dependencies");
  }
  if (!categories.size) categories.add(/test/i.test(subject) ? "Tests" : "Other");
  return [...categories].join("; ");
}

function getCommitFiles(sha) {
  const parents = git(["rev-list", "--parents", "-n", "1", sha]).split(" ");
  const raw = parents.length > 2
    ? git(["diff", "--name-status", "-M", sha + "^1", sha])
    : git(["show", "--format=", "--name-status", "-M", sha]);
  return raw.split("\n").filter(Boolean).flatMap(line => {
    const fields = line.split("\t");
    return fields.length > 2 ? fields.slice(1) : [fields.at(-1)];
  });
}

function getCommitStats(sha) {
  const parents = git(["rev-list", "--parents", "-n", "1", sha]).split(" ");
  const raw = parents.length > 2
    ? git(["diff", "--numstat", sha + "^1", sha])
    : git(["show", "--format=", "--numstat", sha]);
  let additions = 0;
  let deletions = 0;
  for (const line of raw.split("\n").filter(Boolean)) {
    const [add, del] = line.split("\t");
    if (/^\d+$/.test(add)) additions += Number(add);
    if (/^\d+$/.test(del)) deletions += Number(del);
  }
  return { additions, deletions };
}

async function listAllPullRequests() {
  const all = [];
  for (let page = 1; page <= 20; page += 1) {
    const batch = await github("/repos/" + repo + "/pulls?state=all&per_page=100&page=" + page + "&sort=updated&direction=desc");
    all.push(...batch);
    if (batch.length < 100) return all;
  }
  throw new Error("PR inventory exceeded 2,000 records; refusing to silently truncate");
}

async function fetchAllPages(path) {
  const items = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await github(path + "?per_page=100&page=" + page);
    items.push(...batch);
    if (batch.length < 100) return items;
  }
  throw new Error("Discussion pagination exceeded 1,000 records for " + path);
}

async function getPrDiscussion(pr) {
  const base = "/repos/" + repo;
  const [comments, reviews, inlineComments] = await Promise.all([
    fetchAllPages(base + "/issues/" + pr.number + "/comments"),
    fetchAllPages(base + "/pulls/" + pr.number + "/reviews"),
    fetchAllPages(base + "/pulls/" + pr.number + "/comments"),
  ]);
  const discussion = [
    ...comments.map(item => "[comment] " + (item.user?.login || "unknown") + ": " + redactSensitiveText(item.body || "")),
    ...inlineComments.map(item => "[inline " + (item.path || "file") + "] " + (item.user?.login || "unknown") + ": " + redactSensitiveText(item.body || "")),
  ];
  const reviewSummary = reviews.map(item =>
    (item.user?.login || "unknown") + "=" + (item.state || "COMMENTED")
  ).join("; ");
  return { discussion: discussion.join("\\n"), reviewSummary };
}

async function comparePr(pr) {
  const ref = "refs/remotes/ledger/pr-" + pr.number;
  try {
    git(["fetch", "--no-tags", "--quiet", "origin", "+refs/pull/" + pr.number + "/head:" + ref]);
    const cherry = git(["cherry", "-v", "origin/main", ref]);
    const lines = cherry.split("\n").filter(Boolean);
    const plus = lines.filter(line => line.startsWith("+")).length;
    const minus = lines.filter(line => line.startsWith("-")).length;
    let result;
    if (plus > 0) result = "unique-patch-present";
    else if (minus > 0) result = "patch-equivalent-to-main";
    else {
      try {
        git(["merge-base", "--is-ancestor", ref, "origin/main"]);
        result = "head-is-ancestor-of-main";
      } catch {
        result = "no-cherry-differences-inconclusive";
      }
    }
    return { result, plus, minus, comparedCommits: lines.length, error: "" };
  } catch (error) {
    return { result: "inconclusive-fetch-or-compare-failure", plus: "", minus: "", comparedCommits: "", error: String(error).slice(0, 500) };
  }
}

function formatPrRow(pr, comparison, discussion = { discussion: "", reviewSummary: "" }) {
  const merged = Boolean(pr.merged_at);
  return {
    number: pr.number, title: redactSensitiveText(pr.title), state: pr.state, merged,
    mergedAt: pr.merged_at || "", closedAt: pr.closed_at || "",
    base: pr.base?.ref || "", head: pr.head?.ref || "", headSha: pr.head?.sha || "",
    url: pr.html_url, body: redactSensitiveText(pr.body || ""),
    changedFiles: pr.changed_files ?? "", additions: pr.additions ?? "", deletions: pr.deletions ?? "",
    discussion: discussion.discussion, reviewSummary: discussion.reviewSummary,
    comparison: merged ? "already-merged" : comparison.result,
    uniquePatchCommits: comparison.plus, equivalentPatchCommits: comparison.minus,
    comparedCommits: comparison.comparedCommits, comparisonError: comparison.error,
  };
}

mkdirSync(outputDir, { recursive: true });
git(["fetch", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"]);
const mainSha = git(["rev-parse", "origin/main"]);
const commitLines = git(["log", "--first-parent", "-" + commitLimit, "--format=%H%x09%P%x09%s", "origin/main"])
  .split("\n").filter(Boolean);

const commits = commitLines.map(line => {
  const [sha, parent, ...subjectParts] = line.split("\t");
  const subject = redactSensitiveText(subjectParts.join("\t"));
  const message = redactSensitiveText(git(["show", "-s", "--format=%B", sha]));
  const files = getCommitFiles(sha);
  const stats = getCommitStats(sha);
  const prMatch = subject.match(/#(\d+)\b/);
  return {
    sha, shortSha: sha.slice(0, 12), parent, subject, message,
    pr: prMatch?.[1] || "", categories: classify(files, subject), files,
    additions: stats.additions, deletions: stats.deletions,
  };
});

const allPrs = await listAllPullRequests();
const unmerged = allPrs.filter(pr => !pr.merged_at);
const comparisons = [];
const discussions = [];
for (const pr of unmerged) {
  comparisons.push(await comparePr(pr));
  discussions.push(await getPrDiscussion(pr));
}
const prRows = allPrs.map(pr => {
  if (pr.merged_at) return formatPrRow(pr, {
    result: "already-merged", plus: "", minus: "", comparedCommits: "", error: "",
  });
  const index = unmerged.findIndex(item => item.number === pr.number);
  return formatPrRow(pr, comparisons[index], discussions[index]);
});

const commitHeader = ["sha","parent","subject","message","associated_pr","categories","files","additions","deletions"];
const commitCsv = [
  commitHeader.map(csvCell).join(","),
  ...commits.map(c => [c.sha,c.parent,c.subject,c.message,c.pr,c.categories,c.files.join(" | "),c.additions,c.deletions].map(csvCell).join(",")),
].join("\n") + "\n";

const prHeader = ["number","title","body","state","merged","mergedAt","closedAt","base","head","headSha","url","changedFiles","additions","deletions","reviewSummary","discussion","comparison","uniquePatchCommits","equivalentPatchCommits","comparedCommits","comparisonError"];
const prCsv = [
  prHeader.map(csvCell).join(","),
  ...prRows.map(p => [p.number,p.title,p.body,p.state,p.merged,p.mergedAt,p.closedAt,p.base,p.head,p.headSha,p.url,p.changedFiles,p.additions,p.deletions,p.reviewSummary,p.discussion,p.comparison,p.uniquePatchCommits,p.equivalentPatchCommits,p.comparedCommits,p.comparisonError].map(csvCell).join(",")),
].join("\n") + "\n";

const unique = prRows.filter(p => p.comparison === "unique-patch-present");
const equivalent = prRows.filter(p => p.comparison === "patch-equivalent-to-main" || p.comparison === "head-is-ancestor-of-main");
const inconclusive = prRows.filter(p => p.comparison.startsWith("inconclusive") || p.comparison === "no-cherry-differences-inconclusive");
const mergedCount = prRows.filter(p => p.merged).length;
const md = [
  "# DSAI Commit + PR Impact Ledger", "",
  "- Repository: " + repo,
  "- Main SHA: " + mainSha,
  "- Generated: " + new Date().toISOString(),
  "- First-parent commits inspected: " + commits.length,
  "- Pull requests inventoried: " + prRows.length + " (" + mergedCount + " merged, " + unmerged.length + " unmerged)", "",
  "> Read-only evidence report. Patch equivalence is not semantic equivalence. A unique patch is not an automatic merge recommendation. Production deployment SHA, live browser behaviour, Supabase migration state, and security configuration are not verified by this workflow.", "",
  "## Commit impact", "",
  "| SHA | PR | Category | + / - | Subject |",
  "|---|---:|---|---:|---|",
  ...commits.map(c => "| " + c.shortSha + " | " + (c.pr ? "#" + c.pr : "—") + " | " + c.categories + " | " + c.additions + "/" + c.deletions + " | " + c.subject.replaceAll("|","\\|") + " |"),
  "", "## Unmerged PR cross-check", "",
  "| PR | State | Patch comparison | Unique / equivalent commits | Title |",
  "|---:|---|---|---:|---|",
  ...prRows.filter(p => !p.merged).map(p => "| [#" + p.number + "](" + p.url + ") | " + p.state + " | " + p.comparison + " | " + p.uniquePatchCommits + "/" + p.equivalentPatchCommits + " | " + p.title.replaceAll("|","\\|") + " |"),
  "", "## Owner and reviewer discussion signals", "",
  ...prRows.filter(p => !p.merged && (p.discussion || p.reviewSummary)).map(p => "- #" + p.number + ": " + (p.reviewSummary || "No submitted review") + (p.discussion ? " — " + p.discussion.replaceAll("\\n", " ").slice(0, 240) : "")),
  "",  "", "## Review queues", "",
  "- Unique patch present: " + unique.length + ". Inspect PR diff and owner intent; do not merge automatically.",
  "- Patch-equivalent or head ancestor: " + equivalent.length + ". Check partial cherry-picks and follow-up changes before closing as superseded.",
  "- Inconclusive: " + inconclusive.length + ". Resolve fetch/compare failures manually.", "",
  "## Evidence boundaries", "",
  "- First-parent history is deliberately distinct from the full reachable commit graph.",
  "- Categories are path-based heuristics, not proof of runtime behaviour.",
  "- git cherry compares patch equivalence; it ignores merge commits and cannot prove semantic equivalence or functional completeness.",
  "- PR inventory uses GitHub's pull-request API and PR head refs. Closed PRs may still contain unique work.",
  "- No database, deployment, provider billing, user data, secrets, or production browser was touched.",
].join("\n") + "\n";

writeFileSync(join(outputDir, "commit-impact.md"), md);
writeFileSync(join(outputDir, "commit-impact.csv"), commitCsv);
writeFileSync(join(outputDir, "unmerged-pr-audit.csv"), prCsv);
console.log("Ledger generated at " + outputDir);
console.log("main=" + mainSha + " first_parent_commits=" + commits.length + " prs=" + prRows.length);
console.log("unmerged=" + unmerged.length + " unique_patch=" + unique.length + " equivalent=" + equivalent.length + " inconclusive=" + inconclusive.length);
