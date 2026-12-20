import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase/client";

/** A dated note the user wrote about cooking a recipe. */
export type CookNote = { id: string; date: string; text: string };

type CookNoteRow = { id: string; noted_on: string; content: string };

/**
 * Cache keys include the user's ID, so switching accounts never shows the
 * previous user's notes.
 */
export const cookNoteKeys = {
  root: ["cook-notes"] as const,
  list: (userId: string | undefined, recipeId: string) => ["cook-notes", userId, recipeId] as const,
};

function toNote(row: CookNoteRow): CookNote {
  return { id: row.id, date: row.noted_on, text: row.content };
}

/** A recipe's cook notes, newest first. */
export function useCookNotes(recipeId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: cookNoteKeys.list(user?.id, recipeId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cook_notes")
        .select("id, noted_on, content")
        .eq("recipe_id", recipeId)
        .order("noted_on", { ascending: false })
        .order("created_at", { ascending: false })
        .returns<CookNoteRow[]>();
      if (error) throw error;
      return data.map(toNote);
    },
    enabled: Boolean(user),
  });
}

/** Refetches the recipe's notes after a change, so the list shows what was saved. */
function useInvalidateNotes(recipeId: string) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: cookNoteKeys.list(user?.id, recipeId) });
}

export function useAddCookNote(recipeId: string) {
  const invalidate = useInvalidateNotes(recipeId);
  return useMutation({
    mutationFn: async ({ date, text }: { date: string; text: string }) => {
      const { error } = await supabase
        .from("cook_notes")
        .insert({ recipe_id: recipeId, noted_on: date, content: text.trim() });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useUpdateCookNote(recipeId: string) {
  const invalidate = useInvalidateNotes(recipeId);
  return useMutation({
    mutationFn: async ({ id, text }: { id: string; text: string }) => {
      const { error } = await supabase
        .from("cook_notes")
        .update({ content: text.trim() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteCookNote(recipeId: string) {
  const invalidate = useInvalidateNotes(recipeId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("cook_notes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}
