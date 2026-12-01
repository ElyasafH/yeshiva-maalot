-- =====================================================================
-- 003: לוח תחזוקה (מדדים), העברת קריאות, מפגעי בטיחות, משימות חוזרות,
--      זיכרון ארגוני, תמונות (לפי הפעלת מפעיל), משוב בתוך המערכת, אימות דו-שלבי למפעיל.
-- דורש שהרצת קודם את 001 ו-002. בטוח להרצה חוזרת.
-- =====================================================================

-- ---------- טבלאות ----------
create table if not exists public.recurring_tasks (
  id text primary key,
  yeshiva_id text not null references public.yeshivas(id) on delete cascade,
  created_at timestamptz not null default now(),
  data jsonb not null default '{}'::jsonb
);
create index if not exists recurring_tasks_y_idx on public.recurring_tasks (yeshiva_id);

create table if not exists public.ticket_photos (
  ticket_id text primary key references public.tickets(id) on delete cascade,
  yeshiva_id text not null,
  photo text not null
);

alter table public.platform_operators add column if not exists totp_secret text;
alter table public.platform_operators add column if not exists totp_pending text;
alter table public.platform_operators add column if not exists totp_last_step bigint;

alter table public.recurring_tasks enable row level security;
alter table public.ticket_photos   enable row level security;
revoke all on public.recurring_tasks, public.ticket_photos from anon, authenticated, public;

create index if not exists tickets_y_created_idx on public.tickets (yeshiva_id, created_at desc);

-- ---------- עזרים ----------
create or replace function public._il_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Jerusalem')::date $$;

create or replace function public._cat_label(c text) returns text
language sql immutable as $$
  select case c when 'electricity' then 'חשמל ותאורה' when 'plumbing' then 'אינסטלציה'
                when 'building' then 'מבנה' when 'food_cleaning' then 'מזון וניקיון חדר אוכל' else 'אחר...' end
$$;

create or replace function public._new_ticket_id() returns text
language sql volatile as $$
  select 't-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text), 1, 4)
$$;

create or replace function public._task_occurs(d jsonb, dd date) returns boolean
language plpgsql immutable as $$
declare
  rec jsonb := d->'recurrence'; typ text := rec->>'type';
  sd date := (d->>'startDate')::date; ed date := nullif(d->>'endDate','')::date;
  dom int; lastd int;
begin
  if coalesce((d->>'active')::boolean, true) = false then return false; end if;
  if dd < sd or (ed is not null and dd > ed) then return false; end if;
  if typ = 'daily' then return true;
  elsif typ = 'weekly' then
    return exists (select 1 from jsonb_array_elements_text(coalesce(rec->'weekdays','[]'::jsonb)) w
                    where w::int = extract(dow from dd)::int);
  elsif typ = 'monthly' then
    dom := (rec->>'dayOfMonth')::int;
    lastd := extract(day from (date_trunc('month', dd) + interval '1 month - 1 day'))::int;
    return extract(day from dd)::int = least(dom, lastd);
  elsif typ = 'interval' then
    return ((dd - sd) % greatest((rec->>'everyDays')::int, 1)) = 0;
  end if;
  return false;
end $$;

-- ---------- תצוגות קריאה ----------
create or replace function public._ticket_public(t public.tickets) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'id', t.id, 'createdAt', t.created_at,
    'locationSummary', t.data->>'locationSummary',
    'categoryLabel', t.data->>'categoryLabel', 'subIssue', t.data->>'subIssue',
    'description', t.data->>'description', 'urgency', t.data->>'urgency',
    'status', t.data->>'status', 'hazard', coalesce((t.data->>'hazard')::boolean, false),
    'hasPhoto', coalesce((t.data->>'hasPhoto')::boolean, false),
    'assignedName', t.data->>'assignedName',
    'feedback', t.data->'feedback',
    'replies', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', r->>'id', 'author', r->>'author', 'text', r->>'text', 'sentAt', r->>'sentAt'))
                from jsonb_array_elements(coalesce(t.data->'replies','[]'::jsonb)) r), '[]'::jsonb))
$$;

