import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const errorText = (err: unknown) => (err instanceof Error && err.message) || "Something went wrong. Please try again.";

/** People often leave out the https:// of an address. */
export const withScheme = (address: string) => {
  const raw = address.trim();
  return !raw || /^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`;
};
