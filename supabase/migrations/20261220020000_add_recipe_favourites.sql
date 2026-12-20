-- Favourite recipes: toggled with the Favourite button on the recipe page and
-- filterable in the library. A favourite keeps its category (a favourite can
-- also be a Dessert), so this is a flag, not a category value.
-- The existing "Users manage their own recipes" policy already limits who can
-- change it.

alter table public.recipes
  add column is_favourite boolean not null default false;
