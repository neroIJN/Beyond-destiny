-- Blog / tips posts for sites that have them
create table public.blog_posts (
  id uuid primary key default gen_random_uuid(), site text not null,
  title text not null, category text not null default '', excerpt text not null default '',
  content text not null default '', image_url text not null default '', date text not null default '',
  display_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index blog_posts_site_idx on public.blog_posts(site, display_order);
alter table public.blog_posts enable row level security;
create policy "public read active" on public.blog_posts for select to anon, authenticated using (is_active or public.is_site_staff(site));
create policy "staff write" on public.blog_posts for all to authenticated using (public.is_site_staff(site)) with check (public.is_site_staff(site));
