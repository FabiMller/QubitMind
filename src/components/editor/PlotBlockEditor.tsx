import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { PlotBlock, PlotConfig, PlotFunction } from '../../types/models';
import { PLOT_COLORS, themedPlotColor } from '../../utils/plotColors';
import { compileFunction } from '../../utils/plotMath';
import { FunctionPlotter } from '../study/FunctionPlotter';
import { Input, Toggle, inputClass } from '../ui/Field';
import { Button } from '../ui/Button';
import { cn } from '../../utils/cn';

function NumberInput({ value, onCommit, label }: { value: number; onCommit: (v: number) => void; label: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value.replace(',', '.'));
        if (e.target.value.trim() !== '' && Number.isFinite(n)) onCommit(n);
      }}
      onBlur={() => setText(String(value))}
      className={cn(inputClass, 'h-7 w-16 px-1.5 text-center font-mono text-[0.75rem]')}
    />
  );
}

export function PlotBlockEditor({ block, onChange }: { block: PlotBlock; onChange: (b: PlotBlock) => void }) {
  const cfg = block.config;
  const set = (patch: Partial<PlotConfig>) => onChange({ ...block, config: { ...cfg, ...patch } });
  const setFn = (i: number, patch: Partial<PlotFunction>) =>
    set({ functions: cfg.functions.map((f, idx) => (idx === i ? { ...f, ...patch } : f)) });

  const addFn = () => {
    const used = new Set(cfg.functions.map((f) => f.color.toLowerCase()));
    const color = PLOT_COLORS.find((c) => !used.has(c.light.toLowerCase()))?.light ?? PLOT_COLORS[0].light;
    const name = 'fghpqr'[cfg.functions.length] ?? 'h';
    set({ functions: [...cfg.functions, { expression: `${name}(x) = `, color }] });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {cfg.functions.map((f, i) => {
          const error = f.expression.trim() ? compileFunction(f.expression).error : null;
          return (
            <div key={i}>
              <div className="flex items-center gap-2">
                <div className="flex shrink-0 gap-1">
                  {PLOT_COLORS.map((c) => (
                    <button
                      key={c.light}
                      type="button"
                      title={c.name}
                      onClick={() => setFn(i, { color: c.light })}
                      className={cn(
                        'h-3.5 w-3.5 rounded-full ring-offset-2 ring-offset-card transition',
                        f.color.toLowerCase() === c.light.toLowerCase() ? 'ring-1 ring-ink/60' : 'opacity-50 hover:opacity-100',
                      )}
                      style={{ background: themedPlotColor(c.light, true) }}
                    />
                  ))}
                </div>
                <Input
                  value={f.expression}
                  onChange={(e) => setFn(i, { expression: e.target.value })}
                  placeholder="f(x) = x^3 - 3x"
                  className={cn('h-7 flex-1 font-mono text-[0.7812rem]', error && 'border-danger/60')}
                  spellCheck={false}
                />
                <Input
                  value={f.label ?? ''}
                  onChange={(e) => setFn(i, { label: e.target.value || undefined })}
                  placeholder="Label"
                  className="h-7 w-20 text-[0.7812rem]"
                />
                <button
                  type="button"
                  onClick={() => set({ functions: cfg.functions.filter((_, idx) => idx !== i) })}
                  disabled={cfg.functions.length <= 1}
                  className="rounded p-1 text-muted hover:text-danger disabled:opacity-30"
                  aria-label="Funktion entfernen"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              {error && <p className="ml-[7.75rem] mt-1 font-mono text-[0.6875rem] text-danger">{error}</p>}
            </div>
          );
        })}
        <Button size="sm" variant="ghost" onClick={addFn} disabled={cfg.functions.length >= 6}>
          <Plus size={13} /> Funktion
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.75rem] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="font-mono">x</span>
          <NumberInput label="x min" value={cfg.xDomain[0]} onCommit={(v) => set({ xDomain: [v, cfg.xDomain[1]] })} />
          <span>bis</span>
          <NumberInput label="x max" value={cfg.xDomain[1]} onCommit={(v) => set({ xDomain: [cfg.xDomain[0], v] })} />
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="font-mono">y</span>
          <NumberInput label="y min" value={cfg.yDomain[0]} onCommit={(v) => set({ yDomain: [v, cfg.yDomain[1]] })} />
          <span>bis</span>
          <NumberInput label="y max" value={cfg.yDomain[1]} onCommit={(v) => set({ yDomain: [cfg.yDomain[0], v] })} />
        </span>
        <Toggle checked={cfg.showGrid} onChange={(v) => set({ showGrid: v })} label="Gitter" />
        <Toggle checked={Boolean(cfg.showDerivatives)} onChange={(v) => set({ showDerivatives: v })} label="Ableitungen" />
      </div>

      <FunctionPlotter config={cfg} height={230} />
    </div>
  );
}
