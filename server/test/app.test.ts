// @vitest-environment node
import { createRequire } from "node:module";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import type { Deps, Row } from "../src/deps";
import { fromPage } from "../src/gate";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");

const HOME = "https://quiz.test";
const QUESTION = { question_text: "What is 2 + 2?", question_type: "multiple_choice", options: ["3", "4"], correct_answer: "1", explanation: "", difficulty: "easy", points: 1 };
const TYPED = { question_text: "Grass is ____.", question_type: "fill_blank", options: ["greenish"], correct_answer: "green", explanation: "", difficulty: "hard", points: 3 };

let clock = Date.UTC(2027, 0, 1, 12);
let model: (name: string, input: any) => Promise<any>;

function makeApp() {
  const db = new DatabaseSync(":memory:");
  const deps: Deps = {
    sql: {
      exec(query, ...values) {
        if (!values.length && /;\s*\S/.test(query)) {
          db.exec(query);
          return { toArray: () => [] };
        }
        const rows = db.prepare(query).all(...values) as Row[];
        return { toArray: () => rows };
      },
    },
    tx(work) {
      db.exec("BEGIN");
      try {
        const out = work();
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    runModel: (name, input) => model(name, input),
    now: () => clock,
  };
  return { app: new App(deps), db };
}

/** A browser: remembers its cookie and sends what a browser sends. */
function visitor(app: App, ip = "203.0.113.5") {
  let cookie = "";
  return async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.fetch(
      new Request(`${HOME}/api/${path}`, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { "cf-connecting-ip": ip, cookie, "sec-fetch-site": "same-origin", ...headers },
      }),
    );
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return { status: res.status, set, ...((await res.json()) as Row) } as Row;
  };
}

