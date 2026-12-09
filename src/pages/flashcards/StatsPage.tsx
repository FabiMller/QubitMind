import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRepoQuery } from '../../services/repository/RepositoryProvider';
import type { ReviewLog } from '../../types/models';
import { addDays, dayKey, startOfDay } from '../../utils/date';
import { PageHeader } from '../../components/ui/PageHeader';
import { EmptyState } from '../../components/ui/EmptyState';
import { cn } from '../../utils/cn';
import { useAppBar } from '../../components/layout/AppBarContext';

const WEEKS = 26;
const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const monthFmt = new Intl.DateTimeFormat('de-DE', { month: 'short' });

export function StatsPage() {
  const { data } = useRepoQuery(async (repo) => {
    const [logs, cards, decks, folders] = await Promise.all([
      repo.listReviewLogs(),
      repo.listCards(),
      repo.listDecks(),
      repo.listFolders(),
    ]);
    return { logs, cards, decks, folders };
  });

  useAppBar('Statistiken');
  const stats = useMemo(() => {
    if (!data) return null;
    const { logs, cards } = data;
    const perDay = new Map<string, ReviewLog[]>();
    for (const l of logs) {
      const k = dayKey(l.reviewed_at);
      const arr = perDay.get(k) ?? [];
      arr.push(l);
      perDay.set(k, arr);
    }
    const today = startOfDay();
    const since30 = addDays(today, -29).toISOString();
    const last30 = logs.filter((l) => l.reviewed_at >= since30);
    const success = (ls: ReviewLog[]) => (ls.length ? ls.filter((l) => l.rating >= 3).length / ls.length : null);

    // Streak
    let streak = 0;
    for (let d = today; ; d = addDays(d, -1)) {
      if (perDay.has(dayKey(d))) streak++;
      else if (dayKey(d) !== dayKey(today)) break;
      if (streak > 3650) break;
      if (!perDay.has(dayKey(d)) && dayKey(d) === dayKey(today)) continue;
    }

    // Prognose der nächsten 14 Tage
    const forecast = Array.from({ length: 14 }, (_, i) => ({ date: addDays(today, i), count: 0 }));
    for (const c of cards) {
      if (c.srs_state.state === 'new') continue;
      const due = startOfDay(new Date(c.srs_state.due_date));
      const idx = Math.max(0, Math.round((due.getTime() - today.getTime()) / 86_400_000));
      if (idx < 14) forecast[idx].count++;
    }

    const totalMs = last30.reduce((a, l) => a + l.elapsed_ms, 0);
    return {
      perDay,
      total: logs.length,
      last30: last30.length,
      successAll: success(logs),
      success30: success(last30),
      streak,
      avgSeconds: last30.length ? totalMs / last30.length / 1000 : null,
      forecast,
      mature: cards.filter((c) => c.srs_state.state === 'review' && c.srs_state.interval_days >= 21).length,
      young: cards.filter((c) => c.srs_state.state === 'review' && c.srs_state.interval_days < 21).length,
      learning: cards.filter((c) => c.srs_state.state === 'learning' || c.srs_state.state === 'relearning').length,
      fresh: cards.filter((c) => c.srs_state.state === 'new').length,
    };
  }, [data]);

  if (!stats) return null;

  return (
    <>
      <PageHeader title="Statistiken" description="Basierend auf allen Bewertungen, die du in QubitMind abgegeben hast." />

      <dl className="mb-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
        <Metric label="Wiederholungen (30 T.)" value={stats.last30} />
        <Metric label="Erfolgsquote (30 T.)" value={pct(stats.success30)} hint={`gesamt ${pct(stats.successAll)}`} />
        <Metric label="Lernserie" value={`${stats.streak} ${stats.streak === 1 ? 'Tag' : 'Tage'}`} />
        <Metric label="Ø Zeit / Karte" value={stats.avgSeconds !== null ? `${stats.avgSeconds.toFixed(1).replace('.', ',')} s` : '—'} />
      </dl>

      <Section title="Aktivität" subtitle={`Letzte ${WEEKS} Wochen`}>
        <Heatmap perDay={stats.perDay} />
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="Tägliche Wiederholungen" subtitle="Letzte 30 Tage">
          {stats.total === 0 ? (
            <EmptyState title="Noch keine Wiederholungen">Starte eine Lernsitzung – hier erscheint dann dein Verlauf.</EmptyState>
          ) : (
            <DailyBars perDay={stats.perDay} />
          )}
        </Section>
        <Section title="Prognose" subtitle="Fällige Karten, nächste 14 Tage">
          <ForecastBars forecast={stats.forecast} />
        </Section>
      </div>

      <Section title="Kartenbestand">
        <CardDistribution fresh={stats.fresh} learning={stats.learning} young={stats.young} mature={stats.mature} />
      </Section>

      <Section title="Deine Bibliothek" subtitle="Gespeichert lokal auf diesem Gerät">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
          <Metric label="Ordner" value={data!.folders.length} />
          <Metric label="Decks" value={data!.decks.length} />
          <Metric label="Karten" value={data!.cards.length} />
          <Metric label="Bewertungen" value={stats.total} />
        </dl>
      </Section>
    </>
  );
}

