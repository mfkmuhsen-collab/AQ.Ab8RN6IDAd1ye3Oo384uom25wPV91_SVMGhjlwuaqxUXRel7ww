import React, { useEffect, useMemo, useState } from 'react';
import { X, Info } from 'lucide-react';
import {
  CURRENCIES,
  CURRENCY_LIST,
  Contract,
  CurrencyCode,
  FREQUENCY_LABELS,
  InstallmentFrequency,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  ProfitMode,
} from '../types';
import {
  addMonthsISO,
  calculateTotalPrice,
  formatDateShort,
  formatMoney,
  generateInstallmentSchedule,
  roundCurrency,
  toDateISO,
} from '../utils/calculations';

export interface ContractFormPayload {
  customerName: string;
  customerPhone: string;
  customerIdNumber?: string;
  customerAddress?: string;
  guarantorName?: string;
  guarantorPhone?: string;
  itemName: string;
  category?: string;
  currency: CurrencyCode;
  basePrice: number;
  profitMode: ProfitMode;
  profitValue: number;
  totalPrice: number;
  downPayment: number;
  downPaymentMethod: PaymentMethod;
  installmentCount: number;
  frequency: InstallmentFrequency;
  startDate: string;
  firstDueDate: string;
  notes?: string;
  regenerateSchedule: boolean;
}

interface ContractFormModalProps {
  open: boolean;
  editingContract: Contract | null;
  hasInstallmentPayments: boolean;
  defaultCurrency: CurrencyCode;
  onClose: () => void;
  onSubmit: (payload: ContractFormPayload) => void;
}

const CATEGORIES = [
  'أجهزة منزلية',
  'هواتف وإلكترونيات',
  'تكييف وتبريد',
  'أثاث منزلي',
  'حواسيب',
  'دراجات ومركبات',
  'معدات ومواد بناء',
  'أخرى',
];