-- ---------- דיווח (ציבורי): מפגע בטיחותי + תמונה (רק אם המפעיל הפעיל) ----------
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
  t public.tickets; new_id text;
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

-- ---------- משוב מהמדווח (בתוך המערכת, לפי טלפון) ----------
create or replace function public.submit_feedback(
  p_yeshiva text, p_id text, p_phone text, p_rating int, p_comment text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare yid text := lower(coalesce(p_yeshiva,'')); pn text := public._norm_phone(p_phone);
        t public.tickets; cm text := left(trim(coalesce(p_comment,'')), 500);
begin
  if not exists (select 1 from public.yeshivas where id = yid and active) then raise exception 'yeshiva_not_found'; end if;
  select * into t from public.tickets where id = p_id and yeshiva_id = yid for update;
  if not found or length(pn) < 9 or public._norm_phone(t.data->>'reporterPhone') <> pn then raise exception 'not_found'; end if;
  if t.data->>'status' <> 'resolved' then raise exception 'feedback_not_allowed'; end if;
  if t.data ? 'feedback' then raise exception 'feedback_exists'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'invalid_rating'; end if;
  update public.tickets set data = data || jsonb_build_object('feedback',
      jsonb_build_object('rating', p_rating, 'comment', cm, 'at', now()))
   where id = p_id returning * into t;
  return public._ticket_public(t);
end $$;

-- ---------- משימות מתוזמנות -> קריאות ----------
create or replace function public._materialize_tasks(yid text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare r public.recurring_tasks; dd date; today date := public._il_today(); first_day date; assignee text;
begin
  for r in select * from public.recurring_tasks
            where yeshiva_id = yid and coalesce((data->>'active')::boolean, true)
              and coalesce((data->>'lastRunDate')::date, date '1970-01-01') < today
            for update loop
    first_day := greatest(coalesce((r.data->>'lastRunDate')::date + 1, (r.data->>'startDate')::date),
                          (r.data->>'startDate')::date, today - 6);
    for dd in select generate_series(first_day, today, interval '1 day')::date loop
      if public._task_occurs(r.data, dd) then
        assignee := r.data->>'assignedTo';
        insert into public.tickets (id, yeshiva_id, created_at, data) values (
          public._new_ticket_id(), yid, (dd::timestamp at time zone 'Asia/Jerusalem') + interval '6 hours',
          jsonb_build_object(
            'buildingId', r.data->>'buildingId', 'buildingName', '',
            'space', '', 'locationSummary', coalesce(nullif(r.data->>'location',''), 'כללי'),
            'categoryId', r.data->>'categoryId', 'categoryLabel', public._cat_label(r.data->>'categoryId'),
            'subIssue', 'משימה מתוזמנת',
            'description', r.data->>'title' || case when coalesce(r.data->>'description','') <> '' then E'\n' || (r.data->>'description') else '' end,
            'urgency', coalesce(r.data->>'urgency','medium'), 'hazard', false, 'source', 'scheduled',
            'taskId', r.id, 'dueDate', dd, 'reporterName', 'משימה מתוזמנת', 'reporterPhone', '',
            'assignedTo', assignee,
            'assignedName', (select u.data->>'name' from public.users u where u.id = assignee and u.yeshiva_id = yid),
            'status', 'open', 'replies', '[]'::jsonb, 'history', '[]'::jsonb));
      end if;
    end loop;
    update public.recurring_tasks set data = data || jsonb_build_object('lastRunDate', today) where id = r.id;
  end loop;
end $$;

create or replace function public.staff_list_tickets(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  perform public._materialize_tasks(u.yeshiva_id);
  return (select coalesce(jsonb_agg(public._ticket_full(t) order by t.created_at desc), '[]'::jsonb)
            from (select * from public.tickets where yeshiva_id = u.yeshiva_id
                   order by created_at desc limit 1500) t);
end $$;

-- ---------- עדכון קריאה: סטטוס, תגובה, מפגע, העברה לאיש צוות ----------
drop function if exists public.staff_update_ticket(text, text, text, text);
create or replace function public.staff_update_ticket(
  p_token text, p_id text, p_status text default null, p_reply text default null,
  p_hazard boolean default null, p_assign text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u public.users; t public.tickets; reply text := trim(coalesce(p_reply,'')); st text; old_st text;
  replies jsonb; d jsonb; hist jsonb; target public.users; me text;
begin
  u := public._session_user(p_token);
  select * into t from public.tickets where id = p_id and yeshiva_id = u.yeshiva_id for update;
  if not found then raise exception 'not_found'; end if;
  if p_status is not null and p_status not in ('open','in_progress','resolved') then raise exception 'invalid_status'; end if;
  if length(reply) > 1000 then raise exception 'invalid_reply'; end if;

  d := t.data; me := u.data->>'name';
  old_st := d->>'status'; st := coalesce(p_status, old_st);
  replies := coalesce(d->'replies', '[]'::jsonb);
  hist := coalesce(d->'history', '[]'::jsonb);

  if reply <> '' then
    replies := replies || jsonb_build_array(jsonb_build_object(
      'id', 'r-' || (extract(epoch from clock_timestamp()) * 1000)::bigint,
      'author', me, 'text', reply, 'sentAt', now()));
    if p_status is null and st = 'open' then st := 'in_progress'; end if;
  end if;

  if st <> old_st then
    hist := hist || jsonb_build_array(jsonb_build_object('at', now(), 'by', me, 'action', 'status:' || st));
    if st = 'in_progress' and not (d ? 'startedAt') then d := d || jsonb_build_object('startedAt', now()); end if;
    if st = 'resolved' then d := d || jsonb_build_object('resolvedAt', now());
    else d := d - 'resolvedAt'; end if;
  end if;
  if (reply <> '' or st <> old_st) and not (d ? 'firstResponseAt') and st <> 'open' then
    d := d || jsonb_build_object('firstResponseAt', now());
  elsif reply <> '' and not (d ? 'firstResponseAt') then
    d := d || jsonb_build_object('firstResponseAt', now());
  end if;

  if p_hazard is not null and p_hazard <> coalesce((d->>'hazard')::boolean, false) then
    d := d || jsonb_build_object('hazard', p_hazard);
    if p_hazard then d := d || jsonb_build_object('urgency', 'high'); end if;
    hist := hist || jsonb_build_array(jsonb_build_object('at', now(), 'by', me,
              'action', case when p_hazard then 'hazard:on' else 'hazard:off' end));
  end if;

  if p_assign is not null then
    if p_assign = '' then
      d := (d - 'assignedTo') - 'assignedName';
      hist := hist || jsonb_build_array(jsonb_build_object('at', now(), 'by', me, 'action', 'assign:none'));
    else
      select * into target from public.users
       where id = p_assign and yeshiva_id = u.yeshiva_id and coalesce((data->>'active')::boolean, true);
      if not found then raise exception 'not_found'; end if;
      d := d || jsonb_build_object('assignedTo', target.id, 'assignedName', target.data->>'name');
      hist := hist || jsonb_build_array(jsonb_build_object('at', now(), 'by', me, 'action', 'assign:' || (target.data->>'name')));
    end if;
  end if;

  d := d || jsonb_build_object('status', st, 'replies', replies, 'history', hist,
                               'updatedAt', now(), 'handledBy', me);
  update public.tickets set data = d where id = p_id and yeshiva_id = u.yeshiva_id returning * into t;
  return public._ticket_full(t);
end $$;

create or replace function public.staff_list_staff(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.data->>'name',
                    'role', x.data->>'role', 'specialty', coalesce(x.data->>'specialty','')) order by x.data->>'name'), '[]'::jsonb)
            from public.users x where x.yeshiva_id = u.yeshiva_id and coalesce((x.data->>'active')::boolean, true));
end $$;

create or replace function public.staff_get_photo(p_token text, p_id text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; ph text;
begin
  u := public._session_user(p_token);
  select photo into ph from public.ticket_photos where ticket_id = p_id and yeshiva_id = u.yeshiva_id;
  if ph is null then raise exception 'not_found'; end if;
  return ph;
end $$;

-- ---------- מדדים ----------
create or replace function public.staff_stats(p_token text, p_days int default 30) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; since timestamptz; days int := least(greatest(coalesce(p_days,30),1),365); res jsonb;
begin
  u := public._session_user(p_token);
  since := now() - make_interval(days => days);
  with b as (
    select t.id, t.created_at, t.data from public.tickets t
     where t.yeshiva_id = u.yeshiva_id and t.created_at >= since
       and coalesce(t.data->>'source','report') = 'report'
  )
  select jsonb_build_object(
    'days', days,
    'total', (select count(*) from b),
    'open', (select count(*) from b where data->>'status' = 'open'),
    'inProgress', (select count(*) from b where data->>'status' = 'in_progress'),
    'resolved', (select count(*) from b where data->>'status' = 'resolved'),
    'hazards', (select count(*) from b where coalesce((data->>'hazard')::boolean,false)),
    'openHazards', (select count(*) from b where coalesce((data->>'hazard')::boolean,false) and data->>'status' <> 'resolved'),
    'avgFirstResponseMin', (select round(avg(extract(epoch from ((data->>'firstResponseAt')::timestamptz - created_at)) / 60))::int
                              from b where data ? 'firstResponseAt'),
    'avgHandlingMin', (select round(avg(extract(epoch from ((data->>'resolvedAt')::timestamptz - created_at)) / 60))::int
                         from b where data ? 'resolvedAt'),
    'avgRating', (select round(avg((data->'feedback'->>'rating')::numeric), 1) from b where data ? 'feedback'),
    'ratingCount', (select count(*) from b where data ? 'feedback'),
    'byCategory', (select coalesce(jsonb_agg(jsonb_build_object('label', l, 'count', c) order by c desc), '[]'::jsonb)
                     from (select data->>'categoryLabel' l, count(*) c from b group by 1) x),
    'topRooms', (select coalesce(jsonb_agg(jsonb_build_object('location', l, 'count', c, 'open', o) order by c desc, l), '[]'::jsonb)
                   from (select data->>'locationSummary' l, count(*) c,
                                count(*) filter (where data->>'status' <> 'resolved') o
                           from b group by 1 order by c desc, l limit 10) x),
    'byStaff', (select coalesce(jsonb_agg(jsonb_build_object('name', n, 'handled', c) order by c desc), '[]'::jsonb)
                  from (select data->>'handledBy' n, count(*) c from b
                         where data->>'status' = 'resolved' and data->>'handledBy' is not null group by 1) x),
    'perDay', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'count', c) order by d), '[]'::jsonb)
                 from (select (created_at at time zone 'Asia/Jerusalem')::date d, count(*) c from b group by 1) x)
  ) into res;
  return res;
