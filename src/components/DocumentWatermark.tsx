/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { MissionStatus } from '../types';
import { LanguageMode } from '../utils/i18n';
import { stripMissionCodePrefix } from '../utils/missionCode';

export type WatermarkTone = 'slate' | 'amber' | 'emerald';

export interface DocumentWatermarkConfig {
  text: string;
  subtext: string;
  tone: WatermarkTone;
}

export function getDocumentWatermarkConfig(
  status: MissionStatus,
  languageMode: LanguageMode = 'bilingual',
  code?: string
): DocumentWatermarkConfig {
  const cleanCode = stripMissionCodePrefix(code || '').trim();

  if (status === 'draft') {
    const text =
      languageMode === 'km'
        ? 'សេចក្តីព្រាង'
        : languageMode === 'en'
        ? 'DRAFT'
        : 'សេចក្តីព្រាង · DRAFT';
    const baseSub =
      languageMode === 'km'
        ? 'មិនទាន់អនុម័តផ្លូវការ'
        : languageMode === 'en'
        ? 'UNAPPROVED · WORKING COPY'
        : 'មិនទាន់អនុម័ត · WORKING COPY';
    return {
      text,
      subtext: cleanCode ? `${baseSub} · ${cleanCode}` : baseSub,
      tone: 'slate',
    };
  }

  if (status === 'pending') {
    const text =
      languageMode === 'km'
        ? 'រង់ចាំការអនុម័ត'
        : languageMode === 'en'
        ? 'PENDING APPROVAL'
        : 'រង់ចាំការអនុម័ត · PENDING APPROVAL';
    const baseSub =
      languageMode === 'km'
        ? 'កំពុងត្រួតពិនិត្យផ្លូវការ'
        : languageMode === 'en'
        ? 'UNDER OFFICIAL REVIEW'
        : 'កំពុងត្រួតពិនិត្យ · UNDER REVIEW';
    return {
      text,
      subtext: cleanCode ? `${baseSub} · ${cleanCode}` : baseSub,
      tone: 'amber',
    };
  }

  // approved | ongoing | completed -> Official Document
  const text =
    languageMode === 'km'
      ? 'ឯកសារផ្លូវការ'
      : languageMode === 'en'
      ? 'OFFICIAL DOCUMENT'
      : 'ឯកសារផ្លូវការ · OFFICIAL DOCUMENT';
  const baseSub =
    languageMode === 'km'
      ? 'ឯកសារអនុម័តផ្លូវការ'
      : languageMode === 'en'
      ? 'AUTHORIZED · VERIFIED RECORD'
      : 'អនុម័តផ្លូវការ · AUTHORIZED';

  return {
    text,
    subtext: cleanCode ? `${baseSub} · ${cleanCode}` : baseSub,
    tone: 'emerald',
  };
}

interface DocumentWatermarkProps {
  status: MissionStatus;
  languageMode?: LanguageMode;
  code?: string;
}

const TONE_CLASSES: Record<WatermarkTone, string> = {
  slate: 'text-slate-900 border-slate-900/70',
  amber: 'text-amber-700 border-amber-700/75',
  emerald: 'text-emerald-800 border-emerald-800/75',
};

export default function DocumentWatermark({
  status,
  languageMode = 'bilingual',
  code,
}: DocumentWatermarkProps) {
  const { text, subtext, tone } = getDocumentWatermarkConfig(status, languageMode, code);
  const toneClass = TONE_CLASSES[tone];
  const isLongLabel = text.length > 18;

  return (
    <div
      aria-hidden="true"
      className="print-watermark-overlay pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
    >
      <div
        className={`-rotate-[32deg] opacity-[0.065] border-[3px] px-7 py-4 text-center max-w-[92%] ${toneClass}`}
      >
        <div
          className={`border border-current/60 px-6 py-3 flex flex-col items-center justify-center`}
        >
          <span
            className={`font-sans font-extrabold uppercase tracking-[0.12em] leading-tight whitespace-nowrap ${
              isLongLabel ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-4xl'
            }`}
          >
            {text}
          </span>
          <span className="mt-1.5 pt-1.5 border-t border-current/50 font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.2em] whitespace-nowrap">
            {subtext}
          </span>
        </div>
      </div>
    </div>
  );
}
