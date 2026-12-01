-- =====================================================================
-- בדק הבית — מיגרציה 002: ריבוי ישיבות (multi-tenant)
-- להרצה אחרי 001. בטוח להריץ שוב (idempotent).
--
-- מה זה עושה:
--  * טבלת yeshivas: שם, לוגו, צבעים, סטטוס. ישיבת מעלות נוצרת כישיבה הראשונה ("maalot").
--  * כל מתחם, משתמש, קריאה ורישום-קצב שייכים לישיבה. כל נתון קיים מועבר ל-maalot.
--  * כל פונקציה בשרת מסננת לפי הישיבה של המשתמש המחובר. אי אפשר להגיע לנתוני ישיבה אחרת.
--  * מפעיל המערכת (platform_operators): כניסה עם אימייל וסיסמה, סשן נפרד מצוות הישיבות.
--    המפעיל רואה מונים בלבד (כמה קריאות), לא את תוכן הקריאות או פרטי המדווחים.
--  * יומן פעולות (audit_log) לשינויים רגישים.
--  * הטבלאות buildings / yeshivas נסגרות לקריאה ישירה. הכל דרך פונקציות.
--
-- חשוב: אחרי ההרצה יש לפרוס מיד את הגרסה החדשה של האתר (הישנה לא תעבוד).
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- ישיבות ----------
create table if not exists public.yeshivas (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,29}$'),
  name text not null check (length(trim(name)) between 2 and 60),
  active boolean not null default true,
  logo text,
  primary_color text not null default '#1b2d52' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color  text not null default '#d98a0b' check (accent_color  ~ '^#[0-9a-fA-F]{6}$'),
  features jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

insert into public.yeshivas (id, name, logo, primary_color, accent_color)
values ('maalot', 'ישיבת מעלות', '/logos/maalot.png', '#1e206f', '#d4a017')
on conflict (id) do nothing;

-- ---------- שיוך נתונים קיימים לישיבה ----------
alter table public.buildings      add column if not exists yeshiva_id text references public.yeshivas(id) on update cascade;
alter table public.users          add column if not exists yeshiva_id text references public.yeshivas(id) on update cascade;
alter table public.tickets        add column if not exists yeshiva_id text references public.yeshivas(id) on update cascade;
alter table public.report_log     add column if not exists yeshiva_id text references public.yeshivas(id) on update cascade;
alter table public.login_failures add column if not exists yeshiva_id text references public.yeshivas(id) on update cascade;

update public.buildings      set yeshiva_id = 'maalot' where yeshiva_id is null;
update public.users          set yeshiva_id = 'maalot' where yeshiva_id is null;
update public.tickets        set yeshiva_id = 'maalot' where yeshiva_id is null;
update public.report_log     set yeshiva_id = 'maalot' where yeshiva_id is null;
update public.login_failures set yeshiva_id = 'maalot' where yeshiva_id is null;

alter table public.buildings      alter column yeshiva_id set not null;
alter table public.users          alter column yeshiva_id set not null;
alter table public.tickets        alter column yeshiva_id set not null;
alter table public.report_log     alter column yeshiva_id set not null;
alter table public.login_failures alter column yeshiva_id set not null;

-- מזהה מתחם (entrance-1) צריך להיות ייחודי בתוך ישיבה, לא בכל המערכת
do $$
declare c text;
begin
  select conname into c from pg_constraint
   where conrelid = 'public.buildings'::regclass and contype = 'p' and array_length(conkey, 1) = 1;
  if c is not null then
    execute format('alter table public.buildings drop constraint %I', c);
    alter table public.buildings add primary key (yeshiva_id, id);
  end if;
end $$;

create index if not exists tickets_yeshiva_created_idx on public.tickets (yeshiva_id, created_at desc);
create index if not exists users_yeshiva_idx on public.users (yeshiva_id);
create index if not exists report_log_y_idx on public.report_log (yeshiva_id, phone_norm, at);
create index if not exists login_failures_y_idx on public.login_failures (yeshiva_id, at);

