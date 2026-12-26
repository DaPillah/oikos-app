// Set up a database for local development: apply every file in
// supabase/migrations/ in order, including the synthetic demo seed.
// Usage: npm run db:setup   (reads SUPABASE_DB_URL from .env.local)
//
// Safe to re-run: each applied file is recorded in public.oikos_migrations and
// skipped next time. Refuses a non-local database unless ALLOW_REMOTE_DB_SETUP=1,
// because the migrations load demo data.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("✗ SUPABASE_DB_URL is not set. Run: cp .env.example .env.local");
  process.exit(1);
}
const host = new URL(url).hostname;
const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
if (!local && process.env.ALLOW_REMOTE_DB_SETUP !== "1") {
  console.error(`✗ ${host} is not a local database, and the migrations load demo data.`);
  console.error("  If it is an empty database of your own, run: ALLOW_REMOTE_DB_SETUP=1 npm run db:setup");
  process.exit(1);
}
if ((process.env.AUTH_SECRET ?? "").length < 32) {
  console.warn("! AUTH_SECRET is missing or short, so signing in will fail. Add one:");
  console.warn('  echo "AUTH_SECRET=$(openssl rand -hex 32)" >> .env.local');
}

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

// A freshly started Docker Postgres takes a few seconds to accept connections.
async function connect() {
  for (let attempt = 1; ; attempt++) {
    const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
    try {
      await client.connect();
      return client;
    } catch (e) {
      await client.end().catch(() => {});
      if (/does not support SSL/.test(e.message)) {
        console.error("✗ This Postgres doesn't use SSL. Add ?sslmode=disable to the end of SUPABASE_DB_URL.");
        process.exit(1);
      }
      if (attempt >= 20) {
        console.error(`✗ Could not connect to ${host}: ${e.message}`);
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

const client = await connect();
try {
  await client.query(
    "create table if not exists public.oikos_migrations (filename text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await client.query("select filename from public.oikos_migrations")).rows.map((r) => r.filename),
  );
  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    try {
      await client.query("begin");
      await client.query(readFileSync(join(dir, f), "utf8"));
      await client.query("insert into public.oikos_migrations (filename) values ($1)", [f]);
      await client.query("commit");
      applied++;
    } catch (e) {
      await client.query("rollback").catch(() => {});
      console.error(`✗ ${f}: ${e.message}`);
      if (applied === 0 && done.size === 0) {
        console.error("  If you applied migrations by hand before, start again from an empty database.");
      }
      process.exit(1);
    }
  }
  console.log(`✓ ${applied} migration(s) applied, ${files.length - applied} already in place`);

  const { rows } = await client.query(
    "select full_name, role, email from r20reach.membership where email is not null order by role, full_name",
  );
  console.log("\nDemo team (synthetic):");
  for (const r of rows) console.log(`  ${r.email.padEnd(20)} ${r.full_name} (${r.role})`);
  console.log("\nNext, give one of them a password and start the app:");
  console.log("  npm run db:password -- alex@example.com choose-a-password");
  console.log("  npm run dev");
} finally {
  await client.end();
}
