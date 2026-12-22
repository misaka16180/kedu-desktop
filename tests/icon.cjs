const fs = require("fs"),
  path = require("path");
const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
    args: ["--disable-background-networking"],
  });
  try {
    const page = await browser.newPage(),
      src = fs.readFileSync("Codex Bridge/workbench/mark.svg", "utf8");
    const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256],
      chunks = [],
      header = Buffer.alloc(6 + 16 * sizes.length);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(sizes.length, 4);
    let offset = header.length;
    for (const [i, n] of sizes.entries()) {
      let svg = src.replace(
        'width="64" height="64"',
        'width="' + n + '" height="' + n + '"',
      );
      // Align the pause bar and play triangle to the 16px tray pixel grid.
      if (n <= 24)
        svg = svg.replace(/<path d="M21 23[^>]*\/>/,
          '<path d="M20 20h8v20h-8z M32 20L49 30 32 41Z" fill="#61E6BE"/>');
      const data = await page.evaluate(
        async ({ svg, n }) => {
          const img = new Image();
          img.src =
            "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
          await img.decode();
          const c = document.createElement("canvas");
          c.width = c.height = n;
          c.getContext("2d").drawImage(img, 0, 0, n, n);
          return c.toDataURL().split(",")[1];
        },
        { svg, n },
      );
      const buf = Buffer.from(data, "base64"),
        p = 6 + 16 * i;
      header[p] = header[p + 1] = n % 256;
      header.writeUInt16LE(1, p + 4);
      header.writeUInt16LE(32, p + 6);
      header.writeUInt32LE(buf.length, p + 8);
      header.writeUInt32LE(offset, p + 12);
      offset += buf.length;
      chunks.push(buf);
    }
    fs.writeFileSync(
      "Codex Bridge/desktop/Bridge.ico",
      Buffer.concat([header, ...chunks]),
    );
    console.log("ICO", sizes.join(","));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
