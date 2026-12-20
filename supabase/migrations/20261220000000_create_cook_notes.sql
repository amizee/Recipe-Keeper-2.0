-- Cook notes: dated notes on a recipe ("less sugar next time", "40 min was perfect").
-- Written and shown by src/lib/cook-notes.ts, on the recipe page.

create table public.cook_notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id   text not null references public.recipes (id) on delete cascade,
  noted_on    date not null default current_date,
  content     text not null check (length(btrim(content)) > 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index cook_notes_recipe_id_noted_on_idx on public.cook_notes (recipe_id, noted_on desc);

-- Row level security: each user can only see and change their own notes,
-- and only add notes to their own recipes.

alter table public.cook_notes enable row level security;

create policy "Users manage their own cook notes"
  on public.cook_notes for all
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid())
  );

grant select, insert, update, delete on public.cook_notes to authenticated;

-- Keep updated_at current when a note is edited.

create function public.touch_cook_note_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger cook_notes_touch_updated_at
  before update on public.cook_notes
  for each row execute function public.touch_cook_note_updated_at();
