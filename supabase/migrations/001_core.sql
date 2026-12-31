-- Shared studio core for all demo sites. Every row carries a `site` slug.
create extension if not exists pgcrypto;

create table public.site_staff (
  user_id uuid not null references auth.users(id) on delete cascade,
  site text not null,               -- site slug, or '*' for every site
  role text not null default 'editor' check (role in ('owner','editor')),
  created_at timestamptz not null default now(),
  primary key (user_id, site)
);

create or replace function public.is_site_staff(p_site text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.site_staff s
                 where s.user_id = auth.uid() and (s.site = p_site or s.site = '*'));
$$;

create or replace function public.is_site_owner(p_site text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.site_staff s
                 where s.user_id = auth.uid() and s.role = 'owner' and (s.site = p_site or s.site = '*'));
$$;

create or replace function public.my_role(p_site text)
returns text language sql stable security definer set search_path = public as $$
  select s.role from public.site_staff s
  where s.user_id = auth.uid() and (s.site = p_site or s.site = '*')
  order by case s.role when 'owner' then 0 else 1 end limit 1;
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

-- ── Portfolio content ─────────────────────────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  site text not null, name text not null, display_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  title text not null, slug text not null,
  category text not null default '',
  cover_image_url text not null default '',
  description text not null default '',
  location text not null default '',
  event_date date,
  display_order int not null default 0,
  is_published boolean not null default false,
  is_featured boolean not null default false,
  visibility text not null default 'public' check (visibility in ('public','client')),
  client_name text not null default '',
  allow_downloads boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site, slug)
);
create trigger albums_touch before update on public.albums for each row execute function public.touch_updated_at();

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  album_id uuid not null references public.albums(id) on delete cascade,
  url text not null, storage_path text,
  alt_text text not null default '',
  width int, height int,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);
create index photos_album_idx on public.photos(album_id, display_order);

