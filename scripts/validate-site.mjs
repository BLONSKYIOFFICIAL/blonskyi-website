import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";

const htmlFiles = [
  "index.html",
  "artist/index.html",
  "pislya-opivnochi/index.html"
];

const knownFutureIds = new Set([
  "concerts", "tours_ukraine", "tours_europe", "advertising", "collaborations"
]);

function fail(message) {
  throw new Error(message);
}

function collectSchemaNodes(value, result = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectSchemaNodes(item, result);
    return result;
  }
  if (!value || typeof value !== "object") return result;
  if (value["@type"]) {
    const types = Array.isArray(value["@type"]) ? value["@type"] : [value["@type"]];
    result.push({ node: value, types });
  }
  if (Array.isArray(value["@graph"])) collectSchemaNodes(value["@graph"], result);
  return result;
}

function resolveLocalReference(reference) {
  const clean = decodeURIComponent(reference.split(/[?#]/, 1)[0]);
  if (!clean || clean === "/") return "index.html";
  const normalized = path.posix.normalize(clean.replace(/^\/+/, ""));
  if (normalized.startsWith("../")) return null;
  if (existsSync(normalized) && statSync(normalized).isFile()) return normalized;
  if (existsSync(normalized) && statSync(normalized).isDirectory() &&
      existsSync(path.posix.join(normalized, "index.html"))) {
    return path.posix.join(normalized, "index.html");
  }
  if (!path.posix.extname(normalized) &&
      existsSync(path.posix.join(normalized, "index.html"))) {
    return path.posix.join(normalized, "index.html");
  }
  return null;
}

for (const file of htmlFiles) {
  if (!existsSync(file)) fail("Missing public page: " + file);
  const html = readFileSync(file, "utf8");
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) {
    fail(file + " has duplicate HTML IDs: " + [...new Set(duplicates)].join(", "));
  }

  const idSet = new Set(ids);
  const references = [...html.matchAll(/\s(?:href|src)=["']([^"']+)["']/gi)]
    .map((match) => match[1].trim());

  for (const reference of references) {
    if (!reference || /^(?:https?:|mailto:|tel:|data:|javascript:|\/\/)/i.test(reference)) continue;
    if (reference === "#") continue;
    if (reference.startsWith("#")) {
      const anchor = reference.slice(1);
      if (!idSet.has(anchor) && !(file === "index.html" && knownFutureIds.has(anchor))) {
        fail(file + " has a broken internal anchor: " + reference);
      }
      continue;
    }
    const localPath = resolveLocalReference(reference);
    if (!localPath) fail(file + " references a missing local file: " + reference);
  }

  const jsonLdBlocks = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const [, source] of jsonLdBlocks) {
    try {
      JSON.parse(source.trim());
    } catch (error) {
      fail(file + " contains invalid JSON-LD: " + error.message);
    }
  }
}

const homepage = readFileSync("index.html", "utf8");
const schemaNodes = [];
for (const [, source] of homepage.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
  const root = JSON.parse(source.trim());
  if (Array.isArray(root["@graph"]) &&
      Object.keys(root).some((key) => !["@context", "@graph"].includes(key))) {
    fail("Homepage JSON-LD graph root must not contain stray entity properties");
  }
  collectSchemaNodes(root, schemaNodes);
}

const videos = schemaNodes.filter(({ types }) => types.includes("VideoObject"));
if (videos.length !== 1) {
  fail("Homepage must contain exactly one VideoObject; found " + videos.length);
}

const video = videos[0].node;
for (const property of ["name", "description", "thumbnailUrl", "uploadDate", "embedUrl"]) {
  if (typeof video[property] !== "string" || !video[property].trim()) {
    fail("Homepage VideoObject is missing required/usable property: " + property);
  }
}
if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(video.uploadDate) ||
    Number.isNaN(Date.parse(video.uploadDate))) {
  fail("VideoObject.uploadDate must be a valid ISO 8601 date or datetime");
}
if (!/^https:\/\/img\.youtube\.com\/vi\/LkoqJX8izeA\//.test(video.thumbnailUrl)) {
  fail("VideoObject thumbnail must match the official YouTube video");
}
if (!video.creator || video.creator.name !== "Павло Блонський") {
  fail("VideoObject must identify the video creator");
}
if (video.contentUrl) {
  fail("Do not use the YouTube watch page as contentUrl; use embedUrl unless a direct video file is hosted");
}
if (!/^https:\/\/www\.youtube-nocookie\.com\/embed\/LkoqJX8izeA(?:[?]|$)/.test(video.embedUrl)) {
  fail("VideoObject embedUrl must match the visible YouTube player");
}
if (!/youtube-nocookie\.com\/embed\/LkoqJX8izeA/.test(homepage)) {
  fail("The structured video is not watchable in the homepage HTML");
}

for (const asset of ["assets/js/main.js", "assets/css/style.css", "assets/favicon.svg", ".pages.yml"]) {
  if (!existsSync(asset)) fail("Missing required site/CMS asset: " + asset);
}

const js = readFileSync("assets/js/main.js", "utf8");
const css = readFileSync("assets/css/style.css", "utf8");
for (const key of ["concerts", "tours_ukraine", "tours_europe", "advertising", "collaborations"]) {
  if (!js.includes(key)) fail("Future module is not wired into the site: " + key);
}
if (!css.includes("[hidden] { display: none !important; }")) {
  fail("Hidden module accessibility rule is missing");
}
if (!homepage.includes('property="og:image" content="https://')) {
  fail("Static Open Graph image is missing");
}

console.log("Public pages, unique IDs, local links/assets, JSON-LD and YouTube VideoObject: OK");