end $$;

-- ---------- זיכרון ארגוני: היסטוריה לפי חדר / תקלה ----------
create or replace function public.staff_memory(p_token text, p_location text default null, p_category text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; rooms jsonb; tix jsonb := '[]'::jsonb;
begin
  u := public._session_user(p_token);
  with rt as (
    select t.data->>'locationSummary' l, t.data->>'categoryLabel' cl, t.data->>'status' st, t.created_at
      from public.tickets t
     where t.yeshiva_id = u.yeshiva_id and coalesce(t.data->>'source','report') = 'report'),
  rc as (select l, cl, count(*) cc from rt group by l, cl),
  rr as (select l, count(*) c, count(*) filter (where st <> 'resolved') o, max(created_at) la
           from rt group by l order by c desc, la desc limit 150)
  select coalesce(jsonb_agg(jsonb_build_object('location', rr.l, 'total', rr.c, 'open', rr.o, 'lastAt', rr.la,
           'categories', (select coalesce(jsonb_agg(jsonb_build_object('label', rc.cl, 'count', rc.cc) order by rc.cc desc), '[]'::jsonb)
                            from rc where rc.l = rr.l)) order by rr.c desc, rr.la desc), '[]'::jsonb)
    into rooms from rr;
  if p_location is not null then
    select coalesce(jsonb_agg(public._ticket_full(t) order by t.created_at desc), '[]'::jsonb) into tix
      from (select * from public.tickets
             where yeshiva_id = u.yeshiva_id and data->>'locationSummary' = p_location
               and (p_category is null or data->>'categoryLabel' = p_category)
             order by created_at desc limit 100) t;
  end if;
  return jsonb_build_object('rooms', rooms, 'tickets', tix);
end $$;

-- ---------- משימות חוזרות ----------
create or replace function public._task_view(r public.recurring_tasks) returns jsonb
language sql stable as $$
  select (r.data - 'lastRunDate') || jsonb_build_object('id', r.id,
    'assignedName', (select u.data->>'name' from public.users u where u.id = r.data->>'assignedTo' and u.yeshiva_id = r.yeshiva_id))
$$;

create or replace function public.staff_list_tasks(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  return (select coalesce(jsonb_agg(public._task_view(r) order by r.created_at desc), '[]'::jsonb)
            from public.recurring_tasks r where r.yeshiva_id = u.yeshiva_id);
end $$;

create or replace function public.staff_save_task(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  u public.users; r public.recurring_tasks; tid text := nullif(p->>'id','');
  title text := trim(coalesce(p->>'title','')); descr text := left(trim(coalesce(p->>'description','')), 500);
  loc text := left(trim(coalesce(p->>'location','')), 120);
  cat text := coalesce(nullif(p->>'categoryId',''), 'other'); urg text := coalesce(nullif(p->>'urgency',''), 'medium');
  rec jsonb := p->'recurrence'; typ text := rec->>'type'; wd jsonb; dom int; ev int;
  sd date; ed date; asg text := nullif(p->>'assignedTo',''); act boolean := coalesce(p->>'active','true') <> 'false';
  nd jsonb; w text;
begin
  u := public._session_user(p_token);
  if length(title) < 2 or length(title) > 80 then raise exception 'invalid_task'; end if;
  if cat not in ('electricity','plumbing','building','food_cleaning','other') then raise exception 'invalid_category'; end if;
  if urg not in ('high','medium','low') then raise exception 'invalid_urgency'; end if;
  if typ not in ('daily','weekly','monthly','interval') then raise exception 'invalid_task'; end if;
  begin
    sd := coalesce(nullif(p->>'startDate','')::date, public._il_today());
    ed := nullif(p->>'endDate','')::date;
  exception when others then raise exception 'invalid_task'; end;
  if ed is not null and ed < sd then raise exception 'invalid_task'; end if;
  if typ = 'weekly' then
    wd := coalesce(rec->'weekdays','[]'::jsonb);
    if jsonb_typeof(wd) <> 'array' or jsonb_array_length(wd) = 0 or jsonb_array_length(wd) > 7 then raise exception 'invalid_task'; end if;
    for w in select jsonb_array_elements_text(wd) loop
      if w !~ '^[0-6]$' then raise exception 'invalid_task'; end if;
    end loop;
    rec := jsonb_build_object('type','weekly','weekdays', wd);
  elsif typ = 'monthly' then
    if coalesce(rec->>'dayOfMonth','') !~ '^\d{1,2}$' then raise exception 'invalid_task'; end if;
    dom := (rec->>'dayOfMonth')::int;
    if dom < 1 or dom > 31 then raise exception 'invalid_task'; end if;
    rec := jsonb_build_object('type','monthly','dayOfMonth', dom);
  elsif typ = 'interval' then
    if coalesce(rec->>'everyDays','') !~ '^\d{1,3}$' then raise exception 'invalid_task'; end if;
    ev := (rec->>'everyDays')::int;
    if ev < 1 or ev > 365 then raise exception 'invalid_task'; end if;
    rec := jsonb_build_object('type','interval','everyDays', ev);
  else rec := jsonb_build_object('type','daily'); end if;
  if asg is not null and not exists (select 1 from public.users x where x.id = asg and x.yeshiva_id = u.yeshiva_id
                                      and coalesce((x.data->>'active')::boolean, true)) then
    raise exception 'not_found';
  end if;
  if (select count(*) from public.recurring_tasks where yeshiva_id = u.yeshiva_id) >= 200 and tid is null then
    raise exception 'too_many_tasks';
  end if;

  nd := jsonb_build_object('title', title, 'description', descr, 'location', loc,
            'buildingId', nullif(left(coalesce(p->>'buildingId',''), 60), ''),
            'categoryId', cat, 'urgency', urg, 'recurrence', rec,
            'startDate', sd, 'endDate', ed, 'assignedTo', asg, 'active', act);
  if tid is null then
    insert into public.recurring_tasks (id, yeshiva_id, data)
    values ('k-' || (extract(epoch from clock_timestamp()) * 1000)::bigint || '-' || substr(md5(random()::text),1,4), u.yeshiva_id, nd)
    returning * into r;
  else
    update public.recurring_tasks rt
       set data = nd || jsonb_build_object('lastRunDate', rt.data->'lastRunDate')
     where rt.id = tid and rt.yeshiva_id = u.yeshiva_id returning * into r;
    if not found then raise exception 'not_found'; end if;
  end if;
  return public._task_view(r);
end $$;

create or replace function public.staff_delete_task(p_token text, p_id text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users;
begin
  u := public._session_user(p_token);
  delete from public.recurring_tasks where id = p_id and yeshiva_id = u.yeshiva_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- סדר יום: אילו משימות מתוזמנות צפויות בימים הקרובים (ברירת מחדל: מחר ועוד 6 ימים)
create or replace function public.staff_agenda(p_token text, p_from date default null, p_days int default 7) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u public.users; start_d date := coalesce(p_from, public._il_today() + 1); n int := least(greatest(coalesce(p_days,7),1),14);
begin
  u := public._session_user(p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object('date', dd,
            'tasks', (select coalesce(jsonb_agg(public._task_view(r) order by r.data->>'title'), '[]'::jsonb)
                        from public.recurring_tasks r
                       where r.yeshiva_id = u.yeshiva_id and public._task_occurs(r.data, dd))) order by dd), '[]'::jsonb)
            from (select generate_series(start_d, start_d + (n - 1), interval '1 day')::date dd) days);
end $$;

-- ---------- מפעיל: הפעלת יכולות לישיבה ----------
create or replace function public.platform_set_features(p_token text, p_yeshiva text, p_features jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; y public.yeshivas; f jsonb;
begin
  o := public._platform_session(p_token);
  f := jsonb_build_object('photos', coalesce(p_features->>'photos','') = 'true');
  update public.yeshivas set features = coalesce(features,'{}'::jsonb) || f where id = lower(coalesce(p_yeshiva,'')) returning * into y;
  if not found then raise exception 'yeshiva_not_found'; end if;
  perform public._audit(y.id, o.email, 'features_saved', f);
  return public._yeshiva_public(y);
end $$;

-- ---------- אימות דו-שלבי (TOTP, RFC 6238) למפעיל ----------
create or replace function public._b32encode(b bytea) returns text
language plpgsql immutable as $$
declare alphabet text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; bits text := ''; res text := ''; i int;
begin
  for i in 0 .. length(b) - 1 loop bits := bits || get_byte(b, i)::bit(8)::text; end loop;
  while length(bits) % 5 <> 0 loop bits := bits || '0'; end loop;
  for i in 0 .. length(bits) / 5 - 1 loop
    res := res || substr(alphabet, ('000' || substr(bits, i*5+1, 5))::bit(8)::int + 1, 1);
  end loop;
  return res;
end $$;

create or replace function public._b32decode(s text) returns bytea
language plpgsql immutable as $$
declare alphabet text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; bits text := ''; res bytea := ''::bytea; i int; v int; ch text;
begin
  foreach ch in array string_to_array(upper(regexp_replace(coalesce(s,''), '[^A-Za-z2-7]', '', 'g')), null) loop
    v := position(ch in alphabet) - 1;
    bits := bits || substr(v::bit(8)::text, 4, 5);
  end loop;
  for i in 0 .. length(bits) / 8 - 1 loop
    res := res || set_byte('\x00'::bytea, 0, substr(bits, i*8+1, 8)::bit(8)::int);
  end loop;
  return res;
end $$;

create or replace function public._totp_code(secret bytea, step bigint) returns text
language plpgsql immutable set search_path = public, extensions as $$
declare h bytea; off int; bin bigint;
begin
  h := extensions.hmac(int8send(step), secret, 'sha1');
  off := get_byte(h, 19) & 15;
  bin := ((get_byte(h, off) & 127)::bigint << 24) | (get_byte(h, off+1)::bigint << 16)
       | (get_byte(h, off+2)::bigint << 8) | get_byte(h, off+3)::bigint;
  return lpad((bin % 1000000)::text, 6, '0');
end $$;

-- מחזיר את ה-step שהתאים (לחסימת שימוש חוזר), או null
create or replace function public._totp_check(secret_b32 text, code text, last_step bigint) returns bigint
language plpgsql stable set search_path = public, extensions as $$
declare s bytea := public._b32decode(secret_b32); cur bigint := floor(extract(epoch from now()) / 30); d int; stp bigint;
begin
  if code is null or code !~ '^\d{6}$' then return null; end if;
  for d in -1 .. 1 loop
    stp := cur + d;
    if stp > coalesce(last_step, 0) and public._totp_code(s, stp) = code then return stp; end if;
  end loop;
  return null;
end $$;

drop function if exists public.platform_login(text, text);
create or replace function public.platform_login(p_email text, p_password text, p_code text default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; tok text; ok boolean := false; stp bigint;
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
    perform extensions.crypt(coalesce(p_password,''), '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234');
  end if;
  if not ok then
    insert into public.platform_login_failures default values;
    return jsonb_build_object('error', 'invalid_login');
  end if;

  if o.totp_secret is not null then
    if nullif(trim(coalesce(p_code,'')), '') is null then
      return jsonb_build_object('needCode', true);
    end if;
    stp := public._totp_check(o.totp_secret, trim(p_code), o.totp_last_step);
    if stp is null then
      insert into public.platform_login_failures default values;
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

create or replace function public.platform_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators;
begin
  o := public._platform_session(p_token);
  return jsonb_build_object('id', o.id, 'name', o.name, 'email', o.email, 'totpEnabled', o.totp_secret is not null);
end $$;

create or replace function public.platform_totp_begin(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; sec text;
begin
  o := public._platform_session(p_token);
  if o.totp_secret is not null then raise exception 'totp_already'; end if;
  sec := public._b32encode(extensions.gen_random_bytes(20));
  update public.platform_operators set totp_pending = sec where id = o.id;
  return jsonb_build_object('secret', sec,
    'uri', 'otpauth://totp/Bedek:' || o.email || '?secret=' || sec || '&issuer=Bedek&algorithm=SHA1&digits=6&period=30');
end $$;

create or replace function public.platform_totp_confirm(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare o public.platform_operators; stp bigint;
begin
  o := public._platform_session(p_token);
  if (select count(*) from public.platform_login_failures where at > now() - interval '10 minutes') >= 8 then
    raise exception 'too_many_attempts';
  end if;
  if o.totp_pending is null then raise exception 'not_found'; end if;
  stp := public._totp_check(o.totp_pending, trim(coalesce(p_code,'')), 0);
  if stp is null then
    insert into public.platform_login_failures default values;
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
  if (select count(*) from public.platform_login_failures where at > now() - interval '10 minutes') >= 8 then
    raise exception 'too_many_attempts';
  end if;
  if o.totp_secret is null then return jsonb_build_object('totpEnabled', false); end if;
  stp := public._totp_check(o.totp_secret, trim(coalesce(p_code,'')), o.totp_last_step);
  if o.pw_hash <> extensions.crypt(coalesce(p_password,''), o.pw_hash) or stp is null then
    insert into public.platform_login_failures default values;
    return jsonb_build_object('error', 'invalid_code');
  end if;
  update public.platform_operators set totp_secret = null, totp_pending = null, totp_last_step = null where id = o.id;
  perform public._audit(null, o.email, 'totp_disabled', '{}'::jsonb);
  return jsonb_build_object('totpEnabled', false);
end $$;

-- ---------- הרשאות הרצה: כל פונקציה ציבורית (בלי קו תחתון) פתוחה, העזרים נעולים ----------
revoke execute on all functions in schema public from public, anon, authenticated;
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and left(p.proname, 1) <> '_' loop
    execute format('grant execute on function %s to anon, authenticated', r.f);
  end loop;
end $$;