create table public.hero_slides (
  id uuid primary key default gen_random_uuid(), site text not null,
  image_url text not null, alt_text text not null default '',
  title text not null default '', subtitle text not null default '',
  display_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(), site text not null,
  image_url text not null default '', quote text not null,
  couple text not null default '', location text not null default '',
  rating int not null default 5 check (rating between 1 and 5),
  display_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.showcase_items (
  id uuid primary key default gen_random_uuid(), site text not null,
  image_url text not null, title text not null default '', category text not null default '',
  display_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(), site text not null,
  name text not null, role text not null default '', image_url text not null default '',
  bio text not null default '',
  display_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(), site text not null,
  title text not null, icon_name text not null default '', image_url text not null default '',
  description text not null default '', features text[] not null default '{}',
  price_from text not null default '',
  display_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.site_settings (
  site text not null, key text not null, value text not null default '',
  primary key (site, key)
);

-- ── Leads ─────────────────────────────────────────────────────────
create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  kind text not null default 'contact' check (kind in ('contact','quote','booking')),
  name text not null check (char_length(name) between 1 and 200),
  email text not null check (char_length(email) between 3 and 320),
  phone text not null default '' check (char_length(phone) <= 50),
  event_type text not null default '' check (char_length(event_type) <= 100),
  event_date date,
  venue text not null default '' check (char_length(venue) <= 300),
  budget text not null default '' check (char_length(budget) <= 100),
  source text not null default '' check (char_length(source) <= 100),
  message text not null default '' check (char_length(message) <= 5000),
  details jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new','read','replied','booked','archived')),
  admin_notes text not null default '',
  created_at timestamptz not null default now()
);
create index inquiries_site_idx on public.inquiries(site, created_at desc);

-- ── Guest upload events (QR wedding uploads) ──────────────────────
create table public.events (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  name text not null, slug text not null,
  couple_names text not null default '',
  event_date date, venue text not null default '',
  cover_image_url text not null default '',
  welcome_message text not null default '',
  is_active boolean not null default true,
  upload_enabled boolean not null default true,
  require_approval boolean not null default true,
  gallery_public boolean not null default true,
  max_photos_per_guest int not null default 25 check (max_photos_per_guest between 1 and 500),
  max_total_uploads int not null default 300 check (max_total_uploads between 1 and 5000),
  max_file_mb int not null default 15 check (max_file_mb between 1 and 50),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (site, slug)
);

create table public.guest_uploads (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  event_id uuid not null references public.events(id) on delete cascade,
  guest_name text not null default '' check (char_length(guest_name) <= 80),
  message text not null default '' check (char_length(message) <= 500),
  storage_path text not null, url text not null,
  mime text not null default '', size_bytes int not null default 0,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  is_favorite boolean not null default false,
  uploader_hash text not null default '',
  created_at timestamptz not null default now()
);
create index guest_uploads_event_idx on public.guest_uploads(event_id, status, created_at desc);

-- Access codes for client galleries and guest events, readable by staff only.
create table public.access_codes (
  target_id uuid primary key,
  site text not null,
  kind text not null check (kind in ('album','event')),
  code text not null check (char_length(code) between 4 and 40),
  updated_at timestamptz not null default now()
);

create table public.client_favorites (
  id uuid primary key default gen_random_uuid(),
  site text not null,
  album_id uuid not null references public.albums(id) on delete cascade,
  photo_id uuid not null references public.photos(id) on delete cascade,
  client_label text not null default '' check (char_length(client_label) <= 80),
  created_at timestamptz not null default now(),
  unique (photo_id, client_label)
);

-- ── RLS ───────────────────────────────────────────────────────────
alter table public.site_staff enable row level security;
alter table public.categories enable row level security;
alter table public.albums enable row level security;
alter table public.photos enable row level security;
alter table public.hero_slides enable row level security;
alter table public.testimonials enable row level security;
alter table public.showcase_items enable row level security;
alter table public.team_members enable row level security;
alter table public.services enable row level security;
alter table public.site_settings enable row level security;
alter table public.inquiries enable row level security;
alter table public.events enable row level security;
alter table public.guest_uploads enable row level security;
alter table public.access_codes enable row level security;
alter table public.client_favorites enable row level security;

create policy "staff see own staff rows" on public.site_staff for select to authenticated
  using (user_id = auth.uid() or public.is_site_owner(site));
create policy "owners manage staff" on public.site_staff for all to authenticated
  using (public.is_site_owner(site)) with check (public.is_site_owner(site));

-- Public read of active content; staff full access.
do $$
declare t text;
begin
  foreach t in array array['hero_slides','testimonials','showcase_items','team_members','services'] loop
    execute format('create policy "public read active" on public.%I for select to anon, authenticated using (is_active or public.is_site_staff(site))', t);
    execute format('create policy "staff write" on public.%I for all to authenticated using (public.is_site_staff(site)) with check (public.is_site_staff(site))', t);
  end loop;
end $$;

create policy "public read" on public.categories for select to anon, authenticated using (true);
create policy "staff write" on public.categories for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));

create policy "public read" on public.site_settings for select to anon, authenticated using (true);
create policy "staff write" on public.site_settings for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));

create policy "public read published" on public.albums for select to anon, authenticated
  using ((is_published and visibility = 'public') or public.is_site_staff(site));
create policy "staff write" on public.albums for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));

create policy "public read published" on public.photos for select to anon, authenticated
  using (public.is_site_staff(site) or exists (select 1 from public.albums a where a.id = album_id and a.is_published and a.visibility = 'public'));
create policy "staff write" on public.photos for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));

-- Anyone may send an inquiry; only staff read/manage. Status forced to 'new' on insert.
create policy "anyone submits" on public.inquiries for insert to anon, authenticated
  with check (status = 'new' and admin_notes = '');
create policy "staff read" on public.inquiries for select to authenticated using (public.is_site_staff(site));
create policy "staff update" on public.inquiries for update to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));
create policy "staff delete" on public.inquiries for delete to authenticated using (public.is_site_staff(site));

create policy "public read active events" on public.events for select to anon, authenticated
  using (is_active or public.is_site_staff(site));
create policy "staff write" on public.events for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));

create policy "public read approved" on public.guest_uploads for select to anon, authenticated
  using (public.is_site_staff(site) or (status = 'approved' and exists (
    select 1 from public.events e where e.id = event_id and e.is_active and e.gallery_public)));
create policy "staff manage" on public.guest_uploads for update to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));
create policy "staff delete" on public.guest_uploads for delete to authenticated using (public.is_site_staff(site));
-- Inserts happen only through the guest-upload edge function (service role).

create policy "staff only" on public.access_codes for all to authenticated
  using (public.is_site_staff(site)) with check (public.is_site_staff(site));