export const ContractFormModal: React.FC<ContractFormModalProps> = ({
  open,
  editingContract,
  hasInstallmentPayments,
  defaultCurrency,
  onClose,
  onSubmit,
}) => {
  const today = toDateISO();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerIdNumber, setCustomerIdNumber] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [guarantorName, setGuarantorName] = useState('');
  const [guarantorPhone, setGuarantorPhone] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('أجهزة منزلية');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [basePrice, setBasePrice] = useState('');
  const [profitMode, setProfitMode] = useState<ProfitMode>('fixed');
  const [profitValue, setProfitValue] = useState('0');
  const [downPayment, setDownPayment] = useState('0');
  const [downPaymentMethod, setDownPaymentMethod] = useState<PaymentMethod>('cash');
  const [installmentCount, setInstallmentCount] = useState('6');
  const [frequency, setFrequency] = useState<InstallmentFrequency>('monthly');
  const [startDate, setStartDate] = useState(today);
  const [firstDueDate, setFirstDueDate] = useState(addMonthsISO(today, 1));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingContract) {
      setCustomerName(editingContract.customerName);
      setCustomerPhone(editingContract.customerPhone);
      setCustomerIdNumber(editingContract.customerIdNumber ?? '');
      setCustomerAddress(editingContract.customerAddress ?? '');
      setGuarantorName(editingContract.guarantorName ?? '');
      setGuarantorPhone(editingContract.guarantorPhone ?? '');
      setItemName(editingContract.itemName);
      setCategory(editingContract.category ?? 'أخرى');
      setCurrency(editingContract.currency);
      setBasePrice(String(editingContract.basePrice));
      setProfitMode(editingContract.profitMode);
      setProfitValue(String(editingContract.profitValue));
      setDownPayment(String(editingContract.downPayment));
      setDownPaymentMethod('cash');
      setInstallmentCount(String(editingContract.installmentCount));
      setFrequency(editingContract.frequency);
      setStartDate(editingContract.startDate);
      setFirstDueDate(editingContract.firstDueDate);
      setNotes(editingContract.notes ?? '');
    } else {
      const now = toDateISO();
      setCustomerName('');
      setCustomerPhone('');
      setCustomerIdNumber('');
      setCustomerAddress('');
      setGuarantorName('');
      setGuarantorPhone('');
      setItemName('');
      setCategory('أجهزة منزلية');
      setCurrency(defaultCurrency);
      setBasePrice('');
      setProfitMode('none');
      setProfitValue('0');
      setDownPayment('0');
      setDownPaymentMethod('cash');
      setInstallmentCount('6');
      setFrequency('monthly');
      setStartDate(now);
      setFirstDueDate(addMonthsISO(now, 1));
      setNotes('');
    }
  }, [open, editingContract, defaultCurrency]);

  const parsedBase = Math.max(0, Number(basePrice) || 0);
  const parsedProfit = Math.max(0, Number(profitValue) || 0);
  const parsedDown = Math.max(0, Number(downPayment) || 0);
  const parsedCount = Math.max(1, Math.min(120, Math.floor(Number(installmentCount) || 1)));

  const totalPrice = useMemo(
    () => calculateTotalPrice(parsedBase, profitMode, parsedProfit, currency),
    [parsedBase, profitMode, parsedProfit, currency]
  );

  const profitAmount = useMemo(
    () => Math.max(0, roundCurrency(totalPrice - parsedBase, currency)),
    [totalPrice, parsedBase, currency]
  );

  const financedAmount = useMemo(
    () => Math.max(0, roundCurrency(totalPrice - parsedDown, currency)),
    [totalPrice, parsedDown, currency]
  );

  const previewSchedule = useMemo(() => {
    if (financedAmount <= 0 || !firstDueDate) return [];
    return generateInstallmentSchedule({
      financedAmount,
      count: parsedCount,
      firstDueDate,
      frequency,
      currency,
    });
  }, [financedAmount, parsedCount, firstDueDate, frequency, currency]);

  const scheduleLocked = Boolean(editingContract && hasInstallmentPayments);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setError('يرجى إدخال اسم العميل.');
      return;
    }
    if (!itemName.trim()) {
      setError('يرجى إدخال اسم السلعة أو بيان العقد.');
      return;
    }
    if (!scheduleLocked) {
      if (parsedBase <= 0) {
        setError('يرجى إدخال سعر أساسي أكبر من صفر.');
        return;
      }
      if (parsedDown >= totalPrice) {
        setError('الدفعة المقدمة يجب أن تكون أقل من السعر الإجمالي لتكوين أقساط.');
        return;
      }
      if (parsedCount < 1 || parsedCount > 120) {
        setError('عدد الأقساط يجب أن يكون بين 1 و 120 قسطاً.');
        return;
      }
      if (!firstDueDate) {
        setError('يرجى تحديد تاريخ أول قسط.');
        return;
      }
    }

    onSubmit({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerIdNumber: customerIdNumber.trim() || undefined,
      customerAddress: customerAddress.trim() || undefined,
      guarantorName: guarantorName.trim() || undefined,
      guarantorPhone: guarantorPhone.trim() || undefined,
      itemName: itemName.trim(),
      category: category || undefined,
      currency,
      basePrice: parsedBase,
      profitMode,
      profitValue: profitMode === 'none' ? 0 : parsedProfit,
      totalPrice,
      downPayment: parsedDown,
      downPaymentMethod,
      installmentCount: parsedCount,
      frequency,
      startDate,
      firstDueDate,
      notes: notes.trim() || undefined,
      regenerateSchedule: !scheduleLocked,
    });
  };

  const firstInst = previewSchedule[0];
  const lastInst = previewSchedule[previewSchedule.length - 1];
  const stepValue = CURRENCIES[currency]?.step ?? 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-5 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contract-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="contract-modal-title" className="text-lg font-bold text-slate-900">
              {editingContract ? `تعديل العقد ${editingContract.code}` : 'إضافة عقد تقسيط جديد'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {editingContract
                ? 'حدّث بيانات العميل أو تفاصيل العقد.'
                : 'يتم احتساب جدول الأقساط وتقريب القسط الأخير تلقائياً بدقة كاملة.'}
            </p>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-5">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          {/* Section 1: Customer & Guarantor */}
          <div className="pb-5 border-b border-slate-100">
            <h3 className="mb-3 text-sm font-bold text-slate-900">بيانات العميل والكفيل</h3>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  اسم العميل <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="مثال: محمد علي الحسن"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">رقم الهاتف / واتساب</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0770 000 0000"
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">رقم الهوية / البطاقة (اختياري)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={customerIdNumber}
                  onChange={(e) => setCustomerIdNumber(e.target.value)}
                  placeholder="اختياري"
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">العنوان (اختياري)</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="الحي / الشارع"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">اسم الكفيل (اختياري)</label>
                <input
                  type="text"
                  value={guarantorName}
                  onChange={(e) => setGuarantorName(e.target.value)}
                  placeholder="إن وُجد"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">هاتف الكفيل (اختياري)</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={guarantorPhone}
                  onChange={(e) => setGuarantorPhone(e.target.value)}
                  placeholder="إن وُجد"
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Item & Pricing */}
          <div className="py-5 border-b border-slate-100">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">بيانات السلعة والجدولة المالية</h3>
              {scheduleLocked && (
                <span className="flex items-center gap-1.5 text-xs text-amber-700">
                  <Info className="h-3.5 w-3.5 shrink-0" />
                  المبالغ مقفلة لوجود دفعات مسجّلة
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  اسم السلعة / بيان العقد <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="مثال: ثلاجة سامسونج إنفرتر 18 قدم"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">التصنيف</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">العملة</label>
                <select
                  value={currency}
                  disabled={scheduleLocked}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#0f766e] focus:outline-none"
                >
                  {CURRENCY_LIST.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  السعر الأساسي ({CURRENCIES[currency].symbol}) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step={stepValue}
                  disabled={scheduleLocked}
                  value={basePrice}
                  onChange={(e) => setBasePrice(e.target.value)}
                  placeholder="0"
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#0f766e] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">هامش الربح / الزيادة</label>
                <div className="flex gap-1.5">
                  <select
                    value={profitMode}
                    disabled={scheduleLocked}
                    onChange={(e) => {
                      const next = e.target.value as ProfitMode;
                      setProfitMode(next);
                      if (next === 'none') setProfitValue('0');
                    }}
                    className="w-28 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium text-slate-900 disabled:bg-slate-100 focus:border-[#0f766e] focus:outline-none"
                  >
                    <option value="none">بدون</option>
                    <option value="fixed">مبلغ ثابت</option>
                    <option value="percent">نسبة %</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step={profitMode === 'percent' ? '0.5' : stepValue}
                    disabled={scheduleLocked || profitMode === 'none'}
                    value={profitMode === 'none' ? '' : profitValue}
                    onChange={(e) => setProfitValue(e.target.value)}
                    placeholder={profitMode === 'percent' ? '%' : '0'}
                    className="num w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0f766e] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  الدفعة المقدمة ({CURRENCIES[currency].symbol})
                </label>
                <input
                  type="number"
                  min="0"
                  step={stepValue}
                  disabled={scheduleLocked}
                  value={downPayment}
                  onChange={(e) => setDownPayment(e.target.value)}
                  placeholder="0"
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#0f766e] focus:outline-none"
                />
              </div>

              {!editingContract && parsedDown > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">طريقة استلام المقدمة</label>
                  <select
                    value={downPaymentMethod}
                    onChange={(e) => setDownPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">عدد الأقساط</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  disabled={scheduleLocked}
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(e.target.value)}
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#0f766e] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">دورية السداد</label>
                <select
                  value={frequency}
                  disabled={scheduleLocked}
                  onChange={(e) => setFrequency(e.target.value as InstallmentFrequency)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#0f766e] focus:outline-none"
                >
                  {(Object.keys(FREQUENCY_LABELS) as InstallmentFrequency[]).map((freq) => (
                    <option key={freq} value={freq}>
                      {FREQUENCY_LABELS[freq]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">تاريخ العقد</label>
                <input
                  type="date"
                  disabled={scheduleLocked}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus:border-[#0f766e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">تاريخ أول قسط</label>
                <input
                  type="date"
                  disabled={scheduleLocked}
                  value={firstDueDate}
                  onChange={(e) => setFirstDueDate(e.target.value)}
                  className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100 focus:border-[#0f766e] focus:outline-none"
                  required
                />
              </div>
            </div>

            {/* Live Calculation Strip */}
            <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-slate-500">الإجمالي مع الربح</div>
                  <div className="num mt-0.5 text-sm font-bold text-slate-900">
                    {formatMoney(totalPrice, currency)}
                  </div>
                  {profitAmount > 0 && (
                    <div className="num text-[11px] text-slate-500">
                      ربح: {formatMoney(profitAmount, currency)}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">المبلغ المموّل للتقسيط</div>
                  <div className="num mt-0.5 text-sm font-bold text-slate-900">
                    {formatMoney(financedAmount, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">قيمة القسط الواحد</div>
                  <div className="num mt-0.5 text-sm font-bold text-[#0f766e]">
                    {firstInst ? formatMoney(firstInst.amount, currency) : '—'}
                  </div>
                  {firstInst && lastInst && firstInst.amount !== lastInst.amount && (
                    <div className="num text-[11px] text-slate-500">
                      الأخير: {formatMoney(lastInst.amount, currency)}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">تاريخ آخر قسط</div>
                  <div className="num mt-0.5 text-sm font-semibold text-slate-800">
                    {lastInst ? formatDateShort(lastInst.dueDate) : '—'}
                  </div>
                  <div className="text-[11px] text-slate-500">{parsedCount} أقساط</div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Notes */}
          <div className="pt-4">
            <label className="mb-1 block text-xs font-medium text-slate-700">ملاحظات إضافية (اختياري)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="مواعيد التواصل المفضلة، شروط خاصة، رقم الفاتورة الورقية..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
            />
          </div>

          {/* Footer actions */}
          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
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
              {editingContract ? 'حفظ التعديلات' : 'إنشاء العقد وتوليد الجدول'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
