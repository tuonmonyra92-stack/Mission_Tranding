/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  DailyExpense,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  MissionOrder,
} from '../types';
import {
  ArrowLeft,
  BarChart3,
  Briefcase,
  Calendar,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Landmark,
  Loader2,
  MapPin,
  Receipt,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import { exportFullWorkbookToExcel } from '../utils/excelExport';
import { exportCombinedExpensesPdf } from '../utils/pdfExport';
import {
  formatLocalizedMonth,
  formatProvinceName,
  getCategoryLabel,
  getPaymentMethodLabel,
  LanguageMode,
  tr,
} from '../utils/i18n';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface DashboardExpensesViewProps {
  expenses: DailyExpense[];
  missions: MissionOrder[];
  defaultExchangeRate?: number;
  defaultCurrency?: 'រៀល' | 'ដុល្លារ';
  languageMode?: LanguageMode;
  theme?: 'dark' | 'light';
  savedSignatureDataUrl?: string;
  savedStampDataUrl?: string;
  initialExpandedExpenseId?: string;
  onBackToDashboard: () => void;
  onViewMissionSummary: (missionId: string) => void;
}

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  'ហូបចុក': '#F59E0B',
  'កាហ្វេ & ភេសជ្ជៈ': '#D97706',
  'ស្នាក់នៅ': '#10B981',
  'ធ្វើដំណើរ': '#3B82F6',
  'ប្រេងឥន្ធនៈ': '#F97316',
  'ឧបករណ៍ & បច្ចេកទេស': '#6366F1',
  'សម្ភារៈការិយាល័យ': '#8B5CF6',
  'ទំនាក់ទំនង': '#06B6D4',
  'ជួសជុល & ថែទាំ': '#EC4899',
  'ថ្លៃសេវា & រដ្ឋបាល': '#14B8A6',
  'ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន': '#0EA5E9',
  'ទទួលភ្ញៀវ & ប្រជុំ': '#A855F7',
  'សុខភាព & ឱសថ': '#EF4444',
  'ផ្សេងៗ': '#64748B',
};

