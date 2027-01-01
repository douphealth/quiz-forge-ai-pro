import { useState, useCallback, memo, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useDeleteQuestion, useUpdateQuestion } from "@/hooks/useQuizzes";
import { cn } from "@/lib/utils";
import type { ApiQuestion } from "@/shared/api";
import { isTyped } from "@/shared/quiz";
import { ChevronDown, ChevronUp, Trash2, GripVertical } from "lucide-react";

interface QuestionEditorProps {
  question: ApiQuestion;
  index: number;
  quizId: string;
  /** A question that was added just now is open and waits for its text. */
  isNew?: boolean;
}

type Draft = Pick<ApiQuestion, "question_type" | "question_text" | "options" | "correct_answer" | "explanation" | "difficulty" | "points">;

const difficultyOptions = [
  { value: "easy", label: "Easy", color: "bg-success/10 text-success" },
  { value: "medium", label: "Medium", color: "bg-warning/10 text-warning" },
  { value: "hard", label: "Hard", color: "bg-destructive/10 text-destructive" },
] as const;

const MAX_OPTIONS = 10;

/** What is still missing before the question can be saved. */
function missingPart(q: Draft): string | null {
  if (!q.question_text.trim()) return "the question needs a text.";
  if (isTyped(q.question_type)) return q.correct_answer.trim() ? null : "the right answer is missing.";
  return q.options.some((o) => !o.trim()) ? "every option needs a text." : null;
}

