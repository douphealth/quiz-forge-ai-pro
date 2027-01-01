/** Everything under /api. The requests and answers are described in src/shared/api.ts. */

import { listPosts, publicUrl, readArticle } from "../../src/shared/article";
import type {
  Activity, AiLog, Allowance, Analytics, ApiQuestion, ApiQuiz, ApiUser, Attempt, AttemptReply, Connection, QuizSummary, SignedIn,
} from "../../src/shared/api";
import { isTyped, QUESTION_TYPES, QuizError, score, type QuestionType } from "../../src/shared/quiz";
import { Refuse, type Deps, type Row } from "./deps";
import { FREE_QUESTIONS, FreeAi } from "./free-ai";
import { SCHEMA } from "./schema";
import { checkPassword, hashPassword, hashRecoveryCode, newRecoveryCode, newToken, sameHash, sha256 } from "./secrets";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SESSION = 30 * DAY;
const COOKIE = "qf_session";
const MAX_BODY = 500_000;

const QUIZZES_PER_USER = 300;
const QUESTIONS_PER_QUIZ = 50;
const FREE_FOR_VISITORS = 5;
const FREE_FOR_USERS = 10;

interface Call {
  request: Request;
  /** The id in the address, if there is one. */
  id: string;
  body: Row;
  /** Salted hash of the visitor's address; the address itself is never stored. */
  visitor: string;
  user: Row | null;
  session: string;
  cookie?: string;
}
type Handler = (c: Call) => unknown;

const iso = (ms: number) => new Date(ms).toISOString();
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const whole = (v: unknown, min: number, max: number, or: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : or;
};

export class App {
  private ai: FreeAi;
  private salt: string;
  private swept = 0;

  constructor(private deps: Deps) {
    deps.sql.exec(SCHEMA);
    deps.sql.exec("INSERT OR IGNORE INTO meta (key, value) VALUES ('salt', ?)", newToken());
    this.salt = this.one("SELECT value FROM meta WHERE key = 'salt'")!.value;
    this.ai = new FreeAi(deps);
  }

  /* ---------- Requests ---------- */

  async fetch(request: Request): Promise<Response> {
    const call = { request, id: "", body: {}, visitor: "", user: null, session: "" } as Call;
    try {
      const handler = this.find(call);
      await this.identify(call);
      if (request.method !== "GET") {
        this.fromOurPage(request);
        call.body = await readBody(request);
      }
      return reply(200, await handler(call), call.cookie);
    } catch (e) {
      if (e instanceof Refuse) return reply(e.status, { error: e.message }, call.cookie);
      if (e instanceof QuizError) return reply(400, { error: e.message });
      console.error(request.method, new URL(request.url).pathname, e instanceof Error ? e.stack : String(e));
      return reply(500, { error: "Something went wrong on our side. Please try again in a moment." });
    }
  }

  private find(call: Call): Handler {
    const parts = new URL(call.request.url).pathname.split("/").filter(Boolean).slice(1);
    if (["quizzes", "questions", "connections"].includes(parts[0]) && parts[1] && parts[1] !== "test") {
      call.id = parts[1];
      parts[1] = ":id";
    }
    const handler = this.routes[`${call.request.method} ${parts.join("/")}`];
    if (!handler) throw new Refuse(404, "There is nothing at this address.");
    return handler;
  }

  /** Changes are accepted from our own pages only, so that another website cannot act in a signed-in user's name. */
  private fromOurPage(request: Request) {
    const site = request.headers.get("sec-fetch-site");
    const origin = request.headers.get("origin");
    const ours = site ? site === "same-origin" : !!origin && URL.canParse(origin) && new URL(origin).host === new URL(request.url).host;
    if (!ours) throw new Refuse(403, "This request did not come from QuizForge.");
  }

  private async identify(call: Call) {
    const now = this.deps.now();
    if (now - this.swept > HOUR) {
      this.swept = now;
      this.run("DELETE FROM limits WHERE expires_at < ?", now);
      this.run("DELETE FROM sessions WHERE expires_at < ?", now);
    }
    // One household or company with IPv6 has many addresses that begin the same.
    const ip = call.request.headers.get("cf-connecting-ip") || "local";
    const place = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
    call.visitor = (await sha256(`${this.salt}:${place}`)).slice(0, 24);

    const token = call.request.headers.get("cookie")?.match(/(?:^|;\s*)qf_session=([0-9a-f]{64})/)?.[1];
    if (!token) return;
    call.session = await sha256(token);
    const row = this.one(
      "SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?",
      call.session, now,
    );
    if (!row) return;
    call.user = row;
    if (row.expires_at - now < SESSION / 2) {
      this.run("UPDATE sessions SET expires_at = ? WHERE id = ?", now + SESSION, call.session);
      call.cookie = cookie(call.request, token, SESSION);
    }
  }

