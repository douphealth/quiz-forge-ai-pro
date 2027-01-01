import type { Connection } from "@/shared/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Globe, Trash2, ExternalLink, Clock } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface ConnectionCardProps {
  connection: Connection;
  onDelete: (id: string) => void;
  deleting?: boolean;
}

export function ConnectionCard({ connection, onDelete, deleting }: ConnectionCardProps) {
  return (
    <Card className="group hover:border-primary/20 transition-all">
      <CardContent className="pt-6 flex items-start gap-4">
        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <Globe className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-semibold text-foreground truncate">{connection.site_name}</h3>
            <span className={`h-2 w-2 rounded-full shrink-0 ${connection.is_active ? "bg-emerald-500" : "bg-destructive"}`} />
          </div>
          <p className="text-sm text-muted-foreground truncate">{connection.site_url}</p>
          {connection.last_sync_at && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground pt-1">
              <Clock className="h-3 w-3" />
              Last read {formatDistanceToNow(new Date(connection.last_sync_at), { addSuffix: true })}
            </p>
          )}
        </div>
        {/* A phone has no pointer to hover with, so the buttons are always there on it */}
        <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
            <a href={connection.site_url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${connection.site_name}`}>
              <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:text-destructive"
            onClick={() => onDelete(connection.id)}
            disabled={deleting}
            aria-label={`Remove ${connection.site_name}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
