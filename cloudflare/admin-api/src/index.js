const ALLOWED_FILES = new Set([
  "content/site.yml",
  "content/design.yml",
  "content/future.yml"
]);
const MAX_BODY_BYTES = 180_000;
const encoder = new TextEncoder();

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra }
  });
}
function b64urlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function decodePart(value) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(value)));
}
async function verifyAccessJwt(request, env) {
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  let header, payload;
  try { header = decodePart(parts[0]); payload = decodePart(parts[1]); } catch { return false; }
  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== "https://" + env.ACCESS_TEAM_DOMAIN) return false;
  if (!Array.isArray(payload.aud) || !payload.aud.includes(env.ACCESS_AUD)) return false;
  if (typeof payload.exp !== "number" || payload.exp <= now) return false;
  if (typeof payload.nbf === "number" && payload.nbf > now + 60) return false;
  if (header.alg !== "RS256" || typeof header.kid !== "string") return false;
  let certs;
  try {
    const response = await fetch("https://" + env.ACCESS_TEAM_DOMAIN + "/cdn-cgi/access/certs", {
      headers: { "accept": "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!response.ok) return false;
    certs = await response.json();
  } catch { return false; }
  const jwk = (certs.keys || []).find((key) => key.kid === header.kid);
  if (!jwk) return false;
  try {
    const key = await crypto.subtle.importKey(
      "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
    );
    const signingInput = encoder.encode(parts[0] + "." + parts[1]);
    return await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), signingInput
    );
  } catch { return false; }
}
function allowedOrigin(request, env) {
  const origin = request.headers.get("origin");
  const allowed = (env.ALLOWED_ORIGINS || "https://blonskyipavlo.online")
    .split(",").map((item) => item.trim()).filter(Boolean);
  return origin && allowed.includes(origin) ? origin : null;
}
function corsHeaders(origin) {
  return origin ? {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, PUT, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "600",
    "vary": "Origin"
  } : {};
}
function safePath(path) {
  return typeof path === "string" && ALLOWED_FILES.has(path) && !path.includes("..");
}
async function githubRequest(path, env, init = {}) {
  const url = "https://api.github.com/repos/" + env.GITHUB_OWNER + "/" +
    env.GITHUB_REPO + "/contents/" + path.split("/").map(encodeURIComponent).join("/") +
    "?ref=" + encodeURIComponent(env.GITHUB_BRANCH || "main");
  return fetch(url, {
    ...init,
    headers: {
      "accept": "application/vnd.github+json",
      "authorization": "Bearer " + env.GITHUB_TOKEN,
      "x-github-api-version": "2022-11-28",
      "user-agent": "BLONSKYI-Control-Center",
      ...(init.headers || {})
    }
  });
}
function decodeGithubContent(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function encodeGithubContent(value) {
  const bytes = encoder.encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);
    const cors = corsHeaders(origin);
    const headers = {
      ...cors,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store"
    };
    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403, headers });
      return new Response(null, { status: 204, headers });
    }
    if (!["GET", "PUT"].includes(request.method)) {
      return json({ error: "Method not allowed" }, 405, headers);
    }
    if (request.headers.has("origin") && !origin) return json({ error: "Origin not allowed" }, 403, headers);
    if (!await verifyAccessJwt(request, env)) return json({ error: "Authentication required" }, 401, headers);
    if (!env.GITHUB_TOKEN || !env.GITHUB_OWNER || !env.GITHUB_REPO) {
      return json({ error: "Admin API is not configured" }, 503, headers);
    }
    if (url.pathname === "/api/v1/status" && request.method === "GET") {
      return json({ ok: true, service: "BLONSKYI Admin API", version: 1 }, 200, headers);
    }
    if (url.pathname === "/api/v1/publish" && request.method === "POST") {
      const branch = env.GITHUB_BRANCH || "admin-content-draft";
      const query = new URLSearchParams({ state: "open", head: env.GITHUB_OWNER + ":" + branch, base: "main" });
      const existingResponse = await fetch(
        "https://api.github.com/repos/" + env.GITHUB_OWNER + "/" + env.GITHUB_REPO + "/pulls?" + query,
        { headers: {
          "accept": "application/vnd.github+json",
          "authorization": "Bearer " + env.GITHUB_TOKEN,
          "x-github-api-version": "2022-11-28",
          "user-agent": "BLONSKYI-Control-Center"
        }}
      );
      if (!existingResponse.ok) return json({ error: "Could not check publication request", status: existingResponse.status }, 502, headers);
      const openPulls = await existingResponse.json();
      if (openPulls.length) {
        return json({ ok: true, pull_request: openPulls[0].html_url, number: openPulls[0].number, existing: true }, 200, headers);
      }
      const createResponse = await fetch(
        "https://api.github.com/repos/" + env.GITHUB_OWNER + "/" + env.GITHUB_REPO + "/pulls",
        {
          method: "POST",
          headers: {
            "accept": "application/vnd.github+json",
            "authorization": "Bearer " + env.GITHUB_TOKEN,
            "content-type": "application/json",
            "x-github-api-version": "2022-11-28",
            "user-agent": "BLONSKYI-Control-Center"
          },
          body: JSON.stringify({
            title: "Оновлення сайту BLONSKYI з Control Center",
            body: "Автоматично сформований запит на публікацію перевірених змін контенту та дизайну. Перевірте diff перед злиттям.",
            head: branch,
            base: "main"
          })
        }
      );
      const created = await createResponse.json();
      if (!createResponse.ok) return json({ error: "Could not create publication request", status: createResponse.status }, 502, headers);
      return json({ ok: true, pull_request: created.html_url, number: created.number, existing: false }, 201, headers);
    }
    if (url.pathname !== "/api/v1/file") return json({ error: "Not found" }, 404, headers);
    if (request.method === "GET") {
      const path = url.searchParams.get("path");
      if (!safePath(path)) return json({ error: "File is not editable through this API" }, 400, headers);
      const response = await githubRequest(path, env);
      if (!response.ok) return json({ error: "GitHub read failed", status: response.status }, 502, headers);
      const file = await response.json();
      return json({ path, sha: file.sha, content: decodeGithubContent(file.content || "") }, 200, headers);
    }
    const length = Number(request.headers.get("content-length") || 0);
    if (length > MAX_BODY_BYTES) return json({ error: "Payload too large" }, 413, headers);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400, headers); }
    if (!safePath(body.path) || typeof body.content !== "string" ||
        typeof body.sha !== "string" || !body.sha || body.content.length > MAX_BODY_BYTES) {
      return json({ error: "Invalid file, content, or SHA" }, 400, headers);
    }
    const response = await githubRequest(body.path, env, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "Update " + body.path + " via BLONSKYI Control Center",
        content: encodeGithubContent(body.content),
        sha: body.sha,
        branch: env.GITHUB_BRANCH || "main"
      })
    });
    const result = await response.json();
    if (response.status === 409 || response.status === 422) {
      return json({ error: "Revision conflict: reload the latest file before saving", status: response.status }, 409, headers);
    }
    if (!response.ok) return json({ error: "GitHub write failed", status: response.status }, 502, headers);
    return json({
      ok: true,
      path: body.path,
      sha: result.content && result.content.sha,
      commit: result.commit && result.commit.sha
    }, 200, headers);
  }
};
