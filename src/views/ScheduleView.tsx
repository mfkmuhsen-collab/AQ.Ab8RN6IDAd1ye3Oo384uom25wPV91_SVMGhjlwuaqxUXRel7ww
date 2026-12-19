import React, { useMemo, useState } from 'react';
import { Copy, MessageCircle, Search, X } from 'lucide-react';
import { AppSettings, Contract, Installment } from '../types';
import {
  addMonthsISO,
  buildReminderMessage,
  buildWhatsAppHref,
  diffDaysISO,
  formatDateShort,
  formatMoney,
  getContractMetrics,
  getInstallmentRemaining,
  getInstallmentStatusText,
  sumByCurrency,
  toDateISO,
} from '../utils/calculations';

type ScheduleBucket =
  | 'unpaid'
  | 'overdue'
  | 'today'
  | 'week'
  | 'this_month'
  | 'next_month'
  | 'paid';

interface ScheduleViewProps {
  contracts: Contract[];
  settings: AppSettings;
  onSelectContract: (contract: Contract) => void;
  onPay: (contract: Contract, installment: Installment) => void;
  onCopyText: (text: string, feedback?: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  contracts,
  settings,
  onSelectContract,
  onPay,
  onCopyText,
}) => {
  const today = toDateISO();
  const thisMonthYM = today.slice(0, 7);
  const nextMonthYM = addMonthsISO(`${thisMonthYM}-01`, 1).slice(0, 7);

  const [bucket, setBucket] = useState<ScheduleBucket>('unpaid');
  const [query, setQuery] = useState('');

  const allRows = useMemo(() => {
    const rows: Array<{
      contract: Contract;
      installment: Installment;
      remaining: number;
      diffDays: number;
      isPaid: boolean;
      contractRemaining: number;
    }> = [];

    for (const contract of contracts) {
      const m = getContractMetrics(contract, today, settings.dueSoonDays);
      for (const inst of contract.installments) {
        const rem = getInstallmentRemaining(inst, contract.currency);
        rows.push({
          contract,
          installment: inst,
          remaining: rem,
          diffDays: diffDaysISO(today, inst.dueDate),
          isPaid: rem <= 0.0001,
          contractRemaining: m.remainingAmount,
        });
      }
    }

    return rows;
  }, [contracts, today, settings.dueSoonDays]);

  const counts = useMemo(() => {
    const c = {
      unpaid: 0,
      overdue: 0,
      today: 0,
      week: 0,
      this_month: 0,
      next_month: 0,
      paid: 0,
    };
    for (const r of allRows) {
      if (r.isPaid) {
        c.paid++;
        continue;
      }
      c.unpaid++;
      if (r.diffDays < 0) c.overdue++;
      if (r.diffDays === 0) c.today++;
      if (r.diffDays >= 0 && r.diffDays <= 7) c.week++;
      if (r.installment.dueDate.startsWith(thisMonthYM)) c.this_month++;
      if (r.installment.dueDate.startsWith(nextMonthYM)) c.next_month++;
    }
    return c;
  }, [allRows, thisMonthYM, nextMonthYM]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows
      .filter((r) => {
        if (bucket === 'paid') {
          if (!r.isPaid) return false;
        } else {
          if (r.isPaid) return false;
          if (bucket === 'overdue' && r.diffDays >= 0) return false;
          if (bucket === 'today' && r.diffDays !== 0) return false;
          if (bucket === 'week' && (r.diffDays < 0 || r.diffDays > 7)) return false;
          if (bucket === 'this_month' && !r.installment.dueDate.startsWith(thisMonthYM)) return false;
          if (bucket === 'next_month' && !r.installment.dueDate.startsWith(nextMonthYM)) return false;
        }

        if (q) {
          const hay = `${r.contract.customerName} ${r.contract.customerPhone} ${r.contract.itemName} ${r.contract.code}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        bucket === 'paid'
          ? (b.installment.paidDate ?? b.installment.dueDate).localeCompare(
              a.installment.paidDate ?? a.installment.dueDate
            )
          : a.installment.dueDate.localeCompare(b.installment.dueDate)
      );
  }, [allRows, bucket, query, thisMonthYM, nextMonthYM]);

  const totals = useMemo(
    () =>
      sumByCurrency(
        filtered,
        (r) => r.contract.currency,
        (r) => (bucket === 'paid' ? r.installment.amount : r.remaining)
      ),
    [filtered, bucket]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث باسم العميل أو السلعة أو رقم العقد..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="مسح البحث"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="text-xs text-slate-600">
            <span>
              {filtered.length} قسط ·{' '}
              {bucket === 'paid' ? 'إجمالي المسدد: ' : 'إجمالي المستحق: '}
            </span>
            <strong className="num text-slate-900">
              {totals.length > 0
                ? totals.map((t) => formatMoney(t.amount, t.currency)).join(' / ')
                : formatMoney(0, settings.defaultCurrency)}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'unpaid', label: 'كل غير المسدد', count: counts.unpaid },
              { id: 'overdue', label: 'متأخرة', count: counts.overdue },
              { id: 'today', label: 'اليوم', count: counts.today },
              { id: 'week', label: 'خلال 7 أيام', count: counts.week },
              { id: 'this_month', label: 'هذا الشهر', count: counts.this_month },
              { id: 'next_month', label: 'الشهر القادم', count: counts.next_month },
              { id: 'paid', label: 'مسددة', count: counts.paid },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setBucket(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                bucket === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}{' '}
              <span className="num text-[11px] opacity-70">({item.count})</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
          لا توجد أقساط ضمن هذه الفترة حالياً.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-right text-slate-500">
                  <th className="py-3 px-4 font-medium">تاريخ الاستحقاق</th>
                  <th className="py-3 px-3 font-medium">العميل</th>
                  <th className="py-3 px-3 font-medium">السلعة</th>
                  <th className="py-3 px-3 font-medium">القسط</th>
                  <th className="py-3 px-3 font-medium">المطلوب</th>
                  <th className="py-3 px-3 font-medium">المتبقي</th>
                  <th className="py-3 px-3 font-medium">الحالة</th>
                  <th className="py-3 px-4 text-left font-medium">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((row) => {
                  const cur = row.contract.currency;
                  const st = getInstallmentStatusText(
                    row.installment,
                    cur,
                    today,
                    settings.dueSoonDays
                  );
                  const msg = buildReminderMessage({
                    template: settings.reminderTemplate,
                    settings,
                    contract: row.contract,
                    installment: row.installment,
                    remainingTotal: row.contractRemaining,
                  });

                  return (
                    <tr key={row.installment.id} className="transition-colors hover:bg-slate-50">
                      <td className="num py-3 px-4 font-medium text-slate-800">
                        {formatDateShort(row.installment.dueDate)}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => onSelectContract(row.contract)}
                          className="font-semibold text-slate-900 hover:text-[#0f766e] hover:underline"
                        >
                          {row.contract.customerName}
                        </button>
                        <div className="num text-[11px] text-slate-400">{row.contract.code}</div>
                      </td>
                      <td className="py-3 px-3 max-w-[210px] truncate text-slate-700">
                        {row.contract.itemName}
                      </td>
                      <td className="num py-3 px-3 text-slate-600">
                        #{row.installment.number} / {row.contract.installments.length}
                      </td>
                      <td className="num py-3 px-3 text-slate-800">
                        {formatMoney(row.installment.amount, cur)}
                      </td>
                      <td className="num py-3 px-3 font-bold text-slate-900">
                        {row.isPaid ? '0' : formatMoney(row.remaining, cur)}
                      </td>
                      <td className="py-3 px-3">
                        <div className={st.toneClass}>{st.label}</div>
                        {st.subtext && (
                          <div className="text-[10px] text-slate-500">{st.subtext}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-left">
                        {!row.isPaid ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPay(row.contract, row.installment)}
                              className="rounded-md bg-[#0f766e] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap"
                            >
                              تسديد
                            </button>
                            <a
                              href={buildWhatsAppHref(row.contract.customerPhone, msg)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-md border border-slate-200 p-1.5 text-emerald-700 hover:bg-emerald-50"
                              title="تذكير واتساب"
                              aria-label="تذكير واتساب"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => onCopyText(msg, 'تم نسخ رسالة التذكير.')}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="نسخ التذكير"
                              aria-label="نسخ التذكير"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectContract(row.contract)}
                            className="text-[11px] font-medium text-[#0f766e] hover:underline whitespace-nowrap"
                          >
                            فتح العقد
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
