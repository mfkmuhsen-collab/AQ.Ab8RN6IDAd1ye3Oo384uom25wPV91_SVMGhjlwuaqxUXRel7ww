import React, { useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Edit3,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  Contract,
  FREQUENCY_LABELS,
  Installment,
  PAYMENT_METHOD_LABELS,
  PaymentRecord,
} from '../types';
import {
  CONTRACT_STATUS_META,
  buildReminderMessage,
  buildWhatsAppHref,
  formatDateAr,
  formatDateShort,
  formatMoney,
  getContractMetrics,
  getInstallmentRemaining,
  getInstallmentStatusText,
  toDateISO,
} from '../utils/calculations';

interface ContractDetailDrawerProps {
  contract: Contract | null;
  payments: PaymentRecord[];
  settings: AppSettings;
  onClose: () => void;
  onPay: (contract: Contract, installment?: Installment) => void;
  onEdit: (contract: Contract) => void;
  onDelete: (contract: Contract) => void;
  onViewReceipt: (payment: PaymentRecord, contract: Contract) => void;
  onViewStatement: (contract: Contract) => void;
  onReversePayment: (payment: PaymentRecord) => void;
  onUpdateInstallmentDate: (contractId: string, installmentId: string, newDate: string) => void;
  onCopyText: (text: string, feedback?: string) => void;
}

