const { run } = require("./run.cjs");
run(
  "python",
  ["-I", "-B", "-X", "utf8", "tests/check87.py"],
  "planner and local bridge",
);
for (const name of [
  "membership",
  "shares85",
  "transition87",
  "account86",
  "telemetry",
  "outlook84",
  "public",
  "imports",
]) {
  run(process.execPath, ["tests/" + name + ".cjs"], name);
}
