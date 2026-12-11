import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subscribeHandler from "./api/subscribe.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

app.set("trust proxy", true);
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.json({ limit: "64kb" }));

app.all("/api/subscribe", (req, res, next) => {
  Promise.resolve(subscribeHandler(req, res)).catch(next);
});

app.get(["/liens", "/coaching"], (_req, res) => {
  res.redirect(302, "/");
});

app.get(["/guide", "/guide.html"], (_req, res) => {
  res.redirect(302, "/#guide-gratuit");
});

function getBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  const proto = req.get("x-forwarded-proto") || req.protocol || "https";
  return `${proto}://${req.get("host")}`;
}

app.get("/robots.txt", (req, res) => {
  const base = getBaseUrl(req);
  res
    .type("text/plain")
    .send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`);
});

app.get("/sitemap.xml", (req, res) => {
  const base = getBaseUrl(req);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${base}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`;
  res.type("application/xml").send(xml);
});

const BLOCKED_PREFIXES = ["/api/", "/lib/", "/node_modules/", "/private/"];
const BLOCKED_EXACT = new Set([
  "/api",
  "/lib",
  "/node_modules",
  "/private",
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/vercel.json",
]);

app.use((req, res, next) => {
  const reqPath = req.path;
  if (
    reqPath.split("/").some((segment) => segment.startsWith(".")) ||
    BLOCKED_EXACT.has(reqPath) ||
    BLOCKED_PREFIXES.some((prefix) => reqPath.startsWith(prefix))
  ) {
    return res.status(404).send("Not found");
  }
  next();
});

app.use(
  "/assets",
  express.static(path.join(__dirname, "assets"), {
    maxAge: "7d",
  })
);

app.use(
  express.static(__dirname, {
    extensions: ["html"],
    index: "index.html",
  })
);

app.use((err, _req, res, _next) => {
  console.error("Server error:", err);
  if (!res.headersSent) {
    res.status(500).json({ ok: false, error: "Erreur interne du serveur." });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Laviedhom server running at http://${HOST}:${PORT}`);
});
