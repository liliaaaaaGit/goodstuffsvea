-- good stuff: Push-Erinnerungen. Nach 01_schema.sql ausführen.
-- Geheimnis und Schlüssel entstehen in der Datenbank selbst, hier steht nichts Geheimes.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table private.config (key text primary key, value text not null);
revoke all on private.config from public, anon, authenticated;

insert into private.config values
  ('push_url',    'https://mpxhahokzatdpoyakdzw.supabase.co/functions/v1/push'),
  ('push_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));

-- Wer ist gerade dran? Uhrzeiten vor 5 Uhr gehören noch zum Vorabend.
-- Keine Erinnerung, wenn für heute schon etwas drinsteht.
create function private.claim_reminders(p_now timestamptz default now())
returns table (endpoint text, p256dh text, auth text)
language sql security definer set search_path = '' as $$
  with local as (
    select s.*, p_now at time zone s.timezone as at_local, private.logical_day(p_now, s.timezone) as day
    from public.settings s where s.reminder_on
  ), due as (
    select user_id, day from (
      select l.*, l.day + l.reminder_time
        + case when l.reminder_time < '05:00' then interval '1 day' else interval '0' end as remind_at
      from local l) x
    where at_local >= remind_at and at_local < remind_at + interval '30 minutes'
      and extract(isodow from day)::smallint = any (reminder_days)
      and (last_reminded_day is null or last_reminded_day < day)
      and not exists (select 1 from public.notes n where n.user_id = x.user_id and n.day = x.day)
  ), claimed as (
    update public.settings s set last_reminded_day = due.day
    from due where s.user_id = due.user_id returning s.user_id
  )
  select p.endpoint, p.p256dh, p.auth
  from claimed join public.push_subscriptions p using (user_id)
$$;

create function private.call_push(p_subs jsonb) returns void
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := (select value from private.config where key = 'push_url'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-push-secret', (select value from private.config where key = 'push_secret')),
    body := jsonb_build_object('subs', p_subs),
    timeout_milliseconds := 20000)
$$;

create function private.send_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare subs jsonb;
begin
  select jsonb_agg(to_jsonb(c)) into subs from private.claim_reminders() c;
  if subs is not null then perform private.call_push(subs); end if;
end $$;

-- Nur für die Edge Function "push" (service_role)
create function public.push_config() returns jsonb
language sql stable security definer set search_path = '' as
$$ select jsonb_object_agg(key, value) from private.config $$;

create function public.push_store_keys(p_public text, p_private text) returns void
language sql security definer set search_path = '' as $$
  insert into private.config values ('vapid_public', p_public), ('vapid_private', p_private)
  on conflict (key) do nothing
$$;

-- Den öffentlichen Schlüssel braucht die App, um ein Gerät anzumelden
create function public.push_public_key() returns text
language sql stable security definer set search_path = '' as
$$ select value from private.config where key = 'vapid_public' $$;

revoke all on function private.claim_reminders(timestamptz), private.call_push(jsonb),
  private.send_reminders() from public, anon, authenticated;
revoke all on function public.push_config(), public.push_store_keys(text, text),
  public.push_public_key() from public, anon, authenticated;
grant execute on function public.push_config(), public.push_store_keys(text, text) to service_role;
grant execute on function public.push_public_key() to authenticated;
grant select, delete on public.push_subscriptions to service_role;

select cron.schedule('good-stuff-erinnerungen', '*/5 * * * *', 'select private.send_reminders()');
select cron.schedule('good-stuff-aufraeumen', '17 4 * * 1',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
