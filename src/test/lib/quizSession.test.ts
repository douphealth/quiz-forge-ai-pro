import { describe, it, expect, beforeEach } from "vitest";
import {
  attemptsUsed, countAttempt, dropPreview, inShownOrder, isPreview, keepPreview, previewToQuiz, quizSettings, readPreview, toSavedOrder,
} from "@/lib/quizSession";
import type { ApiQuestion, NewQuiz } from "@/shared/api";
import { score } from "@/shared/quiz";

const question = (id: string, fields: Partial<ApiQuestion> = {}): ApiQuestion => ({
  id,
  question_text: `Question ${id}`,
  question_type: "multiple_choice",
  options: ["a", "b", "c", "d"],
  correct_answer: "2",
  explanation: "",
  difficulty: "easy",
  points: 1,
  bloom_taxonomy_level: null,
  order_index: 0,
  ...fields,
});

const questions = [
  question("one"),
  question("two", { options: ["same", "same", "other"], correct_answer: "1" }),
  question("three", { question_type: "true_false", options: ["True", "False"], correct_answer: "1" }),
  question("four", { question_type: "fill_blank", options: ["Athina"], correct_answer: "Athens" }),
];
const shuffle = { shuffle_questions: true, shuffle_answers: true };

/** Always the same "random" numbers for one seed. */
const numbers = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("order of questions and answers", () => {
  it("sends right answers back in the order of the saved quiz, however they were shown", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const shown = inShownOrder(questions, shuffle, numbers(seed));
      const right = shown.map((q) => (q.question_type === "fill_blank" ? "athens" : Number(q.correct_answer)));
      expect(score(shown, right).percent).toBe(100);
      expect(toSavedOrder(shown, right)).toEqual({ one: "2", two: "1", three: "1", four: "athens" });
    }
  });

  it("shows another order with the same texts", () => {
    const shown = inShownOrder([questions[0]], shuffle, numbers(3))[0];
    expect(shown.options).not.toEqual(questions[0].options);
    expect(shown.options[Number(shown.correct_answer)]).toBe("c");
    shown.options.forEach((text, i) => expect(questions[0].options[shown.order[i]]).toBe(text));
  });

  it("changes nothing when shuffling is off", () => {
    const shown = inShownOrder(questions, { shuffle_questions: false, shuffle_answers: false });
    expect(shown.map(({ order, ...q }) => q)).toEqual(questions);
    expect(toSavedOrder(shown, [0, 2, 0, "x"])).toEqual({ one: "0", two: "2", three: "0", four: "x" });
  });

  it("leaves out questions without an answer", () => {
    const shown = inShownOrder(questions, { shuffle_questions: false, shuffle_answers: false });
    expect(toSavedOrder(shown, [0, null, null, ""])).toEqual({ one: "0" });
  });
});

describe("quizSettings", () => {
  it("has a value for each setting and keeps a passing score of 0", () => {
    expect(quizSettings({})).toEqual({
      time_limit_minutes: null, shuffle_questions: true, shuffle_answers: true, show_correct_answers: true,
      show_explanations: true, passing_score: 70, max_attempts: null,
    });
    expect(quizSettings({ passing_score: 0, show_correct_answers: false })).toMatchObject({ passing_score: 0, show_correct_answers: false });
  });
});

describe("attempts on this device", () => {
  beforeEach(() => localStorage.clear());

  it("are counted for each quiz", () => {
    expect(attemptsUsed("a")).toBe(0);
    expect(countAttempt("a")).toBe(1);
    expect(countAttempt("a")).toBe(2);
    expect(attemptsUsed("a")).toBe(2);
    expect(attemptsUsed("b")).toBe(0);
  });
});

describe("previews", () => {
  const quiz: NewQuiz = {
    title: "Cadence",
    questions: [{
      question_text: "How fast?", question_type: "fill_blank", options: ["ninety"], correct_answer: "90",
      explanation: "", difficulty: "medium", points: 2, bloom_level: "apply",
    }],
  };

  it("survive a reload with their question types", () => {
    const id = keepPreview(quiz);
    expect(isPreview(id)).toBe(true);
    expect(readPreview(id)).toEqual(quiz);
    expect(previewToQuiz(id, readPreview(id)!)).toMatchObject({
      id, title: "Cadence", questions: [{ question_type: "fill_blank", correct_answer: "90", bloom_taxonomy_level: "apply" }],
    });
    dropPreview(id);
    expect(readPreview(id)).toBeNull();
  });

  it("are not mixed up with published quizzes", () => {
    expect(isPreview("preview-of-the-season")).toBe(false);
    expect(isPreview(undefined)).toBe(false);
  });
});
