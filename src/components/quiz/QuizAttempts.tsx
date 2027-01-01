import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { LoadingSkeleton } from "@/components/shared/LoadingSkeleton";
import { useQuizAttempts } from "@/hooks/useQuizzes";
import { AlertTriangle, BarChart3 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

/** How people did in this quiz; nobody is named. */
export function QuizAttempts({ quizId }: { quizId: string }) {
  const { data: attempts, isLoading, error, refetch } = useQuizAttempts(quizId);

  if (isLoading) return <LoadingSkeleton variant="list-item" count={3} />;

  if (!attempts) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="The results could not be loaded"
        description={error?.message || ""}
        actionLabel="Try again"
        onAction={() => refetch()}
      />
    );
  }

  if (attempts.length === 0) {
    return <EmptyState icon={BarChart3} title="No results yet" description="Each time somebody finishes this quiz, the result appears here." />;
  }

  const average = Math.round(attempts.reduce((sum, a) => sum + a.percent, 0) / attempts.length);

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <p className="text-sm text-muted-foreground">
          Taken <strong className="text-foreground">{attempts.length}</strong> {attempts.length === 1 ? "time" : "times"},
          average score <strong className="text-foreground">{average}%</strong>
        </p>
        <div>
          {attempts.slice(0, 50).map((a) => (
            <div key={a.id} className="flex items-center gap-3 py-2 border-b border-border/50 last:border-0 text-sm">
              <span className="w-12 shrink-0 font-semibold text-primary">{a.percent}%</span>
              <span className="flex-1 min-w-0 truncate text-muted-foreground">
                {a.correct} right · {a.earned}/{a.total} pts
                {a.time_spent_seconds !== null && ` · ${Math.floor(a.time_spent_seconds / 60)}m ${a.time_spent_seconds % 60}s`}
              </span>
              <span className="text-xs text-muted-foreground shrink-0">
                {formatDistanceToNow(new Date(a.completed_at), { addSuffix: true })}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
