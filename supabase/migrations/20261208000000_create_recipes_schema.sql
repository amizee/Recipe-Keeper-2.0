-- Recipes, ingredients and steps, as written by src/routes/import.tsx.

create table public.recipes (
  id            text primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null,
  subtitle      text,
  source        text,
  image_path    text,
  time          text,
  base_servings integer not null default 4 check (base_servings > 0),
  category      text,
  note          text,
  cooked_times  integer not null default 0,
  created_at    timestamptz not null default now()
);

create index recipes_user_id_idx on public.recipes (user_id);

create table public.ingredients (
  id         bigint generated always as identity primary key,
  recipe_id  text not null references public.recipes (id) on delete cascade,
  name       text not null,
  qty        numeric not null,
  unit       text not null default '',
  sort_order integer not null default 0
);

create index ingredients_recipe_id_idx on public.ingredients (recipe_id);

create table public.steps (
  id          bigint generated always as identity primary key,
  recipe_id   text not null references public.recipes (id) on delete cascade,
  step_number integer not null,
  content     text not null,
  unique (recipe_id, step_number)
);

-- Row level security: each user can only see and change their own recipes.

alter table public.recipes     enable row level security;
alter table public.ingredients enable row level security;
alter table public.steps       enable row level security;

create policy "Users manage their own recipes"
  on public.recipes for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users manage ingredients of their own recipes"
  on public.ingredients for all
  to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid()))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid()));

create policy "Users manage steps of their own recipes"
  on public.steps for all
  to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid()))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid()));
