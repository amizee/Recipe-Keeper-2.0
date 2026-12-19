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

/** The key two category names share when they differ only in case: "dessert" = "Dessert". */
export function categoryKey(category: string) {
  return category.trim().toLocaleLowerCase();
}
