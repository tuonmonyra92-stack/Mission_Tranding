/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { DailyExpense, MissionOrder } from '../types';
import { getExpensePersonShare, hasCustomSplitAmounts } from './pdfExport';
import { formatDestinationsWithDistricts } from '../data/cambodiaDistricts';
import {
  formatDistrictName,
  formatOrgPresetName,
  formatProvinceName,
  getBudgetCategoryLabel,
  getCategoryLabel,
  getCurrencyShortLabel,
  getGenderLabel,
  getLocationPresetLabel,
  getMemberRoleLabel,
  getMissionStatusLabel,
  getPaymentMethodLabel,
  LanguageMode,
} from './i18n';

const todayStamp = () => new Date().toISOString().slice(0, 10);

const setColWidths = (ws: XLSX.WorkSheet, widths: number[]) => {
  ws['!cols'] = widths.map((wch) => ({ wch }));
};

function colLabel(lang: LanguageMode, km: string, en: string): string {
  if (lang === 'km') return km;
  if (lang === 'en') return en;
  return `${km} / ${en}`;
}

export function exportFullWorkbookToExcel(
  missions: MissionOrder[],
  dailyExpenses: DailyExpense[],
  exchangeRate: number = 4000,
  languageMode: LanguageMode = 'bilingual'
): void {
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const wb = XLSX.utils.book_new();
  const c = (km: string, en: string) => colLabel(languageMode, km, en);

  // Sheet 1: Missions Summary
  const missionRows = missions.map((m, idx) => {
    const linked = dailyExpenses.filter((e) => e.missionId === m.id);
    const actRiels = linked
      .filter((e) => e.currency === 'រៀល')
      .reduce((s, e) => s + e.amount, 0);
    const actDollars = linked
      .filter((e) => e.currency === 'ដុល្លារ')
      .reduce((s, e) => s + e.amount, 0);

    const plannedEquiv = (m.totalBudgetRiels || 0) + (m.totalBudgetDollars || 0) * safeRate;
    const actualEquiv = actRiels + actDollars * safeRate;
    const remainingEquiv = plannedEquiv - actualEquiv;

    return {
      [c('ល.រ', 'No')]: idx + 1,
      [c('លេខលិខិត', 'Code')]: m.code || '',
      [c('ឈ្មោះបេសកកម្ម', 'Mission Title')]: m.title,
      [c('ស្ថាប័ន', 'Organization')]: formatOrgPresetName(m.organization, languageMode),
      [c('អង្គភាព', 'Department')]: formatOrgPresetName(m.subOrganization, languageMode),
      [c('គោលដៅ', 'Destinations')]: formatDestinationsWithDistricts(
        m.destinations || [],
        m.destinationDistricts,
        languageMode
      ),
      [c('ថ្ងៃចាប់ផ្តើម', 'Start Date')]: m.startDate || '',
      [c('ថ្ងៃបញ្ចប់', 'End Date')]: m.endDate || '',
      [c('រយៈពេល(ថ្ងៃ)', 'Days')]: m.durationDays || 0,
      [c('សមាជិក(នាក់)', 'Members')]: m.members?.length || 0,
      [c('ស្ថានភាព', 'Status')]: getMissionStatusLabel(m.status, languageMode),
      [c('ថវិកាគ្រោង (រៀល)', 'Planned KHR')]: m.totalBudgetRiels || 0,
      [c('ថវិកាគ្រោង ($)', 'Planned USD')]: m.totalBudgetDollars || 0,
      [c('ចំណាយជាក់ស្តែង (រៀល)', 'Actual KHR')]: actRiels,
      [c('ចំណាយជាក់ស្តែង ($)', 'Actual USD')]: actDollars,
      [c('សមមូលនៅសល់ (រៀល)', 'Remaining Equiv KHR')]: Math.round(remainingEquiv),
    };
  });

  const wsMissions = XLSX.utils.json_to_sheet(
    missionRows.length > 0
      ? missionRows
      : [{ [c('ព័ត៌មាន', 'Info')]: c('មិនមានទិន្នន័យបេសកកម្ម', 'No mission records') }]
  );
  setColWidths(wsMissions, [8, 18, 36, 28, 24, 24, 14, 14, 14, 14, 22, 18, 18, 18, 18, 22]);
  XLSX.utils.book_append_sheet(wb, wsMissions, 'Missions Summary');

  // Sheet 2: Daily Expenses
  const expenseRows = dailyExpenses.map((e, idx) => {
    const linked = e.missionId ? missionMap.get(e.missionId) : undefined;
    const effCount = e.isSplit ? Math.max(2, e.splitCount || 0, e.splitWith?.length || 0) : 1;
    const customSplit = hasCustomSplitAmounts(e);
    const perPerson = e.isSplit
      ? customSplit
        ? c('តាមម្នាក់ៗ', 'Custom')
        : Number((e.amount / effCount).toFixed(2))
      : e.amount;
    const splitWithDisplay =
      e.isSplit && e.splitWith?.length
        ? customSplit
          ? e.splitWith.map((n) => `${n} (${getExpensePersonShare(e, n)})`).join(', ')
          : e.splitWith.join(', ')
        : '';
    return {
      [c('ល.រ', 'No')]: idx + 1,
      [c('កាលបរិច្ឆេទ', 'Date')]: e.date,
      [c('ម៉ោង', 'Time')]: e.time || '',
      [c('ប្រភេទ', 'Category')]: getCategoryLabel(e.category, languageMode),
      [c('បរិយាយ', 'Description')]: e.description,
      [c('ទឹកប្រាក់', 'Amount')]: e.amount,
      [c('រូបិយប័ណ្ណ', 'Currency')]: getCurrencyShortLabel(e.currency, languageMode),
      [c('វិធីទូទាត់', 'Payment Method')]: getPaymentMethodLabel(e.paymentMethod, languageMode),
      [c('បេសកកម្ម', 'Linked Mission')]: linked
        ? `${linked.code ? linked.code + ' - ' : ''}${linked.title}`
        : c('ចំណាយទូទៅ', 'General'),
      [c('ខេត្ត-រាជធានី', 'Province')]: e.province ? formatProvinceName(e.province, languageMode) : '',
      [c('ក្រុង-ស្រុក-ខណ្ឌ', 'District')]:
        e.province && e.district
          ? formatDistrictName(e.province, e.district, languageMode)
          : e.district || '',
      [c('ទីតាំង', 'Location')]: e.location ? getLocationPresetLabel(e.location, languageMode) : '',
      [c('វិក្កយបត្រ', 'Receipt Note')]: e.receiptNote || '',
      [c('ចែកគ្នា', 'Split')]: e.isSplit ? c('បាទ/ចាស', 'Yes') : c('ទេ', 'No'),
      [c('ចំនួនមនុស្ស', 'Split Count')]: e.isSplit ? effCount : 1,
      [c('ឈ្មោះគិតជាមួយ', 'Split With')]: splitWithDisplay,
      [c('អ្នកចេញមុន', 'Paid By')]: e.paidBy || '',
      [c('ចំណែកម្នាក់', 'Per Person')]: perPerson,
      [c('ស្ថានភាពទូទាត់', 'Payback Status')]: !e.isSplit
        ? ''
        : e.isSettled
        ? c('ទូទាត់រួច', 'Cleared')
        : c('រង់ចាំទូទាត់', 'Pending'),
    };
  });

  const wsExpenses = XLSX.utils.json_to_sheet(
    expenseRows.length > 0
      ? expenseRows
      : [{ [c('ព័ត៌មាន', 'Info')]: c('មិនមានទិន្នន័យចំណាយ', 'No expense records') }]
  );
  setColWidths(wsExpenses, [8, 14, 10, 18, 38, 14, 14, 18, 34, 18, 22, 22, 20, 10, 14, 30, 18, 16, 18]);
  XLSX.utils.book_append_sheet(wb, wsExpenses, 'Daily Expenses');

  // Sheet 3: Team Members
  const memberRows: Record<string, string | number>[] = [];
  missions.forEach((m) => {
    (m.members || []).forEach((mem) => {
      memberRows.push({
        [c('លេខលិខិត', 'Mission Code')]: m.code || '',
        [c('បេសកកម្ម', 'Mission')]: m.title,
        [c('ឈ្មោះ', 'Full Name')]: mem.name,
        [c('ភេទ', 'Gender')]: getGenderLabel(mem.gender, languageMode),
        [c('មុខតំណែង', 'Position')]: mem.position,
        [c('អង្គភាព', 'Department')]: mem.department,
        [c('តួនាទី', 'Mission Role')]: getMemberRoleLabel(mem.role, languageMode),
      });
    });
  });

  const wsMembers = XLSX.utils.json_to_sheet(
    memberRows.length > 0
      ? memberRows
      : [{ [c('ព័ត៌មាន', 'Info')]: c('មិនមានទិន្នន័យសមាជិក', 'No team members') }]
  );
  setColWidths(wsMembers, [18, 34, 22, 10, 26, 26, 18]);
  XLSX.utils.book_append_sheet(wb, wsMembers, 'Team Members');

  // Sheet 4: Planned Budget Items
  const budgetRows: Record<string, string | number>[] = [];
  missions.forEach((m) => {
    (m.budgetItems || []).forEach((item) => {
      budgetRows.push({
        [c('លេខលិខិត', 'Mission Code')]: m.code || '',
        [c('បេសកកម្ម', 'Mission')]: m.title,
        [c('ប្រភេទ', 'Category')]: getBudgetCategoryLabel(item.category, languageMode),
        [c('បរិយាយ', 'Description')]: item.description,
        [c('ចំនួន', 'Quantity')]: item.quantity,
        [c('តម្លៃរាយ', 'Unit Price')]: item.unitPrice,
        [c('រូបិយប័ណ្ណ', 'Currency')]: getCurrencyShortLabel(item.currency, languageMode),
        [c('សរុប', 'Total')]: item.total,
      });
    });
  });

  const wsBudgets = XLSX.utils.json_to_sheet(
    budgetRows.length > 0
      ? budgetRows
      : [{ [c('ព័ត៌មាន', 'Info')]: c('មិនមានទិន្នន័យថវិកាគ្រោង', 'No planned budget items') }]
  );
  setColWidths(wsBudgets, [18, 34, 20, 34, 12, 14, 14, 16]);
  XLSX.utils.book_append_sheet(wb, wsBudgets, 'Planned Budget');

  XLSX.writeFile(wb, `mission-report-${todayStamp()}.xlsx`);
}

