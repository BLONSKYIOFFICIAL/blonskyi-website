import { readFileSync, existsSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const js = readFileSync("assets/js/main.js", "utf8");
const css = readFileSync("assets/css/style.css", "utf8");

const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map((match) => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicates.length) throw new Error("Duplicate HTML IDs: " + [...new Set(duplicates)].join(", "));

const knownFutureIds = new Set([
  "concerts", "tours_ukraine", "tours_europe", "advertising", "collaborations"
]);
const idSet = new Set(ids);
const anchors = [...html.matchAll(/href=["']#([^"']+)["']/g)].map((match) => match[1]);
const missingAnchors = anchors.filter((id) => !idSet.has(id) && !knownFutureIds.has(id));
if (missingAnchors.length) throw new Error("Broken internal anchors: " + [...new Set(missingAnchors)].join(", "));

for (const asset of ["assets/js/main.js", "assets/css/style.css", "assets/favicon.svg"]) {
  if (!existsSync(asset)) throw new Error("Missing local asset: " + asset);
}

for (const key of ["concerts", "tours_ukraine", "tours_europe", "advertising", "collaborations"]) {
  if (!js.includes(key)) throw new Error("Future module is not wired into the site: " + key);
}

if (!html.includes('property="og:image" content="https://')) {
  throw new Error("Static Open Graph image is missing");
}
if (!css.includes("[hidden] { display: none !important; }")) {
  throw new Error("Hidden module accessibility rule is missing");
}

console.log("HTML structure, internal anchors, assets, future modules and social metadata: OK");
