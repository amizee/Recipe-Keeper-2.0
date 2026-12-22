-- The live database got an earlier draft of 20261220010000_fixed_recipe_categories.sql,
-- whose check allowed Lunch and Dinner instead of Mains. Bring it in line with the
-- app (src/lib/categories.ts): lunch and dinner recipes are both Mains.
-- Safe to run on a database that already has the right constraint.
alter table public.recipes drop constraint if exists recipes_category_check;

update public.recipes
set category = 'Mains'
where category in ('Lunch', 'Dinner');

alter table public.recipes add constraint recipes_category_check
  check (category in ('Breakfast', 'Mains', 'Dessert', 'Other'));