export function exportExpensesOnlyToExcel(
  expenses: DailyExpense[],
  missions: MissionOrder[],
  languageMode: LanguageMode = 'bilingual'
): void {
  const missionMap = new Map(missions.map((m) => [m.id, m]));
  const wb = XLSX.utils.book_new();
  const c = (km: string, en: string) => colLabel(languageMode, km, en);

  const rows = expenses.map((e, idx) => {
    const linked = e.missionId ? missionMap.get(e.missionId) : undefined;
    const effCount = e.isSplit ? Math.max(2, e.splitCount || 0, e.splitWith?.length || 0) : 1;
    const customSplit = hasCustomSplitAmounts(e);
    const perPerson = e.isSplit
      ? customSplit
        ? c('តាមម្នាក់ៗ', 'Custom')
        : Number((e.amount / effCount).toFixed(2))
      : e.amount;
    const splitWithDisplay =
      e.isSplit && e.splitWith?.length
        ? customSplit
          ? e.splitWith.map((n) => `${n} (${getExpensePersonShare(e, n)})`).join(', ')
          : e.splitWith.join(', ')
        : '';
    return {
      [c('ល.រ', 'No')]: idx + 1,
      [c('កាលបរិច្ឆេទ', 'Date')]: e.date,
      [c('ម៉ោង', 'Time')]: e.time || '',
      [c('ប្រភេទ', 'Category')]: getCategoryLabel(e.category, languageMode),
      [c('បរិយាយ', 'Description')]: e.description,
      [c('ទឹកប្រាក់', 'Amount')]: e.amount,
      [c('រូបិយប័ណ្ណ', 'Currency')]: getCurrencyShortLabel(e.currency, languageMode),
      [c('វិធីទូទាត់', 'Payment Method')]: getPaymentMethodLabel(e.paymentMethod, languageMode),
      [c('បេសកកម្ម', 'Linked Mission')]: linked
        ? `${linked.code ? linked.code + ' - ' : ''}${linked.title}`
        : c('ចំណាយទូទៅ', 'General'),
      [c('ខេត្ត-រាជធានី', 'Province')]: e.province ? formatProvinceName(e.province, languageMode) : '',
      [c('ក្រុង-ស្រុក-ខណ្ឌ', 'District')]:
        e.province && e.district
          ? formatDistrictName(e.province, e.district, languageMode)
          : e.district || '',
      [c('ទីតាំង', 'Location')]: e.location ? getLocationPresetLabel(e.location, languageMode) : '',
      [c('វិក្កយបត្រ', 'Receipt Note')]: e.receiptNote || '',
      [c('ចែកគ្នា', 'Split')]: e.isSplit ? c('បាទ/ចាស', 'Yes') : c('ទេ', 'No'),
      [c('ចំនួនមនុស្ស', 'Split Count')]: e.isSplit ? effCount : 1,
      [c('ឈ្មោះគិតជាមួយ', 'Split With')]: splitWithDisplay,
      [c('អ្នកចេញមុន', 'Paid By')]: e.paidBy || '',
      [c('ចំណែកម្នាក់', 'Per Person')]: perPerson,
      [c('ស្ថានភាពទូទាត់', 'Payback Status')]: !e.isSplit
        ? ''
        : e.isSettled
        ? c('ទូទាត់រួច', 'Cleared')
        : c('រង់ចាំទូទាត់', 'Pending'),
    };
  });

  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ [c('ព័ត៌មាន', 'Info')]: c('មិនមានទិន្នន័យចំណាយ', 'No expense records') }]
  );
  setColWidths(ws, [8, 14, 10, 18, 38, 14, 14, 18, 34, 18, 22, 22, 20, 10, 14, 30, 18, 16, 18]);
  XLSX.utils.book_append_sheet(wb, ws, 'Daily Expenses');
  XLSX.writeFile(wb, `daily-expenses-${todayStamp()}.xlsx`);
}

