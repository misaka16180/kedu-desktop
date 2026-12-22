const fs = require("fs"),
  path = require("path"),
  out = "Codex Bridge/workbench";
require("esbuild").buildSync({
  entryPoints: ["src/main.jsx"],
  jsx: "automatic",
  outfile: out + "/app.js",
  bundle: true,
  minify: true,
  target: "chrome110",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "eof",
});
fs.writeFileSync(
  out + "/LICENSES.txt",
  ["react", "react-dom", "scheduler", "lucide-react"]
    .map(
      (n) =>
        n + "\n" + fs.readFileSync("node_modules/" + n + "/LICENSE", "utf8"),
    )
    .join("\n"),
);
