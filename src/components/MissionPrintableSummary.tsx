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
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Minus,
  Plus,
  Printer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildPersonSplitSummaries,
  exportElementAsA4Pdf,
  getExpensePersonShare,
  hasCustomSplitAmounts,
} from '../utils/pdfExport';
import DocumentWatermark, { getDocumentWatermarkConfig } from './DocumentWatermark';
import {
  formatDistrictName,
  formatLocalizedDate,
  formatOrgPresetName,
  formatProvinceName,
  getCategoryLabel,
  getLocationPresetLabel,
  getTransportLabel,
  LanguageMode,
  tr,
} from '../utils/i18n';
import { formatDestinationsWithDistricts } from '../data/cambodiaDistricts';

interface MissionPrintableSummaryProps {
  mission: MissionOrder;
  missions: MissionOrder[];
  expenses: DailyExpense[];
  defaultExchangeRate?: number;
  languageMode?: LanguageMode;
  onSelectMission: (missionId: string) => void;
  onBack: () => void;
  onViewLetter: () => void;
  onViewFullSummary?: () => void;
  onAddExpenseForMission?: (missionId: string) => void;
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

const formatKhr = (amount: number): string => {
  const rounded = Math.round(amount);
  const prefix = rounded < 0 ? '-' : '';
  return `${prefix}${Math.abs(rounded).toLocaleString()} ៛`;
};

const formatUsd = (amount: number): string => {
  const rounded = Math.round(amount * 100) / 100;
  const prefix = rounded < 0 ? '-' : '';
  return `${prefix}$${Math.abs(rounded).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
};

export default function MissionPrintableSummary({
  mission,
  missions,
  expenses,
  defaultExchangeRate = 4000,
  languageMode = 'bilingual',
  onSelectMission,
  onBack,
  onViewLetter,
  onViewFullSummary,
  onAddExpenseForMission,
}: MissionPrintableSummaryProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const sheetRef = useRef<HTMLElement | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number>(defaultExchangeRate || 4000);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

  const missionExpenses = useMemo(() => {
    return expenses
      .filter((e) => e.missionId === mission.id)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.createdAt.localeCompare(b.createdAt);
      });
  }, [expenses, mission.id]);

  const splitPersonSummary = useMemo(
    () => buildPersonSplitSummaries(missionExpenses, [mission], safeRate, languageMode),
    [missionExpenses, mission, safeRate, languageMode]
  );

  // Planned budget, actual expenses, and over/under variance metrics
  const metrics = useMemo(() => {
    const plannedRiels = mission.totalBudgetRiels || 0;
    const plannedDollars = mission.totalBudgetDollars || 0;
    const plannedEquivRiels = plannedRiels + plannedDollars * safeRate;
    const plannedEquivDollars = plannedEquivRiels / safeRate;

    const actualRiels = missionExpenses
      .filter((e) => e.currency === 'រៀល')
      .reduce((sum, e) => sum + e.amount, 0);
    const actualDollars = missionExpenses
      .filter((e) => e.currency === 'ដុល្លារ')
      .reduce((sum, e) => sum + e.amount, 0);
    const actualEquivRiels = actualRiels + actualDollars * safeRate;
    const actualEquivDollars = actualEquivRiels / safeRate;

    // Positive remaining = Under budget; Negative remaining = Over budget
    const remainingRiels = plannedRiels - actualRiels;
    const remainingDollars = plannedDollars - actualDollars;
    const remainingEquivRiels = plannedEquivRiels - actualEquivRiels;
    const remainingEquivDollars = remainingEquivRiels / safeRate;

    // Signed variance from budget perspective: actual - planned (+ means over, - means under)
    const varianceEquivRiels = actualEquivRiels - plannedEquivRiels;
    const varianceEquivDollars = varianceEquivRiels / safeRate;

    const usedPercent =
      plannedEquivRiels > 0
        ? (actualEquivRiels / plannedEquivRiels) * 100
        : actualEquivRiels > 0
        ? 100
        : 0;
    const variancePercent =
      plannedEquivRiels > 0 ? (varianceEquivRiels / plannedEquivRiels) * 100 : 0;

    const status: 'over' | 'under' | 'exact' =
      Math.round(varianceEquivRiels) > 0
        ? 'over'
        : Math.round(varianceEquivRiels) < 0
        ? 'under'
        : 'exact';

    return {
      plannedRiels,
      plannedDollars,
      plannedEquivRiels,
      plannedEquivDollars,
      actualRiels,
      actualDollars,
      actualEquivRiels,
      actualEquivDollars,
      remainingRiels,
      remainingDollars,
      remainingEquivRiels,
      remainingEquivDollars,
      varianceEquivRiels,
      varianceEquivDollars,
      usedPercent,
      variancePercent,
      status,
    };
  }, [mission.totalBudgetRiels, mission.totalBudgetDollars, missionExpenses, safeRate]);

  // Category-by-category Budget vs Actual vs Variance
  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      ExpenseCategory,
      {
        category: ExpenseCategory;
        plannedRiels: number;
        plannedDollars: number;
        actualRiels: number;
        actualDollars: number;
        txCount: number;
      }
    >();

    EXPENSE_CATEGORIES.forEach((cat) => {
      map.set(cat, {
        category: cat,
        plannedRiels: 0,
        plannedDollars: 0,
        actualRiels: 0,
        actualDollars: 0,
        txCount: 0,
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
        txCount: 0,
      };
      if (exp.currency === 'រៀល') row.actualRiels += exp.amount;
      else row.actualDollars += exp.amount;
      row.txCount += 1;
      map.set(exp.category, row);
    });

    return Array.from(map.values())
      .filter(
        (r) =>
          r.plannedRiels > 0 ||
          r.plannedDollars > 0 ||
          r.actualRiels > 0 ||
          r.actualDollars > 0
      )
      .map((r) => {
        const plannedEquiv = r.plannedRiels + r.plannedDollars * safeRate;
        const actualEquiv = r.actualRiels + r.actualDollars * safeRate;
        const varianceEquiv = actualEquiv - plannedEquiv; // + over, - under
        return {
          ...r,
          plannedEquiv,
          actualEquiv,
          varianceEquiv,
          isOver: Math.round(varianceEquiv) > 0,
          isUnder: Math.round(varianceEquiv) < 0,
        };
      });
  }, [mission.budgetItems, missionExpenses, safeRate]);

  const todayKhmer = useMemo(() => {
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    return parseDateKhmer(iso);
  }, []);

  const teamLeader =
    mission.members?.find((m) => m.role === 'ប្រធានក្រុម') || mission.members?.[0];

  const handleExportPdf = async () => {
    if (!sheetRef.current || isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfError(null);
    try {
      const asciiPart = (mission.code || '')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const safeSlug = asciiPart || mission.id.slice(0, 8);
      const watermark = getDocumentWatermarkConfig(mission.status, languageMode, mission.code);
      await exportElementAsA4Pdf(sheetRef.current, `mission-variance-summary-${safeSlug}.pdf`, {
        watermarkText: watermark.text,
        watermarkSubtext: watermark.subtext,
        watermarkTone: watermark.tone,
      });
    } catch (err) {
      console.error('Printable summary PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF បានទេ។ សូមសាកល្បងប្រើប៊ូតុងបោះពុម្ព។',
          'Failed to export PDF. Please use the Print button instead.'
        )
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const progressWidthPct = Math.min(100, Math.max(0, metrics.usedPercent));

  return (
    <div className="space-y-5 print:space-y-0">
      {/* Control Toolbar - HIDDEN IN PRINT */}
      <div className="glass-panel p-4 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition shrink-0 cursor-pointer"
            title={t('ត្រឡប់ក្រោយ', 'Back')}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {t('ទំព័រសង្ខេបបោះពុម្ពថវិកា និងគម្លាតបេសកកម្ម', 'Printable Mission Budget & Variance Summary')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {mission.code ? `${mission.code} · ` : ''}
              {mission.title}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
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

          {onViewFullSummary && (
            <button
              type="button"
              onClick={onViewFullSummary}
              className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              {t('វិភាគលម្អិត', 'Full Analytics')}
            </button>
          )}

          <button
            type="button"
            onClick={onViewLetter}
            className="px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl font-medium transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {t('លិខិតបញ្ជា', 'Letter')}
          </button>

          {onAddExpenseForMission && (
            <button
              type="button"
              onClick={() => onAddExpenseForMission(mission.id)}
              className="px-3 py-2 text-xs bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/35 backdrop-blur-md rounded-xl font-semibold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('បន្ថែមចំណាយ', 'Add Expense')}
            </button>
          )}

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="px-3.5 py-2 text-xs bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/35 backdrop-blur-md font-bold rounded-xl transition flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            {isExportingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {t('ទាញយក PDF', 'Download PDF')}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl transition flex items-center gap-1.5 whitespace-nowrap shadow-[0_6px_18px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            {t('បោះពុម្ព', 'Print Summary')}
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="p-3 rounded-xl bg-red-500/15 backdrop-blur-md border border-red-400/35 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2 print:hidden">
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

      {/* Printable A4 Financial Summary Sheet */}
      <div className="flex justify-center p-0 sm:p-2 md:p-4 bg-white/35 dark:bg-black/30 backdrop-blur-md rounded-2xl border border-white/70 dark:border-white/[0.12] print:block print:bg-white print:p-0 print:border-none print:rounded-none">
      <article
        ref={sheetRef}
        id="printable-mission-summary"
        className="relative overflow-hidden print:overflow-visible bg-white text-slate-900 max-w-[210mm] w-full mx-auto p-6 sm:p-10 md:p-12 shadow-xl rounded-xl border border-slate-200 print:shadow-none print:border-none print:rounded-none print:p-0 print:max-w-none print:w-full"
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

        {/* Official Header */}
        <div className="print-official-header flex flex-col sm:flex-row justify-between items-start gap-4 border-b-2 border-slate-900 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Logo"
              crossOrigin="anonymous"
              className="w-10 h-10 rounded-full object-cover border border-amber-500 shrink-0"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-slate-900 leading-snug">
                {formatOrgPresetName(mission.organization, languageMode)}
              </p>
              <p className="text-xs font-semibold text-slate-600">
                {formatOrgPresetName(mission.subOrganization, languageMode)}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-slate-500 pt-0.5">
                {t('លេខលិខិត៖', 'Ref:')}{' '}
                <span className="font-semibold text-slate-900">
                  {mission.code || t('គ្មានលេខកូដ', 'N/A')}
                </span>
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right space-y-0.5 shrink-0">
            <p className="font-['Moul',serif] text-xs text-slate-900">
              {languageMode === 'en' ? 'KINGDOM OF CAMBODIA' : 'ព្រះរាជាណាចក្រកម្ពុជា'}
            </p>
            <p className="font-['Moul',serif] text-[10.5px] text-slate-600">
              {languageMode === 'en' ? 'NATION · RELIGION · KING' : 'ជាតិ សាសនា ព្រះមហាក្សត្រ'}
            </p>
            <div className="w-12 h-0.5 bg-amber-500 sm:ml-auto my-1" />
            <p className="text-[10.5px] text-slate-500 font-mono tabular-nums">
              {t('អត្រាប្តូរប្រាក់៖', 'Rate:')} $1 = {safeRate.toLocaleString()} ៛
            </p>
          </div>
        </div>

        {/* Document Title & Mission Metadata */}
        <div className="print-doc-title text-center mb-5">
          {languageMode !== 'en' && (
            <h1 className="font-['Moul',serif] text-base sm:text-lg text-slate-900">
              របាយការណ៍សង្ខេបថវិកា និងគម្លាតចំណាយបេសកកម្ម
            </h1>
          )}
          {languageMode === 'en' ? (
            <h1 className="text-base sm:text-lg font-bold uppercase tracking-wide text-slate-900">
              Single-Mission Printable Budget, Actual &amp; Variance Summary
            </h1>
          ) : languageMode === 'bilingual' ? (
            <p className="text-xs font-semibold text-slate-600 mt-1">
              Single-Mission Printable Budget, Actual &amp; Variance Summary
            </p>
          ) : null}
          <div className="w-14 h-0.5 bg-slate-900 mx-auto mt-2" />
        </div>

        {/* Mission Overview Metadata Strip */}
        <div className="print-avoid-break border border-slate-300 rounded-lg overflow-hidden mb-5 text-xs">
          <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <span className="font-bold text-slate-900 text-sm">{mission.title}</span>
            <span className="text-slate-600 font-mono tabular-nums shrink-0 text-[11px]">
              {mission.startDate || '—'} → {mission.endDate || '—'} ({mission.durationDays}{' '}
              {t('ថ្ងៃ', 'days')})
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="px-4 py-2.5">
              <div className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('គោលដៅចុះបេសកកម្ម', 'Destinations')}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {mission.destinations.length > 0
                  ? formatDestinationsWithDistricts(
                      mission.destinations,
                      mission.destinationDistricts,
                      languageMode
                    )
                  : '—'}
              </div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('សមាជិកចូលរួម', 'Team & Leader')}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {mission.members?.length || 0} {t('នាក់', 'members')}
                {teamLeader ? ` · ${teamLeader.name}` : ''}
              </div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide">
                {t('មធ្យោបាយធ្វើដំណើរ', 'Transportation')}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {mission.transportation ? getTransportLabel(mission.transportation, languageMode) : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* AT-A-GLANCE KPI STRIP: Total Budget, Actual Expenses & Variance */}
        <section className="print-avoid-break mb-6">
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* 1. Total Planned Budget */}
              <div className="p-4 bg-white">
                <div className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wide">
                  {t('១. ថវិកាគ្រោងសរុប', '1. Total Planned Budget')}
                </div>
                <div className="mt-2 space-y-0.5 font-mono tabular-nums">
                  <div className="text-lg font-bold text-slate-900">
                    {formatKhr(metrics.plannedRiels)}
                  </div>
                  {metrics.plannedDollars > 0 && (
                    <div className="text-sm font-bold text-slate-700">
                      + {formatUsd(metrics.plannedDollars)}
                    </div>
                  )}
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums">
                  <span>{t('សមមូលសរុប', 'Total Equiv.')}</span>
                  <span className="font-semibold text-slate-900">
                    {formatKhr(metrics.plannedEquivRiels)} ({formatUsd(metrics.plannedEquivDollars)})
                  </span>
                </div>
              </div>

              {/* 2. Total Actual Expenses */}
              <div className="p-4 bg-white">
                <div className="text-[10.5px] font-bold text-slate-500 uppercase tracking-wide">
                  {t('២. ចំណាយជាក់ស្តែងសរុប', '2. Actual Expenses')}
                </div>
                <div className="mt-2 space-y-0.5 font-mono tabular-nums">
                  <div className="text-lg font-bold text-slate-900">
                    {formatKhr(metrics.actualRiels)}
                  </div>
                  {metrics.actualDollars > 0 && (
                    <div className="text-sm font-bold text-slate-700">
                      + {formatUsd(metrics.actualDollars)}
                    </div>
                  )}
                </div>
                <div className="mt-2.5 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums">
                  <span>
                    {missionExpenses.length} {t('ប្រតិបត្តិការ', 'entries')}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatKhr(metrics.actualEquivRiels)} ({metrics.usedPercent.toFixed(1)}%)
                  </span>
                </div>
              </div>

              {/* 3. Variance (Over / Under Budget) */}
              <div
                className={`p-4 ${
                  metrics.status === 'over'
                    ? 'bg-red-50/70'
                    : metrics.status === 'under'
                    ? 'bg-emerald-50/70'
                    : 'bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-slate-600 uppercase tracking-wide">
                    {t('៣. គម្លាតថវិកា (លើស/ក្រោម)', '3. Budget Variance')}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                      metrics.status === 'over'
                        ? 'text-red-700'
                        : metrics.status === 'under'
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {metrics.status === 'over' ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('លើសថវិកា', 'Over Budget')}</span>
                      </>
                    ) : metrics.status === 'under' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('ក្រោមថវិកា', 'Under Budget')}</span>
                      </>
                    ) : (
                      <>
                        <Minus className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('ស្មើថវិកា', 'On Budget')}</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="mt-2 space-y-0.5 font-mono tabular-nums">
                  <div
                    className={`text-lg font-bold flex items-center gap-1.5 ${
                      metrics.status === 'over'
                        ? 'text-red-700'
                        : metrics.status === 'under'
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {metrics.status === 'over' ? (
                      <TrendingUp className="w-4 h-4 shrink-0" />
                    ) : metrics.status === 'under' ? (
                      <TrendingDown className="w-4 h-4 shrink-0" />
                    ) : null}
                    <span>
                      {metrics.status === 'over' ? '+' : metrics.status === 'under' ? '-' : ''}
                      {formatKhr(Math.abs(metrics.varianceEquivRiels))}
                    </span>
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      metrics.status === 'over'
                        ? 'text-red-700'
                        : metrics.status === 'under'
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {metrics.status === 'over'
                      ? t('ចាយលើសគម្រោង', 'Over plan by')
                      : metrics.status === 'under'
                      ? t('នៅសល់ពីគម្រោង', 'Under plan (Saved)')
                      : t('ត្រូវតាមគម្រោង', 'Exact match')}{' '}
                    ({metrics.status === 'over' ? '+' : metrics.status === 'under' ? '-' : ''}
                    {formatUsd(Math.abs(metrics.varianceEquivDollars))})
                  </div>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums">
                  <span>{t('ភាគរយគម្លាត', 'Variance %')}</span>
                  <span
                    className={`font-bold ${
                      metrics.status === 'over'
                        ? 'text-red-700'
                        : metrics.status === 'under'
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {metrics.variancePercent > 0 ? '+' : ''}
                    {metrics.variancePercent.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Budget Utilization Bar inside summary frame */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200">
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="font-semibold text-slate-700">
                  {t('អត្រាប្រើប្រាស់ថវិកាធៀបនឹងគម្រោង', 'Budget Utilization Progress')}
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-900">
                  {metrics.usedPercent.toFixed(1)}% ({formatKhr(metrics.actualEquivRiels)} /{' '}
                  {formatKhr(metrics.plannedEquivRiels)})
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    metrics.status === 'over' ? 'bg-red-600' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${progressWidthPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Category Variance Comparison Table */}
        <section className="mb-6">
          <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
            {t(
              '១. តារាងប្រៀបធៀបថវិកាគ្រោង និងចំណាយជាក់ស្តែងតាមប្រភេទ',
              '1. Budget vs. Actual & Variance by Category'
            )}
          </h2>

          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="px-3 py-2 text-center w-10 font-semibold">
                    {t('ល.រ', '#')}
                  </th>
                  <th className="px-3 py-2 text-left font-semibold">
                    {t('ប្រភេទចំណាយ', 'Category')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('ថវិកាគ្រោង', 'Planned Budget')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('ចំណាយជាក់ស្តែង', 'Actual Spent')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold">
                    {t('គម្លាត (សមមូល)', 'Variance (Equiv.)')}
                  </th>
                  <th className="px-3 py-2 text-center font-semibold">
                    {t('ស្ថានភាព', 'Status')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {categoryBreakdown.length > 0 ? (
                  categoryBreakdown.map((row, idx) => (
                    <tr key={row.category} className="print-avoid-break even:bg-slate-50/70">
                      <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        {getCategoryLabel(row.category, languageMode)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">
                        {row.plannedEquiv > 0 ? formatKhr(row.plannedEquiv) : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 font-semibold">
                        {row.actualEquiv > 0 ? formatKhr(row.actualEquiv) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                          row.isOver
                            ? 'text-red-700'
                            : row.isUnder
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {row.isOver ? '+' : row.isUnder ? '-' : ''}
                        {formatKhr(Math.abs(row.varianceEquiv))}
                      </td>
                      <td className="px-3 py-2 text-center text-[11px] font-semibold">
                        {row.isOver ? (
                          <span className="text-red-700">{t('លើស', 'Over')}</span>
                        ) : row.isUnder ? (
                          <span className="text-emerald-700">{t('ក្រោម', 'Under')}</span>
                        ) : (
                          <span className="text-slate-600">{t('ស្មើ', 'On Plan')}</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                      {t(
                        'មិនទាន់មានទិន្នន័យថវិកាគ្រោង ឬចំណាយជាក់ស្តែងសម្រាប់បេសកកម្មនេះទេ។',
                        'No planned budget or actual expense entries recorded for this mission yet.'
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
              {categoryBreakdown.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-b-2 border-slate-900 font-bold text-slate-900">
                    <td colSpan={2} className="px-3 py-2 text-right">
                      {t('សរុបរួម (សមមូល)', 'Grand Total (Equiv.)')}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatKhr(metrics.plannedEquivRiels)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {formatKhr(metrics.actualEquivRiels)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono tabular-nums ${
                        metrics.status === 'over'
                          ? 'text-red-700'
                          : metrics.status === 'under'
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {metrics.status === 'over' ? '+' : metrics.status === 'under' ? '-' : ''}
                      {formatKhr(Math.abs(metrics.varianceEquivRiels))}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {metrics.status === 'over'
                        ? t('លើសថវិកា', 'Over')
                        : metrics.status === 'under'
                        ? t('ក្រោមថវិកា', 'Under')
                        : t('ស្មើថវិកា', 'Exact')}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* Itemized Actual Expenses Ledger */}
        <section className="mb-6">
          <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
            {t(
              '២. បញ្ជីចំណាយជាក់ស្តែងក្នុងបេសកកម្ម',
              '2. Recorded Actual Expenses'
            )}{' '}
            <span className="font-mono text-slate-500">({missionExpenses.length})</span>
          </h2>

          {missionExpenses.length > 0 ? (
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="px-3 py-2 text-center w-10 font-semibold">
                      {t('ល.រ', '#')}
                    </th>
                    <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                      {t('កាលបរិច្ឆេទ', 'Date')}
                    </th>
                    <th className="px-3 py-2 text-left font-semibold">
                      {t('ប្រភេទ', 'Category')}
                    </th>
                    <th className="px-3 py-2 text-left font-semibold">
                      {t('បរិយាយ', 'Description')}
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      {t('ទឹកប្រាក់', 'Amount')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {missionExpenses.map((exp, idx) => (
                    <tr key={exp.id} className="print-avoid-break even:bg-slate-50/70">
                      <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        <div>{exp.date}</div>
                        {exp.time && (
                          <div className="text-[10px] text-slate-500">{exp.time}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-800 font-medium whitespace-nowrap">
                        {getCategoryLabel(exp.category, languageMode)}
                      </td>
                      <td className="px-3 py-2 text-slate-900">
                        <div>
                          <span className="font-medium">{exp.description}</span>
                          {exp.receiptNote && (
                            <span className="text-[11px] text-slate-500 ml-1.5">
                              ({exp.receiptNote})
                            </span>
                          )}
                        </div>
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
                            {t('ចំណាយរួម', 'Shared')}{' '}
                            {Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)}{' '}
                            {t('នាក់', 'ppl')}
                            {exp.paidBy ? ` · ${t('ចេញមុន៖', 'Paid by:')} ${exp.paidBy}` : ''}
                            {exp.splitWith && exp.splitWith.length > 0
                              ? hasCustomSplitAmounts(exp)
                                ? ` · ${exp.splitWith
                                    .map((n) => {
                                      const s = getExpensePersonShare(exp, n);
                                      return `${n} (${exp.currency === 'រៀល' ? formatKhr(s) : formatUsd(s)})`;
                                    })
                                    .join(', ')}`
                                : ` · ${exp.splitWith.join(', ')}`
                              : ''}
                            {' · '}
                            <span className={exp.isSettled ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                              {exp.isSettled
                                ? t('✓ ទូទាត់រួច', '✓ Payback Cleared')
                                : t('រង់ចាំទូទាត់', 'Pending Payback')}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {exp.currency === 'រៀល'
                          ? formatKhr(exp.amount)
                          : formatUsd(exp.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="border border-dashed border-slate-300 rounded-lg p-6 text-center text-xs text-slate-500">
              <p>
                {t(
                  'មិនទាន់មានកំណត់ត្រាចំណាយជាក់ស្តែងភ្ជាប់នឹងបេសកកម្មនេះនៅឡើយទេ។',
                  'No actual expenses have been logged for this mission yet.'
                )}
              </p>
              {onAddExpenseForMission && (
                <button
                  type="button"
                  onClick={() => onAddExpenseForMission(mission.id)}
                  className="mt-3 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-xs font-semibold transition print:hidden cursor-pointer"
                >
                  {t('កត់ត្រាចំណាយដំបូង', 'Log First Expense')}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Shared Expenses Upfront Payers & Split Settlement */}
        {splitPersonSummary.people.length > 0 && (
          <section className="mb-6">
            <h2 className="print-section-heading text-xs font-bold text-slate-900 uppercase tracking-wide pb-1.5 border-b-2 border-slate-900 mb-2.5">
              {t(
                '៣. សង្ខេបអ្នកចេញលុយមុន និងការបែងចែកចំណាយរួមតាមម្នាក់ៗ',
                '3. Shared Expense Upfront Payers & Per-Person Settlement'
              )}
            </h2>
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    <th className="px-3 py-2 text-center w-10 font-semibold">
                      {t('ល.រ', '#')}
                    </th>
                    <th className="px-3 py-2 text-left font-semibold">
                      {t('ឈ្មោះ', 'Name')}
                    </th>
                    <th className="px-3 py-2 text-center font-semibold">
                      {t('ចំនួនដង', 'Bills')}
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      {t('ចំណែកត្រូវគិត', 'Share')}
                    </th>
                    {splitPersonSummary.hasAnyPayer && (
                      <>
                        <th className="px-3 py-2 text-right font-semibold">
                          {t('បានចេញមុន', 'Paid Upfront')}
                        </th>
                        <th className="px-3 py-2 text-right font-semibold">
                          {t('សមតុល្យសុទ្ធ', 'Net Balance')}
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {splitPersonSummary.people.map((p, idx) => {
                    const shareText = [
                      p.shareRiels > 0 ? formatKhr(p.shareRiels) : '',
                      p.shareDollars > 0 ? formatUsd(p.shareDollars) : '',
                    ]
                      .filter(Boolean)
                      .join(' + ');
                    const paidText = [
                      p.paidRiels > 0 ? formatKhr(p.paidRiels) : '',
                      p.paidDollars > 0 ? formatUsd(p.paidDollars) : '',
                    ]
                      .filter(Boolean)
                      .join(' + ');
                    const netEquiv = p.netRiels + p.netDollars * safeRate;
                    const netText = [
                      Math.round(p.netRiels) !== 0
                        ? `${p.netRiels > 0 ? '+' : ''}${formatKhr(p.netRiels)}`
                        : '',
                      Math.abs(p.netDollars) > 0.005
                        ? `${p.netDollars > 0 ? '+' : ''}${formatUsd(p.netDollars)}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' / ');

                    return (
                      <tr key={p.name} className="print-avoid-break even:bg-slate-50/70">
                        <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {p.name}
                        </td>
                        <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-700">
                          {p.billCount}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900">
                          {shareText || '—'}
                        </td>
                        {splitPersonSummary.hasAnyPayer && (
                          <>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                              {paidText || '—'}
                            </td>
                            <td
                              className={`px-3 py-2 text-right font-mono tabular-nums font-bold ${
                                netEquiv > 0
                                  ? 'text-emerald-700'
                                  : netEquiv < 0
                                  ? 'text-red-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {netText || t('ទូទាត់រួច (០)', 'Cleared (0)')}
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

        {/* Official Signatory Footer */}
        <footer className="print-avoid-break pt-5 mt-6 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-800">
          <div className="text-center space-y-12 pt-4">
            <div>
              <p className="font-bold text-slate-900">
                {t('អ្នករៀបចំរបាយការណ៍ / ប្រធានក្រុម', 'Prepared By / Team Leader')}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {teamLeader ? `${teamLeader.name} · ${teamLeader.position}` : '—'}
              </p>
            </div>
            <div className="pt-2 border-t border-slate-400 max-w-[200px] mx-auto text-[11px] text-slate-600">
              {t('ហត្ថលេខា និងឈ្មោះ', 'Signature & Name')}
            </div>
          </div>

          <div className="text-center space-y-2">
            <div>
              <p className="text-[11px] text-slate-600">
                {languageMode === 'en'
                  ? `${formatOrgPresetName(mission.signedPlace || 'រាជធានីភ្នំពេញ', 'en')}, ${formatLocalizedDate(new Date().toISOString().slice(0, 10), 'en')}`
                  : `${mission.signedPlace || 'រាជធានីភ្នំពេញ'}, ថ្ងៃទី ${todayKhmer.day} ខែ ${todayKhmer.month} ឆ្នាំ ${todayKhmer.year}`}
              </p>
              <p className="font-bold text-slate-900 mt-1">
                {t('បានពិនិត្យ និងអនុម័ត', 'Verified & Approved By')}
              </p>
              <p className="text-[11px] text-slate-600">
                {formatOrgPresetName(mission.signatoryTitle, languageMode)}
              </p>
            </div>
            <div className="h-20 flex items-center justify-center">
              {(mission.digitalSignatureDataUrl || mission.officialStampDataUrl) && (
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
              )}
            </div>
            <div className="pt-2 border-t border-slate-400 max-w-[200px] mx-auto font-bold text-slate-900">
              {mission.signedByName || mission.signatoryName || '........................'}
            </div>
          </div>
        </footer>
        </div>
      </article>
      </div>
    </div>
  );
}
