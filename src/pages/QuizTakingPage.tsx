import { useCallback, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useQuizSessionStore } from "@/stores/quizSessionStore";
import { useQuiz, useSendAttempt } from "@/hooks/useQuizzes";
import { useQuizExport } from "@/hooks/useQuizExport";
import { QuizTimer } from "@/components/quiz/QuizTimer";
import { QuizProgress } from "@/components/quiz/QuizProgress";
import { QuestionRenderer } from "@/components/quiz/QuestionRenderer";
import { QuizResults } from "@/components/quiz/QuizResults";
import { SaveQuizButton } from "@/components/quiz/SaveQuizButton";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { LoadingSkeleton } from "@/components/shared/LoadingSkeleton";
import {
  attemptsUsed, countAttempt, inShownOrder, isPreview, previewToQuiz, quizSettings, readPreview, toSavedOrder,
  type PlayableQuiz, type ShownQuestion,
} from "@/lib/quizSession";
import { ArrowLeft, ArrowRight, Check, Copy, Download, Send, Target } from "lucide-react";

export default function QuizTakingPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const preview = useMemo(() => {
    const kept = isPreview(slug) && readPreview(slug);
    return kept ? previewToQuiz(slug, kept) : null;
  }, [slug]);
  const { data: saved, isLoading, error } = useQuiz(isPreview(slug) ? undefined : slug);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-2xl">
          <LoadingSkeleton variant="text-block" />
        </div>
      </div>
    );
  }

  const quiz = preview || saved;

  if (!quiz?.questions.length) {
    const problem = quiz
      ? "This quiz has no questions yet."
      : error?.message || "A preview exists only in the browser tab it was made in.";
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
        <div className="text-center space-y-4 max-w-sm mx-auto">
          <Target className="h-10 w-10 sm:h-12 sm:w-12 text-muted-foreground mx-auto" />
          <h2 className="font-display text-xl sm:text-2xl font-bold">{quiz?.title || "Quiz not available"}</h2>
          <p className="text-sm text-muted-foreground">{problem}</p>
          <Button onClick={() => navigate("/")} className="w-full sm:w-auto">Go Home</Button>
        </div>
      </div>
    );
  }

  return (
    <QuizSession
      key={quiz.id}
      quiz={quiz}
      role={preview ? "maker" : saved.owner ? "owner" : "visitor"}
      published={saved?.status === "published"}
    />
  );
}

interface QuizSessionProps {
  quiz: PlayableQuiz;
  /** The maker of a preview has not saved it yet; the owner has; a visitor only takes the quiz. */
  role: "maker" | "owner" | "visitor";
  published: boolean;
}