  /* ---------- Small helpers ---------- */

  private rows = (q: string, ...v: unknown[]) => this.deps.sql.exec(q, ...v).toArray();
  private one = (q: string, ...v: unknown[]): Row | undefined => this.rows(q, ...v)[0];
  private run = (q: string, ...v: unknown[]) => void this.deps.sql.exec(q, ...v);

  private count(key: string): number {
    return this.one("SELECT n FROM limits WHERE key = ? AND expires_at > ?", key, this.deps.now())?.n || 0;
  }
  private tick(key: string, until: number, by = 1) {
    this.run(
      `INSERT INTO limits (key, n, expires_at) VALUES (?1, MAX(0, ?2), ?3) ON CONFLICT (key) DO UPDATE SET
         n = MAX(0, CASE WHEN expires_at > ?4 THEN n + ?2 ELSE ?2 END),
         expires_at = CASE WHEN expires_at > ?4 THEN expires_at ELSE ?3 END`,
      key, by, until, this.deps.now(),
    );
  }
  /** Counts one more and refuses beyond the limit. */
  private limit(key: string, max: number, span: number, message = "Too many requests. Please wait a little and try again.") {
    if (this.count(key) >= max) throw new Refuse(429, message);
    this.tick(key, this.deps.now() + span);
  }

  private signedIn(c: Call): Row {
    if (!c.user) throw new Refuse(401, "Please sign in first.");
    return c.user;
  }
  private ownQuiz(c: Call): Row {
    const user = this.signedIn(c);
    const quiz = this.one("SELECT * FROM quizzes WHERE id = ? AND user_id = ?", c.id, user.id);
    if (!quiz) throw new Refuse(404, "This quiz was not found.");
    return quiz;
  }
  private note(user_id: string, action: string, title: string) {
    this.run("INSERT INTO activity (id, user_id, action, title, created_at) VALUES (?, ?, ?, ?, ?)",
      crypto.randomUUID(), user_id, action, title, this.deps.now());
  }

