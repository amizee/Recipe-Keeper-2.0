-- The web address a recipe was imported from, for sharing it and linking back
-- to the original. Recipes imported before this have none.

alter table public.recipes
  add column source_url text
    check (source_url is null or source_url ~* '^https?://');