function QuizSession({ quiz, role, published }: QuizSessionProps) {
  const navigate = useNavigate();
  const store = useQuizSessionStore();
  const { mutate: sendAttempt } = useSendAttempt(quiz.id);
  const { copied, copyHtml, download } = useQuizExport(quiz);
  /** The questions of this attempt in the order they are shown; null before the start. */
  const [questions, setQuestions] = useState<ShownQuestion[] | null>(null);
  const [used, setUsed] = useState(() => attemptsUsed(quiz.id));

  const settings = useMemo(() => quizSettings(quiz.config), [quiz.config]);
  const maxAttempts = role === "visitor" ? settings.max_attempts : null;
  const mayStart = !maxAttempts || used < maxAttempts;

  const handleStart = () => {
    const shown = inShownOrder(quiz.questions, settings);
    store.initSession(shown.length, settings.time_limit_minutes && settings.time_limit_minutes * 60);
    setQuestions(shown);
  };

  const handleSubmit = useCallback(() => {
    const { isSubmitted, submitQuiz } = useQuizSessionStore.getState();
    if (!questions || isSubmitted) return;
    submitQuiz();
    if (role === "maker") return;
    setUsed(countAttempt(quiz.id));
    const { answers, timeSpentSeconds } = useQuizSessionStore.getState();
    sendAttempt({ answers: toSavedOrder(questions, answers), time_spent_seconds: timeSpentSeconds });
  }, [questions, quiz.id, role, sendAttempt]);

  // START SCREEN
  if (!questions) {
    const totalPoints = quiz.questions.reduce((s, q) => s + (q.points || 1), 0);
    const estMinutes = Math.ceil(quiz.questions.length * 1.5);
    const difficulties = quiz.questions.reduce((acc, q) => {
      const d = q.difficulty || "medium";
      acc[d] = (acc[d] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return (
      <div className="min-h-screen bg-background flex flex-col">
        <header className="border-b border-border px-4 sm:px-6 py-3 bg-background/80 backdrop-blur-sm">
          <div className="max-w-3xl mx-auto flex items-center justify-between">
            <h1 className="font-display text-base sm:text-lg font-bold cursor-pointer" onClick={() => navigate("/")}>
              QuizForge<span className="text-primary">AI</span>
            </h1>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md text-center space-y-6 sm:space-y-8"
          >
            <div className="space-y-3">
              <div className="inline-flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-primary/10 mx-auto">
                <Target className="h-7 w-7 sm:h-8 sm:w-8 text-primary" />
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground leading-tight">{quiz.title}</h2>
              {quiz.description && <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{quiz.description}</p>}
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-xl bg-card border border-border p-3 sm:p-4">
                <div className="text-xl sm:text-2xl font-bold text-primary font-display">{quiz.questions.length}</div>
                <div className="text-[10px] sm:text-xs text-muted-foreground uppercase tracking-wider mt-0.5">Questions</div>
              </div>
              <div className="rounded-xl bg-card border border-border p-3 sm:p-4">
                <div className="text-xl sm:text-2xl font-bold text-primary font-display">{totalPoints}</div>
                <div className="text-[10px] sm:text-xs text-muted-foreground uppercase tracking-wider mt-0.5">Points</div>
              </div>
              <div className="rounded-xl bg-card border border-border p-3 sm:p-4">
                <div className="text-xl sm:text-2xl font-bold text-primary font-display">{settings.time_limit_minutes || estMinutes}m</div>
                <div className="text-[10px] sm:text-xs text-muted-foreground uppercase tracking-wider mt-0.5">
                  {settings.time_limit_minutes ? "Time Limit" : "Est. Time"}
                </div>
              </div>
            </div>

            {/* Difficulty breakdown */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              {Object.entries(difficulties).map(([d, count]) => (
                <span
                  key={d}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-muted text-muted-foreground capitalize"
                >
                  {d}: {count}
                </span>
              ))}
            </div>

            <div className="space-y-3">
              <Button onClick={handleStart} disabled={!mayStart} size="lg" className="gap-2 px-8 w-full sm:w-auto font-semibold text-base">
                Start Quiz <ArrowRight className="h-4 w-4" />
              </Button>
              {maxAttempts && (
                <p className="text-xs text-muted-foreground">
                  {mayStart ? `Attempt ${used + 1} of ${maxAttempts}` : `You have used all attempts for this quiz (${maxAttempts}).`}
                </p>
              )}
              {role !== "visitor" && (
                <div className="flex flex-wrap justify-center gap-2">
                  {role === "maker" && <SaveQuizButton previewId={quiz.id} className="gap-1 text-xs" />}
                  <Button onClick={copyHtml} variant="ghost" size="sm" className="gap-1 text-xs">
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copied ? "Copied!" : "Copy HTML"}
                  </Button>
                  <Button onClick={download} variant="ghost" size="sm" className="gap-1 text-xs">
                    <Download className="h-3 w-3" /> Download
                  </Button>
                </div>
              )}
            </div>
          </motion.div>
        </main>
      </div>
    );
  }

  if (store.isSubmitted) {
    return (
      <QuizResults
        quiz={quiz}
        questions={questions}
        settings={settings}
        shareable={published}
        onRetake={mayStart ? handleStart : undefined}
        saveButton={role === "maker" && <SaveQuizButton previewId={quiz.id} className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10" />}
      />
    );
  }

  const question = questions[store.currentQuestionIndex];
  const totalQuestions = questions.length;
  const answeredCount = store.answers.filter((a) => a !== null).length;
  const isLastQuestion = store.currentQuestionIndex === totalQuestions - 1;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top bar */}
      <header className="border-b border-border px-4 sm:px-6 py-2.5 sm:py-3 bg-background/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <h1
            className="font-display text-sm sm:text-lg font-bold tracking-tight text-foreground cursor-pointer shrink-0"
            onClick={() => navigate("/")}
          >
            QuizForge<span className="text-primary">AI</span>
          </h1>
          <div className="flex items-center gap-2 sm:gap-4">
            {store.timeRemaining !== null && (
              <QuizTimer timeRemaining={store.timeRemaining} onTimerEnd={handleSubmit} />
            )}
            <span className="text-xs sm:text-sm text-muted-foreground font-medium whitespace-nowrap">
              {store.currentQuestionIndex + 1}/{totalQuestions}
            </span>
          </div>
        </div>
      </header>

      {/* Progress */}
      <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-3 sm:pt-4">
        <QuizProgress
          total={totalQuestions}
          current={store.currentQuestionIndex}
          answers={store.answers}
          onGoTo={(i) => store.goToQuestion(i)}
        />
      </div>

      {/* Question */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-5 sm:py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={store.currentQuestionIndex}
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.2 }}
          >
            {question && (
              <QuestionRenderer
                question={question}
                questionIndex={store.currentQuestionIndex}
                selectedAnswer={store.answers[store.currentQuestionIndex]}
                onSelectAnswer={(answer) => store.selectAnswer(store.currentQuestionIndex, answer)}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom bar */}
      <footer className="border-t border-border px-4 sm:px-6 py-3 sm:py-4 bg-background/80 backdrop-blur-sm sticky bottom-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <Button
            variant="outline"
            onClick={() => store.prevQuestion()}
            disabled={store.currentQuestionIndex === 0}
            className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10 px-3 sm:px-4"
            size="sm"
          >
            <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Previous</span>
            <span className="sm:hidden">Prev</span>
          </Button>

          <span className="text-[10px] sm:text-xs text-muted-foreground whitespace-nowrap">
            {answeredCount}/{totalQuestions} answered
          </span>

          {isLastQuestion ? (
            <ConfirmDialog
              trigger={
                <Button className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10 px-3 sm:px-4" size="sm">
                  <Send className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  Submit
                </Button>
              }
              title="Submit Quiz?"
              description={`You've answered ${answeredCount} of ${totalQuestions} questions. ${
                answeredCount < totalQuestions ? "Some questions are unanswered." : ""
              } Submit now?`}
              confirmText="Submit"
              onConfirm={handleSubmit}
            />
          ) : (
            <Button
              onClick={() => store.nextQuestion(totalQuestions)}
              className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10 px-3 sm:px-4"
              size="sm"
            >
              Next <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
