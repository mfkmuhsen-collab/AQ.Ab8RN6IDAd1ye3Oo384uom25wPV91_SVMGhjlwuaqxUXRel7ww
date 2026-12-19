import React, { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Save, Trash2, Upload } from 'lucide-react';
import { AppSettings, AppState, CURRENCY_LIST, CurrencyCode } from '../types';
import {
  buildReminderMessage,
  downloadTextFile,
  exportContractsCSV,
  exportPaymentsCSV,
  toDateISO,
  validateBackupState,
} from '../utils/calculations';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface SettingsViewProps {
  state: AppState;
  onSaveSettings: (next: AppSettings) => void;
  onImportBackup: (nextState: AppState) => void;
  onRequestResetSample: () => void;
  onRequestClearAll: () => void;
  onNotify: (text: string, tone?: 'success' | 'info' | 'danger') => void;
}

const TEMPLATE_TOKENS = [
  '{العميل}',
  '{السلعة}',
  '{رقم_القسط}',
  '{المبلغ}',
  '{التاريخ}',
  '{المتبقي}',
  '{المتجر}',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onSaveSettings,
  onImportBackup,
  onRequestResetSample,
  onRequestClearAll,
  onNotify,
}) => {
  const [form, setForm] = useState<AppSettings>(state.settings);
  const [pendingImport, setPendingImport] = useState<AppState | null>(null);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm(state.settings);
  }, [state.settings]);

  const today = toDateISO();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...form,
      businessName: form.businessName.trim() || 'تطبيق إدارة الأقساط',
      businessPhone: form.businessPhone.trim(),
      businessAddress: form.businessAddress.trim(),
      receiptFooter: form.receiptFooter.trim(),
      dueSoonDays: Math.max(1, Math.min(30, Number(form.dueSoonDays) || 7)),
    });
  };

  const insertToken = (token: string) => {
    setForm((prev) => ({
      ...prev,
      reminderTemplate: prev.reminderTemplate
        ? `${prev.reminderTemplate} ${token}`
        : token,
    }));
  };

  const handleExportJSON = () => {
    const payload = JSON.stringify(state, null, 2);
    downloadTextFile(
      `installments_backup_${today}.json`,
      payload,
      'application/json;charset=utf-8'
    );
    onNotify('تم تنزيل النسخة الاحتياطية بنجاح.', 'success');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportError('');
    setPendingImport(null);
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = validateBackupState(parsed);
        if (!res.valid) {
          setImportError(res.error);
          return;
        }
        setPendingImport(res.state);
      } catch {
        setImportError('تعذر قراءة الملف. تأكد من اختيار ملف JSON صالح.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sampleContract = state.contracts[0] ?? {
    id: 'preview',
    code: 'CNT-1001',
    customerName: 'كريم جاسم العبيدي',
    customerPhone: '07713409211',
    itemName: 'ثلاجة سامسونج إنفرتر',
    currency: form.defaultCurrency,
    basePrice: 1_200_000,
    profitMode: 'none' as const,
    profitValue: 0,
    totalPrice: 1_200_000,
    downPayment: 200_000,
    installmentCount: 5,
    frequency: 'monthly' as const,
    startDate: today,
    firstDueDate: today,
    installments: [
      { id: 'i1', number: 2, dueDate: today, amount: 200_000, paidAmount: 0 },
    ],
    createdAt: today,
    updatedAt: today,
  };

  const samplePreview = buildReminderMessage({
    template: form.reminderTemplate,
    settings: form,
    contract: sampleContract,
    installment: sampleContract.installments[0] ?? null,
    remainingTotal: 800_000,
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Main Settings Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">إعدادات المكتب والإيصالات</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            تظهر هذه البيانات في ترويسة إيصالات القبض وكشوفات الحساب المطبوعة.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              اسم المتجر أو المكتب
            </label>
            <input
              type="text"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">رقم الهاتف</label>
            <input
              type="tel"
              dir="ltr"
              value={form.businessPhone}
              onChange={(e) => setForm({ ...form, businessPhone: e.target.value })}
              placeholder="0770 000 0000"
              className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">العملة الافتراضية</label>
            <select
              value={form.defaultCurrency}
              onChange={(e) =>
                setForm({ ...form, defaultCurrency: e.target.value as CurrencyCode })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">العنوان</label>
            <input
              type="text"
              value={form.businessAddress}
              onChange={(e) => setForm({ ...form, businessAddress: e.target.value })}
              placeholder="المدينة / الشارع"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              التنبيه قبل الاستحقاق (بالأيام)
            </label>
            <input
              type="number"
              min="1"
              max="30"
              value={form.dueSoonDays}
              onChange={(e) =>
                setForm({ ...form, dueSoonDays: Math.max(1, Number(e.target.value) || 7) })
              }
              className="num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              ملاحظة تذييل الإيصال
            </label>
            <input
              type="text"
              value={form.receiptFooter}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0f766e] focus:outline-none"
            />
          </div>
        </div>

        {/* Reminder Template */}
        <div className="border-t border-slate-100 pt-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">قالب رسالة التذكير (واتساب / نص)</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              اضغط على أي متغير لإدراجه تلقائياً في الرسالة:
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_TOKENS.map((tok) => (
              <button
                key={tok}
                type="button"
                onClick={() => insertToken(tok)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-[#0f766e] hover:bg-teal-50 hover:text-[#0f766e]"
              >
                {tok}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            value={form.reminderTemplate}
            onChange={(e) => setForm({ ...form, reminderTemplate: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-[#0f766e] focus:outline-none"
          />

          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-3 text-xs">
            <div className="mb-1 font-semibold text-slate-600">معاينة الرسالة:</div>
            <p className="leading-relaxed text-slate-800 whitespace-pre-wrap">{samplePreview}</p>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0f766e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115e59]"
          >
            <Save className="h-4 w-4" />
            حفظ الإعدادات
          </button>
        </div>
      </form>

      {/* Backup & Data Management */}
      <div className="space-y-6 lg:col-span-5">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">تثبيت التطبيق على الجهاز</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              يمكنك تثبيت التطبيق على الهاتف أو الكمبيوتر لفتحه بنافذة مستقلة والعمل بكفاءة حتى
              بدون إنترنت.
            </p>
          </div>
          <PWAInstallButton variant="settings" />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">النسخ الاحتياطي والتصدير</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              تُحفظ جميع بياناتك محلياً داخل هذا المتصفح. يُنصح بتنزيل نسخة احتياطية JSON دورياً
              للحفاظ على سجلاتك أو نقلها لجهاز آخر.
            </p>
          </div>

          <div className="flex items-center justify-between border-y border-slate-100 py-3 text-xs text-slate-600">
            <span>البيانات المحفوظة حالياً</span>
            <span className="num font-semibold text-slate-900">
              {state.contracts.length} عقد · {state.payments.length} إيصال
            </span>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0f766e] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115e59]"
            >
              <Download className="h-4 w-4" />
              تنزيل نسخة احتياطية كاملة (JSON)
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              استيراد نسخة احتياطية (JSON)
            </button>

            {importError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {importError}
              </div>
            )}

            {pendingImport && (
              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3.5 text-xs space-y-2.5">
                <div className="font-semibold text-[#115e59]">
                  ملف صالح للاستعادة
                </div>
                <p className="text-slate-700">
                  يحتوي الملف على{' '}
                  <strong className="num">{pendingImport.contracts.length}</strong> عقد و{' '}
                  <strong className="num">{pendingImport.payments.length}</strong> إيصال. سيؤدي
                  الاستيراد إلى استبدال البيانات الحالية.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onImportBackup(pendingImport);
                      setPendingImport(null);
                    }}
                    className="rounded-md bg-[#0f766e] px-3 py-1.5 font-semibold text-white hover:bg-[#115e59]"
                  >
                    تأكيد الاستبدال
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImport(null)}
                    className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-2">
            <div className="text-xs font-semibold text-slate-700">تصدير جداول Excel (CSV عربي)</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={state.contracts.length === 0}
                onClick={() => {
                  exportContractsCSV(state.contracts, today, state.settings.dueSoonDays);
                  onNotify('تم تصدير جدول العقود بنجاح.', 'success');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40"
              >
                ملف العقود CSV
              </button>
              <button
                type="button"
                disabled={state.payments.length === 0}
                onClick={() => {
                  exportPaymentsCSV(state.payments, state.contracts, today);
                  onNotify('تم تصدير سجل المدفوعات بنجاح.', 'success');
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40"
              >
                ملف المدفوعات CSV
              </button>
            </div>
          </div>
        </section>

        {/* Data Reset / Clear */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">إدارة بيانات التجربة</h3>
          <p className="text-xs leading-relaxed text-slate-500">
            يمكنك تفريغ جميع السجلات للبدء ببياناتك الفعلية، أو استعادة البيانات التجريبية للاختبار.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onRequestResetSample}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              استعادة البيانات التجريبية
            </button>
            <button
              type="button"
              onClick={onRequestClearAll}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50/60 px-4 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              مسح جميع العقود والمدفوعات
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
