import type { Allowance } from "@/shared/api";

/** How much of today's free AI is left. */
export function FreeAllowance({ allowance }: { allowance: Allowance | undefined }) {
  if (!allowance) return null;

  const { remaining, limit, available, resets_at } = allowance;
  const again = new Date(resets_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <p className="text-xs text-muted-foreground" role="status">
      {available ? (
        <><span className="font-semibold text-primary">{remaining} of {limit}</span> free quizzes left today.</>
      ) : (
        "Today's free AI is used up."
      )}
      {(!available || remaining === 0) && ` It starts again at ${again}. With your own OpenRouter key you can go on right now.`}
    </p>
  );
}
