# good stuff

Jeden Abend drei gute Sachen, zusammen mit deinen Leuten. Jede Person hat ein Haus in einer Straße. Wer geschrieben hat, hat Licht an.

Web-App mit React und Vite, Daten und Push-Nachrichten laufen über Supabase.

## Entwickeln

```
npm install
npm run dev      # lokal starten
npm run build    # prüfen und bauen
```

## Online stellen

In Vercel dieses Repo importieren. Vite wird erkannt, Umgebungsvariablen braucht es nicht.

Danach in Supabase unter *Authentication*:

1. *URL Configuration*: Site URL auf die Vercel-Adresse setzen.
2. *Sign In / Providers > Email*: „Confirm email“ ausschalten. Der eingebaute Mailversand von Supabase schickt nur an Teammitglieder, deine Freundinnen kämen sonst nicht rein.

Wer sich lieber per Mail bestätigen lassen will, trägt stattdessen einen eigenen SMTP-Dienst ein.

## Supabase

| Datei | Inhalt |
| --- | --- |
| `supabase/01_schema.sql` | Tabellen, Zugriffsregeln, Gruppenfunktionen |
| `supabase/02_push.sql` | Erinnerungen, alle 5 Minuten geprüft |
| `supabase/functions/push` | verschickt die Nachrichten (ohne JWT-Prüfung deployt, prüft selbst) |
| `supabase/tests/rules.sql` | Test der Zugriffsregeln in einer lokalen Wegwerf-Datenbank |

Schema, Erinnerungen und Function sind im Projekt `goodstuffsvea` schon eingespielt. Die Push-Schlüssel hat die Function selbst erzeugt, sie liegen in `private.config` und gehören nicht ins Repo.

Passwort vergessen? Im SQL Editor ein neues setzen:

```sql
update auth.users set encrypted_password = extensions.crypt('NEUES-PASSWORT', extensions.gen_salt('bf'))
where email = 'name@example.com';
```

## Regeln, die überall gelten

- Ein Tag endet um 5 Uhr morgens (`src/day.ts` und `private.logical_day`).
- Andere sehen nur Geteiltes aus der gemeinsamen Gruppe, und erst ab dem Tag, an dem sie dazukamen.
- „Fürs nächste Mal“ ist privat, außer man teilt es.
- Keine Streaks, keine Ranglisten, keine Like-Zahlen.
