import React from 'react';
import { CurrencyCode } from '../types';
import { formatMoney } from '../utils/calculations';

interface CurrencyTotalsProps {
  entries: Array<{ currency: CurrencyCode; amount: number }>;
  fallbackCurrency: CurrencyCode;
  size?: 'lg' | 'md' | 'sm';
  toneClass?: string;
}

export const CurrencyTotals: React.FC<CurrencyTotalsProps> = ({
  entries,
  fallbackCurrency,
  size = 'lg',
  toneClass = 'text-slate-900',
}) => {
  const nonZero = entries.filter((e) => Math.abs(e.amount) > 0.0001);
  const display = nonZero.length > 0 ? nonZero : [{ currency: fallbackCurrency, amount: 0 }];

  const singleSize =
    size === 'lg'
      ? 'text-2xl font-bold tracking-tight'
      : size === 'md'
        ? 'text-lg font-bold tracking-tight'
        : 'text-sm font-semibold';

  const multiSize =
    size === 'lg'
      ? 'text-[1.12rem] font-bold leading-snug'
      : size === 'md'
        ? 'text-[0.95rem] font-bold leading-snug'
        : 'text-xs font-semibold leading-snug';

  if (display.length === 1) {
    return (
      <div className={`num ${singleSize} ${toneClass}`} dir="ltr">
        <span className="inline-block" dir="rtl">
          {formatMoney(display[0].amount, display[0].currency)}
        </span>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-0.5 ${toneClass}`}>
      {display.map((entry, idx) => (
        <div
          key={entry.currency}
          className={`num ${multiSize} ${idx > 0 ? 'opacity-85' : ''}`}
          dir="rtl"
        >
          {formatMoney(entry.amount, entry.currency)}
        </div>
      ))}
    </div>
  );
};
