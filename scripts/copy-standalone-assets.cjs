/* Cross-platform asset copy for the standalone Next.js server. */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");

const root = process.cwd();
const pairs = [
  [path.join(root, ".next", "static"), path.join(root, ".next", "standalone", ".next", "static")],
  [path.join(root, "public"), path.join(root, ".next", "standalone", "public")],
];

function copyDir(source, destination) {
  if (!fs.existsSync(source)) {
    console.warn(`[standalone] skipped missing source: ${source}`);
    return;
  }
  fs.mkdirSync(destination, { recursive: true });
  fs.cpSync(source, destination, { recursive: true, force: true });
  console.log(`[standalone] copied ${source} -> ${destination}`);
}

for (const [source, destination] of pairs) copyDir(source, destination);
