/** Everything about taking a quiz that is not on the screen: settings, order, answers, attempts and unsaved previews. */

import type { ApiQuestion, ApiQuiz, NewQuiz, QuizConfig } from "@/shared/api";
import { isTyped, shuffled, withShuffledOptions } from "@/shared/quiz";

/* ---------- Settings ---------- */

/** The settings of a quiz with a value for each; the settings page shows the same values. */
export const quizSettings = (config: QuizConfig = {}) => ({
  time_limit_minutes: config.time_limit_minutes || null,
  shuffle_questions: config.shuffle_questions ?? true,
  shuffle_answers: config.shuffle_answers ?? true,
  show_correct_answers: config.show_correct_answers !== false,
  show_explanations: config.show_explanations ?? true,
  passing_score: config.passing_score ?? 70,
  max_attempts: config.max_attempts || null,
});
export type QuizSettings = ReturnType<typeof quizSettings>;

/* ---------- Order and answers ---------- */

export type PlayableQuiz = Pick<ApiQuiz, "id" | "title" | "description" | "config" | "questions">;

/** A question as it is shown; order[i] is the place that the i-th shown option has in the saved question. */
export type ShownQuestion = ApiQuestion & { order: number[] };
export type ShownAnswer = number | string | null;

export function inShownOrder(
  questions: ApiQuestion[],
  settings: Pick<QuizSettings, "shuffle_questions" | "shuffle_answers">,
  random?: () => number,
): ShownQuestion[] {
  return (settings.shuffle_questions ? shuffled(questions, random) : questions).map((q) => {
    const places = { ...q, options: q.options.map((_, i) => String(i)) };
    const { options, correct_answer } = settings.shuffle_answers ? withShuffledOptions(places, random) : places;
    const order = options.map(Number);
    return { ...q, correct_answer, order, options: order.map((i) => q.options[i]) };
  });
}

/** The answers as the server wants them: by question, choices in the order of the saved question. */
export function toSavedOrder(questions: ShownQuestion[], answers: ShownAnswer[]): Record<string, string> {
  const given: Record<string, string> = {};
  questions.forEach((q, i) => {
    const answer = answers[i];
    if (answer === null || answer === undefined || answer === "") return;
    given[q.id] = isTyped(q.question_type) ? String(answer) : String(q.order[Number(answer)]);
  });
  return given;
}

/* ---------- Attempts on this device ---------- */

const attemptsKey = (quizId: string) => `quizforge_attempts_${quizId}`;

export const attemptsUsed = (quizId: string) => Number(localStorage.getItem(attemptsKey(quizId))) || 0;

export function countAttempt(quizId: string): number {
  const used = attemptsUsed(quizId) + 1;
  localStorage.setItem(attemptsKey(quizId), String(used));
  return used;
}

/* ---------- Previews ---------- */

/** A quiz that is not saved on the server. It is kept in this browser tab, where a reload or a sign-up does not lose it. */
export function keepPreview(quiz: NewQuiz): string {
  const id = `preview-${Date.now()}`;
  sessionStorage.setItem(id, JSON.stringify(quiz));
  return id;
}

/** Exactly what keepPreview() makes: the address of a published quiz can begin with "preview-" too. */
export const isPreview = (id: string | undefined) => /^preview-\d{13}$/.test(id || "");

export const readPreview = (id: string): NewQuiz | null => JSON.parse(sessionStorage.getItem(id) || "null");

export const dropPreview = (id: string) => sessionStorage.removeItem(id);

export const previewToQuiz = (id: string, { title, description, config, questions }: NewQuiz): PlayableQuiz => ({
  id,
  title,
  description: description || null,
  config: config || {},
  questions: questions.map(({ bloom_level, ...q }, i) => ({
    ...q,
    id: `${id}-${i}`,
    order_index: i,
    bloom_taxonomy_level: bloom_level || null,
  })),
});
