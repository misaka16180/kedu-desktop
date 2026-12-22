const { spawnSync } = require("node:child_process");
const path = require("node:path");
const local = path.resolve(__dirname, "..");
function run(command, args, name) {
  const started = Date.now();
  const env = { ...process.env, PYTHONUTF8: "1" };
  for (const key of [
    "CODEX_THREAD_ID",
    "CODEX_TURN_ID",
    "CODEX_BRIDGE_TOKEN",
    "OPENAI_API_KEY",
  ])
    delete env[key];
  const result = spawnSync(command, args, {
    cwd: local,
    encoding: "utf8",
    timeout: 240000,
    maxBuffer: 8000000,
    windowsHide: true,
    env,
  });
  const tail = (s, n = 1800) => (s || "").trim().slice(-n);
  if (result.error || result.status !== 0) {
    process.exitCode = 1;
    console.error("FAILED", name, result.error?.message || "");
    console.error(tail(result.stdout, 600), tail(result.stderr));
    return false;
  }
  console.log(
    "OK",
    name,
    ((Date.now() - started) / 1000).toFixed(1) + "s",
    tail(result.stdout, 280).split(/\r?\n/).pop(),
  );
  return true;
}
module.exports = { run };
