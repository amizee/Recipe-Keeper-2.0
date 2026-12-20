-- Recipes can only be in one of four categories: Breakfast, Mains, Dessert or
-- Other. Lunch and dinner recipes are both Mains. The app maps imported
-- categories the same way (toRecipeCategory in src/lib/categories.ts).

-- Move existing recipes into the fixed categories. Anything unrecognised, or
-- no category at all, becomes Other.
update public.recipes
set category = case
  when category ~* '\m(breakfasts?|brunch(es)?)\M' then 'Breakfast'
  when category ~* '\m(lunch(es)?|dinners?|suppers?|mains?|main (courses?|dish(es)?|meals?))\M' then 'Mains'
  when category ~* '\m(desserts?|puddings?|sweets?)\M' then 'Dessert'
  else 'Other'
end;

alter table public.recipes
  alter column category set default 'Other',
  alter column category set not null,
  add constraint recipes_category_check
    check (category in ('Breakfast', 'Mains', 'Dessert', 'Other'));
