import type { ReactNode } from 'react';

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-card/50 px-6 py-14 text-center">
      <p className="text-[0.9375rem] font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-sm text-[0.8438rem] text-muted">{children}</div>}
      {action && <div className="mt-5 flex justify-center gap-2">{action}</div>}
    </div>
  );
}
