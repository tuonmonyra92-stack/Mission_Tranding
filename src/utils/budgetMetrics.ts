/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DailyExpense, ExpenseCategory, MissionOrder } from '../types';
import { LanguageMode } from './i18n';

export type BudgetAlertLevel = 'none' | 'ok' | 'warning' | 'over';

export interface MissionBudgetMetrics {
  plannedEquivRiels: number;
  companyEquivRiels: number;
  referenceBudgetEquivRiels: number;
  usesCompanyBudget: boolean;
  actualEquivRiels: number;
  remainingEquivRiels: number;
  usedPercent: number;
  warningThresholdPercent: number;
  level: BudgetAlertLevel;
  linkedCount: number;
}

export interface CategoryBudgetAlert {
  category: ExpenseCategory;
  plannedEquivRiels: number;
  actualEquivRiels: number;
  usedPercent: number;
  level: 'warning' | 'over';
}

export interface BudgetAlertItem {
  id: string;
  missionId: string;
  missionCode: string;
  missionTitle: string;
  level: 'warning' | 'over';
  usedPercent: number;
  warningThresholdPercent: number;
  referenceBudgetEquivRiels: number;
  actualEquivRiels: number;
  remainingEquivRiels: number;
  usesCompanyBudget: boolean;
  exceededCategories: CategoryBudgetAlert[];
  signature: string;
}

export function normalizeThresholdPercent(raw?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 80;
  return Math.min(99, Math.max(50, Math.round(n)));
}

function mapBudgetCategoryToExpense(
  category: MissionOrder['budgetItems'][number]['category']
): ExpenseCategory {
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
}

export function computeMissionBudgetMetrics(
  mission: MissionOrder,
  expenses: DailyExpense[],
  exchangeRate: number = 4000,
  extraDraftEquivRiels: number = 0,
  excludeExpenseId?: string | null,
  warningThresholdPercent: number = 80
): MissionBudgetMetrics {
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const threshold = normalizeThresholdPercent(warningThresholdPercent);

  const plannedEquivRiels =
    (mission.totalBudgetRiels || 0) + (mission.totalBudgetDollars || 0) * safeRate;
  const companyEquivRiels =
    (mission.companyBudgetRiels || 0) + (mission.companyBudgetDollars || 0) * safeRate;

  const usesCompanyBudget = companyEquivRiels > 0;
  const referenceBudgetEquivRiels = usesCompanyBudget ? companyEquivRiels : plannedEquivRiels;

  const linked = expenses.filter(
    (e) => e.missionId === mission.id && (!excludeExpenseId || e.id !== excludeExpenseId)
  );
  const recordedActualRiels = linked.reduce(
    (sum, e) => sum + (e.currency === 'រៀល' ? e.amount : e.amount * safeRate),
    0
  );
  const actualEquivRiels = recordedActualRiels + Math.max(0, extraDraftEquivRiels);
  const remainingEquivRiels = referenceBudgetEquivRiels - actualEquivRiels;

  let usedPercent = 0;
  let level: BudgetAlertLevel = 'none';

  if (referenceBudgetEquivRiels > 0) {
    usedPercent = (actualEquivRiels / referenceBudgetEquivRiels) * 100;
    if (actualEquivRiels > referenceBudgetEquivRiels) {
      level = 'over';
    } else if (usedPercent >= threshold) {
      level = 'warning';
    } else {
      level = 'ok';
    }
  }

  return {
    plannedEquivRiels,
    companyEquivRiels,
    referenceBudgetEquivRiels,
    usesCompanyBudget,
    actualEquivRiels,
    remainingEquivRiels,
    usedPercent,
    warningThresholdPercent: threshold,
    level,
    linkedCount: linked.length,
  };
}