const ANNA = { email: "Anna@Example.com", password: "correct horse", full_name: "Anna" };
let app: App;
let db: any;
beforeEach(() => {
  ({ app, db } = makeApp());
  model = async () => {
    throw new Error("no AI in this test");
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("accounts", () => {
  it("signs up, stays signed in, signs out and in again", async () => {
    const anna = visitor(app);
    const up = await anna("POST", "auth/signup", ANNA);
    expect(up.user).toMatchObject({ email: "anna@example.com", user_metadata: { full_name: "Anna" } });
    expect(up.recovery_code).toMatch(/^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
    expect(up.set).toMatch(/HttpOnly; SameSite=Lax; Max-Age=2592000; Secure$/);
    expect((await anna("GET", "auth/me")).user.email).toBe("anna@example.com");
    await anna("POST", "auth/logout", {});
    expect((await anna("GET", "auth/me")).user).toBeNull();
    expect((await anna("POST", "auth/login", { email: "anna@example.com", password: "wrong horse" })).status).toBe(401);
    expect((await anna("POST", "auth/login", { email: "anna@example.com", password: "correct horse" })).user.email).toBe("anna@example.com");
  });

  it("stores neither the password, the code nor the session key", async () => {
    const up = await visitor(app)("POST", "auth/signup", ANNA);
    const all = JSON.stringify([db.prepare("SELECT * FROM users").all(), db.prepare("SELECT * FROM sessions").all(), db.prepare("SELECT * FROM limits").all()]);
    for (const secret of [ANNA.password, up.recovery_code, up.set.match(/=(\w+)/)[1], "203.0.113.5"]) expect(all).not.toContain(secret);
  });

  it("refuses a second account with the same e-mail and short passwords", async () => {
    await visitor(app)("POST", "auth/signup", ANNA);
    expect((await visitor(app)("POST", "auth/signup", { ...ANNA, email: "ANNA@example.com" })).status).toBe(409);
    expect((await visitor(app)("POST", "auth/signup", { ...ANNA, email: "b@example.com", password: "short" })).status).toBe(400);
  });

  it("lets the owner back in with the recovery code, once, and signs out the others", async () => {
    const phone = visitor(app);
    const { recovery_code } = await phone("POST", "auth/signup", ANNA);
    const laptop = visitor(app);
    const reset = { email: ANNA.email, code: recovery_code.toLowerCase().replaceAll("-", " "), new_password: "another horse" };
    const back = await laptop("POST", "auth/recover", reset);
    expect(back.status).toBe(200);
    expect(back.recovery_code).not.toBe(recovery_code);
    expect((await phone("GET", "auth/me")).user).toBeNull();
    expect((await laptop("GET", "auth/me")).user).not.toBeNull();
    expect((await visitor(app)("POST", "auth/recover", reset)).status).toBe(401);
  });

  it("stops guessing after ten wrong attempts, for a quarter of an hour", async () => {
    await visitor(app, "198.51.100.1")("POST", "auth/signup", ANNA);
    const thief = visitor(app);
    const wrong = await Promise.all(Array.from({ length: 12 }, () => thief("POST", "auth/login", { email: ANNA.email, password: "guess guess" })));
    expect(wrong.map((r) => r.status).sort()).toEqual([...Array(10).fill(401), 429, 429]);
    expect((await thief("POST", "auth/login", ANNA)).status).toBe(429);
    clock += 16 * 60_000;
    expect((await thief("POST", "auth/login", ANNA)).status).toBe(200);
  }, 20_000);

  it("ends a session after 30 days without a visit", async () => {
    const anna = visitor(app);
    await anna("POST", "auth/signup", ANNA);
    clock += 20 * 86_400_000;
    expect((await anna("GET", "auth/me")).set).toContain("Max-Age=2592000");
    clock += 31 * 86_400_000;
    expect((await anna("GET", "auth/me")).user).toBeNull();
  });

  it("deletes an account with everything in it", async () => {
    const anna = visitor(app);
    await anna("POST", "auth/signup", ANNA);
    const { quiz } = await anna("POST", "quizzes", { title: "Sums", status: "published", ai_model: "x", usage: { prompt_tokens: 1, completion_tokens: 1 }, questions: [QUESTION] });
    await anna("POST", `quizzes/${quiz.id}/attempts`, { answers: {} });
    expect((await anna("DELETE", "auth/account", { password: "nope nope" })).status).toBe(400);
    expect((await anna("DELETE", "auth/account", { password: ANNA.password })).status).toBe(200);
    for (const t of ["users", "sessions", "quizzes", "questions", "attempts", "activity", "ai_log", "connections"]) {
      expect(db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, t).toBe(0);
    }
  });
});

describe("the way in from the website", () => {
  const call = (headers: Record<string, string>) => new Request("https://server.test/api/quizzes/x?a=1", { method: "POST", body: "{}", headers });

  it("refuses everybody without the key, and everybody while there is none", () => {
    expect((fromPage(call({ "x-page-key": "secret" }), undefined) as Response).status).toBe(503);
    for (const key of ["", "secre", "secrets", "Secret"]) expect((fromPage(call({ "x-page-key": key }), "secret") as Response).status).toBe(403);
  });

  it("restores the address and the visitor, and keeps the key to itself", async () => {
    const out = fromPage(call({ "x-page-key": "secret", "x-page-origin": HOME, "x-visitor": "203.0.113.5", cookie: "a=b" }), "secret") as Request;
    expect(out.url).toBe(`${HOME}/api/quizzes/x?a=1`);
    expect([out.method, await out.text()]).toEqual(["POST", "{}"]);
    expect(Object.fromEntries(out.headers)).toMatchObject({ "cf-connecting-ip": "203.0.113.5", cookie: "a=b" });
    expect([...out.headers.keys()].filter((h) => h.startsWith("x-"))).toEqual([]);
  });
});

describe("other websites and broken requests", () => {
  it("refuses changes that do not come from our own pages", async () => {
    const v = visitor(app);
    expect((await v("POST", "auth/signup", ANNA, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await v("POST", "auth/signup", ANNA, { "sec-fetch-site": "", origin: "https://evil.test" })).status).toBe(403);
    expect((await v("POST", "auth/signup", ANNA, { "sec-fetch-site": "" })).status).toBe(403);
    expect((await v("POST", "auth/signup", ANNA, { "sec-fetch-site": "", origin: HOME })).status).toBe(200);
  });

  it("answers in a readable way to unknown addresses, no JSON and too much text", async () => {
    const v = visitor(app);
    expect(await v("GET", "nothing/here")).toMatchObject({ status: 404, error: expect.any(String) });
    expect((await v("POST", "article", "x".repeat(600_000))).status).toBe(413);
    expect((await v("POST", "auth/login", ["a"])).status).toBe(400);
    expect((await v("GET", "quizzes")).status).toBe(401);
  });

  it.each(["http://localhost/a", "http://169.254.169.254/latest", "http://10.0.0.1/", "ftp://example.com/", "http://user:pw@example.com/", "http://example.com:8080/", "nonsense"])(
    "does not open %s", async (url) => {
      const fetched = vi.spyOn(globalThis, "fetch");
      expect((await visitor(app)("POST", "article", { url })).status).toBe(400);
      expect(fetched).not.toHaveBeenCalled();
      fetched.mockRestore();
    },
  );
});

describe("quizzes", () => {
  const save = { title: "Sums & <b>colours</b>", description: "d", config: { shuffle_answers: true }, questions: [QUESTION, TYPED] };

  it("keeps drafts to their owner and opens published ones by their link", async () => {
    const anna = visitor(app), ben = visitor(app);
    await anna("POST", "auth/signup", ANNA);
    await ben("POST", "auth/signup", { ...ANNA, email: "ben@example.com" });
    const { quiz } = await anna("POST", "quizzes", save);
    expect(quiz).toMatchObject({ status: "draft", slug: null, config: { shuffle_answers: true } });
    expect(quiz.questions.map((q: Row) => q.order_index)).toEqual([0, 1]);
    for (const who of [ben, visitor(app)]) expect((await who("GET", `quizzes/${quiz.id}`)).status).toBe(404);

    const { quiz: live } = await anna("PATCH", `quizzes/${quiz.id}`, { status: "published" });
    expect(live.slug).toMatch(/^sums-b-colours-b-[0-9a-f]{8}$/);
    expect(await visitor(app)("GET", `quizzes/${live.slug}`)).toMatchObject({ owner: false, quiz: { title: save.title } });
    expect(await anna("GET", `quizzes/${live.slug}`)).toMatchObject({ owner: true });
    expect((await anna("PATCH", `quizzes/${quiz.id}`, { title: "New", status: "draft" })).quiz.slug).toBe(live.slug);
    expect((await visitor(app)("GET", `quizzes/${live.slug}`)).status).toBe(404);
  });

  it("never lets one user change what belongs to another", async () => {
    const anna = visitor(app), ben = visitor(app);
    await anna("POST", "auth/signup", ANNA);
    await ben("POST", "auth/signup", { ...ANNA, email: "ben@example.com" });
    const { quiz } = await anna("POST", "quizzes", { ...save, status: "published" });
    const q = quiz.questions[0].id;
    const tries: Array<[string, string, unknown?]> = [
      ["PATCH", `quizzes/${quiz.id}`, { title: "mine" }], ["DELETE", `quizzes/${quiz.id}`, {}], ["POST", `quizzes/${quiz.id}/questions`, QUESTION],
      ["PATCH", `questions/${q}`, { points: 9 }], ["DELETE", `questions/${q}`, {}], ["GET", `quizzes/${quiz.id}/attempts`],
    ];
    for (const [method, path, body] of tries) {
      expect((await ben(method, path, body)).status, `${method} ${path}`).toBe(404);
      expect((await visitor(app)(method, path, body)).status, `${method} ${path}`).toBe(401);
    }
    expect((await anna("GET", `quizzes/${quiz.id}`)).quiz).toEqual(quiz);
  });

  it("changes, adds and removes questions and refuses ones without a right answer", async () => {
    const anna = visitor(app);
    await anna("POST", "auth/signup", ANNA);
    const { quiz } = await anna("POST", "quizzes", save);
    const [first, second] = quiz.questions;
    expect((await anna("PATCH", `questions/${first.id}`, { options: ["3", "4", "5"], correct_answer: "2" })).question).toMatchObject({ options: ["3", "4", "5"], correct_answer: "2", question_text: QUESTION.question_text });
    expect((await anna("PATCH", `questions/${first.id}`, { options: ["3", "4"] })).error).toMatch(/marked as right/);
    expect((await anna("PATCH", `questions/${second.id}`, { correct_answer: " " })).error).toMatch(/answer is missing/);
    expect((await anna("POST", `quizzes/${quiz.id}/questions`, { ...QUESTION, question_type: "true_false", options: [], correct_answer: "0" })).question).toMatchObject({ options: ["True", "False"], order_index: 2 });
    await anna("DELETE", `questions/${second.id}`, {});
    expect((await anna("GET", `quizzes/${quiz.id}`)).quiz.questions).toHaveLength(2);
    expect((await anna("POST", "quizzes", { ...save, questions: [{ ...QUESTION, correct_answer: "7" }] })).error).toMatch(/^Question 1/);
    expect((await anna("GET", "quizzes")).quizzes).toHaveLength(1);
  });

  it("marks on the server and shows the owner the results", async () => {
    const anna = visitor(app);
    await anna("POST", "auth/signup", ANNA);
    const { quiz } = await anna("POST", "quizzes", { ...save, status: "published" });
    const [a, b] = quiz.questions.map((q: Row) => q.id);
    const guest = visitor(app);
    expect(await guest("POST", `quizzes/${quiz.slug}/attempts`, { answers: { [a]: "1", [b]: " The GREEN " }, time_spent_seconds: 12 })).toMatchObject({ earned: 4, total: 4, correct: 2, percent: 100 });
    expect(await guest("POST", `quizzes/${quiz.slug}/attempts`, { answers: { [a]: "1" } })).toMatchObject({ earned: 1, percent: 25 });
    expect((await anna("GET", `quizzes/${quiz.id}/attempts`)).attempts).toHaveLength(2);
    expect(await anna("GET", "analytics")).toMatchObject({
      totalQuizzes: 1, totalQuestions: 2, totalAttempts: 2, avgScore: 63, chartData: [{ attempts: 2, avgScore: 63 }],
      distribution: [{ count: 0 }, { count: 1 }, { count: 0 }, { count: 0 }, { range: "80-100%", count: 1 }],
    });
    expect((await anna("GET", "quizzes")).quizzes[0]).toMatchObject({ question_count: 2, attempt_count: 2 });
  });
});

describe("free AI", () => {
  const quizJson = (n: number) => JSON.stringify({
    title: "T", description: "D",
    questions: Array.from({ length: n }, (_, i) => ({ question_text: `Which number is ${i}?`, question_type: "multiple_choice", options: [`n${i}`, "x", "y", "z"], answer: `n${i}`, explanation: "e", difficulty: "easy" })),
  });
  const article = { title: "A", content: "A sentence about numbers. ".repeat(40), count: 5, difficulty: "mixed", types: ["multiple_choice"], language: "English", topics: [] };
  const answer = (content: string, neurons = 100) => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 20, neurons } });
  const checks = (n: number, wrong = -1) => JSON.stringify({ checks: Array.from({ length: n }, (_, i) => ({ n: i + 1, right: i === wrong ? ["x"] : [`n${i}`] })) });
  const isCheck = (input: any) => input.messages[1].content.startsWith("Answer every question");

  it("writes, drops what the check contradicts and counts the day's use", async () => {
    model = async (_, input) => answer(isCheck(input) ? checks(6, 2) : quizJson(6));
    const guest = visitor(app);
    const made = await guest("POST", "generate", article);
    expect(made.questions.map((q: Row) => q.question_text)).toEqual([0, 1, 3, 4, 5].map((i) => `Which number is ${i}?`));
    expect(made.questions.every((q: Row) => q.options[Number(q.correct_answer)].startsWith("n"))).toBe(true);
    expect(made.allowance).toMatchObject({ remaining: 4, limit: 5, available: true });
    expect(db.prepare("SELECT neurons, quizzes FROM ai_days").get()).toMatchObject({ neurons: 200, quizzes: 1 });
  });

  it("allows five a day for a visitor and starts again the next day", async () => {
    model = async (_, input) => answer(isCheck(input) ? checks(6) : quizJson(6), 1);
    const guest = visitor(app);
    for (let i = 0; i < 5; i++) expect((await guest("POST", "generate", article)).status).toBe(200);
    expect(await guest("POST", "generate", article)).toMatchObject({ status: 429, error: expect.stringContaining("free account") });
    clock += 86_400_000;
    expect((await guest("GET", "generate")).remaining).toBe(5);
  });

  it("gives the try back when the AI fails, and takes the second model when the first is gone", async () => {
    const guest = visitor(app);
    expect((await guest("POST", "generate", article)).status).toBe(503);
    expect((await guest("GET", "generate")).remaining).toBe(5);
    model = async (name, input) => {
      if (name.includes("gemma")) throw new Error("5028: model was deprecated");
      return answer(isCheck(input) ? checks(6) : quizJson(6));
    };
    expect((await guest("POST", "generate", article)).model).toBe("@cf/openai/gpt-oss-120b");
  });

  it("pauses for everybody before the free amount ends", async () => {
    model = async () => {
      throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
    };
    expect(await visitor(app)("POST", "generate", article)).toMatchObject({ status: 503, error: expect.stringContaining("midnight UTC") });
    expect((await visitor(app, "192.0.2.9")("GET", "generate")).available).toBe(false);
  });
});
