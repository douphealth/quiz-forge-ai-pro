import { describe, it, expect, vi, afterEach } from "vitest";
import { api, ApiError } from "@/lib/api";

const answer = (status: number, body: string) =>
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: status < 400, status, json: async () => JSON.parse(body) })));

afterEach(() => vi.unstubAllGlobals());

describe("ApiError", () => {
  it("creates error with message and status", () => {
    const err = new ApiError("Test error", 400);
    expect(err.message).toBe("Test error");
    expect(err.status).toBe(400);
    expect(err.name).toBe("ApiError");
    expect(err instanceof Error).toBe(true);
  });

  it("creates error without status", () => {
    const err = new ApiError("No status");
    expect(err.message).toBe("No status");
    expect(err.status).toBeUndefined();
  });
});

describe("api", () => {
  it("sends JSON with the cookie of this site and returns the answer", async () => {
    answer(200, '{"quiz":{"id":"q1"}}');
    await expect(api.updateQuiz("q 1", { title: "New" })).resolves.toEqual({ quiz: { id: "q1" } });
    expect(fetch).toHaveBeenCalledWith("/api/quizzes/q%201", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: '{"title":"New"}',
    });
  });

  it("passes on the server's sentence and status", async () => {
    answer(429, '{"error":"That was all for today."}');
    await expect(api.allowance()).rejects.toMatchObject({ message: "That was all for today.", status: 429 });
  });

  it("explains an answer that is no JSON", async () => {
    answer(502, "<html>");
    await expect(api.me()).rejects.toMatchObject({ message: expect.stringContaining("no usable answer"), status: 502 });
  });

  it("explains a server that cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err: ApiError = await api.me().catch((e) => e);
    expect(err.message).toContain("cannot be reached");
    expect(err.status).toBeUndefined();
  });
});
