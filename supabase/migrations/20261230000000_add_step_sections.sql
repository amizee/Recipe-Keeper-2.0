-- The subheading a preparation step is listed under, such as "For the topping".
-- Null when the recipe doesn't split its steps into parts.

alter table public.steps
  add column section text;

-- update_recipe_content now takes each step's section too, so p_steps changes
-- from text[] to jsonb. Otherwise it's the same as before.

drop function public.update_recipe_content(text, text, jsonb, text[]);

create function public.update_recipe_content(
  p_recipe_id   text,
  p_subtitle    text,
  p_ingredients jsonb, -- [{ "name", "qty", "unit", "section" }], in order
  p_steps       jsonb  -- [{ "content", "section" }], in order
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
  insert into public.steps (recipe_id, step_number, content, section)
  select p_recipe_id, position, item ->> 'content', item ->> 'section'
  from jsonb_array_elements(p_steps) with ordinality as list (item, position);
end;
$$;

revoke execute on function public.update_recipe_content from public, anon;
grant execute on function public.update_recipe_content to authenticated;
