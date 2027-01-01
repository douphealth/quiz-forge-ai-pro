import { useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2, Eye, Edit, RotateCcw, PartyPopper, Code, Download, Copy, Check, FileCode2,
} from "lucide-react";
import { useQuizGenerationStore } from "@/stores/quizGenerationStore";
import { useQuizExport } from "@/hooks/useQuizExport";
import { quizToEmbed } from "@/shared/export-html";
import type { ApiQuiz } from "@/shared/api";

export function StepResults() {
  const quiz = useQuizGenerationStore((s) => s.generatedQuiz);
  return quiz && <GeneratedQuiz quiz={quiz} />;
}

function GeneratedQuiz({ quiz }: { quiz: ApiQuiz }) {
  const { numQuestions, reset } = useQuizGenerationStore();
  const navigate = useNavigate();
  const { copied, copyHtml, download } = useQuizExport(quiz);
  const [showEmbed, setShowEmbed] = useState(false);

  const { questions } = quiz;

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-center space-y-3"
      >
        <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10">
          <PartyPopper className="h-8 w-8 text-emerald-500" />
        </div>
        <h2 className="font-display text-2xl font-bold">Quiz Generated!</h2>
        <p className="text-muted-foreground">
          <strong>{quiz.title}</strong> — {questions.length} questions created
        </p>
        {questions.length < numQuestions && (
          <p className="text-xs text-muted-foreground">
            You asked for {numQuestions}. Questions that the article does not clearly settle are left out.
          </p>
        )}
      </motion.div>

      {/* Export actions - prominent */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="rounded-xl border-2 border-primary/20 bg-primary/5 p-5 space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <FileCode2 className="h-4 w-4" />
          Export as Embeddable HTML
        </div>
        <p className="text-xs text-muted-foreground">
          Copy a block to paste into an HTML field in WordPress or another website, or download the quiz as a file of its own. Works in dark mode and on phones.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={copyHtml} variant="default" size="sm" className="gap-2">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied!" : "Copy HTML"}
          </Button>
          <Button onClick={download} variant="outline" size="sm" className="gap-2">
            <Download className="h-4 w-4" />
            Download .html
          </Button>
          <Button onClick={() => setShowEmbed(!showEmbed)} variant="ghost" size="sm" className="gap-2">
            <Code className="h-4 w-4" />
            {showEmbed ? "Hide Code" : "View Code"}
          </Button>
        </div>
        {showEmbed && (
          <div className="mt-3 max-h-48 overflow-auto rounded-lg bg-background border border-border p-3">
            <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-all font-mono">
              {quizToEmbed(quiz).slice(0, 2000)}...
            </pre>
          </div>
        )}
      </motion.div>

      {/* Question preview */}
      <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
        {questions.map((q, i) => (
          <motion.div
            key={q.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
          >
            <Card className="border-border/50">
              <CardContent className="py-3 flex items-start gap-3">
                <span className="shrink-0 h-7 w-7 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center mt-0.5">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-medium">{q.question_text}</p>
                  <div className="flex gap-2 flex-wrap">
                    <Badge variant="secondary" className="text-xs">{q.difficulty}</Badge>
                    <Badge variant="outline" className="text-xs">{q.question_type.replace("_", " ")}</Badge>
                    {q.bloom_taxonomy_level && <Badge variant="outline" className="text-xs">{q.bloom_taxonomy_level}</Badge>}
                    <Badge variant="outline" className="text-xs">{q.points} pts</Badge>
                  </div>
                </div>
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-1" />
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Navigation actions */}
      <div className="flex flex-wrap gap-3 justify-center pt-2">
        <Button onClick={() => navigate(`/quiz/${quiz.id}`)} className="gap-2">
          <Eye className="h-4 w-4" /> Preview Quiz
        </Button>
        <Button variant="outline" onClick={() => navigate(`/dashboard/quizzes`)} className="gap-2">
          <Edit className="h-4 w-4" /> View All Quizzes
        </Button>
        <Button variant="outline" onClick={reset} className="gap-2">
          <RotateCcw className="h-4 w-4" /> Generate Another
        </Button>
      </div>
    </div>
  );
}
