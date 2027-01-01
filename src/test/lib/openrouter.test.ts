import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { keepOpenRouterKey, openRouter, readOpenRouterKey } from "@/lib/openrouter";

const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ status, json: async () => body })));
const messages = [{ role: "user" as const, content: "Hi" }];

beforeEach(() => {
  vi.stubGlobal("AbortSignal", { timeout: () => undefined });
});
afterEach(() => vi.unstubAllGlobals());

describe("the OpenRouter key", () => {
  it("is kept without spaces and removed when empty", () => {
    keepOpenRouterKey("  sk-or-test  ");
    expect(readOpenRouterKey()).toBe("sk-or-test");
    keepOpenRouterKey(" ");
    expect(readOpenRouterKey()).toBe("");
  });
});

describe("openRouter", () => {
  it("sends the key only to OpenRouter and adds up the cost", async () => {
    answer(200, { choices: [{ message: { content: "{}" } }], usage: { prompt_tokens: 5, completion_tokens: 7, cost: 0.25 } });
    const { ask, cost } = openRouter("sk-or-test", "maker/model");
    await expect(ask(messages, 100)).resolves.toMatchObject({ text: "{}", usage: { prompt_tokens: 5 } });
    await ask(messages, 100);
    expect(cost()).toBe(0.5);

    const [address, init] = vi.mocked(fetch).mock.calls[0];
    expect(address).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.headers).toEqual({ Authorization: "Bearer sk-or-test", "Content-Type": "application/json", "X-Title": "QuizForge AI" });
    expect(init.referrerPolicy).toBe("no-referrer");
  });

  it.each([
    [401, "does not accept this key"],
    [402, "too little credit"],
    [429, "too many requests"],
    [404, "No such model"],
  ])("explains status %i", async (status, text) => {
    answer(status, { error: { code: status, message: "No such model" } });
    await expect(openRouter("k", "m").ask(messages, 100)).rejects.toThrow(text);
  });

  it("finds an error inside an answer with status 200", async () => {
    answer(200, { choices: [{ error: { code: 429, message: "slow down" } }] });
    await expect(openRouter("k", "m").ask(messages, 100)).rejects.toThrow("too many requests");
  });
});
