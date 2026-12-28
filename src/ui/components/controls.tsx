import type { ReactNode } from 'react';
import { speedLabel } from '../../shared/format';
import { SPEED_MAX, SPEED_MIN, SPEED_STEP } from '../../shared/settings';

export function Switch({ checked, onChange, label, detail, hint }: {
  checked: boolean; onChange: (checked: boolean) => void; label: string; detail?: string; hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {detail && <span className="block text-xs text-muted">{detail}</span>}
      </span>
      {hint && <kbd className="text-xs text-muted">{hint}</kbd>}
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-[18px] w-8 shrink-0 rounded-full bg-muted/50 transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-3.5 after:rounded-full after:bg-surface after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-3.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
    </label>
  );
}

const STEPS = Array.from({ length: 26 }, (_, i) => i);

/** A tape-measure slider: one tick per 0.1×, a numbered one every 0.5×. */
export function SpeedRuler({ value, onChange }: { value: number; onChange: (speed: number) => void }) {
  return (
    <div className="ruler">
      <div className="pointer-events-none absolute inset-x-0.5 top-0 h-full" aria-hidden>
        {STEPS.map((step) => {
          const major = step % 5 === 0;
          const left = `${(step / 25) * 100}%`;
          return (
            <span key={step}>
              <i className={`absolute w-px ${major ? 'h-3.5 bg-muted' : 'h-2 bg-line'}`} style={{ left, bottom: 20 }} />
              {major && (
                <b
                  className="absolute bottom-0 text-xs font-normal text-muted"
                  style={{ left, transform: `translateX(${step === 0 ? 0 : step === 25 ? -100 : -50}%)` }}
                >
                  {speedLabel(SPEED_MIN + step / 10)}
                </b>
              )}
            </span>
          );
        })}
      </div>
      <input
        type="range" min={SPEED_MIN} max={SPEED_MAX} step={SPEED_STEP} value={value}
        aria-label="Tốc độ phát" onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-4 py-10">
      <p className="text-base font-semibold">{title}</p>
      <div className="mt-1 max-w-[46ch] text-muted">{children}</div>
    </div>
  );
}
