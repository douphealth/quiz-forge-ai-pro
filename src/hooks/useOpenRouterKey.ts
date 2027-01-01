import { useState } from "react";
import { keepOpenRouterKey, readOpenRouterKey } from "@/lib/openrouter";

/** The user's own OpenRouter key, kept in this browser while it is typed. */
export function useOpenRouterKey() {
  const [key, setKey] = useState(readOpenRouterKey);

  const changeKey = (value: string) => {
    setKey(value);
    keepOpenRouterKey(value);
  };

  return [key, changeKey] as const;
}
