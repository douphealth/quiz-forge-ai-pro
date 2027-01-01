import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkles, FileText, Link2, Clock, Trash2, type LucideIcon } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useActivity } from "@/hooks/useAnalytics";

const ACTIONS: Record<string, { label: string; icon: LucideIcon }> = {
  quiz_created: { label: "Quiz created", icon: Sparkles },
  quiz_published: { label: "Quiz published", icon: FileText },
  quiz_deleted: { label: "Quiz deleted", icon: Trash2 },
  site_connected: { label: "Site connected", icon: Link2 },
};

export function ActivityFeed() {
  const { data: activities, isLoading, error } = useActivity();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">Loading...</CardContent>
      </Card>
    );
  }

  if (!activities || activities.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          {error ? error.message : "No activity yet. Generate your first quiz to get started!"}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Recent Activity</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        {activities.map((a, i) => {
          const { label, icon: Icon } = ACTIONS[a.action] || { label: a.action, icon: Clock };
          return (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-3 py-2 border-b border-border/50 last:border-0"
            >
              <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate">{label}</p>
                {a.details.title && (
                  <p className="text-xs text-muted-foreground truncate">{a.details.title}</p>
                )}
              </div>
              <span className="text-xs text-muted-foreground shrink-0">
                {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
              </span>
            </motion.div>
          );
        })}
      </CardContent>
    </Card>
  );
}
