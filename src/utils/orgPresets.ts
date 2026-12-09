/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BudgetPackagePreset,
  DEFAULT_COMPANY_BUDGET_PACKAGES,
  DEFAULT_COMPANY_PRESETS,
  DEFAULT_DEPARTMENT_PRESETS,
} from '../types';

const COMPANIES_KEY = 'cambodia_custom_companies';
const DEPARTMENTS_KEY = 'cambodia_custom_departments';
const BUDGET_PACKAGES_KEY = 'cambodia_custom_budget_packages';

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function getSavedCompanies(extra: string[] = []): string[] {
  const custom = readStringArray(COMPANIES_KEY);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of [...DEFAULT_COMPANY_PRESETS, ...custom, ...extra]) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

export function saveCustomCompany(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return getSavedCompanies();
  const custom = readStringArray(COMPANIES_KEY);
  if (!custom.includes(trimmed) && !DEFAULT_COMPANY_PRESETS.includes(trimmed)) {
    const next = [...custom, trimmed];
    try {
      localStorage.setItem(COMPANIES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return getSavedCompanies();
}

export function getSavedDepartments(extra: string[] = []): string[] {
  const custom = readStringArray(DEPARTMENTS_KEY);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of [...DEFAULT_DEPARTMENT_PRESETS, ...custom, ...extra]) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

export function saveCustomDepartment(name: string): string[] {
  const trimmed = name.trim();
  if (!trimmed) return getSavedDepartments();
  const custom = readStringArray(DEPARTMENTS_KEY);
  if (!custom.includes(trimmed) && !DEFAULT_DEPARTMENT_PRESETS.includes(trimmed)) {
    const next = [...custom, trimmed];
    try {
      localStorage.setItem(DEPARTMENTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return getSavedDepartments();
}

export function getSavedBudgetPackages(): BudgetPackagePreset[] {
  try {
    const raw = localStorage.getItem(BUDGET_PACKAGES_KEY);
    if (!raw) return DEFAULT_COMPANY_BUDGET_PACKAGES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_COMPANY_BUDGET_PACKAGES;
    const validCustom = parsed.filter(
      (p): p is BudgetPackagePreset =>
        Boolean(p) &&
        typeof p.id === 'string' &&
        typeof p.labelKm === 'string' &&
        typeof p.riels === 'number' &&
        typeof p.dollars === 'number'
    );
    return [...DEFAULT_COMPANY_BUDGET_PACKAGES, ...validCustom];
  } catch {
    return DEFAULT_COMPANY_BUDGET_PACKAGES;
  }
}

export function saveCustomBudgetPackage(
  riels: number,
  dollars: number,
  note?: string
): BudgetPackagePreset[] {
  const safeRiels = Math.max(0, Number(riels) || 0);
  const safeDollars = Math.max(0, Number(dollars) || 0);
  if (safeRiels === 0 && safeDollars === 0) return getSavedBudgetPackages();

  const existing = getSavedBudgetPackages();
  const duplicate = existing.some((p) => p.riels === safeRiels && p.dollars === safeDollars);
  if (duplicate) return existing;

  const parts: string[] = [];
  if (safeDollars > 0) parts.push(`$${safeDollars.toLocaleString()}`);
  if (safeRiels > 0) parts.push(`${safeRiels.toLocaleString()} ៛`);
  const summaryLabel = parts.join(' + ');

  const newPkg: BudgetPackagePreset = {
    id: `custom-${Date.now()}`,
    labelKm: note?.trim() ? `${note.trim()} (${summaryLabel})` : `កញ្ចប់ ${summaryLabel}`,
    labelEn: note?.trim() ? `${note.trim()} (${summaryLabel})` : `${summaryLabel} Package`,
    riels: safeRiels,
    dollars: safeDollars,
  };

  try {
    const raw = localStorage.getItem(BUDGET_PACKAGES_KEY);
    const customOnly: BudgetPackagePreset[] = raw ? JSON.parse(raw) : [];
    const nextCustom = Array.isArray(customOnly) ? [...customOnly, newPkg] : [newPkg];
    localStorage.setItem(BUDGET_PACKAGES_KEY, JSON.stringify(nextCustom));
  } catch {
    // Ignore storage errors
  }

  return getSavedBudgetPackages();
}
