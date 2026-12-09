-- QubitMind – Datenbank-Schema für Supabase
-- Im Supabase-Dashboard unter „SQL Editor“ → „New query“ komplett einfügen und „Run“ klicken.
-- Das Skript kann gefahrlos mehrfach ausgeführt werden.
--
-- Aufbau: Eine Tabelle je Datenart. Jede Zeile ist ein Eintrag der App (data = der Eintrag als JSON).
-- Row Level Security: Jedes Konto sieht und ändert ausschließlich seine eigenen Zeilen.

do $$
declare
  t text;
begin
  foreach t in array array[
    'folders', 'decks', 'cards', 'review_logs', 'app_meta',
    'todos', 'time_blocks', 'moods', 'journal_entries'
  ] loop
    execute format($f$
      create table if not exists public.%I (
        user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
        id         text        not null,
        data       jsonb       not null,
        updated_at timestamptz not null default now(),
        primary key (user_id, id)
      )$f$, t);

    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists "Eigene Zeilen" on public.%I', t);
    execute format($f$
      create policy "Eigene Zeilen" on public.%I
        for all to authenticated
        using (user_id = (select auth.uid()))
        with check (user_id = (select auth.uid()))
    $f$, t);
  end loop;
end $$;

-- Privater Speicher für Bilder/Videos (Karteikarten, Journal): Pfad = {user_id}/{media_id}
insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;

drop policy if exists "Eigene Medien lesen" on storage.objects;
drop policy if exists "Eigene Medien hochladen" on storage.objects;
drop policy if exists "Eigene Medien ändern" on storage.objects;
drop policy if exists "Eigene Medien löschen" on storage.objects;

create policy "Eigene Medien lesen" on storage.objects
  for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Eigene Medien hochladen" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Eigene Medien ändern" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Eigene Medien löschen" on storage.objects
  for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);
