import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useCopy } from "@/hooks/useCopy";
import { useQuizExport } from "@/hooks/useQuizExport";
import { useQuizSessionStore } from "@/stores/quizSessionStore";
import { cn } from "@/lib/utils";
import type { PlayableQuiz, QuizSettings, ShownQuestion } from "@/lib/quizSession";
import { answerText, isCorrect, score } from "@/shared/quiz";
import {
  RotateCcw, Home, CheckCircle2, XCircle,
  ChevronDown, ChevronUp, Copy, Download, Check,
  Share2, Lightbulb,
} from "lucide-react";
import quizSuccessImg from "@/assets/quiz-success.webp";

interface QuizResultsProps {
  quiz: PlayableQuiz;
  /** The questions as they were shown, which is the order that the answers in the store have. */
  questions: ShownQuestion[];
  settings: QuizSettings;
  /** Only a published quiz can be opened by somebody else. */
  shareable: boolean;
  /** Missing when no attempt is left. */
  onRetake?: () => void;
  saveButton?: ReactNode;
}

export function QuizResults({ quiz, questions, settings, shareable, onRetake, saveButton }: QuizResultsProps) {
  const navigate = useNavigate();
  const { answers, timeSpentSeconds } = useQuizSessionStore();
  const { copied, copyHtml, download } = useQuizExport(quiz);
  const { copied: linkCopied, copy: copyLink } = useCopy();
  const [expandedQ, setExpandedQ] = useState<number | null>(null);

  const results = useMemo(() => score(questions, answers), [questions, answers]);
  const passed = results.percent >= settings.passing_score;

  const handleShare = async () => {
    const url = window.location.href;
    if (!navigator.share) {
      copyLink(url);
      return;
    }
    try {
      await navigator.share({ title: quiz.title, url });
    } catch {
      /* the share window was closed without choosing anything */
    }
  };

  const minutes = Math.floor(timeSpentSeconds / 60);
  const seconds = timeSpentSeconds % 60;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border px-4 sm:px-6 py-3 bg-background/80 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <h1 className="font-display text-base sm:text-lg font-bold cursor-pointer" onClick={() => navigate("/")}>
            QuizForge<span className="text-primary">AI</span>
          </h1>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: "spring" }}
          className="text-center space-y-4 sm:space-y-6"
        >
          <img src={quizSuccessImg} alt="Quiz Complete" className="w-16 h-16 sm:w-20 sm:h-20 mx-auto" loading="lazy" width={512} height={512} />

          {/* Confetti dots */}
          {passed && (
            <div className="relative h-0">
              {Array.from({ length: 16 }).map((_, i) => (
                <motion.div
                  key={i}
                  className="absolute w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full"
                  style={{
                    left: "50%",
                    top: "0px",
                    backgroundColor: [
                      "hsl(var(--primary))", "hsl(var(--accent))",
                      "hsl(var(--warning))", "hsl(var(--success))"
                    ][i % 4],
                  }}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 0 }}
                  animate={{
                    x: Math.cos((i * 22.5 * Math.PI) / 180) * (60 + Math.random() * 40),
                    y: Math.sin((i * 22.5 * Math.PI) / 180) * (60 + Math.random() * 40),
                    opacity: [1, 1, 0],
                    scale: [0, 1.5, 0],
                  }}
                  transition={{ duration: 1.2, delay: i * 0.04, ease: "easeOut" }}
                />
              ))}
            </div>
          )}

          {/* Score circle */}
          <div className="relative w-32 h-32 sm:w-44 sm:h-44 mx-auto">
            <svg viewBox="0 0 150 150" className="w-full h-full">
              <circle cx="75" cy="75" r="65" fill="none" className="stroke-muted" strokeWidth="8" />
              <motion.circle
                cx="75" cy="75" r="65" fill="none"
                className="stroke-primary"
                strokeWidth="8" strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 65}
                initial={{ strokeDashoffset: 2 * Math.PI * 65 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 65 * (1 - results.percent / 100) }}
                transition={{ duration: 1.5, ease: "easeOut", delay: 0.3 }}
                transform="rotate(-90 75 75)"
              />
              <text x="75" y="68" textAnchor="middle" className="fill-foreground" style={{ fontSize: 36, fontWeight: 800 }}>
                {results.percent}%
              </text>
              <text x="75" y="90" textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.15em" }}>
                Score
              </text>
            </svg>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              {passed ? "🎉 Excellent Work!" : "💪 Keep Learning!"}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {results.correct}/{questions.length} correct · {results.earned}/{results.total} pts · {minutes}m {seconds}s
            </p>
            <Badge variant={passed ? "default" : "destructive"} className="text-[10px] sm:text-xs">
              {passed ? "PASSED" : "BELOW PASSING"} ({settings.passing_score}% needed)
            </Badge>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2 sm:gap-3 justify-center">
            {onRetake && (
              <Button onClick={onRetake} className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10" size="sm">
                <RotateCcw className="h-3.5 w-3.5" /> Retake
              </Button>
            )}
            {saveButton}
            {shareable && (
              <Button onClick={handleShare} variant="outline" className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10" size="sm">
                <Share2 className="h-3.5 w-3.5" /> {linkCopied ? "Link copied!" : "Share"}
              </Button>
            )}
            <Button onClick={copyHtml} variant="outline" className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10" size="sm">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied!" : "Copy HTML"}
            </Button>
            <Button onClick={download} variant="outline" className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10" size="sm">
              <Download className="h-3.5 w-3.5" /> Download
            </Button>
            <Button variant="ghost" onClick={() => navigate("/")} className="gap-1.5 text-xs sm:text-sm h-9 sm:h-10" size="sm">
              <Home className="h-3.5 w-3.5" /> Home
            </Button>
          </div>
        </motion.div>

        {/* Review section */}
        <div className="space-y-2 sm:space-y-3">
          <h3 className="font-display text-base sm:text-lg font-semibold flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-primary" />
            Review Answers
          </h3>
          {questions.map((q, i) => {
            const userAnswer = answers[i];
            const right = isCorrect(q, userAnswer);
            const isExpanded = expandedQ === i;

            return (
              <motion.div
                key={q.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
              >
                <Card
                  className={cn(
                    "border-l-4 cursor-pointer transition-colors hover:bg-muted/30",
                    right ? "border-l-success" : "border-l-destructive"
                  )}
                  onClick={() => setExpandedQ(isExpanded ? null : i)}
                >
                  <CardContent className="py-2.5 sm:py-3 px-3 sm:px-6 space-y-2">
                    <div className="flex items-start gap-2">
                      {right ? (
                        <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-success shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="h-4 w-4 sm:h-5 sm:w-5 text-destructive shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs sm:text-sm font-medium leading-relaxed line-clamp-2">{q.question_text}</p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground shrink-0" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-muted-foreground shrink-0" />
                      )}
                    </div>

                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="pl-6 sm:pl-7 space-y-2 pt-1 sm:pt-2"
                      >
                        <p className="text-xs sm:text-sm">
                          <span className="text-muted-foreground">Your answer: </span>
                          <span className={cn("font-medium", right ? "text-success" : "text-destructive")}>
                            {answerText(q, userAnswer)}
                          </span>
                        </p>
                        {settings.show_correct_answers && !right && (
                          <p className="text-xs sm:text-sm">
                            <span className="text-muted-foreground">Correct: </span>
                            <span className="text-success font-medium">{answerText(q, q.correct_answer)}</span>
                          </p>
                        )}
                        {settings.show_explanations && q.explanation && (
                          <div className="text-[11px] sm:text-xs text-muted-foreground bg-muted/50 rounded-lg p-2.5 sm:p-3 leading-relaxed">
                            💡 {q.explanation}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
