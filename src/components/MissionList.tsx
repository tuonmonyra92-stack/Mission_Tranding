/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { MissionOrder, DailyExpense, CAMBODIA_PROVINCES, MissionStatus } from '../types';
import {
  Search,
  Eye,
  Edit3,
  Copy,
  Trash2,
  Calendar,
  MapPin,
  Users,
  DollarSign,
  Receipt,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';
import { exportFullWorkbookToExcel } from '../utils/excelExport';
import { formatDestinationsWithDistricts } from '../data/cambodiaDistricts';
import {
  formatOrgPresetName,
  formatProvinceName,
  LanguageMode,
  tr,
} from '../utils/i18n';
import MissionStatusBadge from './MissionStatusBadge';
import MissionApprovalStepper from './MissionApprovalStepper';
import MissionBudgetProgress from './MissionBudgetProgress';
import { computeMissionBudgetMetrics } from '../utils/budgetMetrics';

interface MissionListProps {
  missions: MissionOrder[];
  dailyExpenses?: DailyExpense[];
  exchangeRate?: number;
  warningThresholdPercent?: number;
  languageMode?: LanguageMode;
  onView: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdateStatus?: (id: string, status: MissionOrder['status']) => void;
  onViewExpenseSummary?: (id: string) => void;
  onViewPrintableSummary?: (id: string) => void;
}

const STATUS_TABS: { key: 'All' | MissionStatus; km: string; en: string }[] = [
  { key: 'All', km: 'ទាំងអស់', en: 'All' },
  { key: 'draft', km: 'សេចក្តីព្រាង', en: 'Draft' },
  { key: 'pending', km: 'រង់ចាំពិនិត្យ', en: 'Pending' },
  { key: 'approved', km: 'បានអនុម័ត', en: 'Approved' },
  { key: 'ongoing', km: 'កំពុងដំណើរការ', en: 'Ongoing' },
  { key: 'completed', km: 'បានបញ្ចប់', en: 'Completed' },
];

export default function MissionList({
  missions,
  dailyExpenses = [],
  exchangeRate = 4000,
  warningThresholdPercent = 80,
  languageMode = 'bilingual',
  onView,
  onEdit,
  onDuplicate,
  onDelete,
  onUpdateStatus,
  onViewExpenseSummary,
  onViewPrintableSummary,
}: MissionListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | MissionStatus>('All');
  const [provinceFilter, setProvinceFilter] = useState<string>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const t = (kh: string, en: string) => tr(languageMode, kh, en);

  const filteredMissions = missions.filter((m) => {
    const matchesSearch =
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.objective.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.members.some((mem) => mem.name.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'All' || m.status === statusFilter;
    const matchesProvince = provinceFilter === 'All' || m.destinations.includes(provinceFilter);

    return matchesSearch && matchesStatus && matchesProvince;
  });

  const formatDurationNum = (num: number): string => {
    if (languageMode === 'en') return String(num);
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

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Search and Filters Header */}
      <section className="glass-panel rounded-2xl p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-white/[0.12]">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t('បញ្ជីលិខិតបញ្ជាបេសកកម្ម', 'Mission Orders')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t(
                'ស្វែងរក កែសម្រួល បោះពុម្ព ឬនាំចេញជា Excel',
                'Search, edit, print or export official mission orders'
              )}
            </p>
          </div>
          <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {filteredMissions.length} / {missions.length} {t('កំណត់ត្រា', 'records')}
            </span>
            <button
              type="button"
              onClick={() =>
                exportFullWorkbookToExcel(filteredMissions, dailyExpenses, exchangeRate, languageMode)
              }
              className="px-3.5 py-2 min-h-[40px] sm:min-h-0 glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{t('នាំចេញ Excel', 'Export Excel')}</span>
            </button>
          </div>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl overflow-x-auto scrollbar-none">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-semibold shadow-[0_2px_8px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/[0.06]'
              }`}
            >
              {t(tab.km, tab.en)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-7 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none z-10" />
            <input
              type="text"
              placeholder={t(
                'ស្វែងរកតាមចំណងជើង លេខកូដ ឈ្មោះបុគ្គលិក...',
                'Search by title, code, objective or staff name...'
              )}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition"
            />
          </div>

          <div className="md:col-span-5 relative">
            <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none z-10" />
            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition"
            >
              <option value="All" className="bg-white dark:bg-[#12151E] text-slate-900 dark:text-slate-200">
                {t('គ្រប់ខេត្តគោលដៅ', 'All Provinces')}
              </option>
              {CAMBODIA_PROVINCES.map((p) => (
                <option key={p.nameEn} value={p.nameKh} className="bg-white dark:bg-[#12151E] text-slate-900 dark:text-slate-200">
                  {formatProvinceName(p.nameKh, languageMode, true)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* High-Density Mission Ledger */}
      <section className="glass-panel rounded-2xl overflow-hidden">
        {/* Desktop & Tablet Data Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
            <thead className="bg-white/45 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/[0.12] text-slate-600 dark:text-slate-300 font-semibold">
              <tr>
                <th className="px-4 py-3 text-center w-12">{t('ល.រ', '#')}</th>
                <th className="px-4 py-3">{t('ព័ត៌មានលិខិត', 'Mission Order')}</th>
                <th className="px-4 py-3">{t('គោលដៅ', 'Destination')}</th>
                <th className="px-4 py-3 text-center whitespace-nowrap">
                  {t('រយៈពេល', 'Duration')}
                </th>
                <th className="px-4 py-3 text-center whitespace-nowrap">
                  {t('សមាជិក', 'Team')}
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('ថវិកាគ្រោង', 'Planned Budget')}
                </th>
                <th className="px-4 py-3 whitespace-nowrap">{t('ស្ថានភាព', 'Status')}</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  {t('សកម្មភាព', 'Actions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
              {filteredMissions.length > 0 ? (
                filteredMissions.map((mission, index) => {
                  const isConfirming = confirmDeleteId === mission.id;
                  return (
                    <tr key={mission.id} className="hover:bg-white/50 dark:hover:bg-white/[0.06] transition">
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-500">
                        {formatDurationNum(index + 1)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-0.5 max-w-xs">
                          <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                            {mission.code || t('គ្មានកូដ', 'No Code')}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {mission.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatOrgPresetName(mission.organization, languageMode)} ·{' '}
                            {formatOrgPresetName(mission.subOrganization, languageMode)}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        <span
                          className="truncate block max-w-[180px]"
                          title={formatDestinationsWithDistricts(
                            mission.destinations,
                            mission.destinationDistricts,
                            languageMode
                          )}
                        >
                          {formatDestinationsWithDistricts(
                            mission.destinations,
                            mission.destinationDistricts,
                            languageMode
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatDurationNum(mission.durationDays)} {t('ថ្ងៃ', 'days')}
                      </td>
                      <td className="px-4 py-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDurationNum(mission.members?.length || 0)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="space-y-1.5 flex flex-col items-end">
                          <div>
                            {mission.totalBudgetRiels > 0 && (
                              <div className="text-slate-900 dark:text-slate-200 font-semibold">
                                {mission.totalBudgetRiels.toLocaleString()} ៛
                              </div>
                            )}
                            {mission.totalBudgetDollars > 0 && (
                              <div className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                ${mission.totalBudgetDollars.toLocaleString()}
                              </div>
                            )}
                            {mission.totalBudgetRiels === 0 && mission.totalBudgetDollars === 0 && (
                              <span className="text-slate-400 dark:text-slate-500">—</span>
                            )}
                          </div>
                          <MissionBudgetProgress
                            metrics={computeMissionBudgetMetrics(
                              mission,
                              dailyExpenses,
                              exchangeRate,
                              0,
                              null,
                              warningThresholdPercent
                            )}
                            currency={mission.totalBudgetDollars > 0 && mission.totalBudgetRiels === 0 ? 'ដុល្លារ' : 'រៀល'}
                            exchangeRate={exchangeRate}
                            languageMode={languageMode}
                            variant="compact"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="space-y-1.5">
                          <MissionStatusBadge
                            status={mission.status}
                            languageMode={languageMode}
                          />
                          {onUpdateStatus && (
                            <MissionApprovalStepper
                              status={mission.status}
                              approvalHistory={mission.approvalHistory}
                              languageMode={languageMode}
                              variant="compact"
                              onChangeStatus={(nextStatus) => onUpdateStatus(mission.id, nextStatus)}
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDelete(mission.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold bg-red-600 hover:bg-red-500 text-white rounded-md cursor-pointer"
                            >
                              {t('លុប', 'Delete')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[11px] font-medium bg-slate-100 dark:bg-[#191D29] text-slate-700 dark:text-slate-300 rounded-md border border-slate-200 dark:border-white/10 cursor-pointer"
                            >
                              {t('ទេ', 'Cancel')}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onView(mission.id)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-md transition cursor-pointer"
                              title={t('មើលលិខិត', 'Preview Letter')}
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            {onViewExpenseSummary && (
                              <button
                                type="button"
                                onClick={() => onViewExpenseSummary(mission.id)}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-md transition cursor-pointer"
                                title={t('សង្ខេបថវិកា', 'Expense Summary')}
                              >
                                <Receipt className="w-4 h-4" />
                              </button>
                            )}

                            {onViewPrintableSummary && (
                              <button
                                type="button"
                                onClick={() => onViewPrintableSummary(mission.id)}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-md transition cursor-pointer"
                                title={t('ទំព័រសង្ខេបបោះពុម្ព (គម្លាតថវិកា)', 'Printable Variance Summary')}
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onEdit(mission.id)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-md transition cursor-pointer"
                              title={t('កែប្រែ', 'Edit')}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => onDuplicate(mission.id)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-md transition cursor-pointer"
                              title={t('ចម្លង', 'Duplicate')}
                            >
                              <Copy className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(mission.id)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-md transition cursor-pointer"
                              title={t('លុប', 'Delete')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-500">
                    {t(
                      'មិនមានលិខិតបញ្ជាបេសកកម្មត្រូវនឹងការស្វែងរកឡើយ។',
                      'No matching mission orders found.'
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card List */}
        <div className="block md:hidden divide-y divide-slate-200/70 dark:divide-white/[0.08]">
          {filteredMissions.length > 0 ? (
            filteredMissions.map((mission) => {
              const isConfirming = confirmDeleteId === mission.id;
              return (
                <div key={mission.id} className="p-3.5 sm:p-4 space-y-3">
                  <div className="flex justify-between items-start gap-2.5">
                    <div className="space-y-0.5 min-w-0">
                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 block font-mono">
                        {mission.code || t('គ្មានកូដ', 'No Code')}
                      </span>
                      <h4 className="font-semibold text-slate-900 dark:text-slate-100 text-[13px] leading-snug">{mission.title}</h4>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                        {formatOrgPresetName(mission.organization, languageMode)}
                      </span>
                    </div>
                    <div className="shrink-0">
                      <MissionStatusBadge
                        status={mission.status}
                        languageMode={languageMode}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px] text-slate-600 dark:text-slate-300 pt-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                      <span className="truncate">
                        {formatDestinationsWithDistricts(
                          mission.destinations,
                          mission.destinationDistricts,
                          languageMode
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-end font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                      <span>
                        {formatDurationNum(mission.durationDays)} {t('ថ្ងៃ', 'days')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono tabular-nums">
                      <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                      <span>
                        {formatDurationNum(mission.members?.length || 0)} {t('នាក់', 'staff')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 justify-end font-mono tabular-nums font-semibold">
                      <DollarSign className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                      <span>
                        {mission.totalBudgetDollars > 0
                          ? `$${mission.totalBudgetDollars.toLocaleString()}`
                          : `${mission.totalBudgetRiels.toLocaleString()} ៛`}
                      </span>
                    </div>
                  </div>

                  <MissionBudgetProgress
                    metrics={computeMissionBudgetMetrics(
                      mission,
                      dailyExpenses,
                      exchangeRate,
                      0,
                      null,
                      warningThresholdPercent
                    )}
                    currency={mission.totalBudgetDollars > 0 && mission.totalBudgetRiels === 0 ? 'ដុល្លារ' : 'រៀល'}
                    exchangeRate={exchangeRate}
                    languageMode={languageMode}
                    variant="compact"
                  />

                  {onUpdateStatus && (
                    <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                      <MissionApprovalStepper
                        status={mission.status}
                        approvalHistory={mission.approvalHistory}
                        languageMode={languageMode}
                        variant="compact"
                        onChangeStatus={(nextStatus) => onUpdateStatus(mission.id, nextStatus)}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-end gap-2 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => onView(mission.id)}
                      className="px-3 py-2 min-h-[38px] text-slate-700 dark:text-slate-200 glass-subpanel rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      {t('មើលលិខិត', 'View')}
                    </button>

                    {onViewExpenseSummary && (
                      <button
                        type="button"
                        onClick={() => onViewExpenseSummary(mission.id)}
                        className="px-3 py-2 min-h-[38px] text-slate-700 dark:text-slate-200 glass-subpanel rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        {t('ថវិកា', 'Budget')}
                      </button>
                    )}

                    {onViewPrintableSummary && (
                      <button
                        type="button"
                        onClick={() => onViewPrintableSummary(mission.id)}
                        className="px-3 py-2 min-h-[38px] text-slate-700 dark:text-slate-200 glass-subpanel rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        {t('សង្ខេបបោះពុម្ព', 'Print')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEdit(mission.id)}
                      className="px-3 py-2 min-h-[38px] text-slate-700 dark:text-slate-200 glass-subpanel rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      {t('កែប្រែ', 'Edit')}
                    </button>

                    {isConfirming ? (
                      <div className="col-span-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(mission.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-3 py-2 min-h-[38px] bg-red-600 text-white rounded-xl text-xs font-semibold cursor-pointer"
                        >
                          {t('បញ្ជាក់លុប', 'Confirm Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-2 min-h-[38px] glass-subpanel text-slate-700 dark:text-slate-300 rounded-xl text-xs cursor-pointer"
                        >
                          {t('បោះបង់', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(mission.id)}
                        className="col-span-2 sm:col-span-1 px-3 py-2 min-h-[38px] text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 glass-subpanel rounded-xl flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t('លុប', 'Delete')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-8 text-center text-slate-500 text-xs">
              {t(
                'មិនមានលិខិតបញ្ជាបេសកកម្មត្រូវនឹងការស្វែងរកឡើយ។',
                'No matching mission orders found.'
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