create policy "staff read favorites" on public.client_favorites for select to authenticated using (public.is_site_staff(site));
create policy "staff delete favorites" on public.client_favorites for delete to authenticated using (public.is_site_staff(site));

-- Rate limit: max 20 inquiries per site per 10 minutes.
create or replace function public.inquiry_rate_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.inquiries where site = new.site and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many messages right now. Please try again in a few minutes.';
  end if;
  return new;
end $$;
create trigger inquiries_rate_limit before insert on public.inquiries for each row execute function public.inquiry_rate_limit();

-- ── RPCs for code-protected access ────────────────────────────────
create or replace function public.get_client_album(p_site text, p_slug text, p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.albums; ok boolean;
begin
  select * into a from public.albums where site = p_site and slug = p_slug and is_published;
  if not found then return null; end if;
  if a.visibility = 'client' then
    select exists(select 1 from public.access_codes c where c.target_id = a.id and lower(c.code) = lower(trim(p_code))) into ok;
    if not ok then return null; end if;
  end if;
  return jsonb_build_object(
    'album', to_jsonb(a),
    'photos', coalesce((select jsonb_agg(to_jsonb(p) order by p.display_order, p.created_at) from public.photos p where p.album_id = a.id), '[]'::jsonb),
    'favorites', coalesce((select jsonb_agg(jsonb_build_object('photo_id', f.photo_id, 'client_label', f.client_label)) from public.client_favorites f where f.album_id = a.id), '[]'::jsonb)
  );
end $$;

create or replace function public.toggle_client_favorite(p_site text, p_slug text, p_code text, p_photo_id uuid, p_label text)
returns boolean language plpgsql security definer set search_path = public as $$
declare a public.albums; ok boolean; existed boolean;
begin
  select * into a from public.albums where site = p_site and slug = p_slug and is_published;
  if not found then raise exception 'Gallery not found'; end if;
  if a.visibility = 'client' then
    select exists(select 1 from public.access_codes c where c.target_id = a.id and lower(c.code) = lower(trim(p_code))) into ok;
    if not ok then raise exception 'Wrong access code'; end if;
  end if;
  if not exists (select 1 from public.photos where id = p_photo_id and album_id = a.id) then raise exception 'Photo not in gallery'; end if;
  delete from public.client_favorites where photo_id = p_photo_id and client_label = coalesce(left(trim(p_label),80),'') returning true into existed;
  if existed then return false; end if;
  insert into public.client_favorites(site, album_id, photo_id, client_label) values (a.site, a.id, p_photo_id, coalesce(left(trim(p_label),80),''));
  return true;
end $$;

create or replace function public.verify_event_code(p_site text, p_slug text, p_code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e join public.access_codes c on c.target_id = e.id
                 where e.site = p_site and e.slug = p_slug and e.is_active and lower(c.code) = lower(trim(p_code)));
$$;

create or replace function public.event_public_stats(p_event uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'approved', count(*) filter (where status = 'approved'),
    'guests', count(distinct nullif(guest_name,'')) filter (where status = 'approved'))
  from public.guest_uploads where event_id = p_event;
$$;

grant execute on function public.get_client_album(text,text,text) to anon, authenticated;
grant execute on function public.toggle_client_favorite(text,text,text,uuid,text) to anon, authenticated;
grant execute on function public.verify_event_code(text,text,text) to anon, authenticated;
grant execute on function public.event_public_stats(uuid) to anon, authenticated;
grant execute on function public.is_site_staff(text) to anon, authenticated;
grant execute on function public.my_role(text) to authenticated;

-- ── Storage ───────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 20971520, array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
       ('guest-uploads', 'guest-uploads', true, 52428800, array['image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict (id) do nothing;

-- media/<site>/... : staff of that site can write
create policy "media staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_site_staff((storage.foldername(name))[1]));
create policy "media staff update" on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_site_staff((storage.foldername(name))[1]));
create policy "media staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_site_staff((storage.foldername(name))[1]));
create policy "guest staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'guest-uploads' and public.is_site_staff((storage.foldername(name))[1]));

revoke execute on function public.inquiry_rate_limit() from public, anon, authenticated;
revoke execute on function public.is_site_owner(text) from public, anon;
revoke execute on function public.my_role(text) from public, anon;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
