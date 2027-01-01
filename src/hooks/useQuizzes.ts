import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, type QuizChanges } from "@/lib/api";
import type { ApiQuestion, ApiQuiz, AttemptInput, NewQuiz, QuestionInput } from "@/shared/api";
import { useAuth } from "./useAuth";
import { toast } from "@/hooks/use-toast";

type LoadedQuiz = ApiQuiz & { owner: boolean };

/** Lists and numbers are read again; an open quiz is already up to date, its other copies are read when next needed. */
function refreshLists(queryClient: QueryClient) {
  for (const key of ["quizzes", "global-analytics", "activity-feed", "ai-usage"]) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
  queryClient.invalidateQueries({ queryKey: ["quiz"], refetchType: "none" });
}

function changeLoaded(queryClient: QueryClient, id: string, change: (quiz: LoadedQuiz) => LoadedQuiz) {
  queryClient.setQueryData<LoadedQuiz>(["quiz", id], (old) => old && change(old));
}

export function useQuizzes() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["quizzes"],
    queryFn: async () => (await api.quizzes()).quizzes,
    enabled: !!user,
  });
}

export function useQuiz(idOrSlug: string | undefined) {
  return useQuery({
    queryKey: ["quiz", idOrSlug],
    queryFn: async (): Promise<LoadedQuiz> => {
      const { quiz, owner } = await api.quiz(idOrSlug!);
      return { ...quiz, owner };
    },
    enabled: !!idOrSlug,
  });
}

export function useCreateQuiz() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: NewQuiz) => (await api.createQuiz(body)).quiz,
    onSuccess: () => {
      refreshLists(queryClient);
      toast({ title: "Quiz created!" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to save the quiz", description: err.message, variant: "destructive" });
    },
  });
}

export function useUpdateQuiz() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...changes }: { id: string } & QuizChanges) => (await api.updateQuiz(id, changes)).quiz,
    onMutate: async ({ id, ...changes }) => {
      await queryClient.cancelQueries({ queryKey: ["quiz", id] });
      const previous = queryClient.getQueryData<LoadedQuiz>(["quiz", id]);
      changeLoaded(queryClient, id, (quiz) => ({ ...quiz, ...changes }));
      return { previous };
    },
    onSuccess: ({ questions, ...saved }, { id }) => {
      changeLoaded(queryClient, id, (quiz) => ({ ...quiz, ...saved }));
      refreshLists(queryClient);
    },
    onError: (err: Error, { id }, context) => {
      if (context?.previous) queryClient.setQueryData(["quiz", id], context.previous);
      toast({ title: "Failed to update quiz", description: err.message, variant: "destructive" });
    },
  });
}

export function useDeleteQuiz() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.deleteQuiz(id),
    onSuccess: () => {
      refreshLists(queryClient);
      toast({ title: "Quiz deleted" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to delete quiz", description: err.message, variant: "destructive" });
    },
  });
}

/* ---------- Questions ---------- */

export function useAddQuestion(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: QuestionInput) => (await api.addQuestion(quizId, body)).question,
    onSuccess: (question) => {
      changeLoaded(queryClient, quizId, (quiz) => ({ ...quiz, questions: [...quiz.questions, question] }));
      refreshLists(queryClient);
    },
    onError: (err: Error) => {
      toast({ title: "Failed to add a question", description: err.message, variant: "destructive" });
    },
  });
}

export function useUpdateQuestion(quizId: string, id: string) {
  const queryClient = useQueryClient();
  const change = (fields: Partial<ApiQuestion>) =>
    changeLoaded(queryClient, quizId, (quiz) => ({
      ...quiz,
      questions: quiz.questions.map((q) => (q.id === id ? { ...q, ...fields } : q)),
    }));

  return useMutation({
    // One after the other, so that an older text cannot arrive after a newer one.
    scope: { id: `question-${id}` },
    mutationFn: async (body: Partial<QuestionInput>) => (await api.updateQuestion(id, body)).question,
    onMutate: (body) => change(body),
    onSuccess: (question: ApiQuestion) => {
      change(question);
      queryClient.invalidateQueries({ queryKey: ["quiz"], refetchType: "none" });
    },
    onError: (err: Error) => {
      queryClient.invalidateQueries({ queryKey: ["quiz", quizId] });
      toast({ title: "Failed to save the question", description: err.message, variant: "destructive" });
    },
  });
}

export function useDeleteQuestion(quizId: string, id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => api.deleteQuestion(id),
    onSuccess: () => {
      changeLoaded(queryClient, quizId, (quiz) => ({ ...quiz, questions: quiz.questions.filter((q) => q.id !== id) }));
      refreshLists(queryClient);
      toast({ title: "Question deleted" });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to delete the question", description: err.message, variant: "destructive" });
    },
  });
}

/* ---------- Results ---------- */

export function useQuizAttempts(quizId: string) {
  return useQuery({
    queryKey: ["quiz-attempts", quizId],
    queryFn: async () => (await api.attempts(quizId)).attempts,
    staleTime: 0, // other people add to them at any time
  });
}

export function useSendAttempt(quizId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: AttemptInput) => api.sendAttempt(quizId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
      queryClient.invalidateQueries({ queryKey: ["global-analytics"] });
    },
    onError: (err: Error) => {
      toast({ title: "Your result was not recorded", description: err.message, variant: "destructive" });
    },
  });
}
