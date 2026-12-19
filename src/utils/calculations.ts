import {
  AppSettings,
  AppState,
  CURRENCIES,
  Contract,
  ContractMetrics,
  ContractStatus,
  CurrencyCode,
  Installment,
  InstallmentFrequency,
  InstallmentStatus,
  PAYMENT_METHOD_LABELS,
  PaymentAllocation,
  PaymentMethod,
  PaymentRecord,
  ProfitMode,
} from '../types';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Returns local YYYY-MM-DD without UTC drift */
export function toDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysISO(iso: string, days: number): string {
  const dt = parseDateISO(iso);
  dt.setDate(dt.getDate() + days);
  return toDateISO(dt);
}

/** Clamps end-of-month properly (e.g. Jan 31 + 1 month -> Feb 28/29) */
export function addMonthsISO(iso: string, months: number): string {
  const dt = parseDateISO(iso);
  const originalDay = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + months);
  const lastDayOfTarget = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(originalDay, lastDayOfTarget));
  return toDateISO(dt);
}

/** Positive means dateB is after dateA */
export function diffDaysISO(dateA: string, dateB: string): number {
  const a = parseDateISO(dateA).getTime();
  const b = parseDateISO(dateB).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export function formatDateAr(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${ARABIC_MONTHS[m - 1]} ${y}`;
}

export function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  return `${ARABIC_MONTHS[m - 1]} ${y}`;
}

export function roundCurrency(value: number, currency: CurrencyCode): number {
  const decimals = CURRENCIES[currency]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatMoney(amount: number, currency: CurrencyCode, compact = false): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.IQD;
  const safe = Number.isFinite(amount) ? roundCurrency(amount, currency) : 0;

  if (compact && Math.abs(safe) >= 1_000_000) {
    const m = (safe / 1_000_000).toFixed(safe % 1_000_000 === 0 ? 0 : 2);
    return `${m}M ${meta.symbol}`;
  }

  const hasFraction = Math.abs(safe % 1) > 0.0001;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasFraction ? Math.min(2, meta.decimals) : 0,
    maximumFractionDigits: meta.decimals,
  }).format(safe);

  return `${formatted} ${meta.symbol}`;
}

export function formatPlainNumber(amount: number, currency: CurrencyCode): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.IQD;
  const safe = Number.isFinite(amount) ? roundCurrency(amount, currency) : 0;
  const hasFraction = Math.abs(safe % 1) > 0.0001;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasFraction ? Math.min(2, meta.decimals) : 0,
    maximumFractionDigits: meta.decimals,
  }).format(safe);
}

export function calculateTotalPrice(
  basePrice: number,
  profitMode: ProfitMode,
  profitValue: number,
  currency: CurrencyCode
): number {
  const safeBase = Math.max(0, basePrice || 0);
  const safeProfit = Math.max(0, profitValue || 0);
  if (profitMode === 'percent') {
    return roundCurrency(safeBase * (1 + safeProfit / 100), currency);
  }
  if (profitMode === 'fixed') {
    return roundCurrency(safeBase + safeProfit, currency);
  }
  return roundCurrency(safeBase, currency);
}

export function generateInstallmentSchedule(params: {
  financedAmount: number;
  count: number;
  firstDueDate: string;
  frequency: InstallmentFrequency;
  currency: CurrencyCode;
}): Installment[] {
  const count = Math.max(1, Math.min(120, Math.floor(params.count || 1)));
  const total = roundCurrency(Math.max(0, params.financedAmount), params.currency);

  if (total <= 0) {
    return [];
  }

  // For zero-decimal large currencies like IQD, keep regular installments clean to nearest 250 or integer when practical
  const meta = CURRENCIES[params.currency] ?? CURRENCIES.IQD;
  let baseInstallment: number;

  if (meta.decimals === 0 && total >= 10000 && count > 1) {
    const raw = total / count;
    const rounded250 = Math.floor(raw / 250) * 250;
    baseInstallment = rounded250 > 0 ? rounded250 : Math.floor(raw);
  } else {
    const factor = Math.pow(10, meta.decimals);
    baseInstallment = Math.floor((total / count) * factor) / factor;
  }

  const list: Installment[] = [];
  let accumulated = 0;

  for (let i = 0; i < count; i++) {
    let dueDate = params.firstDueDate;
    if (i > 0) {
      if (params.frequency === 'monthly') {
        dueDate = addMonthsISO(params.firstDueDate, i);
      } else if (params.frequency === 'biweekly') {
        dueDate = addDaysISO(params.firstDueDate, i * 15);
      } else {
        dueDate = addDaysISO(params.firstDueDate, i * 7);
      }
    }

    const isLast = i === count - 1;
    const amount = isLast
      ? roundCurrency(total - accumulated, params.currency)
      : roundCurrency(baseInstallment, params.currency);

    accumulated = roundCurrency(accumulated + amount, params.currency);

    list.push({
      id: uid('inst'),
      number: i + 1,
      dueDate,
      amount: Math.max(0, amount),
      paidAmount: 0,
    });
  }

  return list;
}

export function getInstallmentRemaining(inst: Installment, currency: CurrencyCode): number {
  return Math.max(0, roundCurrency(inst.amount - inst.paidAmount, currency));
}

export function getInstallmentStatus(
  inst: Installment,
  currency: CurrencyCode,
  todayISO: string = toDateISO(),
  dueSoonDays = 7
): InstallmentStatus {
  const remaining = getInstallmentRemaining(inst, currency);
  if (remaining <= 0.0001) return 'paid';
  const diff = diffDaysISO(todayISO, inst.dueDate);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'due_today';
  if (diff <= dueSoonDays) return 'due_soon';
  if (inst.paidAmount > 0) return 'partial';
  return 'upcoming';
}

export function getInstallmentStatusText(
  inst: Installment,
  currency: CurrencyCode,
  todayISO: string = toDateISO(),
  dueSoonDays = 7
): { label: string; toneClass: string; subtext?: string } {
  const status = getInstallmentStatus(inst, currency, todayISO, dueSoonDays);
  const diff = diffDaysISO(todayISO, inst.dueDate);

  switch (status) {
    case 'paid':
      return {
        label: 'مسدد',
        toneClass: 'text-emerald-700 font-semibold',
        subtext: inst.paidDate ? `دُفع ${formatDateShort(inst.paidDate)}` : undefined,
      };
    case 'overdue': {
      const daysLate = Math.abs(diff);
      return {
        label: inst.paidAmount > 0 ? 'جزئي · متأخر' : 'متأخر',
        toneClass: 'text-red-700 font-semibold',
        subtext: daysLate === 1 ? 'متأخر يوم واحد' : daysLate === 2 ? 'متأخر يومان' : `متأخر ${daysLate} يوم`,
      };
    }
    case 'due_today':
      return {
        label: 'مستحق اليوم',
        toneClass: 'text-amber-700 font-semibold',
        subtext: inst.paidAmount > 0 ? 'مسدد جزئياً' : 'اليوم آخر موعد',
      };
    case 'due_soon':
      return {
        label: inst.paidAmount > 0 ? 'جزئي · قريب' : 'مستحق قريباً',
        toneClass: 'text-amber-700 font-medium',
        subtext: diff === 1 ? 'خلال يوم واحد' : diff === 2 ? 'خلال يومين' : `خلال ${diff} أيام`,
      };
    case 'partial':
      return {
        label: 'مسدد جزئياً',
        toneClass: 'text-teal-700 font-medium',
      };
    default:
      return {
        label: 'قادم',
        toneClass: 'text-slate-600 font-medium',
      };
  }
}

export function getContractMetrics(
  contract: Contract,
  todayISO: string = toDateISO(),
  dueSoonDays = 7
): ContractMetrics {
  const c = contract.currency;
  const financedAmount = roundCurrency(
    contract.installments.reduce((sum, i) => sum + i.amount, 0),
    c
  );
  const installmentsPaidTotal = roundCurrency(
    contract.installments.reduce((sum, i) => sum + Math.min(i.amount, i.paidAmount), 0),
    c
  );
  const totalCollected = roundCurrency(contract.downPayment + installmentsPaidTotal, c);
  const remainingAmount = Math.max(0, roundCurrency(financedAmount - installmentsPaidTotal, c));
  const totalDenominator = contract.totalPrice > 0 ? contract.totalPrice : financedAmount + contract.downPayment;
  const progressPercent =
    totalDenominator > 0 ? Math.min(100, Math.round((totalCollected / totalDenominator) * 100)) : 100;

  let paidCount = 0;
  let partialCount = 0;
  let overdueCount = 0;
  let overdueAmount = 0;
  let dueTodayAmount = 0;
  let dueSoonCount = 0;
  let maxDaysOverdue = 0;
  let nextDueInstallment: Installment | null = null;

  const sorted = [...contract.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number);

  for (const inst of sorted) {
    const rem = getInstallmentRemaining(inst, c);
    if (rem <= 0.0001) {
      paidCount++;
      continue;
    }

    if (!nextDueInstallment) {
      nextDueInstallment = inst;
    }

    if (inst.paidAmount > 0) {
      partialCount++;
    }

    const diff = diffDaysISO(todayISO, inst.dueDate);
    if (diff < 0) {
      overdueCount++;
      overdueAmount = roundCurrency(overdueAmount + rem, c);
      maxDaysOverdue = Math.max(maxDaysOverdue, Math.abs(diff));
    } else if (diff === 0) {
      dueTodayAmount = roundCurrency(dueTodayAmount + rem, c);
      dueSoonCount++;
    } else if (diff <= dueSoonDays) {
      dueSoonCount++;
    }
  }

  let status: ContractStatus = 'active';
  if (remainingAmount <= 0.0001) {
    status = 'completed';
  } else if (overdueCount > 0) {
    status = 'overdue';
  } else if (dueSoonCount > 0) {
    status = 'due_soon';
  }

  return {
    totalPrice: contract.totalPrice,
    downPayment: contract.downPayment,
    financedAmount,
    installmentsPaidTotal,
    totalCollected,
    remainingAmount,
    progressPercent,
    paidCount,
    partialCount,
    overdueCount,
    overdueAmount,
    dueTodayAmount,
    dueSoonCount,
    nextDueInstallment,
    maxDaysOverdue,
    status,
  };
}

export const CONTRACT_STATUS_META: Record<
  ContractStatus,
  { label: string; textClass: string }
> = {
  overdue: { label: 'متأخر', textClass: 'text-red-700 font-semibold' },
  due_soon: { label: 'مستحق قريباً', textClass: 'text-amber-700 font-semibold' },
  active: { label: 'منتظم', textClass: 'text-teal-700 font-medium' },
  completed: { label: 'مكتمل السداد', textClass: 'text-emerald-700 font-semibold' },
};

/** Computes how a payment amount will be distributed across installments (either targeting one installment first or earliest unpaid) */
export function previewPaymentAllocations(
  contract: Contract,
  amount: number,
  targetInstallmentId?: string
): PaymentAllocation[] {
  const c = contract.currency;
  let left = roundCurrency(Math.max(0, amount), c);
  if (left <= 0) return [];

  const sorted = [...contract.installments].sort((a, b) => a.number - b.number);
  const ordered = targetInstallmentId
    ? [
        ...sorted.filter((i) => i.id === targetInstallmentId),
        ...sorted.filter((i) => i.id !== targetInstallmentId),
      ]
    : sorted;

  const allocations: PaymentAllocation[] = [];

  for (const inst of ordered) {
    if (left <= 0.0001) break;
    const rem = getInstallmentRemaining(inst, c);
    if (rem <= 0.0001) continue;
    const applied = roundCurrency(Math.min(left, rem), c);
    if (applied > 0) {
      allocations.push({
        installmentId: inst.id,
        installmentNumber: inst.number,
        amount: applied,
      });
      left = roundCurrency(left - applied, c);
    }
  }

  return allocations;
}

export function applyPaymentToContract(
  contract: Contract,
  allocations: PaymentAllocation[],
  paymentDate: string
): Contract {
  const c = contract.currency;
  const map = new Map<string, number>();
  for (const a of allocations) {
    map.set(a.installmentId, roundCurrency((map.get(a.installmentId) ?? 0) + a.amount, c));
  }

  const nextInstallments = contract.installments.map((inst) => {
    const add = map.get(inst.id);
    if (!add) return inst;
    const nextPaid = roundCurrency(Math.min(inst.amount, inst.paidAmount + add), c);
    return {
      ...inst,
      paidAmount: nextPaid,
      paidDate: paymentDate,
    };
  });

  return {
    ...contract,
    installments: nextInstallments,
    updatedAt: new Date().toISOString(),
  };
}

export function reversePaymentFromContract(
  contract: Contract,
  payment: PaymentRecord,
  remainingPaymentsForContract: PaymentRecord[]
): Contract {
  const c = contract.currency;
  const subtractMap = new Map<string, number>();
  for (const a of payment.allocations) {
    subtractMap.set(a.installmentId, roundCurrency((subtractMap.get(a.installmentId) ?? 0) + a.amount, c));
  }

  const nextInstallments = contract.installments.map((inst) => {
    const sub = subtractMap.get(inst.id);
    if (!sub) return inst;
    const nextPaid = Math.max(0, roundCurrency(inst.paidAmount - sub, c));
    // Recompute last paid date from remaining payments touching this installment
    let lastDate: string | undefined;
    if (nextPaid > 0) {
      const touching = remainingPaymentsForContract
        .filter((p) => p.id !== payment.id && p.allocations.some((a) => a.installmentId === inst.id))
        .sort((a, b) => b.date.localeCompare(a.date));
      lastDate = touching[0]?.date;
    }
    return {
      ...inst,
      paidAmount: nextPaid,
      paidDate: nextPaid > 0 ? lastDate : undefined,
    };
  });

  return {
    ...contract,
    installments: nextInstallments,
    updatedAt: new Date().toISOString(),
  };
}

/** Group totals by currency, preserving consistent ordering */
export function sumByCurrency<T>(
  items: T[],
  getCurrency: (item: T) => CurrencyCode,
  getAmount: (item: T) => number
): Array<{ currency: CurrencyCode; amount: number }> {
  const map = new Map<CurrencyCode, number>();
  for (const item of items) {
    const cur = getCurrency(item);
    const val = getAmount(item);
    if (!Number.isFinite(val)) continue;
    map.set(cur, roundCurrency((map.get(cur) ?? 0) + val, cur));
  }
  return Array.from(map.entries())
    .map(([currency, amount]) => ({ currency, amount }))
    .filter((entry) => entry.amount !== 0 || map.size === 1);
}

export function buildReminderMessage(params: {
  template: string;
  settings: AppSettings;
  contract: Contract;
  installment?: Installment | null;
  remainingTotal: number;
}): string {
  const { template, settings, contract, installment, remainingTotal } = params;
  const dueAmount = installment
    ? getInstallmentRemaining(installment, contract.currency)
    : remainingTotal;
  const dueDate = installment ? formatDateAr(installment.dueDate) : '—';

  return template
    .replaceAll('{العميل}', contract.customerName)
    .replaceAll('{السلعة}', contract.itemName)
    .replaceAll('{المبلغ}', formatMoney(dueAmount, contract.currency))
    .replaceAll('{التاريخ}', dueDate)
    .replaceAll('{المتبقي}', formatMoney(remainingTotal, contract.currency))
    .replaceAll('{رقم_القسط}', installment ? String(installment.number) : '—')
    .replaceAll('{المتجر}', settings.businessName || 'إدارة الأقساط');
}

export function buildWhatsAppHref(phone: string, message: string): string {
  const digits = phone.replace(/[^\d+]/g, '').replace(/^\+/, '');
  const clean = digits.startsWith('00') ? digits.slice(2) : digits;
  const encoded = encodeURIComponent(message);
  if (!clean) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/${clean}?text=${encoded}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  const escaped = str.replaceAll('"', '""');
  return `"${escaped}"`;
}

export function exportContractsCSV(contracts: Contract[], todayISO: string, dueSoonDays: number) {
  const headers = [
    'رقم العقد',
    'اسم العميل',
    'رقم الهاتف',
    'السلعة / البيان',
    'العملة',
    'السعر الإجمالي',
    'الدفعة المقدمة',
    'إجمالي المحصل',
    'المتبقي',
    'عدد الأقساط',
    'المسدد',
    'المتأخر',
    'الحالة',
    'تاريخ القسط القادم',
    'الكفيل',
  ];

  const rows = contracts.map((c) => {
    const m = getContractMetrics(c, todayISO, dueSoonDays);
    return [
      c.code,
      c.customerName,
      c.customerPhone,
      c.itemName,
      CURRENCIES[c.currency].symbol,
      m.totalPrice,
      m.downPayment,
      m.totalCollected,
      m.remainingAmount,
      c.installments.length,
      m.paidCount,
      m.overdueCount,
      CONTRACT_STATUS_META[m.status].label,
      m.nextDueInstallment?.dueDate ?? 'مكتمل',
      c.guarantorName ?? '',
    ]
      .map(csvCell)
      .join(',');
  });

  // Add UTF-8 BOM so Microsoft Excel renders Arabic properly
  const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
  downloadTextFile(`contracts_${todayISO}.csv`, csv, 'text/csv;charset=utf-8');
}

export function exportPaymentsCSV(payments: PaymentRecord[], contracts: Contract[], todayISO: string) {
  const byId = new Map(contracts.map((c) => [c.id, c]));
  const headers = [
    'رقم الإيصال',
    'التاريخ',
    'رقم العقد',
    'اسم العميل',
    'السلعة',
    'النوع',
    'المبلغ',
    'العملة',
    'طريقة الدفع',
    'الأقساط المشمولة',
    'ملاحظات',
  ];

  const rows = payments.map((p) => {
    const c = byId.get(p.contractId);
    const kindLabel = p.kind === 'down_payment' ? 'دفعة مقدمة' : 'دفعة قسط';
    const allocText = p.allocations.map((a) => `#${a.installmentNumber}`).join('، ');
    return [
      p.receiptNo,
      p.date,
      c?.code ?? '—',
      c?.customerName ?? '—',
      c?.itemName ?? '—',
      kindLabel,
      p.amount,
      CURRENCIES[p.currency].symbol,
      PAYMENT_METHOD_LABELS[p.method as PaymentMethod] ?? p.method,
      allocText || '—',
      p.note ?? '',
    ]
      .map(csvCell)
      .join(',');
  });

  const csv = '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
  downloadTextFile(`payments_${todayISO}.csv`, csv, 'text/csv;charset=utf-8');
}