-- ---------- מפעיל המערכת, סשנים, יומן ----------
create table if not exists public.platform_operators (
  id text primary key,
  email text not null unique,
  name text not null,
  pw_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.platform_sessions (
  token_hash text primary key,
  operator_id text not null references public.platform_operators(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create table if not exists public.platform_login_failures (at timestamptz not null default now());
create index if not exists platform_login_failures_idx on public.platform_login_failures (at);

create table if not exists public.audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  yeshiva_id text,
  actor text not null,
  action text not null,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- ---------- נעילת טבלאות: אין גישה ישירה מהדפדפן ----------
alter table public.yeshivas                enable row level security;
alter table public.platform_operators      enable row level security;
alter table public.platform_sessions       enable row level security;
alter table public.platform_login_failures enable row level security;
alter table public.audit_log               enable row level security;

do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
            where schemaname = 'public'
              and tablename in ('buildings','yeshivas','platform_operators','platform_sessions','platform_login_failures','audit_log')
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

revoke all on public.buildings, public.yeshivas, public.platform_operators, public.platform_sessions,
              public.platform_login_failures, public.audit_log
  from anon, authenticated;

-- הגרסאות הישנות (שאינן מבודדות לפי ישיבה) נמחקות
drop function if exists public.my_tickets(text, text[]);
drop function if exists public.staff_login(text);

-- ---------- כלי עזר ----------
create or replace function public._valid_slug(s text) returns boolean
language sql immutable as $$
  select s ~ '^[a-z0-9][a-z0-9-]{1,29}$'
     and s not in ('platform','admin','api','assets','logos','y','www','app','bedek','static','login')
$$;

create or replace function public._valid_color(c text) returns boolean
language sql immutable as $$ select c ~ '^#[0-9a-fA-F]{6}$' $$;

-- לוגו: רק תמונת raster קטנה כ-data URI. SVG אסור (יכול להכיל סקריפט).
create or replace function public._valid_logo(l text) returns boolean
language sql immutable as $$
  select l ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$' and length(l) <= 200000
$$;

create or replace function public._audit(p_yeshiva text, p_actor text, p_action text, p_detail jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public, extensions as $$
  insert into public.audit_log (yeshiva_id, actor, action, detail) values (p_yeshiva, p_actor, p_action, coalesce(p_detail, '{}'::jsonb));
$$;

create or replace function public._yeshiva_public(y public.yeshivas) returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', y.id, 'name', y.name, 'logo', y.logo,
                            'primaryColor', y.primary_color, 'accentColor', y.accent_color, 'features', y.features)
$$;

create or replace function public._yeshiva_stats(y public.yeshivas) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select public._yeshiva_public(y) || jsonb_build_object(
    'active', y.active, 'createdAt', y.created_at,
    'openTickets',       (select count(*) from public.tickets t where t.yeshiva_id = y.id and t.data->>'status' = 'open'),
    'inProgressTickets', (select count(*) from public.tickets t where t.yeshiva_id = y.id and t.data->>'status' = 'in_progress'),
    'totalTickets',      (select count(*) from public.tickets t where t.yeshiva_id = y.id),
    'buildings',         (select count(*) from public.buildings b where b.yeshiva_id = y.id),
    'staff',             (select count(*) from public.users u where u.yeshiva_id = y.id and coalesce((u.data->>'active')::boolean, true)),
    'lastTicketAt',      (select max(created_at) from public.tickets t where t.yeshiva_id = y.id))
$$;

create or replace function public._user_view(u public.users) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'id', u.id, 'yeshivaId', u.yeshiva_id, 'name', u.data->>'name', 'role', u.data->>'role',
    'specialty', coalesce(u.data->>'specialty',''),
    'active', coalesce((u.data->>'active')::boolean, true))
$$;

-- סשן צוות: חייב להיות משתמש פעיל בישיבה פעילה
create or replace function public._session_user(p_token text) returns public.users
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'unauthorized'; end if;
  select us.* into u
    from public.staff_sessions s
    join public.users us on us.id = s.user_id
    join public.yeshivas y on y.id = us.yeshiva_id
   where s.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and s.expires_at > now()
     and coalesce((us.data->>'active')::boolean, true)
     and y.active;
  if not found then raise exception 'unauthorized'; end if;
  return u;
end $$;

create or replace function public._platform_session(p_token text) returns public.platform_operators
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'unauthorized'; end if;
  select po.* into o
    from public.platform_sessions s
    join public.platform_operators po on po.id = s.operator_id
   where s.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and s.expires_at > now() and po.active;
  if not found then raise exception 'unauthorized'; end if;
  return o;
end $$;

-- ---------- ציבורי: פרטי ישיבה ומבנים ----------
create or replace function public.get_yeshiva(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare y public.yeshivas;
begin
  select * into y from public.yeshivas where id = lower(coalesce(p_slug, '')) and active;
  if not found then raise exception 'yeshiva_not_found'; end if;
  return public._yeshiva_public(y);
end $$;

create or replace function public.get_buildings(p_yeshiva text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare yid text := lower(coalesce(p_yeshiva, ''));
begin
  if not exists (select 1 from public.yeshivas where id = yid and active) then raise exception 'yeshiva_not_found'; end if;
  return coalesce((select jsonb_agg(b.data || jsonb_build_object('id', b.id) order by b.id)
                     from public.buildings b where b.yeshiva_id = yid), '[]'::jsonb);
end $$;

-- ---------- ציבורי: דיווח ----------
create or replace function public.submit_ticket(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  yid text := lower(coalesce(p->>'yeshivaId', ''));
  b public.buildings; bd jsonb; apt jsonb;
  b_id text := p->>'buildingId'; apt_id text := nullif(p->>'apartmentId','');
  space text := trim(coalesce(p->>'space',''));
  cat text := p->>'categoryId'; urg text := coalesce(p->>'urgency','medium');
  descr text := trim(coalesce(p->>'description',''));
  rname text := trim(coalesce(p->>'reporterName',''));
  rphone text := trim(coalesce(p->>'reporterPhone',''));
  pnorm text; loc text; apt_name text := ''; ok_space boolean := false;
  t public.tickets; new_id text;
begin
  if not exists (select 1 from public.yeshivas where id = yid and active) then raise exception 'yeshiva_not_found'; end if;
  if cat not in ('electricity','plumbing','building','food_cleaning','other') then raise exception 'invalid_category'; end if;
  if urg not in ('high','medium','low') then raise exception 'invalid_urgency'; end if;
  if length(descr) < 3 or length(descr) > 1000 then raise exception 'invalid_description'; end if;
  if length(rname) < 2 or length(rname) > 60 then raise exception 'invalid_name'; end if;
  pnorm := public._norm_phone(rphone);
  if length(pnorm) < 9 or length(pnorm) > 11 then raise exception 'invalid_phone'; end if;

  select * into b from public.buildings where yeshiva_id = yid and id = b_id;
  if not found or coalesce((b.data->>'active')::boolean, true) = false then raise exception 'invalid_location'; end if;
  bd := b.data;

  if bd->>'type' = 'main_building' then
    ok_space := exists (select 1 from jsonb_array_elements_text(coalesce(bd->'spaces','[]'::jsonb)) s where s = space);
    loc := (bd->>'name') || ' — ' || space;
    apt_id := null;
  else
    if apt_id = 'stairwell' then
      if coalesce((bd->>'hasStairwell')::boolean, true) = false then raise exception 'invalid_location'; end if;
      ok_space := (space = 'חדר מדרגות'); apt_name := 'חדר מדרגות';
    else
      select a into apt from jsonb_array_elements(coalesce(bd->'apartments','[]'::jsonb)) a
       where a->>'id' = apt_id and coalesce((a->>'active')::boolean, true) limit 1;
      if apt is null then raise exception 'invalid_location'; end if;
      apt_name := apt->>'name';
      ok_space := exists (select 1 from jsonb_array_elements_text(coalesce(apt->'spaces','[]'::jsonb)) s where s = space);
    end if;
    loc := (bd->>'name') || ' — ' || apt_name || ' — ' || space;
  end if;
  if not ok_space then raise exception 'invalid_location'; end if;

  delete from public.report_log where at < now() - interval '1 day';
  if (select count(*) from public.report_log
       where yeshiva_id = yid and phone_norm = pnorm and at > now() - interval '10 minutes') >= 5 then
    raise exception 'rate_limited';
  end if;
  insert into public.report_log (yeshiva_id, phone_norm) values (yid, pnorm);

  new_id := 't-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4);
  insert into public.tickets (id, yeshiva_id, data) values (new_id, yid, jsonb_build_object(
    'buildingId', b_id, 'buildingName', bd->>'name',
    'apartmentId', apt_id, 'apartmentName', apt_name,
    'space', space, 'locationSummary', loc,
    'categoryId', cat, 'categoryLabel', left(coalesce(p->>'categoryLabel', cat), 60),
    'subIssue', left(coalesce(nullif(p->>'subIssue',''), 'כללי'), 80),
    'description', descr, 'urgency', urg,
    'reporterName', rname, 'reporterPhone', rphone,
    'status', 'open', 'replies', '[]'::jsonb))
  returning * into t;
  return public._ticket_public(t);
end $$;

create or replace function public.my_tickets(p_yeshiva text, p_phone text, p_ids text[] default '{}') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare yid text := lower(coalesce(p_yeshiva, '')); pn text := public._norm_phone(p_phone); res jsonb;
begin
  if not exists (select 1 from public.yeshivas where id = yid and active) then raise exception 'yeshiva_not_found'; end if;
  if length(pn) < 9 and coalesce(array_length(p_ids,1),0) = 0 then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(public._ticket_public(t) order by t.created_at desc), '[]'::jsonb) into res
    from (select * from public.tickets t
           where t.yeshiva_id = yid
             and ((length(pn) >= 9 and public._norm_phone(t.data->>'reporterPhone') = pn)
                  or t.id = any(coalesce(p_ids,'{}')))
           order by created_at desc limit 100) t;
  return res;
end $$;

-- ---------- התחברות צוות (לפי ישיבה) ----------
create or replace function public.staff_login(p_yeshiva text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare yid text := lower(coalesce(p_yeshiva, '')); u public.users; tok text; pin text := trim(coalesce(p_pin,''));
begin
  delete from public.login_failures where at < now() - interval '1 hour';
  delete from public.staff_sessions where expires_at < now();
  if not exists (select 1 from public.yeshivas where id = yid and active) then raise exception 'yeshiva_not_found'; end if;
  if (select count(*) from public.login_failures where yeshiva_id = yid and at > now() - interval '10 minutes') >= 8 then
    raise exception 'too_many_attempts';
  end if;

  select * into u from public.users
   where yeshiva_id = yid and pin_hash is not null
     and coalesce((data->>'active')::boolean, true)
     and pin_hash = extensions.crypt(pin, pin_hash)
   limit 1;
  if not found then
    -- מחזירים תשובה רגילה (לא שגיאה): שגיאה הייתה מבטלת גם את רישום הכישלון
    insert into public.login_failures (yeshiva_id) values (yid);
    return jsonb_build_object('error', 'invalid_pin');
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (token_hash, user_id, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), u.id, now() + interval '12 hours');
  return jsonb_build_object('token', tok, 'user', public._user_view(u));
end $$;

-- ---------- קריאות (צוות) ----------
create or replace function public.staff_list_tickets(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  return (select coalesce(jsonb_agg(public._ticket_full(t) order by t.created_at desc), '[]'::jsonb)
            from public.tickets t where t.yeshiva_id = u.yeshiva_id);
end $$;

create or replace function public.staff_update_ticket(
  p_token text, p_id text, p_status text default null, p_reply text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; t public.tickets; reply text := trim(coalesce(p_reply,'')); st text; replies jsonb;
begin
  u := public._session_user(p_token);
  select * into t from public.tickets where id = p_id and yeshiva_id = u.yeshiva_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_status is not null and p_status not in ('open','in_progress','resolved') then raise exception 'invalid_status'; end if;
  if length(reply) > 1000 then raise exception 'invalid_reply'; end if;

  st := coalesce(p_status, t.data->>'status');
  replies := coalesce(t.data->'replies', '[]'::jsonb);
  if reply <> '' then
    replies := replies || jsonb_build_array(jsonb_build_object(
      'id', 'r-' || (extract(epoch from clock_timestamp()) * 1000)::bigint,
      'author', u.data->>'name', 'text', reply, 'sentAt', now()));
    if p_status is null and st = 'open' then st := 'in_progress'; end if;
  end if;

  update public.tickets
     set data = data || jsonb_build_object('status', st, 'replies', replies,
                                           'updatedAt', now(), 'handledBy', u.data->>'name')
   where id = p_id and yeshiva_id = u.yeshiva_id returning * into t;
  return public._ticket_full(t);
end $$;

create or replace function public.admin_delete_ticket(p_token text, p_id text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._require_admin(p_token);
  delete from public.tickets where id = p_id and yeshiva_id = u.yeshiva_id;
  if not found then raise exception 'not_found'; end if;
  perform public._audit(u.yeshiva_id, u.data->>'name', 'ticket_deleted', jsonb_build_object('ticketId', p_id));
end $$;

-- ---------- מבנים (מנהל ישיבה) ----------
create or replace function public.admin_save_buildings(p_token text, p_buildings jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; b jsonb; a jsonb; seen_b text[] := '{}'; seen_a text[]; s text;
begin
  u := public._require_admin(p_token);
  if jsonb_typeof(p_buildings) <> 'array' or jsonb_array_length(p_buildings) = 0 then raise exception 'invalid_buildings'; end if;

  for b in select * from jsonb_array_elements(p_buildings) loop
    if coalesce(b->>'id','') = '' or coalesce(trim(b->>'name'),'') = '' then raise exception 'invalid_buildings'; end if;
    if (b->>'id') = any(seen_b) then raise exception 'duplicate_id'; end if;
    seen_b := seen_b || (b->>'id');
    if b->>'type' not in ('main_building','dorm_entrance') then raise exception 'invalid_buildings'; end if;

    if b->>'type' = 'dorm_entrance' then
      seen_a := '{}';
      for a in select * from jsonb_array_elements(coalesce(b->'apartments','[]'::jsonb)) loop
        if coalesce(a->>'id','') = '' or coalesce(trim(a->>'name'),'') = '' then raise exception 'invalid_buildings'; end if;
        if (a->>'id') = any(seen_a) or (a->>'id') = 'stairwell' then raise exception 'duplicate_id'; end if;
        seen_a := seen_a || (a->>'id');
        for s in select jsonb_array_elements_text(coalesce(a->'spaces','[]'::jsonb)) loop
          if trim(s) = '' then raise exception 'invalid_buildings'; end if;
        end loop;
      end loop;
    end if;
  end loop;

  insert into public.buildings (yeshiva_id, id, data)
  select u.yeshiva_id, x->>'id', x from jsonb_array_elements(p_buildings) x
  on conflict (yeshiva_id, id) do update set data = excluded.data;

  perform public._audit(u.yeshiva_id, u.data->>'name', 'buildings_saved', jsonb_build_object('count', jsonb_array_length(p_buildings)));
  return (select jsonb_agg(data || jsonb_build_object('id', id) order by id) from public.buildings where yeshiva_id = u.yeshiva_id);
end $$;

-- ---------- משתמשים (מנהל ישיבה) ----------
create or replace function public.admin_list_users(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._require_admin(p_token);
  return (select coalesce(jsonb_agg(public._user_view(x) order by x.data->>'name'), '[]'::jsonb)
            from public.users x where x.yeshiva_id = u.yeshiva_id);
end $$;

create or replace function public.admin_save_user(p_token text, p_user jsonb, p_pin text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.users; u public.users; uid text := nullif(p_user->>'id','');
  nm text := trim(coalesce(p_user->>'name','')); rl text := coalesce(p_user->>'role','staff');
  act boolean := coalesce((p_user->>'active')::boolean, true);
  pin text := nullif(trim(coalesce(p_pin,'')), '');
  clash boolean; admins_left int;
begin
  me := public._require_admin(p_token);
  if length(nm) < 2 or length(nm) > 60 then raise exception 'invalid_name'; end if;
  if rl not in ('admin','staff') then raise exception 'invalid_role'; end if;
  if pin is not null then
    if pin !~ '^[0-9]{6,12}$' then raise exception 'invalid_pin_format'; end if;
    select exists (select 1 from public.users x
                    where x.yeshiva_id = me.yeshiva_id and x.pin_hash is not null and x.id is distinct from uid
                      and x.pin_hash = extensions.crypt(pin, x.pin_hash)) into clash;
    if clash then raise exception 'pin_in_use'; end if;
  end if;

  if uid is null then
    if pin is null then raise exception 'invalid_pin_format'; end if;
    uid := 'u-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4);
    insert into public.users (id, yeshiva_id, data, pin_hash)
    values (uid, me.yeshiva_id,
            jsonb_build_object('name', nm, 'role', rl, 'active', act,
                               'specialty', left(trim(coalesce(p_user->>'specialty','')), 60)),
            extensions.crypt(pin, extensions.gen_salt('bf', 10)))
    returning * into u;
    perform public._audit(me.yeshiva_id, me.data->>'name', 'user_created', jsonb_build_object('userId', uid, 'role', rl));
    return public._user_view(u);
  end if;

  select * into u from public.users where id = uid and yeshiva_id = me.yeshiva_id for update;
  if not found then raise exception 'not_found'; end if;
  if uid = me.id and (rl <> 'admin' or act = false) then raise exception 'cannot_demote_self'; end if;

  update public.users
     set data = data || jsonb_build_object('name', nm, 'role', rl, 'active', act,
                                           'specialty', left(trim(coalesce(p_user->>'specialty','')), 60)),
         pin_hash = case when pin is null then pin_hash else extensions.crypt(pin, extensions.gen_salt('bf', 10)) end
   where id = uid and yeshiva_id = me.yeshiva_id returning * into u;

  select count(*) into admins_left from public.users
   where yeshiva_id = me.yeshiva_id and data->>'role' = 'admin'
     and coalesce((data->>'active')::boolean, true) and pin_hash is not null;
  if admins_left < 1 then raise exception 'last_admin'; end if;

  if pin is not null or act = false then
    delete from public.staff_sessions where user_id = uid;
  end if;
  perform public._audit(me.yeshiva_id, me.data->>'name',
                        case when pin is not null then 'user_updated_pin_reset' else 'user_updated' end,
                        jsonb_build_object('userId', uid, 'role', rl, 'active', act));
  return public._user_view(u);
end $$;

-- ---------- מיתוג: מנהל ישיבה עורך לוגו וצבעים (לא שם / כתובת / סטטוס) ----------
create or replace function public.admin_save_brand(p_token text, p_brand jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare me public.users; y public.yeshivas; newlogo text; has_logo boolean := p_brand ? 'logo';
begin
  me := public._require_admin(p_token);
  select * into y from public.yeshivas where id = me.yeshiva_id for update;
  if has_logo and jsonb_typeof(p_brand->'logo') = 'string' then
    newlogo := p_brand->>'logo';
    if not public._valid_logo(newlogo) then raise exception 'invalid_logo'; end if;
  end if;
  if p_brand ? 'primaryColor' and not public._valid_color(p_brand->>'primaryColor') then raise exception 'invalid_color'; end if;
  if p_brand ? 'accentColor'  and not public._valid_color(p_brand->>'accentColor')  then raise exception 'invalid_color'; end if;

  update public.yeshivas
     set logo = case when has_logo then newlogo else logo end,
         primary_color = coalesce(p_brand->>'primaryColor', primary_color),
         accent_color  = coalesce(p_brand->>'accentColor', accent_color)
   where id = y.id returning * into y;
  perform public._audit(y.id, me.data->>'name', 'brand_saved', '{}'::jsonb);
  return public._yeshiva_public(y);
end $$;

-- ---------- מפעיל המערכת ----------
create or replace function public.platform_login(p_email text, p_password text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; tok text; ok boolean := false;
begin
  delete from public.platform_login_failures where at < now() - interval '1 hour';
  delete from public.platform_sessions where expires_at < now();
  if (select count(*) from public.platform_login_failures where at > now() - interval '10 minutes') >= 8 then
    raise exception 'too_many_attempts';
  end if;

  select * into o from public.platform_operators where lower(email) = lower(trim(coalesce(p_email,''))) and active;
  if found then
    ok := o.pw_hash = extensions.crypt(coalesce(p_password,''), o.pw_hash);
  else
    perform extensions.crypt(coalesce(p_password,''), '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234');  -- אותו זמן ריצה גם כשהמשתמש לא קיים
  end if;
  if not ok then
    insert into public.platform_login_failures default values;
    return jsonb_build_object('error', 'invalid_login');
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.platform_sessions (token_hash, operator_id, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), o.id, now() + interval '8 hours');
  perform public._audit(null, o.email, 'platform_login', '{}'::jsonb);
  return jsonb_build_object('token', tok, 'operator', jsonb_build_object('id', o.id, 'name', o.name, 'email', o.email));
end $$;

create or replace function public.platform_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  o := public._platform_session(p_token);
  return jsonb_build_object('id', o.id, 'name', o.name, 'email', o.email);
end $$;

create or replace function public.platform_logout(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from public.platform_sessions where token_hash = encode(extensions.digest(coalesce(p_token,''), 'sha256'), 'hex');
$$;

create or replace function public.platform_list_yeshivas(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._platform_session(p_token);
  return (select coalesce(jsonb_agg(public._yeshiva_stats(y) order by y.created_at, y.id), '[]'::jsonb) from public.yeshivas y);
end $$;

create or replace function public.platform_save_yeshiva(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  o public.platform_operators; y public.yeshivas;
  sid text := lower(trim(coalesce(p->>'id','')));
  nm text := trim(coalesce(p->>'name',''));
  has_logo boolean := p ? 'logo'; newlogo text;
  pc text; ac text; creating boolean;
  adm_name text; adm_pin text; adm_id text;
begin
  o := public._platform_session(p_token);
  if not public._valid_slug(sid) then raise exception 'invalid_slug'; end if;
  if length(nm) < 2 or length(nm) > 60 then raise exception 'invalid_name'; end if;
  if has_logo and jsonb_typeof(p->'logo') = 'string' then
    newlogo := p->>'logo';
    if not public._valid_logo(newlogo) then raise exception 'invalid_logo'; end if;
  end if;
  if p ? 'primaryColor' and not public._valid_color(p->>'primaryColor') then raise exception 'invalid_color'; end if;
  if p ? 'accentColor'  and not public._valid_color(p->>'accentColor')  then raise exception 'invalid_color'; end if;

  select * into y from public.yeshivas where id = sid for update;
  creating := not found;

  if creating then
    adm_name := trim(coalesce(p->>'adminName',''));
    adm_pin  := trim(coalesce(p->>'adminPin',''));
    if length(adm_name) < 2 or length(adm_name) > 60 then raise exception 'invalid_name'; end if;
    if adm_pin !~ '^[0-9]{6,12}$' then raise exception 'invalid_pin_format'; end if;

    pc := coalesce(p->>'primaryColor', '#1b2d52'); ac := coalesce(p->>'accentColor', '#d98a0b');
    insert into public.yeshivas (id, name, active, logo, primary_color, accent_color)
    values (sid, nm, coalesce((p->>'active')::boolean, true), newlogo, pc, ac) returning * into y;

    insert into public.buildings (yeshiva_id, id, data) values (sid, 'main-building', jsonb_build_object(
      'id','main-building','name','בניין ראשי','type','main_building','active',true,
      'spaces', jsonb_build_array('כניסה ראשית','בית מדרש','חדר אוכל','שירותים')));

    adm_id := 'u-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4);
    insert into public.users (id, yeshiva_id, data, pin_hash)
    values (adm_id, sid, jsonb_build_object('name', adm_name, 'role', 'admin', 'active', true, 'specialty', 'ניהול מלא'),
            extensions.crypt(adm_pin, extensions.gen_salt('bf', 10)));
    perform public._audit(sid, o.email, 'yeshiva_created', jsonb_build_object('name', nm));
  else
    update public.yeshivas
       set name = nm,
           active = coalesce((p->>'active')::boolean, active),
           logo = case when has_logo then newlogo else logo end,
           primary_color = coalesce(p->>'primaryColor', primary_color),
           accent_color  = coalesce(p->>'accentColor', accent_color)
     where id = sid returning * into y;
    if y.active = false then
      delete from public.staff_sessions where user_id in (select id from public.users where yeshiva_id = sid);
    end if;
    perform public._audit(sid, o.email, 'yeshiva_updated', jsonb_build_object('name', nm, 'active', y.active));
  end if;
  return public._yeshiva_stats(y);
end $$;

create or replace function public.platform_list_admins(p_token text, p_yeshiva text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._platform_session(p_token);
  return (select coalesce(jsonb_agg(public._user_view(u) order by u.data->>'name'), '[]'::jsonb)
            from public.users u where u.yeshiva_id = lower(coalesce(p_yeshiva,'')) and u.data->>'role' = 'admin');
end $$;

create or replace function public.platform_reset_admin_pin(p_token text, p_yeshiva text, p_user_id text, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; yid text := lower(coalesce(p_yeshiva,'')); pin text := trim(coalesce(p_pin,'')); clash boolean;
begin
  o := public._platform_session(p_token);
  if pin !~ '^[0-9]{6,12}$' then raise exception 'invalid_pin_format'; end if;
  if not exists (select 1 from public.users where id = p_user_id and yeshiva_id = yid and data->>'role' = 'admin') then
    raise exception 'not_found';
  end if;
  select exists (select 1 from public.users x
                  where x.yeshiva_id = yid and x.pin_hash is not null and x.id <> p_user_id
                    and x.pin_hash = extensions.crypt(pin, x.pin_hash)) into clash;
  if clash then raise exception 'pin_in_use'; end if;
  update public.users set pin_hash = extensions.crypt(pin, extensions.gen_salt('bf', 10)) where id = p_user_id;
  delete from public.staff_sessions where user_id = p_user_id;
  perform public._audit(yid, o.email, 'admin_pin_reset', jsonb_build_object('userId', p_user_id));
end $$;

create or replace function public.platform_audit(p_token text, p_limit int default 100) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._platform_session(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'yeshivaId', a.yeshiva_id, 'actor', a.actor,
                                                       'action', a.action, 'detail', a.detail) order by a.at desc, a.id desc), '[]'::jsonb)
            from (select * from public.audit_log order by at desc, id desc limit least(greatest(coalesce(p_limit,100),1),500)) a);
end $$;

-- ---------- הרשאות הרצה ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.get_yeshiva(text), public.get_buildings(text),
  public.submit_ticket(jsonb), public.my_tickets(text, text, text[]),
  public.staff_login(text, text), public.staff_me(text), public.staff_logout(text),
  public.staff_list_tickets(text), public.staff_update_ticket(text, text, text, text),
  public.admin_delete_ticket(text, text), public.admin_save_buildings(text, jsonb),
  public.admin_list_users(text), public.admin_save_user(text, jsonb, text),
  public.admin_save_brand(text, jsonb),
  public.platform_login(text, text), public.platform_me(text), public.platform_logout(text),
  public.platform_list_yeshivas(text), public.platform_save_yeshiva(text, jsonb),
  public.platform_list_admins(text, text), public.platform_reset_admin_pin(text, text, text, text),
  public.platform_audit(text, int)
to anon, authenticated;

-- =====================================================================
-- יצירת מפעיל ראשון (פעם אחת, ידנית). סיסמה: 12 תווים ומעלה, ארוכה ולא צפויה.
-- ערוך את שלושת הערכים ואז הרץ:
--
--   insert into public.platform_operators (id, email, name, pw_hash) values (
--     'op-1', 'you@example.com', 'השם שלך',
--     extensions.crypt('סיסמה-ארוכה-ומיוחדת-כאן', extensions.gen_salt('bf', 12)));
-- =====================================================================
