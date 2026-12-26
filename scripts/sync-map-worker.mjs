// Copies MapLibre's Web Worker into /public so the browser can load it at a
// fixed URL (see MAP_WORKER_URL in src/config/map.ts). Run after upgrading
// maplibre-gl; src/tests/components/maps.test.tsx fails if the copy is stale.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(dirname(require.resolve("maplibre-gl/package.json")), "dist", "maplibre-gl-worker.mjs");
const target = join(root, "public", "vendor", "maplibre-gl-worker.mjs");

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log(`Copied ${source} -> ${target}`);
