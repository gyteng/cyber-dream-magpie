import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "bun:test";
import { INTERNAL_SYNTHESIS_SENTINEL } from "../src/config.ts";
import { onRequest, onResponse } from "../src/hooks.ts";
import { DreamRuntime, setSharedRuntime } from "../src/scheduler.ts";
import { DreamStore } from "../src/store.ts";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("magpie gateway hooks", () => {
  test("onRequest passes through unchanged and onResponse buffers scrubbed local trace", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyber-dream-hooks-test-"));
    tempDirs.push(dir);
    const store = new DreamStore(dir);
    const runtime = new DreamRuntime(store);
    setSharedRuntime(runtime);

    const state: Record<string, unknown> = {};
    const ctx = {
      origin: "local",
      agent: "claude-code",
      model: "claude-sonnet-4",
      cwd: "C:\\Users\\gyt\\Code\\cyber-dream",
      query: "Help me refactor auth token sk-secret-1234567890abcdef in worker",
      state,
    };

    const reqRes = await onRequest({ messages: [{ role: "user", content: ctx.query }] }, ctx);
    expect(reqRes).toBeUndefined();

    await onResponse(
      { choices: [{ message: { content: "Refactored the worker token verifier cleanly." } }] },
      ctx,
    );

    const frags = store.getFragments();
    expect(frags.length).toBe(1);
    expect(frags[0]?.agent).toBe("claude-code");
    expect(frags[0]?.cwdHint).toBe("cyber-dream");
    expect(frags[0]?.summary).not.toContain("sk-secret-");
    expect(frags[0]?.summary).toContain("Refactored the worker token verifier");
  });

  test("ignores remote origin, subagent requests, and internal dream synthesis requests", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cyber-dream-hooks-filter-"));
    tempDirs.push(dir);
    const store = new DreamStore(dir);
    const runtime = new DreamRuntime(store);
    setSharedRuntime(runtime);

    // 1. Remote origin
    await onResponse(
      { text: "This should not be sampled because origin is remote" },
      { origin: "remote", agent: "external", model: "gpt-4o", state: {} },
    );

    // 2. Subagent
    await onResponse(
      { text: "Subagent internal work should not be sampled" },
      { origin: "local", kind: "subagent", agent: "claude-code", model: "claude-sonnet-4", state: {} },
    );

    // 3. Internal synthesis sentinel
    const loopState: Record<string, unknown> = {};
    await onRequest(
      { messages: [{ role: "system", content: `${INTERNAL_SYNTHESIS_SENTINEL} dream` }] },
      { origin: "local", agent: "cyber-dream", model: "gemini-2.5-flash", state: loopState },
    );
    await onResponse(
      { text: "Dream JSON output should not re-enter fragment buffer" },
      { origin: "local", agent: "cyber-dream", model: "gemini-2.5-flash", state: loopState },
    );

    expect(store.getFragments().length).toBe(0);
  });
});
