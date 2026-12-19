'use client';

import type { DailyProfitBar } from '@/lib/shopLogic';
import { formatFCFA } from '@/lib/shopLogic';

interface WeeklyProfitChartProps {
  bars: DailyProfitBar[];
  tall?: boolean;
}

function formatCompactFCFA(amount: number): string {
  const abs = Math.abs(Math.round(amount));
  if (abs >= 1000) {
    const k = abs / 1000;
    const label =
      k >= 10 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, '');
    return `${amount < 0 ? '-' : ''}${label}k`;
  }
  return `${Math.round(amount)}`;
}

export function WeeklyProfitChart({ bars, tall = false }: WeeklyProfitChartProps) {
  const maxVal = Math.max(
    1,
    ...bars.map((b) => Math.max(0, b.cumulativeProfit))
  );

  const trackHeight = tall ? 'h-[190px]' : 'h-[146px]';

  return (
    <div
      className="grid grid-cols-7 items-end gap-2 pt-2 sm:gap-3"
      role="img"
      aria-label="Graphique du bénéfice cumulé des 7 derniers jours"
    >
      {bars.map((bar) => {
        const clamped = Math.max(0, bar.cumulativeProfit);
        const heightPct =
          clamped === 0 ? 10 : Math.max(18, Math.round((clamped / maxVal) * 100));

        return (
          <div
            key={bar.dateKey}
            className="flex flex-col items-center gap-2"
            title={`${bar.dayLabel} : ${formatFCFA(bar.cumulativeProfit, 'FCFA')}`}
          >
            <div className={`flex w-full flex-col justify-end ${trackHeight}`}>
              <span
                className={`mb-1.5 text-center font-mono text-[10.5px] leading-none tabular-nums sm:text-[11px] ${
                  bar.isToday
                    ? 'font-semibold text-[#1f5a38]'
                    : 'text-[#142019]/50'
                }`}
              >
                {formatCompactFCFA(bar.cumulativeProfit)}
              </span>
              <div
                className={`w-full rounded-t-sm transition-all duration-300 ${
                  bar.isToday ? 'bg-[#1f5a38]' : 'bg-[#e5e2d9]'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
            <span
              className={`text-[11px] ${
                bar.isToday
                  ? 'font-bold text-[#1f5a38]'
                  : 'font-medium text-[#142019]/50'
              }`}
            >
              {bar.isToday ? 'Auj.' : bar.dayLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}