const getCurrentMonthISO = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function DashboardExpensesView({
  expenses,
  missions,
  defaultExchangeRate,
  defaultCurrency,
  languageMode = 'bilingual',
  theme = 'dark',
  savedSignatureDataUrl,
  savedStampDataUrl,
  initialExpandedExpenseId,
  onBackToDashboard,
  onViewMissionSummary,
}: DashboardExpensesViewProps) {
  const isLight = theme === 'light';
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const currentMonthISO = getCurrentMonthISO();
  const initialExpenseMonth = useMemo(() => {
    if (!initialExpandedExpenseId) return currentMonthISO;
    const match = expenses.find((e) => e.id === initialExpandedExpenseId);
    return match?.date && match.date.length >= 7 ? match.date.slice(0, 7) : currentMonthISO;
  }, [initialExpandedExpenseId, expenses, currentMonthISO]);

  const [selectedMonth, setSelectedMonth] = useState<string>(initialExpenseMonth);
  const [chartCurrency, setChartCurrency] = useState<'រៀល' | 'ដុល្លារ'>(defaultCurrency || 'រៀល');
  const [exchangeRate, setExchangeRate] = useState<number>(defaultExchangeRate || 4000);
  const [includeGeneral, setIncludeGeneral] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedDayFilter, setSelectedDayFilter] = useState<string | null>(null);
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(
    initialExpandedExpenseId || null
  );
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

  const missionMap = useMemo(() => {
    const map = new Map<string, MissionOrder>();
    missions.forEach((m) => map.set(m.id, m));
    return map;
  }, [missions]);

  // Filter expenses for the selected month (+ general toggle)
  const monthlyExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (!exp.date.startsWith(selectedMonth)) return false;
      if (!includeGeneral && !exp.missionId) return false;
      return true;
    });
  }, [expenses, selectedMonth, includeGeneral]);

  // Build daily stacked chart data + KPI stats
  const { stackedDailyData, summaryStats } = useMemo(() => {
    const toDisplayVal = (riels: number) =>
      chartCurrency === 'រៀល' ? Math.round(riels) : Number((riels / safeRate).toFixed(2));

    let totalRiels = 0;
    let totalDollars = 0;
    let totalEquivRiels = 0;
    const categorySet = new Set<ExpenseCategory>();
    const dayMap = new Map<
      string,
      {
        date: string;
        catRiels: Record<ExpenseCategory, number>;
        totalEquivRiels: number;
        entryCount: number;
      }
    >();

    monthlyExpenses.forEach((exp) => {
      const expEquiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      if (exp.currency === 'រៀល') totalRiels += exp.amount;
      else totalDollars += exp.amount;
      totalEquivRiels += expEquiv;
      categorySet.add(exp.category);

      if (!dayMap.has(exp.date)) {
        dayMap.set(exp.date, {
          date: exp.date,
          catRiels: Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0])) as Record<
            ExpenseCategory,
            number
          >,
          totalEquivRiels: 0,
          entryCount: 0,
        });
      }
      const bucket = dayMap.get(exp.date)!;
      bucket.catRiels[exp.category] = (bucket.catRiels[exp.category] || 0) + expEquiv;
      bucket.totalEquivRiels += expEquiv;
      bucket.entryCount += 1;
    });

    const sortedDays = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const chartData: Record<string, string | number>[] = sortedDays.map((day) => {
      const dayNum = day.date.slice(8, 10);
      const entry: Record<string, string | number> = {
        date: day.date,
        shortLabel: dayNum || day.date,
        fullTitle: day.date,
        total: toDisplayVal(day.totalEquivRiels),
        entryCount: day.entryCount,
      };
      EXPENSE_CATEGORIES.forEach((cat) => {
        entry[cat] = toDisplayVal(day.catRiels[cat]);
      });
      return entry;
    });

    const avgDailyEquivRiels = sortedDays.length > 0 ? totalEquivRiels / sortedDays.length : 0;

    return {
      stackedDailyData: chartData,
      summaryStats: {
        totalRiels,
        totalDollars,
        totalEquivRiels,
        activeDaysCount: sortedDays.length,
        avgDailyEquivRiels,
        activeCategoriesCount: categorySet.size,
        transactionCount: monthlyExpenses.length,
      },
    };
  }, [monthlyExpenses, chartCurrency, safeRate]);

  // Category breakdown for the selected month (or selected day filter)
  const categoryBreakdown = useMemo(() => {
    const source = selectedDayFilter
      ? monthlyExpenses.filter((exp) => exp.date === selectedDayFilter)
      : monthlyExpenses;

    const map = new Map<ExpenseCategory, { riels: number; dollars: number; equivRiels: number }>();
    EXPENSE_CATEGORIES.forEach((cat) => {
      map.set(cat, { riels: 0, dollars: 0, equivRiels: 0 });
    });

    let totalEquiv = 0;
    source.forEach((exp) => {
      const curr = map.get(exp.category) || { riels: 0, dollars: 0, equivRiels: 0 };
      if (exp.currency === 'រៀល') {
        curr.riels += exp.amount;
        curr.equivRiels += exp.amount;
        totalEquiv += exp.amount;
      } else {
        curr.dollars += exp.amount;
        curr.equivRiels += exp.amount * safeRate;
        totalEquiv += exp.amount * safeRate;
      }
      map.set(exp.category, curr);
    });

    return {
      totalEquiv,
      rows: Array.from(map.entries())
        .map(([cat, vals]) => ({
          category: cat,
          ...vals,
          percent: totalEquiv > 0 ? (vals.equivRiels / totalEquiv) * 100 : 0,
        }))
        .sort((a, b) => b.equivRiels - a.equivRiels),
    };
  }, [monthlyExpenses, selectedDayFilter, safeRate]);

  // Filtered table rows
  const tableExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...monthlyExpenses]
      .filter((exp) => {
        if (selectedDayFilter && exp.date !== selectedDayFilter) return false;
        if (q) {
          const linkedMission = exp.missionId ? missionMap.get(exp.missionId) : undefined;
          const haystack = [
            exp.description,
            exp.category,
            exp.paymentMethod,
            exp.date,
            exp.paidBy || '',
            exp.province || '',
            exp.location || '',
            exp.receiptNote || '',
            linkedMission?.title || '',
            linkedMission?.code || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const keyA = `${a.date || ''} ${a.time || ''}`;
        const keyB = `${b.date || ''} ${b.time || ''}`;
        return keyB.localeCompare(keyA) || (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [monthlyExpenses, selectedDayFilter, searchQuery, missionMap]);

  const formatChartValue = (val: number): string => {
    if (chartCurrency === 'រៀល') {
      return `${Math.round(val).toLocaleString()} ៛`;
    }
    return `$${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  };

  const formatYAxisTick = (val: number): string => {
    if (chartCurrency === 'រៀល') {
      if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M ៛`;
      if (val >= 1000) return `${Math.round(val / 1000)}k ៛`;
      return `${val} ៛`;
    }
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}k`;
    return `$${val}`;
  };

  const handleExportDailyPdf = async () => {
    if (isExportingPdf) return;
    if (monthlyExpenses.length === 0) {
      setPdfError(
        t(
          'មិនទាន់មានទិន្នន័យចំណាយសម្រាប់នាំចេញ PDF ក្នុងខែនេះទេ។',
          'No daily expense records available to export as PDF for this month.'
        )
      );
      return;
    }

    setIsExportingPdf(true);
    setPdfError(null);
    try {
      const monthLabel = formatLocalizedMonth(selectedMonth, languageMode);
      const firstOrg = missions.find((m) => m.organization)?.organization;
      const firstSubOrg = missions.find((m) => m.subOrganization)?.subOrganization;
      await exportCombinedExpensesPdf({
        expenses: monthlyExpenses,
        missions,
        exchangeRate: safeRate,
        organization: firstOrg,
        subOrganization: firstSubOrg,
        subtitle: `${t('របាយការណ៍ចំណាយប្រចាំថ្ងៃ', 'Daily Expenses Report')} — ${monthLabel}`,
        digitalSignatureDataUrl: savedSignatureDataUrl,
        officialStampDataUrl: savedStampDataUrl,
        languageMode,
        filename: `daily-expenses-report-${selectedMonth}.pdf`,
      });
    } catch (err) {
      console.error('Daily expense PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF បានទេ។ សូមសាកល្បងម្តងទៀត។',
          'Failed to export daily expense PDF report. Please try again.'
        )
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls Bar (Matches MonthlyReports layout) */}
      <div className="glass-panel rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="p-2 min-h-[38px] min-w-[38px] glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl transition flex items-center justify-center shrink-0 cursor-pointer mt-0.5"
            aria-label={t('ត្រឡប់ទៅផ្ទាំងគ្រប់គ្រង', 'Back to Dashboard')}
            title={t('ត្រឡប់ទៅផ្ទាំងគ្រប់គ្រង', 'Back to Dashboard')}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t('របាយការណ៍ចំណាយប្រចាំថ្ងៃ', 'Daily Expense Reports')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t('សង្ខេបការចាយវាយប្រចាំថ្ងៃតាមប្រភេទចំណាយសម្រាប់', 'Daily category expenditure summary for')}{' '}
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {formatLocalizedMonth(selectedMonth, languageMode)}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Month Picker */}
          <div className="flex items-center gap-1.5 glass-subpanel rounded-xl px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500 shrink-0" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value || currentMonthISO);
                setSelectedDayFilter(null);
              }}
              aria-label={t('ជ្រើសរើសខែ', 'Select Month')}
              className="bg-transparent text-xs text-slate-800 dark:text-slate-200 font-mono tabular-nums focus:outline-none"
            />
          </div>

          {selectedMonth !== currentMonthISO && (
            <button
              type="button"
              onClick={() => {
                setSelectedMonth(currentMonthISO);
                setSelectedDayFilter(null);
              }}
              className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-amber-700 dark:text-amber-400 rounded-xl font-semibold transition whitespace-nowrap cursor-pointer"
            >
              {t('ខែបច្ចុប្បន្ន', 'Current Month')}
            </button>
          )}

          {/* Exchange rate */}
          <div className="flex items-center gap-1.5 glass-subpanel rounded-xl px-2.5 py-1.5 text-xs">
            <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">$1 =</span>
            <input
              type="number"
              min={100}
              step={50}
              value={exchangeRate}
              onChange={(e) => setExchangeRate(Number(e.target.value) || 4000)}
              className="w-16 bg-transparent text-amber-600 dark:text-amber-400 font-mono tabular-nums font-bold focus:outline-none text-right"
            />
            <span className="text-slate-500 dark:text-slate-400">៛</span>
          </div>

          {/* Currency Switch */}
          <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl">
            <button
              type="button"
              onClick={() => setChartCurrency('រៀល')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                chartCurrency === 'រៀល'
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t('រៀល (៛)', 'KHR (៛)')}
            </button>
            <button
              type="button"
              onClick={() => setChartCurrency('ដុល្លារ')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                chartCurrency === 'ដុល្លារ'
                  ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-black font-bold shadow-[0_3px_10px_rgba(16,185,129,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t('ដុល្លារ ($)', 'USD ($)')}
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportDailyPdf}
            disabled={isExportingPdf}
            className="px-3.5 py-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/35 backdrop-blur-md font-bold rounded-xl text-xs transition flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{t('នាំចេញ PDF', 'Export PDF')}</span>
          </button>

          <button
            type="button"
            onClick={() => exportFullWorkbookToExcel(missions, monthlyExpenses, safeRate, languageMode)}
            className="px-3.5 py-2 bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-black font-bold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] text-xs transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{t('នាំចេញ Excel', 'Export Excel')}</span>
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="p-3 rounded-xl bg-red-500/15 backdrop-blur-md border border-red-400/35 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2">
          <span>{pdfError}</span>
          <button
            type="button"
            onClick={() => setPdfError(null)}
            className="text-red-700 hover:text-red-900 dark:text-red-200 dark:hover:text-white font-semibold cursor-pointer"
          >
            {t('បិទ', 'Close')}
          </button>
        </div>
      )}

      {/* 4 KPI Cards (Matches MonthlyReports layout) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {t('ចំណាយប្រចាំថ្ងៃខែនេះ', 'Monthly Daily Spend')}
            </span>
            <div className="mt-1 space-y-0.5 font-mono tabular-nums">
              <span className="text-base font-bold text-slate-900 dark:text-white block">
                {summaryStats.totalRiels.toLocaleString()} ៛
              </span>
              {summaryStats.totalDollars > 0 && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 block">
                  +${summaryStats.totalDollars.toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {t('សមមូលចំណាយសរុប', 'Total Equivalent Spend')}
            </span>
            <span className="text-base font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums block mt-1">
              {chartCurrency === 'រៀល'
                ? `${Math.round(summaryStats.totalEquivRiels).toLocaleString()} ៛`
                : `$${(summaryStats.totalEquivRiels / safeRate).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}`}
            </span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-sky-600 dark:text-sky-400 rounded-xl shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {t('មធ្យមក្នុងមួយថ្ងៃ', 'Daily Average Spend')}
            </span>
            <span className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums block mt-1">
              {chartCurrency === 'រៀល'
                ? `${Math.round(summaryStats.avgDailyEquivRiels).toLocaleString()} ៛`
                : `$${(summaryStats.avgDailyEquivRiels / safeRate).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}`}{' '}
              <span className="text-xs font-sans font-normal text-slate-500 dark:text-slate-400">
                ({summaryStats.activeDaysCount} {t('ថ្ងៃ', 'd')})
              </span>
            </span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {t('ប្រតិបត្តិការក្នុងខែនេះ', 'Monthly Transactions')}
            </span>
            <span className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums block mt-1">
              {summaryStats.transactionCount} {t('កំណត់ត្រា', 'entries')}
            </span>
          </div>
        </div>
      </div>

      {/* Stacked Daily Bar Chart Card (Matches MonthlyReports layout) */}
      <section className="glass-panel rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ក្រាហ្វិកចំណាយប្រចាំថ្ងៃតាមកាលបរិច្ឆេទ និងប្រភេទ', 'Daily Stacked Expenditure Chart')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('ចុចលើថ្ងៃណាមួយដើម្បីត្រងតារាងខាងក្រោមក្នុង', 'Tap any day bar to filter table below for')}{' '}
                {formatLocalizedMonth(selectedMonth, languageMode)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {selectedDayFilter && (
              <button
                type="button"
                onClick={() => setSelectedDayFilter(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30 transition whitespace-nowrap cursor-pointer"
              >
                {t('បង្ហាញគ្រប់ថ្ងៃ', 'All Days')} ({selectedDayFilter})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIncludeGeneral((prev) => !prev);
                setSelectedDayFilter(null);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition whitespace-nowrap cursor-pointer ${
                includeGeneral
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                  : 'bg-slate-50 dark:bg-[#1C212C] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/[0.08] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {includeGeneral
                ? t('រួមបញ្ចូលចំណាយទូទៅ', 'Include General Expenses')
                : t('តែបេសកកម្មផ្លូវការ', 'Missions Only')}
            </button>
          </div>
        </div>

        {stackedDailyData.length > 0 && summaryStats.transactionCount > 0 ? (
          <div className="w-full h-[320px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stackedDailyData}
                margin={{ top: 12, right: 16, left: 8, bottom: 10 }}
                onClick={(state) => {
                  if (state?.activeTooltipIndex != null) {
                    const idx = Number(state.activeTooltipIndex);
                    const target = stackedDailyData[idx];
                    if (target?.date) {
                      const clickedDate = String(target.date);
                      setSelectedDayFilter((prev) => (prev === clickedDate ? null : clickedDate));
                    }
                  }
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)'}
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatYAxisTick}
                  tick={{
                    fill: isLight ? '#475569' : '#94A3B8',
                    fontSize: 11,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                />
                <Tooltip
                  cursor={{ fill: isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0].payload as Record<string, string | number>;
                    const nonZeroCats = EXPENSE_CATEGORIES.filter(
                      (cat) => Number(item[cat] || 0) > 0
                    );
                    return (
                      <div className="glass-tooltip rounded-xl p-3 text-xs space-y-2 max-w-[300px]">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white leading-snug font-mono">
                            {String(item.fullTitle)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {Number(item.entryCount || 0)} {t('ប្រតិបត្តិការ', 'entries')}
                          </div>
                        </div>

                        {nonZeroCats.length > 0 && (
                          <div className="pt-1.5 border-t border-slate-200 dark:border-white/[0.08] space-y-1 font-mono tabular-nums">
                            {nonZeroCats.map((cat) => (
                              <div key={cat} className="flex items-center justify-between gap-4">
                                <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-sans">
                                  <span
                                    className="w-2 h-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                                  />
                                  {getCategoryLabel(cat, languageMode)}
                                </span>
                                <span className="text-slate-900 dark:text-white font-semibold">
                                  {formatChartValue(Number(item[cat]))}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="pt-1.5 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-4 font-mono tabular-nums">
                          <span className="text-slate-700 dark:text-slate-300 font-sans font-semibold">
                            {t('សរុបថ្ងៃនេះ៖', 'Day Total:')}
                          </span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {formatChartValue(Number(item.total || 0))}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                  formatter={(value) => <span className="text-slate-700 dark:text-slate-300">{value}</span>}
                />
                {EXPENSE_CATEGORIES.map((category, idx) => (
                  <Bar
                    key={category}
                    dataKey={category}
                    name={getCategoryLabel(category, languageMode)}
                    stackId="dailyExpenses"
                    fill={CATEGORY_COLORS[category]}
                    maxBarSize={44}
                    radius={
                      idx === EXPENSE_CATEGORIES.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                    }
                    animationDuration={250}
                    className="cursor-pointer"
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-12 text-center space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('មិនទាន់មានទិន្នន័យចំណាយសម្រាប់ខែនេះទេ។', 'No daily expenses recorded for this month yet.')}
            </p>
          </div>
        )}
      </section>

      {/* Spend by Category Breakdown */}
      <section className="glass-panel rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('ចំណាយតាមប្រភេទ', 'Spend by Category')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t('សមាមាត្រចំណាយប្រចាំថ្ងៃតាមប្រភេទនីមួយៗសម្រាប់', 'Breakdown across expense categories for')}{' '}
              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                {selectedDayFilter || formatLocalizedMonth(selectedMonth, languageMode)}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            {summaryStats.activeCategoriesCount} {t('ប្រភេទសកម្ម', 'active categories')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
          {categoryBreakdown.rows.map((row) => (
            <div key={row.category} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300 truncate">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: CATEGORY_COLORS[row.category] }}
                  />
                  <span className="truncate">{getCategoryLabel(row.category, languageMode)}</span>
                </span>
                <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                  {row.riels > 0 && (
                    <span className="text-slate-900 dark:text-slate-200">
                      {row.riels.toLocaleString()} ៛
                    </span>
                  )}
                  {row.dollars > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      ${row.dollars.toLocaleString()}
                    </span>
                  )}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 w-9 text-right">
                    {row.percent.toFixed(0)}%
                  </span>
                </div>
              </div>
              <div className="w-full h-1.5 bg-slate-900/10 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${row.percent > 0 ? Math.max(row.percent, 3) : 0}%`,
                    backgroundColor: CATEGORY_COLORS[row.category],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Expenses Table (Matches MonthlyReports table structure) */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('តារាងសង្ខេបចំណាយប្រចាំថ្ងៃ', 'Daily Expense Summary Table')} (
              {selectedDayFilter || formatLocalizedMonth(selectedMonth, languageMode)})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(
                'ចុចលើជួរណាមួយដើម្បីមើលព័ត៌មានលម្អិត ឬចូលមើលសង្ខេបបេសកកម្ម',
                'Click any row to inspect details or open linked mission summary'
              )}
            </p>
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('ស្វែងរកក្នុងតារាង...', 'Search table...')}
              className="w-full pl-8 pr-3 py-1.5 min-h-[36px] rounded-xl glass-subpanel text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">{t('កាលបរិច្ឆេទ', 'Date')}</th>
                <th className="px-4 py-3">{t('ការពិពណ៌នា និងបេសកកម្ម', 'Description & Mission')}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t('ប្រភេទ', 'Category')}</th>
                <th className="px-4 py-3 whitespace-nowrap">{t('ទូទាត់តាម', 'Payment')}</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('ចំនួនទឹកប្រាក់', 'Amount')}
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('សមមូល', 'Equiv.')}
                </th>
                <th className="px-4 py-3 text-center whitespace-nowrap">
                  {t('សកម្មភាព', 'Action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {tableExpenses.length > 0 ? (
                tableExpenses.map((exp) => {
                  const linkedMission = exp.missionId ? missionMap.get(exp.missionId) : undefined;
                  const equivRiels = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
                  const isExpanded = expandedExpenseId === exp.id;
                  return (
                    <React.Fragment key={exp.id}>
                      <tr
                        onClick={() =>
                          setExpandedExpenseId((prev) => (prev === exp.id ? null : exp.id))
                        }
                        className="hover:bg-white/50 dark:hover:bg-white/[0.05] transition cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                          <div>{exp.date}</div>
                          {exp.time && (
                            <div className="text-[11px] text-slate-400">{exp.time}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {exp.description}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {linkedMission
                              ? `${linkedMission.code ? `${linkedMission.code} · ` : ''}${linkedMission.title}`
                              : t('ចំណាយទូទៅ', 'General Expense')}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: CATEGORY_COLORS[exp.category] }}
                            />
                            <span>{getCategoryLabel(exp.category, languageMode)}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {getPaymentMethodLabel(exp.paymentMethod, languageMode)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                            exp.currency === 'រៀល'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {exp.currency === 'រៀល'
                            ? `${exp.amount.toLocaleString()} ៛`
                            : `$${exp.amount.toLocaleString()}`}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold whitespace-nowrap">
                          {chartCurrency === 'រៀល'
                            ? `${Math.round(equivRiels).toLocaleString()} ៛`
                            : `$${(equivRiels / safeRate).toLocaleString(undefined, {
                                maximumFractionDigits: 2,
                              })}`}
                        </td>
                        <td
                          className="px-4 py-3 text-center whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {linkedMission ? (
                            <button
                              type="button"
                              onClick={() => onViewMissionSummary(linkedMission.id)}
                              className="px-3 py-1.5 text-xs bg-amber-50 dark:bg-[#1C212C] hover:bg-amber-100 dark:hover:bg-[#252B3A] text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-500/25 rounded-lg font-semibold transition cursor-pointer"
                            >
                              {t('របាយការណ៍សង្ខេប', 'Summary Report')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedExpenseId((prev) => (prev === exp.id ? null : exp.id))
                              }
                              className="px-3 py-1.5 text-xs bg-white dark:bg-[#1C212C] hover:bg-slate-100 dark:hover:bg-[#252B3A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.08] rounded-lg font-semibold transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{t('លម្អិត', 'Details')}</span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-white/[0.03]">
                          <td colSpan={7} className="px-4 py-3 text-[11px] text-slate-600 dark:text-slate-300">
                            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                              {exp.paidBy && (
                                <span className="inline-flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-slate-400" />
                                  {t('អ្នកចេញប្រាក់៖', 'Paid by:')}{' '}
                                  <strong className="text-slate-900 dark:text-white">
                                    {exp.paidBy}
                                  </strong>
                                </span>
                              )}
                              {(exp.province || exp.location) && (
                                <span className="inline-flex items-center gap-1.5">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                  {[
                                    exp.province
                                      ? formatProvinceName(exp.province, languageMode)
                                      : '',
                                    exp.district || '',
                                    exp.location || '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              )}
                              {exp.receiptNote && (
                                <span className="inline-flex items-center gap-1.5">
                                  <Receipt className="w-3.5 h-3.5 text-slate-400" />
                                  {exp.receiptNote}
                                </span>
                              )}
                              {exp.isSplit && exp.splitWith && exp.splitWith.length > 0 && (
                                <span>
                                  {t('ចែកគ្នា៖', 'Split:')} {exp.splitWith.join(', ')}
                                  {exp.isSettled
                                    ? ` · ${t('ទូទាត់រួច', 'Settled')}`
                                    : ''}
                                </span>
                              )}
                              {!exp.paidBy &&
                                !exp.province &&
                                !exp.location &&
                                !exp.receiptNote &&
                                !exp.isSplit && (
                                  <span className="text-slate-400">
                                    {t('គ្មានព័ត៌មានបន្ថែម', 'No additional details recorded')}
                                  </span>
                                )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                    {t('មិនទាន់មានទិន្នន័យចំណាយប្រចាំថ្ងៃសម្រាប់ការជ្រើសរើសនេះទេ។', 'No daily expenses match the current selection.')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
