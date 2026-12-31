-- Team access: owners can see and manage who can edit their site.
create or replace function public.list_site_staff(p_site text)
returns table (user_id uuid, email text, role text, site text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_site_staff(p_site) then raise exception 'Not allowed'; end if;
  return query
    select s.user_id, u.email::text, s.role, s.site, s.created_at
    from public.site_staff s join auth.users u on u.id = s.user_id
    where s.site = p_site or s.site = '*'
    order by s.created_at;
end $$;

create or replace function public.grant_site_role(p_site text, p_email text, p_role text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare uid uuid;
begin
  if not public.is_site_owner(p_site) then raise exception 'Only an owner can add people.'; end if;
  if p_role not in ('owner','editor') then raise exception 'Unknown role'; end if;
  if p_site = '*' then raise exception 'Choose a site.'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'No account uses that email yet. Ask them to create one on the admin sign-in page first.'; end if;
  insert into public.site_staff(user_id, site, role) values (uid, p_site, p_role)
  on conflict (user_id, site) do update set role = excluded.role;
  return 'ok';
end $$;

create or replace function public.revoke_site_role(p_site text, p_user uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_site_owner(p_site) then raise exception 'Only an owner can remove people.'; end if;
  if p_user = auth.uid() then raise exception 'You can''t remove yourself.'; end if;
  delete from public.site_staff where user_id = p_user and site = p_site;
  return 'ok';
end $$;

revoke execute on function public.list_site_staff(text) from public, anon;
revoke execute on function public.grant_site_role(text,text,text) from public, anon;
revoke execute on function public.revoke_site_role(text,uuid) from public, anon;
grant execute on function public.list_site_staff(text) to authenticated;
grant execute on function public.grant_site_role(text,text,text) to authenticated;
grant execute on function public.revoke_site_role(text,uuid) to authenticated;
