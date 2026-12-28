-- Run this in the Supabase SQL editor after creating your owner account.
-- Replace OWNER-USER-UUID with the UUID shown for your account in Authentication > Users.
create table if not exists public.journal_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  image_url text,
  image_url_2 text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  author_id uuid not null default auth.uid()
);

alter table public.journal_posts add column if not exists image_url_2 text;

alter table public.journal_posts enable row level security;
revoke all on public.journal_posts from anon, authenticated;
grant select on public.journal_posts to anon, authenticated;
grant insert, update, delete on public.journal_posts to authenticated;

drop policy if exists "Anyone can read published journal entries" on public.journal_posts;
drop policy if exists "Owner can create journal entries" on public.journal_posts;
drop policy if exists "Owner can update journal entries" on public.journal_posts;
drop policy if exists "Owner can delete journal entries" on public.journal_posts;

create policy "Anyone can read published journal entries"
on public.journal_posts for select
using (is_published = true or auth.uid() = 'OWNER-USER-UUID'::uuid);

create policy "Owner can create journal entries"
on public.journal_posts for insert to authenticated
with check (auth.uid() = 'OWNER-USER-UUID'::uuid and author_id = auth.uid());

create policy "Owner can update journal entries"
on public.journal_posts for update to authenticated
using (auth.uid() = 'OWNER-USER-UUID'::uuid)
with check (auth.uid() = 'OWNER-USER-UUID'::uuid and author_id = auth.uid());

create policy "Owner can delete journal entries"
on public.journal_posts for delete to authenticated
using (auth.uid() = 'OWNER-USER-UUID'::uuid);

create index if not exists journal_posts_public_order
on public.journal_posts (created_at desc) where is_published = true;
