-- =====================================================================
-- 004: בקשות הצטרפות של ישיבות מדף הבית. המפעיל רואה אותן ב-/platform ויוצר ישיבה.
-- דורש 001-003. בטוח להרצה חוזרת.
-- =====================================================================
create table if not exists public.yeshiva_requests (
  id text primary key,
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','handled','dismissed')),
  data jsonb not null default '{}'::jsonb
);
create index if not exists yeshiva_requests_created_idx on public.yeshiva_requests (created_at desc);
alter table public.yeshiva_requests enable row level security;
revoke all on public.yeshiva_requests from anon, authenticated, public;

-- ציבורי: שליחת בקשה. honeypot (שדה website) ומגבלות קצב נגד ספאם.
create or replace function public.submit_yeshiva_request(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  yname text := trim(coalesce(p->>'yeshivaName',''));
  cname text := trim(coalesce(p->>'contactName',''));
  phone text := trim(coalesce(p->>'phone',''));
  pn text := public._norm_phone(phone);
  email text := lower(trim(coalesce(p->>'email','')));
  city text := left(trim(coalesce(p->>'city','')), 60);
  msg text := left(trim(coalesce(p->>'message','')), 500);
begin
  if coalesce(p->>'website','') <> '' then return jsonb_build_object('ok', true); end if; -- בוט
  if length(yname) < 2 or length(yname) > 80 then raise exception 'invalid_name'; end if;
  if length(cname) < 2 or length(cname) > 60 then raise exception 'invalid_name'; end if;
  if length(pn) < 9 or length(pn) > 11 then raise exception 'invalid_phone'; end if;
  if email <> '' and (length(email) > 120 or email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'invalid_email'; end if;
  if (select count(*) from public.yeshiva_requests where created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.yeshiva_requests
          where created_at > now() - interval '1 day' and public._norm_phone(data->>'phone') = pn) >= 2 then
    raise exception 'rate_limited';
  end if;
  insert into public.yeshiva_requests (id, data) values (
    'q-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4),
    jsonb_build_object('yeshivaName', yname, 'contactName', cname, 'phone', phone, 'email', email, 'city', city, 'message', msg));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.platform_list_requests(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  o := public._platform_session(p_token);
  return (select coalesce(jsonb_agg((r.data || jsonb_build_object('id', r.id, 'status', r.status, 'createdAt', r.created_at))
                                    order by (r.status = 'new') desc, r.created_at desc), '[]'::jsonb)
            from (select * from public.yeshiva_requests order by created_at desc limit 200) r);
end $$;

create or replace function public.platform_set_request(p_token text, p_id text, p_status text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  o := public._platform_session(p_token);
  if p_status not in ('new','handled','dismissed') then raise exception 'invalid_status'; end if;
  update public.yeshiva_requests set status = p_status where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and left(p.proname, 1) <> '_' loop
    execute format('grant execute on function %s to anon, authenticated', r.f);
  end loop;
end $$;
