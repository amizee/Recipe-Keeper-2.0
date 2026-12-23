-- Deleting a recipe keeps its cooks, so their photos stay in the journal. They
-- lose the link to the recipe but remember its title.

alter table public.cooks
  add column recipe_title text, -- only set once the recipe has been deleted
  alter column recipe_id drop not null,
  drop constraint cooks_recipe_id_fkey,
  add constraint cooks_recipe_id_fkey
    foreign key (recipe_id) references public.recipes (id) on delete set null;

create function public.keep_recipe_title_on_cooks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cooks set recipe_title = old.title where recipe_id = old.id;
  return old;
end;
$$;

create trigger recipes_keep_title_on_cooks
  before delete on public.recipes
  for each row execute function public.keep_recipe_title_on_cooks();
