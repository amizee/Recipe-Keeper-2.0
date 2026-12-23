-- Saves an edited recipe: its description, ingredients and steps. The old
-- ingredients and steps are replaced in one transaction, so a failed save
-- never leaves a recipe with some of them missing.
-- Called by src/lib/recipes.ts. Runs as the signed-in user, so row level
-- security still limits it to their own recipes.

create function public.update_recipe_content(
  p_recipe_id   text,
  p_subtitle    text,
  p_ingredients jsonb, -- [{ "name", "qty", "unit", "section" }], in order
  p_steps       text[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.recipes set subtitle = nullif(btrim(p_subtitle), '') where id = p_recipe_id;
  if not found then
    raise exception 'Recipe not found.';
  end if;

  delete from public.ingredients where recipe_id = p_recipe_id;
  insert into public.ingredients (recipe_id, name, qty, unit, section, sort_order)
  select
    p_recipe_id,
    item ->> 'name',
    (item ->> 'qty')::numeric,
    coalesce(item ->> 'unit', ''),
    item ->> 'section',
    position - 1
  from jsonb_array_elements(p_ingredients) with ordinality as list (item, position);

  delete from public.steps where recipe_id = p_recipe_id;
  insert into public.steps (recipe_id, step_number, content)
  select p_recipe_id, position, content
  from unnest(p_steps) with ordinality as list (content, position);
end;
$$;

revoke execute on function public.update_recipe_content from public, anon;
grant execute on function public.update_recipe_content to authenticated;
