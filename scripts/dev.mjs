#!/usr/bin/env node
/**
 * Runs Yölçi locally from one command: the API (port 8000), the admin website (port 3100) and the
 * phone app in the browser (Expo web, port 8001). Output is prefixed [api] / [web] / [app];
 * Ctrl+C stops all three, and if one exits the others are stopped too.
 *
 *   node scripts/dev.mjs           # everything
 *   node scripts/dev.mjs --no-app  # API + admin website only
 *
 * Development defaults (used only for variables you have not set yourself): a local SQLite
 * database in backend/.local and YOLCI_SMS_PROVIDER=console, so sign-in codes are written to the
 * [api] log instead of being sent. Admin phone numbers: set YOLCI_TAXI_ADMIN_PHONES, e.g.
 * YOLCI_TAXI_ADMIN_PHONES='["+998901234567"]'.
 *
 * Requires backend/.venv (README, "Run locally"), `npm install` in web/ and in mobile/.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const withApp = !process.argv.includes("--no-app");
const win = process.platform === "win32";

const python = join(root, "backend", ".venv", win ? "Scripts/python.exe" : "bin/python");
if (!existsSync(python)) {
  console.error(`Python virtual environment not found at ${python}. See README, "Run locally".`);
  process.exit(1);
}
const next = join(root, "web", "node_modules", "next", "dist", "bin", "next");
const expo = join(root, "mobile", "node_modules", "expo", "bin", "cli");
for (const [path, dir] of [[next, "web"], ...(withApp ? [[expo, "mobile"]] : [])]) {
  if (!existsSync(path)) {
    console.error(`Packages missing in ${dir}/. Run \`npm --prefix ${dir} install\` first.`);
    process.exit(1);
  }
}

const localDir = join(root, "backend", ".local");
mkdirSync(localDir, { recursive: true });
const devDefaults = {
  YOLCI_DATABASE_URL: `sqlite:///${join(localDir, "yolci-dev.db").replaceAll("\\", "/")}`,
  YOLCI_ENVIRONMENT: "development",
  YOLCI_SMS_PROVIDER: "console",
  YOLCI_RATE_LIMIT_PER_MINUTE: "1000",
  YOLCI_AUTH_RATE_LIMIT_PER_MINUTE: "100",
};
const env = { ...devDefaults, ...process.env };

const migrate = spawnSync(python, ["-m", "alembic", "upgrade", "head"], { cwd: join(root, "backend"), env, stdio: "inherit" });
if (migrate.status !== 0) {
  console.error("Database migration failed; not starting.");
  process.exit(migrate.status ?? 1);
}

const procs = [
  ["api", python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload", "--reload-dir", "app"], join(root, "backend")],
  ["web", process.execPath, [next, "dev", "--port", "3100"], join(root, "web")],
  ...(withApp ? [["app", process.execPath, [expo, "start", "--web", "--port", "8001"], join(root, "mobile")]] : []),
].map(([name, cmd, args, cwd]) => {
  const child = spawn(cmd, args, { cwd, env: { ...env, BROWSER: "none" } });
  const pipe = (stream, out) => {
    let buf = "";
    stream.on("data", (chunk) => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) out.write(`[${name}] ${line}\n`);
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on("exit", (code, signal) => {
    console.log(`[${name}] stopped (${signal ?? `exit code ${code}`})`);
    shutdown(code ?? 0);
  });
  return child;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const child of procs) {
    if (child.exitCode !== null || child.signalCode !== null) continue;
    // On Windows a child's own children (next, uvicorn's reloader, metro) survive child.kill().
    if (win) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exitCode = code;
}
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => shutdown(0));

console.log(`Yölçi (development): API http://localhost:8000 · admin http://localhost:3100${withApp ? " · app http://localhost:8001" : ""}`);
