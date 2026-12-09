const DAY = 86_400_000;

export function startOfDay(d: Date = new Date()): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfDay(d: Date = new Date()): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function dayKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY);
}

const rtf = new Intl.RelativeTimeFormat('de', { numeric: 'auto' });

/** "heute", "morgen", "in 6 Tagen", "vor 2 Tagen" */
export function relativeDue(iso: string, now: Date = new Date()): string {
  const target = new Date(iso);
  const diffMs = target.getTime() - now.getTime();
  if (Math.abs(diffMs) < 3_600_000) {
    const min = Math.round(diffMs / 60_000);
    if (min <= 0) return 'jetzt';
    return rtf.format(min, 'minute');
  }
  const days = Math.round((startOfDay(target).getTime() - startOfDay(now).getTime()) / DAY);
  if (days === 0) return diffMs <= 0 ? 'heute' : rtf.format(Math.round(diffMs / 3_600_000), 'hour');
  if (Math.abs(days) < 31) return rtf.format(days, 'day');
  const months = Math.round(days / 30.4);
  if (Math.abs(months) < 12) return rtf.format(months, 'month');
  return rtf.format(Math.round(days / 365), 'year');
}

export const dateFmt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'short', year: 'numeric' });