export function exportSingleMissionToExcel(
  mission: MissionOrder,
  missionExpenses: DailyExpense[],
  exchangeRate: number = 4000,
  languageMode: LanguageMode = 'bilingual'
): void {
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const wb = XLSX.utils.book_new();
  const c = (km: string, en: string) => colLabel(languageMode, km, en);

  const actRiels = missionExpenses
    .filter((e) => e.currency === 'រៀល')
    .reduce((s, e) => s + e.amount, 0);
  const actDollars = missionExpenses
    .filter((e) => e.currency === 'ដុល្លារ')
    .reduce((s, e) => s + e.amount, 0);
  const plannedEquiv = (mission.totalBudgetRiels || 0) + (mission.totalBudgetDollars || 0) * safeRate;
  const actualEquiv = actRiels + actDollars * safeRate;

  const fieldCol = c('ចំណងជើង', 'Field');
  const valCol = c('តម្លៃ', 'Value');

  const summarySheet = XLSX.utils.json_to_sheet([
    { [fieldCol]: c('លេខលិខិត', 'Mission Code'), [valCol]: mission.code },
    { [fieldCol]: c('ឈ្មោះបេសកកម្ម', 'Title'), [valCol]: mission.title },
    {
      [fieldCol]: c('ស្ថាប័ន', 'Organization'),
      [valCol]: formatOrgPresetName(mission.organization, languageMode),
    },
    {
      [fieldCol]: c('គោលដៅ', 'Destinations'),
      [valCol]: formatDestinationsWithDistricts(
        mission.destinations || [],
        mission.destinationDistricts,
        languageMode
      ),
    },
    {
      [fieldCol]: c('កាលវិភាគ', 'Schedule'),
      [valCol]: `${mission.startDate} → ${mission.endDate} (${mission.durationDays} ${c('ថ្ងៃ', 'days')})`,
    },
    { [fieldCol]: c('ថវិកាគ្រោង (រៀល)', 'Planned KHR'), [valCol]: mission.totalBudgetRiels || 0 },
    { [fieldCol]: c('ថវិកាគ្រោង ($)', 'Planned USD'), [valCol]: mission.totalBudgetDollars || 0 },
    { [fieldCol]: c('ចំណាយជាក់ស្តែង (រៀល)', 'Actual KHR'), [valCol]: actRiels },
    { [fieldCol]: c('ចំណាយជាក់ស្តែង ($)', 'Actual USD'), [valCol]: actDollars },
    {
      [fieldCol]: c('សមមូលនៅសល់ (រៀល)', 'Remaining Equiv KHR'),
      [valCol]: Math.round(plannedEquiv - actualEquiv),
    },
  ]);
  setColWidths(summarySheet, [34, 48]);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Mission Summary');

  const expRows = missionExpenses.map((e, idx) => {
    const effCount = e.isSplit ? Math.max(2, e.splitCount || 0, e.splitWith?.length || 0) : 1;
    const customSplit = hasCustomSplitAmounts(e);
    const perPerson = e.isSplit
      ? customSplit
        ? c('តាមម្នាក់ៗ', 'Custom')
        : Number((e.amount / effCount).toFixed(2))
      : e.amount;
    const splitWithDisplay =
      e.isSplit && e.splitWith?.length
        ? customSplit
          ? e.splitWith.map((n) => `${n} (${getExpensePersonShare(e, n)})`).join(', ')
          : e.splitWith.join(', ')
        : '';
    return {
      [c('ល.រ', 'No')]: idx + 1,
      [c('កាលបរិច្ឆេទ', 'Date')]: e.date,
      [c('ប្រភេទ', 'Category')]: getCategoryLabel(e.category, languageMode),
      [c('បរិយាយ', 'Description')]: e.description,
      [c('ទឹកប្រាក់', 'Amount')]: e.amount,
      [c('រូបិយប័ណ្ណ', 'Currency')]: getCurrencyShortLabel(e.currency, languageMode),
      [c('វិធីទូទាត់', 'Payment Method')]: getPaymentMethodLabel(e.paymentMethod, languageMode),
      [c('ខេត្ត-រាជធានី', 'Province')]: e.province ? formatProvinceName(e.province, languageMode) : '',
      [c('ទីតាំង', 'Location')]: e.location ? getLocationPresetLabel(e.location, languageMode) : '',
      [c('វិក្កយបត្រ', 'Receipt')]: e.receiptNote || '',
      [c('ចែកគ្នា', 'Split Count')]: e.isSplit ? effCount : 1,
      [c('ឈ្មោះគិតជាមួយ', 'Split With')]: splitWithDisplay,
      [c('ចំណែកម្នាក់', 'Per Person')]: perPerson,
    };
  });
  const wsExp = XLSX.utils.json_to_sheet(
    expRows.length > 0
      ? expRows
      : [{ [c('ព័ត៌មាន', 'Info')]: c('មិនទាន់មានកំណត់ត្រាចំណាយ', 'No expenses logged yet') }]
  );
  setColWidths(wsExp, [8, 14, 18, 38, 14, 14, 18, 18, 22, 22, 14, 30, 16]);
  XLSX.utils.book_append_sheet(wb, wsExp, 'Actual Expenses');

  const safeCode = (mission.code || mission.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  XLSX.writeFile(wb, `mission-summary-${safeCode}-${todayStamp()}.xlsx`);
}