  private routes: Record<string, Handler> = {
    "GET auth/me": (c) => ({ user: c.user ? toUser(c.user) : null }),
    "POST auth/signup": (c) => this.signup(c),
    "POST auth/login": (c) => this.login(c),
    "POST auth/recover": (c) => this.recover(c),
    "POST auth/logout": (c) => {
      if (c.session) this.run("DELETE FROM sessions WHERE id = ?", c.session);
      c.cookie = cookie(c.request, "", 0);
      return { ok: true };
    },
    "POST auth/password": (c) => this.changePassword(c),
    "POST auth/recovery-code": async (c) => {
      const user = await this.confirmed(c, c.body.password);
      const recovery_code = newRecoveryCode();
      this.run("UPDATE users SET recovery = ? WHERE id = ?", await hashRecoveryCode(recovery_code), user.id);
      return { recovery_code };
    },
    "DELETE auth/account": (c) => this.deleteAccount(c),

    "POST article": (c) => {
      this.limit(`read:${c.visitor}`, 60, HOUR);
      return readArticle(str(c.body.url, 2000));
    },
    "GET generate": (c) => this.allowance(c),
    "POST generate": (c) => this.generate(c),

    "GET quizzes": (c) => ({ quizzes: this.quizList(this.signedIn(c).id) }),
    "POST quizzes": (c) => this.createQuiz(c),
    "GET quizzes/:id": (c) => this.readQuiz(c),
    "PATCH quizzes/:id": (c) => this.changeQuiz(c),
    "DELETE quizzes/:id": (c) => {
      const quiz = this.ownQuiz(c);
      this.deps.tx(() => {
        this.dropQuizzes([quiz.id]);
        this.note(quiz.user_id, "quiz_deleted", quiz.title);
      });
      return { ok: true };
    },
    "POST quizzes/:id/questions": (c) => this.addQuestion(c),
    "PATCH questions/:id": (c) => this.changeQuestion(c),
    "DELETE questions/:id": (c) => {
      const q = this.ownQuestion(c);
      this.run("DELETE FROM questions WHERE id = ?", q.id);
      return { ok: true };
    },
    "POST quizzes/:id/attempts": (c) => this.attempt(c),
    "GET quizzes/:id/attempts": (c) => ({
      attempts: this.rows("SELECT * FROM attempts WHERE quiz_id = ? ORDER BY created_at DESC LIMIT 500", this.ownQuiz(c).id).map(
        (a): Attempt => ({
          id: a.id, earned: a.earned, total: a.total, correct: a.correct, percent: a.percent,
          time_spent_seconds: a.seconds, completed_at: iso(a.created_at),
        }),
      ),
    }),

    "GET connections": (c) => ({
      connections: this.rows("SELECT * FROM connections WHERE user_id = ? ORDER BY created_at DESC", this.signedIn(c).id).map(toConnection),
    }),
    "POST connections": (c) => this.connect(c),
    "POST connections/test": async (c) => {
      this.signedIn(c);
      this.limit(`read:${c.visitor}`, 60, HOUR);
      return { ok: true, posts: (await listPosts(siteAddress(c.body.site_url))).length };
    },
    "GET connections/:id/content": async (c) => {
      const site = this.ownConnection(c);
      this.limit(`read:${c.visitor}`, 60, HOUR);
      const posts = await listPosts(site.site_url);
      this.run("UPDATE connections SET last_sync_at = ? WHERE id = ?", this.deps.now(), site.id);
      return { posts };
    },
    "DELETE connections/:id": (c) => {
      this.run("DELETE FROM connections WHERE id = ?", this.ownConnection(c).id);
      return { ok: true };
    },

    "GET analytics": (c) => this.analytics(this.signedIn(c).id),
    "GET ai-usage": (c) => ({
      logs: this.rows("SELECT * FROM ai_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 200", this.signedIn(c).id).map(
        (l): AiLog => ({
          id: l.id, model: l.model, created_at: iso(l.created_at), prompt_tokens: l.prompt_tokens,
          completion_tokens: l.completion_tokens, total_tokens: l.prompt_tokens + l.completion_tokens, cost_estimate_usd: l.cost,
        }),
      ),
    }),
    "GET activity": (c) => ({
      activity: this.rows("SELECT * FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", this.signedIn(c).id).map(
        (a): Activity => ({ id: a.id, action: a.action, details: { title: a.title ?? undefined }, created_at: iso(a.created_at) }),
      ),
    }),
  };

  /* ---------- Accounts ---------- */

  private async openSession(c: Call, user: Row) {
    const token = newToken();
    this.run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", await sha256(token), user.id, this.deps.now() + SESSION);
    c.cookie = cookie(c.request, token, SESSION);
  }

