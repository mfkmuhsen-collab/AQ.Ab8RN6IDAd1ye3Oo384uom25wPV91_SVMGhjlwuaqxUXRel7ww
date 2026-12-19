import React, { useMemo, useState } from 'react';
import { Download, Printer, RotateCcw, Search, X } from 'lucide-react';
import {
  AppSettings,
  Contract,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  PaymentRecord,
} from '../types';
import {
  exportPaymentsCSV,
  formatDateShort,
  formatMoney,
  formatMonthLabel,
  sumByCurrency,
  toDateISO,
} from '../utils/calculations';

interface PaymentsViewProps {
  payments: PaymentRecord[];
  contracts: Contract[];
  settings: AppSettings;
  onSelectContract: (contract: Contract) => void;
  onViewReceipt: (payment: PaymentRecord, contract: Contract) => void;
  onReversePayment: (payment: PaymentRecord) => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  payments,
  contracts,
  settings,
  onSelectContract,
  onViewReceipt,
  onReversePayment,
}) => {
  const today = toDateISO();
  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | 'all'>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [includeDownPayments, setIncludeDownPayments] = useState(true);

  const contractById = useMemo(
    () => new Map(contracts.map((c) => [c.id, c])),
    [contracts]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    payments.forEach((p) => set.add(p.date.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [payments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...payments]
      .filter((p) => {
        if (!includeDownPayments && p.kind === 'down_payment') return false;
        if (methodFilter !== 'all' && p.method !== methodFilter) return false;
        if (monthFilter !== 'all' && !p.date.startsWith(monthFilter)) return false;
        if (q) {
          const c = contractById.get(p.contractId);
          const hay = [
            p.receiptNo,
            c?.customerName ?? '',
            c?.itemName ?? '',
            c?.code ?? '',
            p.note ?? '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [payments, includeDownPayments, methodFilter, monthFilter, query, contractById]);

  const totals = useMemo(
    () => sumByCurrency(filtered, (p) => p.currency, (p) => p.amount),
    [filtered]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث برقم الإيصال، اسم العميل، السلعة، أو ملاحظة..."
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

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0f766e] focus:outline-none"
              aria-label="تصفية حسب الشهر"
            >
              <option value="all">كل الأشهر</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthLabel(ym)}
                </option>
              ))}
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as PaymentMethod | 'all')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0f766e] focus:outline-none"
              aria-label="تصفية حسب طريقة الدفع"
            >
              <option value="all">كل طرق الدفع</option>
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => exportPaymentsCSV(filtered, contracts, today)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير CSV
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-slate-600 select-none">
            <input
              type="checkbox"
              checked={includeDownPayments}
              onChange={(e) => setIncludeDownPayments(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0f766e]"
            />
            <span>تضمين الدفعات المقدمة</span>
          </label>

          <div className="text-slate-600">
            <span className="num font-semibold text-slate-800">{filtered.length}</span> إيصال ·
            إجمالي المقبوضات:{' '}
            <strong className="num text-emerald-700">
              {totals.length > 0
                ? totals.map((t) => formatMoney(t.amount, t.currency)).join(' / ')
                : formatMoney(0, settings.defaultCurrency)}
            </strong>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">
          لا توجد مدفوعات مطابقة للعرض.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-right text-slate-500">
                  <th className="py-3 px-4 font-medium">رقم الإيصال</th>
                  <th className="py-3 px-3 font-medium">التاريخ</th>
                  <th className="py-3 px-3 font-medium">العميل / العقد</th>
                  <th className="py-3 px-3 font-medium">البيان</th>
                  <th className="py-3 px-3 font-medium">طريقة الدفع</th>
                  <th className="py-3 px-3 font-medium">المبلغ</th>
                  <th className="py-3 px-4 text-left font-medium">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const contract = contractById.get(p.contractId);
                  return (
                    <tr key={p.id} className="transition-colors hover:bg-slate-50">
                      <td className="num py-3 px-4 font-medium text-slate-700">{p.receiptNo}</td>
                      <td className="num py-3 px-3 text-slate-600">{formatDateShort(p.date)}</td>
                      <td className="py-3 px-3">
                        {contract ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onSelectContract(contract)}
                              className="font-semibold text-slate-900 hover:text-[#0f766e] hover:underline"
                            >
                              {contract.customerName}
                            </button>
                            <div className="max-w-[200px] truncate text-[11px] text-slate-500">
                              {contract.code} · {contract.itemName}
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">عقد محذوف</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-700">
                        <div>
                          {p.kind === 'down_payment'
                            ? 'دفعة مقدمة'
                            : p.allocations.length > 0
                              ? `سداد ${p.allocations.map((a) => `#${a.installmentNumber}`).join('، ')}`
                              : 'سداد قسط'}
                        </div>
                        {p.note && (
                          <div className="max-w-[180px] truncate text-[11px] text-slate-400">
                            {p.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        {PAYMENT_METHOD_LABELS[p.method]}
                      </td>
                      <td className="num py-3 px-3 font-bold text-emerald-700">
                        {formatMoney(p.amount, p.currency)}
                      </td>
                      <td className="py-3 px-4 text-left">
                        <div className="inline-flex items-center gap-1.5">
                          {contract && (
                            <button
                              type="button"
                              onClick={() => onViewReceipt(p, contract)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                            >
                              <Printer className="h-3 w-3" />
                              إيصال
                            </button>
                          )}
                          {p.kind === 'installment' && contract && (
                            <button
                              type="button"
                              onClick={() => onReversePayment(p)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap"
                              title="إلغاء الدفعة وإرجاع الرصيد"
                            >
                              <RotateCcw className="h-3 w-3" />
                              تراجع
                            </button>
                          )}
                        </div>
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
