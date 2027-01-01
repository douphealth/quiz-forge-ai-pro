/**
 * The free AI. Cloudflare gives 10,000 "neurons" a day to the whole account; a quiz of ten questions takes about 120.
 * The day's sum is kept here and the AI pauses before the free amount ends, so that it can never cost anything.
 */

import { generateQuiz, type DraftQuiz, type Message, type QuizRequest } from "../../src/shared/quiz";
import { Refuse, type Deps } from "./deps";

/** Tried in this order: models are taken out of service from time to time. */
const WRITERS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/openai/gpt-oss-120b"];
/** In a trial with wrong answers put in on purpose, the first one found them all and was the cheapest. */
const CHECKERS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/openai/gpt-oss-20b"];
const SETTINGS: Record<string, object> = {
  "@cf/google/gemma-4-26b-a4b-it": { chat_template_kwargs: { enable_thinking: false } },
  "@cf/openai/gpt-oss-120b": { reasoning_effort: "low" },
  "@cf/openai/gpt-oss-20b": { reasoning_effort: "low" },
};

const NEURONS_PER_DAY = 7_500; // the rest of the 10,000 stays for other apps of the same account
export const FREE_QUESTIONS = 20;
const PAUSED =
  "Today's free AI is used up. It starts again at midnight UTC. With your own OpenRouter key you can go on right now.";

const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export class FreeAi {
  /** What the quizzes being written right now will need, so that many at once cannot pass the limit together. */
  private reserved = 0;

  constructor(private deps: Deps) {}

  available(need = 300): boolean {
    const row = this.deps.sql.exec("SELECT neurons FROM ai_days WHERE day = ?", dayOf(this.deps.now())).toArray()[0];
    return Number(row?.neurons || 0) + this.reserved + need <= NEURONS_PER_DAY;
  }

  private add(neurons: number, quizzes = 0) {
    this.deps.sql.exec(
      `INSERT INTO ai_days (day, neurons, quizzes) VALUES (?, ?, ?)
       ON CONFLICT (day) DO UPDATE SET neurons = neurons + excluded.neurons, quizzes = quizzes + excluded.quizzes`,
      dayOf(this.deps.now()), neurons, quizzes,
    );
  }

  private asker(models: string[], temperature: number, used: (model: string) => void) {
    return async (messages: Message[], max_tokens: number) => {
      let last: unknown;
      for (const model of models) {
        try {
          const input = { messages, max_tokens, temperature, ...SETTINGS[model] };
          const reply = await withTimeout(this.deps.runModel(model, input), 60_000);
          this.add(Number(reply?.usage?.neurons) || 150);
          const text = reply?.choices?.[0]?.message?.content ?? reply?.response;
          if (!text) throw new Error("empty answer");
          used(model);
          return { text: typeof text === "string" ? text : JSON.stringify(text), usage: reply.usage };
        } catch (e) {
          last = e;
          console.error("model failed", model, String(e).slice(0, 300));
          if (/\b4006\b|daily free allocation/i.test(String(e))) {
            // Another app used up the account's free amount: no more questions to the AI until tomorrow.
            this.add(NEURONS_PER_DAY);
            throw new Refuse(503, PAUSED);
          }
        }
      }
      throw last;
    };
  }

  async write(req: QuizRequest): Promise<DraftQuiz> {
    const need = 100 + req.count * 15;
    if (!this.available(need)) throw new Refuse(503, PAUSED);
    this.reserved += need;
    let model = WRITERS[0];
    try {
      const quiz = await generateQuiz(
        this.asker(WRITERS, 0.6, (m) => (model = m)),
        req,
        this.asker(CHECKERS, 0.1, () => {}),
      );
      this.add(0, 1);
      return { ...quiz, model };
    } finally {
      this.reserved -= need;
    }
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new Error("timeout")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