function pct(v: number | null) {
  return v === null ? '—' : `${Math.round(v * 100)}%`;
}

function Metric({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="bg-card px-5 py-4">
      <dt className="text-[0.6875rem] text-muted">{label}</dt>
      <dd className="mt-0.5 text-[1.375rem] font-semibold tabular-nums tracking-[-0.02em]">{value}</dd>
      {hint && <dd className="text-[0.6875rem] text-muted">{hint}</dd>}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="text-[1.0625rem] font-semibold tracking-[-0.015em]">{title}</h2>
        {subtitle && <span className="text-[0.75rem] text-muted">{subtitle}</span>}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Heatmap ---------------- */

function level(count: number, max: number): number {
  if (count === 0) return 0;
  const r = count / Math.max(1, max);
  if (r <= 0.25) return 1;
  if (r <= 0.5) return 2;
  if (r <= 0.75) return 3;
  return 4;
}

const levelClass = ['bg-ink/[0.06]', 'bg-accent-fg/25', 'bg-accent-fg/45', 'bg-accent-fg/70', 'bg-accent-fg'];

function Heatmap({ perDay }: { perDay: Map<string, ReviewLog[]> }) {
  const [hover, setHover] = useState<{ date: Date; count: number } | null>(null);
  // Schmale Bildschirme: rechts beginnen, damit die letzten Wochen sichtbar sind
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);
  const today = startOfDay();
  // Wochen beginnen am Montag
  const weekday = (today.getDay() + 6) % 7;
  const start = addDays(today, -weekday - (WEEKS - 1) * 7);
  const days = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i));
  const counts = days.map((d) => perDay.get(dayKey(d))?.length ?? 0);
  const max = Math.max(...counts, 1);

  const months: Array<{ col: number; label: string }> = [];
  for (let w = 0; w < WEEKS; w++) {
    const d = days[w * 7];
    if (w === 0 || d.getDate() <= 7) {
      const label = monthFmt.format(d);
      if (!months.length || months[months.length - 1].label !== label) months.push({ col: w, label });
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <div ref={scrollRef} className="overflow-x-auto scrollbar-thin">
        <div className="inline-grid gap-[0.1875rem]" style={{ gridTemplateColumns: `24px repeat(${WEEKS}, 12px)` }}>
          <span />
          {Array.from({ length: WEEKS }, (_, w) => {
            const m = months.find((x) => x.col === w);
            return (
              <span key={`m${w}`} className="h-4 whitespace-nowrap text-[0.625rem] text-muted">
                {m?.label ?? ''}
              </span>
            );
          })}
          {Array.from({ length: 7 }, (_, row) => (
            <Row key={row} row={row} days={days} counts={counts} max={max} today={today} onHover={setHover} />
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-[0.6875rem] text-muted">
        <span className="font-mono">
          {hover ? `${dayFmt.format(hover.date)} · ${hover.count} ${hover.count === 1 ? 'Wiederholung' : 'Wiederholungen'}` : ' '}
        </span>
        <span className="flex items-center gap-1">
          weniger
          {levelClass.map((c, i) => (
            <span key={i} className={cn('h-[0.625rem] w-[0.625rem] rounded-[2px]', c)} />
          ))}
          mehr
        </span>
      </div>
    </div>
  );
}

const rowLabels = ['Mo', '', 'Mi', '', 'Fr', '', ''];

function Row({
  row,
  days,
  counts,
  max,
  today,
  onHover,
}: {
  row: number;
  days: Date[];
  counts: number[];
  max: number;
  today: Date;
  onHover: (v: { date: Date; count: number } | null) => void;
}) {
  return (
    <>
      <span className="text-[0.625rem] leading-[0.75rem] text-muted">{rowLabels[row]}</span>
      {Array.from({ length: WEEKS }, (_, w) => {
        const i = w * 7 + row;
        const d = days[i];
        if (d > today) return <span key={w} className="h-3 w-3" />;
        return (
          <span
            key={w}
            onMouseEnter={() => onHover({ date: d, count: counts[i] })}
            onMouseLeave={() => onHover(null)}
            className={cn('h-3 w-3 rounded-[2px]', levelClass[level(counts[i], max)])}
          />
        );
      })}
    </>
  );
}

/* ---------------- Balken ---------------- */

function DailyBars({ perDay }: { perDay: Map<string, ReviewLog[]> }) {
  const today = startOfDay();
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const data = days.map((d) => {
    const logs = perDay.get(dayKey(d)) ?? [];
    return { date: d, total: logs.length, again: logs.filter((l) => l.rating === 1).length };
  });
  const max = Math.max(...data.map((d) => d.total), 1);
  return <Bars data={data.map((d) => ({ date: d.date, value: d.total, sub: d.again }))} max={max} subLabel="davon Nochmal" />;
}

function ForecastBars({ forecast }: { forecast: Array<{ date: Date; count: number }> }) {
  const max = Math.max(...forecast.map((f) => f.count), 1);
  return <Bars data={forecast.map((f) => ({ date: f.date, value: f.count }))} max={max} />;
}

function Bars({
  data,
  max,
  subLabel,
}: {
  data: Array<{ date: Date; value: number; sub?: number }>;
  max: number;
  subLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const h = hover !== null ? data[hover] : null;
  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <div className="flex h-32 items-end gap-[0.1875rem]">
        {data.map((d, i) => (
          <div
            key={i}
            className="flex h-full flex-1 cursor-default flex-col justify-end"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <div
              className={cn('relative w-full overflow-hidden rounded-t-[2px] transition-colors', hover === i ? 'bg-accent-fg' : 'bg-accent-fg/60')}
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 2 : 0 }}
            >
              {d.sub ? <div className="absolute inset-x-0 bottom-0 bg-ink/25" style={{ height: `${(d.sub / d.value) * 100}%` }} /> : null}
            </div>
            {!d.value && <div className="h-px w-full bg-line" />}
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-between font-mono text-[0.6875rem] text-muted">
        <span>{h ? `${dayFmt.format(h.date)} · ${h.value}${h.sub !== undefined && subLabel ? ` (${h.sub} ${subLabel})` : ''}` : dayFmt.format(data[0].date)}</span>
        {!h && <span>{dayFmt.format(data[data.length - 1].date)}</span>}
      </div>
    </div>
  );
}

function CardDistribution({ fresh, learning, young, mature }: { fresh: number; learning: number; young: number; mature: number }) {
  const total = fresh + learning + young + mature;
  const parts = [
    { label: 'Neu', value: fresh, cls: 'bg-ink/[0.08]' },
    { label: 'Lernen', value: learning, cls: 'bg-accent-fg/30' },
    { label: 'Jung (< 21 T.)', value: young, cls: 'bg-accent-fg/60' },
    { label: 'Reif (≥ 21 T.)', value: mature, cls: 'bg-accent-fg' },
  ];
  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-ink/[0.04]">
        {total > 0 && parts.map((p) => <div key={p.label} className={p.cls} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-[0.7812rem]">
        {parts.map((p) => (
          <span key={p.label} className="inline-flex items-center gap-2">
            <span className={cn('h-2.5 w-2.5 rounded-[2px]', p.cls)} />
            <span className="text-muted">{p.label}</span>
            <span className="font-mono tabular-nums">{p.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
