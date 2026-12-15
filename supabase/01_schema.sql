-- good stuff: Tabellen, Rechte und Funktionen.
-- Einmal komplett im Supabase SQL Editor ausführen. Mehrfaches Ausführen ist nicht vorgesehen.

begin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- Tabellen

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  invite_code text not null unique,
  owner_id    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 24),
  figure     text not null check (char_length(figure) between 1 and 16),
  color      text not null check (color in ('rose','peach','butter','mint','sky','lilac')),
  group_id   uuid references public.groups (id) on delete set null,
  joined_on  date,
  joined_at  timestamptz,
  created_at timestamptz not null default now()
);
create index on public.profiles (group_id);

-- Erinnerungen liegen getrennt vom Profil, damit die Gruppe sie nicht sieht.
create table public.settings (
  user_id           uuid primary key references public.profiles (id) on delete cascade,
  reminder_on       boolean not null default false,
  reminder_time     time not null default '21:30',
  reminder_days     smallint[] not null default '{1,2,3,4,5,6,7}'
                    check (reminder_days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  timezone          text not null default 'Europe/Berlin',
  last_reminded_day date
);

-- kind 'good' = schöner Moment (slot 1 bis 3), kind 'grow' = Sache fürs nächste Mal (slot 1)
create table public.notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  day        date not null,
  kind       text not null check (kind in ('good','grow')),
  slot       smallint not null,
  text       text not null check (char_length(btrim(text)) between 1 and 280),
  detail     text check (char_length(detail) <= 280),
  tag        text not null check (char_length(tag) between 1 and 20),
  shared     boolean not null default false,
  group_id   uuid references public.groups (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, day, kind, slot),
  check ((kind = 'good' and slot between 1 and 3) or (kind = 'grow' and slot = 1))
);
create index on public.notes (group_id, day);

create table public.reactions (
  note_id    uuid not null references public.notes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('joy','laugh','more','same','hug')),
  created_at timestamptz not null default now(),
  primary key (note_id, user_id)
);

create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  note_id    uuid not null references public.notes (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  text       text not null check (char_length(btrim(text)) between 1 and 280),
  created_at timestamptz not null default now()
);
create index on public.comments (note_id);

