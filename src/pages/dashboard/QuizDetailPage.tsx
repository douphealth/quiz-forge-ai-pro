import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAddQuestion, useQuiz, useUpdateQuiz, useDeleteQuiz } from "@/hooks/useQuizzes";
import { QuestionEditor } from "@/components/quiz/QuestionEditor";
import { QuizAttempts } from "@/components/quiz/QuizAttempts";
import { QuizSettingsPanel } from "@/components/quiz/QuizSettingsPanel";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { LoadingSkeleton } from "@/components/shared/LoadingSkeleton";
import {
  Trash2, Globe, GlobeLock, Check, Loader2, Plus,
  ArrowLeft, Eye, BarChart3, Settings, Edit,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { ApiQuiz, QuestionInput } from "@/shared/api";

const blank = { explanation: "", difficulty: "medium", points: 1 } as const;

/** What a new question looks like until its author writes the real one. */
const NEW_QUESTIONS: { label: string; question: QuestionInput }[] = [
  {
    label: "Multiple Choice",
    question: {
      ...blank, question_type: "multiple_choice", question_text: "New question",
      options: ["Option A", "Option B", "Option C", "Option D"], correct_answer: "0",
    },
  },
  {
    label: "True / False",
    question: { ...blank, question_type: "true_false", question_text: "New statement", options: ["True", "False"], correct_answer: "0" },
  },
  {
    label: "Fill in the Blank",
    question: { ...blank, question_type: "fill_blank", question_text: "New sentence with a ____ in it", options: [], correct_answer: "gap" },
  },
  {
    label: "Short Answer",
    question: { ...blank, question_type: "short_answer", question_text: "New question", options: [], correct_answer: "Answer" },
  },
];

export default function QuizDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: quiz, isLoading, error } = useQuiz(id);

  if (isLoading) {
    return (
      <div className="max-w-4xl space-y-6">
        <LoadingSkeleton variant="text-block" />
        <LoadingSkeleton variant="list-item" count={5} />
      </div>
    );
  }

  if (!quiz?.owner) {
    return (
      <div className="max-w-4xl text-center py-16">
        <p className="text-muted-foreground">{error?.message || "Quiz not found"}</p>
        <Button variant="outline" onClick={() => navigate("/dashboard/quizzes")} className="mt-4">
          Back to Quizzes
        </Button>
      </div>
    );
  }

  return <QuizEditor key={quiz.id} quiz={quiz} />;
}

function QuizEditor({ quiz }: { quiz: ApiQuiz }) {
  const { id } = quiz;
  const navigate = useNavigate();
  const updateTexts = useUpdateQuiz();
  const updateStatus = useUpdateQuiz();
  const deleteQuiz = useDeleteQuiz();
  const addQuestion = useAddQuestion(id);

  const [title, setTitle] = useState(quiz.title);
  const [description, setDescription] = useState(quiz.description || "");
  const [saved, setSaved] = useState({ title, description });
  const [addedId, setAddedId] = useState<string>();

  const changed = title !== saved.title || description !== saved.description;

  const saveTexts = () => {
    if (!changed || !title.trim() || updateTexts.isPending) return;
    updateTexts.mutate(
      { id, title: title.trim(), description: description.trim() },
      { onSuccess: () => setSaved({ title, description }) },
    );
  };

  useEffect(() => {
    const timer = setTimeout(saveTexts, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, description, saved]);

  const isPublished = quiz.status === "published";

  const handleDelete = () => {
    deleteQuiz.mutate(id, { onSuccess: () => navigate("/dashboard/quizzes") });
  };

  const handlePublishToggle = () => {
    updateStatus.mutate({ id, status: isPublished ? "draft" : "published" }, {
      onSuccess: () => toast(isPublished
        ? { title: "Quiz unpublished", description: "Only you can open it now." }
        : { title: "Quiz published!", description: "Anyone with the link can take it." }),
    });
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard/quizzes")} aria-label="Back to quizzes">
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={saveTexts}
              aria-label="Quiz title"
              maxLength={200}
              className="font-display text-2xl font-bold bg-transparent border-none outline-none flex-1 min-w-0 focus:ring-0"
              placeholder="Quiz title..."
            />
            <Badge variant={isPublished ? "default" : "secondary"}>
              {isPublished ? "Published" : "Draft"}
            </Badge>
          </div>
          <div className="flex items-center gap-2 pl-11">
            <span className="text-xs text-muted-foreground" role="status">
              {updateTexts.isPending ? <><Loader2 className="inline h-3 w-3 animate-spin mr-1" />Saving...</>
                : !changed ? <><Check className="inline h-3 w-3 text-success mr-1" />Saved</>
                : title.trim() ? "Unsaved changes" : "Not saved yet: the quiz needs a title"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" onClick={handlePublishToggle} disabled={updateStatus.isPending} className="gap-2" size="sm">
            {isPublished ? <GlobeLock className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
            {isPublished ? "Unpublish" : "Publish"}
          </Button>
          <ConfirmDialog
            trigger={<Button variant="outline" size="icon" className="text-destructive" aria-label="Delete quiz"><Trash2 className="h-4 w-4" /></Button>}
            title="Delete Quiz?"
            description="This will permanently delete the quiz, its questions and its results."
            confirmText="Delete"
            onConfirm={handleDelete}
            variant="destructive"
          />
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="edit">
        <TabsList>
          <TabsTrigger value="edit" className="gap-2"><Edit className="h-4 w-4 hidden sm:block" /> Edit</TabsTrigger>
          <TabsTrigger value="preview" className="gap-2"><Eye className="h-4 w-4 hidden sm:block" /> Preview</TabsTrigger>
          <TabsTrigger value="results" className="gap-2"><BarChart3 className="h-4 w-4 hidden sm:block" /> Results</TabsTrigger>
          <TabsTrigger value="settings" className="gap-2"><Settings className="h-4 w-4 hidden sm:block" /> Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="edit" className="space-y-4 mt-4">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={saveTexts}
            aria-label="Quiz description"
            placeholder="Quiz description (optional)..."
            className="resize-none text-sm"
            rows={2}
          />

          <div className="space-y-3">
            {quiz.questions.map((q, i) => (
              <motion.div
                key={q.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
              >
                <QuestionEditor
                  question={q}
                  index={i}
                  quizId={id}
                  isNew={q.id === addedId}
                />
              </motion.div>
            ))}
          </div>

          {quiz.questions.length === 0 && (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                No questions yet. Add one below.
              </CardContent>
            </Card>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2" disabled={addQuestion.isPending}>
                {addQuestion.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add Question
              </Button>
            </DropdownMenuTrigger>
            {/* The new question takes the focus, so the menu does not give it back to the button */}
            <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
              {NEW_QUESTIONS.map(({ label, question }) => (
                <DropdownMenuItem
                  key={label}
                  onSelect={() => addQuestion.mutate(question, { onSuccess: (added) => setAddedId(added.id) })}
                >
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </TabsContent>

        <TabsContent value="preview" className="mt-4">
          <Card>
            <CardContent className="py-8 text-center text-muted-foreground">
              <Eye className="h-8 w-8 mx-auto mb-3 text-muted-foreground/50" />
              <p>Preview your quiz by clicking the link below:</p>
              <Button
                variant="outline"
                className="mt-3"
                onClick={() => window.open(`/quiz/${quiz.slug || id}`, "_blank")}
              >
                Open Quiz Preview
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="results" className="mt-4">
          <QuizAttempts quizId={id} />
        </TabsContent>

        <TabsContent value="settings" className="mt-4">
          <QuizSettingsPanel quizId={id} config={quiz.config} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
