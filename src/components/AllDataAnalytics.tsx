/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  CAMBODIA_PROVINCES,
  DailyExpense,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  MissionOrder,
} from '../types';
import {
  Area,
  AreaChart,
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
import { exportFullWorkbookToExcel } from '../utils/excelExport';
import {
  formatDestinationsList,
  formatOrgPresetName,
  formatProvinceName,
  getCategoryLabel,
  getGenderLabel,
  getMemberRoleLabel,
  getMissionStatusLabel,
  getPaymentMethodLabel,
  LanguageMode,
  tr,
} from '../utils/i18n';
import MissionStatusBadge from './MissionStatusBadge';
import {
  BarChart3,
  Briefcase,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Filter,
  Landmark,
  MapPin,
  PieChart as PieChartIcon,
  Receipt,
  RotateCcw,
  Search,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';

interface AllDataAnalyticsProps {
  missions: MissionOrder[];
  dailyExpenses: DailyExpense[];
  defaultExchangeRate?: number;
  defaultCurrency?: 'រៀល' | 'ដុល្លារ';
  languageMode?: LanguageMode;
  theme?: 'dark' | 'light';
  onViewMission: (id: string) => void;
  onViewExpenseSummary: (id: string) => void;
  onEditMission?: (id: string) => void;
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

const STATUS_META: Record<
  MissionOrder['status'],
  { label: string; shortLabel: string; color: string; textClass: string }
> = {
  draft: {
    label: 'សេចក្តីព្រាង (Draft)',
    shortLabel: 'ព្រាង',
    color: '#64748B',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
  pending: {
    label: 'រង់ចាំពិនិត្យ (Pending)',
    shortLabel: 'រង់ចាំ',
    color: '#F59E0B',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  approved: {
    label: 'បានអនុម័ត (Approved)',
    shortLabel: 'អនុម័ត',
    color: '#10B981',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  ongoing: {
    label: 'កំពុងដំណើរការ (Ongoing)',
    shortLabel: 'ដំណើរការ',
    color: '#38BDF8',
    textClass: 'text-sky-600 dark:text-sky-400',
  },
  completed: {
    label: 'បានបញ្ចប់ (Completed)',
    shortLabel: 'បញ្ចប់',
    color: '#818CF8',
    textClass: 'text-indigo-600 dark:text-indigo-400',
  },
};

export default function AllDataAnalytics({
  missions,
  dailyExpenses,
  defaultExchangeRate = 4000,
  defaultCurrency = 'រៀល',
  languageMode = 'bilingual',
  theme = 'dark',
  onViewMission,
  onViewExpenseSummary,
  onEditMission,
  onNavigateExpenses,
}: AllDataAnalyticsProps) {
  const isLight = theme === 'light';
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | MissionOrder['status']>('All');
  const [provinceFilter, setProvinceFilter] = useState<string>('All');
  const [currency, setCurrency] = useState<'រៀល' | 'ដុល្លារ'>(defaultCurrency);
  const [exchangeRate, setExchangeRate] = useState<number>(defaultExchangeRate);
  const [masterTab, setMasterTab] = useState<'missions' | 'expenses' | 'members'>('missions');

  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;

  const toDisplayVal = (riels: number): number =>
    currency === 'រៀល' ? Math.round(riels) : Number((riels / safeRate).toFixed(2));

  const formatMoney = (valInDisplayUnit: number): string => {
    if (currency === 'រៀល') {
      const rounded = Math.round(valInDisplayUnit);
      const sign = rounded < 0 ? '-' : '';
      return `${sign}${Math.abs(rounded).toLocaleString()} ៛`;
    }
    const sign = valInDisplayUnit < 0 ? '-' : '';
    return `${sign}$${Math.abs(valInDisplayUnit).toLocaleString(undefined, {
      maximumFractionDigits: 2,
    })}`;
  };

  const formatYAxisTick = (val: number): string => {
    if (currency === 'រៀល') {
      if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
      if (val >= 1000) return `${Math.round(val / 1000)}k`;
      return `${val}`;
    }
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}k`;
    return `$${val}`;
  };

  const missionMap = useMemo(() => {
    const map = new Map<string, MissionOrder>();
    missions.forEach((m) => map.set(m.id, m));
    return map;
  }, [missions]);

  const hasActiveFilters =
    searchQuery.trim() !== '' || statusFilter !== 'All' || provinceFilter !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setProvinceFilter('All');
  };

  // Filtered Missions
  const filteredMissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return missions.filter((m) => {
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (provinceFilter !== 'All' && !m.destinations?.includes(provinceFilter)) return false;

      if (q) {
        const linkedExpenses = dailyExpenses.filter((e) => e.missionId === m.id);
        const matchesMission =
          m.title.toLowerCase().includes(q) ||
          m.code.toLowerCase().includes(q) ||
          m.organization.toLowerCase().includes(q) ||
          m.subOrganization.toLowerCase().includes(q) ||
          m.destinations.some((d) => d.toLowerCase().includes(q)) ||
          m.members.some((mem) => mem.name.toLowerCase().includes(q) || mem.position.toLowerCase().includes(q)) ||
          linkedExpenses.some((e) => e.description.toLowerCase().includes(q));
        if (!matchesMission) return false;
      }

      return true;
    });
  }, [missions, dailyExpenses, searchQuery, statusFilter, provinceFilter]);

  const filteredMissionIds = useMemo(
    () => new Set(filteredMissions.map((m) => m.id)),
    [filteredMissions]
  );

  // Filtered Daily Expenses (linked to filtered missions, or general expenses when no mission-specific filters exclude them)
  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dailyExpenses
      .filter((exp) => {
        if (exp.missionId) {
          if (!filteredMissionIds.has(exp.missionId)) return false;
        } else if (statusFilter !== 'All' || provinceFilter !== 'All') {
          return false;
        }

        if (q) {
          const linked = exp.missionId ? missionMap.get(exp.missionId) : undefined;
          const matchesExp =
            exp.description.toLowerCase().includes(q) ||
            exp.category.toLowerCase().includes(q) ||
            exp.paymentMethod.toLowerCase().includes(q) ||
            (exp.receiptNote || '').toLowerCase().includes(q) ||
            (linked
              ? linked.title.toLowerCase().includes(q) ||
                linked.code.toLowerCase().includes(q) ||
                linked.destinations.some((d) => d.toLowerCase().includes(q))
              : false);
          if (!matchesExp) return false;
        }

        return true;
      })
      .sort((a, b) => (a.date !== b.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)));
  }, [dailyExpenses, filteredMissionIds, statusFilter, provinceFilter, searchQuery, missionMap]);

  // Unified KPI & Mission-level budget aggregation
  const analytics = useMemo(() => {
    let totalPlannedRiels = 0;
    let totalActualLinkedRiels = 0;
    let totalMembers = 0;
    let totalDays = 0;
    let activeCount = 0;
    let completedCount = 0;

    const missionBreakdown = filteredMissions.map((m) => {
      const plannedEquivRiels =
        (m.totalBudgetRiels || 0) + (m.totalBudgetDollars || 0) * safeRate;

      const linked = filteredExpenses.filter((e) => e.missionId === m.id);
      const actualRielsRaw = linked
        .filter((e) => e.currency === 'រៀល')
        .reduce((s, e) => s + e.amount, 0);
      const actualDollarsRaw = linked
        .filter((e) => e.currency === 'ដុល្លារ')
        .reduce((s, e) => s + e.amount, 0);
      const actualEquivRiels = actualRielsRaw + actualDollarsRaw * safeRate;
      const remainingEquivRiels = plannedEquivRiels - actualEquivRiels;
      const usedPct = plannedEquivRiels > 0 ? (actualEquivRiels / plannedEquivRiels) * 100 : 0;

      totalPlannedRiels += plannedEquivRiels;
      totalActualLinkedRiels += actualEquivRiels;
      totalMembers += m.members?.length || 0;
      totalDays += m.durationDays || 0;
      if (m.status === 'approved' || m.status === 'ongoing') activeCount += 1;
      if (m.status === 'completed') completedCount += 1;

      const shortCode = m.code ? m.code.replace('លេខ៖ ', '').trim() : '';
      const shortTitle = m.title.length > 18 ? `${m.title.slice(0, 18)}…` : m.title;

      return {
        mission: m,
        shortLabel: shortCode || shortTitle,
        plannedEquivRiels,
        actualRielsRaw,
        actualDollarsRaw,
        actualEquivRiels,
        remainingEquivRiels,
        usedPct,
        expenseCount: linked.length,
        estimatedDisplay: toDisplayVal(plannedEquivRiels),
        actualDisplay: toDisplayVal(actualEquivRiels),
        remainingDisplay: toDisplayVal(remainingEquivRiels),
      };
    });

    const unlinkedExpenses = filteredExpenses.filter((e) => !e.missionId);
    const unlinkedEquivRiels = unlinkedExpenses.reduce(
      (s, e) => s + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate),
      0
    );

    const totalActualAllRiels = totalActualLinkedRiels + unlinkedEquivRiels;
    const netRemainingMissionRiels = totalPlannedRiels - totalActualLinkedRiels;
    const overallUsedPct =
      totalPlannedRiels > 0 ? (totalActualLinkedRiels / totalPlannedRiels) * 100 : 0;

    return {
      missionBreakdown,
      totalPlannedRiels,
      totalActualLinkedRiels,
      unlinkedEquivRiels,
      unlinkedCount: unlinkedExpenses.length,
      totalActualAllRiels,
      netRemainingMissionRiels,
      overallUsedPct,
      totalMembers,
      totalDays,
      activeCount,
      completedCount,
    };
  }, [filteredMissions, filteredExpenses, safeRate, currency]);

  // Trend over time (AreaChart)
  const timelineTrendData = useMemo(() => {
    if (filteredExpenses.length === 0) return [];
    const byDate = new Map<string, { riels: number; count: number }>();

    filteredExpenses.forEach((exp) => {
      const equiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      const cur = byDate.get(exp.date) || { riels: 0, count: 0 };
      cur.riels += equiv;
      cur.count += 1;
      byDate.set(exp.date, cur);
    });

    const sortedDates = Array.from(byDate.keys()).sort();
    let runningRiels = 0;

    return sortedDates.map((d) => {
      const stat = byDate.get(d)!;
      runningRiels += stat.riels;
      return {
        date: d,
        shortDate: d.slice(5),
        daily: toDisplayVal(stat.riels),
        cumulative: toDisplayVal(runningRiels),
        count: stat.count,
      };
    });
  }, [filteredExpenses, safeRate, currency]);

  // Category Breakdown (PieChart)
  const categoryPieData = useMemo(() => {
    const map = new Map<ExpenseCategory, { riels: number; count: number }>();
    EXPENSE_CATEGORIES.forEach((c) => map.set(c, { riels: 0, count: 0 }));

    filteredExpenses.forEach((exp) => {
      const equiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      const cur = map.get(exp.category) || { riels: 0, count: 0 };
      cur.riels += equiv;
      cur.count += 1;
      map.set(exp.category, cur);
    });

    const rows = Array.from(map.entries())
      .map(([cat, stat]) => ({
        category: cat,
        value: toDisplayVal(stat.riels),
        rielsEquiv: stat.riels,
        count: stat.count,
        color: CATEGORY_COLORS[cat] || '#64748B',
      }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value);

    const total = rows.reduce((s, r) => s + r.value, 0);
    return rows.map((r) => ({
      ...r,
      percent: total > 0 ? (r.value / total) * 100 : 0,
    }));
  }, [filteredExpenses, safeRate, currency]);

  // Top Provinces + Status breakdown
  const { provinceChartData, statusSummary } = useMemo(() => {
    const pCounts = new Map<string, { count: number; days: number }>();
    const sCounts: Record<MissionOrder['status'], number> = {
      draft: 0,
      pending: 0,
      approved: 0,
      ongoing: 0,
      completed: 0,
    };

    filteredMissions.forEach((m) => {
      sCounts[m.status] += 1;
      m.destinations?.forEach((dest) => {
        const cur = pCounts.get(dest) || { count: 0, days: 0 };
        cur.count += 1;
        cur.days += m.durationDays || 0;
        pCounts.set(dest, cur);
      });
    });

    const topProvinces = Array.from(pCounts.entries())
      .map(([province, stat]) => ({
        province,
        provinceLabel: formatProvinceName(province, languageMode),
        missions: stat.count,
        days: stat.days,
      }))
      .sort((a, b) => b.missions - a.missions)
      .slice(0, 7);

    const statuses = (Object.keys(STATUS_META) as MissionOrder['status'][]).map((key) => ({
      key,
      ...STATUS_META[key],
      count: sCounts[key],
      percent: filteredMissions.length > 0 ? (sCounts[key] / filteredMissions.length) * 100 : 0,
    }));

    return { provinceChartData: topProvinces, statusSummary: statuses };
  }, [filteredMissions, languageMode]);

  // All mobilized team members directory
  const allMembersRows = useMemo(() => {
    const rows: {
      rowKey: string;
      member: MissionOrder['members'][number];
      mission: MissionOrder;
    }[] = [];

    filteredMissions.forEach((m) => {
      (m.members || []).forEach((mem) => {
        rows.push({
          rowKey: `${m.id}-${mem.id}`,
          member: mem,
          mission: m,
        });
      });
    });

    return rows;
  }, [filteredMissions]);

  // Export Master CSV
  const handleExportMasterCSV = () => {
    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      t('លេខលិខិត', 'Code'),
      t('ឈ្មោះបេសកកម្ម', 'Mission Title'),
      t('ក្រសួង/ស្ថាប័ន', 'Organization'),
      t('ខេត្តគោលដៅ', 'Destinations'),
      t('ថ្ងៃចាប់ផ្តើម', 'Start Date'),
      t('ថ្ងៃបញ្ចប់', 'End Date'),
      t('រយៈពេល(ថ្ងៃ)', 'Duration (Days)'),
      t('សមាជិក(នាក់)', 'Members'),
      t('ស្ថានភាព', 'Status'),
      t('ថវិកាគ្រោងសមមូល(រៀល)', 'Planned Equiv (KHR)'),
      t('ចំណាយជាក់ស្តែងសមមូល(រៀល)', 'Actual Equiv (KHR)'),
      t('នៅសល់/លើស(រៀល)', 'Remaining/Over (KHR)'),
    ];

    const rows = analytics.missionBreakdown.map((item) =>
      [
        item.mission.code,
        item.mission.title,
        formatOrgPresetName(item.mission.organization, languageMode),
        formatDestinationsList(item.mission.destinations, languageMode),
        item.mission.startDate,
        item.mission.endDate,
        item.mission.durationDays,
        item.mission.members.length,
        getMissionStatusLabel(item.mission.status, languageMode),
        Math.round(item.plannedEquivRiels),
        Math.round(item.actualEquivRiels),
        Math.round(item.remainingEquivRiels),
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csv = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `all-missions-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Global Filter Toolbar */}
      <section className="glass-panel rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {t('ផ្ទាំងវិភាគ និងទិន្នន័យសរុបទាំងអស់', 'All-Data Analytics')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {t(
                'ទិដ្ឋភាពរួមនៃបេសកកម្ម សមាជិក ខេត្តគោលដៅ ថវិកាគ្រោង និងចំណាយជាក់ស្តែង',
                'Full overview of missions, team members, destinations, planned budgets & actual expenses'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Exchange Rate */}
            <div className="flex items-center gap-1.5 glass-subpanel rounded-xl px-2.5 py-2 text-xs min-h-[38px]">
              <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">$1 =</span>
              <input
                type="number"
                min={100}
                step={50}
                value={exchangeRate}
                onChange={(e) => setExchangeRate(Number(e.target.value) || 4000)}
                aria-label={t('អត្រាប្តូរប្រាក់', 'Exchange Rate')}
                className="w-16 bg-transparent text-amber-600 dark:text-amber-400 font-mono tabular-nums font-bold focus:outline-none text-right"
              />
              <span className="text-slate-600 dark:text-slate-400">៛</span>
            </div>

            {/* Currency Switch */}
            <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl">
              <button
                type="button"
                onClick={() => setCurrency('រៀល')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                  currency === 'រៀល'
                    ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('រៀល (៛)', 'KHR (៛)')}
              </button>
              <button
                type="button"
                onClick={() => setCurrency('ដុល្លារ')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                  currency === 'ដុល្លារ'
                    ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-black shadow-[0_3px_10px_rgba(16,185,129,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t('ដុល្លារ ($)', 'USD ($)')}
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                exportFullWorkbookToExcel(filteredMissions, filteredExpenses, safeRate, languageMode)
              }
              disabled={filteredMissions.length === 0 && filteredExpenses.length === 0}
              className="px-3.5 py-2 bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-black rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer min-h-[38px]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{t('នាំចេញ Excel', 'Export Excel')}</span>
            </button>

            <button
              type="button"
              onClick={handleExportMasterCSV}
              disabled={filteredMissions.length === 0}
              className="px-3.5 py-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>{t('នាំចេញ CSV', 'CSV')}</span>
            </button>
          </div>
        </div>

        {/* Multi-Filter Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
          <div className="sm:col-span-2 lg:col-span-5 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                'ស្វែងរកបេសកកម្ម កូដ ស្ថាប័ន សមាជិក ឬចំណាយ...',
                'Search mission, code, org, member or expense...'
              )}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 min-h-[38px]"
            />
          </div>

          <div className="lg:col-span-3 relative">
            <Filter className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | MissionOrder['status'])}
              aria-label={t('ស្ថានភាពបេសកកម្ម', 'Mission Status')}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 min-h-[38px]"
            >
              <option value="All" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                {t('គ្រប់ស្ថានភាពទាំងអស់', 'All Statuses')}
              </option>
              {(Object.keys(STATUS_META) as MissionOrder['status'][]).map((s) => (
                <option key={s} value={s} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                  {getMissionStatusLabel(s, languageMode)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 relative">
            <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              aria-label={t('ខេត្តគោលដៅ', 'Destination Province')}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 min-h-[38px]"
            >
              <option value="All" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                {t('គ្រប់រាជធានី-ខេត្តទាំងអស់', 'All Provinces')}
              </option>
              {CAMBODIA_PROVINCES.map((p) => (
                <option key={p.nameEn} value={p.nameKh} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                  {formatProvinceName(p.nameKh, languageMode, true)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-1">
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              title={t('សម្អាតតម្រង', 'Reset Filters')}
              className="w-full px-3 py-2 text-xs glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer min-h-[38px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="lg:hidden">{t('សម្អាតតម្រង', 'Reset')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Card KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              {t('បេសកកម្មសរុប', 'Total Missions')}
            </span>
            <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              {filteredMissions.length}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5 font-sans">
                / {missions.length} {t('លិខិត', 'orders')}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 font-mono tabular-nums">
              {t('សកម្ម', 'Active')} {analytics.activeCount} · {t('បញ្ចប់', 'Done')}{' '}
              {analytics.completedCount}
            </span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-sky-600 dark:text-sky-400 rounded-xl shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              {t('កម្លាំងចល័ត និងរយៈពេល', 'Mobilized Staff & Days')}
            </span>
            <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums mt-0.5">
              {analytics.totalMembers}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5 font-sans">
                {t('នាក់-ដង', 'assignments')}
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 font-mono tabular-nums">
              {t('សរុប', 'Total')} {analytics.totalDays} {t('ថ្ងៃបេសកកម្ម', 'mission days')}
            </span>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              {t('ចំណាយជាក់ស្តែងសរុប', 'Total Actual Spend')}
            </span>
            <div className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5 truncate">
              {formatMoney(toDisplayVal(analytics.totalActualAllRiels))}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-slate-900/10 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    analytics.overallUsedPct > 100 ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, analytics.overallUsedPct)}%` }}
                />
              </div>
              <span className="text-[11px] text-slate-700 dark:text-slate-300 font-mono tabular-nums shrink-0">
                {analytics.overallUsedPct.toFixed(0)}%
              </span>
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 rounded-2xl flex items-center gap-4">
          <div className="p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              {t('សមតុល្យថវិកាបេសកកម្មនៅសល់', 'Remaining Mission Budget')}
            </span>
            <div
              className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 truncate ${
                analytics.netRemainingMissionRiels < 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {formatMoney(toDisplayVal(analytics.netRemainingMissionRiels))}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 font-mono tabular-nums truncate">
              {t('គ្រោង៖', 'Planned:')} {formatMoney(toDisplayVal(analytics.totalPlannedRiels))}
            </span>
          </div>
        </div>
      </section>

      {/* 2x2 Recharts Analytics Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Planned vs Actual by Mission */}
        <div className="glass-panel rounded-2xl p-4 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ថវិកាគ្រោង ធៀបនឹងចំណាយជាក់ស្តែងតាមបេសកកម្ម', 'Planned vs Actual by Mission')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {t(
                  'ចុចលើបង្គោលបេសកកម្មណាមួយ ដើម្បីបើករបាយការណ៍សង្ខេបលម្អិត',
                  'Click any mission bar to open its detailed expense report'
                )}
              </p>
            </div>
          </div>

          {analytics.missionBreakdown.length > 0 ? (
            <div className="w-full h-[250px] sm:h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.missionBreakdown}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  barGap={6}
                  onClick={(state) => {
                    if (state?.activeTooltipIndex != null) {
                      const idx = Number(state.activeTooltipIndex);
                      const target = analytics.missionBreakdown[idx];
                      if (target?.mission?.id) {
                        onViewExpenseSummary(target.mission.id);
                      }
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)'} vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatYAxisTick}
                    tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    cursor={{ fill: isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as (typeof analytics.missionBreakdown)[number];
                      return (
                        <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1.5 max-w-[260px]">
                          <div className="font-bold text-slate-900 dark:text-white leading-snug">{item.mission.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{item.mission.code}</div>
                          <div className="pt-1 border-t border-slate-200 dark:border-white/[0.08] space-y-1 font-mono tabular-nums">
                            <div className="flex justify-between gap-4">
                              <span className="text-amber-600 dark:text-amber-400 font-sans">
                                {t('ថវិកាគ្រោង៖', 'Planned:')}
                              </span>
                              <span className="text-slate-900 dark:text-white font-bold">{formatMoney(item.estimatedDisplay)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                                {t('ចំណាយជាក់ស្តែង៖', 'Actual:')}
                              </span>
                              <span className="text-slate-900 dark:text-white font-bold">{formatMoney(item.actualDisplay)}</span>
                            </div>
                            <div className="flex justify-between gap-4 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
                              <span className="text-slate-600 dark:text-slate-300 font-sans">
                                {t('សមតុល្យ៖', 'Balance:')}
                              </span>
                              <span
                                className={`font-bold ${
                                  item.remainingDisplay < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                {formatMoney(item.remainingDisplay)}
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
                    dataKey="estimatedDisplay"
                    name={t('ថវិកាគ្រោង', 'Planned')}
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="actualDisplay"
                    name={t('ចំណាយជាក់ស្តែង', 'Actual')}
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                    className="cursor-pointer"
                  >
                    {analytics.missionBreakdown.map((entry) => (
                      <Cell
                        key={entry.mission.id}
                        fill={entry.remainingEquivRiels < 0 ? '#EF4444' : '#10B981'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('មិនមានទិន្នន័យបេសកកម្មត្រូវនឹងតម្រងឡើយ។', 'No missions match current filters.')}
            </div>
          )}
        </div>

        {/* Chart 2: Daily & Cumulative Spending Trend Across All Expenses */}
        <div className="glass-panel rounded-2xl p-4 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-sky-600 dark:text-sky-400 rounded-xl shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('និន្នាការចំណាយសរុបតាមកាលបរិច្ឆេទ', 'Cumulative & Daily Spending Trend')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {t(
                  'ការប្រែប្រួលចំណាយប្រចាំថ្ងៃ និងកំណើនសរុបឆ្លងកាត់គ្រប់ប្រតិបត្តិការ',
                  'Daily fluctuations and cumulative growth across all transactions'
                )}
              </p>
            </div>
          </div>

          {timelineTrendData.length > 0 ? (
            <div className="w-full h-[250px] sm:h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={timelineTrendData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="allDataCumGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="allDataDayGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)'} vertical={false} />
                  <XAxis
                    dataKey="shortDate"
                    tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={{ stroke: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatYAxisTick}
                    tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const item = payload[0].payload as (typeof timelineTrendData)[number];
                      return (
                        <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1.5">
                          <div className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                            {item.date} ({item.count} {t('ប្រតិបត្តិការ', 'entries')})
                          </div>
                          <div className="pt-1 border-t border-slate-200 dark:border-white/[0.08] space-y-1 font-mono tabular-nums">
                            <div className="flex justify-between gap-4">
                              <span className="text-sky-600 dark:text-sky-400 font-sans">
                                {t('ចំណាយប្រចាំថ្ងៃ៖', 'Daily:')}
                              </span>
                              <span className="text-slate-900 dark:text-white font-bold">{formatMoney(item.daily)}</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                                {t('សរុបកើនឡើង៖', 'Cumulative:')}
                              </span>
                              <span className="text-slate-900 dark:text-white font-bold">{formatMoney(item.cumulative)}</span>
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
                  <Area
                    type="monotone"
                    dataKey="daily"
                    name={t('ចំណាយក្នុងថ្ងៃ', 'Daily')}
                    stroke="#0EA5E9"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#allDataDayGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulative"
                    name={t('សរុបកើនឡើង', 'Cumulative')}
                    stroke="#10B981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#allDataCumGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('មិនទាន់មានកំណត់ត្រាចំណាយសម្រាប់វិភាគនិន្នាការទេ។', 'No expense records to analyze trend yet.')}
              </p>
              <button
                type="button"
                onClick={onNavigateExpenses}
                className="px-3.5 py-2 text-xs bg-amber-500/15 hover:bg-amber-500/25 backdrop-blur-md text-amber-700 dark:text-amber-300 border border-amber-500/35 rounded-xl font-semibold transition cursor-pointer"
              >
                + {t('កត់ត្រាចំណាយប្រចាំថ្ងៃ', 'Record Daily Expense')}
              </button>
            </div>
          )}
        </div>

        {/* Chart 3: Expense Category Pie Breakdown */}
        <div className="glass-panel rounded-2xl p-4 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
              <PieChartIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ការបែងចែកចំណាយជាក់ស្តែងតាមប្រភេទ', 'Actual Spend by Category')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {t(
                  `សមាមាត្រនៃប្រភេទចំណាយសរុប (${filteredExpenses.length} ប្រតិបត្តិការ)`,
                  `Expense breakdown (${filteredExpenses.length} transactions)`
                )}
              </p>
            </div>
          </div>

          {categoryPieData.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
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
                          <div className="glass-tooltip rounded-xl p-3 text-xs space-y-1">
                            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: item.color }}
                              />
                              <span>{getCategoryLabel(item.category, languageMode)}</span>
                            </div>
                            <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200 pt-1 border-t border-slate-200 dark:border-white/[0.08]">
                              <div>{formatMoney(item.value)}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {item.percent.toFixed(1)}% · {item.count} {t('មុខ', 'items')}
                              </div>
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
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-200 truncate">
                        {getCategoryLabel(row.category, languageMode)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                      <span className="text-slate-900 dark:text-white font-semibold">{formatMoney(row.value)}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 w-9 text-right">
                        {row.percent.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('មិនមានទិន្នន័យចំណាយតាមប្រភេទទេ។', 'No category expense data.')}
            </div>
          )}
        </div>

        {/* Chart 4: Top Destination Provinces & Status Distribution */}
        <div className="glass-panel rounded-2xl p-4 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2.5 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ខេត្តគោលដៅ និងស្ថានភាពលិខិតបញ្ជា', 'Destination Provinces & Mission Status')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {t(
                  'ប្រេកង់នៃការចុះបេសកកម្មតាមរាជធានី-ខេត្ត និងដំណាក់កាលអនុម័ត',
                  'Mission frequency by province and approval stage'
                )}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Status distribution horizontal stacked visual */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('សមាមាត្រស្ថានភាពបេសកកម្ម', 'Mission Status Distribution')}
              </div>
              <div className="w-full h-3 bg-slate-900/10 dark:bg-white/10 rounded-full overflow-hidden flex">
                {statusSummary.map((st) =>
                  st.count > 0 ? (
                    <div
                      key={st.key}
                      style={{ width: `${st.percent}%`, backgroundColor: st.color }}
                      title={`${getMissionStatusLabel(st.key, languageMode)}: ${st.count}`}
                      className="h-full transition-all duration-300"
                    />
                  ) : null
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                {statusSummary.map((st) => (
                  <div
                    key={st.key}
                    className="glass-subpanel rounded-xl px-2.5 py-2 flex items-center justify-between gap-1.5 text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: st.color }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {getMissionStatusLabel(st.key, languageMode, true)}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">{st.count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Top destination provinces bars */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t('រាជធានី-ខេត្តគោលដៅកំពូល', 'Top Destination Provinces')}
              </div>
              {provinceChartData.length > 0 ? (
                <div className="w-full h-[145px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={provinceChartData}
                      layout="vertical"
                      margin={{ top: 0, right: 16, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.05)'} horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fill: isLight ? '#475569' : '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono, monospace' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="provinceLabel"
                        width={96}
                        tick={{ fill: isLight ? '#1E293B' : '#E2E8F0', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)' }}
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const item = payload[0].payload as (typeof provinceChartData)[number];
                          return (
                            <div className="glass-tooltip rounded-xl p-2.5 text-xs">
                              <div className="font-bold text-slate-900 dark:text-white">{item.provinceLabel}</div>
                              <div className="text-slate-600 dark:text-slate-300 font-mono tabular-nums mt-1">
                                {item.missions} {t('លើក', 'missions')} · {item.days} {t('ថ្ងៃសរុប', 'total days')}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="missions"
                        name={t('ចំនួនបេសកកម្ម', 'Missions')}
                        fill="#F59E0B"
                        radius={[0, 4, 4, 0]}
                        maxBarSize={16}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  {t('មិនទាន់មានទិន្នន័យខេត្តគោលដៅឡើយ។', 'No destination province data yet.')}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Master All-Data Explorer (Missions | Expenses | Team Members) */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/70 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('តារាងទិន្នន័យមេទាំងអស់', 'Master Data Explorer')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {t(
                'ផ្លាស់ប្តូរផ្ទាំងខាងស្តាំដើម្បីមើលទិន្នន័យលម្អិតនៃបេសកកម្ម ចំណាយ និងសមាជិក',
                'Switch tabs to inspect missions, expense records, and mobilized team members'
              )}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setMasterTab('missions')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                masterTab === 'missions'
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              {t('បេសកកម្ម', 'Missions')} ({filteredMissions.length})
            </button>
            <button
              type="button"
              onClick={() => setMasterTab('expenses')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                masterTab === 'expenses'
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              {t('ចំណាយប្រចាំថ្ងៃ', 'Expenses')} ({filteredExpenses.length})
            </button>
            <button
              type="button"
              onClick={() => setMasterTab('members')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                masterTab === 'members'
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              {t('សមាជិកក្រុម', 'Team')} ({allMembersRows.length})
            </button>
          </div>
        </div>

        {/* Tab 1: All Missions + Budget vs Actual */}
        {masterTab === 'missions' && (
          <>
            {/* Tablet & Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
                  <tr>
                    <th className="px-4 py-3">{t('លិខិតបញ្ជា & ស្ថាប័ន', 'Mission & Org')}</th>
                    <th className="px-4 py-3">{t('គោលដៅ & កាលវិភាគ', 'Destination & Schedule')}</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">
                      {t('សមាជិក', 'Staff')}
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      {t('ថវិកាគ្រោង', 'Planned')}
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      {t('ចំណាយជាក់ស្តែង', 'Actual')}
                    </th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">
                      {t('នៅសល់ / លើស', 'Remaining')}
                    </th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">
                      {t('ស្ថានភាព', 'Status')}
                    </th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">
                      {t('សកម្មភាព', 'Actions')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                  {analytics.missionBreakdown.length > 0 ? (
                    analytics.missionBreakdown.map((item) => (
                      <tr key={item.mission.id} className="hover:bg-white/50 dark:hover:bg-white/[0.05] transition">
                        <td className="px-4 py-3 max-w-[260px]">
                          <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 block">
                            {item.mission.code || t('គ្មានកូដ', 'No Code')}
                          </span>
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{item.mission.title}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatOrgPresetName(item.mission.organization, languageMode)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                            {formatDestinationsList(item.mission.destinations, languageMode)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            {item.mission.startDate || '...'} · {item.mission.durationDays}{' '}
                            {t('ថ្ងៃ', 'd')}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center font-mono tabular-nums">
                          {item.mission.members.length}
                          {languageMode !== 'en' ? ' នាក់' : ''}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-slate-800 dark:text-slate-200">
                          {formatMoney(item.estimatedDisplay)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatMoney(item.actualDisplay)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap font-bold ${
                            item.remainingDisplay < 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {formatMoney(item.remainingDisplay)}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <MissionStatusBadge
                            status={item.mission.status}
                            languageMode={languageMode}
                            compact
                          />
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onViewMission(item.mission.id)}
                              title={t('មើលលិខិតបញ្ជា', 'Preview Letter')}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onViewExpenseSummary(item.mission.id)}
                              title={t('សង្ខេបចំណាយ & ថវិកា', 'Expense Summary')}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                            >
                              <Receipt className="w-4 h-4" />
                            </button>
                            {onEditMission && (
                              <button
                                type="button"
                                onClick={() => onEditMission(item.mission.id)}
                                title={t('កែសម្រួល', 'Edit')}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        {t('មិនមានទិន្នន័យបេសកកម្មត្រូវនឹងតម្រងឡើយ។', 'No missions match current filters.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Phone Card Layout */}
            <div className="block md:hidden divide-y divide-slate-200 dark:divide-white/5">
              {analytics.missionBreakdown.length > 0 ? (
                analytics.missionBreakdown.map((item) => (
                  <div key={item.mission.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 block">
                          {item.mission.code || t('គ្មានកូដ', 'No Code')}
                        </span>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                          {item.mission.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {formatDestinationsList(item.mission.destinations, languageMode)} · {item.mission.durationDays}{' '}
                          {t('ថ្ងៃ', 'd')} · {item.mission.members.length} {t('នាក់', 'staff')}
                        </p>
                      </div>
                      <MissionStatusBadge
                        status={item.mission.status}
                        languageMode={languageMode}
                        compact
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 glass-subpanel rounded-xl p-2.5 font-mono tabular-nums text-[11px]">
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans block">
                          {t('ថវិកាគ្រោង', 'Planned')}
                        </span>
                        <span className="text-slate-900 dark:text-white font-semibold">
                          {formatMoney(item.estimatedDisplay)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans block">
                          {t('ចំណាយជាក់ស្តែង', 'Actual')}
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatMoney(item.actualDisplay)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans block">
                          {t('នៅសល់', 'Remaining')}
                        </span>
                        <span
                          className={`font-bold ${
                            item.remainingDisplay < 0 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {formatMoney(item.remainingDisplay)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onViewMission(item.mission.id)}
                        className="px-3 py-1.5 text-xs glass-subpanel text-slate-800 dark:text-slate-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        {t('លិខិតបញ្ជា', 'Letter')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewExpenseSummary(item.mission.id)}
                        className="px-3 py-1.5 text-xs bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-400/35 rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        {t('សង្ខេបថវិកា', 'Budget Summary')}
                      </button>
                      {onEditMission && (
                        <button
                          type="button"
                          onClick={() => onEditMission(item.mission.id)}
                          className="px-3 py-1.5 text-xs glass-subpanel text-sky-700 dark:text-sky-400 rounded-xl flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {t('កែ', 'Edit')}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  {t('មិនមានទិន្នន័យបេសកកម្មត្រូវនឹងតម្រងឡើយ។', 'No missions match current filters.')}
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab 2: All Daily Expenses */}
        {masterTab === 'expenses' && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">{t('កាលបរិច្ឆេទ', 'Date')}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{t('ប្រភេទ', 'Category')}</th>
                    <th className="px-4 py-3">{t('បរិយាយ & វិក្កយបត្រ', 'Description & Receipt')}</th>
                    <th className="px-4 py-3">{t('បេសកកម្មពាក់ព័ន្ធ', 'Linked Mission')}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{t('វិធីទូទាត់', 'Payment')}</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">{t('ទឹកប្រាក់', 'Amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                  {filteredExpenses.length > 0 ? (
                    filteredExpenses.map((exp) => {
                      const linked = exp.missionId ? missionMap.get(exp.missionId) : undefined;
                      return (
                        <tr key={exp.id} className="hover:bg-white/50 dark:hover:bg-white/[0.05] transition">
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            <span>{exp.date}</span>
                            {exp.time && (
                              <span className="ml-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                                {exp.time}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            {getCategoryLabel(exp.category, languageMode)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-white">{exp.description}</div>
                            {exp.receiptNote && (
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                {exp.receiptNote}
                              </div>
                            )}
                            {exp.isSplit && (
                              <div className="text-[11px] text-sky-600 dark:text-sky-300 mt-0.5">
                                {t('ចែក', 'Split')}{' '}
                                {Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)}{' '}
                                {t('នាក់', 'ppl')}
                                {exp.splitWith && exp.splitWith.length > 0
                                  ? ` · ${exp.splitWith.join(', ')}`
                                  : ''}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 max-w-[220px]">
                            {linked ? (
                              <button
                                type="button"
                                onClick={() => onViewExpenseSummary(linked.id)}
                                className="text-left text-sky-600 dark:text-sky-400 hover:text-sky-500 dark:hover:text-sky-300 underline-offset-2 hover:underline truncate block max-w-full cursor-pointer"
                              >
                                {linked.code || linked.title}
                              </button>
                            ) : (
                              <span className="text-slate-500">{t('ចំណាយទូទៅ', 'General Expense')}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {getPaymentMethodLabel(exp.paymentMethod, languageMode)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                              exp.currency === 'រៀល' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {exp.currency === 'រៀល'
                              ? `${exp.amount.toLocaleString()} ៛`
                              : `$${exp.amount.toLocaleString()}`}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {t('មិនមានកំណត់ត្រាចំណាយត្រូវនឹងតម្រងឡើយ។', 'No expense records match current filters.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="block md:hidden divide-y divide-slate-200 dark:divide-white/5">
              {filteredExpenses.length > 0 ? (
                filteredExpenses.map((exp) => {
                  const linked = exp.missionId ? missionMap.get(exp.missionId) : undefined;
                  return (
                    <div key={exp.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">{exp.description}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-1.5">
                            <span className="font-mono tabular-nums">
                              {exp.date}
                              {exp.time ? ` ${exp.time}` : ''}
                            </span>
                            <span>·</span>
                            <span className="text-amber-600 dark:text-amber-400">
                              {getCategoryLabel(exp.category, languageMode)}
                            </span>
                            <span>·</span>
                            <span>{getPaymentMethodLabel(exp.paymentMethod, languageMode)}</span>
                          </div>
                          {exp.isSplit && (
                            <div className="text-[11px] text-sky-600 dark:text-sky-300 mt-0.5">
                              {t('ចែក', 'Split')}{' '}
                              {Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)}{' '}
                              {t('នាក់', 'ppl')}
                              {exp.splitWith && exp.splitWith.length > 0
                                ? ` · ${exp.splitWith.join(', ')}`
                                : ''}
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-xs font-bold font-mono tabular-nums shrink-0 ${
                            exp.currency === 'រៀល' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {exp.currency === 'រៀល'
                            ? `${exp.amount.toLocaleString()} ៛`
                            : `$${exp.amount.toLocaleString()}`}
                        </span>
                      </div>
                      {linked && (
                        <button
                          type="button"
                          onClick={() => onViewExpenseSummary(linked.id)}
                          className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline truncate block max-w-full cursor-pointer"
                        >
                          {t('បេសកកម្ម៖', 'Mission:')} {linked.code || linked.title}
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  {t('មិនមានកំណត់ត្រាចំណាយត្រូវនឹងតម្រងឡើយ។', 'No expense records match current filters.')}
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab 3: All Mobilized Team Members */}
        {masterTab === 'members' && (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
                  <tr>
                    <th className="px-4 py-3">{t('គោត្តនាម-នាម', 'Full Name')}</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">{t('ភេទ', 'Gender')}</th>
                    <th className="px-4 py-3">{t('មុខតំណែង & អង្គភាព', 'Position & Dept')}</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">{t('តួនាទី', 'Role')}</th>
                    <th className="px-4 py-3">{t('បេសកកម្មចុះបំពេញ', 'Assigned Mission')}</th>
                    <th className="px-4 py-3 whitespace-nowrap">{t('កាលវិភាគ', 'Schedule')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                  {allMembersRows.length > 0 ? (
                    allMembersRows.map(({ rowKey, member, mission }) => (
                      <tr key={rowKey} className="hover:bg-white/50 dark:hover:bg-white/[0.05] transition">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {member.name}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          {getGenderLabel(member.gender, languageMode)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-800 dark:text-slate-200">{member.position}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{member.department}</div>
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-lg glass-subpanel text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            {getMemberRoleLabel(member.role, languageMode)}
                          </span>
                        </td>
                        <td className="px-4 py-3 max-w-[240px]">
                          <button
                            type="button"
                            onClick={() => onViewMission(mission.id)}
                            className="text-left text-sky-600 dark:text-sky-400 hover:underline truncate block max-w-full cursor-pointer"
                          >
                            {mission.code ? `${mission.code} · ` : ''}
                            {mission.title}
                          </button>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatDestinationsList(mission.destinations, languageMode)}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {mission.startDate || '...'} ({mission.durationDays} {t('ថ្ងៃ', 'd')})
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {t('មិនមានទិន្នន័យសមាជិកក្រុមការងារឡើយ។', 'No team member records yet.')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="block md:hidden divide-y divide-slate-200 dark:divide-white/5">
              {allMembersRows.length > 0 ? (
                allMembersRows.map(({ rowKey, member, mission }) => (
                  <div key={rowKey} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {member.name} ({getGenderLabel(member.gender, languageMode)})
                      </span>
                      <span className="px-2 py-0.5 rounded-lg glass-subpanel text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        {getMemberRoleLabel(member.role, languageMode)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {member.position} · {member.department}
                    </p>
                    <button
                      type="button"
                      onClick={() => onViewMission(mission.id)}
                      className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline truncate block max-w-full cursor-pointer"
                    >
                      {mission.code || mission.title} ·{' '}
                      {formatDestinationsList(mission.destinations, languageMode)}
                    </button>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  {t('មិនមានទិន្នន័យសមាជិកក្រុមការងារឡើយ។', 'No team member records yet.')}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
