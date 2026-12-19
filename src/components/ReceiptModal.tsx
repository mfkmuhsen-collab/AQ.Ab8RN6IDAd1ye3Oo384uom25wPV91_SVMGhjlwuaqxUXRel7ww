import React from 'react';
import { Copy, Printer, X } from 'lucide-react';
import {
  AppSettings,
  Contract,
  PAYMENT_METHOD_LABELS,
  PaymentRecord,
} from '../types';
import {
  formatDateAr,
  formatDateShort,
  formatMoney,
  getContractMetrics,
  getInstallmentRemaining,
  getInstallmentStatusText,
  toDateISO,
} from '../utils/calculations';

interface ReceiptModalProps {
  mode: 'receipt' | 'statement' | null;
  payment?: PaymentRecord | null;
  contract: Contract | null;
  contractPayments?: PaymentRecord[];
  settings: AppSettings;
  onClose: () => void;
  onCopyText: (text: string, message?: string) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  mode,
  payment,
  contract,
  contractPayments = [],
  settings,
  onClose,
  onCopyText,
}) => {
  if (!mode || !contract) return null;

  const today = toDateISO();
  const metrics = getContractMetrics(contract, today, settings.dueSoonDays);
  const cur = contract.currency;

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = () => {
    if (mode === 'receipt' && payment) {
      const allocs =
        payment.kind === 'down_payment'
          ? 'دفعة مقدمة'
          : payment.allocations.map((a) => `قسط #${a.installmentNumber} (${formatMoney(a.amount, cur)})`).join('، ');
      const lines = [
        `إيصال قبض — ${settings.businessName}`,
        `رقم الإيصال: ${payment.receiptNo}`,
        `التاريخ: ${formatDateAr(payment.date)}`,
        `العميل: ${contract.customerName}`,
        `العقد: ${contract.code} — ${contract.itemName}`,
        `المبلغ المستلم: ${formatMoney(payment.amount, cur)}`,
        `طريقة الدفع: ${PAYMENT_METHOD_LABELS[payment.method]}`,
        `البيان: ${allocs}`,
        `إجمالي المتبقي على العقد: ${formatMoney(metrics.remainingAmount, cur)}`,
        settings.receiptFooter,
      ].filter(Boolean);
      onCopyText(lines.join('\n'), 'تم نسخ نص الإيصال إلى الحافظة.');
    } else {
      const lines = [
        `كشف حساب — ${settings.businessName}`,
        `التاريخ: ${formatDateAr(today)}`,
        `العميل: ${contract.customerName} (${contract.customerPhone || 'بدون هاتف'})`,
        `العقد: ${contract.code} — ${contract.itemName}`,
        `السعر الإجمالي: ${formatMoney(metrics.totalPrice, cur)}`,
        `إجمالي المحصّل: ${formatMoney(metrics.totalCollected, cur)} (${metrics.progressPercent}%)`,
        `المتبقي: ${formatMoney(metrics.remainingAmount, cur)}`,
        `الأقساط المسددة: ${metrics.paidCount} من ${contract.installments.length}`,
      ];
      if (metrics.nextDueInstallment) {
        lines.push(
          `القسط القادم: #${metrics.nextDueInstallment.number} بمبلغ ${formatMoney(
            getInstallmentRemaining(metrics.nextDueInstallment, cur),
            cur
          )} بتاريخ ${formatDateAr(metrics.nextDueInstallment.dueDate)}`
        );
      }
      onCopyText(lines.join('\n'), 'تم نسخ ملخص كشف الحساب.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-[1px] print-only-container"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl print-only-container ${
          mode === 'statement' ? 'max-w-3xl' : 'max-w-xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal toolbar (hidden in print) */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 no-print">
          <h3 className="text-sm font-bold text-slate-900">
            {mode === 'receipt' ? 'معاينة إيصال القبض' : 'معاينة كشف حساب العميل'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <Copy className="h-3.5 w-3.5" />
              نسخ النص
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              طباعة / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 print:overflow-visible print:p-0">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">{settings.businessName}</h1>
              {(settings.businessAddress || settings.businessPhone) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                  {settings.businessAddress && <span>{settings.businessAddress}</span>}
                  {settings.businessAddress && settings.businessPhone && <span aria-hidden="true">·</span>}
                  {settings.businessPhone && (
                    <span className="num" dir="ltr">
                      {settings.businessPhone}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="text-left">
              <div className="text-base font-bold text-[#0f766e]">
                {mode === 'receipt' ? 'إيصال قبض مالي' : 'كشف حساب تفصيلي'}
              </div>
              <div className="num mt-0.5 text-xs text-slate-600">
                {mode === 'receipt' && payment ? payment.receiptNo : contract.code}
              </div>
              <div className="text-xs text-slate-500">
                تاريخ الإصدار: {formatDateAr(mode === 'receipt' && payment ? payment.date : today)}
              </div>
            </div>
          </div>

          {mode === 'receipt' && payment ? (
            <div className="mt-6 space-y-5">
              {/* Highlighted Amount */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-5 py-4">
                <div>
                  <div className="text-xs text-slate-500">المبلغ المستلم</div>
                  <div className="num mt-0.5 text-2xl font-bold text-slate-900">
                    {formatMoney(payment.amount, cur)}
                  </div>
                </div>
                <div className="text-left text-xs text-slate-600">
                  <div>طريقة الدفع: <strong className="text-slate-900">{PAYMENT_METHOD_LABELS[payment.method]}</strong></div>
                  <div className="mt-1">
                    النوع: <strong className="text-slate-900">{payment.kind === 'down_payment' ? 'دفعة مقدمة' : 'سداد أقساط'}</strong>
                  </div>
                </div>
              </div>

              {/* Key-Value table */}
              <dl className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">استلمنا من السيد / السيدة</dt>
                  <dd className="font-semibold text-slate-900">{contract.customerName}</dd>
                </div>
                {contract.customerPhone && (
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">رقم الهاتف</dt>
                    <dd className="num text-slate-800" dir="ltr">{contract.customerPhone}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">وذلك عن العقد</dt>
                  <dd className="font-medium text-slate-900">
                    {contract.itemName} <span className="num text-xs text-slate-500">({contract.code})</span>
                  </dd>
                </div>
                {payment.allocations.length > 0 && (
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">الأقساط المشمولة</dt>
                    <dd className="text-left text-slate-800">
                      {payment.allocations.map((a, i) => (
                        <span key={a.installmentId}>
                          {i > 0 ? ' · ' : ''}
                          قسط #{a.installmentNumber} (<span className="num">{formatMoney(a.amount, cur)}</span>)
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                {payment.note && (
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">ملاحظات</dt>
                    <dd className="text-slate-800">{payment.note}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">إجمالي المحصّل حتى الآن</dt>
                  <dd className="num font-semibold text-emerald-700">{formatMoney(metrics.totalCollected, cur)}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="text-slate-500">الرصيد المتبقي من العقد</dt>
                  <dd className="num font-bold text-slate-900">{formatMoney(metrics.remainingAmount, cur)}</dd>
                </div>
              </dl>

              {/* Signature lines */}
              <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs text-slate-500">
                <div>
                  <div className="mx-auto mb-2 w-40 border-b border-dashed border-slate-400" />
                  توقيع المستلم (المكتب)
                </div>
                <div>
                  <div className="mx-auto mb-2 w-40 border-b border-dashed border-slate-400" />
                  توقيع الدافع (العميل)
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {/* Customer summary */}
              <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-slate-500">العميل</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">{contract.customerName}</div>
                  {contract.customerPhone && (
                    <div className="num text-slate-600" dir="ltr">{contract.customerPhone}</div>
                  )}
                </div>
                <div>
                  <div className="text-slate-500">السلعة / العقد</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900">{contract.itemName}</div>
                  <div className="text-slate-500">تاريخ العقد: {formatDateShort(contract.startDate)}</div>
                </div>
                <div>
                  <div className="text-slate-500">الكفيل</div>
                  <div className="mt-0.5 text-sm font-medium text-slate-800">{contract.guarantorName || '—'}</div>
                  {contract.guarantorPhone && (
                    <div className="num text-slate-600" dir="ltr">{contract.guarantorPhone}</div>
                  )}
                </div>
                <div>
                  <div className="text-slate-500">العنوان</div>
                  <div className="mt-0.5 text-sm text-slate-800">{contract.customerAddress || '—'}</div>
                </div>
              </div>

              {/* Financial KPIs */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">السعر الإجمالي</div>
                  <div className="num mt-0.5 text-sm font-bold text-slate-900">{formatMoney(metrics.totalPrice, cur)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">الدفعة المقدمة</div>
                  <div className="num mt-0.5 text-sm font-bold text-slate-900">{formatMoney(metrics.downPayment, cur)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">إجمالي المحصّل ({metrics.progressPercent}%)</div>
                  <div className="num mt-0.5 text-sm font-bold text-emerald-700">{formatMoney(metrics.totalCollected, cur)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="text-[11px] text-slate-500">الرصيد المتبقي</div>
                  <div className="num mt-0.5 text-sm font-bold text-slate-900">{formatMoney(metrics.remainingAmount, cur)}</div>
                </div>
              </div>

              {/* Installments Schedule Table */}
              <div>
                <h4 className="mb-2 text-xs font-bold text-slate-800">جدول الأقساط ({contract.installments.length})</h4>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-slate-300 bg-slate-50 text-right text-slate-600">
                      <th className="py-2 px-2.5 font-semibold">#</th>
                      <th className="py-2 px-2.5 font-semibold">تاريخ الاستحقاق</th>
                      <th className="py-2 px-2.5 font-semibold">المطلوب</th>
                      <th className="py-2 px-2.5 font-semibold">المدفوع</th>
                      <th className="py-2 px-2.5 font-semibold">المتبقي</th>
                      <th className="py-2 px-2.5 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {contract.installments.map((inst) => {
                      const rem = getInstallmentRemaining(inst, cur);
                      const st = getInstallmentStatusText(inst, cur, today, settings.dueSoonDays);
                      return (
                        <tr key={inst.id}>
                          <td className="num py-2 px-2.5 text-slate-700">{inst.number}</td>
                          <td className="num py-2 px-2.5 text-slate-800">{formatDateShort(inst.dueDate)}</td>
                          <td className="num py-2 px-2.5 text-slate-900">{formatMoney(inst.amount, cur)}</td>
                          <td className="num py-2 px-2.5 text-emerald-700">{formatMoney(inst.paidAmount, cur)}</td>
                          <td className="num py-2 px-2.5 font-semibold text-slate-900">{formatMoney(rem, cur)}</td>
                          <td className={`py-2 px-2.5 ${st.toneClass}`}>{st.label}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Recent Payments Table */}
              {contractPayments.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-bold text-slate-800">سجل الدفعات المستلمة ({contractPayments.length})</h4>
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="border-y border-slate-300 bg-slate-50 text-right text-slate-600">
                        <th className="py-2 px-2.5 font-semibold">الإيصال</th>
                        <th className="py-2 px-2.5 font-semibold">التاريخ</th>
                        <th className="py-2 px-2.5 font-semibold">النوع</th>
                        <th className="py-2 px-2.5 font-semibold">الطريقة</th>
                        <th className="py-2 px-2.5 font-semibold">المبلغ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {contractPayments.map((p) => (
                        <tr key={p.id}>
                          <td className="num py-1.5 px-2.5 text-slate-700">{p.receiptNo}</td>
                          <td className="num py-1.5 px-2.5 text-slate-700">{formatDateShort(p.date)}</td>
                          <td className="py-1.5 px-2.5 text-slate-800">
                            {p.kind === 'down_payment' ? 'دفعة مقدمة' : 'سداد قسط'}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-700">{PAYMENT_METHOD_LABELS[p.method]}</td>
                          <td className="num py-1.5 px-2.5 font-semibold text-slate-900">
                            {formatMoney(p.amount, cur)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Footer note */}
          {settings.receiptFooter && (
            <p className="mt-8 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-500">
              {settings.receiptFooter}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
