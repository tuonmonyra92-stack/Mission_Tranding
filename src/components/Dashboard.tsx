/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  AppSettings,
  DailyExpense,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  MissionOrder,
} from '../types';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Database,
  MapPin,
  PieChart as PieChartIcon,
  Wallet,
} from 'lucide-react';
import {
  formatDestinationsList,
  formatOrgPresetName,
  formatProvinceName,
  getCategoryLabel,
  getPaymentMethodLabel,
  tr,
} from '../utils/i18n';
import MissionStatusBadge from './MissionStatusBadge';
import MissionBudgetProgress from './MissionBudgetProgress';
import {
  computeMissionBudgetMetrics,
  computeMissionCategoryAlerts,
  normalizeThresholdPercent,
} from '../utils/budgetMetrics';

interface DashboardProps {
  missions: MissionOrder[];
  dailyExpenses: DailyExpense[];
  settings: AppSettings;
  onNavigate: (
    view:
      | 'analytics'
      | 'reports'
      | 'dashboard-expenses'
      | 'list'
      | 'create'
      | 'edit'
      | 'settings'
      | 'expenses'
      | 'expense-summary',
    selectMissionId?: string
  ) => void;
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

export default function Dashboard({
  missions,
  dailyExpenses,
  settings,
  onNavigate,
}: DashboardProps) {
  const safeRate = settings.defaultExchangeRate > 0 ? settings.defaultExchangeRate : 4000;
  const lang = settings.languageMode;
  const isLight = settings.theme === 'light';
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);

  const t = (kh: string, en: string) => tr(lang, kh, en);

  // Core KPI metrics
  const totalMissions = missions.length;
  const activeMissions = missions.filter(
    (m) => m.status === 'approved' || m.status === 'ongoing'
  ).length;
  const completedMissions = missions.filter((m) => m.status === 'completed').length;
  const totalMembersMobilized = missions.reduce((sum, m) => sum + (m.members?.length || 0), 0);
  const totalMissionDays = missions.reduce((sum, m) => sum + (m.durationDays || 0), 0);

  const totalRiels = missions.reduce((sum, m) => sum + (m.totalBudgetRiels || 0), 0);
  const totalDollars = missions.reduce((sum, m) => sum + (m.totalBudgetDollars || 0), 0);
  const totalPlannedEquivRiels = totalRiels + totalDollars * safeRate;

  const draftCount = missions.filter((m) => m.status === 'draft').length;
  const pendingCount = missions.filter((m) => m.status === 'pending').length;
  const approvedCount = missions.filter((m) => m.status === 'approved').length;
  const ongoingCount = missions.filter((m) => m.status === 'ongoing').length;
  const completedCount = missions.filter((m) => m.status === 'completed').length;

  const todayObj = new Date();
  const todayISO = `${todayObj.getFullYear()}-${String(todayObj.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(todayObj.getDate()).padStart(2, '0')}`;
  const currentMonthISO = todayISO.slice(0, 7);

  const todayExpenses = dailyExpenses.filter((e) => e.date === todayISO);
  const todayExpenseRiels = todayExpenses
    .filter((e) => e.currency === 'រៀល')
    .reduce((s, e) => s + e.amount, 0);
  const todayExpenseDollars = todayExpenses
    .filter((e) => e.currency === 'ដុល្លារ')
    .reduce((s, e) => s + e.amount, 0);

