-- =====================================================================
-- ישיבת מעלות — מערכת תחזוקה: מיגרציית אבטחה (001)
-- להרצה פעם אחת ב-Supabase: SQL Editor -> New query -> Run.
-- בטוח להריץ שוב (idempotent).
--
-- מה זה עושה:
--  * מעביר את קודי ה-PIN ל-hash (bcrypt) ומוחק אותם מהנתונים הגלויים.
--  * נועל את הטבלאות users / tickets / staff_sessions לגמרי מגישה ישירה
--    (RLS ללא policies). הדפדפן לא יכול לקרוא או לכתוב אותן.
--  * buildings נשארת קריאה לכולם (נדרש לטופס), כתיבה — רק דרך פונקציות.
--  * כל הפעולות (דיווח, התחברות, טיפול בקריאות, ניהול) עוברות דרך
--    פונקציות RPC שמאמתות הרשאה ונתונים בצד השרת.
--
-- חשוב: אחרי ההרצה הגרסה הישנה של האתר מפסיקה לעבוד. יש לפרוס את
-- הגרסה החדשה מיד אחרי (עדיף מחוץ לשעות שימוש).
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- טבלאות (נוצרות רק אם אינן קיימות) ----------
create table if not exists public.buildings (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.users     (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.tickets   (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null default '{}'::jsonb
);

-- ודא שעמודות ה-data הן jsonb (לא משנה אם כבר כך)
alter table public.buildings alter column data type jsonb using data::jsonb;
alter table public.users     alter column data type jsonb using data::jsonb;
alter table public.tickets   alter column data type jsonb using data::jsonb;

alter table public.users add column if not exists pin_hash text;

create table if not exists public.staff_sessions (
  token_hash text primary key,
  user_id    text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists staff_sessions_expires_idx on public.staff_sessions (expires_at);

create table if not exists public.login_failures (at timestamptz not null default now());
create index if not exists login_failures_at_idx on public.login_failures (at);

create table if not exists public.report_log (
  at timestamptz not null default now(),
  phone_norm text not null
);
create index if not exists report_log_idx on public.report_log (phone_norm, at);

create index if not exists tickets_created_idx on public.tickets (created_at desc);

-- ---------- הצפנת PIN קיימים (מ-data->>'pin') ----------
update public.users
   set pin_hash = extensions.crypt(trim(data->>'pin'), extensions.gen_salt('bf', 10))
 where pin_hash is null
   and coalesce(trim(data->>'pin'), '') <> '';

update public.users set data = data - 'pin' where data ? 'pin';

-- ---------- RLS ----------
alter table public.buildings      enable row level security;
alter table public.users          enable row level security;
alter table public.tickets        enable row level security;
alter table public.staff_sessions enable row level security;
alter table public.login_failures enable row level security;
alter table public.report_log     enable row level security;

-- מנקים policies ישנות (כולן מתירות גישה רחבה)
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
            where schemaname = 'public'
              and tablename in ('buildings','users','tickets','staff_sessions','login_failures','report_log')
  loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

-- רק buildings קריאה לכולם. כל השאר: אין policy = חסום.
create policy buildings_read on public.buildings for select to anon, authenticated using (true);

revoke all on public.buildings, public.users, public.tickets,
              public.staff_sessions, public.login_failures, public.report_log
  from anon, authenticated;
grant select on public.buildings to anon, authenticated;

-- ---------- זריעת מבנים (רק אם הטבלה ריקה) ----------
insert into public.buildings (id, data)
select 'main-building',
       jsonb_build_object(
         'id','main-building','name','בניין ראשי','type','main_building','active',true,
         'spaces', jsonb_build_array(
           'אקווריום ימין','אקווריום שמאל','בית כנסת תמני','בית מדרש','בית מדרש ישן','חדר אוכל',
           'כיתה 1','כיתה 2','כיתה 3','כניסה ראשית לישיבה','מקווה','נטילת ידיים כהנים',
           'ספריה','עזרת נשים','שירותים'))
where not exists (select 1 from public.buildings);

insert into public.buildings (id, data)
select 'entrance-' || e,
       jsonb_build_object(
         'id','entrance-' || e,'name','פנימייה כניסה ' || e,'type','dorm_entrance',
         'active',true,'hasStairwell',true,
         'apartments',
           (select jsonb_agg(jsonb_build_object(
                     'id','apt-' || ((e-1)*6 + a),'name','דירה ' || ((e-1)*6 + a),'active',true,
                     'spaces', jsonb_build_array('חדר של 2','חדר של 3','חדר של 4',
                       'מקלחת ושירותים (ליד חדר של 4)','מקלחת ושירותים (ליד חדרים 2 ו-3)')) order by a)
              from generate_series(1,6) a))
from generate_series(1,6) e
where not exists (select 1 from public.buildings where id = 'entrance-' || e)
  and (select count(*) from public.buildings) <= 1
  and exists (select 1 from public.buildings where id = 'main-building');

-- ---------- כלי עזר פנימיים ----------
create or replace function public._norm_phone(p text) returns text
language sql immutable as $$
  select case
    when d like '972%' then '0' || substr(d, 4)
    else d
  end
  from (select regexp_replace(coalesce(p,''), '\D', '', 'g') as d) s
$$;

create or replace function public._session_user(p_token text) returns public.users
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'unauthorized'; end if;
  select us.* into u
    from public.staff_sessions s
    join public.users us on us.id = s.user_id
   where s.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and s.expires_at > now()
     and coalesce((us.data->>'active')::boolean, true);
  if not found then raise exception 'unauthorized'; end if;
  return u;
end $$;

create or replace function public._require_admin(p_token text) returns public.users
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  if u.data->>'role' <> 'admin' then raise exception 'forbidden'; end if;
  return u;
end $$;

create or replace function public._user_view(u public.users) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'id', u.id, 'name', u.data->>'name', 'role', u.data->>'role',
    'specialty', coalesce(u.data->>'specialty',''),
    'active', coalesce((u.data->>'active')::boolean, true))
$$;

-- מה שמותר לסטודנט לראות על קריאה (בלי טלפון)
create or replace function public._ticket_public(t public.tickets) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'id', t.id, 'createdAt', t.created_at,
    'locationSummary', t.data->>'locationSummary',
    'categoryLabel', t.data->>'categoryLabel', 'subIssue', t.data->>'subIssue',
    'description', t.data->>'description', 'urgency', t.data->>'urgency',
    'status', t.data->>'status',
    'replies', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', r->>'id', 'author', r->>'author', 'text', r->>'text', 'sentAt', r->>'sentAt'))
                from jsonb_array_elements(coalesce(t.data->'replies','[]'::jsonb)) r), '[]'::jsonb))
