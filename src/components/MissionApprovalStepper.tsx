/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { MissionStatus } from '../types';
import { LanguageMode, tr } from '../utils/i18n';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  PlayCircle,
} from 'lucide-react';

export interface ApprovalStepMeta {
  key: MissionStatus;
  stepNumber: number;
  labelKm: string;
  labelEn: string;
  actionKm: string;
  actionEn: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const MISSION_APPROVAL_STEPS: ApprovalStepMeta[] = [
  {
    key: 'draft',
    stepNumber: 1,
    labelKm: 'សេចក្តីព្រាង',
    labelEn: 'Draft',
    actionKm: 'ដាក់ជាព្រាង',
    actionEn: 'Set Draft',
    icon: FileText,
  },
  {
    key: 'pending',
    stepNumber: 2,
    labelKm: 'រង់ចាំពិនិត្យ',
    labelEn: 'Pending',
    actionKm: 'ស្នើសុំពិនិត្យ',
    actionEn: 'Submit Review',
    icon: Clock,
  },
  {
    key: 'approved',
    stepNumber: 3,
    labelKm: 'បានអនុម័ត',
    labelEn: 'Approved',
    actionKm: 'អនុម័តលិខិត',
    actionEn: 'Approve',
    icon: CheckCircle2,
  },
  {
    key: 'ongoing',
    stepNumber: 4,
    labelKm: 'កំពុងដំណើរការ',
    labelEn: 'Ongoing',
    actionKm: 'ចាប់ផ្តើមដំណើរការ',
    actionEn: 'Start Mission',
    icon: PlayCircle,
  },
  {
    key: 'completed',
    stepNumber: 5,
    labelKm: 'បានបញ្ចប់',
    labelEn: 'Completed',
    actionKm: 'បញ្ចប់បេសកកម្ម',
    actionEn: 'Complete',
    icon: Flag,
  },
];

interface MissionApprovalStepperProps {
  status: MissionStatus;
  approvalHistory?: Partial<Record<MissionStatus, string>>;
  languageMode?: LanguageMode;
  variant?: 'full' | 'compact';
  onChangeStatus?: (nextStatus: MissionStatus) => void;
}

export default function MissionApprovalStepper({
  status,
  approvalHistory,
  languageMode = 'bilingual',
  variant = 'full',
  onChangeStatus,
}: MissionApprovalStepperProps) {
  const t = (km: string, en: string) => tr(languageMode, km, en);
  const currentIndex = Math.max(
    0,
    MISSION_APPROVAL_STEPS.findIndex((s) => s.key === status)
  );
  const currentStep = MISSION_APPROVAL_STEPS[currentIndex];
  const prevStep = currentIndex > 0 ? MISSION_APPROVAL_STEPS[currentIndex - 1] : null;
  const nextStep =
    currentIndex < MISSION_APPROVAL_STEPS.length - 1
      ? MISSION_APPROVAL_STEPS[currentIndex + 1]
      : null;

  const formatTimestamp = (iso?: string) => {
    if (!iso) return null;
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return null;
      return d.toLocaleDateString(languageMode === 'en' ? 'en-US' : 'km-KH', {
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return null;
    }
  };

  if (variant === 'compact') {
    return (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1" role="group" aria-label={t('ដំណាក់កាលអនុម័ត', 'Approval Steps')}>
          {MISSION_APPROVAL_STEPS.map((step, idx) => {
            const isCompleted = idx < currentIndex;
            const isCurrent = idx === currentIndex;
            return (
              <React.Fragment key={step.key}>
                <button
                  type="button"
                  disabled={!onChangeStatus}
                  onClick={() => onChangeStatus?.(step.key)}
                  title={`${step.stepNumber}. ${t(step.labelKm, step.labelEn)}`}
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition shrink-0 ${
                    onChangeStatus ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isCompleted
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : isCurrent
                      ? 'bg-amber-500 text-black ring-2 ring-amber-400/40 shadow-xs'
                      : 'glass-subpanel text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  {isCompleted ? <Check className="w-3 h-3 stroke-[3]" /> : step.stepNumber}
                </button>
                {idx < MISSION_APPROVAL_STEPS.length - 1 && (
                  <div
                    className={`h-0.5 w-2.5 rounded-full transition ${
                      idx < currentIndex
                        ? 'bg-emerald-500/80'
                        : 'bg-slate-300/70 dark:bg-white/10'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {onChangeStatus && (
          <div className="flex items-center gap-1">
            {prevStep && (
              <button
                type="button"
                onClick={() => onChangeStatus(prevStep.key)}
                title={`${t('ត្រឡប់ទៅ', 'Back to')}: ${t(prevStep.labelKm, prevStep.labelEn)}`}
                className="px-1.5 py-0.5 rounded-md glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-slate-300 transition cursor-pointer inline-flex items-center gap-0.5"
              >
                <ArrowLeft className="w-2.5 h-2.5" />
                <span>{t('ថយ', 'Back')}</span>
              </button>
            )}
            {nextStep && (
              <button
                type="button"
                onClick={() => onChangeStatus(nextStep.key)}
                className="px-2 py-0.5 rounded-md bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black text-[10px] font-bold transition cursor-pointer inline-flex items-center gap-0.5 shadow-xs"
              >
                <span>{t(nextStep.actionKm, nextStep.actionEn)}</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4 print:hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {t('ដំណាក់កាលអនុម័តបេសកកម្មជាជំហានៗ', 'Step-by-Step Mission Approval Workflow')}
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              {currentStep.stepNumber} / {MISSION_APPROVAL_STEPS.length}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {t(
              'ចុចលើជំហានណាមួយ ឬប្រើប៊ូតុងថយ/បន្ត ដើម្បីកែប្រែស្ថានភាពអនុម័តលិខិត',
              'Click any step or use Back/Next controls to update mission approval status step-by-step'
            )}
          </p>
        </div>

        {onChangeStatus && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {prevStep && (
              <button
                type="button"
                onClick={() => onChangeStatus(prevStep.key)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t(`ថយ៖ ${prevStep.labelKm}`, `Back: ${prevStep.labelEn}`)}</span>
              </button>
            )}
            {nextStep && (
              <button
                type="button"
                onClick={() => onChangeStatus(nextStep.key)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black border border-white/40 shadow-[0_6px_16px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] transition cursor-pointer"
              >
                <span>{t(nextStep.actionKm, nextStep.actionEn)}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 5-step progress track */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {MISSION_APPROVAL_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isCompleted = idx < currentIndex;
          const isCurrent = idx === currentIndex;
          const stamp = formatTimestamp(approvalHistory?.[step.key]);

          return (
            <button
              key={step.key}
              type="button"
              disabled={!onChangeStatus}
              onClick={() => onChangeStatus?.(step.key)}
              className={`relative text-left p-3 rounded-xl border transition flex flex-col gap-1.5 ${
                onChangeStatus ? 'cursor-pointer' : 'cursor-default'
              } ${
                isCurrent
                  ? 'bg-amber-500/15 backdrop-blur-md border-amber-500 ring-2 ring-amber-500/25 shadow-[0_6px_18px_rgba(245,158,11,0.18)]'
                  : isCompleted
                  ? 'bg-emerald-500/12 backdrop-blur-md border-emerald-500/35 hover:bg-emerald-500/18'
                  : 'glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 opacity-85 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                    isCompleted
                      ? 'bg-emerald-500 text-white'
                      : isCurrent
                      ? 'bg-amber-500 text-black'
                      : 'glass-subpanel text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : step.stepNumber}
                </span>
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isCompleted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isCurrent
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
              </div>

              <div className="min-w-0">
                <div
                  className={`text-xs font-bold leading-snug ${
                    isCurrent
                      ? 'text-amber-900 dark:text-amber-200'
                      : isCompleted
                      ? 'text-emerald-900 dark:text-emerald-200'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {t(step.labelKm, step.labelEn)}
                </div>
                {stamp && (
                  <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    {stamp}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
