import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  LayoutGrid,
  List,
  MessageCircle,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  AppSettings,
  CURRENCIES,
  Contract,
  ContractStatus,
  CurrencyCode,
  Installment,
} from '../types';
import {
  CONTRACT_STATUS_META,
  buildReminderMessage,
  buildWhatsAppHref,
  exportContractsCSV,
  formatDateShort,
  formatMoney,
  getContractMetrics,
  getInstallmentRemaining,
  sumByCurrency,
  toDateISO,
} from '../utils/calculations';

interface ContractsViewProps {
  contracts: Contract[];
  settings: AppSettings;
  statusFilter: ContractStatus | 'all';
  onStatusFilterChange: (next: ContractStatus | 'all') => void;
  onAddContract: () => void;
  onSelectContract: (contract: Contract) => void;
  onPay: (contract: Contract, installment?: Installment) => void;
  onCopyText: (text: string, feedback?: string) => void;
}

type SortKey = 'urgent' | 'newest' | 'remaining_desc' | 'next_due' | 'name_asc';

export const ContractsView: React.FC<ContractsViewProps> = ({
  contracts,
  settings,
  statusFilter,
  onStatusFilterChange,
  onAddContract,
  onSelectContract,
  onPay,
  onCopyText,
}) => {
  const today = toDateISO();
  const [query, setQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('urgent');
  const [layout, setLayout] = useState<'table' | 'cards'>('table');

  const usedCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>();
    contracts.forEach((c) => set.add(c.currency));
    return Array.from(set);
  }, [contracts]);

  const enriched = useMemo(
    () =>
      contracts.map((contract) => ({
        contract,
        metrics: getContractMetrics(contract, today, settings.dueSoonDays),
      })),
    [contracts, today, settings.dueSoonDays]
  );

  const statusCounts = useMemo(() => {
    const c = { all: enriched.length, overdue: 0, due_soon: 0, active: 0, completed: 0 };
    for (const item of enriched) {
      c[item.metrics.status]++;
    }
    return c;
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = enriched.filter(({ contract, metrics }) => {
      if (statusFilter !== 'all' && metrics.status !== statusFilter) return false;
      if (currencyFilter !== 'all' && contract.currency !== currencyFilter) return false;
      if (q) {
        const hay = [
          contract.customerName,
          contract.customerPhone,
          contract.itemName,
          contract.code,
          contract.guarantorName ?? '',
          contract.customerAddress ?? '',
          contract.category ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const priorityRank: Record<ContractStatus, number> = {
      overdue: 0,
      due_soon: 1,
      active: 2,
      completed: 3,
    };

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'urgent':
          return (
            priorityRank[a.metrics.status] - priorityRank[b.metrics.status] ||
            b.metrics.maxDaysOverdue - a.metrics.maxDaysOverdue ||
            (a.metrics.nextDueInstallment?.dueDate ?? '9999').localeCompare(
              b.metrics.nextDueInstallment?.dueDate ?? '9999'
            )
          );
        case 'newest':
          return b.contract.createdAt.localeCompare(a.contract.createdAt);
        case 'remaining_desc':
          return b.metrics.remainingAmount - a.metrics.remainingAmount;
        case 'next_due':
          return (a.metrics.nextDueInstallment?.dueDate ?? '9999-12-31').localeCompare(
            b.metrics.nextDueInstallment?.dueDate ?? '9999-12-31'
          );
        case 'name_asc':
          return a.contract.customerName.localeCompare(b.contract.customerName, 'ar');
        default:
          return 0;
      }
    });
  }, [enriched, query, statusFilter, currencyFilter, sortBy]);

  const filteredRemainingTotals = useMemo(
    () => sumByCurrency(filtered, (e) => e.contract.currency, (e) => e.metrics.remainingAmount),
    [filtered]
  );

  const hasFilters = Boolean(query.trim()) || statusFilter !== 'all' || currencyFilter !== 'all';

  return (
    <div className="space-y-4">
      {/* Search & Controls Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Search input */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث باسم العميل، الهاتف، السلعة، رقم العقد، أو الكفيل..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0f766e] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="مسح البحث"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Sort, Currency, Layout, CSV */}
          <div className="flex flex-wrap items-center gap-2">
            {usedCurrencies.length > 1 && (
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value as CurrencyCode | 'all')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0f766e] focus:outline-none"
                aria-label="تصفية حسب العملة"
              >
                <option value="all">كل العملات</option>
                {usedCurrencies.map((c) => (
                  <option key={c} value={c}>
                    {CURRENCIES[c].label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#0f766e] focus:outline-none"
              aria-label="ترتيب العقود"
            >
              <option value="urgent">الأولوية والتأخير</option>
              <option value="next_due">الأقرب استحقاقاً</option>
              <option value="remaining_desc">الأعلى متبقياً</option>
              <option value="newest">الأحدث إضافة</option>
              <option value="name_asc">الاسم (أ - ي)</option>
            </select>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setLayout('table')}
                className={`rounded-md p-1.5 transition-colors ${
                  layout === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="عرض جدول"
                aria-label="عرض جدول"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayout('cards')}
                className={`rounded-md p-1.5 transition-colors ${
                  layout === 'cards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="عرض بطاقات"
                aria-label="عرض بطاقات"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                exportContractsCSV(
                  filtered.map((f) => f.contract),
                  today,
                  settings.dueSoonDays
                )
              }
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              تصدير CSV
            </button>
          </div>
        </div>

        {/* Segmented status filter bar + quick summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'all', label: 'الكل', count: statusCounts.all },
                { id: 'overdue', label: 'متأخر', count: statusCounts.overdue },
                { id: 'due_soon', label: 'مستحق قريباً', count: statusCounts.due_soon },
                { id: 'active', label: 'منتظم', count: statusCounts.active },
                { id: 'completed', label: 'مكتمل', count: statusCounts.completed },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusFilterChange(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label} <span className="num text-[11px] opacity-70">({tab.count})</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>
              المعروض: <strong className="num text-slate-800">{filtered.length}</strong>
            </span>
            {filteredRemainingTotals.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  المتبقي:{' '}
                  <strong className="num text-slate-900">
                    {filteredRemainingTotals
                      .map((t) => formatMoney(t.amount, t.currency))
                      .join(' / ')}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">
            {hasFilters ? 'لا توجد عقود مطابقة لخيارات البحث' : 'لا توجد عقود مسجلة بعد'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {hasFilters
              ? 'جرّب تغيير كلمة البحث أو إعادة ضبط التصفيات.'
              : 'أضف أول عقد تقسيط لبدء المتابعة.'}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  onStatusFilterChange('all');
                  setCurrencyFilter('all');
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                إعادة ضبط التصفيات
              </button>
            ) : (
              <button
                type="button"
                onClick={onAddContract}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#115e59]"
              >
                <Plus className="h-4 w-4" />
                إضافة عقد جديد
              </button>
            )}
          </div>
        </div>
      ) : layout === 'table' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-right text-slate-500">
                  <th className="py-3 px-4 font-medium">العميل والعقد</th>
                  <th className="py-3 px-3 font-medium">السلعة</th>
                  <th className="py-3 px-3 font-medium">الإجمالي</th>
                  <th className="py-3 px-3 font-medium">المحصّل</th>
                  <th className="py-3 px-3 font-medium">المتبقي</th>
                  <th className="py-3 px-3 font-medium">التقدم</th>
                  <th className="py-3 px-3 font-medium">الحالة / القادم</th>
                  <th className="py-3 px-4 text-left font-medium">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ contract, metrics }) => {
                  const cur = contract.currency;
                  const statusMeta = CONTRACT_STATUS_META[metrics.status];
                  const next = metrics.nextDueInstallment;
                  return (
                    <tr
                      key={contract.id}
                      onClick={() => onSelectContract(contract)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{contract.customerName}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="num">{contract.code}</span>
                          {contract.customerPhone && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="num" dir="ltr">
                                {contract.customerPhone}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="max-w-[200px] truncate font-medium text-slate-800">
                          {contract.itemName}
                        </div>
                        {contract.category && (
                          <div className="text-[11px] text-slate-400">{contract.category}</div>
                        )}
                      </td>
                      <td className="num py-3 px-3 text-slate-800">
                        {formatMoney(metrics.totalPrice, cur)}
                      </td>
                      <td className="num py-3 px-3 font-medium text-emerald-700">
                        {formatMoney(metrics.totalCollected, cur)}
                      </td>
                      <td className="num py-3 px-3 font-bold text-slate-900">
                        {formatMoney(metrics.remainingAmount, cur)}
                      </td>
                      <td className="py-3 px-3 min-w-[115px]">
                        <div className="flex items-center justify-between text-[11px] text-slate-600">
                          <span className="num">
                            {metrics.paidCount}/{contract.installments.length}
                          </span>
                          <span className="num font-medium">{metrics.progressPercent}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              metrics.status === 'overdue'
                                ? 'bg-red-600'
                                : metrics.status === 'completed'
                                  ? 'bg-emerald-600'
                                  : 'bg-[#0f766e]'
                            }`}
                            style={{ width: `${metrics.progressPercent}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className={statusMeta.textClass}>{statusMeta.label}</div>
                        <div className="num text-[11px] text-slate-500">
                          {next
                            ? `${formatDateShort(next.dueDate)} · ${formatMoney(
                                getInstallmentRemaining(next, cur),
                                cur
                              )}`
                            : 'تمت التصفية'}
                        </div>
                      </td>
                      <td
                        className="py-3 px-4 text-left"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {metrics.remainingAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => onPay(contract, next ?? undefined)}
                              className="rounded-md bg-[#0f766e] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap"
                            >
                              تسديد
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectContract(contract)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                          >
                            التفاصيل
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ contract, metrics }) => {
            const cur = contract.currency;
            const statusMeta = CONTRACT_STATUS_META[metrics.status];
            const next = metrics.nextDueInstallment;
            const reminderText = buildReminderMessage({
              template: settings.reminderTemplate,
              settings,
              contract,
              installment: next,
              remainingTotal: metrics.remainingAmount,
            });
            return (
              <div
                key={contract.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="num text-slate-500">{contract.code}</span>
                    <span className={statusMeta.textClass}>{statusMeta.label}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectContract(contract)}
                    className="mt-1.5 block text-right text-base font-bold text-slate-900 hover:text-[#0f766e]"
                  >
                    {contract.customerName}
                  </button>
                  <div className="mt-0.5 truncate text-xs text-slate-600">{contract.itemName}</div>
                  {contract.customerPhone && (
                    <div className="num mt-0.5 text-[11px] text-slate-500" dir="ltr">
                      <span className="inline-block text-right w-full">{contract.customerPhone}</span>
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-3 gap-2 border-y border-slate-100 py-3 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-400">الإجمالي</div>
                      <div className="num mt-0.5 font-semibold text-slate-800">
                        {formatMoney(metrics.totalPrice, cur)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">المحصّل</div>
                      <div className="num mt-0.5 font-semibold text-emerald-700">
                        {formatMoney(metrics.totalCollected, cur)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">المتبقي</div>
                      <div className="num mt-0.5 font-bold text-slate-900">
                        {formatMoney(metrics.remainingAmount, cur)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {metrics.paidCount} من {contract.installments.length} قسط
                      </span>
                      <span className="num font-medium text-slate-700">
                        {metrics.progressPercent}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          metrics.status === 'overdue'
                            ? 'bg-red-600'
                            : metrics.status === 'completed'
                              ? 'bg-emerald-600'
                              : 'bg-[#0f766e]'
                        }`}
                        style={{ width: `${metrics.progressPercent}%` }}
                      />
                    </div>
                    {next && (
                      <div className="mt-2 text-[11px] text-slate-500">
                        القسط #{next.number}:{' '}
                        <span className="num font-medium text-slate-800">
                          {formatMoney(getInstallmentRemaining(next, cur), cur)}
                        </span>{' '}
                        بتاريخ <span className="num">{formatDateShort(next.dueDate)}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 pt-2">
                  {metrics.remainingAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => onPay(contract, next ?? undefined)}
                      className="flex-1 rounded-lg bg-[#0f766e] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#115e59] whitespace-nowrap"
                    >
                      تسديد
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectContract(contract)}
                    className={`${
                      metrics.remainingAmount > 0 ? '' : 'flex-1'
                    } rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap`}
                  >
                    التفاصيل
                  </button>
                  {metrics.remainingAmount > 0 && (
                    <>
                      <a
                        href={buildWhatsAppHref(contract.customerPhone, reminderText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-slate-200 p-2 text-emerald-700 hover:bg-emerald-50"
                        title="تذكير واتساب"
                        aria-label="تذكير واتساب"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onCopyText(reminderText, 'تم نسخ رسالة التذكير.')}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                        title="نسخ التذكير"
                        aria-label="نسخ التذكير"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
