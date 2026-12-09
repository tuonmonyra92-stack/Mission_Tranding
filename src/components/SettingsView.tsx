/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { AppSettings, DEFAULT_APP_SETTINGS, DailyExpense, MissionOrder } from '../types';
import { exportFullWorkbookToExcel } from '../utils/excelExport';
import { formatOrgPresetName, tr } from '../utils/i18n';
import {
  getSavedCompanies,
  getSavedDepartments,
  saveCustomCompany,
  saveCustomDepartment,
} from '../utils/orgPresets';
import { compressUploadedQrImage } from '../utils/paymentQr';
import GitHubConnectCard from './GitHubConnectCard';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  BellRing,
  Building2,
  Check,
  Cloud,
  CloudOff,
  Coins,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  LogIn,
  LogOut,
  PenTool,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  Stamp,
  Trash2,
  Upload,
} from 'lucide-react';

interface SettingsViewProps {
  settings: AppSettings;
  missions: MissionOrder[];
  dailyExpenses: DailyExpense[];
  cloudUser?: User | null;
  authReady?: boolean;
  cloudConnected?: boolean;
  cloudSyncBusy?: boolean;
  cloudSyncError?: string | null;
  cloudMissionCount?: number;
  cloudExpenseCount?: number;
  onCloudSignIn?: () => void | Promise<void>;
  onCloudSignOut?: () => void | Promise<void>;
  onPushLocalToCloud?: () => void | Promise<void>;
  onSaveSettings: (updated: AppSettings) => void;
  onImportBackup: (missions: MissionOrder[], expenses: DailyExpense[]) => void;
  onClearAllData: () => void;
}

