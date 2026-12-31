-- Free-form content documents for sites whose admin edits whole page settings and item lists.
create table public.site_documents (
  site text not null, collection text not null, id text not null,
  data jsonb not null default '{}'::jsonb, sort int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (site, collection, id),
  constraint site_documents_size check (octet_length(data::text) < 200000)
);
alter table public.site_documents enable row level security;
create policy "public read" on public.site_documents for select to anon, authenticated using (true);
create policy "staff write" on public.site_documents for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));
