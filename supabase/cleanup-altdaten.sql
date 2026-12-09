-- QubitMind – Altdaten aus der Datenbank entfernen (einmalig)
--
-- Hintergrund: Eine frühere Version hat bei der ersten Anmeldung alle lokalen Daten des Browsers
-- (Test-/Beispieldaten aus der Zeit vor der Cloud) hochgeladen. Dieses Skript löscht genau diese.
--
-- Regel je Konto: Zeitpunkt des ersten Uploads = frühestes updated_at in allen Tabellen.
-- Gelöscht wird alles, was VOR diesem Zeitpunkt erstellt wurde (created_at bzw. reviewed_at im Eintrag).
-- Was du danach in der App neu angelegt hast, bleibt erhalten.
-- app_meta (Profil u. Ä.): gelöscht, wenn es in der ersten Minute nach dem Upload geschrieben wurde.
--
-- Ausführen: Supabase-Dashboard → SQL Editor → New query → einfügen → Run.
-- Ergebnis: Tabelle mit den verbleibenden Zeilen je Tabelle. Bilder bitte separat unter Storage löschen.

do $$
declare
  tabs   text[] := array['folders','decks','cards','review_logs','todos','time_blocks','moods','journal_entries','app_meta'];
  t      text;
  u      uuid;
  m      timestamptz;
  cutoff timestamptz;
  n      bigint;
begin
  for u in select id from auth.users loop
    cutoff := null;
    foreach t in array tabs loop
      execute format('select min(updated_at) from public.%I where user_id = $1', t) into m using u;
      if m is not null and (cutoff is null or m < cutoff) then
        cutoff := m;
      end if;
    end loop;
    continue when cutoff is null;
    raise notice 'Konto %: erster Upload um %', u, cutoff;

    foreach t in array tabs loop
      if t = 'app_meta' then
        execute format('delete from public.%I where user_id = $1 and updated_at < $2 + interval ''1 minute''', t)
          using u, cutoff;
      else
        execute format(
          $f$delete from public.%I
             where user_id = $1
               and coalesce((data->>%L)::timestamptz, '-infinity'::timestamptz) < $2$f$,
          t, case when t = 'review_logs' then 'reviewed_at' else 'created_at' end)
          using u, cutoff;
      end if;
      get diagnostics n = row_count;
      raise notice '  %: % Zeilen gelöscht', t, n;
    end loop;
  end loop;
end $$;

select 'folders' as tabelle, count(*) as verbleibend from public.folders
union all select 'decks', count(*) from public.decks
union all select 'cards', count(*) from public.cards
union all select 'review_logs', count(*) from public.review_logs
union all select 'todos', count(*) from public.todos
union all select 'time_blocks', count(*) from public.time_blocks
union all select 'moods', count(*) from public.moods
union all select 'journal_entries', count(*) from public.journal_entries
union all select 'app_meta', count(*) from public.app_meta;
