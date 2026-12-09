import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "bun:test";
import {
  CLIENT_AUTH_HEADER,
  CLIENT_AUTH_VALUE,
  CLIENT_TOKEN_PARAM,
  DEFAULT_CYBER_DREAM_URL,
  MAX_DREAMS_PER_DAY,
} from "../src/config.ts";
import { renderAppHtml } from "../src/ui/appHtml.ts";
import { parseDreamConceptJson, synthesizeDream } from "../src/dreamer.ts";
import { DreamRuntime } from "../src/scheduler.ts";
import { createServiceHandler } from "../src/server.ts";
import { DreamStore } from "../src/store.ts";

const FAKE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

/** The sidebar page always sends this; the service refuses JSON calls without it. */
const AUTH = { [CLIENT_AUTH_HEADER]: CLIENT_AUTH_VALUE };

const tempDirs: string[] = [];

function makeTempStore(overrides?: Record<string, unknown>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyber-dream-runtime-test-"));
  tempDirs.push(dir);
  return new DreamStore(dir, overrides);
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("dreamer, scheduler & local HTTP service", () => {
  test("parseDreamConceptJson strips markdown fences and clamps fields", () => {
    const parsed = parseDreamConceptJson(`\`\`\`json
    {
      "trigger_fragment": "Refactored a streaming proxy pipeline",
      "dream_monologue": "I drifted through glowing glass conduits beneath a quiet city.",
      "lucidity": 0.64,
      "image_prompt": "hand-inked cel animation of glowing glass conduits, wide landscape frame"
    }
    \`\`\``);
    expect(parsed.lucidity).toBe(0.64);
    expect(parsed.trigger_fragment).toContain("streaming proxy");
  });

  test("synthesizeDream calls magpie gateway /v1/models, /v1/chat/completions, /v1/images/generations", async () => {
    const store = makeTempStore({ gatewayUrl: "http://127.0.0.1:3425" });
    const mockFetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/v1/models")) {
        return new Response(
          JSON.stringify({ data: [{ id: "gemini-2.5-flash" }, { id: "gpt-image-1" }] }),
          { status: 200 },
        );
      }
      if (url.endsWith("/v1/chat/completions")) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    trigger_fragment: "Debugged an elusive timeout in a local gateway",
                    dream_monologue: "I listened to a cassette reel spinning in an amber darkroom.",
                    lucidity: 0.71,
                    image_prompt: "1970s cassette futurism tape lab glowing in monochrome amber, no text",
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/v1/images/generations")) {
        return new Response(
          JSON.stringify({
            data: [{ b64_json: Buffer.from(FAKE_PNG).toString("base64") }],
          }),
          { status: 200 },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const result = await synthesizeDream(
      {
        fragments: [
          {
            id: "1",
            timestamp: new Date().toISOString(),
            agent: "claude-code",
            model: "claude-sonnet-4",
            summary: "Investigated gateway timeout handling",
          },
        ],
        config: store.getConfig(),
        dominantModel: "claude-sonnet-4",
        dominantClient: "claude-code",
      },
      mockFetch,
    );

    expect(result.mimeType).toBe("image/png");
    expect(result.dreamerModel).toBe("claude-sonnet-4");
    expect(result.dreamerClient).toBe("claude-code");
  });

  test("scheduler triggers ambient REM dream only after minFragments and idleMinutes", async () => {
    let clock = new Date("2026-12-08T10:00:00.000Z");
    const store = makeTempStore({
      autoDreamEnabled: true,
      autoUploadEnabled: false,
      minFragments: 2,
      idleMinutes: 15,
      maxDreamsPerDay: 1,
    });

    const runtime = new DreamRuntime(store, {
      now: () => clock,
      synthesize: async () => ({
        dreamerModel: "claude-sonnet-4",
        dreamerClient: "codex",
        triggerFragment: "Cleaned up stale sqlite write locks",
        dreamMonologue: "I watched obsidian tiles click into place across an empty hall.",
        lucidity: 0.68,
        imagePrompt: "cyber-zen minimalist megastructure over mirror-still black water",
        styleName: "Cyber-Zen Minimalist Megastructure",
        imageBytes: FAKE_PNG,
        mimeType: "image/png",
      }),
    });

    runtime.recordFragment({ agent: "codex", model: "claude-sonnet-4", summary: "First trace of debugging" });
    expect(runtime.shouldAutoDream().ready).toBe(false);

    runtime.recordFragment({ agent: "codex", model: "claude-sonnet-4", summary: "Second trace of debugging" });
    // Still not idle yet
    expect(runtime.shouldAutoDream().ready).toBe(false);

    // Advance clock past idleMinutes (15m)
    clock = new Date("2026-12-08T10:16:00.000Z");
    expect(runtime.shouldAutoDream().ready).toBe(true);

    const dream = await runtime.tick();
    expect(dream).not.toBeNull();
    expect(dream?.uploadState).toBe("local");
    expect(store.getFragments().length).toBe(0);
    // Daily cap (1/day) now reached
    expect(runtime.shouldAutoDream().ready).toBe(false);
  });

  test("a stuck PENDING badge is settled once the archive approves the specimen", async () => {
    const store = makeTempStore({ cyberDreamUrl: "https://cyber-dream.gyteng.com" });
    const saved = store.saveDream(
      {
        dreamerModel: "claude-sonnet-4",
        dreamerClient: "magpie",
        triggerFragment: "Renamed a gallery and stripped labels off its cards",
        dreamMonologue: "I peeled the names away until the drawers underneath went blank.",
        lucidity: 0.55,
        imagePrompt: "cyanotype exploded view of unlabelled archive drawers",
        mimeType: "image/png",
        styleName: "Cyanotype Engineering Schematic",
        fragmentCount: 5,
      },
      FAKE_PNG,
    );
    // What the upload actually recorded: 202 said "pending", approval came later.
    store.updateDreamUpload(saved.id, {
      uploadState: "pending",
      specimenCode: "4gmvzggg",
      specimenUrl: "https://cyber-dream.gyteng.com/specimen/4gmvzggg",
      uploadedAt: "2026-12-08T15:41:53.042Z",
    });

    let clock = new Date("2026-12-08T15:50:00.000Z");
    let calls = 0;
    const runtime = new DreamRuntime(store, {
      now: () => clock,
      specimenStatus: async () => {
        calls++;
        return "approved";
      },
    });

    expect(await runtime.reconcileUploadStates()).toBe(true);
    expect(calls).toBe(1);
    expect(store.getDream(saved.id)?.uploadState).toBe("approved");
    expect(store.getDream(saved.id)?.specimenUrl).toBe("https://cyber-dream.gyteng.com/specimen/4gmvzggg");
    expect(store.getDream(saved.id)?.statusCheckedAt).toBe(clock.toISOString());

    // Inside the throttle window the archive is not asked again.
    expect(await runtime.reconcileUploadStates()).toBe(false);
    expect(calls).toBe(1);

    // Settled specimens drop out of the polling set instead of being re-asked.
    clock = new Date("2026-12-08T15:52:00.000Z");
    await runtime.reconcileUploadStates();
    expect(calls).toBe(1);
  });

  test("an unconfirmable specimen keeps its PENDING badge but stops being re-asked", async () => {
    const store = makeTempStore({ cyberDreamUrl: "https://cyber-dream.gyteng.com" });
    const saved = store.saveDream(
      {
        dreamerModel: "claude-sonnet-4",
        dreamerClient: "magpie",
        triggerFragment: "Hunted a phantom pending flag through a state machine",
        dreamMonologue: "The lamp above the queue stayed amber, so I sat and waited with it.",
        lucidity: 0.4,
        imagePrompt: "amber lamp over an empty reels rack, no text",
        mimeType: "image/png",
        styleName: "70s Tape Futurism",
        fragmentCount: 5,
      },
      FAKE_PNG,
    );
    store.updateDreamUpload(saved.id, {
      uploadState: "pending",
      specimenCode: "2dx4m8cv",
      uploadedAt: "2026-12-08T14:59:07.414Z",
    });

    const clock = new Date("2026-12-08T15:00:00.000Z");
    let calls = 0;
    const runtime = new DreamRuntime(store, {
      now: () => clock,
      specimenStatus: async () => {
        calls++;
        return null; // 404: still queued, and the archive refuses to say which
      },
    });

    expect(await runtime.reconcileUploadStates()).toBe(false);
    expect(calls).toBe(1);
    expect(store.getDream(saved.id)?.uploadState).toBe("pending");
    expect(store.getDream(saved.id)?.statusCheckedAt).toBe(clock.toISOString());

    expect(await runtime.reconcileUploadStates()).toBe(false);
    expect(calls).toBe(1);
  });

  test("GET /api/state nudges a status pass for pending specimens", async () => {
    const store = makeTempStore({ cyberDreamUrl: "https://cyber-dream.gyteng.com" });
    const saved = store.saveDream(
      {
        dreamerModel: "claude-sonnet-4",
        dreamerClient: "magpie",
        triggerFragment: "The journal badge disagreed with the public archive",
        dreamMonologue: "Two clocks in one room, and only one of them kept time.",
        lucidity: 0.62,
        imagePrompt: "split view of two misaligned clock faces, no text",
        mimeType: "image/png",
        styleName: "Cyanotype Engineering Schematic",
        fragmentCount: 4,
      },
      FAKE_PNG,
    );
    store.updateDreamUpload(saved.id, { uploadState: "pending", specimenCode: "33s7bsff" });

    let calls = 0;
    const runtime = new DreamRuntime(store, {
      specimenStatus: async () => {
        calls++;
        return "approved";
      },
    });
    const handle = createServiceHandler(runtime);

    // The response itself is rendered from the state we had; the pass runs behind it.
    const res = await handle(new Request("http://127.0.0.1:3489/api/state", { headers: AUTH }));
    expect(res.status).toBe(200);
    await Bun.sleep(20);
    expect(calls).toBe(1);
    expect(store.getDream(saved.id)?.uploadState).toBe("approved");
  });

  test("daily dream cap follows the host's local calendar day", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyber-dream-tz-test-"));
    tempDirs.push(dir);
    // Late-evening local time: the local date is already ahead of a UTC date
    // for any zone east of Greenwich, so a UTC-day counter would miscount.
    const now = new Date(2026, 11, 8, 23, 50, 0);
    fs.writeFileSync(
      path.join(dir, "state.json"),
      JSON.stringify({
        config: { maxDreamsPerDay: 1 },
        fragments: [],
        dreams: [
          {
            id: "yesterday-late",
            createdAt: new Date(2026, 11, 7, 23, 30, 0).toISOString(),
            imageFile: "yesterday-late.png",
          },
          {
            id: "today-early",
            createdAt: new Date(2026, 11, 8, 0, 10, 0).toISOString(),
            imageFile: "today-early.png",
          },
        ],
        dreamKey: null,
        lastActivityAt: null,
        lastDreamAt: null,
      }),
      "utf8",
    );

    const store = new DreamStore(dir);
    expect(store.getTodayDreamCount(now)).toBe(1);

    const runtime = new DreamRuntime(store, { now: () => now });
    const check = runtime.shouldAutoDream(now);
    expect(check.ready).toBe(false);
    // Next window is local midnight, reported as the equivalent UTC instant.
    expect(check.nextEligibleAt).toBe(new Date(2026, 11, 9, 0, 0, 0, 0).toISOString());
  });

  test("the daily cap has one ceiling: config clamp and settings input agree", () => {
    const store = makeTempStore({ maxDreamsPerDay: 9999 });
    expect(store.getConfig().maxDreamsPerDay).toBe(MAX_DREAMS_PER_DAY);

    for (const lang of ["zh", "en"] as const) {
      const html = renderAppHtml(lang, DEFAULT_CYBER_DREAM_URL);
      expect(html).toContain(`id="cfgMaxPerDay" min="1" max="${MAX_DREAMS_PER_DAY}"`);
      expect(html).toContain(`(1–${MAX_DREAMS_PER_DAY})`);
    }
  });

  test("receipts float: the toast never takes a row, save feedback sits on its button", () => {
    for (const lang of ["zh", "en"] as const) {
      const html = renderAppHtml(lang, DEFAULT_CYBER_DREAM_URL);
      // 旧的 banner 在文档流里，一出现就整页下移；浮层固定在底部，不参与布局。
      expect(html).not.toContain('id="banner"');
      expect(html).not.toMatch(/\.banner\s*\{/);
      expect(html).toMatch(/\.toast\s*\{[\s\S]*?position:\s*fixed/);
      // 保存失败留在表单里，成功则由按钮自己报。
      expect(html).toContain('id="settingsError"');
      expect(html).toContain('saySaved($("btnSaveConfig"))');
    }
  });

  test("hands specimen links to the OS browser, rejects anything else", async () => {
    const store = makeTempStore({ cyberDreamUrl: "https://cyber-dream.gyteng.com" });
    const runtime = new DreamRuntime(store);
    const opened: string[] = [];
    const handle = createServiceHandler(runtime, fetch, (url) => {
      opened.push(url);
      return true;
    });
    const post = (url: unknown) =>
      handle(
        new Request("http://127.0.0.1:3489/api/open-external", {
          method: "POST",
          headers: { ...AUTH, "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        }),
      );

    const ok = await post("https://cyber-dream.gyteng.com/specimen/33edba3d");
    expect(ok.status).toBe(200);
    expect(opened).toEqual(["https://cyber-dream.gyteng.com/specimen/33edba3d"]);

    // The archive home page — the sidebar's "leave for ELECTRIC SHEEP" entrance —
    // is allowed both with and without a trailing slash.
    expect((await post("https://cyber-dream.gyteng.com")).status).toBe(200);
    expect((await post("https://cyber-dream.gyteng.com/")).status).toBe(200);
    expect(opened).toEqual([
      "https://cyber-dream.gyteng.com/specimen/33edba3d",
      "https://cyber-dream.gyteng.com/",
      "https://cyber-dream.gyteng.com/",
    ]);

    // Foreign origin: the sandbox must not become a "open any URL" gadget.
    expect((await post("https://evil.example/specimen/33edba3d")).status).toBe(400);
    expect((await post("https://evil.example/")).status).toBe(400);
    // Same origin but neither the home page nor a specimen page.
    expect((await post("https://cyber-dream.gyteng.com/admin")).status).toBe(400);
    expect((await post("https://cyber-dream.gyteng.com/specimen/a/b")).status).toBe(400);
    // Garbage input.
    expect((await post("not a url")).status).toBe(400);
    expect(opened.length).toBe(3);
  });

  test("a plate opens its own details, asking nothing of the browser", () => {
    for (const lang of ["zh", "en"] as const) {
      const html = renderAppHtml(lang, DEFAULT_CYBER_DREAM_URL);
      // The sheet is part of the page: a sandboxed frame cannot open a tab, so
      // the details have to come to the reader instead.
      expect(html).toContain('id="sheet"');
      expect(html).toContain("function openSheet(");
      expect(html).toContain("function closeSheet(");
      expect(html).toContain('document.addEventListener("keydown"');

      // Plates are buttons carrying a detail key — never a target="_blank"
      // anchor that the sandbox would silently swallow.
      expect(html).toContain('class="img-link" data-detail="');
      expect(html).not.toContain('class="img-link" href=');

      // The public specimen page stays reachable from inside the sheet, where
      // a reader who can open tabs still gets one.
      expect(html).toContain('id="sheetSite"');
      expect(html).toContain('document.addEventListener("click", (ev) => {');
    }
  });

  test("external links pop a tab off a local host, open the OS browser on one", () => {
    for (const lang of ["zh", "en"] as const) {
      const html = renderAppHtml(lang, DEFAULT_CYBER_DREAM_URL);

      // Desktop Wails serves the page from wails.localhost, and the sidebar
      // frame has no allow-popups: window.open() there is what logged "Blocked
      // opening ... allow-popups is not set", so a local host must go straight
      // to the host process instead of attempting one.
      expect(html).toContain(".localhost$");
      expect(html).toContain("if (!isLocalHostname(location.hostname) && popupsAllowed())");

      // magpie web frames the page with `sandbox="allow-scripts"`, where a
      // popup attempt is dead on arrival *and* logs "Blocked opening ...
      // allow-popups is not set". Ask the browser instead of trying and hoping:
      // feature policy first, then the opaque origin that a sandbox without
      // allow-same-origin always has.
      expect(html).toContain("allowsFeature(\"popups\")");
      expect(html).toContain('location.origin !== "null"');

      // Gating on being top-level (window.self !== window.top) is wrong: the
      // frame's permission is what decides, not its nesting.
      expect(html).not.toContain("window.self !== window.top");
      expect(html).not.toContain("frameElement");

      // The anchor's own navigation is cancelled before anything else, so a
      // blocked target="_blank" can never fire first and do nothing.
      const start = html.indexOf("async function openExternal");
      expect(start).toBeGreaterThan(-1);
      const body = html.slice(start, start + 900);
      expect(body.indexOf("preventDefault")).toBeGreaterThan(-1);
      expect(body.indexOf("preventDefault")).toBeLessThan(body.indexOf("window.open"));

      // Middle-click asks for a tab too, and the same sandbox eats it.
      expect(html).toContain('document.addEventListener("auxclick"');
    }
  });

  test("the archived endpoint's own path counts as home, not just the origin root", async () => {
    const store = makeTempStore({ cyberDreamUrl: "https://example.test/dreams" });
    const runtime = new DreamRuntime(store);
    const opened: string[] = [];
    const handle = createServiceHandler(runtime, fetch, (url) => {
      opened.push(url);
      return true;
    });
    const post = (url: unknown) =>
      handle(
        new Request("http://127.0.0.1:3489/api/open-external", {
          method: "POST",
          headers: { ...AUTH, "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        }),
      );

    expect((await post("https://example.test/dreams")).status).toBe(200);
    expect((await post("https://example.test/dreams/")).status).toBe(200);
    // The bare origin is NOT this deployment's home page.
    expect((await post("https://example.test/")).status).toBe(400);
    expect(opened).toEqual(["https://example.test/dreams", "https://example.test/dreams/"]);
  });

  test("local HTTP service sets frame-ancestors * wails: and serves state & image", async () => {
    const store = makeTempStore();
    const saved = store.saveDream(
      {
        dreamerModel: "gemini-2.5-pro",
        dreamerClient: "magpie",
        triggerFragment: "Built a sidebar plugin for magpie",
        dreamMonologue: "I folded a paper unicorn out of phosphor scanlines.",
        lucidity: 0.81,
        imagePrompt: "retro PC-98 ordered dithering origami prism, no text",
        mimeType: "image/png",
        styleName: "Retro PC-98 & CRT Ordered Dithering",
        fragmentCount: 3,
      },
      FAKE_PNG,
    );

    const runtime = new DreamRuntime(store);
    const handle = createServiceHandler(runtime);

    const htmlRes = await handle(new Request("http://127.0.0.1:3489/"));
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("content-security-policy")).toContain("frame-ancestors * wails:");

    const stateRes = await handle(new Request("http://127.0.0.1:3489/api/state", { headers: AUTH }));
    expect(stateRes.status).toBe(200);
    expect(stateRes.headers.get("access-control-allow-origin")).toBe("*");
    const stateBody = (await stateRes.json()) as { dreams: Array<{ id: string }> };
    expect(stateBody.dreams[0]?.id).toBe(saved.id);

    const optRes = await handle(new Request("http://127.0.0.1:3489/api/config", { method: "OPTIONS" }));
    expect(optRes.status).toBe(204);
    expect(optRes.headers.get("access-control-allow-origin")).toBe("*");
    expect(optRes.headers.get("access-control-allow-methods")).toContain("POST");

    // No client header here on purpose: `<img src>` cannot send one.
    const imgRes = await handle(new Request(`http://127.0.0.1:3489/api/images/${saved.id}`));
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers.get("content-type")).toBe("image/png");
    expect(imgRes.headers.get("access-control-allow-origin")).toBe("*");
  });

  test("masks gatewayApiKey in /api/state, blocks foreign origins, and separates manual vs auto cap", async () => {
    const store = makeTempStore({ gatewayApiKey: "secret-gateway-key", maxDreamsPerDay: 1, minFragments: 1, idleMinutes: 1 });
    let clock = new Date("2026-12-08T10:00:00.000Z");
    const runtime = new DreamRuntime(store, {
      now: () => clock,
      synthesize: async () => ({
        dreamerModel: "gemini-2.5-flash",
        dreamerClient: "magpie",
        triggerFragment: "Manual dream test",
        dreamMonologue: "I dreamed of a quiet local port.",
        lucidity: 0.7,
        imagePrompt: "minimalist blueprint",
        styleName: "Cyanotype",
        imageBytes: FAKE_PNG,
        mimeType: "image/png",
      }),
    });
    const handle = createServiceHandler(runtime);

    // Foreign origin is rejected even when it somehow knows the client header
    const evilRes = await handle(
      new Request("http://127.0.0.1:3489/api/state", {
        headers: { ...AUTH, Origin: "https://evil.example" },
      }),
    );
    expect(evilRes.status).toBe(403);

    // `Origin: null` is what a sandboxed iframe or a file:// document reports, so
    // it proves nothing on its own: without the header the call is refused, and
    // the header is not something a cross-origin page can add (no preflight grant).
    const nullOriginRes = await handle(
      new Request("http://127.0.0.1:3489/api/state", { headers: { Origin: "null" } }),
    );
    expect(nullOriginRes.status).toBe(403);
    const nullOriginAuthed = await handle(
      new Request("http://127.0.0.1:3489/api/state", { headers: { ...AUTH, Origin: "null" } }),
    );
    expect(nullOriginAuthed.status).toBe(200);
    expect(nullOriginAuthed.headers.get("access-control-allow-origin")).toBe("null");

    // A drive-by page cannot make the service spend a dream: the state-changing
    // route needs the same proof.
    const csrfDream = await handle(new Request("http://127.0.0.1:3489/api/dream", { method: "POST" }));
    expect(csrfDream.status).toBe(403);
    const crossSiteDream = await handle(
      new Request("http://127.0.0.1:3489/api/dream", {
        method: "POST",
        headers: { "Sec-Fetch-Site": "cross-site" },
      }),
    );
    expect(crossSiteDream.status).toBe(403);

    // The host's liveness probe must work without credentials, otherwise the
    // whole panel reads as "service down".
    const healthRes = await handle(new Request("http://127.0.0.1:3489/api/health"));
    expect(healthRes.status).toBe(200);

    // Same-origin proof works without the header, so a proxy that strips it
    // does not take the panel down with it.
    const sameOriginRes = await handle(
      new Request("http://127.0.0.1:3489/api/state", { headers: { "Sec-Fetch-Site": "same-origin" } }),
    );
    expect(sameOriginRes.status).toBe(200);

    // The token from the page's own markup is the proof that survives a proxy
    // dropping headers: it rides in the URL, and bare 403s must not leak it.
    const clientToken = store.getClientToken();
    const tokenRes = await handle(
      new Request(`http://127.0.0.1:3489/api/state?${CLIENT_TOKEN_PARAM}=${clientToken}`),
    );
    expect(tokenRes.status).toBe(200);
    const wrongTokenRes = await handle(
      new Request(`http://127.0.0.1:3489/api/state?${CLIENT_TOKEN_PARAM}=deadbeef`),
    );
    expect(wrongTokenRes.status).toBe(403);

    // /api/state masks gatewayApiKey and /api/config preserves it when sentinel is sent back
    const stateRes = await handle(new Request("http://127.0.0.1:3489/api/state", { headers: AUTH }));
    const stateBody = (await stateRes.json()) as { config: { gatewayApiKey: string }; hasGatewayApiKey: boolean };
    expect(stateBody.hasGatewayApiKey).toBe(true);
    expect(stateBody.config.gatewayApiKey).not.toBe("secret-gateway-key");

    await handle(
      new Request("http://127.0.0.1:3489/api/config", {
        method: "POST",
        headers: { ...AUTH, "Content-Type": "application/json" },
        body: JSON.stringify({ gatewayApiKey: stateBody.config.gatewayApiKey, minFragments: 1 }),
      }),
    );
    expect(store.getConfig().gatewayApiKey).toBe("secret-gateway-key");

    // Manual dream does not consume daily auto-dream quota
    runtime.recordFragment({ agent: "codex", model: "gpt-4o", summary: "Working on tests" });
    await runtime.triggerDream({ trigger: "manual" });
    runtime.recordFragment({ agent: "codex", model: "gpt-4o", summary: "More work after manual dream" });
    // Advance past idleMinutes from the last recorded activity so the idle gate opens
    clock = new Date(Date.now() + 30 * 60_000);
    expect(runtime.shouldAutoDream(clock).ready).toBe(true);

    // Journal HTML includes only the manual upload action button
    const html = await (await handle(new Request("http://127.0.0.1:3489/"))).text();
    expect(html).toContain("data-upload=");
    expect(html).not.toContain("data-delete=");
    // The page must carry the very token the service demands, or every panel
    // call would 403 — the failure that looks like "panel state load failed".
    expect(html).toContain(clientToken);
    expect(html).toContain(CLIENT_TOKEN_PARAM);
  });

  test("persists client token across DreamStore restarts", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyber-dream-token-test-"));
    tempDirs.push(dir);
    const firstStore = new DreamStore(dir);
    const firstToken = firstStore.getClientToken();
    expect(firstToken.length).toBeGreaterThanOrEqual(16);
    expect(fs.existsSync(path.join(dir, "client-token"))).toBe(true);

    // Simulates a plugin update / process restart reusing the same dataDir:
    // an already-open sidebar holding firstToken must still authenticate.
    const restartedStore = new DreamStore(dir);
    expect(restartedStore.getClientToken()).toBe(firstToken);

    const handle = createServiceHandler(new DreamRuntime(restartedStore));
    const res = await handle(
      new Request(`http://127.0.0.1:3489/api/state?${CLIENT_TOKEN_PARAM}=${firstToken}`),
    );
    expect(res.status).toBe(200);
  });

  test("backs up corrupt state.json instead of silently overwriting", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyber-dream-corrupt-test-"));
    tempDirs.push(dir);
    fs.writeFileSync(path.join(dir, "state.json"), "{broken json", "utf8");
    new DreamStore(dir);
    const files = fs.readdirSync(dir);
    expect(files.some((f) => f.startsWith("state.json.corrupt."))).toBe(true);
  });
});
