export type CurrencyCode = 'IQD' | 'USD' | 'SAR' | 'EGP' | 'JOD' | 'AED' | 'KWD';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  label: string;
  decimals: number;
  step: number;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  IQD: { code: 'IQD', symbol: 'د.ع', label: 'دينار عراقي (د.ع)', decimals: 0, step: 1000 },
  USD: { code: 'USD', symbol: '$', label: 'دولار أمريكي ($)', decimals: 2, step: 1 },
  SAR: { code: 'SAR', symbol: 'ر.س', label: 'ريال سعودي (ر.س)', decimals: 2, step: 1 },
  EGP: { code: 'EGP', symbol: 'ج.م', label: 'جنيه مصري (ج.م)', decimals: 2, step: 1 },
  JOD: { code: 'JOD', symbol: 'د.أ', label: 'دينار أردني (د.أ)', decimals: 2, step: 1 },
  AED: { code: 'AED', symbol: 'د.إ', label: 'درهم إماراتي (د.إ)', decimals: 2, step: 1 },
  KWD: { code: 'KWD', symbol: 'د.ك', label: 'دينار كويتي (د.ك)', decimals: 3, step: 1 },
};

export const CURRENCY_LIST: CurrencyMeta[] = Object.values(CURRENCIES);

export type InstallmentFrequency = 'monthly' | 'biweekly' | 'weekly';

export const FREQUENCY_LABELS: Record<InstallmentFrequency, string> = {
  monthly: 'شهري',
  biweekly: 'نصف شهري (كل 15 يوم)',
  weekly: 'أسبوعي',
};

export type PaymentMethod = 'cash' | 'transfer' | 'wallet' | 'card' | 'check';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدي',
  transfer: 'تحويل بنكي',
  wallet: 'محفظة إلكترونية',
  card: 'بطاقة مصرفية',
  check: 'شيك',
};

export type ProfitMode = 'none' | 'percent' | 'fixed';

export interface Installment {
  id: string;
  number: number; // 1-based index
  dueDate: string; // YYYY-MM-DD
  amount: number;
  paidAmount: number;
  paidDate?: string; // YYYY-MM-DD when settled or last paid
  note?: string;
}

export interface PaymentAllocation {
  installmentId: string;
  installmentNumber: number;
  amount: number;
}

export interface PaymentRecord {
  id: string;
  receiptNo: string;
  contractId: string;
  amount: number;
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  method: PaymentMethod;
  kind: 'installment' | 'down_payment';
  note?: string;
  allocations: PaymentAllocation[];
  createdAt: string;
}

export interface Contract {
  id: string;
  code: string; // e.g. CNT-1001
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
  installmentCount: number;
  frequency: InstallmentFrequency;
  startDate: string; // Contract signing date YYYY-MM-DD
  firstDueDate: string; // First installment date YYYY-MM-DD
  notes?: string;
  installments: Installment[];
  createdAt: string;
  updatedAt: string;
}

export type ContractStatus = 'overdue' | 'due_soon' | 'active' | 'completed';

export type InstallmentStatus = 'paid' | 'overdue' | 'due_today' | 'due_soon' | 'partial' | 'upcoming';

export interface ContractMetrics {
  totalPrice: number;
  downPayment: number;
  financedAmount: number;
  installmentsPaidTotal: number;
  totalCollected: number;
  remainingAmount: number;
  progressPercent: number;
  paidCount: number;
  partialCount: number;
  overdueCount: number;
  overdueAmount: number;
  dueTodayAmount: number;
  dueSoonCount: number;
  nextDueInstallment: Installment | null;
  maxDaysOverdue: number;
  status: ContractStatus;
}

export interface AppSettings {
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  defaultCurrency: CurrencyCode;
  receiptFooter: string;
  reminderTemplate: string;
  dueSoonDays: number;
}

export interface AppState {
  version: number;
  contracts: Contract[];
  payments: PaymentRecord[];
  settings: AppSettings;
  nextContractSeq: number;
  nextReceiptSeq: number;
}

export type NavView = 'dashboard' | 'contracts' | 'schedule' | 'payments' | 'settings';

export type ToastTone = 'success' | 'info' | 'danger';

export interface ToastMessage {
  id: string;
  text: string;
  tone: ToastTone;
}
