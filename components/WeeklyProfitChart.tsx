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

  const trackHeight = tall ? 'h-[196px]' : 'h-[158px]';

  return (
    <div
      className="relative pt-3"
      role="img"
      aria-label="Graphique du bénéfice cumulé des 7 derniers jours"
    >
      {/* Subtle horizontal SaaS gridlines */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-3 flex flex-col justify-between ${trackHeight}`}
      >
        <div className="border-t border-dashed border-[#171715]/[0.07]" />
        <div className="border-t border-dashed border-[#171715]/[0.07]" />
        <div className="border-t border-[#171715]/[0.09]" />
      </div>

      <div className="relative grid grid-cols-7 items-end gap-2 sm:gap-3.5">
        {bars.map((bar) => {
          const clamped = Math.max(0, bar.cumulativeProfit);
          const heightPct =
            clamped === 0 ? 6 : Math.max(16, Math.round((clamped / maxVal) * 92));

          return (
            <div
              key={bar.dateKey}
              className="group flex flex-col items-center gap-2"
              title={`${bar.dayLabel} : ${formatFCFA(bar.cumulativeProfit, 'FCFA')}`}
            >
              <div className={`flex w-full flex-col justify-end ${trackHeight}`}>
                <span
                  className={`mb-1.5 text-center font-mono text-[10.5px] leading-none tabular-nums transition-colors sm:text-[11px] ${
                    bar.isToday
                      ? 'font-semibold text-[#3D7A3E]'
                      : 'text-[#8f8d87] group-hover:text-[#171715]'
                  }`}
                >
                  {formatCompactFCFA(bar.cumulativeProfit)}
                </span>
                <div
                  className={`w-full rounded-t-md transition-all duration-300 ${
                    bar.isToday
                      ? 'bg-gradient-to-b from-[#4c944d] to-[#2f6030] shadow-[0_6px_14px_-6px_rgba(61,122,62,0.5)]'
                      : 'bg-[#e6e5df] group-hover:bg-[#cfcec6]'
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>
              <span
                className={`text-[11px] tracking-[0.01em] ${
                  bar.isToday
                    ? 'font-bold text-[#3D7A3E]'
                    : 'font-medium text-[#8f8d87] group-hover:text-[#171715]'
                }`}
              >
                {bar.isToday ? 'Auj.' : bar.dayLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
