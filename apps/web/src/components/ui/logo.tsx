import { cn } from '@/lib/cn';

/** Шестерня: 6 зубців, суцільна, з отвором. Будується з точок, щоб форма була рівна. */
function gearPath(): string {
  const cx = 12;
  const cy = 12;
  const outer = 11.5;
  const root = 8.6;
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 * Math.PI) / 180;
    const deg = (d: number) => (d * Math.PI) / 180;
    for (const [r, off] of [
      [root, -19],
      [outer, -11],
      [outer, 11],
      [root, 19],
    ] as const) {
      const x = cx + r * Math.cos(a + deg(off));
      const y = cy + r * Math.sin(a + deg(off));
      pts.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
    }
  }
  const hole = 3.6;
  return `M${pts.join(' L')} Z M${cx + hole} ${cy} A${hole} ${hole} 0 1 0 ${cx - hole} ${cy} A${hole} ${hole} 0 1 0 ${cx + hole} ${cy} Z`;
}

const GEAR = gearPath();

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-7', className)}>
      <path d={GEAR} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="font-display text-lg font-semibold tracking-tight">AutoHex</span>
    </span>
  );
}
