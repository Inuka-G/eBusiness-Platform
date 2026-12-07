const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");

const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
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

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("Set DIRECT_URL or DATABASE_URL in server/.env before running product setup.");
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000,
});

async function setupProducts() {
  const schemaSql = fs.readFileSync(path.join(__dirname, "..", "supabase", "products.sql"), "utf8");
  const seedSql = fs.readFileSync(path.join(__dirname, "..", "supabase", "seed-products.sql"), "utf8");
  const client = await pool.connect();

  try {
    await client.query("begin");
    await client.query(schemaSql);
    await client.query(seedSql);
    await client.query("commit");
    const { rows } = await client.query("select count(*)::int as count from public.products where active = true");
    console.log(`Product table is ready with ${rows[0].count} active catalogue products.`);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

setupProducts()
  .catch((error) => {
    console.error("Could not set up the product table:", error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
