import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Trims the text and upper-cases its first character, leaving the rest as-is. */
export function capitalizeFirst(value: string) {
  const trimmed = value.trim();
  return trimmed.charAt(0).toLocaleUpperCase() + trimmed.slice(1);
}

/** Trims the text and upper-cases the first letter of each word: "For The Topping". */
export function capitalizeWords(value: string) {
  return value.trim().replace(/(^|[\s(/-])(\p{L})/gu, (_, before: string, letter: string) => {
    return before + letter.toLocaleUpperCase();
  });
}
