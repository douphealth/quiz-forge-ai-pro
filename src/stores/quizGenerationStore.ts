import { create } from "zustand";
import { OPENROUTER_MODELS } from "@/lib/openrouter";
import type { ApiQuiz } from "@/shared/api";
import type { QuestionType } from "@/shared/quiz";

/** "free" is our own AI on the server, "openrouter" is the user's own key in the browser. */
export type AIProvider = "free" | "openrouter";

export interface QuizGenerationConfig {
  // Step 1: Source
  sourceType: "url" | "connection" | "paste";
  sourceUrl: string;
  connectionId: string | null;
  pastedContent: string;
  contentTitle: string;
  contentBody: string;

  // Step 2: Config
  numQuestions: number;
  difficulty: "easy" | "medium" | "hard" | "mixed";
  questionTypes: QuestionType[];
  language: string;
  focusTopics: string[];
  provider: AIProvider;
  model: string;

  // State
  currentStep: number;
  generatedQuiz: ApiQuiz | null;
  error: string | null;
}

interface QuizGenerationStore extends QuizGenerationConfig {
  setField: <K extends keyof QuizGenerationConfig>(key: K, value: QuizGenerationConfig[K]) => void;
  nextStep: () => void;
  prevStep: () => void;
  setStep: (step: number) => void;
  reset: () => void;
}

const initialState: QuizGenerationConfig = {
  sourceType: "url",
  sourceUrl: "",
  connectionId: null,
  pastedContent: "",
  contentTitle: "",
  contentBody: "",
  numQuestions: 10,
  difficulty: "medium",
  questionTypes: ["multiple_choice"],
  language: "English",
  focusTopics: [],
  provider: "free",
  model: OPENROUTER_MODELS[0].value,
  currentStep: 0,
  generatedQuiz: null,
  error: null,
};

export const useQuizGenerationStore = create<QuizGenerationStore>((set) => ({
  ...initialState,
  setField: (key, value) => set({ [key]: value }),
  nextStep: () => set((s) => ({ currentStep: Math.min(s.currentStep + 1, 4) })),
  prevStep: () => set((s) => ({ currentStep: Math.max(s.currentStep - 1, 0) })),
  setStep: (step) => set({ currentStep: step }),
  reset: () => set(initialState),
}));
