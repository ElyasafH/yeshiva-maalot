-- =====================================================================
-- 005: הקשחת זמינות. הגנות שלא יכולות לשמש להשבתת שירות לארגונים לגיטימיים.
--  * נעילות כניסה לפי כתובת לקוח, לא לפי כל הישיבה / כל המערכת
--  * בקשות הצטרפות: בלי חסימה כללית. חשודות נכנסות לתיבת הסגר ולא נזרקות
--  * דיווחים: מגבלה לפי כתובת (נדיבה, רשת משותפת), ומכסת תמונות לישיבה + מחיקת תמונות ישנות
--  * לוח בריאות למפעיל (גודל מסד, תמונות, זיהוי כתובת לקוח)
-- דורש 001-004. בטוח להרצה חוזרת.
-- =====================================================================

alter table public.login_failures          add column if not exists ip_key text;
alter table public.platform_login_failures add column if not exists ip_key text;
alter table public.report_log              add column if not exists ip_key text;
alter table public.yeshiva_requests        add column if not exists ip_key text;
create index if not exists login_failures_ip_idx on public.login_failures (yeshiva_id, ip_key, at);
create index if not exists report_log_ip_idx on public.report_log (yeshiva_id, ip_key, at);
create index if not exists yeshiva_requests_ip_idx on public.yeshiva_requests (ip_key, created_at);

alter table public.yeshiva_requests drop constraint if exists yeshiva_requests_status_check;
alter table public.yeshiva_requests add constraint yeshiva_requests_status_check
  check (status in ('new','handled','dismissed','spam'));

-- מזהה לקוח מוצפן (לא כתובת גולמית). אם הכותרות לא זמינות מחזיר null, וההגבלות לפי כתובת מדולגות (לא חוסמים את כולם).
create or replace function public._client_key() returns text
language plpgsql stable set search_path = public, extensions as $$
declare h jsonb; ip text;
begin
  begin h := current_setting('request.headers', true)::jsonb; exception when others then h := null; end;
  if h is null then return null; end if;
  ip := trim(coalesce(nullif(h->>'cf-connecting-ip',''), nullif(h->>'x-real-ip',''),
                      split_part(coalesce(h->>'x-forwarded-for',''), ',', 1), ''));
  if ip = '' then return null; end if;
  return substr(encode(extensions.digest('bedek:' || ip, 'sha256'), 'hex'), 1, 20);
end $$;

create or replace function public._platform_locked() returns boolean
language plpgsql stable set search_path = public, extensions as $$
declare k text := public._client_key();
begin
  if k is not null and (select count(*) from public.platform_login_failures
                         where ip_key = k and at > now() - interval '10 minutes') >= 8 then return true; end if;
  return (select count(*) from public.platform_login_failures where at > now() - interval '10 minutes')
         >= case when k is null then 20 else 100 end;
end $$;

-- ---------- כניסת צוות ----------
create or replace function public.staff_login(p_yeshiva text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare yid text := lower(coalesce(p_yeshiva, '')); u public.users; tok text; pin text := trim(coalesce(p_pin,'')); ck text := public._client_key(); thr int;
begin
  delete from public.login_failures where at < now() - interval '1 hour';
  delete from public.staff_sessions where expires_at < now();
  if not exists (select 1 from public.yeshivas where id = yid and active) then raise exception 'yeshiva_not_found'; end if;
  -- הגבלה לפי כתובת לקוח (לא נועלת ישיבה שלמה בגלל תוקף מבחוץ) + רף רחב לכל הישיבה נגד ניחוש מבוזר
  if ck is not null and (select count(*) from public.login_failures
        where yeshiva_id = yid and ip_key = ck and at > now() - interval '10 minutes') >= 8 then
    raise exception 'too_many_attempts';
  end if;
  thr := case when ck is null then 30 else 60 end;
  if (select count(*) from public.login_failures where yeshiva_id = yid and at > now() - interval '10 minutes') >= thr then
    raise exception 'too_many_attempts';
  end if;

  select * into u from public.users
   where yeshiva_id = yid and pin_hash is not null
     and coalesce((data->>'active')::boolean, true)
     and pin_hash = extensions.crypt(pin, pin_hash)
   limit 1;
  if not found then
    -- מחזירים תשובה רגילה (לא שגיאה): שגיאה הייתה מבטלת גם את רישום הכישלון
    insert into public.login_failures (yeshiva_id, ip_key) values (yid, ck);
    return jsonb_build_object('error', 'invalid_pin');
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.staff_sessions (token_hash, user_id, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), u.id, now() + interval '12 hours');
  return jsonb_build_object('token', tok, 'user', public._user_view(u));
