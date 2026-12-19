import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  LayoutDashboard,
  Menu,
  Plus,
  ReceiptText,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AppState,
  Contract,
  ContractStatus,
  Installment,
  NavView,
  PaymentMethod,
  PaymentRecord,
  ToastMessage,
  ToastTone,
} from './types';
import { createSeedState, loadInitialState, saveState } from './data/seed';
import {
  applyPaymentToContract,
  formatMoney,
  generateInstallmentSchedule,
  getContractMetrics,
  previewPaymentAllocations,
  reversePaymentFromContract,
  roundCurrency,
  toDateISO,
  uid,
} from './utils/calculations';
import { DashboardView } from './views/DashboardView';
import { ContractsView } from './views/ContractsView';
import { ScheduleView } from './views/ScheduleView';
import { PaymentsView } from './views/PaymentsView';
import { SettingsView } from './views/SettingsView';
import { ContractFormModal, ContractFormPayload } from './components/ContractFormModal';
import { PaymentModal } from './components/PaymentModal';
import { ContractDetailDrawer } from './components/ContractDetailDrawer';
import { ReceiptModal } from './components/ReceiptModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'لوحة المتابعة', shortLabel: 'الرئيسية', icon: LayoutDashboard },
  { id: 'contracts', label: 'العملاء والعقود', shortLabel: 'العقود', icon: Users },
  { id: 'schedule', label: 'جدول الاستحقاقات', shortLabel: 'الاستحقاقات', icon: CalendarClock },
  { id: 'payments', label: 'سجل المدفوعات', shortLabel: 'المدفوعات', icon: ReceiptText },
  { id: 'settings', label: 'الإعدادات والنسخ', shortLabel: 'الإعدادات', icon: Settings },
];