$$;

create or replace function public._ticket_full(t public.tickets) returns jsonb
language sql immutable as $$
  select (t.data - 'reporterPhoneNorm') || jsonb_build_object('id', t.id, 'createdAt', t.created_at)
$$;

-- ---------- דיווח (ציבורי) ----------
create or replace function public.submit_ticket(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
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
  if cat not in ('electricity','plumbing','building','food_cleaning','other') then raise exception 'invalid_category'; end if;
  if urg not in ('high','medium','low') then raise exception 'invalid_urgency'; end if;
  if length(descr) < 3 or length(descr) > 1000 then raise exception 'invalid_description'; end if;
  if length(rname) < 2 or length(rname) > 60 then raise exception 'invalid_name'; end if;
  pnorm := public._norm_phone(rphone);
  if length(pnorm) < 9 or length(pnorm) > 11 then raise exception 'invalid_phone'; end if;

  select * into b from public.buildings where id = b_id;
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

  -- הגבלת קצב: עד 5 דיווחים ל-10 דקות לאותו טלפון
  delete from public.report_log where at < now() - interval '1 day';
  if (select count(*) from public.report_log where phone_norm = pnorm and at > now() - interval '10 minutes') >= 5 then
    raise exception 'rate_limited';
  end if;
  insert into public.report_log (phone_norm) values (pnorm);

  new_id := 't-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4);
  insert into public.tickets (id, data) values (new_id, jsonb_build_object(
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

create or replace function public.my_tickets(p_phone text, p_ids text[] default '{}') returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pn text := public._norm_phone(p_phone); res jsonb;
begin
  if length(pn) < 9 and coalesce(array_length(p_ids,1),0) = 0 then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(public._ticket_public(t) order by t.created_at desc), '[]'::jsonb) into res
    from (select * from public.tickets t
           where (length(pn) >= 9 and public._norm_phone(t.data->>'reporterPhone') = pn)
              or t.id = any(coalesce(p_ids,'{}'))
           order by created_at desc limit 100) t;
  return res;
end $$;

-- ---------- התחברות צוות ----------
create or replace function public.staff_login(p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; tok text; pin text := trim(coalesce(p_pin,''));
begin
  delete from public.login_failures where at < now() - interval '1 hour';
  delete from public.staff_sessions where expires_at < now();
  if (select count(*) from public.login_failures where at > now() - interval '10 minutes') >= 8 then
    raise exception 'too_many_attempts';
  end if;

  select * into u from public.users
   where pin_hash is not null
     and coalesce((data->>'active')::boolean, true)
     and pin_hash = extensions.crypt(pin, pin_hash)
   limit 1;
  if not found then
    -- לא זורקים שגיאה כאן: שגיאה מבטלת את ה-transaction וגם את רישום הכישלון,
    -- ואז חסימת הניסיונות לא הייתה עובדת. מחזירים תשובה רגילה עם error.
    insert into public.login_failures default values;
    return jsonb_build_object('error', 'invalid_pin');
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (token_hash, user_id, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), u.id, now() + interval '12 hours');
  return jsonb_build_object('token', tok, 'user', public._user_view(u));
end $$;

create or replace function public.staff_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin return public._user_view(public._session_user(p_token)); end $$;

create or replace function public.staff_logout(p_token text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from public.staff_sessions where token_hash = encode(extensions.digest(coalesce(p_token,''), 'sha256'), 'hex');
$$;

-- ---------- קריאות (צוות) ----------
create or replace function public.staff_list_tickets(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._session_user(p_token);
  return (select coalesce(jsonb_agg(public._ticket_full(t) order by t.created_at desc), '[]'::jsonb) from public.tickets t);
end $$;

create or replace function public.staff_update_ticket(
  p_token text, p_id text, p_status text default null, p_reply text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; t public.tickets; reply text := trim(coalesce(p_reply,'')); st text; replies jsonb;
begin
  u := public._session_user(p_token);
  select * into t from public.tickets where id = p_id for update;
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
   where id = p_id returning * into t;
  return public._ticket_full(t);
end $$;

create or replace function public.admin_delete_ticket(p_token text, p_id text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._require_admin(p_token);
  delete from public.tickets where id = p_id;
end $$;

-- ---------- מבנים (מנהל) ----------
create or replace function public.admin_save_buildings(p_token text, p_buildings jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare b jsonb; a jsonb; seen_b text[] := '{}'; seen_a text[]; s text;
begin
  perform public._require_admin(p_token);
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

  insert into public.buildings (id, data)
  select x->>'id', x from jsonb_array_elements(p_buildings) x
  on conflict (id) do update set data = excluded.data;

  return (select jsonb_agg(data order by id) from public.buildings);
end $$;

-- ---------- משתמשים (מנהל) ----------
create or replace function public.admin_list_users(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public._require_admin(p_token);
  return (select coalesce(jsonb_agg(public._user_view(u) order by u.data->>'name'), '[]'::jsonb) from public.users u);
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
                    where x.pin_hash is not null and x.id is distinct from uid
                      and x.pin_hash = extensions.crypt(pin, x.pin_hash)) into clash;
    if clash then raise exception 'pin_in_use'; end if;
  end if;

  if uid is null then
    if pin is null then raise exception 'invalid_pin_format'; end if;
    uid := 'u-' || (extract(epoch from clock_timestamp()) * 1000)::bigint;
    insert into public.users (id, data, pin_hash)
    values (uid, jsonb_build_object('name', nm, 'role', rl, 'active', act,
                                    'specialty', left(trim(coalesce(p_user->>'specialty','')), 60)),
            extensions.crypt(pin, extensions.gen_salt('bf', 10)))
    returning * into u;
    return public._user_view(u);
  end if;

  select * into u from public.users where id = uid for update;
  if not found then raise exception 'not_found'; end if;
  if uid = me.id and (rl <> 'admin' or act = false) then raise exception 'cannot_demote_self'; end if;

  update public.users
     set data = data || jsonb_build_object('name', nm, 'role', rl, 'active', act,
                                           'specialty', left(trim(coalesce(p_user->>'specialty','')), 60)),
         pin_hash = case when pin is null then pin_hash else extensions.crypt(pin, extensions.gen_salt('bf', 10)) end
   where id = uid returning * into u;

  select count(*) into admins_left from public.users
   where data->>'role' = 'admin' and coalesce((data->>'active')::boolean, true) and pin_hash is not null;
  if admins_left < 1 then raise exception 'last_admin'; end if;

  if pin is not null or act = false then
    delete from public.staff_sessions where user_id = uid;   -- יציאה מכל המכשירים
  end if;
  return public._user_view(u);
end $$;

-- ---------- הרשאות הרצה ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.submit_ticket(jsonb), public.my_tickets(text, text[]),
  public.staff_login(text), public.staff_me(text), public.staff_logout(text),
  public.staff_list_tickets(text), public.staff_update_ticket(text, text, text, text),
  public.admin_delete_ticket(text, text), public.admin_save_buildings(text, jsonb),
  public.admin_list_users(text), public.admin_save_user(text, jsonb, text)
to anon, authenticated;

-- =====================================================================
-- אם אין אף מנהל (מסד חדש) — צור מנהל ראשון ידנית, עם PIN משלך (6+ ספרות):
--
--   insert into public.users (id, data, pin_hash) values (
--     'admin-1',
--     '{"name":"מנהל מערכת","role":"admin","active":true,"specialty":"ניהול מלא"}',
--     extensions.crypt('הכנס-כאן-PIN', extensions.gen_salt('bf', 10)));
-- =====================================================================
