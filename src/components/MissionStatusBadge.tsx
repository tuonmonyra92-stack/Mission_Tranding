/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { MissionStatus } from '../types';
import { getMissionStatusLabel, LanguageMode } from '../utils/i18n';

interface MissionStatusBadgeProps {
  status: MissionStatus;
  languageMode?: LanguageMode;
  compact?: boolean;
}

const STATUS_PILL_STYLES: Record<
  MissionStatus,
  { pill: string; dot: string }
> = {
  draft: {
    pill: 'bg-slate-500/10 text-slate-700 border-slate-400/30 dark:bg-slate-400/15 dark:text-slate-200 dark:border-slate-400/30 backdrop-blur-xs',
    dot: 'bg-slate-500 dark:bg-slate-300',
  },
  pending: {
    pill: 'bg-amber-500/15 text-amber-800 border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/35 backdrop-blur-xs',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  approved: {
    pill: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/35 backdrop-blur-xs',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
  ongoing: {
    pill: 'bg-sky-500/15 text-sky-800 border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/35 backdrop-blur-xs',
    dot: 'bg-sky-500 dark:bg-sky-400',
  },
  completed: {
    pill: 'bg-indigo-500/15 text-indigo-800 border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/35 backdrop-blur-xs',
    dot: 'bg-indigo-500 dark:bg-indigo-400',
  },
};

export default function MissionStatusBadge({
  status,
  languageMode = 'bilingual',
  compact = false,
}: MissionStatusBadgeProps) {
  const styles = STATUS_PILL_STYLES[status] || STATUS_PILL_STYLES.draft;
  const label = getMissionStatusLabel(status, languageMode, compact);

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold whitespace-nowrap leading-none ${styles.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