export function validateBackupState(raw: unknown): { valid: true; state: AppState } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'الملف لا يحتوي على بيانات JSON صالحة.' };
  }
  const obj = raw as Partial<AppState>;
  if (!Array.isArray(obj.contracts) || !Array.isArray(obj.payments)) {
    return { valid: false, error: 'هيكل النسخة الاحتياطية غير صحيح (عقود أو مدفوعات مفقودة).' };
  }
  for (const c of obj.contracts) {
    if (!c || typeof c.id !== 'string' || typeof c.customerName !== 'string' || !Array.isArray(c.installments)) {
      return { valid: false, error: 'أحد سجلات العقود غير مكتمل أو تالف.' };
    }
    if (!CURRENCIES[c.currency]) {
      return { valid: false, error: `عملة غير مدعومة في العقد: ${c.code || c.id}` };
    }
  }
  const settings: AppSettings = {
    businessName: obj.settings?.businessName || 'مكتب النور للبيع بالتقسيط',
    businessPhone: obj.settings?.businessPhone || '',
    businessAddress: obj.settings?.businessAddress || '',
    defaultCurrency: obj.settings?.defaultCurrency && CURRENCIES[obj.settings.defaultCurrency]
      ? obj.settings.defaultCurrency
      : 'IQD',
    receiptFooter: obj.settings?.receiptFooter || 'شكراً لتعاملكم معنا — يُرجى الاحتفاظ بهذا الإيصال للمراجعة.',
    reminderTemplate:
      obj.settings?.reminderTemplate ||
      'السلام عليكم أستاذ {العميل}، نود تذكيركم بموعد استحقاق القسط رقم {رقم_القسط} الخاص بـ ({السلعة}) بمبلغ {المبلغ} بتاريخ {التاريخ}. إجمالي المتبقي: {المتبقي}. مع تحيات {المتجر}.',
    dueSoonDays: typeof obj.settings?.dueSoonDays === 'number' && obj.settings.dueSoonDays >= 1 ? obj.settings.dueSoonDays : 7,
  };

  return {
    valid: true,
    state: {
      version: 1,
      contracts: obj.contracts,
      payments: obj.payments,
      settings,
      nextContractSeq:
        typeof obj.nextContractSeq === 'number' && obj.nextContractSeq > obj.contracts.length
          ? obj.nextContractSeq
          : 1001 + obj.contracts.length,
      nextReceiptSeq:
        typeof obj.nextReceiptSeq === 'number' && obj.nextReceiptSeq > obj.payments.length
          ? obj.nextReceiptSeq
          : 1 + obj.payments.length,
    },
  };
}
