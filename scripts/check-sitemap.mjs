import fs from "node:fs";

const sitemapPath = "client/public/sitemap.xml";
const robotsPath = "client/public/robots.txt";
const sitemap = fs.readFileSync(sitemapPath, "utf8");
const robots = fs.readFileSync(robotsPath, "utf8");
const errors = [];

if (sitemap.includes("\\n")) errors.push("sitemap contains escaped newline text");
if (!sitemap.trim().startsWith('<?xml version="1.0" encoding="UTF-8"?>')) errors.push("missing XML declaration");
if (!/<urlset\b[^>]*>/.test(sitemap) || !/<\/urlset>\s*$/.test(sitemap)) errors.push("invalid urlset envelope");

const stack = [];
for (const match of sitemap.matchAll(/<\/?([A-Za-z][\w:-]*)\b[^>]*>/g)) {
  const token = match[0];
  const name = match[1];
  if (token.startsWith("</")) {
    if (stack.pop() !== name) errors.push("mismatched XML closing tag: " + name);
  } else if (!token.endsWith("/>")) {
    stack.push(name);
  }
}
if (stack.length) errors.push("unclosed XML tags: " + stack.join(", "));

const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(match => match[1]);
if (!urls.length) errors.push("sitemap has no URLs");
if (lastmods.length !== urls.length) errors.push("each sitemap URL must have exactly one lastmod date");
for (const date of lastmods) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) errors.push("invalid sitemap lastmod date: " + date);
}
if (new Set(urls).size !== urls.length) errors.push("duplicate sitemap URLs");
for (const url of urls) {
  if (!url.startsWith("https://dsai-hub.vercel.app/")) errors.push("non-canonical sitemap host: " + url);
  if (/\/(?:ai-hub|workspace|documents|creative-studio|lead-composer|admin|agents|traces|integration-pilot|auth)(?:\/|$)/.test(new URL(url).pathname)) {
    errors.push("private/member route included in sitemap: " + url);
  }
}
if (!robots.split(/\r?\n/).includes("Disallow: /ai-hub")) errors.push("robots.txt does not disallow member AI Hub route for general crawlers");
if (!robots.includes("User-agent: OAI-SearchBot\nAllow: /\nDisallow: /ai-hub")) errors.push("robots.txt does not disallow member AI Hub route for OAI-SearchBot");

if (errors.length) {
  console.error("SITEMAP_CHECK=FAIL");
  for (const error of errors) console.error("- " + error);
  process.exit(1);
}
console.log("SITEMAP_CHECK=PASS urls=" + urls.length + " xml=balanced private_routes=excluded");
