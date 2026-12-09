/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  ChevronRight,
  Flame,
  Settings,
  X,
} from 'lucide-react';
import { BudgetAlertItem, formatBudgetEquiv } from '../utils/budgetMetrics';
import { getCategoryLabel, LanguageMode, tr } from '../utils/i18n';

export interface BudgetToastNotification {
  toastId: string;
  missionId: string;
  missionCode: string;
  missionTitle: string;
  level: 'warning' | 'over';
  usedPercent: number;
  actualEquivRiels: number;
  referenceBudgetEquivRiels: number;
  remainingEquivRiels: number;
  thresholdPercent: number;
}

interface BudgetNotificationCenterProps {
  alerts: BudgetAlertItem[];
  readSignatures: string[];
  currency: 'រៀល' | 'ដុល្លារ';
  exchangeRate: number;
  languageMode: LanguageMode;
  onMarkAllRead: () => void;
  onInspectMission: (missionId: string) => void;
  onOpenSettings: () => void;
}

export function BudgetNotificationCenter({
  alerts,
  readSignatures,
  currency,
  exchangeRate,
  languageMode,
  onMarkAllRead,
  onInspectMission,
  onOpenSettings,
}: BudgetNotificationCenterProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [browserPerm, setBrowserPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const readSet = new Set(readSignatures);
  const unreadAlerts = alerts.filter((a) => !readSet.has(a.signature));
  const hasOver = alerts.some((a) => a.level === 'over');

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setBrowserPerm(perm);
    } catch {
      // Ignore permission rejection
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('ការជូនដំណឹងថវិកា', 'Budget Notifications')}
        title={t('ការជូនដំណឹងថវិកាបេសកកម្ម', 'Mission Budget Warnings & Notifications')}
        className={`relative flex items-center justify-center min-h-[36px] min-w-[36px] px-2 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border ${
          hasOver
            ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 border-rose-500/40'
            : alerts.length > 0
            ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border-amber-500/40'
            : 'glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.12] text-slate-600 dark:text-slate-300 border-transparent'
        }`}
      >
        {unreadAlerts.length > 0 ? (
          <BellRing className="w-4 h-4 shrink-0" />
        ) : (
          <Bell className="w-4 h-4 shrink-0" />
        )}
        {unreadAlerts.length > 0 && (
          <span
            className={`ml-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-bold leading-none text-white ${
              hasOver ? 'bg-rose-600' : 'bg-amber-500 text-black'
            }`}
          >
            {unreadAlerts.length}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-3 left-3 sm:left-auto sm:right-0 top-14 sm:top-full sm:mt-2 sm:w-[390px] z-50 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/[0.16] shadow-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.12] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hasOver
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                <span>{t('ការជូនដំណឹងកម្រិតថវិកា', 'Budget Threshold Alerts')}</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {alerts.length > 0
                  ? t(
                      `${alerts.length} បេសកកម្មដល់កម្រិតព្រមាន ឬលើសថវិកា`,
                      `${alerts.length} mission(s) reached warning or over-budget limit`
                    )
                  : t('ថវិកាបេសកកម្មទាំងអស់ស្ថិតក្នុងកម្រិតសុវត្ថិភាព', 'All mission budgets are within limits')}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {unreadAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="p-1.5 rounded-lg glass-subpanel hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 transition cursor-pointer"
                  title={t('សម្គាល់ថាបានអានទាំងអស់', 'Mark all read')}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="p-1.5 rounded-lg glass-subpanel hover:bg-amber-500/15 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                title={t('កំណត់កម្រិត % ព្រមាន', 'Configure Threshold %')}
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                aria-label={t('បិទ', 'Close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-200/60 dark:divide-white/[0.08]">
            {alerts.length > 0 ? (
              alerts.map((alert) => {
                const isOver = alert.level === 'over';
                const isUnread = !readSet.has(alert.signature);
                const spentLabel = formatBudgetEquiv(
                  alert.actualEquivRiels,
                  currency,
                  exchangeRate
                );
                const limitLabel = formatBudgetEquiv(
                  alert.referenceBudgetEquivRiels,
                  currency,
                  exchangeRate
                );
                const diffLabel = formatBudgetEquiv(
                  Math.abs(alert.remainingEquivRiels),
                  currency,
                  exchangeRate
                );

                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onInspectMission(alert.missionId);
                    }}
                    className={`w-full text-left p-3.5 transition cursor-pointer hover:bg-slate-100/70 dark:hover:bg-white/[0.05] space-y-2 ${
                      isUnread ? 'bg-amber-500/[0.04]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        {isOver ? (
                          <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {alert.missionCode ? `${alert.missionCode} · ` : ''}
                            {alert.missionTitle}
                          </div>
                          <div
                            className={`text-[11px] font-semibold mt-0.5 ${
                              isOver
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {isOver
                              ? t(
                                  `លើសថវិកាគ្រោង ${diffLabel} (${alert.usedPercent.toFixed(1)}%)`,
                                  `Exceeded limit by ${diffLabel} (${alert.usedPercent.toFixed(1)}%)`
                                )
                              : t(
                                  `ប្រើអស់ ${alert.usedPercent.toFixed(1)}% (កម្រិតព្រមាន ${alert.warningThresholdPercent}%)`,
                                  `Used ${alert.usedPercent.toFixed(1)}% (Threshold ${alert.warningThresholdPercent}%)`
                                )}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.1] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isOver ? 'bg-rose-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${Math.min(100, alert.usedPercent)}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {spentLabel} / {limitLabel}
                      </span>
                      {alert.exceededCategories.length > 0 && (
                        <span className="font-sans text-rose-600 dark:text-rose-400 font-medium truncate max-w-[170px]">
                          {getCategoryLabel(alert.exceededCategories[0].category, languageMode)}{' '}
                          ({alert.exceededCategories[0].usedPercent.toFixed(0)}%)
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'មិនមានបេសកកម្មណាដែលលើស ឬជិតដល់កម្រិតថវិកាគ្រោងឡើយ។',
                  'No missions have reached or exceeded their budget threshold.'
                )}
              </div>
            )}
          </div>

          {browserPerm === 'default' && (
            <div className="px-4 py-2.5 border-t border-slate-200/70 dark:border-white/[0.12] bg-slate-50/70 dark:bg-white/[0.03] flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600 dark:text-slate-300">
                {t('បើកការជូនដំណឹងលើ Browser ស្វ័យប្រវត្តិ?', 'Enable desktop/browser notifications?')}
              </span>
              <button
                type="button"
                onClick={() => void handleRequestBrowserPermission()}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold shrink-0 cursor-pointer"
              >
                {t('អនុញ្ញាត', 'Allow')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface BudgetToastStackProps {
  toasts: BudgetToastNotification[];
  currency: 'រៀល' | 'ដុល្លារ';
  exchangeRate: number;
  languageMode: LanguageMode;
  onDismiss: (toastId: string) => void;
  onInspectMission: (missionId: string, toastId: string) => void;
}

export function BudgetToastStack({
  toasts,
  currency,
  exchangeRate,
  languageMode,
  onDismiss,
  onInspectMission,
}: BudgetToastStackProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 sm:top-20 right-3 sm:right-6 z-50 w-[calc(100vw-1.5rem)] max-w-[380px] space-y-2.5 pointer-events-none print:hidden"
    >
      {toasts.map((toast) => {
        const isOver = toast.level === 'over';
        const diffLabel = formatBudgetEquiv(
          Math.abs(toast.remainingEquivRiels),
          currency,
          exchangeRate
        );
        const spentLabel = formatBudgetEquiv(toast.actualEquivRiels, currency, exchangeRate);
        const limitLabel = formatBudgetEquiv(
          toast.referenceBudgetEquivRiels,
          currency,
          exchangeRate
        );

        return (
          <div
            key={toast.toastId}
            className={`pointer-events-auto rounded-2xl p-3.5 backdrop-blur-xl shadow-2xl border transition-all ${
              isOver
                ? 'bg-rose-950/90 dark:bg-rose-950/92 text-rose-50 border-rose-500/60'
                : 'bg-slate-900/92 text-amber-50 border-amber-500/60'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`p-1.5 rounded-xl shrink-0 ${
                  isOver ? 'bg-rose-500/25 text-rose-300' : 'bg-amber-500/25 text-amber-300'
                }`}
              >
                {isOver ? <Flame className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">
                    {isOver
                      ? t('ព្រមាន៖ ចំណាយលើសថវិកាគ្រោង!', 'Alert: Mission Over Budget!')
                      : t(
                          `ព្រមាន៖ ថវិកាដល់កម្រិត ${toast.thresholdPercent}%+`,
                          `Warning: Budget Reached ${toast.thresholdPercent}%+`
                        )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDismiss(toast.toastId)}
                    className="p-0.5 rounded text-slate-300 hover:text-white cursor-pointer"
                    aria-label={t('បិទ', 'Dismiss')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-[11.5px] text-white/90 font-medium truncate">
                  {toast.missionCode ? `${toast.missionCode} · ` : ''}
                  {toast.missionTitle}
                </p>

                <div className="text-[11px] font-mono tabular-nums text-white/80">
                  {spentLabel} / {limitLabel} ({toast.usedPercent.toFixed(1)}%) ·{' '}
                  {isOver
                    ? `${t('លើស', 'Over')} ${diffLabel}`
                    : `${t('នៅសល់', 'Left')} ${diffLabel}`}
                </div>

                <button
                  type="button"
                  onClick={() => onInspectMission(toast.missionId, toast.toastId)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 pt-0.5 cursor-pointer"
                >
                  <span>{t('ពិនិត្យសមតុល្យបេសកកម្ម', 'Inspect Mission Budget')}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
