-- Featured cooks: the user hand-picks which cooks appear in the journal's
-- "Favourite cooks" slideshow, instead of it ranking cooks by how often their
-- recipe was cooked. Chosen in src/components/slideshow-picker.tsx.

alter table public.cooks
  add column is_featured boolean not null default false;

-- Saves the whole slideshow selection at once: the given cooks are featured,
-- every other cook is not. Runs as the signed-in user, so row level security
-- limits it to their own cooks.

create function public.set_featured_cooks(p_cook_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.cooks
  set is_featured = (id = any(p_cook_ids))
  where is_featured <> (id = any(p_cook_ids));
end;
$$;

grant execute on function public.set_featured_cooks(uuid[]) to authenticated;

-- The policy's check required the cook's recipe to exist, so cooks of deleted
-- recipes (recipe_id null) could no longer be updated at all. Allow those too;
-- a cook that names a recipe must still name one of the user's own.

drop policy "Users manage their own cooks" on public.cooks;

create policy "Users manage their own cooks"
  on public.cooks for all
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      recipe_id is null
      or exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid())
    )
  );
