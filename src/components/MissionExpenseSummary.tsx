/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useRef, useState } from 'react';
import {
  DailyExpense,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  MissionOrder,
} from '../types';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Flame,
  Loader2,
  PieChart as PieChartIcon,
  Plus,
  Printer,
  TrendingUp,
  Users,
} from 'lucide-react';
import { exportSingleMissionToExcel } from '../utils/excelExport';
import {
  buildPersonSplitSummaries,
  exportElementAsA4Pdf,
  exportPerPersonSplitPdf,
  getExpensePersonShare,
  hasCustomSplitAmounts,
} from '../utils/pdfExport';
import DocumentWatermark, { getDocumentWatermarkConfig } from './DocumentWatermark';
import MissionBudgetProgress from './MissionBudgetProgress';
import {
  computeMissionBudgetMetrics,
  computeMissionCategoryAlerts,
  formatBudgetEquiv,
} from '../utils/budgetMetrics';
import { PaymentQrConfig, resolvePaymentQrImage } from '../utils/paymentQr';
import {
  formatDestinationsList,
  formatDistrictName,
  formatLocalizedDate,
  formatOrgPresetName,
  formatProvinceName,
  getBudgetCategoryLabel,
  getCategoryLabel,
  getLocationPresetLabel,
  getMemberRoleLabel,
  getPaymentMethodLabel,
  LanguageMode,
  tr,
} from '../utils/i18n';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface MissionExpenseSummaryProps {
  mission: MissionOrder;
  missions: MissionOrder[];
  expenses: DailyExpense[];
  defaultExchangeRate?: number;
  defaultCurrency?: 'រៀល' | 'ដុល្លារ';
  languageMode?: LanguageMode;
  theme?: 'dark' | 'light';
  budgetWarningThresholdPercent?: number;
  paymentQrConfig?: PaymentQrConfig;
  onSelectMission: (missionId: string) => void;
  onBack: () => void;
  onViewLetter: () => void;
  onViewPrintableSummary?: () => void;
  onAddExpenseForMission: (missionId: string) => void;
}

const mapBudgetCategoryToExpenseCategory = (
  category: MissionOrder['budgetItems'][number]['category']
): ExpenseCategory => {
  switch (category) {
    case 'ថ្លៃស្នាក់នៅ':
      return 'ស្នាក់នៅ';
    case 'មធ្យោបាយធ្វើដំណើរ':
      return 'ធ្វើដំណើរ';
    case 'ហូបចុក':
      return 'ហូបចុក';
    case 'ប្រេងឥន្ធនៈ':
      return 'ប្រេងឥន្ធនៈ';
    default:
      return 'ផ្សេងៗ';
  }
};

const formatKhmerNumber = (num: number): string => {
  const khmerDigits = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
  return num
    .toString()
    .split('')
    .map((digit) => {
      const parsed = parseInt(digit, 10);
      return isNaN(parsed) ? digit : khmerDigits[parsed];
    })
    .join('');
};

const parseDateKhmer = (dateStr: string) => {
  if (!dateStr) return { day: '.....', month: '..........', year: '២០២៦' };
  const parts = dateStr.split('-').map(Number);
  const dateObj =
    parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date(dateStr);
  if (isNaN(dateObj.getTime())) {
    return { day: '.....', month: dateStr, year: '២០២៦' };
  }

  const khmerMonths = [
    'មករា',
    'កុម្ភៈ',
    'មីនា',
    'មេសា',
    'ឧសភា',
    'មិថុនា',
    'កក្កដា',
    'សីហា',
    'កញ្ញា',
    'តុលា',
    'វិច្ឆិកា',
    'ធ្នូ',
  ];

  return {
    day: formatKhmerNumber(dateObj.getDate()),
    month: khmerMonths[dateObj.getMonth()],
    year: formatKhmerNumber(dateObj.getFullYear()),
  };
};

const formatSignedCurrency = (amount: number, currency: 'រៀល' | 'ដុល្លារ'): string => {
  const absFormatted = Math.abs(amount).toLocaleString();
  const prefix = amount < 0 ? '-' : '';
  return currency === 'រៀល' ? `${prefix}${absFormatted} ៛` : `${prefix}$${absFormatted}`;
};

