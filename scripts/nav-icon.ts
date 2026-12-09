/**
 * Inline page/icon.png into package.json -> magpie.icon.
 *
 * magpie draws a page's sidebar row from magpie.page.icon, which it serves
 * straight out of page/ — no icon cache, so editing page/icon.svg is enough
 * there. The plugin list's own row uses magpie.icon instead, and that field
 * only takes an https URL or a data: URI (`ownIcon` in
 * internal/plugin/market.go), so the same mark has to be inlined into the
 * manifest as well. Re-run this after re-exporting page/icon.png from
 * page/icon.svg:
 *
 *   bun run scripts/nav-icon.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const png = join(root, "page", "icon.png");
const manifest = join(root, "package.json");

const data = `data:image/png;base64,${readFileSync(png).toString("base64")}`;
const pkg = JSON.parse(readFileSync(manifest, "utf8"));

if (pkg.magpie?.icon === data) {
  console.log("magpie.icon already up to date");
} else {
  pkg.magpie = { ...pkg.magpie, icon: data };
  writeFileSync(manifest, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log(`magpie.icon updated from page/icon.png (${data.length} chars)`);
}
