import { useState } from "react";
import { toast } from "@/hooks/use-toast";

/** Copies text to the clipboard; "copied" stays true for a moment, for the tick on the button. */
export function useCopy() {
  const [copied, setCopied] = useState(false);

  const copy = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast({ title: "Not copied", description: "Your browser did not allow it.", variant: "destructive" });
      return false;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
    return true;
  };

  return { copied, copy };
}
