import { AppSettings, AppState, Contract, PaymentRecord } from '../types';
import { addDaysISO, addMonthsISO, generateInstallmentSchedule, toDateISO } from '../utils/calculations';

export const STORAGE_KEY = 'installments_ledger_state_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  businessName: 'مكتب الأفق للبيع بالتقسيط',
  businessPhone: '0770 482 1930',
  businessAddress: 'شارع المنصور التجاري — بناية رقم 14',
  defaultCurrency: 'IQD',
  receiptFooter: 'شكراً لالتزامكم — يُرجى الاحتفاظ بهذا الإيصال للمراجعة عند الحاجة.',
  reminderTemplate:
    'السلام عليكم أستاذ {العميل}، نود تذكيركم باستحقاق القسط رقم ({رقم_القسط}) الخاص بـ {السلعة} بمبلغ {المبلغ} بتاريخ {التاريخ}. إجمالي المتبقي من العقد: {المتبقي}. مع تحيات {المتجر}.',
  dueSoonDays: 7,
};

export function createSeedState(today: string = toDateISO()): AppState {
  const year = today.slice(0, 4);
  let receiptSeq = 1;
  const nextReceipt = () => `REC-${year}-${String(receiptSeq++).padStart(4, '0')}`;

  const contracts: Contract[] = [];
  const payments: PaymentRecord[] = [];

  // 1. Overdue contract in IQD (2 installments paid, 3rd overdue by 9 days)
  {
    const firstDue = addDaysISO(addMonthsISO(today, -2), -9);
    const insts = generateInstallmentSchedule({
      financedAmount: 1_200_000,
      count: 6,
      firstDueDate: firstDue,
      frequency: 'monthly',
      currency: 'IQD',
    });
    const startDate = addMonthsISO(firstDue, -1);
    const id = 'cnt_seed_1';
    insts[0].paidAmount = insts[0].amount;
    insts[0].paidDate = addDaysISO(insts[0].dueDate, 1);
    insts[1].paidAmount = insts[1].amount;
    insts[1].paidDate = insts[1].dueDate;

    contracts.push({
      id,
      code: 'CNT-1001',
      customerName: 'كريم جاسم العبيدي',
      customerPhone: '07713409211',
      customerIdNumber: '198810492011',
      customerAddress: 'حي الجامعة — محلة 632',
      guarantorName: 'حيدر جاسم العبيدي',
      guarantorPhone: '07708814210',
      itemName: 'ثلاجة سامسونج إنفرتر 18 قدم',
      category: 'أجهزة منزلية',
      currency: 'IQD',
      basePrice: 1_350_000,
      profitMode: 'fixed',
      profitValue: 150_000,
      totalPrice: 1_500_000,
      downPayment: 300_000,
      installmentCount: 6,
      frequency: 'monthly',
      startDate,
      firstDueDate: firstDue,
      notes: 'طلب العميل التواصل بعد الساعة الرابعة مساءً.',
      installments: insts,
      createdAt: `${startDate}T09:15:00.000Z`,
      updatedAt: `${insts[1].paidDate}T11:20:00.000Z`,
    });

    payments.push(
      {
        id: 'pay_seed_1a',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 300_000,
        currency: 'IQD',
        date: startDate,
        method: 'cash',
        kind: 'down_payment',
        note: 'دفعة مقدمة عند استلام الجهاز',
        allocations: [],
        createdAt: `${startDate}T09:15:00.000Z`,
      },
      {
        id: 'pay_seed_1b',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: insts[0].amount,
        currency: 'IQD',
        date: insts[0].paidDate!,
        method: 'cash',
        kind: 'installment',
        allocations: [{ installmentId: insts[0].id, installmentNumber: 1, amount: insts[0].amount }],
        createdAt: `${insts[0].paidDate}T10:30:00.000Z`,
      },
      {
        id: 'pay_seed_1c',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: insts[1].amount,
        currency: 'IQD',
        date: insts[1].paidDate!,
        method: 'wallet',
        kind: 'installment',
        note: 'تحويل محفظة إلكترونية',
        allocations: [{ installmentId: insts[1].id, installmentNumber: 2, amount: insts[1].amount }],
        createdAt: `${insts[1].paidDate}T14:10:00.000Z`,
      }
    );
  }

  // 2. Overdue contract in USD (partial payment on overdue installment)
  {
    const firstDue = addDaysISO(addMonthsISO(today, -3), -4);
    const insts = generateInstallmentSchedule({
      financedAmount: 1_000,
      count: 5,
      firstDueDate: firstDue,
      frequency: 'monthly',
      currency: 'USD',
    });
    const startDate = addMonthsISO(firstDue, -1);
    const id = 'cnt_seed_2';
    insts[0].paidAmount = 200;
    insts[0].paidDate = insts[0].dueDate;
    insts[1].paidAmount = 200;
    insts[1].paidDate = addDaysISO(insts[1].dueDate, 2);
    insts[2].paidAmount = 200;
    insts[2].paidDate = insts[2].dueDate;
    insts[3].paidAmount = 75;
    insts[3].paidDate = addDaysISO(today, -2);

    contracts.push({
      id,
      code: 'CNT-1002',
      customerName: 'سارة محمود الدليمي',
      customerPhone: '07805129044',
      customerAddress: 'الكرادة داخل — قرب ساحة كهرمانة',
      guarantorName: 'أحمد محمود الدليمي',
      guarantorPhone: '07809912301',
      itemName: 'آيفون 16 برو 256 جيجا',
      category: 'هواتف وإلكترونيات',
      currency: 'USD',
      basePrice: 1_100,
      profitMode: 'percent',
      profitValue: 18.18,
      totalPrice: 1_300,
      downPayment: 300,
      installmentCount: 5,
      frequency: 'monthly',
      startDate,
      firstDueDate: firstDue,
      notes: 'تم تسديد جزء من القسط الرابع ووعدت بتكملته نهاية الأسبوع.',
      installments: insts,
      createdAt: `${startDate}T12:00:00.000Z`,
      updatedAt: `${today}T08:00:00.000Z`,
    });

    payments.push(
      {
        id: 'pay_seed_2a',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 300,
        currency: 'USD',
        date: startDate,
        method: 'cash',
        kind: 'down_payment',
        allocations: [],
        createdAt: `${startDate}T12:00:00.000Z`,
      },
      {
        id: 'pay_seed_2b',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 200,
        currency: 'USD',
        date: insts[0].paidDate!,
        method: 'cash',
        kind: 'installment',
        allocations: [{ installmentId: insts[0].id, installmentNumber: 1, amount: 200 }],
        createdAt: `${insts[0].paidDate}T11:00:00.000Z`,
      },
      {
        id: 'pay_seed_2c',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 200,
        currency: 'USD',
        date: insts[1].paidDate!,
        method: 'transfer',
        kind: 'installment',
        allocations: [{ installmentId: insts[1].id, installmentNumber: 2, amount: 200 }],
        createdAt: `${insts[1].paidDate}T13:15:00.000Z`,
      },
      {
        id: 'pay_seed_2d',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 200,
        currency: 'USD',
        date: insts[2].paidDate!,
        method: 'cash',
        kind: 'installment',
        allocations: [{ installmentId: insts[2].id, installmentNumber: 3, amount: 200 }],
        createdAt: `${insts[2].paidDate}T16:40:00.000Z`,
      },
      {
        id: 'pay_seed_2e',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 75,
        currency: 'USD',
        date: insts[3].paidDate!,
        method: 'cash',
        kind: 'installment',
        note: 'دفعة جزئية من القسط الرابع',
        allocations: [{ installmentId: insts[3].id, installmentNumber: 4, amount: 75 }],
        createdAt: `${insts[3].paidDate}T15:05:00.000Z`,
      }
    );
  }

  // 3. Due Today in IQD
  {
    const firstDue = addMonthsISO(today, -1);
    const insts = generateInstallmentSchedule({
      financedAmount: 900_000,
      count: 6,
      firstDueDate: firstDue,
      frequency: 'monthly',
      currency: 'IQD',
    });
    const startDate = addMonthsISO(firstDue, -1);
    const id = 'cnt_seed_3';
    insts[0].paidAmount = insts[0].amount;
    insts[0].paidDate = insts[0].dueDate;

    contracts.push({
      id,
      code: 'CNT-1003',
      customerName: 'علي حسين الربيعي',
      customerPhone: '07726510873',
      customerAddress: 'زيونة — شارع الربيعي',
      itemName: 'مكيف سبلت جري 2 طن إنفرتر',
      category: 'تكييف وتبريد',
      currency: 'IQD',
      basePrice: 980_000,
      profitMode: 'fixed',
      profitValue: 120_000,
      totalPrice: 1_100_000,
      downPayment: 200_000,
      installmentCount: 6,
      frequency: 'monthly',
      startDate,
      firstDueDate: firstDue,
      installments: insts,
      createdAt: `${startDate}T10:00:00.000Z`,
      updatedAt: `${insts[0].paidDate}T10:00:00.000Z`,
    });

    payments.push(
      {
        id: 'pay_seed_3a',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 200_000,
        currency: 'IQD',
        date: startDate,
        method: 'card',
        kind: 'down_payment',
        allocations: [],
        createdAt: `${startDate}T10:00:00.000Z`,
      },
      {
        id: 'pay_seed_3b',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: insts[0].amount,
        currency: 'IQD',
        date: insts[0].paidDate!,
        method: 'wallet',
        kind: 'installment',
        allocations: [{ installmentId: insts[0].id, installmentNumber: 1, amount: insts[0].amount }],
        createdAt: `${insts[0].paidDate}T12:20:00.000Z`,
      }
    );
  }

  // 4. Due Soon (in 3 days) in IQD
  {
    const firstDue = addDaysISO(addMonthsISO(today, -2), 3);
    const insts = generateInstallmentSchedule({
      financedAmount: 2_000_000,
      count: 8,
      firstDueDate: firstDue,
      frequency: 'monthly',
      currency: 'IQD',
    });
    const startDate = addMonthsISO(firstDue, -1);
    const id = 'cnt_seed_4';
    insts[0].paidAmount = insts[0].amount;
    insts[0].paidDate = addDaysISO(insts[0].dueDate, -1);
    insts[1].paidAmount = insts[1].amount;
    insts[1].paidDate = insts[1].dueDate;

    contracts.push({
      id,
      code: 'CNT-1004',
      customerName: 'نادية عبد الله الشمري',
      customerPhone: '07709184452',
      customerAddress: 'المنصور — شارع 14 رمضان',
      guarantorName: 'مصطفى عبد الله الشمري',
      guarantorPhone: '07714502298',
      itemName: 'طقم غرفة نوم تركي 6 قطع',
      category: 'أثاث منزلي',
      currency: 'IQD',
      basePrice: 2_200_000,
      profitMode: 'fixed',
      profitValue: 300_000,
      totalPrice: 2_500_000,
      downPayment: 500_000,
      installmentCount: 8,
      frequency: 'monthly',
      startDate,
      firstDueDate: firstDue,
      notes: 'عميلة ملتزمة جداً بالسداد المبكر.',
      installments: insts,
      createdAt: `${startDate}T14:00:00.000Z`,
      updatedAt: `${insts[1].paidDate}T09:40:00.000Z`,
    });

    payments.push(
      {
        id: 'pay_seed_4a',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 500_000,
        currency: 'IQD',
        date: startDate,
        method: 'transfer',
        kind: 'down_payment',
        allocations: [],
        createdAt: `${startDate}T14:00:00.000Z`,
      },
      {
        id: 'pay_seed_4b',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: insts[0].amount,
        currency: 'IQD',
        date: insts[0].paidDate!,
        method: 'transfer',
        kind: 'installment',
        allocations: [{ installmentId: insts[0].id, installmentNumber: 1, amount: insts[0].amount }],
        createdAt: `${insts[0].paidDate}T10:15:00.000Z`,
      },
      {
        id: 'pay_seed_4c',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: insts[1].amount,
        currency: 'IQD',
        date: insts[1].paidDate!,
        method: 'transfer',
        kind: 'installment',
        allocations: [{ installmentId: insts[1].id, installmentNumber: 2, amount: insts[1].amount }],
        createdAt: `${insts[1].paidDate}T11:30:00.000Z`,
      }
    );
  }

  // 5. Active regular in USD (next due in 16 days)
  {
    const firstDue = addDaysISO(addMonthsISO(today, -1), 16);
    const insts = generateInstallmentSchedule({
      financedAmount: 960,
      count: 6,
      firstDueDate: firstDue,
      frequency: 'monthly',
      currency: 'USD',
    });
    const startDate = addMonthsISO(firstDue, -1);
    const id = 'cnt_seed_5';
    insts[0].paidAmount = 160;
    insts[0].paidDate = addDaysISO(insts[0].dueDate, -2);

    contracts.push({
      id,
      code: 'CNT-1005',
      customerName: 'طارق فاضل الكعبي',
      customerPhone: '07817720341',
      customerAddress: 'الدورة — حي الصحة',
      itemName: 'لابتوب ماك بوك إير M3 13 إنش',
      category: 'حواسيب',
      currency: 'USD',
      basePrice: 1_050,
      profitMode: 'fixed',
      profitValue: 160,
      totalPrice: 1_210,
      downPayment: 250,
      installmentCount: 6,
      frequency: 'monthly',
      startDate,
      firstDueDate: firstDue,
      installments: insts,
      createdAt: `${startDate}T16:10:00.000Z`,
      updatedAt: `${insts[0].paidDate}T13:00:00.000Z`,
    });

    payments.push(
      {
        id: 'pay_seed_5a',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 250,
        currency: 'USD',
        date: startDate,
        method: 'cash',
        kind: 'down_payment',
        allocations: [],
        createdAt: `${startDate}T16:10:00.000Z`,
      },
      {
        id: 'pay_seed_5b',
        receiptNo: nextReceipt(),
        contractId: id,
        amount: 160,
        currency: 'USD',
        date: insts[0].paidDate!,
        method: 'card',
        kind: 'installment',
        allocations: [{ installmentId: insts[0].id, installmentNumber: 1, amount: 160 }],
        createdAt: `${insts[0].paidDate}T13:00:00.000Z`,
      }
    );
  }

  // 6. Active regular weekly in IQD (due in 5 days)
  {
    const firstDue = addDaysISO(today, -16);
    const insts = generateInstallmentSchedule({
      financedAmount: 480_000,
      count: 8,
      firstDueDate: firstDue,
      frequency: 'weekly',
      currency: 'IQD',
    });
    const startDate = addDaysISO(firstDue, -7);
    const id = 'cnt_seed_6';
    for (let i = 0; i < 3; i++) {
      insts[i].paidAmount = insts[i].amount;
      insts[i].paidDate = insts[i].dueDate;
    }

    contracts.push({
      id,
      code: 'CNT-1006',
      customerName: 'زيد سالم التميمي',
      customerPhone: '07731098540',
      customerAddress: 'الأعظمية — شارع الضباط',
      itemName: 'شاشة إل جي سمارت 55 بوصة 4K',
      category: 'إلكترونيات',
      currency: 'IQD',
      basePrice: 520_000,
      profitMode: 'fixed',
      profitValue: 60_000,
      totalPrice: 580_000,
      downPayment: 100_000,
      installmentCount: 8,
      frequency: 'weekly',
      startDate,
      firstDueDate: firstDue,
      installments: insts,
      createdAt: `${startDate}T11:30:00.000Z`,
      updatedAt: `${insts[2].paidDate}T17:00:00.000Z`,
    });

    payments.push({
      id: 'pay_seed_6a',
      receiptNo: nextReceipt(),
      contractId: id,
      amount: 100_000,
      currency: 'IQD',
      date: startDate,
      method: 'cash',
      kind: 'down_payment',
      allocations: [],
      createdAt: `${startDate}T11:30:00.000Z`,
    });
    for (let i = 0; i < 3; i++) {
      payments.push({
        id: `pay_seed_6_${i}`,
        receiptNo: nextReceipt(),
        contractId: id,
        amount: insts[i].amount,
        currency: 'IQD',
        date: insts[i].paidDate!,
        method: 'cash',
        kind: 'installment',
        allocations: [{ installmentId: insts[i].id, installmentNumber: i + 1, amount: insts[i].amount }],
        createdAt: `${insts[i].paidDate}T17:00:00.000Z`,
      });
    }
  }

  // 7. Completed contract in IQD
  {
    const firstDue = addMonthsISO(today, -4);
    const insts = generateInstallmentSchedule({
      financedAmount: 600_000,
      count: 4,
      firstDueDate: firstDue,
      frequency: 'monthly',
      currency: 'IQD',
    });
    const startDate = addMonthsISO(firstDue, -1);
    const id = 'cnt_seed_7';
    for (const inst of insts) {
      inst.paidAmount = inst.amount;
      inst.paidDate = addDaysISO(inst.dueDate, -1);
    }

    contracts.push({
      id,
      code: 'CNT-1007',
      customerName: 'منى رشيد العزاوي',
      customerPhone: '07704431820',
      customerAddress: 'بغداد الجديدة',
      itemName: 'غسالة بوش أوتوماتيك 8 كغم',
      category: 'أجهزة منزلية',
      currency: 'IQD',
      basePrice: 675_000,
      profitMode: 'fixed',
      profitValue: 75_000,
      totalPrice: 750_000,
      downPayment: 150_000,
      installmentCount: 4,
      frequency: 'monthly',
      startDate,
      firstDueDate: firstDue,
      notes: 'تم تسليم براءة الذمة.',
      installments: insts,
      createdAt: `${startDate}T09:00:00.000Z`,
      updatedAt: `${insts[3].paidDate}T12:00:00.000Z`,
    });

    payments.push({
      id: 'pay_seed_7a',
      receiptNo: nextReceipt(),
      contractId: id,
      amount: 150_000,
      currency: 'IQD',
      date: startDate,
      method: 'cash',
      kind: 'down_payment',
      allocations: [],
      createdAt: `${startDate}T09:00:00.000Z`,
    });
    for (const inst of insts) {
      payments.push({
        id: `pay_seed_7_${inst.number}`,
        receiptNo: nextReceipt(),
        contractId: id,
        amount: inst.amount,
        currency: 'IQD',
        date: inst.paidDate!,
        method: inst.number % 2 === 0 ? 'wallet' : 'cash',
        kind: 'installment',
        allocations: [{ installmentId: inst.id, installmentNumber: inst.number, amount: inst.amount }],
        createdAt: `${inst.paidDate}T12:00:00.000Z`,
      });
    }
  }

  return {
    version: 1,
    contracts,
    payments,
    settings: { ...DEFAULT_SETTINGS },
    nextContractSeq: 1008,
    nextReceiptSeq: receiptSeq,
  };
}

export function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && Array.isArray(parsed.contracts) && Array.isArray(parsed.payments) && parsed.settings) {
        return {
          ...parsed,
          settings: { ...DEFAULT_SETTINGS, ...parsed.settings },
        };
      }
    }
  } catch {
    // Fall back to fresh seed data if storage is unavailable or corrupted
  }
  return createSeedState();
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / privacy mode write errors gracefully
  }
}
