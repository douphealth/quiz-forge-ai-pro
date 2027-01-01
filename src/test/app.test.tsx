import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ApiQuiz, ApiUser } from "@/shared/api";

/** The whole app in front of a pretended server. */

const ada: ApiUser = { id: "ada", email: "ada@example.com", created_at: "2026-01-01T00:00:00Z", user_metadata: { full_name: "Ada" } };
const quiz: ApiQuiz = {
  id: "q1", title: "Cadence", description: null, slug: "cadence", status: "published", config: { max_attempts: 1 }, ai_model: null,
  source_url: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
  questions: [{
    id: "one", order_index: 0, question_type: "multiple_choice", question_text: "Which letter?", options: ["alpha", "beta", "gamma", "delta"],
    correct_answer: "2", explanation: "", difficulty: "easy", points: 1, bloom_taxonomy_level: null,
  }],
};

let replies: Record<string, unknown>;
let sent: Record<string, unknown>;
let App: () => ReactElement;
let root: Root | undefined;

const close = () => {
  root?.unmount();
  root = undefined;
  document.body.innerHTML = "";
};
const open = (path: string) => {
  close();
  window.history.pushState(null, "", path);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  root.render(<App />);
};

/** Waits until something is on the page. */
const until = <T,>(what: string, find: () => T) =>
  vi.waitFor(() => {
    const found = find();
    if (!found) throw new Error(`Not on the page: ${what}. The page says: ${document.body.textContent}`);
    return found;
  }, { timeout: 20_000, interval: 50 });

const text = (part: string) => until(part, () => document.body.textContent.includes(part));
/** The last one of that name: an open dialog stands after the page that it belongs to. */
const findButton = (name: string) =>
  [...document.querySelectorAll("button")].reverse().find((b) => (b.getAttribute("aria-label") || b.textContent).includes(name));
const button = (name: string) => until(`button ${name}`, () => findButton(name));
const click = async (name: string) => (await button(name)).click();

const type = async (label: string, value: string) => {
  const field = await until(`field ${label}`, () => document.querySelector<HTMLInputElement>(`[aria-label="${label}"]`));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
};

beforeAll(async () => {
  vi.stubGlobal("fetch", vi.fn(async (path: string, { method, body }: RequestInit) => {
    const call = `${method} ${path.replace("/api", "")}`;
    if (body) sent[call] = JSON.parse(String(body));
    const reply = replies[call];
    return { ok: !!reply, status: reply ? 200 : 404, json: async () => reply ?? { error: `No reply to ${call}` } };
  }));
  replies = { "GET /auth/me": { user: null } };
  App = (await import("@/App")).default;
}, 60_000);

beforeEach(async () => {
  const { useAuthStore } = await import("@/stores/authStore");
  const { queryClient } = await import("@/lib/queryClient");
  useAuthStore.setState({ user: null, loading: false });
  queryClient.clear();
  localStorage.clear();
  sessionStorage.clear();
  replies = {};
  sent = {};
});
afterEach(close);

describe("a visitor", () => {
  it("makes a quiz without an account, and a reload does not lose it", async () => {
    replies["POST /article"] = { title: "Running", content: "x".repeat(100) };
    replies["POST /generate"] = {
      title: "Running well", description: "", usage: { prompt_tokens: 1, completion_tokens: 1 }, model: "m",
      questions: [{
        question_text: "Steps per minute: ____", question_type: "fill_blank", options: ["ninety"], correct_answer: "90",
        explanation: "", difficulty: "medium", points: 2, bloom_level: null,
      }],
    };
    open("/");
    await type("Article address", "example.com/running");
    await click("Generate Quiz");
    await text("Running well");
    expect(sent["POST /article"]).toEqual({ url: "https://example.com/running" });

    open(window.location.pathname);
    await click("Start Quiz");
    await type("Your answer", "Ninety");
    await click("Submit");
    await click("Submit");
    await text("1/1 correct");
    expect(findButton("Sign up to save")).toBeTruthy();
    expect(Object.keys(sent)).toEqual(["POST /article", "POST /generate"]);
  }, 60_000);

  it("sends the answer in the order of the saved quiz and keeps to the number of attempts", async () => {
    replies["GET /quizzes/cadence"] = { quiz, owner: false };
    replies["POST /quizzes/q1/attempts"] = { earned: 1, total: 1, correct: 1, percent: 100 };
    open("/quiz/cadence");
    await click("Start Quiz");
    await click("gamma");
    await click("Submit");
    await click("Submit");
    await text("1/1 correct");
    expect(sent["POST /quizzes/q1/attempts"]).toMatchObject({ answers: { one: "2" } });
    expect(findButton("Retake")).toBeUndefined();

    open("/quiz/cadence");
    expect((await button("Start Quiz")).disabled).toBe(true);
  }, 60_000);

  it("is sent to the sign-in page by the dashboard and by the old callback address", async () => {
    for (const path of ["/dashboard", "/auth/callback"]) {
      open(path);
      await text("Welcome back");
      expect(window.location.pathname).toBe("/auth/login");
    }
  }, 60_000);
});

describe("an owner", () => {
  beforeEach(async () => {
    const { useAuthStore } = await import("@/stores/authStore");
    useAuthStore.setState({ user: ada });
    replies["GET /quizzes"] = { quizzes: [] };
    replies["GET /connections"] = { connections: [] };
  });

  it("changes an option text, adds an option and both are saved", async () => {
    replies["GET /quizzes/q1"] = { quiz, owner: true };
    replies["PATCH /questions/one"] = { question: quiz.questions[0] };
    open("/dashboard/quizzes/q1");
    await click("Which letter");
    await type("Option A", "aleph");
    await click("+ Add Option");
    await text("every option needs a text");
    await type("Option E", "epsilon");
    const saved = await until("the saved question", () => sent["PATCH /questions/one"]);
    expect(saved).toMatchObject({ options: ["aleph", "beta", "gamma", "delta", "epsilon"], correct_answer: "2" });
  }, 60_000);

  it("sees the account card in the settings", async () => {
    open("/dashboard/settings");
    await text("Signed in as ada@example.com");
    expect((await button("Delete my account")).disabled).toBe(true);
  }, 60_000);
});
