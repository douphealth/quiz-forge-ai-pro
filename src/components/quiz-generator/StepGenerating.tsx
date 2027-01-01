import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Brain, CheckCircle2, AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import { useQuizGenerationStore } from "@/stores/quizGenerationStore";
import { useGenerateQuiz } from "@/hooks/useQuizGeneration";
import { useCreateQuiz } from "@/hooks/useQuizzes";
import { errorText } from "@/lib/utils";
import type { NewQuiz } from "@/shared/api";
import { Button } from "@/components/ui/button";

export function StepGenerating() {
  const store = useQuizGenerationStore();
  const generateQuiz = useGenerateQuiz();
  const createQuiz = useCreateQuiz();
  /** A quiz that is written but could not be saved: a retry only saves it again. */
  const written = useRef<NewQuiz | null>(null);
  const [attempt, setAttempt] = useState(1);
  const [saving, setSaving] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let onScreen = true;
    const started = Date.now();
    setSeconds(0);
    const clock = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);

    const generate = async () => {
      try {
        written.current ??= await generateQuiz.mutateAsync({
          provider: store.provider,
          model: store.model,
          title: store.contentTitle,
          content: store.contentBody,
          count: store.numQuestions,
          difficulty: store.difficulty,
          types: store.questionTypes,
          language: store.language,
          topics: store.focusTopics,
          source_url: store.sourceType === "paste" ? undefined : store.sourceUrl,
        });
        setSaving(true);
        // Somebody who has left this page still finds the quiz in the list.
        const quiz = await createQuiz.mutateAsync(written.current);
        if (!onScreen) return;
        store.setField("generatedQuiz", quiz);
        store.nextStep();
      } catch (err) {
        if (onScreen) store.setField("error", errorText(err));
      } finally {
        clearInterval(clock);
      }
    };
    generate();

    return () => {
      onScreen = false;
      clearInterval(clock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (store.error) {
    return (
      <div className="text-center py-16 space-y-6">
        <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 mx-auto">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>
        <div className="space-y-2" role="alert">
          <h3 className="font-display text-lg font-bold text-destructive">
            {written.current ? "The quiz is written but not saved" : "Generation Failed"}
          </h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">{store.error}</p>
        </div>
        <div className="flex gap-3 justify-center">
          <Button
            variant="outline"
            onClick={() => { store.setField("error", null); store.prevStep(); }}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Go Back
          </Button>
          <Button
            onClick={() => { store.setField("error", null); setAttempt(attempt + 1); }}
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            {written.current ? "Save again" : "Retry"}
          </Button>
        </div>
      </div>
    );
  }

  const CurrentIcon = saving ? CheckCircle2 : Brain;

  return (
    <div className="flex flex-col items-center justify-center py-16 space-y-8">
      {/* Animated icon */}
      <div className="relative">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
          className="h-20 w-20 rounded-2xl bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center"
        >
          <CurrentIcon className="h-10 w-10 text-primary" />
        </motion.div>
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="absolute inset-0"
        >
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 h-3 w-3 rounded-full bg-primary shadow-lg shadow-primary/50" />
        </motion.div>
      </div>

      <div className="space-y-2 text-center max-w-sm">
        <h2 className="font-display text-2xl font-bold">Generating Your Quiz</h2>
        <p className="text-sm text-muted-foreground" role="status">
          {saving ? "Saving the quiz..." : "The AI writes the questions and then checks each answer against the article."}
        </p>
      </div>

      {/* Something moves while nobody can know how far the AI is */}
      <div className="w-72 max-w-full space-y-2">
        <div className="h-2.5 rounded-full bg-muted overflow-hidden">
          <motion.div
            className="h-full w-1/3 bg-gradient-to-r from-primary to-accent rounded-full"
            animate={{ x: ["-100%", "300%"] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
        <p className="text-center text-xs text-muted-foreground tabular-nums">{seconds} s</p>
      </div>

      <p className="text-xs text-muted-foreground/60 text-center">
        {store.provider === "free"
          ? "This usually takes 10 to 30 seconds"
          : "How long it takes depends on the AI model"}
      </p>
    </div>
  );
}
