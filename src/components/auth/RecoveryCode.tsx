import { Button } from "@/components/ui/button";
import { Check, Copy } from "lucide-react";
import { useCopy } from "@/hooks/useCopy";

interface RecoveryCodeProps {
  code: string;
  doneLabel: string;
  onDone: () => void;
}

/** Shown once, right after the code was made: the server keeps only a fingerprint of it. */
export function RecoveryCode({ code, doneLabel, onDone }: RecoveryCodeProps) {
  const { copied, copy } = useCopy();

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Keep this code in a safe place. It is the only way back in if you forget your password, because we send no e-mails.
        It is shown only this once.
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 rounded-lg border border-border bg-muted px-3 py-2 font-mono text-sm break-all select-all">
          {code}
        </code>
        <Button type="button" variant="outline" size="icon" className="shrink-0" onClick={() => copy(code)} aria-label="Copy the recovery code">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
      <Button type="button" className="w-full" onClick={onDone}>{doneLabel}</Button>
    </div>
  );
}