create table public.push_subscriptions (
  -- nur echte Push-Dienste, damit der Server keine beliebigen Adressen aufruft
  endpoint   text primary key check (
    endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
    and char_length(endpoint) < 1200),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  p256dh     text not null check (char_length(p256dh) < 200),
  auth       text not null check (char_length(auth) < 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------- Hilfsfunktionen

-- Ein Tag endet erst um 5 Uhr morgens: Wer um 2 Uhr schreibt, schreibt noch für gestern.
create function private.logical_day(ts timestamptz, tz text) returns date
language sql stable set search_path = '' as
$$ select ((ts at time zone tz) - interval '5 hours')::date $$;

create function private.my_group() returns uuid
language sql stable security definer set search_path = '' as
$$ select group_id from public.profiles where id = (select auth.uid()) $$;

-- Sehen darf ich: alles Eigene. Von anderen nur Geteiltes aus meiner aktuellen Gruppe,
-- solange die Person noch drin ist, und erst ab dem Tag, an dem ich dazukam.
create function private.can_see(p_author uuid, p_day date, p_shared boolean, p_group uuid)
returns boolean language sql stable security definer set search_path = '' as
$$
  select p_author = (select auth.uid()) or (
    p_shared and p_group is not null and exists (
      select 1 from public.profiles me join public.profiles author on author.id = p_author
      where me.id = (select auth.uid())
        and me.group_id = p_group and author.group_id = p_group
        and p_day >= me.joined_on))
$$;

create function private.can_see_note(p_note uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select private.can_see(user_id, day, shared, group_id)
                    from public.notes where id = p_note), false) $$;

create function private.notes_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.day not between (now() at time zone 'utc')::date - 8 and (now() at time zone 'utc')::date + 1 then
      raise exception 'day_out_of_range';
    end if;
    new.group_id := case when new.shared then private.my_group() end;
  elsif not new.shared then
    new.group_id := null;
  elsif old.group_id is null then
    new.group_id := private.my_group();
  end if;
  return new;
end $$;
-- "of text, shared": läuft nicht, wenn beim Löschen einer Gruppe nur group_id geleert wird
create trigger notes_stamp before insert or update of text, shared on public.notes
for each row execute function private.notes_stamp();

-- Eine ungültige Zeitzone würde sonst die Erinnerungen für alle lahmlegen.
create function private.settings_check() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    new.timezone := 'Europe/Berlin';
  end if;
  return new;
end $$;
create trigger settings_check before insert or update of timezone on public.settings
for each row execute function private.settings_check();

-- ---------------------------------------------------------------- Zugriffsregeln

alter table public.groups             enable row level security;
alter table public.profiles           enable row level security;
alter table public.settings           enable row level security;
alter table public.notes              enable row level security;
alter table public.reactions          enable row level security;
alter table public.comments           enable row level security;
alter table public.push_subscriptions enable row level security;

revoke all on public.groups, public.profiles, public.settings, public.notes,
  public.reactions, public.comments, public.push_subscriptions from anon, authenticated;

grant select on public.groups to authenticated;
grant select on public.profiles to authenticated;
grant insert (id, name, figure, color), update (name, figure, color) on public.profiles to authenticated;
grant select on public.settings to authenticated;
grant insert (user_id, reminder_on, reminder_time, reminder_days, timezone),
      update (reminder_on, reminder_time, reminder_days, timezone) on public.settings to authenticated;
grant select, delete on public.notes to authenticated;
grant insert (user_id, day, kind, slot, text, detail, tag, shared),
      update (text, detail, tag, shared) on public.notes to authenticated;
grant select, delete on public.reactions to authenticated;
grant insert (note_id, user_id, kind), update (kind) on public.reactions to authenticated;
grant select, delete on public.comments to authenticated;
grant insert (note_id, user_id, text) on public.comments to authenticated;
grant select, delete on public.push_subscriptions to authenticated;

create policy "eigene Gruppe lesen" on public.groups for select to authenticated
  using (id = (select private.my_group()));

create policy "eigenes Profil und Gruppe lesen" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or group_id = (select private.my_group()));
create policy "eigenes Profil anlegen" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "eigenes Profil ändern" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "eigene Einstellungen" on public.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "sichtbare Notizen lesen" on public.notes for select to authenticated
  using (user_id = (select auth.uid()) or private.can_see(user_id, day, shared, group_id));
create policy "eigene Notizen anlegen" on public.notes for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "eigene Notizen ändern" on public.notes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "eigene Notizen löschen" on public.notes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Reaktionen lesen" on public.reactions for select to authenticated
  using (private.can_see_note(note_id));
create policy "selbst reagieren" on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_see_note(note_id));
create policy "eigene Reaktion ändern" on public.reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.can_see_note(note_id));
create policy "eigene Reaktion löschen" on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Antworten lesen" on public.comments for select to authenticated
  using (private.can_see_note(note_id));
create policy "selbst antworten" on public.comments for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_see_note(note_id));
create policy "eigene Antwort löschen" on public.comments for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "eigene Geräte lesen" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "eigene Geräte löschen" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- Aktionen der App

