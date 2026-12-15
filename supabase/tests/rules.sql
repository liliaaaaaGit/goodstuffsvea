-- Prüft die Zugriffsregeln in einer leeren, lokalen Wegwerf-Datenbank (nicht in Supabase ausführen).
-- Vorher: sed "s/^create extension.*//" 02_push.sql > /tmp/02_push_test.sql
\set ON_ERROR_STOP 1
\set QUIET 1
do $$ begin create role anon; create role authenticated; create role service_role; exception when duplicate_object then null; end $$;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- Supabase vergibt neue Rechte teils automatisch. Das Schema muss damit umgehen können.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
grant usage on schema public to anon, authenticated;
create schema net; create table net.calls (url text, headers jsonb, body jsonb);
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint
  language sql as $$ insert into net.calls values (url, headers, body) returning 1::bigint $$;
create schema cron; create table cron.job_run_details (end_time timestamptz);
create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';

\i 01_schema.sql
\i /tmp/02_push_test.sql

create schema t; grant usage on schema t to anon, authenticated;
create function t.ok(name text, cond boolean) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FEHLER: %', name; end if; raise notice 'ok  %', name; end $$;
create function t.fails(name text, q text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (%)', name, sqlerrm; return; end;
  raise exception 'FEHLER, ging durch: %', name;
end $$;
\set a '00000000-0000-0000-0000-00000000000a'
\set b '00000000-0000-0000-0000-00000000000b'
\set c '00000000-0000-0000-0000-00000000000c'
insert into auth.users values (:'a'), (:'b'), (:'c');
select (now() at time zone 'utc')::date as today \gset

set role authenticated;
\o /dev/null
set request.jwt.claim.sub = :'a';
insert into profiles (id, name, figure, color) values (:'a', 'Anna', 'pig', 'rose');
insert into settings (user_id, reminder_on, reminder_time, timezone) values (:'a', true, '02:00', 'Quatsch/Zone');
select t.ok('kaputte Zeitzone wird ersetzt', (select timezone = 'Europe/Berlin' from settings));
select create_group('Mädels');
select invite_code as code from groups \gset
select save_day(:'today', '[{"kind":"good","slot":1,"text":"Schnee","tag":"draussen","shared":true},
  {"kind":"good","slot":2,"text":"geheim","tag":"ruhe","shared":false},
  {"kind":"grow","slot":1,"text":"zu spät","tag":"zeit","shared":false}]');
select t.ok('drei Notizen gespeichert', (select count(*) = 3 from notes));
select id as note from notes where text = 'Schnee' \gset
select id as secret from notes where text = 'geheim' \gset
select t.fails('fremdes Profil anlegen', format('insert into profiles(id,name,figure,color) values (%L,''x'',''pig'',''rose'')', :'b'));
select t.fails('group_id selbst setzen', 'update profiles set group_id = gen_random_uuid()');
select t.fails('zu alter Tag', 'select save_day(''2020-01-01'', ''[{"kind":"good","slot":1,"text":"x","tag":"y","shared":true}]'')');
select t.fails('private.config lesen', 'select * from private.config');
select t.fails('Erinnerungen auslösen', 'select private.send_reminders()');
select t.fails('angemeldet: Push-Schlüssel lesen', 'select push_config()');
select t.fails('private.leave für andere', format('select private.leave(%L)', :'b'));

set request.jwt.claim.sub = :'b';
insert into profiles (id, name, figure, color) values (:'b', 'Bea', 'cat', 'mint');
select t.ok('Fremde sieht nichts', (select count(*) = 0 from notes) and (select count(*) = 1 from profiles) and (select count(*) = 0 from groups));
select t.fails('falscher Code', 'select join_group(''AAAA'')');
select join_group(lower(:'code'));
select t.ok('Mitglied sieht nur Geteiltes', (select count(*) = 1 and min(text) = 'Schnee' from notes));
select t.ok('Einstellungen der anderen unsichtbar', (select count(*) = 0 from settings));
insert into reactions (note_id, user_id, kind) values (:'note', :'b', 'joy');
insert into comments (note_id, user_id, text) values (:'note', :'b', 'wie schön');
select t.fails('auf Privates reagieren', format('insert into reactions(note_id,user_id,kind) values (%L,%L,''joy'')', :'secret', :'b'));
select t.fails('im Namen anderer antworten', format('insert into comments(note_id,user_id,text) values (%L,%L,''x'')', :'note', :'a'));
update notes set text = 'gehackt'; delete from notes;
select t.fails('Nicht-Verwalterin entfernt jemanden', format('select remove_member(%L)', :'a'));
select t.fails('Push an beliebige Adresse', 'select save_push(''https://boese.example/x'',''k'',''a'')');
select t.fails('Push-Trick mit Domain', 'select save_push(''https://boese.example/.push.apple.com/'',''k'',''a'')');

set request.jwt.claim.sub = :'a';
select t.ok('Einträge unverändert', (select count(*) = 3 and bool_and(text <> 'gehackt') from notes));
select t.ok('Reaktion und Antwort kommen an', (select count(*) = 1 from reactions) and (select count(*) = 1 from comments));
select save_day(:'today', '[{"kind":"good","slot":1,"text":"Viel Schnee","tag":"draussen","shared":true}]');
select t.ok('Bearbeiten behält Reaktionen', (select count(*) = 1 from notes) and (select count(*) = 1 from reactions));
select save_day(:'today', '[{"kind":"good","slot":1,"text":"Viel Schnee","tag":"draussen","shared":false}]');
set request.jwt.claim.sub = :'b';
select t.ok('nachträglich privat ist weg', (select count(*) = 0 from notes) and (select count(*) = 0 from comments));
set request.jwt.claim.sub = :'a';
select save_day(:'today', '[{"kind":"good","slot":1,"text":"Viel Schnee","tag":"draussen","shared":true}]');
select save_push('https://web.push.apple.com/abc', 'k', 'a');
select remove_member(:'b');
select t.ok('neuer Code nach Entfernen', (select invite_code <> :'code' from groups));
select invite_code as code2 from groups \gset
set request.jwt.claim.sub = :'b';
select t.ok('Entfernte sieht nichts mehr', (select count(*) = 0 from notes));
select t.fails('alter Code ist tot', format('select join_group(%L)', :'code'));

-- Neue sehen nichts aus der Zeit davor
reset role;
update notes set day = day - 3 where user_id = :'a';
set role authenticated;
set request.jwt.claim.sub = :'c';
insert into profiles (id, name, figure, color) values (:'c', 'Caro', 'dog', 'sky');
select join_group(:'code2');
select t.ok('Neue sieht alte Einträge nicht', (select count(*) = 0 from notes));
set request.jwt.claim.sub = :'a';
select leave_group();
set request.jwt.claim.sub = :'c';
select t.ok('Verwaltung geht weiter', (select owner_id = :'c' from groups));
select leave_group();
reset role;
select t.ok('leere Gruppe wird gelöscht, Notizen bleiben', (select count(*) = 0 from groups) and (select count(*) = 1 and bool_and(group_id is null) from notes));

set role anon; set request.jwt.claim.sub = '';
select t.fails('anonym: Notizen', 'select * from public.notes');
select t.fails('anonym: Gruppe anlegen', 'select public.create_group(''x'')');
select t.fails('anonym: Push-Schlüssel lesen', 'select public.push_config()');
reset role;

-- Erinnerung um 2 Uhr nachts gehört zum Vorabend (Mi 02:02 Berlin = Dienstag)
select t.ok('zu früh', (select count(*) = 0 from private.claim_reminders('2026-12-16 00:55+00')));
update settings set reminder_days = '{3}';
select t.ok('falscher Wochentag', (select count(*) = 0 from private.claim_reminders('2026-12-16 01:02+00')));
update settings set reminder_days = '{2}';
insert into notes (user_id, day, kind, slot, text, tag) select :'a', :'today'::date, 'good', 3, 'x', 'y';
update notes set day = '2026-12-15' where slot = 3;
select t.ok('schon geschrieben', (select count(*) = 0 from private.claim_reminders('2026-12-16 01:02+00')));
delete from notes where slot = 3;
select t.ok('2 Uhr nachts zählt als Dienstag', (select count(*) = 1 from private.claim_reminders('2026-12-16 01:02+00')));
select t.ok('nur einmal pro Abend', (select count(*) = 0 from private.claim_reminders('2026-12-16 01:07+00')));
update settings set reminder_time = '21:30', last_reminded_day = null;
select t.ok('21:30 am selben Tag', (select count(*) = 1 from private.claim_reminders('2026-12-15 20:33+00')));
update settings set last_reminded_day = null, reminder_days = '{1,2,3,4,5,6,7}',
  reminder_time = ((now() at time zone 'Europe/Berlin') - interval '1 minute')::time;
delete from notes;
select private.send_reminders();
select t.ok('Aufruf an den Server', (select count(*) = 1 and min(url) like '%/functions/v1/push' and min(char_length(headers ->> 'x-push-secret')) = 64 from net.calls));
set role authenticated; set request.jwt.claim.sub = :'a';
select delete_me(); reset role;
select t.ok('Konto samt Daten gelöscht', (select count(*) = 0 from auth.users where id = :'a') and (select count(*) = 0 from settings));
\echo ALLE TESTS BESTANDEN