export default function MissionExpenseSummary({
  mission,
  missions,
  expenses,
  defaultExchangeRate,
  defaultCurrency,
  languageMode = 'bilingual',
  theme = 'dark',
  budgetWarningThresholdPercent = 80,
  paymentQrConfig,
  onSelectMission,
  onBack,
  onViewLetter,
  onViewPrintableSummary,
  onAddExpenseForMission,
}: MissionExpenseSummaryProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const summaryRef = useRef<HTMLElement | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(defaultExchangeRate || 4000);
  const [showPlannedItems, setShowPlannedItems] = useState<boolean>(true);
  const [chartScope, setChartScope] = useState<'missions' | 'categories'>('missions');
  const [chartCurrency, setChartCurrency] = useState<'រៀល' | 'ដុល្លារ'>(defaultCurrency || 'រៀល');
  const [pieBasis, setPieBasis] = useState<'actual' | 'estimated'>('actual');
  const [lineMode, setLineMode] = useState<'both' | 'daily' | 'cumulative'>('both');
  const [exportingPdf, setExportingPdf] = useState<'combined' | 'per-person' | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const missionExpenses = useMemo(() => {
    return expenses
      .filter((e) => e.missionId === mission.id)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.createdAt.localeCompare(b.createdAt);
      });
  }, [expenses, mission.id]);

  const splitPersonSummary = useMemo(
    () => buildPersonSplitSummaries(missionExpenses, [mission], exchangeRate, languageMode),
    [missionExpenses, mission, exchangeRate, languageMode]
  );

  const handleExportCombinedPdf = async () => {
    if (!summaryRef.current || exportingPdf) return;
    setExportingPdf('combined');
    setPdfError(null);
    try {
      const asciiPart = (mission.code || '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const safeName = asciiPart || mission.id.slice(0, 8);
      const watermark = getDocumentWatermarkConfig(mission.status, languageMode, mission.code);
      await exportElementAsA4Pdf(
        summaryRef.current,
        `mission-expense-summary-${safeName}.pdf`,
        {
          watermarkText: watermark.text,
          watermarkSubtext: watermark.subtext,
          watermarkTone: watermark.tone,
        }
      );
    } catch (err) {
      console.error('Mission combined PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF រួមបានទេ។ សូមសាកល្បងប្រើប៊ូតុងបោះពុម្ព។',
          'Failed to export combined PDF. Please try Print instead.'
        )
      );
    } finally {
      setExportingPdf(null);
    }
  };

  const handleExportPerPersonPdf = async (personName?: string) => {
    if (splitPersonSummary.people.length === 0 || exportingPdf) return;
    setExportingPdf('per-person');
    setPdfError(null);
    try {
      const watermark = getDocumentWatermarkConfig(mission.status, languageMode, mission.code);
      const qrImg = paymentQrConfig ? await resolvePaymentQrImage(paymentQrConfig) : undefined;
      await exportPerPersonSplitPdf({
        expenses: missionExpenses,
        missions: [mission],
        exchangeRate,
        organization: mission.organization,
        subOrganization: mission.subOrganization,
        subtitle: `${tr(languageMode, 'បញ្ជីបែងចែកការចំណាយតាមឈ្មោះ', 'Per-Person Split Expenses')} — ${mission.title}`,
        missionTitle: mission.title,
        paymentQrImageDataUrl: qrImg,
        paymentQrBankName: paymentQrConfig?.paymentQrBankName,
        paymentQrAccountName: paymentQrConfig?.paymentQrAccountName,
        paymentQrAccountNumber: paymentQrConfig?.paymentQrAccountNumber,
        filterPersonName: personName,
        languageMode,
        watermarkText: watermark.text,
        watermarkSubtext: watermark.subtext,
        watermarkTone: watermark.tone,
      });
    } catch (err) {
      console.error('Mission per-person PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF តាមឈ្មោះបានទេ។ សូមសាកល្បងម្តងទៀត។',
          'Failed to export per-person split PDF. Please try again.'
        )
      );
    } finally {
      setExportingPdf(null);
    }
  };

  // Planned vs Actual & Remaining Budget math
  const summary = useMemo(() => {
    const plannedRiels = mission.totalBudgetRiels || 0;
    const plannedDollars = mission.totalBudgetDollars || 0;

    const actualRiels = missionExpenses
      .filter((e) => e.currency === 'រៀល')
      .reduce((sum, e) => sum + e.amount, 0);
    const actualDollars = missionExpenses
      .filter((e) => e.currency === 'ដុល្លារ')
      .reduce((sum, e) => sum + e.amount, 0);

    const remainingRiels = plannedRiels - actualRiels;
    const remainingDollars = plannedDollars - actualDollars;

    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
    const plannedEquivRiels = plannedRiels + plannedDollars * safeRate;
    const actualEquivRiels = actualRiels + actualDollars * safeRate;
    const remainingEquivRiels = plannedEquivRiels - actualEquivRiels;
    const remainingEquivDollars = remainingEquivRiels / safeRate;
    const usedPercent =
      plannedEquivRiels > 0 ? (actualEquivRiels / plannedEquivRiels) * 100 : 0;

    return {
      plannedRiels,
      plannedDollars,
      actualRiels,
      actualDollars,
      remainingRiels,
      remainingDollars,
      plannedEquivRiels,
      actualEquivRiels,
      remainingEquivRiels,
      remainingEquivDollars,
      usedPercent,
      isOverBudget: remainingEquivRiels < 0,
    };
  }, [mission.totalBudgetRiels, mission.totalBudgetDollars, missionExpenses, exchangeRate]);

  // Category aggregation (Planned vs Actual vs Remaining)
  const categoryRows = useMemo(() => {
    const map = new Map<
      ExpenseCategory,
      {
        category: ExpenseCategory;
        plannedRiels: number;
        plannedDollars: number;
        actualRiels: number;
        actualDollars: number;
        entryCount: number;
      }
    >();

    EXPENSE_CATEGORIES.forEach((cat) => {
      map.set(cat, {
        category: cat,
        plannedRiels: 0,
        plannedDollars: 0,
        actualRiels: 0,
        actualDollars: 0,
        entryCount: 0,
      });
    });

    (mission.budgetItems || []).forEach((item) => {
      const cat = mapBudgetCategoryToExpenseCategory(item.category);
      const row = map.get(cat)!;
      if (item.currency === 'រៀល') row.plannedRiels += item.total;
      else row.plannedDollars += item.total;
    });

    missionExpenses.forEach((exp) => {
      const row = map.get(exp.category) || {
        category: exp.category,
        plannedRiels: 0,
        plannedDollars: 0,
        actualRiels: 0,
        actualDollars: 0,
        entryCount: 0,
      };
      if (exp.currency === 'រៀល') row.actualRiels += exp.amount;
      else row.actualDollars += exp.amount;
      row.entryCount += 1;
      map.set(exp.category, row);
    });

    return Array.from(map.values()).filter(
      (r) =>
        r.plannedRiels > 0 ||
        r.plannedDollars > 0 ||
        r.actualRiels > 0 ||
        r.actualDollars > 0
    );
  }, [mission.budgetItems, missionExpenses]);

  // Recharts dataset: Estimated vs Actual across all missions
  const missionChartData = useMemo(() => {
    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
    return missions.map((m) => {
      const linked = expenses.filter((e) => e.missionId === m.id);
      const estRiels = (m.totalBudgetRiels || 0) + (m.totalBudgetDollars || 0) * safeRate;
      const actRiels = linked.reduce(
        (sum, e) => sum + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate),
        0
      );
      const estVal = chartCurrency === 'រៀល' ? estRiels : Number((estRiels / safeRate).toFixed(2));
      const actVal = chartCurrency === 'រៀល' ? actRiels : Number((actRiels / safeRate).toFixed(2));
      const shortCode = m.code ? m.code.replace('លេខ៖ ', '').trim() : '';
      const shortTitle = m.title.length > 22 ? `${m.title.slice(0, 22)}…` : m.title;

      return {
        id: m.id,
        shortLabel: shortCode || shortTitle,
        fullTitle: m.title,
        code: m.code,
        estimated: estVal,
        actual: actVal,
        remaining: Number((estVal - actVal).toFixed(2)),
        isSelected: m.id === mission.id,
        isOverBudget: actVal > estVal,
      };
    });
  }, [missions, expenses, mission.id, exchangeRate, chartCurrency]);

  // Recharts dataset: Estimated vs Actual by category for the selected mission
  const categoryChartData = useMemo(() => {
    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
    return categoryRows.map((row) => {
      const estRiels = row.plannedRiels + row.plannedDollars * safeRate;
      const actRiels = row.actualRiels + row.actualDollars * safeRate;
      const estVal = chartCurrency === 'រៀល' ? estRiels : Number((estRiels / safeRate).toFixed(2));
      const actVal = chartCurrency === 'រៀល' ? actRiels : Number((actRiels / safeRate).toFixed(2));

      return {
        id: row.category,
        shortLabel: getCategoryLabel(row.category, languageMode),
        fullTitle: getCategoryLabel(row.category, languageMode),
        code: mission.code,
        estimated: estVal,
        actual: actVal,
        remaining: Number((estVal - actVal).toFixed(2)),
        isSelected: true,
        isOverBudget: actVal > estVal,
      };
    });
  }, [categoryRows, exchangeRate, chartCurrency, mission.code, languageMode]);

  const activeChartData = chartScope === 'missions' ? missionChartData : categoryChartData;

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

  // Recharts PieChart dataset: Category breakdown for the selected mission
  const categoryPieData = useMemo(() => {
    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
    const raw = categoryRows
      .map((row) => {
        const rielsVal =
          pieBasis === 'actual'
            ? row.actualRiels + row.actualDollars * safeRate
            : row.plannedRiels + row.plannedDollars * safeRate;
        const value =
          chartCurrency === 'រៀល' ? rielsVal : Number((rielsVal / safeRate).toFixed(2));
        return {
          category: row.category,
          value,
          rawRiels: pieBasis === 'actual' ? row.actualRiels : row.plannedRiels,
          rawDollars: pieBasis === 'actual' ? row.actualDollars : row.plannedDollars,
          entryCount: row.entryCount,
          color: CATEGORY_COLORS[row.category] || '#64748B',
        };
      })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);

    const total = raw.reduce((sum, item) => sum + item.value, 0);
    return raw.map((item) => ({
      ...item,
      percent: total > 0 ? (item.value / total) * 100 : 0,
    }));
  }, [categoryRows, pieBasis, exchangeRate, chartCurrency]);

  const pieTotalValue = useMemo(
    () => categoryPieData.reduce((sum, item) => sum + item.value, 0),
    [categoryPieData]
  );

  // Recharts LineChart dataset: Daily & cumulative spending trend over time for this mission
  const dailyTrendData = useMemo(() => {
    if (missionExpenses.length === 0) return [];
    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

    // Aggregate missionExpenses by YYYY-MM-DD
    const byDate = new Map<string, { riels: number; count: number }>();
    missionExpenses.forEach((exp) => {
      const existing = byDate.get(exp.date) || { riels: 0, count: 0 };
      existing.riels += exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      existing.count += 1;
      byDate.set(exp.date, existing);
    });

    const sortedDates = Array.from(byDate.keys()).sort();
    const firstDate = sortedDates[0];
    const lastDate = sortedDates[sortedDates.length - 1];

    // Expand continuous calendar days if span is within 31 days
    const parseISO = (s: string) => {
      const [y, m, d] = s.split('-').map(Number);
      return new Date(y, m - 1, d);
    };
    const startObj = parseISO(firstDate);
    const endObj = parseISO(lastDate);
    const diffDays = Math.round((endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60 * 24));

    const timelineDates: string[] = [];
    if (!isNaN(diffDays) && diffDays >= 0 && diffDays <= 31) {
      for (let i = 0; i <= diffDays; i += 1) {
        const cur = new Date(startObj);
        cur.setDate(startObj.getDate() + i);
        const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(
          cur.getDate()
        ).padStart(2, '0')}`;
        timelineDates.push(iso);
      }
    } else {
      timelineDates.push(...sortedDates);
    }

    let runningRiels = 0;
    return timelineDates.map((d) => {
      const dayStat = byDate.get(d) || { riels: 0, count: 0 };
      runningRiels += dayStat.riels;

      const dailyVal =
        chartCurrency === 'រៀល'
          ? dayStat.riels
          : Number((dayStat.riels / safeRate).toFixed(2));
      const cumulativeVal =
        chartCurrency === 'រៀល'
          ? runningRiels
          : Number((runningRiels / safeRate).toFixed(2));

      return {
        date: d,
        shortDate: d.slice(5), // MM-DD
        daily: dailyVal,
        cumulative: cumulativeVal,
        entryCount: dayStat.count,
      };
    });
  }, [missionExpenses, exchangeRate, chartCurrency]);

  const plannedBudgetChartCap = useMemo(() => {
    const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
    return chartCurrency === 'រៀល'
      ? summary.plannedEquivRiels
      : Number((summary.plannedEquivRiels / safeRate).toFixed(2));
  }, [summary.plannedEquivRiels, exchangeRate, chartCurrency]);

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

  const todayDate = useMemo(() => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    return parseDateKhmer(iso);
  }, []);

  const teamLeader =
    mission.members?.find((m) => m.role === 'ប្រធានក្រុម') || mission.members?.[0];

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Control Toolbar - HIDDEN IN PRINT */}
      <div className="glass-panel p-4 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition shrink-0 cursor-pointer"
            title={t('ត្រឡប់ក្រោយ', 'Back')}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {t('របាយការណ៍សង្ខេបចំណាយ និងថវិកានៅសល់', 'Mission Expense Summary')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {mission.code ? `${mission.code} · ` : ''}
              {mission.title}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Mission Switcher */}
          <select
            value={mission.id}
            onChange={(e) => onSelectMission(e.target.value)}
            aria-label={t('ជ្រើសរើសបេសកកម្ម', 'Select Mission')}
            className="w-full sm:w-auto px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 sm:max-w-[220px] focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          >
            {missions.map((m) => (
              <option key={m.id} value={m.id} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                {m.code ? `${m.code} — ` : ''}
                {m.title}
              </option>
            ))}
          </select>

          {/* Exchange rate input */}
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

          <button
            type="button"
            onClick={() => setShowPlannedItems((prev) => !prev)}
            className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl font-medium transition whitespace-nowrap cursor-pointer"
          >
            {showPlannedItems
              ? t('លាក់តារាងគ្រោង', 'Hide Planned')
              : t('បង្ហាញតារាងគ្រោង', 'Show Planned')}
          </button>

          <button
            type="button"
            onClick={onViewLetter}
            className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl font-semibold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {t('មើលលិខិតបញ្ជា', 'View Letter')}
          </button>

          {onViewPrintableSummary && (
            <button
              type="button"
              onClick={onViewPrintableSummary}
              className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-amber-700 dark:text-amber-300 rounded-xl font-semibold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {t('ទំព័រសង្ខេបបោះពុម្ព', 'Print Summary View')}
            </button>
          )}

          <button
            type="button"
            onClick={() => onAddExpenseForMission(mission.id)}
            className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-amber-700 dark:text-amber-400 rounded-xl font-semibold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('បន្ថែមចំណាយ', 'Add Expense')}
          </button>

          <button
            type="button"
            onClick={handleExportCombinedPdf}
            disabled={Boolean(exportingPdf)}
            className="px-3.5 py-2 text-xs bg-rose-500/12 hover:bg-rose-500/20 text-rose-700 border border-rose-400/35 dark:text-rose-300 dark:border-rose-400/30 backdrop-blur-md font-bold rounded-xl transition flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            {exportingPdf === 'combined' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {t('PDF រួម', 'Combined PDF')}
          </button>

          <button
            type="button"
            onClick={() => handleExportPerPersonPdf()}
            disabled={splitPersonSummary.people.length === 0 || Boolean(exportingPdf)}
            className="px-3.5 py-2 text-xs bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 border border-sky-400/35 dark:text-sky-300 dark:border-sky-400/30 backdrop-blur-md font-bold rounded-xl transition flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 cursor-pointer"
            title={t(
              'នាំចេញ PDF បែងចែកការចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ',
              'Export Per-Person Split Expenses PDF'
            )}
          >
            {exportingPdf === 'per-person' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Users className="w-3.5 h-3.5" />
            )}
            {t('PDF តាមឈ្មោះ', 'Per-Person PDF')}
          </button>

          <button
            type="button"
            onClick={() => exportSingleMissionToExcel(mission, missionExpenses, exchangeRate, languageMode)}
            className="px-3.5 py-2 text-xs bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-black font-bold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {t('នាំចេញ Excel', 'Export Excel')}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)] transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t('បោះពុម្ព', 'Print')}
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2 print:hidden">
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

      {/* Budget Utilization Progress & Warning Banner - HIDDEN IN PRINT */}
      <div className="print:hidden space-y-2.5">
        <MissionBudgetProgress
          metrics={computeMissionBudgetMetrics(
            mission,
            expenses,
            exchangeRate,
            0,
            null,
            budgetWarningThresholdPercent
          )}
          currency={chartCurrency}
          exchangeRate={exchangeRate}
          languageMode={languageMode}
          variant="banner"
        />
        {(() => {
          const catAlerts = computeMissionCategoryAlerts(
            mission,
            expenses,
            exchangeRate,
            budgetWarningThresholdPercent
          );
          if (catAlerts.length === 0) return null;
          return (
            <div className="glass-panel rounded-xl px-4 py-3 border border-amber-500/30 bg-amber-500/5 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5" />
                {t('ការព្រមានតាមប្រភេទចំណាយ៖', 'Category Limit Alerts:')}
              </span>
              {catAlerts.map((ca) => (
                <span
                  key={ca.category}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium border ${
                    ca.level === 'over'
                      ? 'bg-red-500/12 border-red-500/35 text-red-700 dark:text-red-300'
                      : 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {ca.level === 'over' ? (
                    <Flame className="w-3 h-3 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                  )}
                  <span>{getCategoryLabel(ca.category, languageMode)}</span>
                  <span className="font-mono font-bold tabular-nums">
                    ({Math.round(ca.usedPercent)}% ·{' '}
                    {formatBudgetEquiv(ca.actualEquivRiels, chartCurrency, exchangeRate)} /{' '}
                    {formatBudgetEquiv(ca.plannedEquivRiels, chartCurrency, exchangeRate)})
                  </span>
                </span>
              ))}
            </div>
          );
        })()}
      </div>

      {/* Visual Charts Grid (Bar Chart + Category Pie Chart) - HIDDEN IN PRINT */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch print:hidden">
        {/* Left: Visual Bar Chart: Estimated vs Actual Expenditures */}
        <section className="xl:col-span-7 glass-panel rounded-2xl p-5 md:p-6 space-y-4 flex flex-col justify-between">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ក្រាហ្វិកប្រៀបធៀបថវិកាគ្រោង និងចំណាយជាក់ស្តែង', 'Planned Budget vs Actual Expenses')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {chartScope === 'missions'
                  ? t(
                      'ប្រៀបធៀបការគ្រោងទុក ធៀបនឹងចំណាយជាក់ស្តែងសម្រាប់បេសកកម្មនីមួយៗ (ចុចលើបង្គោលដើម្បីប្តូរបេសកកម្ម)',
                      'Compare planned vs actual across missions (click a bar to switch mission)'
                    )
                  : `${t('បំបែកតាមប្រភេទចំណាយសម្រាប់៖', 'Category breakdown for:')} ${mission.title}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Scope switcher: All Missions vs Categories */}
            <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl">
              <button
                type="button"
                onClick={() => setChartScope('missions')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  chartScope === 'missions'
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('តាមបេសកកម្ម', 'By Mission')} ({missions.length})
              </button>
              <button
                type="button"
                onClick={() => setChartScope('categories')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  chartScope === 'categories'
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('តាមប្រភេទនៃបេសកកម្មនេះ', 'By Category')}
              </button>
            </div>

            {/* Chart display currency switcher */}
            <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl">
              <button
                type="button"
                onClick={() => setChartCurrency('រៀល')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  chartCurrency === 'រៀល'
                    ? 'bg-white/85 dark:bg-white/[0.15] text-amber-600 dark:text-amber-300 border border-white/80 dark:border-white/20 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('រៀល (៛)', 'KHR (៛)')}
              </button>
              <button
                type="button"
                onClick={() => setChartCurrency('ដុល្លារ')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  chartCurrency === 'ដុល្លារ'
                    ? 'bg-white/85 dark:bg-white/[0.15] text-emerald-600 dark:text-emerald-300 border border-white/80 dark:border-white/20 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('ដុល្លារ ($)', 'USD ($)')}
              </button>
            </div>
          </div>
        </div>

        {activeChartData.length > 0 ? (
          <div className="w-full h-[280px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activeChartData}
                margin={{ top: 12, right: 16, left: 8, bottom: 8 }}
                barGap={6}
                onClick={(state) => {
                  if (chartScope === 'missions' && state?.activeTooltipIndex != null) {
                    const idx = Number(state.activeTooltipIndex);
                    const target = activeChartData[idx];
                    if (target?.id) {
                      onSelectMission(target.id);
                    }
                  }
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(148,163,184,0.25)' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatYAxisTick}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={74}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148,163,184,0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0].payload as (typeof activeChartData)[number];
                    return (
                      <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1.5 max-w-[280px]">
                        <div className="font-bold text-slate-900 dark:text-white leading-snug">{item.fullTitle}</div>
                        {item.code && chartScope === 'missions' && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{item.code}</div>
                        )}
                        <div className="pt-1 border-t border-slate-200 dark:border-white/[0.08] space-y-1 font-mono tabular-nums">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-amber-600 dark:text-amber-400 font-sans">
                              {t('ថវិកាគ្រោង៖', 'Planned:')}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {formatChartValue(item.estimated)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                              {t('ចំណាយជាក់ស្តែង៖', 'Actual:')}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {formatChartValue(item.actual)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
                            <span className="text-slate-600 dark:text-slate-300 font-sans">
                              {item.remaining < 0
                                ? t('លើសគម្រោង៖', 'Over Plan:')
                                : t('នៅសល់៖', 'Remaining:')}
                            </span>
                            <span
                              className={`font-bold ${
                                item.remaining < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {item.remaining < 0 ? '-' : ''}
                              {formatChartValue(Math.abs(item.remaining))}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  formatter={(value) => <span className="text-slate-700 dark:text-slate-300">{value}</span>}
                />
                <Bar
                  dataKey="estimated"
                  name={t('ថវិកាគ្រោង', 'Estimated')}
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                  animationDuration={250}
                  className={chartScope === 'missions' ? 'cursor-pointer' : ''}
                >
                  {activeChartData.map((entry) => (
                    <Cell
                      key={`est-${entry.id}`}
                      fill="#F59E0B"
                      fillOpacity={chartScope === 'missions' && !entry.isSelected ? 0.45 : 1}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="actual"
                  name={t('ចំណាយជាក់ស្តែង', 'Actual')}
                  fill="#10B981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                  animationDuration={250}
                  className={chartScope === 'missions' ? 'cursor-pointer' : ''}
                >
                  {activeChartData.map((entry) => (
                    <Cell
                      key={`act-${entry.id}`}
                      fill={entry.isOverBudget ? '#EF4444' : '#10B981'}
                      fillOpacity={chartScope === 'missions' && !entry.isSelected ? 0.5 : 1}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {t(
              'មិនទាន់មានទិន្នន័យថវិកាគ្រោង ឬការចំណាយសម្រាប់បង្ហាញក្រាហ្វិកឡើយ។',
              'No budget or expense data to chart yet.'
            )}
          </div>
        )}
        </section>

        {/* Right: Category Breakdown Pie Chart (Recharts) */}
        <section className="xl:col-span-5 glass-panel rounded-2xl p-5 md:p-6 space-y-4 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
                <PieChartIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('សមាមាត្រចំណាយតាមប្រភេទ', 'Category Spending Breakdown')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('បែងចែកតាមប្រភេទចំណាយនៃបេសកកម្មនេះ', 'Share by expense category for this mission')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl self-start sm:self-center shrink-0">
              <button
                type="button"
                onClick={() => setPieBasis('actual')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  pieBasis === 'actual'
                    ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-black shadow-[0_3px_10px_rgba(16,185,129,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('ជាក់ស្តែង', 'Actual')}
              </button>
              <button
                type="button"
                onClick={() => setPieBasis('estimated')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  pieBasis === 'estimated'
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {t('គ្រោងទុក', 'Planned')}
              </button>
            </div>
          </div>

          {categoryPieData.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
              <div className="sm:col-span-6 h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryPieData}
                      dataKey="value"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={2}
                      stroke="none"
                      animationDuration={250}
                    >
                      {categoryPieData.map((entry) => (
                        <Cell key={`pie-${entry.category}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const item = payload[0].payload as (typeof categoryPieData)[number];
                        return (
                          <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1">
                            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span>{getCategoryLabel(item.category, languageMode)}</span>
                            </div>
                            <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
                              <div>{formatChartValue(item.value)}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {t('សមាមាត្រ៖', 'Share:')} {item.percent.toFixed(1)}%
                              </div>
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-6 space-y-2.5">
                {categoryPieData.map((item) => (
                  <div
                    key={item.category}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                        {getCategoryLabel(item.category, languageMode)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                      <span className="text-slate-900 dark:text-white font-semibold">
                        {formatChartValue(item.value)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 w-10 text-right">
                        {item.percent.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}

                <div className="pt-2 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400 font-sans">{t('សរុប', 'Total')}</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {formatChartValue(pieTotalValue)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2 flex-1 flex flex-col items-center justify-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {pieBasis === 'actual'
                  ? t(
                      'មិនទាន់មានចំណាយជាក់ស្តែងសម្រាប់បេសកកម្មនេះនៅឡើយទេ។',
                      'No actual expenses recorded for this mission yet.'
                    )
                  : t(
                      'មិនទាន់មានថវិកាគ្រោងតាមប្រភេទសម្រាប់បេសកកម្មនេះទេ។',
                      'No planned category budget items for this mission yet.'
                    )}
              </p>
              {pieBasis === 'actual' && (
                <button
                  type="button"
                  onClick={() => onAddExpenseForMission(mission.id)}
                  className="px-3 py-1.5 text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 dark:bg-[#1C212C] dark:hover:bg-[#252B3A] dark:text-amber-400 dark:border-amber-500/25 rounded-lg font-semibold transition cursor-pointer"
                >
                  + {t('បន្ថែមចំណាយដំបូង', 'Add First Expense')}
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Daily Spending Trend Over Time (Recharts LineChart) - HIDDEN IN PRINT */}
      <section className="glass-panel rounded-2xl p-5 md:p-6 space-y-4 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-sky-600 dark:text-sky-400 rounded-xl shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('និន្នាការចំណាយប្រចាំថ្ងៃតាមពេលវេលា', 'Daily & Cumulative Spending Trend')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(
                  'តាមដានការចំណាយប្រចាំថ្ងៃ និងការកើនឡើងសរុបក្នុងអំឡុងពេលបេសកកម្មធៀបនឹងថវិកាគ្រោង',
                  'Track daily spending and cumulative growth against planned budget'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl self-start md:self-center shrink-0">
            {(
              [
                { key: 'both', label: t('ទាំងពីរ', 'Both') },
                { key: 'daily', label: t('ប្រចាំថ្ងៃ', 'Daily') },
                { key: 'cumulative', label: t('សរុបកើនឡើង', 'Cumulative') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setLineMode(opt.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                  lineMode === opt.key
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {dailyTrendData.length > 0 ? (
          <div className="w-full h-[260px] pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={dailyTrendData}
                margin={{ top: 14, right: 20, left: 8, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={{ stroke: 'rgba(148,163,184,0.25)' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatYAxisTick}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={74}
                />
                <Tooltip
                  cursor={{ stroke: 'rgba(148,163,184,0.35)', strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const item = payload[0].payload as (typeof dailyTrendData)[number];
                    return (
                      <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1.5">
                        <div className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                          {item.date}
                          <span className="font-sans font-normal text-slate-500 dark:text-slate-400 ml-2">
                            ({item.entryCount} {t('ប្រតិបត្តិការ', 'entries')})
                          </span>
                        </div>
                        <div className="pt-1 border-t border-slate-200 dark:border-white/[0.08] space-y-1 font-mono tabular-nums">
                          {(lineMode === 'both' || lineMode === 'daily') && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-sky-600 dark:text-sky-400 font-sans">
                                {t('ចំណាយក្នុងថ្ងៃនេះ៖', 'Daily Spend:')}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {formatChartValue(item.daily)}
                              </span>
                            </div>
                          )}
                          {(lineMode === 'both' || lineMode === 'cumulative') && (
                            <div className="flex items-center justify-between gap-4">
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                                {t('ចំណាយកើនឡើងសរុប៖', 'Cumulative Spend:')}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {formatChartValue(item.cumulative)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  formatter={(value) => <span className="text-slate-700 dark:text-slate-300">{value}</span>}
                />
                {(lineMode === 'both' || lineMode === 'cumulative') && plannedBudgetChartCap > 0 && (
                  <ReferenceLine
                    y={plannedBudgetChartCap}
                    stroke="#F59E0B"
                    strokeDasharray="4 4"
                    label={{
                      value: `${t('ថវិកាគ្រោង', 'Planned Budget')} (${formatChartValue(plannedBudgetChartCap)})`,
                      position: 'insideTopRight',
                      fill: '#F59E0B',
                      fontSize: 11,
                    }}
                  />
                )}
                {(lineMode === 'both' || lineMode === 'daily') && (
                  <Line
                    type="monotone"
                    dataKey="daily"
                    name={t('ចំណាយប្រចាំថ្ងៃ', 'Daily Spend')}
                    stroke="#38BDF8"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#38BDF8', strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: '#38BDF8', stroke: theme === 'dark' ? '#0F1117' : '#FFFFFF', strokeWidth: 2 }}
                    animationDuration={250}
                  />
                )}
                {(lineMode === 'both' || lineMode === 'cumulative') && (
                  <Line
                    type="monotone"
                    dataKey="cumulative"
                    name={t('ចំណាយកើនឡើងសរុប', 'Cumulative Spend')}
                    stroke={summary.isOverBudget ? '#EF4444' : '#10B981'}
                    strokeWidth={2.5}
                    dot={{
                      r: 4,
                      fill: summary.isOverBudget ? '#EF4444' : '#10B981',
                      strokeWidth: 0,
                    }}
                    activeDot={{
                      r: 6,
                      fill: summary.isOverBudget ? '#EF4444' : '#10B981',
                      stroke: theme === 'dark' ? '#0F1117' : '#FFFFFF',
                      strokeWidth: 2,
                    }}
                    animationDuration={250}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="py-10 text-center space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                'មិនទាន់មានកំណត់ត្រាចំណាយប្រចាំថ្ងៃសម្រាប់បង្ហាញនិន្នាការតាមពេលវេលាឡើយ។',
                'No daily expense entries to show spending trend yet.'
              )}
            </p>
            <button
              type="button"
              onClick={() => onAddExpenseForMission(mission.id)}
              className="px-3 py-1.5 text-xs bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 dark:bg-[#1C212C] dark:hover:bg-[#252B3A] dark:text-amber-400 dark:border-amber-500/25 rounded-lg font-semibold transition cursor-pointer"
            >
              + {t('បន្ថែមចំណាយដំបូង', 'Add First Expense')}
            </button>
          </div>
        )}
      </section>

      {/* Print-Friendly A4 Paper Container */}
      <div className="flex justify-center p-0 sm:p-2 md:p-4 bg-white/35 dark:bg-black/30 backdrop-blur-md rounded-2xl border border-white/70 dark:border-white/[0.12] print:block print:bg-white print:p-0 print:border-none print:rounded-none">
        <article
          ref={summaryRef}
          id="printable-mission-expense-summary"
          className="relative overflow-hidden print:overflow-visible w-full max-w-[850px] bg-white text-slate-900 p-4 sm:p-8 md:p-12 border border-slate-200 shadow-lg font-sans text-xs leading-relaxed print:shadow-none print:border-none print:p-0 print:w-full print:max-w-none print:text-[11px]"
        >
          <DocumentWatermark
            status={mission.status}
            languageMode={languageMode}
            code={mission.code}
          />
          <div className="relative z-10">
          {/* Top Institutional Accent Bar */}
          <div
            className="h-1 rounded-xs mb-4"
            style={{
              background: 'linear-gradient(90deg, #0f172a 0%, #0f172a 74%, #d97706 74%, #f59e0b 100%)',
            }}
          />

          {/* Official Top Header */}
          <header className="print-official-header grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-3 sm:gap-4 mb-5 print:mb-4 pb-3.5 print:pb-3 border-b-2 border-slate-900">
            <div className="sm:col-span-7 print:col-span-7 flex items-center gap-3 text-left">
              <img
                src="/logo.png"
                alt="Logo"
                crossOrigin="anonymous"
                className="w-10 h-10 rounded-full object-cover border border-amber-500 shrink-0"
              />
              <div className="flex flex-col">
                <span className="font-bold text-sm text-slate-900 leading-snug">
                  {formatOrgPresetName(mission.organization, languageMode) ||
                    t('ក្រសួង / ស្ថាប័ន', 'Ministry / Institution')}
                </span>
                <span className="text-xs font-semibold text-slate-600 mt-0.5">
                  {formatOrgPresetName(mission.subOrganization, languageMode) ||
                    t('នាយកដ្ឋាន / អង្គភាព', 'Department / Unit')}
                </span>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {t('យោងលិខិត៖', 'Ref:')}{' '}
                  <span className="font-semibold text-slate-900">
                    {mission.code || t('គ្មានលេខកូដ', 'N/A')}
                  </span>
                </span>
              </div>
            </div>

            <div className="sm:col-span-5 print:col-span-5 text-left sm:text-right print:text-right flex flex-col items-start sm:items-end print:items-end justify-center">
              <span className="font-moul text-xs text-slate-900">
                {languageMode === 'en' ? 'KINGDOM OF CAMBODIA' : 'ព្រះរាជាណាចក្រកម្ពុជា'}
              </span>
              <span className="font-moul text-[10.5px] text-slate-600 mt-1">
                {languageMode === 'en' ? 'NATION · RELIGION · KING' : 'ជាតិ សាសនា ព្រះមហាក្សត្រ'}
              </span>
              <div className="w-12 h-0.5 bg-amber-500 mt-1.5" />
            </div>
          </header>

          {/* Report Title */}
          <div className="print-doc-title text-center mb-6 print:mb-5">
            <h1 className="font-moul text-base md:text-lg print:text-base text-slate-900">
              {t('របាយការណ៍សង្ខេបការចំណាយ និងសមតុល្យថវិកាបេសកកម្ម', 'Mission Expense & Budget Balance Summary Report')}
            </h1>
            <div className="w-14 h-0.5 bg-slate-900 mx-auto mt-2" />
            <p className="text-sm font-bold text-slate-800 mt-2.5">{mission.title}</p>
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 mt-1">
              <span>
                {t('គោលដៅ៖', 'Destinations:')}{' '}
                {mission.destinations?.length
                  ? formatDestinationsList(mission.destinations, languageMode)
                  : t('មិនបានបញ្ជាក់', 'Unspecified')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {mission.startDate || '...'} {t('ដល់', 'to')} {mission.endDate || '...'} (
                {languageMode === 'en'
                  ? mission.durationDays || 0
                  : formatKhmerNumber(mission.durationDays || 0)}{' '}
                {t('ថ្ងៃ', 'days')})
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t('សមាជិក', 'Team')}{' '}
                {languageMode === 'en'
                  ? mission.members?.length || 0
                  : formatKhmerNumber(mission.members?.length || 0)}{' '}
                {t('នាក់', 'members')}
              </span>
            </div>
          </div>

          {/* 1. Executive Budget Summary Grid */}
          <section className="mb-6 print:mb-5 print-avoid-break">
            <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-3">
              {t(
                '១. សង្ខេបថវិកាគ្រោង ចំណាយជាក់ស្តែង និងសមតុល្យនៅសល់',
                '1. Executive Budget, Actual Spend & Remaining Balance Summary'
              )}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 border border-slate-300 rounded-lg overflow-hidden divide-y md:divide-y-0 md:divide-x print:divide-y-0 print:divide-x divide-slate-200">
              {/* Planned Budget */}
              <div className="p-4 print:p-3 bg-white">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wide block">
                  {t('ថវិកាគ្រោងសរុប', 'Total Planned Budget')}
                </span>
                <div className="mt-2 space-y-0.5 font-mono tabular-nums">
                  <div className="text-base font-bold text-slate-900">
                    {summary.plannedRiels.toLocaleString()} ៛
                  </div>
                  <div className="text-sm font-bold text-slate-700">
                    ${summary.plannedDollars.toLocaleString()}
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-200 text-[11px] text-slate-600 font-mono tabular-nums">
                  {t('សមមូលរួម៖', 'Total Equiv.:')} {summary.plannedEquivRiels.toLocaleString()} ៛
                </div>
              </div>

              {/* Actual Spent */}
              <div className="p-4 print:p-3 bg-white">
                <span className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wide block">
                  {t('ចំណាយជាក់ស្តែងសរុប', 'Total Actual Spent')} ({missionExpenses.length}{' '}
                  {t('ប្រតិបត្តិការ', 'entries')})
                </span>
                <div className="mt-2 space-y-0.5 font-mono tabular-nums">
                  <div className="text-base font-bold text-slate-900">
                    {summary.actualRiels.toLocaleString()} ៛
                  </div>
                  <div className="text-sm font-bold text-slate-700">
                    ${summary.actualDollars.toLocaleString()}
                  </div>
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-200 text-[11px] text-slate-600 font-mono tabular-nums">
                  {t('សមមូលរួម៖', 'Total Equiv.:')} {summary.actualEquivRiels.toLocaleString()} ៛ (
                  {summary.usedPercent.toFixed(1)}%)
                </div>
              </div>

              {/* Remaining Budget */}
              <div
                className={`p-4 print:p-3 ${
                  summary.isOverBudget ? 'bg-red-50/70' : 'bg-emerald-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wide">
                    {summary.isOverBudget
                      ? t('លើសថវិកាគ្រោង', 'Over Budget')
                      : t('ថវិកានៅសល់', 'Remaining Budget')}
                  </span>
                </div>
                <div className="mt-2 space-y-0.5 font-mono tabular-nums">
                  <div
                    className={`text-base font-bold ${
                      summary.remainingRiels < 0 ? 'text-red-700' : 'text-emerald-800'
                    }`}
                  >
                    {formatSignedCurrency(summary.remainingRiels, 'រៀល')}
                  </div>
                  <div
                    className={`text-sm font-bold ${
                      summary.remainingDollars < 0 ? 'text-red-700' : 'text-emerald-800'
                    }`}
                  >
                    {formatSignedCurrency(summary.remainingDollars, 'ដុល្លារ')}
                  </div>
                </div>
                <div
                  className={`mt-2.5 pt-2 border-t border-slate-200/80 text-[11px] font-bold font-mono tabular-nums ${
                    summary.isOverBudget ? 'text-red-700' : 'text-emerald-800'
                  }`}
                >
                  {t('សមមូលសុទ្ធ៖', 'Net Equiv.:')}{' '}
                  {formatSignedCurrency(summary.remainingEquivRiels, 'រៀល')} (
                  {summary.remainingEquivDollars < 0 ? '-' : ''}$
                  {Math.abs(summary.remainingEquivDollars).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}
                  )
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 mt-2 font-mono tabular-nums">
              {t('កំណត់សម្គាល់៖ សមមូលរួមគណនាតាមអត្រាប្តូរ', 'Note: Equivalent converted at rate')} $1 ={' '}
              {exchangeRate.toLocaleString()} ៛
            </p>
          </section>

          {/* 2. Category Aggregation Table (Planned vs Actual vs Remaining) */}
          <section className="mb-6 print:mb-5">
            <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
              {t(
                '២. សង្ខេបការចំណាយតាមប្រភេទ (ថវិកាគ្រោង ធៀបនឹងចំណាយជាក់ស្តែង)',
                '2. Category Summary (Planned Budget vs Actual Spent)'
              )}
            </h2>

            <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[600px] print:min-w-0 border-collapse text-xs print:text-[11px]">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-3 py-2 text-left font-semibold">
                    {t('ប្រភេទចំណាយ', 'Category')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('ថវិកាគ្រោង (រៀល)', 'Planned (KHR)')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('ថវិកាគ្រោង ($)', 'Planned (USD)')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('ចំណាយជាក់ស្តែង (រៀល)', 'Actual (KHR)')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('ចំណាយជាក់ស្តែង ($)', 'Actual (USD)')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('សល់ / លើស (រៀល)', 'Variance (KHR)')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('សល់ / លើស ($)', 'Variance (USD)')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {categoryRows.length > 0 ? (
                  categoryRows.map((row) => {
                    const remR = row.plannedRiels - row.actualRiels;
                    const remD = row.plannedDollars - row.actualDollars;
                    return (
                      <tr key={row.category} className="print-avoid-break even:bg-slate-50/70">
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {getCategoryLabel(row.category, languageMode)}
                          {row.entryCount > 0 && (
                            <span className="text-[11px] font-normal text-slate-500 ml-1">
                              ({row.entryCount})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                          {row.plannedRiels.toLocaleString()} ៛
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                          ${row.plannedDollars.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 font-medium">
                          {row.actualRiels.toLocaleString()} ៛
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 font-medium">
                          ${row.actualDollars.toLocaleString()}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                            remR < 0 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatSignedCurrency(remR, 'រៀល')}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                            remD < 0 ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatSignedCurrency(remD, 'ដុល្លារ')}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-4 text-center text-slate-500 italic"
                    >
                      {t(
                        'មិនទាន់មានទិន្នន័យថវិកាគ្រោង ឬការចំណាយសម្រាប់បេសកកម្មនេះឡើយ។',
                        'No planned budget or actual expense records for this mission yet.'
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-b-2 border-slate-900 font-bold text-slate-900">
                  <td className="px-3 py-2">{t('សរុបរួម', 'Grand Total')}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {summary.plannedRiels.toLocaleString()} ៛
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    ${summary.plannedDollars.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {summary.actualRiels.toLocaleString()} ៛
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    ${summary.actualDollars.toLocaleString()}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      summary.remainingRiels < 0 ? 'text-red-700' : 'text-emerald-800'
                    }`}
                  >
                    {formatSignedCurrency(summary.remainingRiels, 'រៀល')}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono tabular-nums ${
                      summary.remainingDollars < 0 ? 'text-red-700' : 'text-emerald-800'
                    }`}
                  >
                    {formatSignedCurrency(summary.remainingDollars, 'ដុល្លារ')}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          </section>

          {/* 3. Planned Budget Line Items (Optional Reference Table) */}
          {showPlannedItems && mission.budgetItems && mission.budgetItems.length > 0 && (
            <section className="mb-6 print:mb-5">
              <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
                {t(
                  '៣. តារាងលម្អិតថវិកាគ្រោងតាមលិខិតបញ្ជាបេសកកម្ម',
                  '3. Itemized Planned Budget per Mission Order'
                )}
              </h2>
              <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full min-w-[540px] print:min-w-0 border-collapse text-xs print:text-[11px]">
                <thead>
                  <tr className="bg-slate-800 text-white">
                    <th className="px-2.5 py-2 text-center w-10 font-semibold">
                      {t('ល.រ', 'No.')}
                    </th>
                    <th className="px-2.5 py-2 text-left font-semibold">
                      {t('ប្រភេទ', 'Category')}
                    </th>
                    <th className="px-2.5 py-2 text-left font-semibold">
                      {t('បរិយាយ', 'Description')}
                    </th>
                    <th className="px-2.5 py-2 text-center font-semibold">
                      {t('ចំនួន', 'Qty')}
                    </th>
                    <th className="px-2.5 py-2 text-right font-semibold">
                      {t('តម្លៃរាយ', 'Unit Price')}
                    </th>
                    <th className="px-2.5 py-2 text-right font-semibold">
                      {t('សរុប', 'Total')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {mission.budgetItems.map((item, idx) => (
                    <tr key={item.id} className="print-avoid-break even:bg-slate-50/70">
                      <td className="px-2.5 py-1.5 text-center font-mono tabular-nums text-slate-500">
                        {languageMode === 'en' ? idx + 1 : formatKhmerNumber(idx + 1)}
                      </td>
                      <td className="px-2.5 py-1.5 font-medium text-slate-900">
                        {getBudgetCategoryLabel(item.category, languageMode)}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-800">{item.description}</td>
                      <td className="px-2.5 py-1.5 text-center font-mono tabular-nums text-slate-700">
                        {item.quantity}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono tabular-nums text-slate-700">
                        {formatSignedCurrency(item.unitPrice, item.currency)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatSignedCurrency(item.total, item.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </section>
          )}

          {/* 4. Itemized Actual Daily Expenses Ledger */}
          <section className="mb-8 print:mb-6">
            <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
              {showPlannedItems && mission.budgetItems && mission.budgetItems.length > 0
                ? t(
                    '៤. បញ្ជីលម្អិតការចំណាយប្រចាំថ្ងៃជាក់ស្តែង',
                    '4. Itemized Actual Daily Expense Ledger'
                  )
                : t(
                    '៣. បញ្ជីលម្អិតការចំណាយប្រចាំថ្ងៃជាក់ស្តែង',
                    '3. Itemized Actual Daily Expense Ledger'
                  )}
            </h2>

            <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[600px] print:min-w-0 border-collapse text-xs print:text-[11px]">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-2.5 py-2 text-center w-10 font-semibold">
                    {t('ល.រ', 'No.')}
                  </th>
                  <th className="px-2.5 py-2 text-left font-semibold whitespace-nowrap">
                    {t('កាលបរិច្ឆេទ', 'Date')}
                  </th>
                  <th className="px-2.5 py-2 text-left font-semibold">
                    {t('ប្រភេទ', 'Category')}
                  </th>
                  <th className="px-2.5 py-2 text-left font-semibold">
                    {t('បរិយាយការចំណាយ', 'Description')}
                  </th>
                  <th className="px-2.5 py-2 text-left font-semibold">
                    {t('វិធីទូទាត់ / វិក្កយបត្រ', 'Payment / Receipt')}
                  </th>
                  <th className="px-2.5 py-2 text-right font-semibold">
                    {t('ចំនួន (រៀល)', 'Amount (KHR)')}
                  </th>
                  <th className="px-2.5 py-2 text-right font-semibold">
                    {t('ចំនួន ($)', 'Amount (USD)')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {missionExpenses.length > 0 ? (
                  missionExpenses.map((exp, index) => (
                    <tr key={exp.id} className="print-avoid-break even:bg-slate-50/70">
                      <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500">
                        {languageMode === 'en' ? index + 1 : formatKhmerNumber(index + 1)}
                      </td>
                      <td className="px-2.5 py-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        <div>{exp.date}</div>
                        {exp.time && (
                          <div className="text-[10px] text-slate-500">{exp.time}</div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 font-medium text-slate-800 whitespace-nowrap">
                        {getCategoryLabel(exp.category, languageMode)}
                      </td>
                      <td className="px-2.5 py-2 text-slate-900">
                        <div className="font-medium">{exp.description}</div>
                        {(exp.province || exp.district || exp.location) && (
                          <div className="text-[10.5px] text-slate-500 mt-0.5">
                            {[
                              exp.province ? formatProvinceName(exp.province, languageMode) : '',
                              exp.province && exp.district
                                ? formatDistrictName(exp.province, exp.district, languageMode)
                                : exp.district || '',
                              exp.location ? getLocationPresetLabel(exp.location, languageMode) : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {exp.isSplit && (
                          <div className="text-[10.5px] text-slate-600 mt-0.5">
                            {t('ចែក', 'Split')}{' '}
                            {languageMode === 'en'
                              ? Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)
                              : formatKhmerNumber(
                                  Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)
                                )}{' '}
                            {t('នាក់', 'ppl')}
                            {exp.splitWith && exp.splitWith.length > 0
                              ? hasCustomSplitAmounts(exp)
                                ? ` (${exp.splitWith
                                    .map((n) => {
                                      const share = getExpensePersonShare(exp, n);
                                      const shareStr =
                                        exp.currency === 'រៀល'
                                          ? `${Math.round(share).toLocaleString()} ៛`
                                          : `$${share.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
                                      return `${n}: ${shareStr}`;
                                    })
                                    .join(', ')})`
                                : ` (${exp.splitWith.join(', ')})`
                              : ''}
                            {exp.paidBy ? ` · ${t('ចេញមុន៖', 'Paid by:')} ${exp.paidBy}` : ''}
                            {exp.isSettled
                              ? ` · ${t('✓ ទូទាត់រួច', '✓ Cleared')}`
                              : ` · ${t('រង់ចាំទូទាត់', 'Pending')}`}
                            {!hasCustomSplitAmounts(exp) && (
                              <>
                                {' — '}
                                {exp.currency === 'រៀល'
                                  ? `${Math.round(exp.amount / Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)).toLocaleString()} ៛/${t('ម្នាក់', 'ea')}`
                                  : `$${(exp.amount / Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}/${t('ម្នាក់', 'ea')}`}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-slate-700">
                        {getPaymentMethodLabel(exp.paymentMethod, languageMode)}
                        {exp.receiptNote ? ` (${exp.receiptNote})` : ''}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-900">
                        {exp.currency === 'រៀល' ? `${exp.amount.toLocaleString()} ៛` : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-900">
                        {exp.currency === 'ដុល្លារ' ? `$${exp.amount.toLocaleString()}` : '—'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-6 text-center text-slate-500 italic"
                    >
                      {t(
                        'មិនទាន់មានកំណត់ត្រាចំណាយប្រចាំថ្ងៃភ្ជាប់នឹងបេសកកម្មនេះនៅឡើយទេ។',
                        'No actual daily expenses linked to this mission yet.'
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-b-2 border-slate-900 font-bold text-slate-900">
                  <td colSpan={5} className="px-2.5 py-2 text-right">
                    {t('សរុបចំណាយជាក់ស្តែង', 'Total Actual Expenses')}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                    {summary.actualRiels.toLocaleString()} ៛
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums">
                    ${summary.actualDollars.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
            </div>
          </section>

          {/* Per-Person Split Summary Section (shown when mission has split expenses) */}
          {splitPersonSummary.people.length > 0 && (
            <section className="mb-8 print:mb-6">
              <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
                {showPlannedItems && mission.budgetItems && mission.budgetItems.length > 0
                  ? t(
                      '៥. សង្ខេបការបែងចែកការចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ',
                      '5. Per-Person Split Expense Summary'
                    )
                  : t(
                      '៤. សង្ខេបការបែងចែកការចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ',
                      '4. Per-Person Split Expense Summary'
                    )}
              </h2>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full min-w-[540px] print:min-w-0 border-collapse text-xs print:text-[11px]">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="px-2.5 py-2 text-center w-10 font-semibold">
                        {t('ល.រ', 'No.')}
                      </th>
                      <th className="px-2.5 py-2 text-left font-semibold">
                        {t('ឈ្មោះអ្នកចូលរួម', 'Participant')}
                      </th>
                      <th className="px-2.5 py-2 text-center font-semibold">
                        {t('លើកចូលរួម', 'Bills')}
                      </th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        {t('ចំណែកត្រូវគិត (រៀល)', 'Share (KHR)')}
                      </th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        {t('ចំណែកត្រូវគិត ($)', 'Share (USD)')}
                      </th>
                      {splitPersonSummary.hasAnyPayer && (
                        <>
                          <th className="px-2.5 py-2 text-right font-semibold">
                            {t('បានចេញមុន', 'Paid Upfront')}
                          </th>
                          <th className="px-2.5 py-2 text-right font-semibold">
                            {t('សមតុល្យសុទ្ធ', 'Net Balance')}
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {splitPersonSummary.people.map((p, idx) => {
                      const paidLabel = [
                        p.paidRiels > 0 ? `${Math.round(p.paidRiels).toLocaleString()} ៛` : '',
                        p.paidDollars > 0
                          ? `$${p.paidDollars.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' + ');
                      const netEquiv = p.netRiels + p.netDollars * (exchangeRate > 0 ? exchangeRate : 4000);
                      const netLabel = [
                        p.netRiels !== 0 ? formatSignedCurrency(p.netRiels, 'រៀល') : '',
                        p.netDollars !== 0 ? formatSignedCurrency(p.netDollars, 'ដុល្លារ') : '',
                      ]
                        .filter(Boolean)
                        .join(' / ');
                      return (
                        <tr key={p.name} className="print-avoid-break even:bg-slate-50/70">
                          <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500">
                            {languageMode === 'en' ? idx + 1 : formatKhmerNumber(idx + 1)}
                          </td>
                          <td className="px-2.5 py-2 font-semibold text-slate-900">
                            {p.name}
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-700">
                            {languageMode === 'en' ? p.billCount : formatKhmerNumber(p.billCount)}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-900">
                            {p.shareRiels > 0 ? `${Math.round(p.shareRiels).toLocaleString()} ៛` : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-900">
                            {p.shareDollars > 0
                              ? `$${p.shareDollars.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                              : '—'}
                          </td>
                          {splitPersonSummary.hasAnyPayer && (
                            <>
                              <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700">
                                {paidLabel || '—'}
                              </td>
                              <td
                                className={`px-2.5 py-2 text-right font-mono tabular-nums font-bold ${
                                  netEquiv > 0
                                    ? 'text-emerald-800'
                                    : netEquiv < 0
                                    ? 'text-red-700'
                                    : 'text-emerald-700'
                                }`}
                              >
                                {netLabel || t('ទូទាត់រួច', 'Cleared')}
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 5. Official Verification & Sign-off Footer */}
          <footer className="print-avoid-break border-t border-slate-300 grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-6 pt-5 print:pt-6">
            <div className="sm:col-span-6 print:col-span-6 text-center">
              <div className="text-xs text-slate-700">
                {t('បានឃើញ និងរៀបចំដោយ', 'Prepared & Submitted By')}
              </div>
              <div className="font-bold text-xs text-slate-900 mt-1">
                {teamLeader
                  ? `${getMemberRoleLabel(teamLeader.role, languageMode)} (${teamLeader.position})`
                  : t('ប្រធានក្រុមការងារ', 'Team Leader')}
              </div>
              <div className="h-20 flex items-center justify-center text-slate-400 text-[11px] italic">
                {t('( ហត្ថលេខា )', '( Signature )')}
              </div>
              <div className="font-bold text-xs text-slate-900 border-t border-slate-400 max-w-[200px] mx-auto pt-1.5">
                {teamLeader?.name || '..............................'}
              </div>
            </div>

            <div className="sm:col-span-6 print:col-span-6 text-center">
              <div className="text-xs text-slate-700 italic">
                {languageMode === 'en'
                  ? `Done at ${formatOrgPresetName(mission.signedPlace || 'រាជធានីភ្នំពេញ', 'en')}, on ${formatLocalizedDate(new Date().toISOString().slice(0, 10), 'en')}`
                  : `ធ្វើនៅ ${mission.signedPlace || 'រាជធានីភ្នំពេញ'}, ថ្ងៃទី ${todayDate.day} ខែ ${todayDate.month} ឆ្នាំ ${todayDate.year}`}
              </div>
              <div className="font-bold text-xs text-slate-900 mt-1">
                {formatOrgPresetName(mission.signatoryTitle, languageMode) ||
                  t('អគ្គនាយក / ប្រធានស្ថាប័ន', 'Director General / President')}
              </div>
              <div className="h-24 flex items-center justify-center text-slate-400 text-[11px] italic">
                {mission.digitalSignatureDataUrl || mission.officialStampDataUrl ? (
                  <div className="relative inline-flex items-center justify-center">
                    {mission.officialStampDataUrl && (
                      <img
                        src={mission.officialStampDataUrl}
                        alt="Official Stamp"
                        className="h-20 w-20 object-contain opacity-85 -rotate-6"
                      />
                    )}
                    {mission.digitalSignatureDataUrl && (
                      <img
                        src={mission.digitalSignatureDataUrl}
                        alt="Authorized Signature"
                        className={`h-14 max-w-[160px] object-contain ${
                          mission.officialStampDataUrl ? '-ml-10 relative z-10' : ''
                        }`}
                      />
                    )}
                  </div>
                ) : (
                  t('( ហត្ថលេខា និងត្រា )', '( Signature & Stamp )')
                )}
              </div>
              <div className="font-bold text-xs text-slate-900 border-t border-slate-400 max-w-[200px] mx-auto pt-1.5">
                {mission.signedByName || mission.signatoryName || '..............................'}
              </div>
            </div>
          </footer>
          </div>
        </article>
      </div>
    </div>
  );
}