export const QuestionEditor = memo(function QuestionEditor({
  question,
  index,
  quizId,
  isNew = false,
}: QuestionEditorProps) {
  const { id } = question;
  const [expanded, setExpanded] = useState(isNew);
  useEffect(() => {
    if (isNew) setExpanded(true);
  }, [isNew]);
  const [draft, setDraft] = useState<Draft>(() => {
    const { question_type, question_text, options, correct_answer, explanation, difficulty, points } = question;
    return { question_type, question_text, options, correct_answer, explanation, difficulty, points };
  });
  const { question_type: type, question_text: text, options, correct_answer: correctAnswer, explanation, difficulty, points } = draft;
  const typed = isTyped(type);

  const { mutate: updateQuestion, isPending: saving, isError: failed } = useUpdateQuestion(quizId, id);
  const { mutate: deleteQuestion } = useDeleteQuestion(quizId, id);

  const latest = useRef(draft);
  /** What the server has or is getting; null when that failed. */
  const sent = useRef<Draft | null>(draft);

  const change = (fields: Partial<Draft>) => {
    latest.current = { ...latest.current, ...fields };
    setDraft(latest.current);
  };

  const save = useCallback(() => {
    const now = latest.current;
    if (now === sent.current || missingPart(now)) return;
    sent.current = now;
    updateQuestion(now, { onError: () => { sent.current = null; } });
  }, [updateQuestion]);

  useEffect(() => {
    const timer = setTimeout(save, 1000);
    return () => clearTimeout(timer);
  }, [draft, save]);

  // Leaving the page within that second must not lose the last change.
  useEffect(() => save, [save]);

  const handleOptionChange = (i: number, value: string) =>
    change({ options: options.map((o, k) => (k === i ? value : o)) });

  const handleAddOption = () => change({ options: [...options, ""] });

  const handleRemoveOption = (i: number) => {
    const right = Number(correctAnswer);
    change({
      options: options.filter((_, k) => k !== i),
      ...(!typed && right > i && { correct_answer: String(right - 1) }),
    });
  };

  const handleDelete = () => {
    // A deleted question has nothing left to save.
    sent.current = latest.current;
    deleteQuestion(undefined, { onError: () => { sent.current = null; } });
  };

  const missing = missingPart(draft);
  const truncated = text.length > 80 ? text.slice(0, 80) + "..." : text;

  return (
    <Card className="border-border/60 hover:border-border transition-colors">
      <CardContent className="py-3">
        {/* Collapsed view */}
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="w-full flex items-center gap-3 text-left"
        >
          <GripVertical className="h-4 w-4 text-muted-foreground/40 shrink-0" />
          <span className="text-xs font-semibold text-muted-foreground shrink-0 w-6">{index + 1}</span>
          <span className="flex-1 text-sm font-medium truncate">{truncated}</span>
          <Badge variant="secondary" className="text-xs shrink-0 hidden sm:inline-flex">{type.replace("_", " ")}</Badge>
          <Badge variant="outline" className={cn("text-xs shrink-0", difficultyOptions.find(d => d.value === difficulty)?.color)}>
            {difficulty}
          </Badge>
          <span className="text-xs text-muted-foreground shrink-0">{points} pts</span>
          {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" /> : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />}
        </button>

        {/* Expanded view */}
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mt-4 space-y-4 sm:pl-10"
          >
            <div className="space-y-2">
              <label htmlFor={`text-${id}`} className="text-xs font-medium text-muted-foreground">Question Text</label>
              <Textarea
                id={`text-${id}`}
                value={text}
                onChange={(e) => change({ question_text: e.target.value })}
                onFocus={(e) => isNew && e.target.select()}
                rows={3}
                autoFocus={isNew}
                className="text-sm"
              />
              {type === "fill_blank" && (
                <p className="text-xs text-muted-foreground">Write ____ where the answer belongs.</p>
              )}
            </div>

            {type === "multiple_choice" && (
              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground">Options (mark the right one)</span>
                {options.map((opt, i) => {
                  const isRight = String(i) === correctAnswer;
                  const name = `Option ${String.fromCharCode(65 + i)}`;
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${id}`}
                        checked={isRight}
                        onChange={() => change({ correct_answer: String(i) })}
                        aria-label={`${name} is right`}
                        className="accent-primary"
                      />
                      <Input
                        value={opt}
                        onChange={(e) => handleOptionChange(i, e.target.value)}
                        aria-label={name}
                        className="text-sm flex-1"
                        placeholder={name}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => handleRemoveOption(i)}
                        disabled={options.length <= 2 || isRight}
                        aria-label={`Remove ${name}`}
                      >
                        ×
                      </Button>
                    </div>
                  );
                })}
                <Button variant="outline" size="sm" onClick={handleAddOption} disabled={options.length >= MAX_OPTIONS}>
                  + Add Option
                </Button>
              </div>
            )}

            {type === "true_false" && (
              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground">Right Answer</span>
                <div className="flex gap-4">
                  {["True", "False"].map((opt, i) => (
                    <label key={opt} className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name={`correct-${id}`}
                        checked={String(i) === correctAnswer}
                        onChange={() => change({ correct_answer: String(i) })}
                        className="accent-primary"
                      />
                      {opt}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {typed && (
              <>
                <div className="space-y-2">
                  <label htmlFor={`answer-${id}`} className="text-xs font-medium text-muted-foreground">Right Answer</label>
                  <Input
                    id={`answer-${id}`}
                    value={correctAnswer}
                    onChange={(e) => change({ correct_answer: e.target.value })}
                    maxLength={300}
                    className="text-sm"
                  />
                </div>
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-muted-foreground">Also Accepted (other ways to write it)</span>
                  {options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        value={opt}
                        onChange={(e) => handleOptionChange(i, e.target.value)}
                        aria-label={`Accepted answer ${i + 1}`}
                        maxLength={300}
                        className="text-sm flex-1"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => handleRemoveOption(i)}
                        aria-label={`Remove accepted answer ${i + 1}`}
                      >
                        ×
                      </Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={handleAddOption} disabled={options.length >= MAX_OPTIONS}>
                    + Add Accepted Answer
                  </Button>
                </div>
              </>
            )}

            <div className="space-y-2">
              <label htmlFor={`explanation-${id}`} className="text-xs font-medium text-muted-foreground">Explanation</label>
              <Textarea
                id={`explanation-${id}`}
                value={explanation}
                onChange={(e) => change({ explanation: e.target.value })}
                rows={2}
                className="text-sm"
                placeholder="Why is this the correct answer?"
              />
            </div>

            <div className="flex flex-wrap gap-4">
              <div className="space-y-1">
                <span className="block text-xs font-medium text-muted-foreground">Difficulty</span>
                <div className="flex gap-1">
                  {difficultyOptions.map((d) => (
                    <Button
                      key={d.value}
                      variant={difficulty === d.value ? "default" : "outline"}
                      size="sm"
                      className="text-xs h-7"
                      aria-pressed={difficulty === d.value}
                      onClick={() => change({ difficulty: d.value })}
                    >
                      {d.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor={`points-${id}`} className="block text-xs font-medium text-muted-foreground">Points</label>
                <Input
                  id={`points-${id}`}
                  type="number"
                  value={points}
                  onChange={(e) => change({ points: Math.min(10, Math.max(1, Math.round(Number(e.target.value)) || 1)) })}
                  className="w-20 h-7 text-sm"
                  min={1}
                  max={10}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-muted-foreground" role="status">
                {saving ? "Saving..." : failed ? "Not saved" : draft === sent.current ? "Saved" : "Unsaved changes"}
              </span>
              <ConfirmDialog
                trigger={
                  <Button variant="ghost" size="sm" className="text-destructive gap-2">
                    <Trash2 className="h-4 w-4" /> Delete Question
                  </Button>
                }
                title="Delete this question?"
                description="This action cannot be undone."
                confirmText="Delete"
                onConfirm={handleDelete}
                variant="destructive"
              />
            </div>
          </motion.div>
        )}

        {missing && <p className="mt-2 text-xs text-destructive sm:pl-10" role="alert">Not saved yet: {missing}</p>}
      </CardContent>
    </Card>
  );
});