end $$;

-- ---------- מפעיל ----------
create or replace function public.platform_login(p_email text, p_password text, p_code text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; tok text; ok boolean := false; stp bigint;
begin
  delete from public.platform_login_failures where at < now() - interval '1 hour';
  delete from public.platform_sessions where expires_at < now();
  if public._platform_locked() then
    raise exception 'too_many_attempts';
  end if;

  select * into o from public.platform_operators where lower(email) = lower(trim(coalesce(p_email,''))) and active;
  if found then
    ok := o.pw_hash = extensions.crypt(coalesce(p_password,''), o.pw_hash);
  else
    perform extensions.crypt(coalesce(p_password,''), '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234');
  end if;
  if not ok then
    insert into public.platform_login_failures (ip_key) values (public._client_key());
    return jsonb_build_object('error', 'invalid_login');
  end if;

  if o.totp_secret is not null then
    if nullif(trim(coalesce(p_code,'')), '') is null then
      return jsonb_build_object('needCode', true);
    end if;
    stp := public._totp_check(o.totp_secret, trim(p_code), o.totp_last_step);
    if stp is null then
      insert into public.platform_login_failures (ip_key) values (public._client_key());
      return jsonb_build_object('error', 'invalid_code');
    end if;
    update public.platform_operators set totp_last_step = stp where id = o.id;
  end if;

  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.platform_sessions (token_hash, operator_id, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), o.id, now() + interval '8 hours');
  perform public._audit(null, o.email, 'platform_login', '{}'::jsonb);
  return jsonb_build_object('token', tok, 'operator', jsonb_build_object(
    'id', o.id, 'name', o.name, 'email', o.email, 'totpEnabled', o.totp_secret is not null));
end $$;

