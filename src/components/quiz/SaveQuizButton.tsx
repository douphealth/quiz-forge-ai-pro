import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useCreateQuiz } from "@/hooks/useQuizzes";
import { dropPreview, readPreview } from "@/lib/quizSession";
import { Loader2, Save } from "lucide-react";

interface SaveQuizButtonProps {
  previewId: string;
  className?: string;
}

/** Puts a preview into the user's account. A visitor signs up first and comes back to the preview. */
export function SaveQuizButton({ previewId, className }: SaveQuizButtonProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const createQuiz = useCreateQuiz();

  const handleSave = () => {
    if (!user) {
      navigate("/auth/signup", { state: { from: location } });
      return;
    }
    const quiz = readPreview(previewId);
    if (!quiz) return;
    createQuiz.mutate(quiz, {
      onSuccess: ({ id }) => {
        dropPreview(previewId);
        navigate(`/dashboard/quizzes/${id}`);
      },
    });
  };

  return (
    <Button onClick={handleSave} disabled={createQuiz.isPending} variant="outline" size="sm" className={className}>
      {createQuiz.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
      {user ? "Save quiz" : "Sign up to save"}
    </Button>
  );
}
