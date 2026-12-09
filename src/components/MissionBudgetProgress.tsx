/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AlertTriangle, CheckCircle2, Flame } from 'lucide-react';
import { MissionBudgetMetrics, formatBudgetEquiv } from '../utils/budgetMetrics';
import { LanguageMode, tr } from '../utils/i18n';

interface MissionBudgetProgressProps {
  metrics: MissionBudgetMetrics;
  currency?: 'រៀល' | 'ដុល្លារ';
  exchangeRate?: number;
  languageMode?: LanguageMode;
  variant?: 'compact' | 'banner' | 'card';
}

export default function MissionBudgetProgress({
  metrics,
  currency = 'រៀល',
  exchangeRate = 4000,
  languageMode = 'bilingual',
  variant = 'compact',
}: MissionBudgetProgressProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);

  if (metrics.level === 'none' || metrics.referenceBudgetEquivRiels <= 0) {
    if (variant === 'compact') {
      return null;
    }
    return (
      <div className="p-3 rounded-xl glass-subpanel text-xs text-slate-500 dark:text-slate-400">
        {t(
          'បេសកកម្មនេះមិនទាន់បានកំណត់ថវិកាគ្រោងសម្រាប់តាមដានទេ។',
          'No planned budget limit configured for this mission yet.'
        )}
      </div>
    );
  }

  const barWidth = Math.min(100, Math.max(0, metrics.usedPercent));
  const isOver = metrics.level === 'over';
  const isWarning = metrics.level === 'warning';

  const barColor = isOver
    ? 'bg-gradient-to-r from-rose-500 to-red-600'
    : isWarning
    ? 'bg-gradient-to-r from-amber-400 to-orange-500'
    : 'bg-gradient-to-r from-emerald-400 to-teal-500';

  const badgeTone = isOver
    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
    : isWarning
    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';

  const statusText = isOver
    ? t('លើសថវិកា!', 'Over Budget')
    : isWarning
    ? t(`ជិតពេញថវិកា (${metrics.warningThresholdPercent}%+)`, `Near Limit (${metrics.warningThresholdPercent}%+)`)
    : t('ក្នុងកម្រិតល្អ', 'On Track');

  const actualLabel = formatBudgetEquiv(metrics.actualEquivRiels, currency, exchangeRate);
  const budgetLabel = formatBudgetEquiv(metrics.referenceBudgetEquivRiels, currency, exchangeRate);
  const remainLabel = formatBudgetEquiv(
    Math.abs(metrics.remainingEquivRiels),
    currency,
    exchangeRate
  );

  if (variant === 'compact') {
    return (
      <div className="space-y-1 min-w-[130px]">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-sans font-semibold ${badgeTone}`}
          >
            {isOver ? (
              <Flame className="w-2.5 h-2.5 shrink-0" />
            ) : isWarning ? (
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
            )}
            <span>{metrics.usedPercent.toFixed(0)}%</span>
          </span>
          <span className="text-slate-500 dark:text-slate-400 truncate">{actualLabel}</span>
        </div>
        <div className="w-full h-1.5 bg-slate-200/80 dark:bg-white/[0.1] rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
            style={{ width: `${barWidth}%` }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl p-4 border space-y-2.5 ${
        isOver
          ? 'bg-rose-500/10 border-rose-500/35'
          : isWarning
          ? 'bg-amber-500/10 border-amber-500/35'
          : 'glass-subpanel border-emerald-500/25'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isOver ? (
            <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : isWarning ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            {metrics.usesCompanyBudget
              ? t('វឌ្ឍនភាពថវិកាអនុម័ត (ក្រុមហ៊ុន)', 'Approved Budget Progress')
              : t('វឌ្ឍនភាពថវិកាគ្រោងបេសកកម្ម', 'Planned Budget Progress')}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${badgeTone}`}
        >
          <span>{statusText}</span>
          <span className="font-mono tabular-nums">({metrics.usedPercent.toFixed(1)}%)</span>
        </span>
      </div>

      <div className="w-full h-2.5 bg-slate-200/80 dark:bg-white/[0.1] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
        <span className="text-slate-700 dark:text-slate-300">
          <span className="font-sans text-slate-500 dark:text-slate-400">
            {t('ចំណាយជាក់ស្តែង៖', 'Spent:')}{' '}
          </span>
          <strong>{actualLabel}</strong> / {budgetLabel}
        </span>
        <span
          className={`font-bold ${
            isOver
              ? 'text-rose-600 dark:text-rose-400'
              : isWarning
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {isOver
            ? `${t('លើសគម្រោង៖', 'Over by:')} -${remainLabel}`
            : `${t('នៅសល់៖', 'Remaining:')} ${remainLabel}`}
        </span>
      </div>
    </div>
  );
}
