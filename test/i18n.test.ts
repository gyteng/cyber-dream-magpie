import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "bun:test";
import { DreamRuntime } from "../src/scheduler.ts";
import { createServiceHandler } from "../src/server.ts";
import { DreamStore } from "../src/store.ts";
import { renderAppHtml } from "../src/ui/appHtml.ts";
import { resolveUiLang } from "../src/ui/i18n.ts";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("sidebar UI i18n", () => {
  test("renders every label from the chosen dictionary", () => {
    const zh = renderAppHtml("zh");
    expect(zh).toContain('<html lang="zh-CN">');
    expect(zh).toContain("梦境日记");
    expect(zh).toContain("立即入梦");
    expect(zh).not.toContain("Dream Journal");

    const en = renderAppHtml("en");
    expect(en).toContain('<html lang="en">');
    expect(en).toContain("Dream Journal");
    expect(en).toContain("Enter REM Sleep");
    expect(en).not.toContain("梦境日记");
    // No stray hard-coded Chinese left in the English build.
    expect(/[\u4e00-\u9fff]/.test(en)).toBe(false);
  });

  test("points the exit links at the configured archive, not a hard-coded host", () => {
    const zh = renderAppHtml("zh", "https://dreams.example.test/");
    // Header entrance + archive-toolbar entrance, both as sandbox-safe
    // data-external links so the shared click handler can hand them to the OS.
    expect(zh.match(/data-external="https:\/\/dreams\.example\.test"/g)?.length).toBe(3);
    expect(zh).toContain(">主站首页</a>");
    expect(zh).toContain(">在官网打开</a>");

    const en = renderAppHtml("en", "https://dreams.example.test");
    expect(en).toContain(">Homepage</a>");
    expect(en).toContain(">Open on site</a>");
    // No trailing-slash duplication when the endpoint is configured with one.
    expect(en).not.toContain('data-external="https://dreams.example.test/"');
  });

  test("language resolution: bridge query wins, magpie settings next", () => {
    expect(resolveUiLang("zh-CN")).toBe("zh");
    expect(resolveUiLang("zh-Hant")).toBe("zh");
    expect(resolveUiLang("en-US")).toBe("en");
    expect(resolveUiLang("en_GB")).toBe("en");

    const dir = makeTempDir("cyber-dream-i18n-");
    fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ lang: "en" }), "utf8");
    // magpie's own setting is honoured when the bridge only says "system".
    expect(resolveUiLang("system", dir)).toBe("en");
    // The bridge overrides the stored setting when it carries a real locale.
    expect(resolveUiLang("zh-CN", dir)).toBe("zh");
  });

  test("service serves the English build when the bridge passes ?lang=en", async () => {
    const store = new DreamStore(makeTempDir("cyber-dream-i18n-svc-"));
    const runtime = new DreamRuntime(store);
    const handle = createServiceHandler(runtime);

    const en = await handle(new Request("http://127.0.0.1:3489/?lang=en"));
    const enHtml = await en.text();
    expect(en.status).toBe(200);
    expect(enHtml).toContain("Specimen Archive");
    expect(enHtml).not.toContain("梦境标本馆");

    const zh = await handle(new Request("http://127.0.0.1:3489/?lang=zh-CN"));
    expect(await zh.text()).toContain("梦境标本馆");
  });
});
