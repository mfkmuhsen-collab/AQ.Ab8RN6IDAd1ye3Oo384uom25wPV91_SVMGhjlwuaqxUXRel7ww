import React, { useMemo, useState } from 'react';
import { ArrowLeft, Copy, MessageCircle, Plus } from 'lucide-react';
import {
  AppSettings,
  CURRENCIES,
  Contract,
  ContractStatus,
  CurrencyCode,
  Installment,
  NavView,
  PaymentRecord,
} from '../types';
import {
  addMonthsISO,
  buildReminderMessage,
  buildWhatsAppHref,
  diffDaysISO,
  formatDateShort,
  formatMoney,
  formatMonthLabel,
  getContractMetrics,
  getInstallmentRemaining,
  getInstallmentStatusText,
  roundCurrency,
  sumByCurrency,
  toDateISO,
} from '../utils/calculations';
import { CurrencyTotals } from '../components/CurrencyTotals';

interface DashboardViewProps {
  contracts: Contract[];
  payments: PaymentRecord[];
  settings: AppSettings;
  onNavigate: (view: NavView, statusFilter?: ContractStatus | 'all') => void;
  onAddContract: () => void;
  onSelectContract: (contract: Contract) => void;
  onPay: (contract: Contract, installment?: Installment) => void;
  onViewReceipt: (payment: PaymentRecord, contract: Contract) => void;
  onCopyText: (text: string, feedback?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  contracts,
  payments,
  settings,
  onNavigate,
  onAddContract,
  onSelectContract,
  onPay,
  onViewReceipt,
  onCopyText,
}) => {
  const today = toDateISO();
  const [currencyScope, setCurrencyScope] = useState<CurrencyCode | 'all'>('all');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const usedCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>();
    contracts.forEach((c) => set.add(c.currency));
    return Array.from(set);
  }, [contracts]);

  const effectiveCurrencyScope: CurrencyCode | 'all' =
    currencyScope !== 'all' && usedCurrencies.includes(currencyScope) ? currencyScope : 'all';

  const scopedContracts = useMemo(
    () =>
      effectiveCurrencyScope === 'all'
        ? contracts
        : contracts.filter((c) => c.currency === effectiveCurrencyScope),
    [contracts, effectiveCurrencyScope]
  );

  const enriched = useMemo(
    () =>
      scopedContracts.map((contract) => ({
        contract,
        metrics: getContractMetrics(contract, today, settings.dueSoonDays),
      })),
    [scopedContracts, today, settings.dueSoonDays]
  );

  const totalSales = useMemo(
    () => sumByCurrency(enriched, (e) => e.contract.currency, (e) => e.metrics.totalPrice),
    [enriched]
  );

  const totalCollected = useMemo(
    () => sumByCurrency(enriched, (e) => e.contract.currency, (e) => e.metrics.totalCollected),
    [enriched]
  );

  const totalRemaining = useMemo(
    () => sumByCurrency(enriched, (e) => e.contract.currency, (e) => e.metrics.remainingAmount),
    [enriched]
  );

  const totalUrgent = useMemo(
    () =>
      sumByCurrency(
        enriched,
        (e) => e.contract.currency,
        (e) => e.metrics.overdueAmount + e.metrics.dueTodayAmount
      ),
    [enriched]
  );

  const counts = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let active = 0;
    let completed = 0;
    let overdueInsts = 0;
    let dueTodayInsts = 0;
    let remainingInsts = 0;

    for (const { contract, metrics } of enriched) {
      if (metrics.status === 'overdue') overdue++;
      else if (metrics.status === 'due_soon') dueSoon++;
      else if (metrics.status === 'completed') completed++;
      else active++;

      overdueInsts += metrics.overdueCount;
      for (const inst of contract.installments) {
        const rem = getInstallmentRemaining(inst, contract.currency);
        if (rem > 0.0001) {
          remainingInsts++;
          if (inst.dueDate === today) dueTodayInsts++;
        }
      }
    }

    return { overdue, dueSoon, active, completed, overdueInsts, dueTodayInsts, remainingInsts };
  }, [enriched, today]);

  // Single-currency collection rate if only 1 currency in scope
  const singleCurrencyCollectionPct = useMemo(() => {
    if (totalSales.length !== 1 || totalSales[0].amount <= 0) return null;
    const collected = totalCollected.find((c) => c.currency === totalSales[0].currency)?.amount ?? 0;
    return Math.round((collected / totalSales[0].amount) * 100);
  }, [totalSales, totalCollected]);

  // Priority queue: overdue, due today, or due within dueSoonDays
  const priorityItems = useMemo(() => {
    const list: Array<{
      contract: Contract;
      installment: Installment;
      remaining: number;
      diffDays: number;
      contractRemaining: number;
    }> = [];

    for (const { contract, metrics } of enriched) {
      for (const inst of contract.installments) {
        const rem = getInstallmentRemaining(inst, contract.currency);
        if (rem <= 0.0001) continue;
        const diff = diffDaysISO(today, inst.dueDate);
        if (diff <= settings.dueSoonDays) {
          list.push({
            contract,
            installment: inst,
            remaining: rem,
            diffDays: diff,
            contractRemaining: metrics.remainingAmount,
          });
        }
      }
    }

    return list.sort((a, b) => a.diffDays - b.diffDays || b.remaining - a.remaining);
  }, [enriched, today, settings.dueSoonDays]);

  // Chart currency (cannot mix IQD & USD on same vertical axis)
  const [chartCurrencyPick, setChartCurrencyPick] = useState<CurrencyCode>(settings.defaultCurrency);
  const activeChartCurrency: CurrencyCode =
    effectiveCurrencyScope !== 'all'
      ? effectiveCurrencyScope
      : usedCurrencies.includes(chartCurrencyPick)
        ? chartCurrencyPick
        : usedCurrencies[0] ?? settings.defaultCurrency;

  // Monthly chart data: last 4 months + current + next 3 months (8 months)
  const chartData = useMemo(() => {
    const months: string[] = [];
    const baseMonthDate = `${today.slice(0, 7)}-01`;
    for (let offset = -4; offset <= 3; offset++) {
      months.push(addMonthsISO(baseMonthDate, offset).slice(0, 7));
    }

    const scheduledMap = new Map<string, number>();
    const collectedMap = new Map<string, number>();
    months.forEach((m) => {
      scheduledMap.set(m, 0);
      collectedMap.set(m, 0);
    });

    for (const c of contracts) {
      if (c.currency !== activeChartCurrency) continue;
      for (const inst of c.installments) {
        const ym = inst.dueDate.slice(0, 7);
        if (scheduledMap.has(ym)) {
          scheduledMap.set(ym, roundCurrency((scheduledMap.get(ym) ?? 0) + inst.amount, activeChartCurrency));
        }
      }
    }

    for (const p of payments) {
      if (p.currency !== activeChartCurrency || p.kind === 'down_payment') continue;
      const ym = p.date.slice(0, 7);
      if (collectedMap.has(ym)) {
        collectedMap.set(ym, roundCurrency((collectedMap.get(ym) ?? 0) + p.amount, activeChartCurrency));
      }
    }

    const currentYM = today.slice(0, 7);
    return months.map((ym) => ({
      ym,
      label: formatMonthLabel(ym).split(' ')[0],
      fullLabel: formatMonthLabel(ym),
      scheduled: scheduledMap.get(ym) ?? 0,
      collected: collectedMap.get(ym) ?? 0,
      isCurrent: ym === currentYM,
    }));
  }, [contracts, payments, activeChartCurrency, today]);

  const chartMax = useMemo(() => {
    const peak = Math.max(1, ...chartData.map((d) => Math.max(d.scheduled, d.collected)));
    return peak * 1.15;
  }, [chartData]);

  const contractById = useMemo(() => new Map(contracts.map((c) => [c.id, c])), [contracts]);
  const recentPayments = useMemo(() => {
    return [...payments]
      .filter((p) => effectiveCurrencyScope === 'all' || p.currency === effectiveCurrencyScope)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);
  }, [payments, effectiveCurrencyScope]);

  const activeFallbackCurrency =
    effectiveCurrencyScope === 'all' ? settings.defaultCurrency : effectiveCurrencyScope;

  if (contracts.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="text-lg font-bold text-slate-900">لا توجد عقود تقسيط مسجلة بعد</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
          ابدأ بإضافة أول عقد عميل ليتم توليد جدول الأقساط وحساب المتبقي وتنبيهات الاستحقاق تلقائياً.
        </p>
        <button
          type="button"
          onClick={onAddContract}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#0f766e] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#115e59]"
        >
          <Plus className="h-4 w-4" />
          إضافة أول عقد
        </button>
      </div>
    );
  }

  const activeTooltip = chartData.find((d) => d.ym === hoveredMonth) ?? null;

  return (
    <div className="space-y-6">
      {/* Scope Bar (only shown if multiple currencies exist) */}
      {usedCurrencies.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            ملخص المحفظة · {scopedContracts.length} عقود ({counts.completed} مكتمل)
          </p>
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setCurrencyScope('all')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                effectiveCurrencyScope === 'all'
                  ? 'bg-[#0f766e] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              كل العملات
            </button>
            {usedCurrencies.map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => {
                  setCurrencyScope(cur);
                  setChartCurrencyPick(cur);
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  effectiveCurrencyScope === cur
                    ? 'bg-[#0f766e] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {CURRENCIES[cur].symbol}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">إجمالي المبيعات الآجلة</div>
          <div className="mt-2">
            <CurrencyTotals
              entries={totalSales}
              fallbackCurrency={activeFallbackCurrency}
              size="lg"
            />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span className="num-sans">{scopedContracts.length}</span> عقد ·{' '}
            <span className="num-sans">{counts.completed}</span> مكتمل السداد
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">إجمالي المحصّل</div>
          <div className="mt-2">
            <CurrencyTotals
              entries={totalCollected}
              fallbackCurrency={activeFallbackCurrency}
              size="lg"
              toneClass="text-emerald-700"
            />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            شامل المقدمات والأقساط
            {singleCurrencyCollectionPct !== null && (
              <>
                {' '}· <span className="num font-semibold text-emerald-700">{singleCurrencyCollectionPct}%</span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">المتبقي قيد التحصيل</div>
          <div className="mt-2">
            <CurrencyTotals
              entries={totalRemaining}
              fallbackCurrency={activeFallbackCurrency}
              size="lg"
              toneClass="text-slate-900"
            />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span className="num-sans">{counts.remainingInsts}</span> قسط غير مسدد
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">المتأخر والمستحق اليوم</div>
          <div className="mt-2">
            <CurrencyTotals
              entries={totalUrgent}
              fallbackCurrency={activeFallbackCurrency}
              size="lg"
              toneClass={counts.overdueInsts > 0 ? 'text-red-700' : 'text-slate-900'}
            />
          </div>
          <div className="mt-2 text-xs text-slate-500">
            <span className={counts.overdueInsts > 0 ? 'font-semibold text-red-700' : ''}>
              <span className="num-sans">{counts.overdueInsts}</span> متأخر
            </span>
            {' · '}
            <span className={counts.dueTodayInsts > 0 ? 'font-semibold text-amber-700' : ''}>
              <span className="num-sans">{counts.dueTodayInsts}</span> اليوم
            </span>
          </div>
        </div>
      </div>

      {/* Main Split: Priority Queue (8 cols) + Status & Recent Payments (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Priority Attention Table */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">أقساط تتطلب المتابعة</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                المتأخرة والمستحقة اليوم أو خلال {settings.dueSoonDays} أيام قادمة ({priorityItems.length})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f766e] hover:text-[#115e59] whitespace-nowrap shrink-0"
            >
              عرض كل الاستحقاقات
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>

          {priorityItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <p className="text-sm font-semibold text-emerald-700">لا توجد أقساط متأخرة أو عاجلة</p>
              <p className="mt-1 text-xs text-slate-500">
                جميع عقودك منتظمة خلال الأيام الـ {settings.dueSoonDays} القادمة.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-right text-slate-500">
                    <th className="py-2.5 px-4 font-medium">العميل / السلعة</th>
                    <th className="py-2.5 px-3 font-medium">القسط</th>
                    <th className="py-2.5 px-3 font-medium">المبلغ المستحق</th>
                    <th className="py-2.5 px-3 font-medium">الحالة</th>
                    <th className="py-2.5 px-4 text-left font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {priorityItems.slice(0, 7).map((item) => {
                    const st = getInstallmentStatusText(
                      item.installment,
                      item.contract.currency,
                      today,
                      settings.dueSoonDays
                    );
                    const msg = buildReminderMessage({
                      template: settings.reminderTemplate,
                      settings,
                      contract: item.contract,
                      installment: item.installment,
                      remainingTotal: item.contractRemaining,
                    });
                    const waHref = buildWhatsAppHref(item.contract.customerPhone, msg);

                    return (
                      <tr
                        key={item.installment.id}
                        className="transition-colors hover:bg-slate-50"
                      >
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => onSelectContract(item.contract)}
                            className="text-right font-semibold text-slate-900 hover:text-[#0f766e] hover:underline"
                          >
                            {item.contract.customerName}
                          </button>
                          <div className="mt-0.5 max-w-[240px] truncate text-[11px] text-slate-500">
                            {item.contract.itemName}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="num font-medium text-slate-800">
                            #{item.installment.number} / {item.contract.installments.length}
                          </div>
                          <div className="num text-[11px] text-slate-500">
                            {formatDateShort(item.installment.dueDate)}
                          </div>
                        </td>
                        <td className="num py-3 px-3 font-bold text-slate-900">
                          {formatMoney(item.remaining, item.contract.currency)}
                          {item.installment.paidAmount > 0 && (
                            <div className="num text-[10px] font-normal text-emerald-700">
                              دُفع {formatMoney(item.installment.paidAmount, item.contract.currency)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className={st.toneClass}>{st.label}</div>
                          {st.subtext && (
                            <div className="text-[11px] text-slate-500">{st.subtext}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-left">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPay(item.contract, item.installment)}
                              className="rounded-md bg-[#0f766e] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap"
                            >
                              تسديد
                            </button>
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-md border border-slate-200 p-1.5 text-emerald-700 transition-colors hover:bg-emerald-50"
                              title="إرسال تذكير عبر واتساب"
                              aria-label="إرسال تذكير عبر واتساب"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => onCopyText(msg, 'تم نسخ رسالة التذكير.')}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100"
                              title="نسخ نص التذكير"
                              aria-label="نسخ نص التذكير"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Portfolio Breakdown & Recent Receipts */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">توزيع حالات العقود</h2>
              <span className="num text-xs text-slate-500">{scopedContracts.length} عقد</span>
            </div>
            <div className="mt-4 divide-y divide-slate-100 text-xs">
              {[
                { key: 'overdue' as const, label: 'عقود متأخرة', count: counts.overdue, tone: 'text-red-700', bar: 'bg-red-600' },
                { key: 'due_soon' as const, label: 'مستحقة قريباً', count: counts.dueSoon, tone: 'text-amber-700', bar: 'bg-amber-500' },
                { key: 'active' as const, label: 'عقود منتظمة', count: counts.active, tone: 'text-teal-700', bar: 'bg-[#0f766e]' },
                { key: 'completed' as const, label: 'مكتملة السداد', count: counts.completed, tone: 'text-emerald-700', bar: 'bg-emerald-600' },
              ].map((row) => {
                const pct = scopedContracts.length
                  ? Math.round((row.count / scopedContracts.length) * 100)
                  : 0;
                return (
                  <button
                    key={row.key}
                    type="button"
                    onClick={() => onNavigate('contracts', row.key)}
                    className="group flex w-full flex-col gap-1.5 py-2.5 text-right transition-colors hover:opacity-90"
                  >
                    <div className="flex items-center justify-between">
                      <span className={`font-medium group-hover:underline ${row.tone}`}>
                        {row.label}
                      </span>
                      <span className="num text-slate-700">
                        {row.count} <span className="text-slate-400">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${row.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex-1 rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">آخر الدفعات المستلمة</h2>
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="text-xs font-medium text-[#0f766e] hover:underline"
              >
                السجل الكامل
              </button>
            </div>
            {recentPayments.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">لا توجد دفعات مسجلة بعد.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {recentPayments.map((p) => {
                  const c = contractById.get(p.contractId);
                  return (
                    <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900">
                          {c?.customerName ?? 'عقد محذوف'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="num">{formatDateShort(p.date)}</span> ·{' '}
                          {p.kind === 'down_payment' ? 'مقدمة' : 'قسط'}
                        </div>
                      </div>
                      <div className="shrink-0 text-left">
                        <div className="num font-bold text-emerald-700">
                          {formatMoney(p.amount, p.currency)}
                        </div>
                        {c && (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(p, c)}
                            className="text-[10px] text-slate-500 hover:text-[#0f766e] hover:underline"
                          >
                            إيصال
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Monthly Collection vs Scheduled Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              التدفق الشهري للأقساط ({CURRENCIES[activeChartCurrency].label})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              مقارنة الأقساط المجدولة مقابل التحصيل الفعلي لآخر 4 أشهر والـ 3 أشهر القادمة
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" />
                المجدول
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0f766e]" />
                المحصّل فعلياً
              </span>
            </div>
            {effectiveCurrencyScope === 'all' && usedCurrencies.length > 1 && (
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                {usedCurrencies.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setChartCurrencyPick(cur)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      activeChartCurrency === cur
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {CURRENCIES[cur].symbol}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Live hovered summary strip (zero layout shift) */}
        <div className="mt-3 flex min-h-[24px] flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          {activeTooltip ? (
            <>
              <span className="font-semibold text-slate-900">
                {activeTooltip.fullLabel}
                {activeTooltip.isCurrent ? ' (الشهر الحالي)' : ''}
              </span>
              <div className="flex items-center gap-4">
                <span>
                  المجدول:{' '}
                  <strong className="num text-slate-900">
                    {formatMoney(activeTooltip.scheduled, activeChartCurrency)}
                  </strong>
                </span>
                <span>
                  المحصّل:{' '}
                  <strong className="num text-[#0f766e]">
                    {formatMoney(activeTooltip.collected, activeChartCurrency)}
                  </strong>
                </span>
              </div>
            </>
          ) : (
            <span className="text-[11px] text-slate-400">
              مرّر المؤشر فوق أي شهر لعرض الأرقام التفصيلية.
            </span>
          )}
        </div>

        <div className="mt-2 overflow-x-auto">
          <div className="min-w-[540px]">
            <svg
              viewBox="0 0 800 220"
              direction="ltr"
              className="h-52 w-full"
              role="img"
              aria-label="رسم بياني لمقارنة الأقساط المجدولة والمحصلة شهرياً"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = 175 - ratio * 150;
                const val = chartMax * ratio;
                return (
                  <g key={ratio}>
                    <line
                      x1="68"
                      y1={y}
                      x2="785"
                      y2={y}
                      stroke={ratio === 0 ? '#cbd5e1' : '#f1f5f9'}
                      strokeWidth="1"
                    />
                    <text
                      x="60"
                      y={y + 4}
                      textAnchor="end"
                      className="font-mono fill-slate-400 text-[10px]"
                    >
                      {val >= 1_000_000
                        ? `${(val / 1_000_000).toFixed(1)}M`
                        : val >= 1_000
                          ? `${Math.round(val / 1_000)}k`
                          : Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {chartData.map((d, idx) => {
                const slotWidth = (785 - 78) / chartData.length;
                const center = 78 + idx * slotWidth + slotWidth / 2;
                const barW = Math.min(24, slotWidth * 0.28);
                const schedH = (d.scheduled / chartMax) * 150;
                const collH = (d.collected / chartMax) * 150;
                const isHovered = hoveredMonth === d.ym;

                return (
                  <g
                    key={d.ym}
                    onMouseEnter={() => setHoveredMonth(d.ym)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={center - slotWidth / 2 + 4}
                      y="18"
                      width={slotWidth - 8}
                      height="185"
                      rx="6"
                      fill={isHovered ? '#f8fafc' : 'transparent'}
                    />
                    {/* Scheduled bar */}
                    <rect
                      x={center - barW - 2}
                      y={175 - schedH}
                      width={barW}
                      height={Math.max(schedH, d.scheduled > 0 ? 3 : 0)}
                      rx="3"
                      fill="#cbd5e1"
                    />
                    {/* Collected bar */}
                    <rect
                      x={center + 2}
                      y={175 - collH}
                      width={barW}
                      height={Math.max(collH, d.collected > 0 ? 3 : 0)}
                      rx="3"
                      fill="#0f766e"
                    />
                    <text
                      x={center}
                      y="196"
                      textAnchor="middle"
                      className={`text-[11px] ${
                        d.isCurrent ? 'fill-[#0f766e] font-bold' : 'fill-slate-600'
                      }`}
                    >
                      {d.label}
                    </text>
                    {d.isCurrent && (
                      <line
                        x1={center - 16}
                        y1="203"
                        x2={center + 16}
                        y2="203"
                        stroke="#0f766e"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </section>
    </div>
  );
};
