import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const read = path => readFileSync(resolve(root, path), "utf8");
const expectedEmail = "info@banglarvoice24news.com";
const contact = read("shared/contact.ts");

if (!contact.includes(`export const CONTACT_EMAIL = "${expectedEmail}";`)) {
  throw new Error("CANONICAL_CONTACT_EMAIL_MISMATCH");
}

const contactSurfaces = [
  "client/src/pages/Contact.tsx",
  "client/src/pages/Terms.tsx",
  "client/src/pages/Privacy.tsx",
  "client/src/pages/Learn.tsx",
  "client/src/pages/Changelog.tsx",
  "client/src/components/KnowledgeHelp.tsx",
];

for (const path of contactSurfaces) {
  const source = read(path);
  if (!source.includes('import { CONTACT_EMAIL } from "@shared/contact";')) {
    throw new Error(`CONTACT_IMPORT_MISSING:${path}`);
  }
  if (source.includes("SUPPORT_EMAIL") || source.includes(expectedEmail)) {
    throw new Error(`CONTACT_ALIAS_OR_DUPLICATE_ADDRESS:${path}`);
  }
}

const about = read("client/src/pages/About.tsx");
const app = read("client/src/App.tsx");
const sitemap = read("client/public/sitemap.xml");
const html = read("client/index.html");

if (!about.includes('href="/contact"') && !about.includes('href="/contact">')) {
  throw new Error("ABOUT_CONTACT_LINK_MISSING");
}
if (!app.includes('path="/contact"')) {
  throw new Error("PUBLIC_CONTACT_ROUTE_MISSING");
}
if (!sitemap.includes("https://dsai-hub.vercel.app/contact")) {
  throw new Error("CONTACT_SITEMAP_ENTRY_MISSING");
}
if (!html.includes(expectedEmail)) {
  throw new Error("ORGANIZATION_JSONLD_CONTACT_MISSING");
}

console.log("PUBLIC_CONTACT_EMAIL=PASS");
console.log("CONTACT_SURFACES=PASS");
console.log("PUBLIC_CONTACT_ROUTE=PASS");
console.log("CONTACT_SITEMAP=PASS");
console.log("ORGANIZATION_JSONLD_CONTACT=PASS");
