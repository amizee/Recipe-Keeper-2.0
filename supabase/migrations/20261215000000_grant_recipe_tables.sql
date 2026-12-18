-- Let signed-in users reach the recipe tables through the API. Row level
-- security still limits them to their own rows. Signed-out visitors (anon)
-- get no access.

grant select, insert, update, delete
  on public.recipes, public.ingredients, public.steps
  to authenticated;
