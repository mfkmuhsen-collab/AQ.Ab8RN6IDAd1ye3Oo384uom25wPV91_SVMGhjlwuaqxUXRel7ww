import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  CURRENCIES,
  Contract,
  Installment,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
} from '../types';
import {
  formatDateShort,
  formatMoney,
  getContractMetrics,
  getInstallmentRemaining,
  previewPaymentAllocations,
  roundCurrency,
  toDateISO,
} from '../utils/calculations';

interface PaymentModalProps {
  open: boolean;
  contract: Contract | null;
  targetInstallment?: Installment | null;
  onClose: () => void;
  onConfirm: (params: {
    contractId: string;
    amount: number;
    date: string;
    method: PaymentMethod;
    note?: string;
    targetInstallmentId?: string;
    openReceiptAfter: boolean;
  }) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  open,
  contract,
  targetInstallment,
  onClose,
  onConfirm,
}) => {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toDateISO());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [openReceiptAfter, setOpenReceiptAfter] = useState(false);
  const [error, setError] = useState('');

  const metrics = useMemo(
    () => (contract ? getContractMetrics(contract) : null),
    [contract]
  );

  const suggestedInstallment = targetInstallment ?? metrics?.nextDueInstallment ?? null;
  const targetRemaining =
    contract && suggestedInstallment
      ? getInstallmentRemaining(suggestedInstallment, contract.currency)
      : metrics?.remainingAmount ?? 0;

  useEffect(() => {
    if (!open || !contract) return;
    setError('');
    setDate(toDateISO());
    setMethod('cash');
    setNote('');
    setOpenReceiptAfter(false);
    setAmount(targetRemaining > 0 ? String(targetRemaining) : '');
  }, [open, contract, targetRemaining]);

  const parsedAmount = contract
    ? roundCurrency(Math.max(0, Number(amount) || 0), contract.currency)
    : 0;

  const allocations = useMemo(() => {
    if (!contract || parsedAmount <= 0) return [];
    return previewPaymentAllocations(contract, parsedAmount, targetInstallment?.id);
  }, [contract, parsedAmount, targetInstallment]);

  if (!open || !contract || !metrics) return null;

  const cur = contract.currency;
  const maxAllowed = metrics.remainingAmount;
  const stepValue = CURRENCIES[cur]?.step ?? 1;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) {
      setError('يرجى إدخال مبلغ دفع أكبر من صفر.');
      return;
    }
    if (parsedAmount > maxAllowed + 0.001) {
      setError(`المبلغ يتجاوز إجمالي المتبقي على العقد (${formatMoney(maxAllowed, cur)}).`);
      return;
    }
    onConfirm({
      contractId: contract.id,
      amount: Math.min(parsedAmount, maxAllowed),
      date,
      method,
      note: note.trim() || undefined,
      targetInstallmentId: targetInstallment?.id,
      openReceiptAfter,
    });
  };

  const remainingAfter = Math.max(0, roundCurrency(maxAllowed - parsedAmount, cur));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="payment-modal-title" className="text-base font-bold text-slate-900">
              {targetInstallment
                ? `تسديد القسط رقم ${targetInstallment.number}`
                : 'تسجيل دفعة جديدة'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {contract.customerName} · {contract.itemName} · {contract.code}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Quick summary line */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            {suggestedInstallment ? (
              <span className="text-slate-600">
                متبقي القسط #{suggestedInstallment.number} (
                <span className="num">{formatDateShort(suggestedInstallment.dueDate)}</span>):{' '}
                <strong className="num text-slate-900">{formatMoney(targetRemaining, cur)}</strong>
              </span>
            ) : (
              <span className="text-slate-600">لا توجد أقساط متبقية</span>
            )}
            <span className="text-slate-600">
              إجمالي متبقي العقد:{' '}
              <strong className="num text-slate-900">{formatMoney(maxAllowed, cur)}</strong>
            </span>
          </div>

          {/* Amount input + quick buttons */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700">
                المبلغ المدفوع ({CURRENCIES[cur].symbol})
              </label>
              <div className="flex items-center gap-1.5">
                {targetRemaining > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(targetRemaining))}
                    className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-200 whitespace-nowrap"
                  >
                    القسط كاملاً
                  </button>
                )}
                {targetRemaining > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setAmount(String(roundCurrency(targetRemaining / 2, cur)))
                    }
                    className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-200 whitespace-nowrap"
                  >
                    نصف القسط
                  </button>
                )}
                {maxAllowed > targetRemaining && (
                  <button
                    type="button"
                    onClick={() => setAmount(String(maxAllowed))}
                    className="rounded-md bg-teal-50 px-2 py-1 text-[11px] font-semibold text-[#0f766e] transition-colors hover:bg-teal-100 whitespace-nowrap"
                  >
                    تصفية الكل
                  </button>
                )}
              </div>
            </div>
            <input
              type="number"
              min="0"
              step={stepValue}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError('');
              }}
              className="num w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-lg font-bold text-slate-900 focus:border-[#0f766e] focus:outline-none"
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">تاريخ القبض</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">طريقة الدفع</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">ملاحظة على الإيصال (اختياري)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثال: رقم الحوالة أو اسم المستلم"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
            />
          </div>

          {/* Allocation Preview */}
          {allocations.length > 0 && parsedAmount <= maxAllowed + 0.001 && (
            <div className="rounded-lg border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-[#115e59]">
                <span>توزيع الدفعة التلقائي</span>
                <span className="num">المتبقي بعدها: {formatMoney(remainingAfter, cur)}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-slate-700">
                {allocations.map((a) => (
                  <span key={a.installmentId}>
                    قسط #{a.installmentNumber}:{' '}
                    <strong className="num">{formatMoney(a.amount, cur)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 select-none">
            <input
              type="checkbox"
              checked={openReceiptAfter}
              onChange={(e) => setOpenReceiptAfter(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#0f766e]"
            />
            <span>فتح إيصال القبض للطباعة مباشرة بعد الحفظ</span>
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#0f766e] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap shrink-0"
            >
              تأكيد القبض
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