export function computeMissionCategoryAlerts(
  mission: MissionOrder,
  expenses: DailyExpense[],
  exchangeRate: number = 4000,
  warningThresholdPercent: number = 80
): CategoryBudgetAlert[] {
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  const threshold = normalizeThresholdPercent(warningThresholdPercent);

  const plannedMap = new Map<ExpenseCategory, number>();
  (mission.budgetItems || []).forEach((item) => {
    const cat = mapBudgetCategoryToExpense(item.category);
    const equiv = item.currency === 'រៀល' ? item.total : item.total * safeRate;
    plannedMap.set(cat, (plannedMap.get(cat) || 0) + equiv);
  });

  const actualMap = new Map<ExpenseCategory, number>();
  expenses
    .filter((e) => e.missionId === mission.id)
    .forEach((exp) => {
      const equiv = exp.currency === 'រៀល' ? exp.amount : exp.amount * safeRate;
      actualMap.set(exp.category, (actualMap.get(exp.category) || 0) + equiv);
    });

  const alerts: CategoryBudgetAlert[] = [];
  plannedMap.forEach((plannedEquiv, category) => {
    if (plannedEquiv <= 0) return;
    const actualEquiv = actualMap.get(category) || 0;
    const pct = (actualEquiv / plannedEquiv) * 100;
    if (actualEquiv > plannedEquiv) {
      alerts.push({
        category,
        plannedEquivRiels: plannedEquiv,
        actualEquivRiels: actualEquiv,
        usedPercent: pct,
        level: 'over',
      });
    } else if (pct >= threshold) {
      alerts.push({
        category,
        plannedEquivRiels: plannedEquiv,
        actualEquivRiels: actualEquiv,
        usedPercent: pct,
        level: 'warning',
      });
    }
  });

  return alerts.sort((a, b) => b.usedPercent - a.usedPercent);
}

export function buildBudgetAlerts(
  missions: MissionOrder[],
  expenses: DailyExpense[],
  exchangeRate: number = 4000,
  warningThresholdPercent: number = 80
): BudgetAlertItem[] {
  const threshold = normalizeThresholdPercent(warningThresholdPercent);
  const rankWeight = { over: 2, warning: 1 } as const;

  const list: BudgetAlertItem[] = [];
  missions.forEach((mission) => {
    const metrics = computeMissionBudgetMetrics(
      mission,
      expenses,
      exchangeRate,
      0,
      null,
      threshold
    );
    const exceededCategories = computeMissionCategoryAlerts(
      mission,
      expenses,
      exchangeRate,
      threshold
    );

    if (metrics.level === 'over' || metrics.level === 'warning') {
      list.push({
        id: `${mission.id}:${metrics.level}`,
        missionId: mission.id,
        missionCode: mission.code || '',
        missionTitle: mission.title,
        level: metrics.level,
        usedPercent: metrics.usedPercent,
        warningThresholdPercent: threshold,
        referenceBudgetEquivRiels: metrics.referenceBudgetEquivRiels,
        actualEquivRiels: metrics.actualEquivRiels,
        remainingEquivRiels: metrics.remainingEquivRiels,
        usesCompanyBudget: metrics.usesCompanyBudget,
        exceededCategories,
        signature: `${mission.id}:${metrics.level}:${Math.round(metrics.actualEquivRiels)}:${Math.round(
          metrics.referenceBudgetEquivRiels
        )}:${threshold}`,
      });
    }
  });

  return list.sort((a, b) => {
    const diff = rankWeight[b.level] - rankWeight[a.level];
    if (diff !== 0) return diff;
    return b.usedPercent - a.usedPercent;
  });
}

export function formatBudgetEquiv(
  riels: number,
  currency: 'រៀល' | 'ដុល្លារ' = 'រៀល',
  exchangeRate: number = 4000,
  _lang?: LanguageMode
): string {
  const safeRate = exchangeRate > 0 ? exchangeRate : 4000;
  if (currency === 'ដុល្លារ') {
    return `$${(riels / safeRate).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  }
  return `${Math.round(riels).toLocaleString()} ៛`;
}
