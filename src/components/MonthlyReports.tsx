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
  BarChart3,
  Briefcase,
  Calendar,
  Download,
  FileSpreadsheet,
  Landmark,
  Loader2,
  Receipt,
  Wallet,
} from 'lucide-react';
import { exportFullWorkbookToExcel } from '../utils/excelExport';
import { exportCombinedExpensesPdf } from '../utils/pdfExport';
import {
  formatDestinationsList,
  formatLocalizedMonth,
  getCategoryLabel,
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

interface MonthlyReportsProps {
  missions: MissionOrder[];
  dailyExpenses: DailyExpense[];
  defaultExchangeRate?: number;
  defaultCurrency?: 'រៀល' | 'ដុល្លារ';
  languageMode?: LanguageMode;
  theme?: 'dark' | 'light';
  onViewMissionSummary: (missionId: string) => void;
  onNavigateExpenses: () => void;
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

export default function MonthlyReports({
  missions,
  dailyExpenses,
  defaultExchangeRate,
  defaultCurrency,
  languageMode = 'bilingual',
  theme = 'dark',
  onViewMissionSummary,
  onNavigateExpenses,
}: MonthlyReportsProps) {
  const isLight = theme === 'light';
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const currentMonthISO = getCurrentMonthISO();
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthISO);
  const [chartCurrency, setChartCurrency] = useState<'រៀល' | 'ដុល្លារ'>(defaultCurrency || 'រៀល');
  const [exchangeRate, setExchangeRate] = useState<number>(defaultExchangeRate || 4000);
  const [includeGeneral, setIncludeGeneral] = useState<boolean>(true);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Filter expenses for the selected month
  const monthlyExpenses = useMemo(() => {
    return dailyExpenses.filter((exp) => exp.date.startsWith(selectedMonth));
  }, [dailyExpenses, selectedMonth]);

  // Build stacked chart rows across all missions (+ optional unlinked general row)
  const { stackedChartData, summaryStats, missionRows } = useMemo(() => {
    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

    const toDisplayVal = (riels: number) =>
      chartCurrency === 'រៀល' ? Math.round(riels) : Number((riels / safeRate).toFixed(2));

    let totalMissionRiels = 0;
    let totalMissionDollars = 0;
    let totalMissionEquivRiels = 0;
    let activeMissionCount = 0;

    const rows = missions.map((m) => {
      const linked = monthlyExpenses.filter((e) => e.missionId === m.id);
      if (linked.length > 0) activeMissionCount += 1;

      const catRiels = Object.fromEntries(
        EXPENSE_CATEGORIES.map((c) => [c, 0])
      ) as Record<ExpenseCategory, number>;

      let rawRiels = 0;
      let rawDollars = 0;
      let equivRiels = 0;

      linked.forEach((exp) => {
        const expEquiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
        catRiels[exp.category] = (catRiels[exp.category] || 0) + expEquiv;
        if (exp.currency === 'រៀល') rawRiels += exp.amount;
        else rawDollars += exp.amount;
        equivRiels += expEquiv;
      });

      totalMissionRiels += rawRiels;
      totalMissionDollars += rawDollars;
      totalMissionEquivRiels += equivRiels;

      const shortCode = m.code ? m.code.replace('លេខ៖ ', '').trim() : '';
      const shortTitle = m.title.length > 20 ? `${m.title.slice(0, 20)}…` : m.title;

      const chartEntry: Record<string, string | number> = {
        id: m.id,
        shortLabel: shortCode || shortTitle,
        fullTitle: m.title,
        code: m.code || '',
        total: toDisplayVal(equivRiels),
        rawRiels,
        rawDollars,
        entryCount: linked.length,
      };

      EXPENSE_CATEGORIES.forEach((cat) => {
        chartEntry[cat] = toDisplayVal(catRiels[cat]);
      });

      return {
        mission: m,
        chartEntry,
        rawRiels,
        rawDollars,
        equivRiels,
        entryCount: linked.length,
      };
    });

    // Unlinked general expenses for the month
    const generalExpenses = monthlyExpenses.filter((e) => !e.missionId);
    let generalRiels = 0;
    let generalDollars = 0;
    let generalEquivRiels = 0;

    const generalCatRiels = Object.fromEntries(
      EXPENSE_CATEGORIES.map((c) => [c, 0])
    ) as Record<ExpenseCategory, number>;

    generalExpenses.forEach((exp) => {
      const expEquiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      generalCatRiels[exp.category] = (generalCatRiels[exp.category] || 0) + expEquiv;
      if (exp.currency === 'រៀល') generalRiels += exp.amount;
      else generalDollars += exp.amount;
      generalEquivRiels += expEquiv;
    });

    const chartData: Record<string, string | number>[] = rows.map((r) => r.chartEntry);

    if (includeGeneral && generalExpenses.length > 0) {
      const generalEntry: Record<string, string | number> = {
        id: '__general__',
        shortLabel: tr(languageMode, 'ចំណាយទូទៅ', 'General'),
        fullTitle: tr(
          languageMode,
          'ចំណាយទូទៅប្រចាំថ្ងៃ (មិនភ្ជាប់បេសកកម្ម)',
          'General Daily Expenses (Unlinked)'
        ),
        code: '',
        total: toDisplayVal(generalEquivRiels),
        rawRiels: generalRiels,
        rawDollars: generalDollars,
        entryCount: generalExpenses.length,
      };
      EXPENSE_CATEGORIES.forEach((cat) => {
        generalEntry[cat] = toDisplayVal(generalCatRiels[cat]);
      });
      chartData.push(generalEntry);
    }

    const totalAllEquivRiels = totalMissionEquivRiels + (includeGeneral ? generalEquivRiels : 0);

    return {
      stackedChartData: chartData,
      missionRows: rows,
      summaryStats: {
        totalMissionRiels,
        totalMissionDollars,
        totalMissionEquivRiels,
        generalRiels,
        generalDollars,
        generalEquivRiels,
        totalAllEquivRiels,
        activeMissionCount,
        transactionCount: monthlyExpenses.length,
      },
    };
  }, [missions, monthlyExpenses, exchangeRate, chartCurrency, includeGeneral, languageMode]);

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

  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

  const handleExportMonthlyPdf = async () => {
    if (isExportingPdf) return;
    const filteredExpenses = includeGeneral
      ? monthlyExpenses
      : monthlyExpenses.filter((e) => Boolean(e.missionId));
    if (filteredExpenses.length === 0) {
      setPdfError(
        t(
          'មិនទាន់មានទិន្នន័យចំណាយសម្រាប់នាំចេញ PDF ក្នុងខែនេះទេ។',
          'No expense records available to export as PDF for this month.'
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
        expenses: filteredExpenses,
        missions,
        exchangeRate: safeRate,
        organization: firstOrg,
        subOrganization: firstSubOrg,
        subtitle: `${t('របាយការណ៍សរុបចំណាយប្រចាំខែ', 'Monthly Expense Report')} — ${monthLabel}`,
        languageMode,
        filename: `monthly-expense-report-${selectedMonth}.pdf`,
      });
    } catch (err) {
      console.error('Monthly PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF បានទេ។ សូមសាកល្បងម្តងទៀត។',
          'Failed to export monthly PDF report. Please try again.'
        )
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls Bar */}
      <div className="glass-panel rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {t('របាយការណ៍ចំណាយប្រចាំខែតាមបេសកកម្ម', 'Monthly Expense Reports')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t('សង្ខេបការចាយវាយសរុបតាមប្រភេទចំណាយសម្រាប់', 'Stacked category expenditure summary for')}{' '}
            <span className="text-amber-600 dark:text-amber-400 font-semibold">
              {formatLocalizedMonth(selectedMonth, languageMode)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Month Picker */}
          <div className="flex items-center gap-1.5 glass-subpanel rounded-xl px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500 shrink-0" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || currentMonthISO)}
              aria-label={t('ជ្រើសរើសខែ', 'Select Month')}
              className="bg-transparent text-xs text-slate-800 dark:text-slate-200 font-mono tabular-nums focus:outline-none"
            />
          </div>

          {selectedMonth !== currentMonthISO && (
            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonthISO)}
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
            onClick={handleExportMonthlyPdf}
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

      {/* Monthly KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
              {t('ចំណាយបេសកកម្មខែនេះ', 'Monthly Mission Spend')}
            </span>
            <div className="mt-1 space-y-0.5 font-mono tabular-nums">
              <span className="text-base font-bold text-slate-900 dark:text-white block">
                {summaryStats.totalMissionRiels.toLocaleString()} ៛
              </span>
              {summaryStats.totalMissionDollars > 0 && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 block">
                  +${summaryStats.totalMissionDollars.toLocaleString()}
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
                ? `${Math.round(summaryStats.totalAllEquivRiels).toLocaleString()} ៛`
                : `$${(summaryStats.totalAllEquivRiels / safeRate).toLocaleString(undefined, {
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
              {t('បេសកកម្មមានចំណាយ', 'Active Spending Missions')}
            </span>
            <span className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums block mt-1">
              {summaryStats.activeMissionCount} / {missions.length} {t('បេសកកម្ម', 'missions')}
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

      {/* Stacked Bar Chart Card */}
      <section className="glass-panel rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ក្រាហ្វិកចំណាយសរុបតាមបេសកកម្ម និងប្រភេទ', 'Stacked Category Expenditure Chart')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('ការបំបែកប្រភេទចំណាយសម្រាប់បេសកកម្មនីមួយៗក្នុង', 'Category breakdown per mission in')}{' '}
                {formatLocalizedMonth(selectedMonth, languageMode)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIncludeGeneral((prev) => !prev)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition whitespace-nowrap shrink-0 cursor-pointer ${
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

        {stackedChartData.length > 0 && summaryStats.transactionCount > 0 ? (
          <div className="w-full h-[320px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stackedChartData}
                margin={{ top: 12, right: 16, left: 8, bottom: 10 }}
                onClick={(state) => {
                  if (state?.activeTooltipIndex != null) {
                    const idx = Number(state.activeTooltipIndex);
                    const target = stackedChartData[idx];
                    if (target?.id && target.id !== '__general__') {
                      onViewMissionSummary(String(target.id));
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
                          <div className="font-bold text-slate-900 dark:text-white leading-snug">
                            {String(item.fullTitle)}
                          </div>
                          {item.code && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                              {String(item.code)}
                            </div>
                          )}
                        </div>

                        {nonZeroCats.length > 0 ? (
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
                        ) : (
                          <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
                            {t('មិនមានចំណាយក្នុងខែនេះទេ', 'No expenses this month')}
                          </div>
                        )}

                        <div className="pt-1.5 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between gap-4 font-mono tabular-nums">
                          <span className="text-slate-700 dark:text-slate-300 font-sans font-semibold">
                            {t('សរុបខែនេះ៖', 'Month Total:')}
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
                    stackId="monthlyExpenses"
                    fill={CATEGORY_COLORS[category]}
                    maxBarSize={52}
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
          <div className="py-12 text-center space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('មិនទាន់មានទិន្នន័យចំណាយសម្រាប់ខែនេះទេ។', 'No expenses recorded for this month yet.')}
            </p>
            <button
              type="button"
              onClick={onNavigateExpenses}
              className="px-4 py-2 text-xs bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg transition cursor-pointer"
            >
              + {t('កត់ត្រាចំណាយប្រចាំថ្ងៃ', 'Record Daily Expense')}
            </button>
          </div>
        )}
      </section>

      {/* Monthly Mission Expenditures Table */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('តារាងសង្ខេបចំណាយតាមបេសកកម្ម', 'Monthly Mission Expense Summary')} (
              {formatLocalizedMonth(selectedMonth, languageMode)})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(
                'ចុចលើ «របាយការណ៍សង្ខេប» ដើម្បីមើលសមតុល្យថវិកានៅសល់ និងបោះពុម្ព',
                'Click Summary Report to inspect remaining budget balance and print'
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
              <tr>
                <th className="px-4 py-3">{t('បេសកកម្ម', 'Mission')}</th>
                <th className="px-4 py-3 text-center whitespace-nowrap">
                  {t('ប្រតិបត្តិការ', 'Entries')}
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('ចំណាយ (រៀល)', 'Spend (KHR)')}
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('ចំណាយ ($)', 'Spend (USD)')}
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('សមមូលសរុប', 'Total Equiv.')}
                </th>
                <th className="px-4 py-3 text-center whitespace-nowrap">
                  {t('សកម្មភាព', 'Action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {missionRows.map((row) => (
                <tr key={row.mission.id} className="hover:bg-white/50 dark:hover:bg-white/[0.05] transition">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{row.mission.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {row.mission.code || t('គ្មានកូដ', 'No Code')} ·{' '}
                      {formatDestinationsList(row.mission.destinations, languageMode)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center font-mono tabular-nums">
                    {row.entryCount}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                    {row.rawRiels.toLocaleString()} ៛
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                    ${row.rawDollars.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold whitespace-nowrap">
                    {chartCurrency === 'រៀល'
                      ? `${Math.round(row.equivRiels).toLocaleString()} ៛`
                      : `$${(row.equivRiels / safeRate).toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}`}
                  </td>
                  <td className="px-4 py-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onViewMissionSummary(row.mission.id)}
                      className="px-3 py-1.5 text-xs bg-amber-50 dark:bg-[#1C212C] hover:bg-amber-100 dark:hover:bg-[#252B3A] text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-500/25 rounded-lg font-semibold transition cursor-pointer"
                    >
                      {t('របាយការណ៍សង្ខេប', 'Summary Report')}
                    </button>
                  </td>
                </tr>
              ))}
              {includeGeneral && summaryStats.generalEquivRiels > 0 && (
                <tr className="bg-slate-50/70 dark:bg-[#1C212C]/30">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {t('ចំណាយទូទៅប្រចាំថ្ងៃ (មិនភ្ជាប់បេសកកម្ម)', 'General Daily Expenses (Unlinked)')}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center font-mono tabular-nums">
                    {monthlyExpenses.filter((e) => !e.missionId).length}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                    {summaryStats.generalRiels.toLocaleString()} ៛
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                    ${summaryStats.generalDollars.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold whitespace-nowrap">
                    {chartCurrency === 'រៀល'
                      ? `${Math.round(summaryStats.generalEquivRiels).toLocaleString()} ៛`
                      : `$${(summaryStats.generalEquivRiels / safeRate).toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}`}
                  </td>
                  <td className="px-4 py-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={onNavigateExpenses}
                      className="px-3 py-1.5 text-xs bg-white dark:bg-[#1C212C] hover:bg-slate-100 dark:hover:bg-[#252B3A] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/[0.08] rounded-lg font-semibold transition cursor-pointer"
                    >
                      {t('មើលចំណាយ', 'View Expenses')}
                    </button>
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