  const totalActualEquivRiels = dailyExpenses.reduce(
    (sum, e) => sum + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate),
    0
  );
  const monthActualEquivRiels = dailyExpenses
    .filter((e) => e.date.startsWith(currentMonthISO))
    .reduce((sum, e) => sum + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate), 0);

  const recentExpenses = [...dailyExpenses]
    .sort((a, b) =>
      a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
    )
    .slice(0, 5);

  const sortedDestinations = useMemo(() => {
    const counts: Record<string, number> = {};
    missions.forEach((m) => {
      m.destinations?.forEach((dest) => {
        counts[dest] = (counts[dest] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [missions]);

  // Mission Metrics: Average Daily Cost per Mission & Active/Approved insights
  const missionMetrics = useMemo(() => {
    if (missions.length === 0) {
      return {
        avgActualDailyCostPerMission: 0,
        avgPlannedDailyCostPerMission: 0,
        avgDurationDays: 0,
        spentMissionCount: 0,
        activeApprovedPct: 0,
        budgetUtilizationPct: 0,
        highestDailyMission: null as null | {
          id: string;
          title: string;
          dailyCostRiels: number;
          durationDays: number;
        },
      };
    }

    let sumPlannedDaily = 0;
    let sumActualDailyForSpent = 0;
    let spentMissionCount = 0;
    let totalLinkedActualRiels = 0;
    let totalPlannedRiels = 0;
    let highestDailyMission: null | {
      id: string;
      title: string;
      dailyCostRiels: number;
      durationDays: number;
    } = null;

    missions.forEach((m) => {
      const days = Math.max(1, m.durationDays || 1);
      const plannedEquiv = (m.totalBudgetRiels || 0) + (m.totalBudgetDollars || 0) * safeRate;
      const actualEquiv = dailyExpenses
        .filter((e) => e.missionId === m.id)
        .reduce((s, e) => s + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate), 0);

      totalPlannedRiels += plannedEquiv;
      totalLinkedActualRiels += actualEquiv;
      sumPlannedDaily += plannedEquiv / days;

      if (actualEquiv > 0) {
        const dailyCostRiels = actualEquiv / days;
        sumActualDailyForSpent += dailyCostRiels;
        spentMissionCount += 1;
        if (!highestDailyMission || dailyCostRiels > highestDailyMission.dailyCostRiels) {
          highestDailyMission = {
            id: m.id,
            title: m.title,
            dailyCostRiels,
            durationDays: days,
          };
        }
      }
    });

    const avgActualDailyCostPerMission =
      spentMissionCount > 0 ? sumActualDailyForSpent / spentMissionCount : 0;
    const avgPlannedDailyCostPerMission = sumPlannedDaily / missions.length;
    const avgDurationDays = totalMissionDays / missions.length;
    const activeApprovedPct = (activeMissions / missions.length) * 100;
    const budgetUtilizationPct =
      totalPlannedRiels > 0 ? (totalLinkedActualRiels / totalPlannedRiels) * 100 : 0;

    return {
      avgActualDailyCostPerMission,
      avgPlannedDailyCostPerMission,
      avgDurationDays,
      spentMissionCount,
      activeApprovedPct,
      budgetUtilizationPct,
      highestDailyMission,
    };
  }, [missions, dailyExpenses, safeRate, totalMissionDays, activeMissions]);

  // Chart 1: Planned vs Actual by Mission
  const missionBudgetChart = useMemo(() => {
    return missions.slice(0, 6).map((m) => {
      const plannedEquiv = (m.totalBudgetRiels || 0) + (m.totalBudgetDollars || 0) * safeRate;
      const actualEquiv = dailyExpenses
        .filter((e) => e.missionId === m.id)
        .reduce((s, e) => s + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate), 0);

      const useUsd = settings.defaultCurrency === 'ដុល្លារ';
      const planned = useUsd
        ? Number((plannedEquiv / safeRate).toFixed(2))
        : Math.round(plannedEquiv);
      const actual = useUsd
        ? Number((actualEquiv / safeRate).toFixed(2))
        : Math.round(actualEquiv);
      const shortCode = m.code ? m.code.replace('លេខ៖ ', '').trim() : m.title.slice(0, 14);

      return {
        id: m.id,
        label: shortCode,
        title: m.title,
        planned,
        actual,
        isOver: actual > planned,
      };
    });
  }, [missions, dailyExpenses, safeRate, settings.defaultCurrency]);

  const budgetThreshold = normalizeThresholdPercent(settings.budgetWarningThresholdPercent);

  // Budget Watch: Missions ranked by over-budget -> warning threshold -> highest % used
  const budgetWatchList = useMemo(() => {
    const rankWeight = { over: 3, warning: 2, ok: 1, none: 0 } as const;
    return missions
      .map((m) => ({
        mission: m,
        metrics: computeMissionBudgetMetrics(m, dailyExpenses, safeRate, 0, null, budgetThreshold),
        categoryAlerts: computeMissionCategoryAlerts(m, dailyExpenses, safeRate, budgetThreshold),
      }))
      .filter((item) => item.metrics.level !== 'none')
      .sort((a, b) => {
        const diff = rankWeight[b.metrics.level] - rankWeight[a.metrics.level];
        if (diff !== 0) return diff;
        return b.metrics.usedPercent - a.metrics.usedPercent;
      })
      .slice(0, 4);
  }, [missions, dailyExpenses, safeRate, budgetThreshold]);

  const budgetAlertCount = useMemo(
    () =>
      budgetWatchList.filter(
        (item) => item.metrics.level === 'over' || item.metrics.level === 'warning'
      ).length,
    [budgetWatchList]
  );

  // Chart 2: Expense Category Pie
  const categoryPieData = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    EXPENSE_CATEGORIES.forEach((c) => map.set(c, 0));

    dailyExpenses.forEach((exp) => {
      const equiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      map.set(exp.category, (map.get(exp.category) || 0) + equiv);
    });

    const useUsd = settings.defaultCurrency === 'ដុល្លារ';
    const raw = Array.from(map.entries())
      .map(([cat, riels]) => ({
        category: cat,
        value: useUsd ? Number((riels / safeRate).toFixed(2)) : Math.round(riels),
        color: CATEGORY_COLORS[cat],
      }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);

    const total = raw.reduce((s, r) => s + r.value, 0);
    return raw.map((r) => ({ ...r, percent: total > 0 ? (r.value / total) * 100 : 0 }));
  }, [dailyExpenses, safeRate, settings.defaultCurrency]);

  const formatMoneyEquiv = (riels: number) => {
    if (settings.defaultCurrency === 'ដុល្លារ') {
      return `$${(riels / safeRate).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    }
    return `${Math.round(riels).toLocaleString()} ៛`;
  };

  const formatChartVal = (val: number) => {
    if (settings.defaultCurrency === 'ដុល្លារ') {
      return `$${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
    }
    return `${Math.round(val).toLocaleString()} ៛`;
  };

  const formatYAxis = (val: number) => {
    if (settings.defaultCurrency === 'ដុល្លារ') {
      return val >= 1000 ? `$${(val / 1000).toFixed(1)}k` : `$${val}`;
    }
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${Math.round(val / 1000)}k`;
    return `${val}`;
  };

  // Status rendering handled via shared MissionStatusBadge component

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* 1. Executive Header Strip */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 sm:gap-4 pb-1 sm:pb-2">
        <div className="space-y-1 max-w-2xl">
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {t('ផ្ទាំងគ្រប់គ្រងប្រតិបត្តិការ', 'Executive Operations Overview')}
          </h1>
          <p className="text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {formatOrgPresetName(settings.defaultOrganization, lang)}
            <span aria-hidden="true"> · </span>
            {formatOrgPresetName(settings.defaultSubOrganization, lang)}
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              $1 = {safeRate.toLocaleString()} ៛
            </span>
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="px-2 sm:px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.12] transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="truncate">{t('វិភាគ', 'Analytics')}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-2 sm:px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.12] transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">{t('របាយការណ៍', 'Reports')}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dashboard-expenses')}
            className="px-2 sm:px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-xl text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-200 glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.12] transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">{t('ចំណាយ', 'Expenses')}</span>
          </button>
        </div>
      </section>

      {/* 2. Unified 4-KPI Enterprise Strip (2x2 on Mobile/Tablet, 4-col on XL Desktop) */}
      <section className="glass-panel rounded-2xl overflow-hidden grid grid-cols-2 xl:grid-cols-4">
        <div className="p-3.5 sm:p-5 space-y-1 sm:space-y-1.5 border-r border-b xl:border-b-0 border-slate-200/70 dark:border-white/[0.1]">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
            {t('បេសកកម្មសរុប', 'Total Missions')}
          </span>
          <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {totalMissions}
          </div>
          <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {activeMissions} {t('សកម្ម', 'Active')} · {completedMissions} {t('បញ្ចប់', 'Done')}
          </div>
        </div>

        <div className="p-3.5 sm:p-5 space-y-1 sm:space-y-1.5 border-b xl:border-b-0 xl:border-r border-slate-200/70 dark:border-white/[0.1]">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
            {t('បុគ្គលិកចល័តសរុប', 'Mobilized Staff')}
          </span>
          <div className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {totalMembersMobilized}{' '}
            <span className="text-[11px] sm:text-xs font-normal font-sans text-slate-500 dark:text-slate-400">
              {t('នាក់', 'staff')}
            </span>
          </div>
          <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {totalMissionDays} {t('ថ្ងៃសរុប', 'total days')}
          </div>
        </div>

        <div className="p-3.5 sm:p-5 space-y-1 sm:space-y-1.5 border-r border-slate-200/70 dark:border-white/[0.1]">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
            {t('ថវិកាគ្រោងសរុប', 'Planned Budget')}
          </span>
          <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
            {formatMoneyEquiv(totalPlannedEquivRiels)}
          </div>
          <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {totalRiels.toLocaleString()} ៛ + ${totalDollars.toLocaleString()}
          </div>
        </div>

        <div className="p-3.5 sm:p-5 space-y-1 sm:space-y-1.5">
          <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
            {t('ចំណាយជាក់ស្តែងសរុប', 'Actual Spend')}
          </span>
          <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 truncate">
            {formatMoneyEquiv(totalActualEquivRiels)}
          </div>
          <div className="text-[10.5px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            {t('ខែនេះ៖', 'Month:')} {formatMoneyEquiv(monthActualEquivRiels)}
          </div>
        </div>
      </section>

      {/* 3. Mission Metrics Panel (Single-Elevation Hairline Glass Grid) */}
      <section
        aria-label="Mission Metrics"
        className="glass-panel rounded-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.12] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('សូចនាករណ៍បេសកកម្ម', 'Mission Metrics')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'ការវិភាគចំណាយប្រចាំថ្ងៃមធ្យមតាមបេសកកម្ម និងបេសកកម្មសកម្ម/បានអនុម័ត',
                  'Average daily cost per mission & active/approved overview'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('list')}
            className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            <span>{t('បញ្ជីបេសកកម្ម', 'All Missions')}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/70 dark:divide-white/[0.12]">
          {/* Metric 1: Average Daily Cost per Mission */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {t('ចំណាយមធ្យមប្រចាំថ្ងៃ / បេសកកម្ម', 'Avg. Daily Cost / Mission')}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {missionMetrics.spentMissionCount}/{totalMissions} {t('កត់ត្រា', 'logged')}
              </span>
            </div>

            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {formatMoneyEquiv(missionMetrics.avgActualDailyCostPerMission)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">/ {t('ថ្ងៃ', 'day')}</span>
            </div>

            <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span className="font-sans">{t('គ្រោងមធ្យម/ថ្ងៃ', 'Planned avg/day')}</span>
              <span className="text-slate-800 dark:text-slate-200 font-semibold">
                {formatMoneyEquiv(missionMetrics.avgPlannedDailyCostPerMission)}
              </span>
            </div>
          </div>

          {/* Metric 2: Total Active / Approved Missions */}
          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {t('បេសកកម្មសកម្ម និងអនុម័តសរុប', 'Active & Approved Missions')}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                {missionMetrics.activeApprovedPct.toFixed(0)}%
              </span>
            </div>

            <div className="flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{activeMissions}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                / {totalMissions} {t('បេសកកម្ម', 'missions')}
              </span>
            </div>

            <div className="w-full h-1.5 bg-slate-200/70 dark:bg-white/[0.1] rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-200"
                style={{ width: `${Math.min(100, missionMetrics.activeApprovedPct)}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>{approvedCount} {t('អនុម័ត', 'Approved')}</span>
              <span>{ongoingCount} {t('ដំណើរការ', 'Ongoing')}</span>
              <span>{pendingCount + draftCount} {t('រង់ចាំ/ព្រាង', 'Pending/Draft')}</span>
            </div>
          </div>

          {/* Metric 3: Budget Pace & Avg Duration */}
          <div className="p-5 space-y-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {t('អត្រាចំណាយ និងរយៈពេលមធ្យម', 'Budget Pace & Avg. Duration')}
              </span>
              <span className="font-mono tabular-nums text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
                {missionMetrics.avgDurationDays.toFixed(1)} {t('ថ្ងៃមធ្យម', 'd avg')}
              </span>
            </div>

            {missionMetrics.highestDailyMission ? (
              <button
                type="button"
                onClick={() =>
                  onNavigate('expense-summary', missionMetrics.highestDailyMission!.id)
                }
                className="text-left group cursor-pointer space-y-0.5"
              >
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  {t('ចំណាយប្រចាំថ្ងៃខ្ពស់បំផុត', 'Highest Daily Spend')}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition truncate">
                    {missionMetrics.highestDailyMission.title}
                  </span>
                  <span className="text-xs font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 shrink-0">
                    {formatMoneyEquiv(missionMetrics.highestDailyMission.dailyCostRiels)}/{t('ថ្ងៃ', 'd')}
                  </span>
                </div>
              </button>
            ) : (
              <p className="text-xs text-slate-500">
                {t('មិនទាន់មានចំណាយភ្ជាប់នឹងបេសកកម្ម', 'No mission-linked expenses yet')}
              </p>
            )}

            <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span className="font-sans">{t('អត្រាប្រើប្រាស់ថវិកា', 'Budget utilized')}</span>
              <span
                className={`font-semibold ${
                  missionMetrics.budgetUtilizationPct > 100
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {missionMetrics.budgetUtilizationPct.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Budget Watch & Alerts */}
      {budgetWatchList.length > 0 && (
        <section className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  budgetAlertCount > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('ការតាមដាន និងជូនដំណឹងថវិកាបេសកកម្ម', 'Mission Budget Watch & Warnings')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {budgetAlertCount > 0
                    ? t(
                        `មាន ${budgetAlertCount} បេសកកម្មជិតពេញ ឬលើសកម្រិតថវិកាគ្រោង`,
                        `${budgetAlertCount} mission(s) near or exceeding budget limit`
                      )
                    : t(
                        'ថវិកាបេសកកម្មទាំងអស់កំពុងស្ថិតក្នុងកម្រិតគ្រប់គ្រងល្អ',
                        'All tracked mission budgets are within safe limits'
                      )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('list')}
              className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>{t('មើលទាំងអស់', 'View All')}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {budgetWatchList.map(({ mission, metrics, categoryAlerts }) => (
              <button
                key={mission.id}
                type="button"
                onClick={() => onNavigate('expense-summary', mission.id)}
                className="text-left rounded-2xl hover:ring-1 hover:ring-amber-500/40 transition cursor-pointer"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {mission.code ? `${mission.code} · ` : ''}
                      {mission.title}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <MissionBudgetProgress
                    metrics={metrics}
                    currency={settings.defaultCurrency}
                    exchangeRate={safeRate}
                    languageMode={lang}
                    variant="banner"
                  />
                  {categoryAlerts.length > 0 && (
                    <div className="px-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium truncate">
                      {t('ប្រភេទលើសកម្រិត៖', 'Category alerts:')}{' '}
                      {categoryAlerts
                        .slice(0, 2)
                        .map((c) => `${getCategoryLabel(c.category, lang)} (${c.usedPercent.toFixed(0)}%)`)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. Executive Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        {/* Planned vs Actual BarChart */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3 sm:space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('ថវិកាគ្រោង ធៀបចំណាយជាក់ស្តែង', 'Planned Budget vs. Actual Spend')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(
                  'ចុចលើបង្គោលដើម្បីមើលសមតុល្យបេសកកម្ម',
                  'Click any bar to inspect mission expense summary'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 font-medium transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('លម្អិត', 'Expand')} →
            </button>
          </div>

          {missionBudgetChart.length > 0 ? (
            <div className="w-full h-[210px] sm:h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={missionBudgetChart}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  barGap={6}
                  onClick={(state) => {
                    if (state?.activeTooltipIndex != null) {
                      const idx = Number(state.activeTooltipIndex);
                      const target = missionBudgetChart[idx];
                      if (target?.id) {
                        onNavigate('expense-summary', target.id);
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
                    dataKey="label"
                    tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatYAxis}
                    tick={{
                      fill: isLight ? '#475569' : '#94A3B8',
                      fontSize: 11,
                      fontFamily: 'JetBrains Mono, monospace',
                    }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as (typeof missionBudgetChart)[number];
                      return (
                        <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1.5 max-w-[260px]">
                          <div className="font-semibold text-slate-900 dark:text-white leading-snug">{item.title}</div>
                          <div className="pt-1 border-t border-slate-200 dark:border-white/10 space-y-1 font-mono tabular-nums">
                            <div className="flex justify-between gap-4">
                              <span className="text-amber-600 dark:text-amber-400 font-sans">
                                {t('ថវិកាគ្រោង៖', 'Planned:')}
                              </span>
                              <span className="text-slate-900 dark:text-white font-bold">
                                {formatChartVal(item.planned)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                                {t('ចំណាយជាក់ស្តែង៖', 'Actual:')}
                              </span>
                              <span className="text-slate-900 dark:text-white font-bold">
                                {formatChartVal(item.actual)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                    formatter={(value) => <span className="text-slate-700 dark:text-slate-300">{value}</span>}
                  />
                  <Bar
                    dataKey="planned"
                    name={t('ថវិកាគ្រោង', 'Planned')}
                    fill="#F59E0B"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="actual"
                    name={t('ចំណាយជាក់ស្តែង', 'Actual')}
                    fill="#10B981"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    className="cursor-pointer"
                  >
                    {missionBudgetChart.map((entry) => (
                      <Cell key={entry.id} fill={entry.isOver ? '#EF4444' : '#10B981'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              {t('មិនទាន់មានទិន្នន័យបេសកកម្ម', 'No mission data available')}
            </div>
          )}
        </div>

        {/* Category Pie Chart */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('ចំណាយតាមប្រភេទ', 'Spending by Category')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('សមាមាត្រចំណាយប្រចាំថ្ងៃសរុប', 'Overall expense distribution')}
              </p>
            </div>
            <PieChartIcon className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          </div>

          {categoryPieData.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center flex-1">
              <div className="sm:col-span-6 h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryPieData}
                      dataKey="value"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={76}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryPieData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const item = payload[0].payload as (typeof categoryPieData)[number];
                        return (
                          <div className="glass-tooltip rounded-xl p-2.5 text-xs">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {getCategoryLabel(item.category, lang)}
                            </div>
                            <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200 mt-1">
                              {formatChartVal(item.value)} ({item.percent.toFixed(0)}%)
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-6 space-y-2">
                {categoryPieData.map((row) => (
                  <div key={row.category} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {getCategoryLabel(row.category, lang)}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200 font-medium shrink-0">
                      {row.percent.toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              {t('មិនទាន់មានចំណាយប្រចាំថ្ងៃ', 'No daily expenses recorded yet')}
            </div>
          )}
        </div>
      </section>

      {/* 5. Operational Ledger & Status Summary Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Recent Missions + Recent Expenses */}
        <div className="lg:col-span-8 space-y-6">
          {/* Recent Missions */}
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.12] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('លិខិតបញ្ជាបេសកកម្មថ្មីៗ', 'Recent Mission Orders')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('លិខិតដែលទើបបញ្ចូល ឬកែប្រែចុងក្រោយ', 'Latest mission activity')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('list')}
                className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t('មើលទាំងអស់', 'View All')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {missions.length > 0 ? (
                missions.slice(0, 5).map((mission) => (
                  <button
                    key={mission.id}
                    type="button"
                    onClick={() => onNavigate('list', mission.id)}
                    className="w-full text-left px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/55 dark:hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {mission.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-slate-600 dark:text-slate-500">{mission.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{formatDestinationsList(mission.destinations, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {mission.durationDays} {t('ថ្ងៃ', 'd')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <MissionStatusBadge
                        status={mission.status}
                        languageMode={lang}
                        compact
                      />
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 hidden sm:block" />
                    </div>
                  </button>
                ))
              ) : (
                <div className="py-10 text-center text-slate-500 text-xs">
                  {t('មិនទាន់មានលិខិតបញ្ជាបេសកកម្ម', 'No missions created yet')}
                </div>
              )}
            </div>
          </div>

          {/* Recent Daily Expenses (Standalone Dashboard View) */}
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.12] flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('ការចាយវាយប្រចាំថ្ងៃថ្មីៗ', 'Recent Daily Expenses')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                  {t('ថ្ងៃនេះ៖', 'Today:')} {todayExpenseRiels.toLocaleString()} ៛
                  {todayExpenseDollars > 0 ? ` · $${todayExpenseDollars.toLocaleString()}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('dashboard-expenses')}
                className="text-xs text-amber-600 dark:text-amber-400 hover:text-amber-500 dark:hover:text-amber-300 font-semibold flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{t('មើលសង្ខេបលម្អិត', 'View Breakdown')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {recentExpenses.length > 0 ? (
                recentExpenses.map((exp) => {
                  const isExpanded = expandedExpenseId === exp.id;
                  const linkedMission = exp.missionId
                    ? missions.find((m) => m.id === exp.missionId)
                    : undefined;
                  return (
                    <div key={exp.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedExpenseId((prev) => (prev === exp.id ? null : exp.id))
                        }
                        className="w-full text-left px-5 py-3 flex items-center justify-between gap-3 hover:bg-white/55 dark:hover:bg-white/[0.06] transition cursor-pointer"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                            {exp.description}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono tabular-nums">
                              {exp.date}
                              {exp.time ? ` ${exp.time}` : ''}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getCategoryLabel(exp.category, lang)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{getPaymentMethodLabel(exp.paymentMethod, lang)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-xs font-bold font-mono tabular-nums ${
                              exp.currency === 'រៀល'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {exp.currency === 'រៀល'
                              ? `${exp.amount.toLocaleString()} ៛`
                              : `$${exp.amount.toLocaleString()}`}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-5 pb-3 pt-1.5 bg-slate-50/70 dark:bg-white/[0.03] border-t border-slate-200/60 dark:border-white/[0.06] text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            {exp.paidBy && (
                              <span>
                                {t('អ្នកចេញប្រាក់៖', 'Paid by:')}{' '}
                                <strong className="text-slate-900 dark:text-white">{exp.paidBy}</strong>
                              </span>
                            )}
                            {(exp.province || exp.location) && (
                              <span>
                                {[
                                  exp.province ? formatProvinceName(exp.province, lang) : '',
                                  exp.location || '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                            {exp.receiptNote && <span>{exp.receiptNote}</span>}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            {linkedMission ? (
                              <button
                                type="button"
                                onClick={() => onNavigate('expense-summary', linkedMission.id)}
                                className="text-amber-600 dark:text-amber-400 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>
                                  {t('បេសកកម្ម៖', 'Mission:')}{' '}
                                  {linkedMission.code || linkedMission.title}
                                </span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            ) : (
                              <span className="text-slate-500">
                                {t('ចំណាយទូទៅ', 'General Expense')}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onNavigate('dashboard-expenses', exp.id)}
                              className="text-sky-600 dark:text-sky-400 hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>{t('មើលក្នុងចំណាយ', 'Inspect in Expenses')}</span>
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="py-8 text-center text-slate-500 text-xs">
                  {t('មិនទាន់មានកំណត់ត្រាចំណាយ', 'No daily expenses yet')}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Status Distribution & Top Provinces */}
        <div className="lg:col-span-4 space-y-6">
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.12]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('ស្ថានភាពលិខិតបញ្ជា', 'Mission Status')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('បំណែកចែកតាមដំណាក់កាលអនុម័ត', 'Breakdown by approval stage')}
              </p>
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {(
                [
                  { status: 'draft', count: draftCount },
                  { status: 'pending', count: pendingCount },
                  { status: 'approved', count: approvedCount },
                  { status: 'ongoing', count: ongoingCount },
                  { status: 'completed', count: completedCount },
                ] as const
              ).map((item) => (
                <div
                  key={item.status}
                  className="px-5 py-3 flex items-center justify-between text-xs"
                >
                  <MissionStatusBadge status={item.status} languageMode={lang} />
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/[0.12] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('ខេត្តគោលដៅកំពូល', 'Top Destinations')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t('ខេត្តដែលមានការចុះបេសកកម្មញឹកញាប់', 'Most visited provinces')}
                </p>
              </div>
              <MapPin className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            </div>

            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {sortedDestinations.length > 0 ? (
                sortedDestinations.map(([province, count], index) => (
                  <div
                    key={province}
                    className="px-5 py-3 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 dark:text-slate-500 w-4 shrink-0">
                        0{index + 1}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {formatProvinceName(province, lang)}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 font-semibold shrink-0">
                      {count} {t('លើក', 'trips')}
                    </span>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-slate-500 text-xs">
                  {t('មិនទាន់មានទិន្នន័យខេត្ត', 'No destination data yet')}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
