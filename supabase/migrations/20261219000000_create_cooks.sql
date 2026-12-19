-- Cooks: each time a recipe is cooked, with a photo for the journal.
-- Written by src/lib/cooks.ts, shown in src/routes/journal.tsx.

create table public.cooks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id   text not null references public.recipes (id) on delete cascade,
  cooked_on   date not null default current_date,
  caption     text,
  photo_path  text not null, -- path of the photo inside the cook-photos bucket
  created_at  timestamptz not null default now()
);

create index cooks_user_id_cooked_on_idx on public.cooks (user_id, cooked_on desc);
create index cooks_recipe_id_idx on public.cooks (recipe_id);

-- Row level security: each user can only see and change their own cooks,
-- and only log cooks of their own recipes.

alter table public.cooks enable row level security;

create policy "Users manage their own cooks"
  on public.cooks for all
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = auth.uid())
  );

grant select, insert, update, delete on public.cooks to authenticated;

-- Keep recipes.cooked_times equal to the number of logged cooks.

create function public.sync_recipe_cooked_times()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.recipes set cooked_times = cooked_times + 1 where id = new.recipe_id;
  elsif tg_op = 'DELETE' then
    update public.recipes set cooked_times = greatest(cooked_times - 1, 0) where id = old.recipe_id;
  end if;
  return null;
end;
$$;

create trigger cooks_sync_recipe_cooked_times
  after insert or delete on public.cooks
  for each row execute function public.sync_recipe_cooked_times();

-- Photo storage: a private bucket. Files live under "<user id>/…", and each
-- user can only read, add and remove files in their own folder. The app
-- shows photos through short-lived signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cook-photos', 'cook-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Users read their own cook photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'cook-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users upload their own cook photos"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'cook-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users delete their own cook photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'cook-photos' and (storage.foldername(name))[1] = auth.uid()::text);
