const fs = require("node:fs");
const path = require("node:path");
const express = require("express");

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile();

const app = express();
const port = Number(process.env.PORT || 5050);
const frontendOrigin = process.env.CORS_ORIGIN || process.env.FRONTEND_ORIGIN || "http://localhost:3000";
const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin === frontendOrigin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.get("/api/products", async (_req, res) => {
  if (!supabaseUrl || !supabaseSecretKey) {
    return res.status(503).json({ error: "Product database is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY in server/.env." });
  }

  try {
    const query = new URLSearchParams({
      select: "id,name,category,description,image,image_alt,image_position,options,price_unit",
      active: "eq.true",
      order: "sort_order.asc,name.asc",
    });
    const response = await fetch(`${supabaseUrl}/rest/v1/products?${query}`, {
      headers: {
        apikey: supabaseSecretKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("Supabase products request failed:", response.status, detail);
      return res.status(502).json({ error: "Could not load products from the database." });
    }

    const rows = await response.json();
    return res.json(rows.map((product) => ({
      id: product.id,
      name: product.name,
      category: product.category,
      description: product.description ?? "",
      image: product.image ?? undefined,
      imageAlt: product.image_alt ?? undefined,
      imagePosition: product.image_position ?? undefined,
      options: Array.isArray(product.options) ? product.options : [],
      priceUnit: product.price_unit ?? undefined,
    })));
  } catch (error) {
    console.error("Products API error:", error);
    return res.status(502).json({ error: "Product service is temporarily unavailable." });
  }
});

app.listen(port, () => {
  console.log(`Hasi's Home Made API listening on http://localhost:${port}`);
});
