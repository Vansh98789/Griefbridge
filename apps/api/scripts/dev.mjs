// Starts the API for local development: `pnpm dev` at the repo root runs this next to the web app.
//
// 1. Finds the Python in apps/api/.venv (Windows or macOS/Linux layout).
// 2. Brings the database up to date (alembic upgrade head). If that fails the API still starts,
//    so the error is visible in the log instead of the app silently not running.
// 3. Starts uvicorn with auto-reload on port 8000 (or $API_PORT).
//
// On Windows, uvicorn's reloader runs the server in a child process. Stopping only the parent
// would leave that child holding the port, so the whole process tree is stopped on exit.

import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const apiDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";
const port = process.env.API_PORT || "8000";

const python = [
  join(apiDir, ".venv", "Scripts", "python.exe"),
  join(apiDir, ".venv", "bin", "python"),
].find((candidate) => existsSync(candidate));

if (!python) {
  console.error(
    [
      "[api] No Python environment found in apps/api/.venv.",
      "[api] Create it once, then run `pnpm dev` again:",
      "[api]   cd apps/api",
      "[api]   python -m venv .venv",
      isWindows
        ? "[api]   .venv\\Scripts\\python -m pip install -r requirements.txt"
        : "[api]   .venv/bin/python -m pip install -r requirements.txt",
    ].join("\n")
  );
  process.exit(1);
}

console.log("[api] Updating the database (alembic upgrade head)...");
const migrate = spawnSync(python, ["-m", "alembic", "upgrade", "head"], { cwd: apiDir, stdio: "inherit" });
if (migrate.status !== 0) {
  console.error("[api] The database update failed (see above). Starting the API anyway so the error stays visible.");
}

console.log(`[api] Starting the API on http://localhost:${port}`);
const server = spawn(python, ["-m", "uvicorn", "app.main:app", "--reload", "--port", port], {
  cwd: apiDir,
  stdio: "inherit",
});

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  if (server.exitCode !== null) return;
  if (isWindows) {
    // /T stops uvicorn's reloader child too, so nothing is left holding the port.
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    server.kill("SIGTERM");
  }
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    stop();
    process.exit(0);
  });
}
process.on("exit", stop);

server.on("exit", (code) => {
  if (!stopping) console.error(`[api] The API stopped (exit code ${code}).`);
  process.exit(code ?? 0);
});