-- Speichert einen Abend in einem Rutsch. Fehlende Felder werden entfernt.
create function public.save_day(p_day date, p_notes jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.notes n
  where n.user_id = (select auth.uid()) and n.day = p_day and not exists (
    select 1 from jsonb_to_recordset(p_notes) as x(kind text, slot smallint)
    where x.kind = n.kind and x.slot = n.slot);

  insert into public.notes (user_id, day, kind, slot, text, detail, tag, shared)
  select (select auth.uid()), p_day, x.kind, x.slot, btrim(x.text), nullif(btrim(x.detail), ''), x.tag, x.shared
  from jsonb_to_recordset(p_notes)
    as x(kind text, slot smallint, text text, detail text, tag text, shared boolean)
  on conflict (user_id, day, kind, slot) do update
    set text = excluded.text, detail = excluded.detail, tag = excluded.tag, shared = excluded.shared;
end $$;

create function private.new_code() returns text language sql volatile set search_path = '' as
$$ select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) $$;

create function private.leave(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  select group_id into g from public.profiles where id = p_user;
  if g is null then return; end if;
  perform 1 from public.groups where id = g for update;
  update public.profiles set group_id = null, joined_on = null, joined_at = null where id = p_user;
  if not exists (select 1 from public.profiles where group_id = g) then
    delete from public.groups where id = g;
  else
    update public.groups
       set owner_id = (select id from public.profiles where group_id = g order by joined_at limit 1)
     where id = g and (owner_id = p_user or owner_id is null);
  end if;
end $$;

create function private.enter(p_user uuid, p_group uuid) returns void
language sql security definer set search_path = '' as $$
  update public.profiles p
     set group_id = p_group, joined_at = now(),
         joined_on = private.logical_day(now(), coalesce(
           (select timezone from public.settings where user_id = p_user), 'Europe/Berlin'))
   where p.id = p_user
$$;

create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g uuid;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'no_profile'; end if;
  perform private.leave(me);
  insert into public.groups (name, invite_code, owner_id)
  values (btrim(p_name), private.new_code(), me) returning id into g;
  perform private.enter(me, g);
  return g;
end $$;

create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); g uuid;
begin
  if not exists (select 1 from public.profiles where id = me) then raise exception 'no_profile'; end if;
  select id into g from public.groups
   where invite_code = upper(regexp_replace(p_code, '[^0-9a-zA-Z]', '', 'g')) for update;
  if g is null then raise exception 'unknown_code'; end if;
  if (select group_id from public.profiles where id = me) = g then return g; end if;
  if (select count(*) from public.profiles where group_id = g) >= 12 then raise exception 'group_full'; end if;
  perform private.leave(me);
  perform private.enter(me, g);
  return g;
end $$;

create function public.leave_group() returns void
language sql security definer set search_path = '' as $$ select private.leave(auth.uid()) $$;

-- Nur wer die Gruppe verwaltet, darf jemanden entfernen. Danach gilt ein neuer Einladungscode.
create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid := private.my_group();
begin
  if p_user = auth.uid()
     or not exists (select 1 from public.groups where id = g and owner_id = auth.uid())
     or not exists (select 1 from public.profiles where id = p_user and group_id = g) then
    raise exception 'not_allowed';
  end if;
  perform private.leave(p_user);
  update public.groups set invite_code = private.new_code() where id = g;
end $$;

-- Zeigt vor der Anmeldung, wohin ein Einladungslink führt.
create function public.peek_group(p_code text) returns text
language sql stable security definer set search_path = '' as
$$ select name from public.groups
   where invite_code = upper(regexp_replace(p_code, '[^0-9a-zA-Z]', '', 'g')) $$;

create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth
$$;

create function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  perform private.leave(auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_group(), private.can_see(uuid, date, boolean, uuid),
  private.can_see_note(uuid) to authenticated;

revoke all on function public.save_day(date, jsonb), public.create_group(text), public.join_group(text),
  public.leave_group(), public.remove_member(uuid), public.peek_group(text),
  public.save_push(text, text, text), public.delete_me() from public, anon, authenticated;
grant execute on function public.save_day(date, jsonb), public.create_group(text), public.join_group(text),
  public.leave_group(), public.remove_member(uuid), public.save_push(text, text, text),
  public.delete_me() to authenticated;
grant execute on function public.peek_group(text) to anon, authenticated;

commit;
