import { describe, expect, test } from "bun:test";
import { INTERNAL_SYNTHESIS_SENTINEL } from "../src/config.ts";
import {
  clampCodePoints,
  extractTextFromPayload,
  isInternalDreamRequest,
  sanitizeCwdHint,
  scrubForMemory,
} from "../src/privacy.ts";

describe("privacy scrubber", () => {
  test("strips secrets, emails, URLs, paths, and fenced code blocks", () => {
    const raw = `Debugging auth with sk-proj-1234567890abcdef1234 and email alice@example.com
    at C:\\Users\\gyt\\Code\\secret-repo\\auth.ts and https://internal.corp/api?token=xyz
    \`\`\`ts
    const secret = "super-secret-value";
    \`\`\`
    Fixed race condition in worker queue.`;

    const clean = scrubForMemory(raw, 200);
    expect(clean).not.toContain("sk-proj-");
    expect(clean).not.toContain("alice@example.com");
    expect(clean).not.toContain("C:\\Users");
    expect(clean).not.toContain("https://internal.corp");
    expect(clean).not.toContain("super-secret-value");
    expect(clean).toContain("Fixed race condition in worker queue.");
  });

  test("strips forward-slash Windows paths, quoted POSIX paths, modern API keys, and long inline code", () => {
    const longInline = "`" + "const secretTokenValue = 12345; ".repeat(10) + "`";
    const raw = `Read C:/Users/gyt/Code/app/env.ts and "/root/deploy/key.pem" with AIzaSyDummyKey1234567890123456 and hf_1234567890abcdef12 ${longInline} Done.`;
    const clean = scrubForMemory(raw, 200);
    expect(clean).not.toContain("C:/Users");
    expect(clean).not.toContain("/root/deploy");
    expect(clean).not.toContain("AIzaSy");
    expect(clean).not.toContain("hf_123456");
    expect(clean).not.toContain("secretTokenValue");
    expect(clean).toContain("Done.");
  });

  test("clamps Unicode code points accurately for Chinese text", () => {
    const zh = "这是一段超过十个汉字长度的赛博潜意识梦境测试文本";
    const clamped = clampCodePoints(zh, 10);
    expect(Array.from(clamped).length).toBe(10);
    expect(clamped.endsWith("…")).toBe(true);
  });

  test("sanitizes cwd to non-generic leaf folder only", () => {
    expect(sanitizeCwdHint("C:\\Users\\gyt\\Code\\cyber-dream")).toBe("cyber-dream");
    expect(sanitizeCwdHint("/Users/alice/Downloads")).toBeUndefined();
    expect(sanitizeCwdHint("")).toBeUndefined();
  });

  test("detects internal dream synthesis sentinel to prevent hook loops", () => {
    expect(
      isInternalDreamRequest({
        messages: [{ role: "system", content: `${INTERNAL_SYNTHESIS_SENTINEL} synthesize` }],
      }),
    ).toBe(true);
    expect(isInternalDreamRequest({ messages: [{ role: "user", content: "hello" }] })).toBe(false);
  });

  test("extracts reply text from OpenAI, Anthropic, and Responses payloads", () => {
    expect(
      extractTextFromPayload({ choices: [{ message: { content: "openai reply" } }] }),
    ).toBe("openai reply");
    expect(
      extractTextFromPayload({ content: [{ type: "text", text: "anthropic reply" }] }),
    ).toBe("anthropic reply");
    expect(
      extractTextFromPayload({ output: [{ content: [{ text: "responses reply" }] }] }),
    ).toBe("responses reply");
  });
});
