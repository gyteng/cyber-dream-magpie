/**
 * Inline page/nav-icon.png into package.json -> magpie.icon.
 *
 * magpie only accepts an https URL or a data: URI there (`ownIcon` in
 * internal/plugin/market.go), so the sidebar mark has to live inside the
 * manifest. Re-run this after re-exporting page/nav-icon.png from
 * page/icon-nav.svg:
 *
 *   bun run scripts/nav-icon.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const png = join(root, "page", "nav-icon.png");
const manifest = join(root, "package.json");

const data = `data:image/png;base64,${readFileSync(png).toString("base64")}`;
const pkg = JSON.parse(readFileSync(manifest, "utf8"));

if (pkg.magpie?.icon === data) {
  console.log("magpie.icon already up to date");
} else {
  pkg.magpie = { ...pkg.magpie, icon: data };
  writeFileSync(manifest, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`magpie.icon updated from page/nav-icon.png (${data.length} chars)`);
}