export function App() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [contractsStatusFilter, setContractsStatusFilter] = useState<ContractStatus | 'all'>('all');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modals & Drawers
  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);

  const [paymentModalState, setPaymentModalState] = useState<{
    open: boolean;
    contractId: string | null;
    installmentId: string | null;
  }>({ open: false, contractId: null, installmentId: null });

  const [docModalState, setDocModalState] = useState<{
    mode: 'receipt' | 'statement' | null;
    contractId: string | null;
    paymentId: string | null;
  }>({ mode: null, contractId: null, paymentId: null });

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'danger' | 'primary';
    action: (() => void) | null;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'تأكيد',
    tone: 'danger',
    action: null,
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist to localStorage automatically
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Close topmost overlay on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmState.open) {
        setConfirmState((prev) => ({ ...prev, open: false, action: null }));
      } else if (docModalState.mode) {
        setDocModalState({ mode: null, contractId: null, paymentId: null });
      } else if (paymentModalState.open) {
        setPaymentModalState({ open: false, contractId: null, installmentId: null });
      } else if (contractModalOpen) {
        setContractModalOpen(false);
        setEditingContractId(null);
      } else if (selectedContractId) {
        setSelectedContractId(null);
      } else if (mobileNavOpen) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmState.open, docModalState.mode, paymentModalState.open, contractModalOpen, selectedContractId, mobileNavOpen]);

  const notify = useCallback((text: string, tone: ToastTone = 'success') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const copyText = useCallback(
    async (text: string, feedback = 'تم النسخ إلى الحافظة.') => {
      try {
        await navigator.clipboard.writeText(text);
        notify(feedback, 'success');
      } catch {
        // Fallback for restricted clipboard contexts
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        notify(feedback, 'success');
      }
    },
    [notify]
  );

  // Quick overdue count for subtle inline sidebar count
  const today = toDateISO();
  const overdueInstCount = useMemo(() => {
    let total = 0;
    for (const c of state.contracts) {
      total += getContractMetrics(c, today, state.settings.dueSoonDays).overdueCount;
    }
    return total;
  }, [state.contracts, today, state.settings.dueSoonDays]);

  const selectedContract = useMemo(
    () => state.contracts.find((c) => c.id === selectedContractId) ?? null,
    [state.contracts, selectedContractId]
  );

  const editingContract = useMemo(
    () => state.contracts.find((c) => c.id === editingContractId) ?? null,
    [state.contracts, editingContractId]
  );

  const editingHasInstallmentPayments = useMemo(() => {
    if (!editingContract) return false;
    return editingContract.installments.some((i) => i.paidAmount > 0.0001);
  }, [editingContract]);

  const paymentContract = useMemo(
    () => state.contracts.find((c) => c.id === paymentModalState.contractId) ?? null,
    [state.contracts, paymentModalState.contractId]
  );

  const paymentTargetInstallment = useMemo(() => {
    if (!paymentContract || !paymentModalState.installmentId) return null;
    return paymentContract.installments.find((i) => i.id === paymentModalState.installmentId) ?? null;
  }, [paymentContract, paymentModalState.installmentId]);

  const docContract = useMemo(
    () => state.contracts.find((c) => c.id === docModalState.contractId) ?? null,
    [state.contracts, docModalState.contractId]
  );

  const docPayment = useMemo(
    () => state.payments.find((p) => p.id === docModalState.paymentId) ?? null,
    [state.payments, docModalState.paymentId]
  );

  const docContractPayments = useMemo(() => {
    if (!docContract) return [];
    return state.payments
      .filter((p) => p.contractId === docContract.id)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [state.payments, docContract]);

  // Handlers
  const handleNavigate = (view: NavView, statusFilter?: ContractStatus | 'all') => {
    setActiveView(view);
    if (view === 'contracts' && statusFilter) {
      setContractsStatusFilter(statusFilter);
    }
    setMobileNavOpen(false);
  };

  const openAddContract = () => {
    setEditingContractId(null);
    setContractModalOpen(true);
  };

  const openEditContract = (contract: Contract) => {
    setEditingContractId(contract.id);
    setContractModalOpen(true);
  };

  const handleSaveContract = (payload: ContractFormPayload) => {
    const nowISO = new Date().toISOString();

    if (editingContract) {
      setState((prev) => {
        const nextContracts = prev.contracts.map((c) => {
          if (c.id !== editingContract.id) return c;
          if (!payload.regenerateSchedule) {
            return {
              ...c,
              customerName: payload.customerName,
              customerPhone: payload.customerPhone,
              customerIdNumber: payload.customerIdNumber,
              customerAddress: payload.customerAddress,
              guarantorName: payload.guarantorName,
              guarantorPhone: payload.guarantorPhone,
              itemName: payload.itemName,
              category: payload.category,
              notes: payload.notes,
              updatedAt: nowISO,
            };
          }

          const financed = Math.max(
            0,
            roundCurrency(payload.totalPrice - payload.downPayment, payload.currency)
          );
          const nextInsts = generateInstallmentSchedule({
            financedAmount: financed,
            count: payload.installmentCount,
            firstDueDate: payload.firstDueDate,
            frequency: payload.frequency,
            currency: payload.currency,
          });

          return {
            ...c,
            customerName: payload.customerName,
            customerPhone: payload.customerPhone,
            customerIdNumber: payload.customerIdNumber,
            customerAddress: payload.customerAddress,
            guarantorName: payload.guarantorName,
            guarantorPhone: payload.guarantorPhone,
            itemName: payload.itemName,
            category: payload.category,
            currency: payload.currency,
            basePrice: payload.basePrice,
            profitMode: payload.profitMode,
            profitValue: payload.profitValue,
            totalPrice: payload.totalPrice,
            downPayment: payload.downPayment,
            installmentCount: payload.installmentCount,
            frequency: payload.frequency,
            startDate: payload.startDate,
            firstDueDate: payload.firstDueDate,
            notes: payload.notes,
            installments: nextInsts,
            updatedAt: nowISO,
          };
        });

        // Keep down payment receipt synced if schedule was regenerated
        let nextPayments = prev.payments;
        let nextReceiptSeq = prev.nextReceiptSeq;
        if (payload.regenerateSchedule) {
          const existingDown = prev.payments.find(
            (p) => p.contractId === editingContract.id && p.kind === 'down_payment'
          );
          if (payload.downPayment > 0) {
            if (existingDown) {
              nextPayments = prev.payments.map((p) =>
                p.id === existingDown.id
                  ? {
                      ...p,
                      amount: payload.downPayment,
                      currency: payload.currency,
                      date: payload.startDate,
                    }
                  : p
              );
            } else {
              const year = payload.startDate.slice(0, 4);
              const newDown: PaymentRecord = {
                id: uid('pay'),
                receiptNo: `REC-${year}-${String(nextReceiptSeq++).padStart(4, '0')}`,
                contractId: editingContract.id,
                amount: payload.downPayment,
                currency: payload.currency,
                date: payload.startDate,
                method: 'cash',
                kind: 'down_payment',
                note: 'دفعة مقدمة',
                allocations: [],
                createdAt: nowISO,
              };
              nextPayments = [newDown, ...prev.payments];
            }
          } else if (existingDown) {
            nextPayments = prev.payments.filter((p) => p.id !== existingDown.id);
          }
        }

        return {
          ...prev,
          contracts: nextContracts,
          payments: nextPayments,
          nextReceiptSeq,
        };
      });

      setContractModalOpen(false);
      setEditingContractId(null);
      notify('تم حفظ تعديلات العقد بنجاح.', 'success');
      return;
    }

    // Create new contract
    const contractId = uid('cnt');
    const financed = Math.max(
      0,
      roundCurrency(payload.totalPrice - payload.downPayment, payload.currency)
    );
    const installments = generateInstallmentSchedule({
      financedAmount: financed,
      count: payload.installmentCount,
      firstDueDate: payload.firstDueDate,
      frequency: payload.frequency,
      currency: payload.currency,
    });

    setState((prev) => {
      const code = `CNT-${prev.nextContractSeq}`;
      const newContract: Contract = {
        id: contractId,
        code,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        customerIdNumber: payload.customerIdNumber,
        customerAddress: payload.customerAddress,
        guarantorName: payload.guarantorName,
        guarantorPhone: payload.guarantorPhone,
        itemName: payload.itemName,
        category: payload.category,
        currency: payload.currency,
        basePrice: payload.basePrice,
        profitMode: payload.profitMode,
        profitValue: payload.profitValue,
        totalPrice: payload.totalPrice,
        downPayment: payload.downPayment,
        installmentCount: payload.installmentCount,
        frequency: payload.frequency,
        startDate: payload.startDate,
        firstDueDate: payload.firstDueDate,
        notes: payload.notes,
        installments,
        createdAt: nowISO,
        updatedAt: nowISO,
      };

      let nextReceiptSeq = prev.nextReceiptSeq;
      const nextPayments = [...prev.payments];

      if (payload.downPayment > 0) {
        const year = payload.startDate.slice(0, 4);
        nextPayments.unshift({
          id: uid('pay'),
          receiptNo: `REC-${year}-${String(nextReceiptSeq++).padStart(4, '0')}`,
          contractId,
          amount: payload.downPayment,
          currency: payload.currency,
          date: payload.startDate,
          method: payload.downPaymentMethod,
          kind: 'down_payment',
          note: 'دفعة مقدمة عند إنشاء العقد',
          allocations: [],
          createdAt: nowISO,
        });
      }

      return {
        ...prev,
        contracts: [newContract, ...prev.contracts],
        payments: nextPayments,
        nextContractSeq: prev.nextContractSeq + 1,
        nextReceiptSeq,
      };
    });

    setContractModalOpen(false);
    setSelectedContractId(contractId);
    notify(`تم إنشاء عقد ${payload.customerName} وتوليد ${installments.length} أقساط.`, 'success');
  };

  const openPaymentModal = (contract: Contract, installment?: Installment) => {
    setPaymentModalState({
      open: true,
      contractId: contract.id,
      installmentId: installment?.id ?? null,
    });
  };

  const handleConfirmPayment = (params: {
    contractId: string;
    amount: number;
    date: string;
    method: PaymentMethod;
    note?: string;
    targetInstallmentId?: string;
    openReceiptAfter: boolean;
  }) => {
    const target = state.contracts.find((c) => c.id === params.contractId);
    if (!target) return;

    const allocations = previewPaymentAllocations(
      target,
      params.amount,
      params.targetInstallmentId
    );
    const totalApplied = roundCurrency(
      allocations.reduce((sum, a) => sum + a.amount, 0),
      target.currency
    );

    if (totalApplied <= 0) return;

    const newPaymentId = uid('pay');
    const year = params.date.slice(0, 4);

    setState((prev) => {
      const receiptNo = `REC-${year}-${String(prev.nextReceiptSeq).padStart(4, '0')}`;
      const record: PaymentRecord = {
        id: newPaymentId,
        receiptNo,
        contractId: target.id,
        amount: totalApplied,
        currency: target.currency,
        date: params.date,
        method: params.method,
        kind: 'installment',
        note: params.note,
        allocations,
        createdAt: new Date().toISOString(),
      };

      const nextContracts = prev.contracts.map((c) =>
        c.id === target.id ? applyPaymentToContract(c, allocations, params.date) : c
      );

      return {
        ...prev,
        contracts: nextContracts,
        payments: [record, ...prev.payments],
        nextReceiptSeq: prev.nextReceiptSeq + 1,
      };
    });

    setPaymentModalState({ open: false, contractId: null, installmentId: null });
    notify(
      `تم تسجيل قبض ${formatMoney(totalApplied, target.currency)} من ${target.customerName}.`,
      'success'
    );

    if (params.openReceiptAfter) {
      setDocModalState({
        mode: 'receipt',
        contractId: target.id,
        paymentId: newPaymentId,
      });
    }
  };

  const handleRequestReversePayment = (payment: PaymentRecord) => {
    const contract = state.contracts.find((c) => c.id === payment.contractId);
    if (!contract) return;
    setConfirmState({
      open: true,
      title: `إلغاء الإيصال ${payment.receiptNo}؟`,
      description: `سيتم التراجع عن مبلغ ${formatMoney(
        payment.amount,
        payment.currency
      )} وإعادته إلى رصيد الأقساط المتبقية للعميل ${contract.customerName}.`,
      confirmLabel: 'إلغاء الدفعة وإرجاع الرصيد',
      tone: 'danger',
      action: () => {
        setState((prev) => {
          const remainingPayments = prev.payments.filter((p) => p.id !== payment.id);
          const remainingForContract = remainingPayments.filter(
            (p) => p.contractId === contract.id
          );
          const nextContracts = prev.contracts.map((c) =>
            c.id === contract.id
              ? reversePaymentFromContract(c, payment, remainingForContract)
              : c
          );
          return {
            ...prev,
            contracts: nextContracts,
            payments: remainingPayments,
          };
        });
        notify('تم إلغاء الدفعة وتحديث رصيد الأقساط.', 'info');
      },
    });
  };

  const handleRequestDeleteContract = (contract: Contract) => {
    setConfirmState({
      open: true,
      title: `حذف العقد ${contract.code}؟`,
      description: `سيتم حذف عقد العميل "${contract.customerName}" (${contract.itemName}) مع جميع أقساطه وسجل دفعاته نهائياً. لا يمكن التراجع عن هذه الخطوة.`,
      confirmLabel: 'حذف العقد نهائياً',
      tone: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          contracts: prev.contracts.filter((c) => c.id !== contract.id),
          payments: prev.payments.filter((p) => p.contractId !== contract.id),
        }));
        if (selectedContractId === contract.id) {
          setSelectedContractId(null);
        }
        notify(`تم حذف العقد ${contract.code}.`, 'info');
      },
    });
  };

  const handleUpdateInstallmentDate = (
    contractId: string,
    installmentId: string,
    newDate: string
  ) => {
    setState((prev) => ({
      ...prev,
      contracts: prev.contracts.map((c) => {
        if (c.id !== contractId) return c;
        return {
          ...c,
          installments: c.installments.map((inst) =>
            inst.id === installmentId ? { ...inst, dueDate: newDate } : inst
          ),
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
    notify('تم تحديث تاريخ استحقاق القسط.', 'success');
  };

  const handleSaveSettings = (next: AppSettings) => {
    setState((prev) => ({ ...prev, settings: next }));
    notify('تم حفظ الإعدادات بنجاح.', 'success');
  };

  const handleImportBackup = (nextState: AppState) => {
    setState(nextState);
    setSelectedContractId(null);
    notify(
      `تم استيراد ${nextState.contracts.length} عقد و ${nextState.payments.length} إيصال بنجاح.`,
      'success'
    );
  };

  const handleRequestResetSample = () => {
    setConfirmState({
      open: true,
      title: 'استعادة البيانات التجريبية؟',
      description: 'سيتم استبدال جميع العقود والمدفوعات الحالية ببيانات تجريبية جاهزة للاستعراض.',
      confirmLabel: 'استعادة البيانات',
      tone: 'primary',
      action: () => {
        setState(createSeedState());
        setSelectedContractId(null);
        setActiveView('dashboard');
        notify('تمت استعادة البيانات التجريبية بنجاح.', 'success');
      },
    });
  };

  const handleRequestClearAll = () => {
    setConfirmState({
      open: true,
      title: 'مسح جميع السجلات نهائياً؟',
      description:
        'سيتم حذف كافة العقود والأقساط وإيصالات القبض والاحتفاظ بإعدادات المكتب فقط. يُنصح بأخذ نسخة احتياطية JSON قبل المتابعة.',
      confirmLabel: 'مسح الكل',
      tone: 'danger',
      action: () => {
        setState((prev) => ({
          ...prev,
          contracts: [],
          payments: [],
          nextContractSeq: 1001,
          nextReceiptSeq: 1,
        }));
        setSelectedContractId(null);
        notify('تم مسح جميع العقود والمدفوعات.', 'info');
      },
    });
  };

  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeView) ?? NAV_ITEMS[0];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-white border-l border-slate-200">
      {/* Brand Mark */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="flex items-center gap-2.5 text-right whitespace-nowrap shrink-0"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="7" fill="#0f766e" />
            <path
              d="M8 9.5H20M8 14H16.5M8 18.5H13.5"
              stroke="white"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M17.5 18L19.3 19.8L22.5 16.4"
              stroke="#99f6e4"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-base font-bold tracking-tight text-slate-900">
            إدارة الأقساط
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="إغلاق القائمة"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 p-3" aria-label="التنقل الرئيسي">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#0f766e]/10 text-[#0f766e] font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'schedule' && overdueInstCount > 0 && (
                <span className="num text-xs font-semibold text-red-700">
                  {overdueInstCount}
                </span>
              )}
              {item.id === 'contracts' && (
                <span className="num text-xs text-slate-400">{state.contracts.length}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Install App & Quiet Footer Info */}
      <div className="border-t border-slate-100 p-4 space-y-3 text-xs text-slate-500">
        <PWAInstallButton variant="sidebar" />
        <div className="px-1">
          <div className="truncate font-medium text-slate-700">
            {state.settings.businessName}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            حفظ محلي تلقائي على الجهاز
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f1f5f9] text-[#0f172a]">
      <div className="flex min-h-screen no-print">
        {/* Desktop Sidebar */}
        <aside className="hidden w-[252px] shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 flex bg-slate-900/45 backdrop-blur-[1px] lg:hidden"
            onClick={() => setMobileNavOpen(false)}
          >
            <aside
              className="h-full w-[268px] max-w-[82vw]"
              onClick={(e) => e.stopPropagation()}
            >
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Clean Top Bar Contract (single row, 1 primary CTA) */}
          <header className="sticky top-0 z-20 flex h-12 lg:h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
                aria-label="فتح القائمة"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-sm whitespace-nowrap">
                <span className="hidden text-slate-400 sm:inline">إدارة الأقساط</span>
                <span className="hidden text-slate-300 sm:inline" aria-hidden="true">/</span>
                <h1 className="truncate font-bold text-slate-900">{activeNavMeta.label}</h1>
              </div>
            </div>

            <button
              type="button"
              onClick={openAddContract}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-3.5 py-1.5 lg:px-4 lg:py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              عقد جديد
            </button>
          </header>

          {/* Main Content Container */}
          <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-5 pb-20 sm:px-6 lg:px-8 lg:py-6">
            {activeView === 'dashboard' && (
              <DashboardView
                contracts={state.contracts}
                payments={state.payments}
                settings={state.settings}
                onNavigate={handleNavigate}
                onAddContract={openAddContract}
                onSelectContract={(c) => setSelectedContractId(c.id)}
                onPay={openPaymentModal}
                onViewReceipt={(p, c) =>
                  setDocModalState({ mode: 'receipt', contractId: c.id, paymentId: p.id })
                }
                onCopyText={copyText}
              />
            )}

            {activeView === 'contracts' && (
              <ContractsView
                contracts={state.contracts}
                settings={state.settings}
                statusFilter={contractsStatusFilter}
                onStatusFilterChange={setContractsStatusFilter}
                onAddContract={openAddContract}
                onSelectContract={(c) => setSelectedContractId(c.id)}
                onPay={openPaymentModal}
                onCopyText={copyText}
              />
            )}

            {activeView === 'schedule' && (
              <ScheduleView
                contracts={state.contracts}
                settings={state.settings}
                onSelectContract={(c) => setSelectedContractId(c.id)}
                onPay={openPaymentModal}
                onCopyText={copyText}
              />
            )}

            {activeView === 'payments' && (
              <PaymentsView
                payments={state.payments}
                contracts={state.contracts}
                settings={state.settings}
                onSelectContract={(c) => setSelectedContractId(c.id)}
                onViewReceipt={(p, c) =>
                  setDocModalState({ mode: 'receipt', contractId: c.id, paymentId: p.id })
                }
                onReversePayment={handleRequestReversePayment}
              />
            )}

            {activeView === 'settings' && (
              <SettingsView
                state={state}
                onSaveSettings={handleSaveSettings}
                onImportBackup={handleImportBackup}
                onRequestResetSample={handleRequestResetSample}
                onRequestClearAll={handleRequestClearAll}
                onNotify={notify}
              />
            )}
          </main>
        </div>
      </div>

      {/* Native-Style Mobile Bottom Tab Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden no-print"
        aria-label="شريط التنقل السفلي"
      >
        <div className="grid h-[52px] grid-cols-5 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`relative flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive ? 'text-[#0f766e] font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon className="h-[19px] w-[19px]" />
                  {item.id === 'schedule' && overdueInstCount > 0 && (
                    <span className="num absolute -top-1.5 -left-2.5 text-[9px] font-bold text-red-600">
                      {overdueInstCount > 9 ? '9+' : overdueInstCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] leading-tight whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Slide-over Contract Detail Drawer */}
      <ContractDetailDrawer
        contract={selectedContract}
        payments={state.payments}
        settings={state.settings}
        onClose={() => setSelectedContractId(null)}
        onPay={openPaymentModal}
        onEdit={openEditContract}
        onDelete={handleRequestDeleteContract}
        onViewReceipt={(p, c) =>
          setDocModalState({ mode: 'receipt', contractId: c.id, paymentId: p.id })
        }
        onViewStatement={(c) =>
          setDocModalState({ mode: 'statement', contractId: c.id, paymentId: null })
        }
        onReversePayment={handleRequestReversePayment}
        onUpdateInstallmentDate={handleUpdateInstallmentDate}
        onCopyText={copyText}
      />

      {/* Add / Edit Contract Modal */}
      <ContractFormModal
        open={contractModalOpen}
        editingContract={editingContract}
        hasInstallmentPayments={editingHasInstallmentPayments}
        defaultCurrency={state.settings.defaultCurrency}
        onClose={() => {
          setContractModalOpen(false);
          setEditingContractId(null);
        }}
        onSubmit={handleSaveContract}
      />

      {/* Record Payment Modal */}
      <PaymentModal
        open={paymentModalState.open}
        contract={paymentContract}
        targetInstallment={paymentTargetInstallment}
        onClose={() =>
          setPaymentModalState({ open: false, contractId: null, installmentId: null })
        }
        onConfirm={handleConfirmPayment}
      />

      {/* Printable Receipt / Account Statement Modal */}
      <ReceiptModal
        mode={docModalState.mode}
        payment={docPayment}
        contract={docContract}
        contractPayments={docContractPayments}
        settings={state.settings}
        onClose={() => setDocModalState({ mode: null, contractId: null, paymentId: null })}
        onCopyText={copyText}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        tone={confirmState.tone}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false, action: null }))}
        onConfirm={() => {
          const fn = confirmState.action;
          setConfirmState((prev) => ({ ...prev, open: false, action: null }));
          if (fn) fn();
        }}
      />

      {/* Transient Toast Notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex flex-col gap-2 no-print"
          role="status"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
                t.tone === 'danger'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : t.tone === 'info'
                    ? 'border-slate-200 bg-slate-900 text-white'
                    : 'border-teal-200 bg-[#0f766e] text-white'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{t.text}</span>
            </div>
          ))}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

export default App;
