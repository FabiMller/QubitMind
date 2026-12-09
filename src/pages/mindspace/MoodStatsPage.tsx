import { useMemo, useState, type ReactNode } from 'react';
import { prefChanged } from '../../services/settings/cloudPrefs';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowRight, ArrowUpRight, X } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { FEELINGS, nearestFeeling } from '../../components/mindspace/feelings';
import { MoodColumns, MoodDistribution, MoodTrendChart } from '../../components/mindspace/MoodCharts';
import { feelingLabel, fmtScore, summarize } from '../../components/mindspace/moodStats';
import { moodStore, useMoods } from '../../services/mindspace/moods';
import { cn } from '../../utils/cn';

type Range = '7' | '30' | '90';
const RANGE_KEY = 'qubitmind:v1:moods:range';

const entryFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * MindSpace › Verlauf: Statistiken zu den gespeicherten Gefühlen (InnerFeeling › „Gefühl speichern“).
 * Zeitraum 7/30/90 Tage; Verlauf (Tagesdurchschnitt), Verteilung, Tageszeit, Wochentag, letzte Einträge.
 */
export function MoodStatsPage() {
  useAppBar('Verlauf');
  const moods = useMoods();
  const [range, setRangeState] = useState<Range>(() => (localStorage.getItem(RANGE_KEY) as Range | null) ?? '30');
  const setRange = (r: Range) => {
    localStorage.setItem(RANGE_KEY, r);
    prefChanged();
    setRangeState(r);
  };

  const days = Number(range);
  const s = useMemo(() => summarize(moods, days), [moods, days]);
  const recent = moods.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 10);

  const top = s.distribution.indexOf(Math.max(...s.distribution));
  const delta = s.avg !== null && s.prevAvg !== null ? s.avg - s.prevAvg : null;

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] md:text-[1.75rem]">Verlauf</h1>
          <p className="text-[0.875rem] text-muted">Wie du dich in den letzten {days} Tagen gefühlt hast</p>
        </div>
        <SegmentedControl<Range>
          className="shrink-0 whitespace-nowrap"
          value={range}
          onChange={setRange}
          options={[
            { value: '7', label: '7 Tage' },
            { value: '30', label: '30 Tage' },
            { value: '90', label: '90 Tage' },
          ]}
        />
      </header>

      {moods.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-card/50 px-6 py-12 text-center">
          <p className="text-[0.9375rem] font-medium">Noch keine Gefühle gespeichert</p>
          <p className="mt-1 text-[0.875rem] text-muted">Speichere unter InnerFeeling, wie du dich gerade fühlst – alle 30 Minuten ist ein neuer Eintrag möglich.</p>
          <div className="mt-4 flex justify-center gap-2">
            <Link to="/mindspace/inner-feeling">
              <Button variant="primary">Gefühl festhalten</Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Kennzahlen */}
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Ø Stimmung">
              {s.avg === null ? (
                '–'
              ) : (
                <>
                  {feelingLabel(s.avg)} <span className="text-[0.9375rem] font-normal text-muted">{fmtScore(s.avg)} / 5</span>
                </>
              )}
              {delta !== null && <Delta value={delta} days={days} />}
            </StatTile>
            <StatTile label="Einträge" hint={s.daysTracked ? `Ø ${(s.entries.length / s.daysTracked).toLocaleString('de-DE', { maximumFractionDigits: 1 })} pro erfasstem Tag` : undefined}>
              {s.entries.length}
            </StatTile>
            <StatTile label="Tage erfasst" hint={`von ${days} Tagen`}>
              {s.daysTracked}
            </StatTile>
            <StatTile
              label="Häufigstes Gefühl"
              hint={s.entries.length ? `${Math.round((s.distribution[top] / s.entries.length) * 100)} % der Einträge` : undefined}
            >
              {s.entries.length ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: FEELINGS[top].accent }} aria-hidden />
                  {FEELINGS[top].label}
                </span>
              ) : (
                '–'
              )}
            </StatTile>
          </div>

          <Card title="Stimmung im Verlauf" subtitle="Linie = Tagesdurchschnitt · Punkte = einzelne Einträge">
            <MoodTrendChart days={s.days} />
          </Card>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card title="Verteilung" subtitle="Anteil der Einträge je Gefühl">
              <MoodDistribution distribution={s.distribution} />
            </Card>
            <Card title="Nach Tageszeit" subtitle="Ø Stimmung (1 = Schlecht … 5 = Sehr gut)">
              <MoodColumns buckets={s.byTimeOfDay} />
            </Card>
            <Card title="Nach Wochentag" subtitle="Ø Stimmung (1 = Schlecht … 5 = Sehr gut)">
              <MoodColumns buckets={s.byWeekday} />
            </Card>
            <Card title="Letzte Einträge">
              <ul className="-mx-1">
                {recent.map((e) => {
                  const f = nearestFeeling(e.value);
                  return (
                    <li key={e.id} className="group flex items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-ink/[0.03]">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.accent }} aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-[0.875rem] text-ink">
                        {f.label} <span className="text-muted">· {fmtScore(e.value)}</span>
                      </span>
                      <span className="shrink-0 text-[0.75rem] tabular-nums text-muted">{entryFmt.format(new Date(e.created_at))}</span>
                      <button
                        type="button"
                        onClick={() => void moodStore.remove(e.id)}
                        aria-label="Eintrag löschen"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-ink/[0.05] hover:text-danger md:opacity-0 md:group-hover:opacity-100"
                      >
                        <X size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4 md:p-5">
      <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
      {subtitle && <p className="mb-4 text-[0.75rem] text-muted">{subtitle}</p>}
      {!subtitle && <div className="mb-3" />}
      {children}
    </section>
  );
}

function StatTile({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3.5">
      <div className="text-[0.75rem] text-muted">{label}</div>
      <div className="mt-1 text-[1.375rem] font-semibold leading-tight tracking-[-0.01em]">{children}</div>
      {hint && <div className="mt-0.5 text-[0.75rem] text-muted">{hint}</div>}
    </div>
  );
}

/** Trend ggü. dem gleich langen Zeitraum davor (Pfeil + Text, nicht nur Farbe) */
function Delta({ value, days }: { value: number; days: number }) {
  const flat = Math.abs(value) < 0.05;
  const Icon = flat ? ArrowRight : value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={cn('mt-0.5 flex items-center gap-1 text-[0.75rem] font-normal', flat ? 'text-muted' : value > 0 ? 'text-ink/85' : 'text-danger')}>
      <Icon size={13} />
      {flat ? 'unverändert' : `${value > 0 ? '+' : '−'}${Math.abs(value).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`} ggü. den {days} Tagen davor
    </div>
  );
}