create or replace function public.platform_totp_confirm(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; stp bigint;
begin
  o := public._platform_session(p_token);
  if public._platform_locked() then
    raise exception 'too_many_attempts';
  end if;
  if o.totp_pending is null then raise exception 'not_found'; end if;
  stp := public._totp_check(o.totp_pending, trim(coalesce(p_code,'')), 0);
  if stp is null then
    insert into public.platform_login_failures (ip_key) values (public._client_key());
    return jsonb_build_object('error', 'invalid_code');
  end if;
  update public.platform_operators set totp_secret = totp_pending, totp_pending = null, totp_last_step = stp where id = o.id;
  perform public._audit(null, o.email, 'totp_enabled', '{}'::jsonb);
  return jsonb_build_object('totpEnabled', true);
end $$;

create or replace function public.platform_totp_disable(p_token text, p_password text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; stp bigint;
begin
  o := public._platform_session(p_token);
  if public._platform_locked() then
    raise exception 'too_many_attempts';
  end if;
  if o.totp_secret is null then return jsonb_build_object('totpEnabled', false); end if;
  stp := public._totp_check(o.totp_secret, trim(coalesce(p_code,'')), o.totp_last_step);
  if o.pw_hash <> extensions.crypt(coalesce(p_password,''), o.pw_hash) or stp is null then
    insert into public.platform_login_failures (ip_key) values (public._client_key());
    return jsonb_build_object('error', 'invalid_code');
  end if;
  update public.platform_operators set totp_secret = null, totp_pending = null, totp_last_step = null where id = o.id;
  perform public._audit(null, o.email, 'totp_disabled', '{}'::jsonb);
  return jsonb_build_object('totpEnabled', false);
end $$;

-- ---------- דיווח ----------
create or replace function public.submit_ticket(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  yid text := lower(coalesce(p->>'yeshivaId', ''));
  y public.yeshivas;
  b public.buildings; bd jsonb; apt jsonb;
  b_id text := p->>'buildingId'; apt_id text := nullif(p->>'apartmentId','');
  space text := trim(coalesce(p->>'space',''));
  cat text := p->>'categoryId'; urg text := coalesce(p->>'urgency','medium');
  descr text := trim(coalesce(p->>'description',''));
  rname text := trim(coalesce(p->>'reporterName',''));
  rphone text := trim(coalesce(p->>'reporterPhone',''));
  photo text := nullif(p->>'photo','');
  hazard boolean := coalesce(p->>'hazard','') = 'true';
  pnorm text; loc text; apt_name text := ''; ok_space boolean := false;
  t public.tickets; new_id text; ck text := public._client_key();
begin
  select * into y from public.yeshivas where id = yid and active;
  if not found then raise exception 'yeshiva_not_found'; end if;
  if cat not in ('electricity','plumbing','building','food_cleaning','other') then raise exception 'invalid_category'; end if;
  if urg not in ('high','medium','low') then raise exception 'invalid_urgency'; end if;
  if length(descr) < 3 or length(descr) > 1000 then raise exception 'invalid_description'; end if;
  if length(rname) < 2 or length(rname) > 60 then raise exception 'invalid_name'; end if;
  pnorm := public._norm_phone(rphone);
  if length(pnorm) < 9 or length(pnorm) > 11 then raise exception 'invalid_phone'; end if;
  if photo is not null then
    if coalesce((y.features->>'photos')::boolean, false) = false then raise exception 'photos_disabled'; end if;
    if length(photo) > 420000 or photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then
      raise exception 'invalid_photo';
    end if;
  end if;

  if photo is not null and (select count(*) from public.ticket_photos where yeshiva_id = yid) >= 1500 then
    photo := null; -- המכסה מלאה: הדיווח עצמו נשמר, בלי התמונה
  end if;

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
  -- לפי כתובת: נדיב כי כל הישיבה יושבת מאחורי אותה רשת Wi-Fi
  if ck is not null and (select count(*) from public.report_log
       where yeshiva_id = yid and ip_key = ck and at > now() - interval '1 hour') >= 80 then
    raise exception 'rate_limited';
  end if;
  insert into public.report_log (yeshiva_id, phone_norm, ip_key) values (yid, pnorm, ck);

  new_id := public._new_ticket_id();
  insert into public.tickets (id, yeshiva_id, data) values (new_id, yid, jsonb_build_object(
    'buildingId', b_id, 'buildingName', bd->>'name',
    'apartmentId', apt_id, 'apartmentName', apt_name,
    'space', space, 'locationSummary', loc,
    'categoryId', cat, 'categoryLabel', left(coalesce(p->>'categoryLabel', cat), 60),
    'subIssue', left(coalesce(nullif(p->>'subIssue',''), 'כללי'), 80),
    'description', descr, 'urgency', case when hazard then 'high' else urg end,
    'hazard', hazard, 'hasPhoto', photo is not null, 'source', 'report',
    'reporterName', rname, 'reporterPhone', rphone,
    'status', 'open', 'replies', '[]'::jsonb, 'history', '[]'::jsonb))
  returning * into t;
  if photo is not null then
    insert into public.ticket_photos (ticket_id, yeshiva_id, photo) values (new_id, yid, photo);
  end if;
  return public._ticket_public(t);
end $$;

create or replace function public.staff_list_tickets(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  perform public._materialize_tasks(u.yeshiva_id);
  -- שמירת תמונות: תמונות של קריאות שנסגרו לפני יותר מ-60 יום נמחקות (חוסכות מקום במסד)
  if random() < 0.2 then
    with gone as (
      delete from public.ticket_photos p using public.tickets t
       where p.ticket_id = t.id and t.yeshiva_id = u.yeshiva_id and t.data->>'status' = 'resolved'
         and (t.data->>'resolvedAt')::timestamptz < now() - interval '60 days'
      returning p.ticket_id)
    update public.tickets set data = data || '{"hasPhoto":false}'::jsonb where id in (select ticket_id from gone);
  end if;
  return (select coalesce(jsonb_agg(public._ticket_full(t) order by t.created_at desc), '[]'::jsonb)
            from (select * from public.tickets where yeshiva_id = u.yeshiva_id
                   order by created_at desc limit 1500) t);
end $$;

-- ---------- בקשות הצטרפות: הסגר במקום חסימה ----------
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
  elapsed int := case when coalesce(p->>'elapsedMs','') ~ '^\d{1,9}$' then (p->>'elapsedMs')::int else null end;
  ck text := public._client_key();
  st text := 'new';
begin
  if coalesce(p->>'website','') <> '' then return jsonb_build_object('ok', true); end if; -- בוט
  if length(yname) < 2 or length(yname) > 80 then raise exception 'invalid_name'; end if;
  if length(cname) < 2 or length(cname) > 60 then raise exception 'invalid_name'; end if;
  if length(pn) < 9 or length(pn) > 11 then raise exception 'invalid_phone'; end if;
  if email <> '' and (length(email) > 120 or email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'invalid_email'; end if;

  delete from public.yeshiva_requests where status = 'spam' and created_at < now() - interval '30 days';

  -- אותו טלפון שוב: לא שגיאה ולא כפילות. הבקשה כבר אצלנו.
  if exists (select 1 from public.yeshiva_requests
              where created_at > now() - interval '7 days' and status in ('new','spam','handled')
                and public._norm_phone(data->>'phone') = pn) then
    return jsonb_build_object('ok', true);
  end if;

  -- חשד: מילוי מהיר מדי, כתובת עם הרבה בקשות, או גל בקשות חריג. נשמר בהסגר ולא נזרק.
  if (elapsed is not null and elapsed < 2500)
     or (ck is not null and (select count(*) from public.yeshiva_requests
           where ip_key = ck and created_at > now() - interval '1 hour') >= 3)
     or (select count(*) from public.yeshiva_requests where status = 'new' and created_at > now() - interval '1 hour') >= 20 then
    st := 'spam';
  end if;
  if st = 'spam' and (select count(*) from public.yeshiva_requests where status = 'spam') >= 500 then
    return jsonb_build_object('ok', true); -- תקרת הסגר, בלי לפגוע בבקשות רגילות
  end if;

  insert into public.yeshiva_requests (id, status, ip_key, data) values (
    'q-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4), st, ck,
    jsonb_build_object('yeshivaName', yname, 'contactName', cname, 'phone', phone, 'email', email, 'city', city, 'message', msg));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.platform_set_request(p_token text, p_id text, p_status text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  o := public._platform_session(p_token);
  if p_status not in ('new','handled','dismissed','spam') then raise exception 'invalid_status'; end if;
  update public.yeshiva_requests set status = p_status where id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- ---------- בריאות מערכת (מפעיל בלבד) ----------
create or replace function public.platform_health(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  o := public._platform_session(p_token);
  return jsonb_build_object(
    'dbBytes', pg_database_size(current_database()),
    'photos', (select count(*) from public.ticket_photos),
    'photoBytes', coalesce((select sum(length(photo)) from public.ticket_photos), 0),
    'tickets', (select count(*) from public.tickets),
    'spamRequests', (select count(*) from public.yeshiva_requests where status = 'spam'),
    'clientKeyAvailable', public._client_key() is not null);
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
