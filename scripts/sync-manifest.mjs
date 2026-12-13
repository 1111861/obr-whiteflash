import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const publicDir = join(projectRoot, "public");
const source = join(projectRoot, "manifest.json");
const target = join(publicDir, "manifest.json");

mkdirSync(publicDir, { recursive: true });
copyFileSync(source, target);
console.log("sync-manifest: manifest.json -> public/manifest.json");
