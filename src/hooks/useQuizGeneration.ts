import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { openRouter, readOpenRouterKey } from "@/lib/openrouter";
import type { NewQuiz } from "@/shared/api";
import { generateQuiz, QuizError, type QuizRequest } from "@/shared/quiz";
import type { AIProvider } from "@/stores/quizGenerationStore";
import { useAuth } from "./useAuth";

interface GenerateQuizInput extends QuizRequest {
  provider: AIProvider;
  /** The OpenRouter model; the free AI chooses its own. */
  model: string;
  source_url?: string;
}

/** Longer texts are not sent: the server would refuse them, and the AI reads only a part of them anyway. */
const MAX_TEXT = 300_000;

async function writeQuiz({ provider, model, source_url, ...input }: GenerateQuizInput): Promise<NewQuiz> {
  const request: QuizRequest = { ...input, content: input.content.slice(0, MAX_TEXT) };

  if (provider === "free") {
    const { title, description, questions, usage, model: used } = await api.generate(request);
    return { title, description, questions, usage, ai_model: used || "Free AI", source_url };
  }

  const key = readOpenRouterKey();
  if (!key) throw new QuizError("Enter your OpenRouter key first, or choose the free AI.");
  const { ask, cost } = openRouter(key, model.trim());
  const { title, description, questions, usage } = await generateQuiz(ask, request);
  return { title, description, questions, usage: { ...usage, cost_estimate_usd: cost() }, ai_model: model.trim(), source_url };
}

export function useGenerateQuiz() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: writeQuiz,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["allowance"] }),
  });
}

/** How many free quizzes are left today; an account has more of them than a visitor. */
export function useAllowance(enabled = true) {
  const { user, loading } = useAuth();

  return useQuery({
    queryKey: ["allowance", user?.id],
    queryFn: () => api.allowance(),
    enabled: enabled && !loading,
  });
}
