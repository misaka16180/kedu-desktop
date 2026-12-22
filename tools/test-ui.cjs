// Each suite gets a fresh browser and a fresh, fully mocked origin.
const { run } = require("./run.cjs");
const suites =
  "periodUI87 backfill86 compare86 portion85 layout85 midnight85 sizing overview83 layouts83 memberUI rolling83 sync flow hover84 realtime sampling kedu experience84 publicUI importUI sourceUI bridgeUI quitUI continuity".split(
    " ",
  );
const args = [...new Set(process.argv.slice(2))];
if (args.some((name) => !suites.includes(name)))
  throw new Error("Choose one of " + suites.join(", "));
if (!run(process.execPath, ["build.cjs"], "compile workbench")) process.exit(1);
const targets = args.length ? args : suites;
const failures = targets.filter(
  (name) => !run(process.execPath, ["tests/" + name + ".cjs"], name),
);
console.log(
  "UI suites passed",
  targets.length - failures.length,
  "of",
  targets.length,
  failures.length ? failures : "",
);