export const ContractDetailDrawer: React.FC<ContractDetailDrawerProps> = ({
  contract,
  payments,
  settings,
  onClose,
  onPay,
  onEdit,
  onDelete,
  onViewReceipt,
  onViewStatement,
  onReversePayment,
  onUpdateInstallmentDate,
  onCopyText,
}) => {
  const [tab, setTab] = useState<'schedule' | 'payments' | 'info'>('schedule');
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState('');

  if (!contract) return null;

  const today = toDateISO();
  const metrics = getContractMetrics(contract, today, settings.dueSoonDays);
  const cur = contract.currency;
  const statusMeta = CONTRACT_STATUS_META[metrics.status];

  const contractPayments = [...payments]
    .filter((p) => p.contractId === contract.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const reminderText = buildReminderMessage({
    template: settings.reminderTemplate,
    settings,
    contract,
    installment: metrics.nextDueInstallment,
    remainingTotal: metrics.remainingAmount,
  });

  const whatsappUrl = buildWhatsAppHref(contract.customerPhone, reminderText);

  const startEditDate = (inst: Installment) => {
    setEditingDateId(inst.id);
    setDraftDate(inst.dueDate);
  };

  const commitEditDate = (instId: string) => {
    if (draftDate) {
      onUpdateInstallmentDate(contract.id, instId, draftDate);
    }
    setEditingDateId(null);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl border-r border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="num font-medium text-slate-700">{contract.code}</span>
                <span aria-hidden="true">·</span>
                <span className={statusMeta.textClass}>{statusMeta.label}</span>
                {contract.category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{contract.category}</span>
                  </>
                )}
              </div>
              <h2 className="mt-1 truncate text-xl font-bold text-slate-900">
                {contract.customerName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                <span>{contract.itemName}</span>
                {contract.customerPhone && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={`tel:${contract.customerPhone.replace(/\s+/g, '')}`}
                      className="num inline-flex items-center gap-1 text-[#0f766e] hover:underline"
                      dir="ltr"
                    >
                      <Phone className="h-3 w-3" />
                      {contract.customerPhone}
                    </a>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label="إغلاق"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Primary Actions Bar */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {metrics.remainingAmount > 0 && (
              <button
                type="button"
                onClick={() => onPay(contract)}
                className="rounded-lg bg-[#0f766e] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap shrink-0"
              >
                تسجيل دفعة
              </button>
            )}
            <button
              type="button"
              onClick={() => onViewStatement(contract)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              كشف حساب
            </button>
            {metrics.remainingAmount > 0 && (
              <>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  واتساب
                </a>
                <button
                  type="button"
                  onClick={() => onCopyText(reminderText, 'تم نسخ رسالة التذكير.')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Copy className="h-3.5 w-3.5" />
                  نسخ التذكير
                </button>
              </>
            )}
            <div className="mr-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => onEdit(contract)}
                className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                title="تعديل العقد"
                aria-label="تعديل العقد"
              >
                <Edit3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(contract)}
                className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                title="حذف العقد"
                aria-label="حذف العقد"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Summary Metrics & Progress */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <div className="text-[11px] text-slate-500">الإجمالي</div>
              <div className="num mt-0.5 text-sm font-bold text-slate-900">
                {formatMoney(metrics.totalPrice, cur)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">الدفعة المقدمة</div>
              <div className="num mt-0.5 text-sm font-semibold text-slate-800">
                {formatMoney(metrics.downPayment, cur)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">المحصّل الكلي</div>
              <div className="num mt-0.5 text-sm font-bold text-emerald-700">
                {formatMoney(metrics.totalCollected, cur)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">المتبقي</div>
              <div className={`num mt-0.5 text-sm font-bold ${metrics.overdueCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
                {formatMoney(metrics.remainingAmount, cur)}
              </div>
            </div>
          </div>

          <div className="mt-3.5">
            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-600">
              <span>
                نسبة التحصيل · {metrics.paidCount} من {contract.installments.length} قسط مكتمل
                {metrics.overdueCount > 0 ? ` · ${metrics.overdueCount} متأخر` : ''}
              </span>
              <span className="num font-semibold text-slate-800">{metrics.progressPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#0f766e] transition-transform duration-300 origin-right"
                style={{ width: `${metrics.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 px-5 pt-2">
          {[
            { id: 'schedule', label: `جدول الأقساط (${contract.installments.length})` },
            { id: 'payments', label: `سجل الدفعات (${contractPayments.length})` },
            { id: 'info', label: 'بيانات العقد' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'schedule' | 'payments' | 'info')}
              className={`border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'border-[#0f766e] text-[#0f766e]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'schedule' && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-right text-slate-500">
                    <th className="py-2 pl-2 font-medium">#</th>
                    <th className="py-2 px-2 font-medium">الاستحقاق</th>
                    <th className="py-2 px-2 font-medium">المطلوب</th>
                    <th className="py-2 px-2 font-medium">المتبقي</th>
                    <th className="py-2 px-2 font-medium">الحالة</th>
                    <th className="py-2 pr-2 text-left font-medium">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contract.installments.map((inst) => {
                    const rem = getInstallmentRemaining(inst, cur);
                    const isPaid = rem <= 0.0001;
                    const st = getInstallmentStatusText(inst, cur, today, settings.dueSoonDays);
                    const lastPaymentForInst = contractPayments.find((p) =>
                      p.allocations.some((a) => a.installmentId === inst.id)
                    );

                    return (
                      <tr key={inst.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="num py-2.5 pl-2 font-medium text-slate-600">{inst.number}</td>
                        <td className="py-2.5 px-2">
                          {editingDateId === inst.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={draftDate}
                                onChange={(e) => setDraftDate(e.target.value)}
                                className="num rounded border border-slate-300 px-1.5 py-0.5 text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => commitEditDate(inst.id)}
                                className="rounded bg-[#0f766e] p-1 text-white"
                                aria-label="حفظ التاريخ"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="num text-slate-800">{formatDateShort(inst.dueDate)}</span>
                              {!isPaid && (
                                <button
                                  type="button"
                                  onClick={() => startEditDate(inst)}
                                  className="text-slate-400 hover:text-[#0f766e]"
                                  title="تعديل تاريخ الاستحقاق"
                                  aria-label="تعديل تاريخ الاستحقاق"
                                >
                                  <Calendar className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="num py-2.5 px-2 text-slate-800">
                          {formatMoney(inst.amount, cur)}
                          {inst.paidAmount > 0 && !isPaid && (
                            <div className="num text-[10px] text-emerald-700">
                              دُفع {formatMoney(inst.paidAmount, cur)}
                            </div>
                          )}
                        </td>
                        <td className="num py-2.5 px-2 font-semibold text-slate-900">
                          {isPaid ? '0' : formatMoney(rem, cur)}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className={st.toneClass}>{st.label}</div>
                          {st.subtext && <div className="text-[10px] text-slate-500">{st.subtext}</div>}
                        </td>
                        <td className="py-2.5 pr-2 text-left">
                          {!isPaid ? (
                            <button
                              type="button"
                              onClick={() => onPay(contract, inst)}
                              className="rounded-md bg-[#0f766e] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap"
                            >
                              تسديد
                            </button>
                          ) : lastPaymentForInst ? (
                            <button
                              type="button"
                              onClick={() => onViewReceipt(lastPaymentForInst, contract)}
                              className="text-[11px] font-medium text-[#0f766e] hover:underline whitespace-nowrap"
                            >
                              الإيصال
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'payments' && (
            <div>
              {contractPayments.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  لم تُسجّل أي دفعات لهذا العقد بعد.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {contractPayments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="num font-bold text-slate-900">
                            {formatMoney(p.amount, cur)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="font-medium text-slate-700">
                            {p.kind === 'down_payment' ? 'دفعة مقدمة' : 'دفعة قسط'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span className="text-slate-500">{PAYMENT_METHOD_LABELS[p.method]}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="num">{p.receiptNo}</span>
                          <span aria-hidden="true">·</span>
                          <span className="num">{formatDateShort(p.date)}</span>
                          {p.allocations.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                أقساط: {p.allocations.map((a) => `#${a.installmentNumber}`).join('، ')}
                              </span>
                            </>
                          )}
                          {p.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-600">{p.note}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onViewReceipt(p, contract)}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                        >
                          عرض الإيصال
                        </button>
                        {p.kind === 'installment' && (
                          <button
                            type="button"
                            onClick={() => onReversePayment(p)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap"
                            title="إلغاء الدفعة وإرجاع الرصيد"
                          >
                            <RotateCcw className="h-3 w-3" />
                            تراجع
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'info' && (
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">رقم العقد</dt>
                <dd className="num font-semibold text-slate-900">{contract.code}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">تاريخ توقيع العقد</dt>
                <dd className="text-slate-800">{formatDateAr(contract.startDate)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">تاريخ أول قسط</dt>
                <dd className="text-slate-800">{formatDateAr(contract.firstDueDate)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">دورية السداد</dt>
                <dd className="text-slate-800">{FREQUENCY_LABELS[contract.frequency]}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">السعر الأساسي</dt>
                <dd className="num text-slate-800">{formatMoney(contract.basePrice, cur)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">الربح المضاف</dt>
                <dd className="num text-slate-800">
                  {formatMoney(Math.max(0, contract.totalPrice - contract.basePrice), cur)}
                  {contract.profitMode === 'percent' && contract.profitValue > 0
                    ? ` (${contract.profitValue}%)`
                    : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">رقم الهوية</dt>
                <dd className="num text-slate-800">{contract.customerIdNumber || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">العنوان</dt>
                <dd className="text-slate-800">{contract.customerAddress || '—'}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-slate-500">الكفيل</dt>
                <dd className="text-slate-800">
                  {contract.guarantorName || '—'}
                  {contract.guarantorPhone && (
                    <span className="num mr-2 text-xs text-slate-500" dir="ltr">
                      {contract.guarantorPhone}
                    </span>
                  )}
                </dd>
              </div>
              <div className="py-3">
                <dt className="mb-1 text-slate-500">ملاحظات</dt>
                <dd className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  {contract.notes || 'لا توجد ملاحظات مسجلة.'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>
    </div>
  );
};
