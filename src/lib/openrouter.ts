/** Quizzes with the user's own OpenRouter key. The browser asks OpenRouter itself; the key never goes to our server. */

import { QuizError, type AskModel } from "@/shared/quiz";

const STORAGE_KEY = "quizforge_openrouter_api_key";
const ADDRESS = "https://openrouter.ai/api/v1/chat/completions";
const PATIENCE = 180_000;

export const readOpenRouterKey = () => localStorage.getItem(STORAGE_KEY) || "";

export function keepOpenRouterKey(key: string) {
  if (key.trim()) localStorage.setItem(STORAGE_KEY, key.trim());
  else localStorage.removeItem(STORAGE_KEY);
}

export const OPENROUTER_MODELS: { value: string; label: string; badge?: string }[] = [
  { value: "google/gemini-3.8-flash", label: "Gemini 3.8 Flash", badge: "Fast" },
  { value: "google/gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
  { value: "google/gemini-4-neon", label: "Gemini 4 Neon" },
  { value: "anthropic/claude-haiku-5.5", label: "Claude Haiku 5.5", badge: "Fast" },
  { value: "anthropic/claude-sonnet-5.6", label: "Claude Sonnet 5.6" },
  { value: "anthropic/claude-opus-5.6", label: "Claude Opus 5.6" },
  { value: "openai/gpt-6-luna", label: "GPT-6 Luna" },
  { value: "openai/gpt-6.1-terra", label: "GPT-6.1 Terra" },
  { value: "openai/gpt-6.2-sol", label: "GPT-6.2 Sol" },
  { value: "deepseek/deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash", badge: "Fast" },
  { value: "mistralai/mistral-large-4-0", label: "Mistral Large 4" },
];

interface Problem {
  code?: number | string;
  message?: string;
}
interface Reply {
  error?: Problem;
  choices?: Array<{ message?: { content?: string | null }; error?: Problem }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
}

function explain(status: number, message?: string): string {
  if (status === 401) return "OpenRouter does not accept this key. Check it, or make a new one at openrouter.ai/keys.";
  if (status === 402) return "Your OpenRouter account has too little credit for this model. Add credit at openrouter.ai/credits or choose another model.";
  if (status === 429) return "OpenRouter gets too many requests for this model right now. Wait a minute or choose another model.";
  return `OpenRouter could not do this: ${message || `error ${status}`}`;
}

/** One function that asks the model, and the sum in US dollars of everything it was asked. */
export function openRouter(key: string, model: string) {
  let cost = 0;

  const ask: AskModel = async (messages, maxTokens) => {
    let status: number;
    let reply: Reply;
    try {
      const resp = await fetch(ADDRESS, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "QuizForge AI" },
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(PATIENCE),
        body: JSON.stringify({
          model,
          messages,
          // With low effort about a fifth of the tokens goes into thinking; the rest is what the answer needs.
          reasoning: { effort: "low" },
          max_tokens: Math.ceil(maxTokens * 1.25),
        }),
      });
      status = resp.status;
      reply = await resp.json();
    } catch (err) {
      throw new QuizError(
        (err as Error).name === "TimeoutError"
          ? "The model did not answer within 3 minutes. Try again or choose another model."
          : "OpenRouter did not answer. Check your internet connection and try again.",
      );
    }
    // A model that fails while it writes answers with status 200 and an error inside.
    const problem = reply.error || reply.choices?.[0]?.error;
    if (problem || status >= 400) throw new QuizError(explain(Number(problem?.code) || status, problem?.message));

    cost += reply.usage?.cost || 0;
    return { text: reply.choices?.[0]?.message?.content || "", usage: reply.usage };
  };

  return { ask, cost: () => cost };
}