  private async signup(c: Call): Promise<SignedIn> {
    const email = emailOf(c.body.email);
    const full_name = str(c.body.full_name, 80);
    if (!full_name) throw new Refuse(400, "Please enter your name.");
    const password = newPassword(c.body.password);
    if (this.one("SELECT 1 FROM users WHERE email = ?", email)) throw new Refuse(409, "There is already an account with this e-mail. Please sign in.");
    this.limit(`signup:${c.visitor}`, 5, DAY, "Too many new accounts from this connection today. Please try again tomorrow.");

    const recovery_code = newRecoveryCode();
    const user = {
      id: crypto.randomUUID(), email, full_name, password: await hashPassword(password),
      recovery: await hashRecoveryCode(recovery_code), created_at: this.deps.now(),
    };
    try {
      this.run("INSERT INTO users (id, email, full_name, password, recovery, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        user.id, user.email, user.full_name, user.password, user.recovery, user.created_at);
    } catch {
      // The same e-mail was registered while the password was being worked out.
      throw new Refuse(409, "There is already an account with this e-mail. Please sign in.");
    }
    await this.openSession(c, user);
    return { user: toUser(user), recovery_code };
  }

  /** Wrong attempts are counted for the connection and for the account; right ones are not. */
  private async guarded(c: Call, email: string, check: (user: Row | undefined) => Promise<boolean>, message: string): Promise<Row> {
    const wait = "Too many attempts. Please wait 15 minutes and try again.";
    const keys: Array<[string, number]> = [[`login:${c.visitor}`, 10], [`login:${(await sha256(this.salt + email)).slice(0, 24)}`, 30]];
    for (const [key, max] of keys) if (this.count(key) >= max) throw new Refuse(429, wait);
    // Counted before the slow check and given back afterwards, so that many attempts at once cannot slip through.
    for (const [key] of keys) this.tick(key, this.deps.now() + 15 * MINUTE);
    const user = this.one("SELECT * FROM users WHERE email = ?", email);
    if (!(await check(user)) || !user) throw new Refuse(401, message);
    for (const [key] of keys) this.tick(key, this.deps.now() + 15 * MINUTE, -1);
    return user;
  }

  private async login(c: Call): Promise<SignedIn> {
    const password = String(c.body.password ?? "").slice(0, 200);
    const user = await this.guarded(c, emailOf(c.body.email), (u) => checkPassword(password, u?.password ?? null),
      "The e-mail or the password is not right.");
    await this.openSession(c, user);
    return { user: toUser(user) };
  }

  private async recover(c: Call): Promise<SignedIn> {
    const password = newPassword(c.body.new_password);
    const given = await hashRecoveryCode(str(c.body.code, 60));
    const user = await this.guarded(c, emailOf(c.body.email), async (u) => sameHash(given, u?.recovery ?? ""),
      "The e-mail or the recovery code is not right.");
    const recovery_code = newRecoveryCode();
    const [hash, recovery] = [await hashPassword(password), await hashRecoveryCode(recovery_code)];
    this.deps.tx(() => {
      this.run("UPDATE users SET password = ?, recovery = ? WHERE id = ?", hash, recovery, user.id);
      this.run("DELETE FROM sessions WHERE user_id = ?", user.id);
    });
    await this.openSession(c, user);
    return { user: toUser(user), recovery_code };
  }

  /** The signed-in user, after typing the password once more. */
  private confirmed(c: Call, password: unknown): Promise<Row> {
    return this.guarded(c, this.signedIn(c).email, (u) => checkPassword(String(password ?? "").slice(0, 200), u?.password ?? null),
      "The password is not right.").catch((e) => {
      // 401 would look like a lost session to the page.
      throw e instanceof Refuse && e.status === 401 ? new Refuse(400, e.message) : e;
    });
  }

  private async changePassword(c: Call) {
    this.signedIn(c);
    const password = newPassword(c.body.new_password);
    const user = await this.confirmed(c, c.body.current_password);
    const hash = await hashPassword(password);
    this.deps.tx(() => {
      this.run("UPDATE users SET password = ? WHERE id = ?", hash, user.id);
      this.run("DELETE FROM sessions WHERE user_id = ? AND id <> ?", user.id, c.session);
    });
    return { ok: true };
  }

  private async deleteAccount(c: Call) {
    const user = await this.confirmed(c, c.body.password);
    this.deps.tx(() => {
      this.dropQuizzes(this.rows("SELECT id FROM quizzes WHERE user_id = ?", user.id).map((q) => q.id));
      for (const table of ["sessions", "connections", "activity", "ai_log"]) this.run(`DELETE FROM ${table} WHERE user_id = ?`, user.id);
      this.run("DELETE FROM users WHERE id = ?", user.id);
    });
    c.cookie = cookie(c.request, "", 0);
    return { ok: true };
  }

  /* ---------- Free AI ---------- */

  private allowanceKey = (c: Call) => (c.user ? `gen:user:${c.user.id}` : `gen:${c.visitor}`);

  private allowance(c: Call): Allowance {
    const limit = c.user ? FREE_FOR_USERS : FREE_FOR_VISITORS;
    return {
      limit,
      remaining: Math.max(0, limit - this.count(this.allowanceKey(c))),
      available: this.ai.available(),
      max_questions: FREE_QUESTIONS,
      resets_at: iso(this.midnight()),
    };
  }
  private midnight = () => (Math.floor(this.deps.now() / DAY) + 1) * DAY;

  private async generate(c: Call) {
    const b = c.body;
    const content = str(b.content, 300_000);
    if (content.length < 50) throw new Refuse(400, "There is too little text here to make a quiz from.");
    const count = whole(b.count, 1, 50, 10);
    if (count > FREE_QUESTIONS) throw new Refuse(400, `The free AI writes up to ${FREE_QUESTIONS} questions at a time.`);
    const list = (v: unknown) => (Array.isArray(v) ? v : []);
    const types = list(b.types).filter((t): t is QuestionType => QUESTION_TYPES.includes(t));

    const { remaining, limit } = this.allowance(c);
    if (!remaining) {
      throw new Refuse(429, c.user
        ? `You have used your ${limit} free quizzes for today. They start again at midnight UTC. With your own OpenRouter key you can go on right now.`
        : `You have used the ${limit} free quizzes for today. With a free account you get ${FREE_FOR_USERS} a day, with your own OpenRouter key as many as you like.`);
    }
    // A second count per connection, or new accounts would be a way around the first one.
    const keys = [this.allowanceKey(c), `gen:all:${c.visitor}`];
    if (this.count(keys[1]) >= 20) throw new Refuse(429, "This connection has used its free quizzes for today. They start again at midnight UTC.");
    for (const key of keys) this.tick(key, this.midnight());
    try {
      const quiz = await this.ai.write({
        title: str(b.title, 300), content, count, types,
        difficulty: str(b.difficulty, 20) || "mixed",
        language: str(b.language, 40) || "English",
        topics: list(b.topics).map((t) => str(t, 80)).filter(Boolean).slice(0, 10),
      });
      return { ...quiz, allowance: this.allowance(c) };
    } catch (e) {
      for (const key of keys) this.tick(key, this.midnight(), -1);
      if (e instanceof Refuse || e instanceof QuizError) throw e;
      throw new Refuse(503, "The free AI did not answer. Please try again in a moment.");
    }
  }

  /* ---------- Quizzes ---------- */

  private quizList(userId: string): QuizSummary[] {
    return this.rows(
      `SELECT q.*, (SELECT COUNT(*) FROM questions WHERE quiz_id = q.id) question_count,
              (SELECT COUNT(*) FROM attempts WHERE quiz_id = q.id) attempt_count
       FROM quizzes q WHERE user_id = ? ORDER BY created_at DESC`, userId,
    ).map((q) => ({ ...toQuiz(q), question_count: q.question_count, attempt_count: q.attempt_count }));
  }

  private fullQuiz(q: Row): ApiQuiz {
    return { ...toQuiz(q), questions: this.questionsOf(q.id) };
  }
  private questionsOf = (quizId: string) =>
    this.rows("SELECT * FROM questions WHERE quiz_id = ? ORDER BY order_index, id", quizId).map(toQuestion);

  /** Anybody with the link sees a published quiz; a draft exists for its owner only. */
  private visibleQuiz(c: Call) {
    const quiz = this.one("SELECT * FROM quizzes WHERE id = ?1 OR slug = ?1", c.id);
    const owner = !!quiz && quiz.user_id === c.user?.id;
    if (!quiz || (quiz.status !== "published" && !owner)) throw new Refuse(404, "This quiz was not found. It may be a draft or deleted.");
    return { quiz, owner };
  }
  private readQuiz(c: Call) {
    const { quiz, owner } = this.visibleQuiz(c);
    return { quiz: this.fullQuiz(quiz), owner };
  }

  private createQuiz(c: Call) {
    const user = this.signedIn(c);
    const b = c.body;
    const title = str(b.title, 200);
    if (!title) throw new Refuse(400, "The quiz needs a title.");
    const list = Array.isArray(b.questions) ? b.questions : [];
    if (!list.length) throw new Refuse(400, "The quiz needs at least one question.");
    if (list.length > QUESTIONS_PER_QUIZ) throw new Refuse(400, `A quiz can have up to ${QUESTIONS_PER_QUIZ} questions.`);
    if (this.one("SELECT COUNT(*) n FROM quizzes WHERE user_id = ?", user.id)!.n >= QUIZZES_PER_USER) {
      throw new Refuse(400, `You have ${QUIZZES_PER_USER} quizzes, the most an account can hold. Please delete some first.`);
    }
    this.limit(`save:${user.id}`, 60, HOUR);

    const questions = list.map((q: unknown, i: number) => validQuestion(q as Row, `Question ${i + 1}`));
    const published = b.status === "published";
    const id = crypto.randomUUID();
    const now = this.deps.now();
    const model = str(b.ai_model, 80) || null;
    this.deps.tx(() => {
      this.run(
        `INSERT INTO quizzes (id, user_id, title, description, slug, status, config, ai_model, source_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, user.id, title, str(b.description, 1000) || null, published ? newSlug(title) : null, published ? "published" : "draft",
        configOf(b.config), model, webAddress(b.source_url), now, now,
      );
      questions.forEach((q: ValidQuestion, i: number) => this.insertQuestion(id, i, q));
      if (b.usage && model) {
        this.run("INSERT INTO ai_log (id, user_id, model, prompt_tokens, completion_tokens, cost, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          crypto.randomUUID(), user.id, model, whole(b.usage.prompt_tokens, 0, 1e7, 0), whole(b.usage.completion_tokens, 0, 1e7, 0),
          Math.min(100, Math.max(0, Number(b.usage.cost_estimate_usd) || 0)), now);
      }
      this.note(user.id, published ? "quiz_published" : "quiz_created", title);
    });
    return { quiz: this.fullQuiz(this.one("SELECT * FROM quizzes WHERE id = ?", id)!) };
  }

  private changeQuiz(c: Call) {
    const quiz = this.ownQuiz(c);
    const b = c.body;
    const title = "title" in b ? str(b.title, 200) : quiz.title;
    if (!title) throw new Refuse(400, "The quiz needs a title.");
    const status = b.status === "published" || b.status === "draft" ? b.status : quiz.status;
    if (status === "published" && quiz.status !== "published" && !this.questionsOf(quiz.id).length) {
      throw new Refuse(400, "Add a question before you publish the quiz.");
    }
    this.deps.tx(() => {
      this.run("UPDATE quizzes SET title = ?, description = ?, status = ?, config = ?, slug = ?, updated_at = ? WHERE id = ?",
        title, "description" in b ? str(b.description, 1000) || null : quiz.description, status,
        "config" in b ? configOf(b.config) : quiz.config, quiz.slug ?? (status === "published" ? newSlug(title) : null), this.deps.now(), quiz.id);
      if (status === "published" && quiz.status !== "published") this.note(quiz.user_id, "quiz_published", title);
    });
    return { quiz: this.fullQuiz(this.one("SELECT * FROM quizzes WHERE id = ?", quiz.id)!) };
  }

  /** Inside a transaction. */
  private dropQuizzes(ids: string[]) {
    for (const id of ids) {
      this.run("DELETE FROM questions WHERE quiz_id = ?", id);
      this.run("DELETE FROM attempts WHERE quiz_id = ?", id);
      this.run("DELETE FROM quizzes WHERE id = ?", id);
    }
  }

  /* ---------- Questions ---------- */

  private insertQuestion(quizId: string, order: number, q: ValidQuestion): string {
    const id = crypto.randomUUID();
    this.run(
      `INSERT INTO questions (id, quiz_id, order_index, question_text, question_type, options, correct_answer, explanation, difficulty, points, bloom)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, quizId, order, q.question_text, q.question_type, JSON.stringify(q.options), q.correct_answer, q.explanation, q.difficulty, q.points, q.bloom,
    );
    return id;
  }
  private question = (id: string) => ({ question: toQuestion(this.one("SELECT * FROM questions WHERE id = ?", id)!) });

  private ownQuestion(c: Call): Row {
    const q = this.one("SELECT x.* FROM questions x JOIN quizzes q ON q.id = x.quiz_id WHERE x.id = ? AND q.user_id = ?", c.id, this.signedIn(c).id);
    if (!q) throw new Refuse(404, "This question was not found.");
    return q;
  }

  private addQuestion(c: Call) {
    const quiz = this.ownQuiz(c);
    const q = validQuestion(c.body, "The question");
    const have = this.one("SELECT COUNT(*) n, COALESCE(MAX(order_index), -1) last FROM questions WHERE quiz_id = ?", quiz.id)!;
    if (have.n >= QUESTIONS_PER_QUIZ) throw new Refuse(400, `A quiz can have up to ${QUESTIONS_PER_QUIZ} questions.`);
    return this.question(this.insertQuestion(quiz.id, have.last + 1, q));
  }

  private changeQuestion(c: Call) {
    const old = this.ownQuestion(c);
    const { bloom_taxonomy_level, ...rest } = toQuestion(old);
    const q = validQuestion({ ...rest, bloom_level: bloom_taxonomy_level, ...c.body }, "The question");
    this.run(
      `UPDATE questions SET question_text = ?, question_type = ?, options = ?, correct_answer = ?, explanation = ?, difficulty = ?, points = ?, bloom = ? WHERE id = ?`,
      q.question_text, q.question_type, JSON.stringify(q.options), q.correct_answer, q.explanation, q.difficulty, q.points, q.bloom, old.id,
    );
    return this.question(old.id);
  }

  /* ---------- Results ---------- */

  private attempt(c: Call): AttemptReply {
    const { quiz } = this.visibleQuiz(c);
    this.limit(`attempt:${c.visitor}`, 60, HOUR);
    const questions = this.questionsOf(quiz.id);
    const given = (c.body.answers && typeof c.body.answers === "object" ? c.body.answers : {}) as Row;
    const result = score(questions, questions.map((q) => (given[q.id] === undefined ? null : str(given[q.id], 300))));
    const seconds = c.body.time_spent_seconds === undefined ? null : whole(c.body.time_spent_seconds, 0, 86_400, 0);
    this.run("INSERT INTO attempts (id, quiz_id, earned, total, correct, percent, seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      crypto.randomUUID(), quiz.id, result.earned, result.total, result.correct, result.percent, seconds, this.deps.now());
    return result;
  }

  private analytics(userId: string): Analytics {
    const mine = "FROM attempts a JOIN quizzes q ON q.id = a.quiz_id WHERE q.user_id = ?";
    const n = this.one(
      `SELECT (SELECT COUNT(*) FROM quizzes WHERE user_id = ?1) quizzes,
              (SELECT COUNT(*) FROM questions x JOIN quizzes q ON q.id = x.quiz_id WHERE q.user_id = ?1) questions,
              (SELECT COUNT(*) FROM connections WHERE user_id = ?1) connections`, userId)!;
    const all = this.one(`SELECT COUNT(*) n, AVG(a.percent) avg ${mine}`, userId)!;
    const days = this.rows(
      `SELECT date(a.created_at / 1000, 'unixepoch') day, COUNT(*) n, AVG(a.percent) avg ${mine} AND a.created_at > ? GROUP BY day ORDER BY day`,
      userId, this.deps.now() - 30 * DAY);
    const parts = new Map(this.rows(`SELECT MIN(a.percent / 20, 4) part, COUNT(*) n ${mine} GROUP BY part`, userId).map((r) => [r.part, r.n]));
    return {
      totalQuizzes: n.quizzes, totalQuestions: n.questions, totalConnections: n.connections,
      totalAttempts: all.n, avgScore: Math.round(all.avg || 0),
      chartData: days.map((d) => ({ date: d.day, attempts: d.n, avgScore: Math.round(d.avg) })),
      distribution: ["0-19%", "20-39%", "40-59%", "60-79%", "80-100%"].map((range, i) => ({ range, count: parts.get(i) || 0 })),
    };
  }

  /* ---------- WordPress sites ---------- */

  private ownConnection(c: Call): Row {
    const site = this.one("SELECT * FROM connections WHERE id = ? AND user_id = ?", c.id, this.signedIn(c).id);
    if (!site) throw new Refuse(404, "This site was not found.");
    return site;
  }

  private async connect(c: Call) {
    const user = this.signedIn(c);
    const site_url = siteAddress(c.body.site_url);
    const site_name = str(c.body.site_name, 80) || new URL(site_url).hostname;
    const has = () => this.rows("SELECT site_url FROM connections WHERE user_id = ?", user.id).map((r) => r.site_url);
    if (has().length >= 30) throw new Refuse(400, "An account can hold up to 30 sites.");
    this.limit(`read:${c.visitor}`, 60, HOUR);
    await listPosts(site_url);
    if (has().includes(site_url)) throw new Refuse(409, "This site is already in your list.");
    const id = crypto.randomUUID();
    this.deps.tx(() => {
      this.run("INSERT INTO connections (id, user_id, site_name, site_url, last_sync_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        id, user.id, site_name, site_url, this.deps.now(), this.deps.now());
      this.note(user.id, "site_connected", site_name);
    });
    return { connection: toConnection(this.one("SELECT * FROM connections WHERE id = ?", id)!) };
  }
}

/* ---------- Input ---------- */

async function readBody(request: Request): Promise<Row> {
  const tooBig = () => new Refuse(413, "This is too much text for one request.");
  if (Number(request.headers.get("content-length")) > MAX_BODY) throw tooBig();
  const text = await request.text();
  if (text.length > MAX_BODY) throw tooBig();
  if (!text) return {};
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    /* said below */
  }
  throw new Refuse(400, "The request could not be read.");
}

function emailOf(v: unknown): string {
  const email = str(v, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Refuse(400, "Please enter a valid e-mail address.");
  return email;
}
function newPassword(v: unknown): string {
  const password = String(v ?? "");
  if (password.length < 8) throw new Refuse(400, "The password needs at least 8 characters.");
  if (password.length > 200) throw new Refuse(400, "The password can have up to 200 characters.");
  return password;
}

function siteAddress(v: unknown): string {
  const raw = str(v, 300);
  return publicUrl(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`).origin;
}
function webAddress(v: unknown): string | null {
  const raw = str(v, 2000);
  return /^https?:\/\//i.test(raw) && URL.canParse(raw) ? raw : null;
}

function configOf(v: unknown): string {
  const text = JSON.stringify(v && typeof v === "object" && !Array.isArray(v) ? v : {});
  if (text.length > 4000) throw new Refuse(400, "The quiz settings are too long.");
  return text;
}

interface ValidQuestion {
  question_text: string;
  question_type: QuestionType;
  options: string[];
  correct_answer: string;
  explanation: string;
  difficulty: string;
  points: number;
  bloom: string | null;
}

function validQuestion(q: Row, name: string): ValidQuestion {
  const refuse = (why: string) => new Refuse(400, `${name}: ${why}`);
  const question_text = str(q?.question_text, 1000);
  if (!question_text) throw refuse("the text is missing.");
  const type = (q.question_type || "multiple_choice") as QuestionType;
  if (!QUESTION_TYPES.includes(type)) throw refuse("this kind of question is not known.");
  let options: string[] = (Array.isArray(q.options) ? q.options : []).slice(0, 10).map((o: unknown) => str(o, 500));
  let correct_answer = str(q.correct_answer, 300);
  if (isTyped(type)) {
    options = options.filter(Boolean);
    if (!correct_answer) throw refuse("the right answer is missing.");
  } else {
    if (type === "true_false") options = ["True", "False"];
    if (options.length < 2 || options.some((o) => !o)) throw refuse("it needs at least two choices, and none may be empty.");
    if (!/^\d+$/.test(correct_answer) || Number(correct_answer) >= options.length) throw refuse("no choice is marked as right.");
    correct_answer = String(Number(correct_answer));
  }
  return {
    question_text, question_type: type, options, correct_answer,
    explanation: str(q.explanation, 3000),
    difficulty: ["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : "medium",
    points: whole(q.points, 1, 100, 1),
    bloom: str(q.bloom_level, 20) || null,
  };
}

function newSlug(title: string): string {
  const words = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "");
  return `${words || "quiz"}-${newToken().slice(0, 8)}`;
}

/* ---------- Output ---------- */

const toUser = (u: Row): ApiUser => ({
  id: u.id, email: u.email, created_at: iso(u.created_at), user_metadata: { full_name: u.full_name },
});
const toQuiz = (q: Row): Omit<ApiQuiz, "questions"> => ({
  id: q.id, title: q.title, description: q.description, slug: q.slug, status: q.status, config: JSON.parse(q.config),
  ai_model: q.ai_model, source_url: q.source_url, created_at: iso(q.created_at), updated_at: iso(q.updated_at),
});
const toQuestion = (q: Row): ApiQuestion => ({
  id: q.id, order_index: q.order_index, question_text: q.question_text, question_type: q.question_type,
  options: JSON.parse(q.options), correct_answer: q.correct_answer, explanation: q.explanation,
  difficulty: q.difficulty, points: q.points, bloom_taxonomy_level: q.bloom,
});
const toConnection = (s: Row): Connection => ({
  id: s.id, site_name: s.site_name, site_url: s.site_url, is_active: true,
  last_sync_at: s.last_sync_at ? iso(s.last_sync_at) : null, created_at: iso(s.created_at),
});

function cookie(request: Request, token: string, age: number): string {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${age / 1000}${secure}`;
}

function reply(status: number, data: unknown, setCookie?: string): Response {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  if (setCookie) headers.set("Set-Cookie", setCookie);
  return new Response(JSON.stringify(data), { status, headers });
}