export default function SettingsView({
  settings,
  missions,
  dailyExpenses,
  cloudUser = null,
  authReady = true,
  cloudConnected = false,
  cloudSyncBusy = false,
  cloudSyncError = null,
  cloudMissionCount = 0,
  cloudExpenseCount = 0,
  onCloudSignIn,
  onCloudSignOut,
  onPushLocalToCloud,
  onSaveSettings,
  onImportBackup,
  onClearAllData,
}: SettingsViewProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string>('');
  const [errorNotice, setErrorNotice] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  const [companyOptions, setCompanyOptions] = useState<string[]>(() =>
    getSavedCompanies(missions.map((m) => m.organization))
  );
  const [departmentOptions, setDepartmentOptions] = useState<string[]>(() =>
    getSavedDepartments(missions.map((m) => m.subOrganization))
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    setCompanyOptions(getSavedCompanies([settings.defaultOrganization, ...missions.map((m) => m.organization)]));
    setDepartmentOptions(
      getSavedDepartments([settings.defaultSubOrganization, ...missions.map((m) => m.subOrganization)])
    );
  }, [missions, settings.defaultOrganization, settings.defaultSubOrganization]);

  const lang = form.languageMode;
  const t = (kh: string, en: string) => tr(lang, kh, en);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.defaultOrganization.trim()) {
      setCompanyOptions(saveCustomCompany(form.defaultOrganization));
    }
    if (form.defaultSubOrganization.trim()) {
      setDepartmentOptions(saveCustomDepartment(form.defaultSubOrganization));
    }
    const cleaned: AppSettings = {
      ...form,
      defaultExchangeRate:
        form.defaultExchangeRate > 0 ? form.defaultExchangeRate : DEFAULT_APP_SETTINGS.defaultExchangeRate,
    };
    onSaveSettings(cleaned);
    setErrorNotice('');
    setSavedNotice(t('ការកំណត់ត្រូវបានរក្សាទុកដោយជោគជ័យ!', 'Settings saved successfully!'));
    setTimeout(() => setSavedNotice(''), 3500);
  };

  const handleDownloadJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Cambodia Mission Order & Expense System',
      settings: form,
      missions,
      dailyExpenses,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mission-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUploadJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!Array.isArray(parsed.missions) || !Array.isArray(parsed.dailyExpenses)) {
          throw new Error(
            t('ទម្រង់ឯកសារ JSON មិនត្រឹមត្រូវទេ។', 'Invalid JSON backup format.')
          );
        }
        onImportBackup(parsed.missions, parsed.dailyExpenses);
        if (parsed.settings) {
          const merged = { ...DEFAULT_APP_SETTINGS, ...parsed.settings };
          setForm(merged);
          onSaveSettings(merged);
        }
        setErrorNotice('');
        setSavedNotice(
          t(
            `បានស្ដារទិន្នន័យ ${parsed.missions.length} បេសកកម្ម និង ${parsed.dailyExpenses.length} ចំណាយរួចរាល់!`,
            `Backup restored (${parsed.missions.length} missions, ${parsed.dailyExpenses.length} expenses)!`
          )
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : t('មិនអាចអានឯកសារបម្រុងបានទេ។', 'Failed to read backup file.');
        setErrorNotice(msg);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Banner */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 bg-amber-500/15 text-amber-600 dark:text-amber-400 rounded-xl border border-amber-500/30 backdrop-blur-md shrink-0">
            <SettingsIcon className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              {t('ការកំណត់ប្រព័ន្ធ', 'System Settings')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {t(
                'កំណត់ព័ត៌មានស្ថាប័នលំនាំដើម អត្រាប្តូរប្រាក់ និងនាំចេញទិន្នន័យជា Excel',
                'Configure organization defaults, exchange rate & Excel export'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => exportFullWorkbookToExcel(missions, dailyExpenses, form.defaultExchangeRate, lang)}
          className="px-4 py-2.5 bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-black font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-[0_6px_18px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>{t('នាំចេញ Excel (.xlsx)', 'Export Excel (.xlsx)')}</span>
        </button>
      </section>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 backdrop-blur-md border border-emerald-400/35 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="p-3.5 rounded-xl bg-red-500/15 backdrop-blur-md border border-red-400/35 text-red-700 dark:text-red-300 text-xs">
          {errorNotice}
        </div>
      )}

      {/* Cloud Sync & Multi-Device Access */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl border shrink-0 ${
                cloudUser
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30'
              }`}
            >
              {cloudUser ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('ការធ្វើសមកាលកម្ម Cloud និងប្រើច្រើនឧបករណ៍', 'Cloud Sync & Multi-Device Access')}
                </h3>
                {cloudUser && (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      cloudConnected
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {cloudConnected
                      ? t('កំពុងធ្វើសមកាលកម្មផ្ទាល់', 'Live Sync Active')
                      : t('កំពុងតភ្ជាប់...', 'Connecting...')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {cloudUser
                  ? t(
                      `បានភ្ជាប់ជាមួយគណនី ${cloudUser.email || cloudUser.displayName || 'Google'} · បេសកកម្មលើ Cloud: ${cloudMissionCount} · ចំណាយលើ Cloud: ${cloudExpenseCount}`,
                      `Signed in as ${cloudUser.email || cloudUser.displayName || 'Google User'} · Cloud Missions: ${cloudMissionCount} · Cloud Expenses: ${cloudExpenseCount}`
                    )
                  : t(
                      'ភ្ជាប់គណនី Google ដើម្បីរក្សាទុក និងបើកប្រើបេសកកម្ម ចំណាយ និងការកំណត់នៅលើទូរស័ព្ទ និងកុំព្យូទ័រផ្សេងទៀតដោយស្វ័យប្រវត្តិ។',
                      'Sign in with Google to sync missions, daily expenses, and settings across your phone and computer in real time.'
                    )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!cloudUser ? (
              <button
                type="button"
                disabled={!authReady || cloudSyncBusy || !onCloudSignIn}
                onClick={() => void onCloudSignIn?.()}
                className="px-4 py-2 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-50 text-black font-bold rounded-xl text-xs transition flex items-center gap-2 shadow-[0_6px_16px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
              >
                {cloudSyncBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>{t('ភ្ជាប់គណនី Google', 'Sign In with Google')}</span>
              </button>
            ) : (
              <>
                {onPushLocalToCloud && (
                  <button
                    type="button"
                    disabled={cloudSyncBusy}
                    onClick={() => void onPushLocalToCloud()}
                    className="px-3.5 py-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-sky-700 dark:text-sky-300 border border-sky-500/35 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {cloudSyncBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{t('បញ្ជូនទិន្នន័យក្នុងម៉ាស៊ីនទៅ Cloud', 'Push Local to Cloud')}</span>
                  </button>
                )}
                {onCloudSignOut && (
                  <button
                    type="button"
                    disabled={cloudSyncBusy}
                    onClick={() => void onCloudSignOut()}
                    className="px-3.5 py-2 glass-subpanel hover:bg-red-500/15 hover:border-red-400/40 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t('ចាកចេញ', 'Sign Out')}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {cloudSyncError && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/35 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cloudSyncError}</span>
          </div>
        )}
      </section>

      <GitHubConnectCard
        missions={missions}
        dailyExpenses={dailyExpenses}
        settings={form}
        languageMode={lang}
        onImportBackup={onImportBackup}
        onRestoreSettings={(restored) => {
          setForm(restored);
          onSaveSettings(restored);
        }}
      />

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Organization & Letter Defaults */}
          <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
              <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-500 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('ព័ត៌មានស្ថាប័នលំនាំដើម', 'Organization Defaults')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(
                    'បំពេញស្វ័យប្រវត្តិពេលបង្កើតលិខិតបញ្ជាបេសកកម្មថ្មី',
                    'Auto-filled when creating new mission orders'
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  {t('ក្រសួង / ស្ថាប័ន / ក្រុមហ៊ុន', 'Ministry / Organization / Company')}
                </label>
                <select
                  value={companyOptions.includes(form.defaultOrganization) ? form.defaultOrganization : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setForm({ ...form, defaultOrganization: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                >
                  {companyOptions.map((opt) => (
                    <option key={opt} value={opt} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                      {formatOrgPresetName(opt, lang)}
                    </option>
                  ))}
                  <option value="__custom__" className="bg-white dark:bg-[#1C212C] text-amber-600 dark:text-amber-400">
                    + {t('បញ្ចូលឈ្មោះក្រុមហ៊ុន / ស្ថាប័នផ្សេង...', 'Enter custom organization...')}
                  </option>
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.defaultOrganization}
                    onChange={(e) => setForm({ ...form, defaultOrganization: e.target.value })}
                    placeholder={t('វាយបញ្ចូល ឬកែឈ្មោះក្រុមហ៊ុន...', 'Type or edit company name...')}
                    className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                  {form.defaultOrganization.trim() && !companyOptions.includes(form.defaultOrganization.trim()) && (
                    <button
                      type="button"
                      onClick={() => setCompanyOptions(saveCustomCompany(form.defaultOrganization))}
                      className="px-2.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('រក្សាទុក', 'Add')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  {t('នាយកដ្ឋាន / អង្គភាព / ផ្នែក', 'Department / Unit')}
                </label>
                <select
                  value={departmentOptions.includes(form.defaultSubOrganization) ? form.defaultSubOrganization : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      setForm({ ...form, defaultSubOrganization: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                >
                  {departmentOptions.map((opt) => (
                    <option key={opt} value={opt} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                      {formatOrgPresetName(opt, lang)}
                    </option>
                  ))}
                  <option value="__custom__" className="bg-white dark:bg-[#1C212C] text-amber-600 dark:text-amber-400">
                    + {t('បញ្ចូលឈ្មោះផ្នែក / នាយកដ្ឋានផ្សេង...', 'Enter custom department...')}
                  </option>
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={form.defaultSubOrganization}
                    onChange={(e) => setForm({ ...form, defaultSubOrganization: e.target.value })}
                    placeholder={t('វាយបញ្ចូល ឬកែឈ្មោះផ្នែក...', 'Type or edit department...')}
                    className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                  {form.defaultSubOrganization.trim() && !departmentOptions.includes(form.defaultSubOrganization.trim()) && (
                    <button
                      type="button"
                      onClick={() => setDepartmentOptions(saveCustomDepartment(form.defaultSubOrganization))}
                      className="px-2.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('រក្សាទុក', 'Add')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    {t('ទីកន្លែងចុះហត្ថលេខា', 'Signed Place')}
                  </label>
                  <input
                    type="text"
                    value={form.defaultSignedPlace}
                    onChange={(e) => setForm({ ...form, defaultSignedPlace: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    {t('តួនាទីអ្នកចុះហត្ថលេខា', 'Signatory Title')}
                  </label>
                  <input
                    type="text"
                    value={form.defaultSignatoryTitle}
                    onChange={(e) => setForm({ ...form, defaultSignatoryTitle: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  {t('ឈ្មោះអ្នកចុះហត្ថលេខា', 'Signatory Name')}
                </label>
                <input
                  type="text"
                  value={form.defaultSignatoryName}
                  onChange={(e) => setForm({ ...form, defaultSignatoryName: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Currency, Exchange Rate & Language */}
          <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2.5 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
              <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('រូបិយប័ណ្ណ និងភាសា', 'Currency & Language')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(
                    'កំណត់អត្រាប្តូរប្រាក់ និងផ្លាស់ប្តូរភាសាបង្ហាញភ្លាមៗទូទាំងប្រព័ន្ធ',
                    'Configure exchange rate and switch system display language instantly'
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    {t('អត្រាប្តូរប្រាក់ ($1 USD)', 'Exchange Rate ($1 USD)')}
                  </label>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl glass-subpanel">
                    <input
                      type="number"
                      min={100}
                      step={50}
                      value={form.defaultExchangeRate}
                      onChange={(e) =>
                        setForm({ ...form, defaultExchangeRate: Number(e.target.value) || 4000 })
                      }
                      className="w-full bg-transparent text-xs text-amber-600 dark:text-amber-400 font-mono tabular-nums font-bold focus:outline-none"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {t('រៀល (៛)', 'KHR (៛)')}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                    {t('រូបិយប័ណ្ណលំនាំដើម', 'Default Currency')}
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 glass-subpanel rounded-xl">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, defaultCurrency: 'រៀល' })}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                        form.defaultCurrency === 'រៀល'
                          ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t('រៀល (៛)', 'KHR (៛)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, defaultCurrency: 'ដុល្លារ' })}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                        form.defaultCurrency === 'ដុល្លារ'
                          ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-black font-bold shadow-[0_3px_10px_rgba(16,185,129,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t('ដុល្លារ ($)', 'USD ($)')}
                    </button>
                  </div>
                </div>
              </div>

              {(form.savedSignatureDataUrl || form.savedStampDataUrl) && (
                <div className="p-3 rounded-xl glass-subpanel space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <PenTool className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>{t('ហត្ថលេខា & ត្រាលំនាំដើម', 'Default Digital Signature & Stamp')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const updated: AppSettings = {
                          ...form,
                          savedSignatureDataUrl: undefined,
                          savedStampDataUrl: undefined,
                        };
                        setForm(updated);
                        onSaveSettings(updated);
                      }}
                      className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      {t('លុបលំនាំដើម', 'Clear Default')}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {form.savedSignatureDataUrl && (
                      <div className="p-2 rounded-lg bg-white/90 border border-slate-200 flex flex-col items-center gap-1">
                        <span className="text-[10px] text-slate-500 flex items-center gap-1">
                          <PenTool className="w-3 h-3" /> {t('ហត្ថលេខា', 'Signature')}
                        </span>
                        <img
                          src={form.savedSignatureDataUrl}
                          alt="Saved Signature"
                          className="h-12 object-contain"
                        />
                      </div>
                    )}
                    {form.savedStampDataUrl && (
                      <div className="p-2 rounded-lg bg-white/90 border border-slate-200 flex flex-col items-center gap-1">
                        <span className="text-[10px] text-slate-500 flex items-center gap-1">
                          <Stamp className="w-3 h-3" /> {t('ត្រាផ្លូវការ', 'Official Stamp')}
                        </span>
                        <img
                          src={form.savedStampDataUrl}
                          alt="Saved Stamp"
                          className="h-12 object-contain"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl text-xs transition flex items-center gap-2 shadow-[0_6px_18px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{t('រក្សាទុកការកំណត់', 'Save Settings')}</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Budget Threshold Warnings & Repayment QR Settings */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
              <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('ការព្រមាន និងជូនដំណឹងថវិកាបេសកកម្ម', 'Budget Threshold Warnings & Alerts')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(
                    'ជូនដំណឹងដោយស្វ័យប្រវត្តិនៅពេលចំណាយជិតពេញ ឬលើសកម្រិតថវិកាគ្រោង',
                    'Automatically warn and notify when mission spending approaches or exceeds limits'
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl glass-subpanel">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t('បើកការជូនដំណឹងស្វ័យប្រវត្តិ', 'Automated Budget Notifications')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t(
                      'បង្ហាញផ្ទាំងជូនដំណឹងភ្លាមៗពេលបញ្ចូលចំណាយលើសកម្រិត',
                      'Show live toast & browser alerts when new expenses cross budget thresholds'
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      enableBudgetNotifications: form.enableBudgetNotifications === false,
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer shrink-0 ${
                    form.enableBudgetNotifications !== false
                      ? 'bg-emerald-500 text-black'
                      : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {form.enableBudgetNotifications !== false ? t('បើក', 'Enabled') : t('បិទ', 'Disabled')}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {t('កម្រិត % ព្រមានជាមុន', 'Warning Threshold (%)')}
                  </label>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {form.budgetWarningThresholdPercent ?? 80}%
                  </span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={form.budgetWarningThresholdPercent ?? 80}
                  onChange={(e) =>
                    setForm({ ...form, budgetWarningThresholdPercent: Number(e.target.value) })
                  }
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[70, 75, 80, 85, 90].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setForm({ ...form, budgetWarningThresholdPercent: pct })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition cursor-pointer ${
                        (form.budgetWarningThresholdPercent ?? 80) === pct
                          ? 'bg-amber-500 text-black'
                          : 'glass-subpanel text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
              <QrCode className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t('QR Code ទូទាត់សងប្រាក់ក្នុង PDF', 'Default Repayment QR for PDF Exports')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(
                    'ភ្ជាប់ QR Code ធនាគារដោយស្វ័យប្រវត្តិក្នុងរបាយការណ៍ PDF ដើម្បីឱ្យគេស្កេនសងលុយ',
                    'Automatically embed your QR code in PDF exports so colleagues can scan to repay'
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={form.paymentQrBankName || ''}
                  onChange={(e) => setForm({ ...form, paymentQrBankName: e.target.value })}
                  placeholder={t('ឈ្មោះធនាគារ (ឧ. ABA / KHQR)', 'Bank Name (e.g. ABA / KHQR)')}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
                <input
                  type="text"
                  value={form.paymentQrAccountNumber || ''}
                  onChange={(e) => setForm({ ...form, paymentQrAccountNumber: e.target.value })}
                  placeholder={t('លេខគណនី (e.g. 001 234 567)', 'Account Number')}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel font-mono text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>

              <input
                type="text"
                value={form.paymentQrAccountName || ''}
                onChange={(e) => setForm({ ...form, paymentQrAccountName: e.target.value })}
                placeholder={t('ឈ្មោះម្ចាស់គណនី', 'Account Holder Name')}
                className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />

              <input
                type="text"
                value={form.paymentQrLink || ''}
                onChange={(e) => setForm({ ...form, paymentQrLink: e.target.value })}
                placeholder={t('Payment Link ឬ KHQR Payload (ជម្រើស)', 'Payment Link or KHQR String (Optional)')}
                className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => qrInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t('បង្ហោះរូបភាព QR', 'Upload QR Image')}</span>
                  </button>
                  <input
                    ref={qrInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void compressUploadedQrImage(file)
                        .then((dataUrl) => setForm((prev) => ({ ...prev, paymentQrDataUrl: dataUrl })))
                        .catch(() => setErrorNotice(t('មិនអាចអានរូបភាព QR បានទេ។', 'Invalid QR image.')));
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  {form.paymentQrDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, paymentQrDataUrl: undefined })}
                      className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      {t('លុបរូបភាព QR', 'Remove Image')}
                    </button>
                  )}
                </div>

                {form.paymentQrDataUrl && (
                  <img
                    src={form.paymentQrDataUrl}
                    alt="Saved Repayment QR"
                    className="w-12 h-12 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                  />
                )}
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl text-xs transition flex items-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t('រក្សាទុកការកំណត់', 'Save Settings')}</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </form>

      {/* Card 3: Excel Export & Backup Management */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-200/70 dark:border-white/[0.08] pb-3">
          <Database className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('នាំចេញ Excel និងគ្រប់គ្រងទិន្នន័យ', 'Excel Export & Data Backup')}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {missions.length} {t('បេសកកម្ម', 'Missions')} · {dailyExpenses.length}{' '}
              {t('ចំណាយប្រចាំថ្ងៃ', 'Daily Expenses')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => exportFullWorkbookToExcel(missions, dailyExpenses, form.defaultExchangeRate, lang)}
            className="p-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 backdrop-blur-md border border-emerald-500/35 text-left transition cursor-pointer space-y-1"
          >
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t('នាំចេញ Excel (.xlsx)', 'Export Excel (.xlsx)')}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {t(
                'ទាញយកតារាង Excel ៤ សន្លឹក',
                'Download 4-sheet workbook (Missions, Expenses, Team, Budget)'
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={handleDownloadJsonBackup}
            className="p-3.5 rounded-xl glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-left transition cursor-pointer space-y-1"
          >
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-xs">
              <Download className="w-4 h-4" />
              <span>{t('បម្រុងទុក JSON', 'Backup JSON')}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {t('រក្សាទុកឯកសារបម្រុងពេញលេញ', 'Save full local backup file')}
            </p>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-3.5 rounded-xl glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-left transition cursor-pointer space-y-1"
          >
            <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-bold text-xs">
              <Upload className="w-4 h-4" />
              <span>{t('ស្ដារទិន្នន័យ JSON', 'Restore JSON')}</span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {t('ស្ដារទិន្នន័យពីឯកសារ JSON', 'Import saved JSON backup file')}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleUploadJsonBackup}
              className="hidden"
            />
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="p-3.5 rounded-xl glass-subpanel hover:bg-red-500/15 hover:border-red-400/40 text-left transition cursor-pointer space-y-1"
            >
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold text-xs">
                <Trash2 className="w-4 h-4" />
                <span>{t('លុបទិន្នន័យទាំងអស់', 'Clear All Data')}</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {t('សម្អាតទិន្នន័យទាំងអស់ដើម្បីបញ្ចូលថ្មី', 'Clear all missions & expenses to start fresh')}
              </p>
            </button>
          ) : (
            <div className="p-3.5 rounded-xl bg-red-500/15 backdrop-blur-md border border-red-400/40 space-y-2">
              <p className="text-[11px] text-red-800 dark:text-red-200 font-semibold">
                {t('បញ្ជាក់ការលុបទិន្នន័យទាំងអស់?', 'Confirm clearing all data?')}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmReset(false);
                    setErrorNotice('');
                    setSavedNotice(
                      t(
                        'បានសម្អាតទិន្នន័យទាំងអស់រួចរាល់! អ្នកអាចបញ្ចូលទិន្នន័យថ្មីបាន។',
                        'All data cleared! You can now enter your own data.'
                      )
                    );
                    setTimeout(() => setSavedNotice(''), 4000);
                  }}
                  className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  {t('លុបទាំងអស់', 'Clear All')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 glass-subpanel text-slate-700 dark:text-slate-200 text-xs rounded-lg cursor-pointer"
                >
                  {t('ទេ', 'Cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
