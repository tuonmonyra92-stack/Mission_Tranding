/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import type { User } from 'firebase/auth';
import {
  AppSettings,
  BranchPinCheckIn,
  DEFAULT_APP_SETTINGS,
  DailyExpense,
  MissionOrder,
} from './types';
import { INITIAL_DAILY_EXPENSES, INITIAL_MOCK_MISSIONS } from './data/initialData';
import { exportFullWorkbookToExcel } from './utils/excelExport';
import { formatOrgPresetName, getCurrencyShortLabel, tr } from './utils/i18n';
import { generateLocationMissionCode } from './utils/missionCode';
import {
  buildBudgetAlerts,
  computeMissionBudgetMetrics,
  normalizeThresholdPercent,
} from './utils/budgetMetrics';
import type { PaymentQrConfig } from './utils/paymentQr';
import { googleSignIn, googleSignOut, subscribeToAuth } from './firebase';
import {
  batchSyncToCloud,
  clearUserCloudData,
  deleteExpenseFromCloud,
  deleteMissionFromCloud,
  saveExpenseToCloud,
  saveMissionToCloud,
  saveSettingsToCloud,
  subscribeUserExpenses,
  subscribeUserMissions,
  subscribeUserSettings,
} from './utils/cloudSync';
import Dashboard from './components/Dashboard';
import AllDataAnalytics from './components/AllDataAnalytics';
import MonthlyReports from './components/MonthlyReports';
import MissionList from './components/MissionList';
import MissionForm from './components/MissionForm';
import MissionLetterPreview from './components/MissionLetterPreview';
import DailyExpenses from './components/DailyExpenses';
import MissionExpenseSummary from './components/MissionExpenseSummary';
import MissionPrintableSummary from './components/MissionPrintableSummary';
import DashboardExpensesView from './components/DashboardExpensesView';
import SettingsView from './components/SettingsView';
import MissionMapView from './components/MissionMapView';
import FloatingPillNavbar from './components/FloatingPillNavbar';
import {
  BudgetNotificationCenter,
  BudgetToastNotification,
  BudgetToastStack,
} from './components/BudgetNotificationCenter';
import { PWAInstallButton } from './components/PWAInstallButton';
import { APIProvider } from '@vis.gl/react-google-maps';
import { GOOGLE_MAPS_API_KEY, isQuotaExceededError } from './utils/mapsConfig';
import {
  BarChart3,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  Database,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  Loader2,
  MapPin,
  Menu,
  Moon,
  PlusCircle,
  Settings,
  ShieldCheck,
  Sun,
  Wallet,
  X,
} from 'lucide-react';

export type AppView =
  | 'dashboard'
  | 'analytics'
  | 'reports'
  | 'dashboard-expenses'
  | 'list'
  | 'map'
  | 'create'
  | 'edit'
  | 'preview'
  | 'expense-summary'
  | 'printable-summary'
  | 'expenses'
  | 'settings';

export default function App() {
  const [view, setView] = useState<AppView>('dashboard');
  const [missions, setMissions] = useState<MissionOrder[]>([]);
  const [dailyExpenses, setDailyExpenses] = useState<DailyExpense[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [preselectedExpenseMissionId, setPreselectedExpenseMissionId] = useState<string | undefined>(
    undefined
  );
  const [expandedDashboardExpenseId, setExpandedDashboardExpenseId] = useState<string | undefined>(
    undefined
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [budgetToasts, setBudgetToasts] = useState<BudgetToastNotification[]>([]);
  const [readAlertSignatures, setReadAlertSignatures] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('cambodia_read_budget_alert_sigs');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Firebase Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudMissionIds, setCloudMissionIds] = useState<Set<string>>(new Set());
  const [cloudExpenseIds, setCloudExpenseIds] = useState<Set<string>>(new Set());
  const cloudMissionIdsRef = useRef<Set<string>>(new Set());
  const cloudExpenseIdsRef = useRef<Set<string>>(new Set());
  const hasCloudSettingsRef = useRef<boolean>(false);
  const settingsRef = useRef<AppSettings>(DEFAULT_APP_SETTINGS);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setGmpQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  // Load persisted data from LocalStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('cambodia_missions');
    if (saved) {
      try {
        setMissions(JSON.parse(saved));
      } catch {
        setMissions(INITIAL_MOCK_MISSIONS);
      }
    } else {
      setMissions(INITIAL_MOCK_MISSIONS);
      localStorage.setItem('cambodia_missions', JSON.stringify(INITIAL_MOCK_MISSIONS));
    }

    const savedExpenses = localStorage.getItem('cambodia_daily_expenses');
    if (savedExpenses) {
      try {
        setDailyExpenses(JSON.parse(savedExpenses));
      } catch {
        setDailyExpenses(INITIAL_DAILY_EXPENSES);
      }
    } else {
      setDailyExpenses(INITIAL_DAILY_EXPENSES);
      localStorage.setItem('cambodia_daily_expenses', JSON.stringify(INITIAL_DAILY_EXPENSES));
    }

    const savedSettings = localStorage.getItem('cambodia_app_settings');
    if (savedSettings) {
      try {
        setSettings({ ...DEFAULT_APP_SETTINGS, ...JSON.parse(savedSettings) });
      } catch {
        setSettings(DEFAULT_APP_SETTINGS);
      }
    } else {
      localStorage.setItem('cambodia_app_settings', JSON.stringify(DEFAULT_APP_SETTINGS));
    }
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = subscribeToAuth(({ authReady: ready, user }) => {
      setAuthReady(ready);
      setCloudUser(user);
      if (!user) {
        cloudMissionIdsRef.current = new Set();
        cloudExpenseIdsRef.current = new Set();
        hasCloudSettingsRef.current = false;
        setCloudMissionIds(new Set());
        setCloudExpenseIds(new Set());
        setCloudConnected(false);
        setCloudSyncError(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Firestore Cloud Sync listeners when authenticated
  const cloudUid = authReady && cloudUser?.uid ? cloudUser.uid : null;
  useEffect(() => {
    if (!cloudUid) return;

    const handleSyncErr = (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      setCloudSyncError(msg);
    };

    const unsubMissions = subscribeUserMissions(
      cloudUid,
      (cloudMissions, ids) => {
        cloudMissionIdsRef.current = ids;
        setCloudMissionIds(new Set(ids));
        setCloudConnected(true);
        setCloudSyncError(null);
        if (cloudMissions.length > 0) {
          setMissions(cloudMissions);
          localStorage.setItem('cambodia_missions', JSON.stringify(cloudMissions));
        }
      },
      handleSyncErr
    );

    const unsubExpenses = subscribeUserExpenses(
      cloudUid,
      (cloudExpenses, ids) => {
        cloudExpenseIdsRef.current = ids;
        setCloudExpenseIds(new Set(ids));
        setCloudConnected(true);
        setCloudSyncError(null);
        if (cloudExpenses.length > 0) {
          setDailyExpenses(cloudExpenses);
          localStorage.setItem('cambodia_daily_expenses', JSON.stringify(cloudExpenses));
        }
      },
      handleSyncErr
    );

    const unsubSettings = subscribeUserSettings(
      cloudUid,
      (cloudSettings, exists) => {
        hasCloudSettingsRef.current = exists;
        if (exists && cloudSettings) {
          const merged = { ...DEFAULT_APP_SETTINGS, ...settingsRef.current, ...cloudSettings };
          setSettings(merged);
          localStorage.setItem('cambodia_app_settings', JSON.stringify(merged));
        }
      },
      handleSyncErr
    );

    return () => {
      unsubMissions();
      unsubExpenses();
      unsubSettings();
    };
  }, [cloudUid]);

  const handleCloudSignIn = async () => {
    setCloudSyncBusy(true);
    setCloudSyncError(null);
    try {
      await googleSignIn();
    } catch (err: any) {
      setCloudSyncError(err?.message || 'Google sign-in failed.');
    } finally {
      setCloudSyncBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    setCloudSyncBusy(true);
    setCloudSyncError(null);
    try {
      await googleSignOut();
    } catch (err: any) {
      setCloudSyncError(err?.message || 'Sign-out failed.');
    } finally {
      setCloudSyncBusy(false);
    }
  };

  const handlePushLocalToCloud = async () => {
    if (!cloudUid) return;
    setCloudSyncBusy(true);
    setCloudSyncError(null);
    try {
      await batchSyncToCloud({
        uid: cloudUid,
        missions,
        expenses: dailyExpenses,
        settings,
        existingMissionIds: cloudMissionIdsRef.current,
        existingExpenseIds: cloudExpenseIdsRef.current,
        settingsExistsInCloud: hasCloudSettingsRef.current,
      });
    } catch (err: any) {
      setCloudSyncError(err?.message || 'Cloud sync failed.');
    } finally {
      setCloudSyncBusy(false);
    }
  };

  // Sync HTML .dark class and browser theme-color meta with settings.theme
  useEffect(() => {
    const isDark = settings.theme !== 'light';
    document.documentElement.classList.toggle('dark', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#0B0D12' : '#F8FAFC');
    }
  }, [settings.theme]);

  const saveMissionsToStorage = (updatedList: MissionOrder[]) => {
    setMissions(updatedList);
    localStorage.setItem('cambodia_missions', JSON.stringify(updatedList));
  };

  const saveExpensesToStorage = (updatedList: DailyExpense[]) => {
    setDailyExpenses(updatedList);
    localStorage.setItem('cambodia_daily_expenses', JSON.stringify(updatedList));
  };

  const saveSettingsToStorage = (updated: AppSettings) => {
    setSettings(updated);
    localStorage.setItem('cambodia_app_settings', JSON.stringify(updated));
    if (cloudUid) {
      void saveSettingsToCloud(cloudUid, updated, hasCloudSettingsRef.current).catch((err) => {
        setCloudSyncError(err instanceof Error ? err.message : String(err));
      });
    }
  };

  const evaluateBudgetNotifications = (
    prevExpenses: DailyExpense[],
    nextExpenses: DailyExpense[],
    targetMissionIds: string[]
  ) => {
    if (settings.enableBudgetNotifications === false) return;
    const threshold = normalizeThresholdPercent(settings.budgetWarningThresholdPercent);
    const safeRate = settings.defaultExchangeRate > 0 ? settings.defaultExchangeRate : 4000;
    const uniqueIds = Array.from(new Set(targetMissionIds.filter(Boolean)));
    const newToasts: BudgetToastNotification[] = [];

    uniqueIds.forEach((mId) => {
      const mission = missions.find((m) => m.id === mId);
      if (!mission) return;
      const before = computeMissionBudgetMetrics(mission, prevExpenses, safeRate, 0, null, threshold);
      const after = computeMissionBudgetMetrics(mission, nextExpenses, safeRate, 0, null, threshold);

      const escalatedToWarning = before.level === 'ok' && after.level === 'warning';
      const escalatedToOver =
        (before.level === 'ok' || before.level === 'warning') && after.level === 'over';
      const worsenedOver =
        before.level === 'over' &&
        after.level === 'over' &&
        after.actualEquivRiels > before.actualEquivRiels;

      if (escalatedToWarning || escalatedToOver || worsenedOver) {
        const toastId = `${mission.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        newToasts.push({
          toastId,
          missionId: mission.id,
          missionCode: mission.code || '',
          missionTitle: mission.title,
          level: after.level === 'over' ? 'over' : 'warning',
          usedPercent: after.usedPercent,
          actualEquivRiels: after.actualEquivRiels,
          referenceBudgetEquivRiels: after.referenceBudgetEquivRiels,
          remainingEquivRiels: after.remainingEquivRiels,
          thresholdPercent: threshold,
        });

        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          const title =
            after.level === 'over'
              ? tr(settings.languageMode, 'ព្រមាន៖ ចំណាយលើសថវិកាគ្រោង!', 'Alert: Mission Over Budget!')
              : tr(
                  settings.languageMode,
                  `ព្រមាន៖ ថវិកាដល់កម្រិត ${threshold}%+`,
                  `Warning: Budget Reached ${threshold}%+`
                );
          try {
            new Notification(title, {
              body: `${mission.code ? `${mission.code} · ` : ''}${mission.title} (${after.usedPercent.toFixed(1)}%)`,
              icon: '/logo.png',
            });
          } catch {
            // Ignore restricted browser notification contexts
          }
        }
      }
    });

    if (newToasts.length > 0) {
      setBudgetToasts((prev) => [...newToasts, ...prev].slice(0, 4));
      newToasts.forEach((toast) => {
        window.setTimeout(() => {
          setBudgetToasts((prev) => prev.filter((item) => item.toastId !== toast.toastId));
        }, 9000);
      });
    }
  };

  const handleAddExpense = (expense: DailyExpense) => {
    const nextList = [expense, ...dailyExpenses];
    saveExpensesToStorage(nextList);
    if (expense.missionId) {
      evaluateBudgetNotifications(dailyExpenses, nextList, [expense.missionId]);
    }
    if (cloudUid) {
      void saveExpenseToCloud(cloudUid, expense, cloudExpenseIdsRef.current.has(expense.id)).catch(
        (err) => setCloudSyncError(err instanceof Error ? err.message : String(err))
      );
    }
  };

  const handleUpdateExpense = (expense: DailyExpense) => {
    const prevExp = dailyExpenses.find((e) => e.id === expense.id);
    const nextList = dailyExpenses.map((e) => (e.id === expense.id ? expense : e));
    saveExpensesToStorage(nextList);
    const missionTargets = [expense.missionId, prevExp?.missionId].filter(Boolean) as string[];
    if (missionTargets.length > 0) {
      evaluateBudgetNotifications(dailyExpenses, nextList, missionTargets);
    }
    if (cloudUid) {
      void saveExpenseToCloud(cloudUid, expense, cloudExpenseIdsRef.current.has(expense.id)).catch(
        (err) => setCloudSyncError(err instanceof Error ? err.message : String(err))
      );
    }
  };

  const handleBatchUpdateExpenses = (updatedExpenses: DailyExpense[]) => {
    const updatedMap = new Map(updatedExpenses.map((e) => [e.id, e]));
    const nextList = dailyExpenses.map((e) => updatedMap.get(e.id) || e);
    saveExpensesToStorage(nextList);
    const missionTargets = updatedExpenses
      .map((e) => e.missionId)
      .filter((id): id is string => Boolean(id));
    if (missionTargets.length > 0) {
      evaluateBudgetNotifications(dailyExpenses, nextList, missionTargets);
    }
    if (cloudUid && updatedExpenses.length > 0) {
      void batchSyncToCloud({
        uid: cloudUid,
        missions: [],
        expenses: updatedExpenses,
        existingMissionIds: cloudMissionIdsRef.current,
        existingExpenseIds: cloudExpenseIdsRef.current,
        settingsExistsInCloud: hasCloudSettingsRef.current,
      }).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
  };

  const handleDeleteExpense = (id: string) => {
    saveExpensesToStorage(dailyExpenses.filter((e) => e.id !== id));
    if (cloudUid && cloudExpenseIdsRef.current.has(id)) {
      void deleteExpenseFromCloud(cloudUid, id).catch((err) =>
        setCloudSyncError(err instanceof Error ? err.message : String(err))
      );
    }
  };

  const handleRenamePerson = (rawOldName: string, rawNewName: string) => {
    const oldName = rawOldName.trim();
    const newName = rawNewName.trim();
    if (!oldName || !newName || oldName === newName) return;

    const replaceNameList = (list?: string[]): string[] | undefined => {
      if (!list) return undefined;
      const mapped = list.map((n) => (n.trim() === oldName ? newName : n.trim())).filter(Boolean);
      return Array.from(new Set(mapped));
    };

    const changedExpenses: DailyExpense[] = [];
    const updatedExpenses = dailyExpenses.map((exp) => {
      const hasPaidBy = (exp.paidBy || '').trim() === oldName;
      const hasSplitWith = (exp.splitWith || []).some((n) => n.trim() === oldName);
      const hasSettled = (exp.settledParticipants || []).some((n) => n.trim() === oldName);
      const hasSplitAmount =
        Boolean(exp.splitAmounts) &&
        Object.keys(exp.splitAmounts || {}).some((k) => k.trim() === oldName);

      if (!hasPaidBy && !hasSplitWith && !hasSettled && !hasSplitAmount) {
        return exp;
      }

      const nextSplitWith = replaceNameList(exp.splitWith);
      const nextSettled = replaceNameList(exp.settledParticipants);

      let nextSplitAmounts = exp.splitAmounts ? { ...exp.splitAmounts } : undefined;
      if (nextSplitAmounts && hasSplitAmount) {
        let oldShare = 0;
        let foundOldKey = false;
        Object.keys(nextSplitAmounts).forEach((k) => {
          if (k.trim() === oldName) {
            oldShare += Number(nextSplitAmounts![k]) || 0;
            delete nextSplitAmounts![k];
            foundOldKey = true;
          }
        });
        if (foundOldKey) {
          const existingNew =
            typeof nextSplitAmounts[newName] === 'number' ? nextSplitAmounts[newName] : 0;
          nextSplitAmounts[newName] = existingNew + oldShare;
        }
      }

      const nextExp: DailyExpense = {
        ...exp,
        paidBy: hasPaidBy ? newName : exp.paidBy,
        splitWith: nextSplitWith,
        splitCount:
          exp.isSplit && nextSplitWith
            ? Math.max(2, exp.splitCount || 2, nextSplitWith.length)
            : exp.splitCount,
        settledParticipants: nextSettled,
        splitAmounts: nextSplitAmounts,
      };
      changedExpenses.push(nextExp);
      return nextExp;
    });

    if (changedExpenses.length > 0) {
      saveExpensesToStorage(updatedExpenses);
    }

    const changedMissions: MissionOrder[] = [];
    const updatedMissions = missions.map((mission) => {
      const hasMember = (mission.members || []).some((m) => m.name.trim() === oldName);
      if (!hasMember) return mission;
      const nextMission: MissionOrder = {
        ...mission,
        members: mission.members.map((m) =>
          m.name.trim() === oldName ? { ...m, name: newName } : m
        ),
      };
      changedMissions.push(nextMission);
      return nextMission;
    });

    if (changedMissions.length > 0) {
      saveMissionsToStorage(updatedMissions);
    }

    if (cloudUid && (changedMissions.length > 0 || changedExpenses.length > 0)) {
      void batchSyncToCloud({
        uid: cloudUid,
        missions: changedMissions,
        expenses: changedExpenses,
        existingMissionIds: cloudMissionIdsRef.current,
        existingExpenseIds: cloudExpenseIdsRef.current,
        settingsExistsInCloud: hasCloudSettingsRef.current,
      }).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
  };

  const handleSaveMission = (mission: MissionOrder) => {
    const updatedList =
      view === 'edit'
        ? missions.map((m) => (m.id === mission.id ? mission : m))
        : [mission, ...missions];
    saveMissionsToStorage(updatedList);
    if (cloudUid) {
      void saveMissionToCloud(cloudUid, mission, cloudMissionIdsRef.current.has(mission.id)).catch(
        (err) => setCloudSyncError(err instanceof Error ? err.message : String(err))
      );
    }
    setView('list');
    setSelectedMissionId(null);
  };

  const handleDeleteMission = (id: string) => {
    saveMissionsToStorage(missions.filter((m) => m.id !== id));
    if (cloudUid && cloudMissionIdsRef.current.has(id)) {
      void deleteMissionFromCloud(cloudUid, id).catch((err) =>
        setCloudSyncError(err instanceof Error ? err.message : String(err))
      );
    }
  };

  const handleDuplicateMission = (id: string) => {
    const original = missions.find((m) => m.id === id);
    if (original) {
      const duplicate: MissionOrder = {
        ...original,
        id: crypto.randomUUID(),
        code: generateLocationMissionCode({
          destinations: original.destinations,
          startDate: original.startDate,
          signedDate: original.signedDate,
          existingCodes: missions.map((m) => m.code),
        }),
        title: `${original.title} (ចម្លង)`,
        status: 'draft',
        digitalSignatureDataUrl: undefined,
        officialStampDataUrl: undefined,
        signedByName: undefined,
        signedAt: undefined,
        createdAt: new Date().toISOString(),
      };
      saveMissionsToStorage([duplicate, ...missions]);
      if (cloudUid) {
        void saveMissionToCloud(cloudUid, duplicate, false).catch((err) =>
          setCloudSyncError(err instanceof Error ? err.message : String(err))
        );
      }
      setView('list');
    }
  };

  const handleUpdateStatus = (id: string, status: MissionOrder['status']) => {
    const nowIso = new Date().toISOString();
    let updatedMission: MissionOrder | null = null;
    const nextList = missions.map((m) => {
      if (m.id !== id) return m;
      updatedMission = {
        ...m,
        status,
        approvalHistory: {
          ...(m.approvalHistory || {}),
          [status]: nowIso,
        },
      };
      return updatedMission;
    });
    saveMissionsToStorage(nextList);
    if (cloudUid && updatedMission) {
      void saveMissionToCloud(
        cloudUid,
        updatedMission,
        cloudMissionIdsRef.current.has(id)
      ).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
  };

  const handleUpdateBranchCheckIns = (
    missionId: string,
    branchCheckIns: BranchPinCheckIn[]
  ) => {
    let updatedMission: MissionOrder | null = null;
    const nextList = missions.map((m) => {
      if (m.id !== missionId) return m;
      updatedMission = { ...m, branchCheckIns };
      return updatedMission;
    });
    saveMissionsToStorage(nextList);
    if (cloudUid && updatedMission) {
      void saveMissionToCloud(
        cloudUid,
        updatedMission,
        cloudMissionIdsRef.current.has(missionId)
      ).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
  };

  const handleUpdateMissionSignature = (
    missionId: string,
    sig: {
      digitalSignatureDataUrl?: string;
      officialStampDataUrl?: string;
      signedByName?: string;
      signedAt?: string;
      saveAsDefault?: boolean;
    }
  ) => {
    let updatedMission: MissionOrder | null = null;
    const nextList = missions.map((m) => {
      if (m.id !== missionId) return m;
      updatedMission = {
        ...m,
        digitalSignatureDataUrl: sig.digitalSignatureDataUrl,
        officialStampDataUrl: sig.officialStampDataUrl,
        signedByName: sig.signedByName,
        signedAt: sig.signedAt,
      };
      return updatedMission;
    });
    saveMissionsToStorage(nextList);
    if (cloudUid && updatedMission) {
      void saveMissionToCloud(
        cloudUid,
        updatedMission,
        cloudMissionIdsRef.current.has(missionId)
      ).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
    if (sig.saveAsDefault) {
      saveSettingsToStorage({
        ...settings,
        savedSignatureDataUrl: sig.digitalSignatureDataUrl,
        savedStampDataUrl: sig.officialStampDataUrl,
      });
    }
  };

  const handleImportBackup = (
    importedMissions: MissionOrder[],
    importedExpenses: DailyExpense[]
  ) => {
    saveMissionsToStorage(importedMissions);
    saveExpensesToStorage(importedExpenses);
    if (cloudUid) {
      void batchSyncToCloud({
        uid: cloudUid,
        missions: importedMissions,
        expenses: importedExpenses,
        existingMissionIds: cloudMissionIdsRef.current,
        existingExpenseIds: cloudExpenseIdsRef.current,
        settingsExistsInCloud: hasCloudSettingsRef.current,
      }).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
  };

  const handleClearAllData = () => {
    saveMissionsToStorage([]);
    saveExpensesToStorage([]);
    setSelectedMissionId(null);
    setPreselectedExpenseMissionId(undefined);
    if (cloudUid) {
      void clearUserCloudData(
        cloudUid,
        Array.from(cloudMissionIdsRef.current),
        Array.from(cloudExpenseIdsRef.current)
      ).catch((err) => setCloudSyncError(err instanceof Error ? err.message : String(err)));
    }
  };

  const selectedMission = missions.find((m) => m.id === selectedMissionId);

  const navigateTo = (target: AppView, missionId?: string) => {
    if (missionId) {
      setSelectedMissionId(missionId);
    } else if (
      target !== 'edit' &&
      target !== 'preview' &&
      target !== 'expense-summary' &&
      target !== 'printable-summary'
    ) {
      setSelectedMissionId(null);
    }
    if (target !== 'expenses') {
      setPreselectedExpenseMissionId(undefined);
    }
    if (target !== 'dashboard-expenses') {
      setExpandedDashboardExpenseId(undefined);
    }
    setView(target);
    setMobileDrawerOpen(false);
  };

  const handleDashboardNavigate = (
    targetView:
      | 'analytics'
      | 'reports'
      | 'dashboard-expenses'
      | 'list'
      | 'create'
      | 'edit'
      | 'settings'
      | 'expenses'
      | 'expense-summary'
      | string,
    missionId?: string
  ) => {
    if (targetView === 'expense-summary' && missionId) {
      navigateTo('expense-summary', missionId);
    } else if (targetView === 'edit' && missionId) {
      navigateTo('edit', missionId);
    } else if (targetView === 'dashboard-expenses') {
      setExpandedDashboardExpenseId(missionId);
      setView('dashboard-expenses');
      setMobileDrawerOpen(false);
    } else if (missionId) {
      navigateTo('preview', missionId);
    } else {
      navigateTo(targetView as AppView);
    }
  };

  const lang = settings.languageMode;
  const t = (kh: string, en: string) => tr(lang, kh, en);

  const handleLanguageChange = (mode: AppSettings['languageMode']) => {
    saveSettingsToStorage({ ...settings, languageMode: mode });
  };

  const isDarkMode = settings.theme !== 'light';
  const handleToggleTheme = () => {
    saveSettingsToStorage({ ...settings, theme: isDarkMode ? 'light' : 'dark' });
  };

  const budgetThreshold = normalizeThresholdPercent(settings.budgetWarningThresholdPercent);
  const budgetAlerts = useMemo(
    () =>
      buildBudgetAlerts(
        missions,
        dailyExpenses,
        settings.defaultExchangeRate,
        budgetThreshold
      ),
    [missions, dailyExpenses, settings.defaultExchangeRate, budgetThreshold]
  );

  const handleMarkAllBudgetAlertsRead = () => {
    const nextSigs = Array.from(
      new Set([...readAlertSignatures, ...budgetAlerts.map((a) => a.signature)])
    ).slice(-100);
    setReadAlertSignatures(nextSigs);
    try {
      localStorage.setItem('cambodia_read_budget_alert_sigs', JSON.stringify(nextSigs));
    } catch {
      // ignore storage failure
    }
  };

  const paymentQrConfig: PaymentQrConfig = {
    paymentQrDataUrl: settings.paymentQrDataUrl,
    paymentQrLink: settings.paymentQrLink,
    paymentQrBankName: settings.paymentQrBankName,
    paymentQrAccountName: settings.paymentQrAccountName,
    paymentQrAccountNumber: settings.paymentQrAccountNumber,
  };

  const handleSavePaymentQrConfig = (cfg: PaymentQrConfig) => {
    saveSettingsToStorage({
      ...settings,
      paymentQrDataUrl: cfg.paymentQrDataUrl,
      paymentQrLink: cfg.paymentQrLink,
      paymentQrBankName: cfg.paymentQrBankName,
      paymentQrAccountName: cfg.paymentQrAccountName,
      paymentQrAccountNumber: cfg.paymentQrAccountNumber,
    });
  };

  // Ordered Enterprise Sidebar Navigation Groups
  const navGroups: {
    groupLabel: string;
    items: {
      id: AppView;
      label: string;
      icon: React.ReactNode;
      count?: number;
      activeMatch?: AppView[];
    }[];
  }[] = [
    {
      groupLabel: t('០១. ការវិភាគ និងរបាយការណ៍', '01. Insights & Reports'),
      items: [
        {
          id: 'dashboard',
          label: t('ផ្ទាំងគ្រប់គ្រង', 'Dashboard'),
          icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'analytics',
          label: t('វិភាគទិន្នន័យ', 'Analytics'),
          icon: <Database className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'reports',
          label: t('របាយការណ៍ប្រចាំខែ', 'Monthly Reports'),
          icon: <BarChart3 className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'dashboard-expenses',
          label: t('ចំណាយ', 'Expenses'),
          icon: <Wallet className="w-4 h-4 shrink-0" />,
          count: dailyExpenses.length,
        },
      ],
    },
    {
      groupLabel: t('០២. ប្រតិបត្តិការបេសកកម្ម', '02. Operations'),
      items: [
        {
          id: 'list',
          label: t('បញ្ជីលិខិតបញ្ជា', 'Mission Orders'),
          icon: <ClipboardList className="w-4 h-4 shrink-0" />,
          count: missions.length,
          activeMatch: ['list', 'preview', 'expense-summary', 'printable-summary'],
        },
        {
          id: 'map',
          label: t('ផែនទីបេសកកម្ម', 'Mission Map'),
          icon: <MapPin className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'create',
          label: t('បង្កើតលិខិតថ្មី', 'New Mission'),
          icon: <PlusCircle className="w-4 h-4 shrink-0" />,
          activeMatch: ['create', 'edit'],
        },
        {
          id: 'expenses',
          label: t('កត់ត្រា', 'Record'),
          icon: <Wallet className="w-4 h-4 shrink-0" />,
          count: dailyExpenses.length,
        },
      ],
    },
    {
      groupLabel: t('០៣. រដ្ឋបាល និងការកំណត់', '03. Administration'),
      items: [
        {
          id: 'settings',
          label: t('ការកំណត់ប្រព័ន្ធ', 'Settings'),
          icon: <Settings className="w-4 h-4 shrink-0" />,
        },
      ],
    },
  ];

  // Contextual Breadcrumb Trail for Top Header
  const getBreadcrumbs = (): { section: string; current: string; detail?: string } => {
    switch (view) {
      case 'dashboard':
        return { section: t('ការវិភាគ', 'Insights'), current: t('ផ្ទាំងគ្រប់គ្រង', 'Dashboard') };
      case 'analytics':
        return { section: t('ការវិភាគ', 'Insights'), current: t('វិភាគទិន្នន័យសរុប', 'All-Data Analytics') };
      case 'reports':
        return { section: t('ការវិភាគ', 'Insights'), current: t('របាយការណ៍ប្រចាំខែ', 'Monthly Reports') };
      case 'list':
        return { section: t('ប្រតិបត្តិការ', 'Operations'), current: t('បញ្ជីលិខិតបញ្ជា', 'Mission Orders') };
      case 'map':
        return { section: t('ប្រតិបត្តិការ', 'Operations'), current: t('ផែនទីបេសកកម្ម', 'Mission Map') };
      case 'create':
        return { section: t('ប្រតិបត្តិការ', 'Operations'), current: t('បង្កើតលិខិតថ្មី', 'New Mission') };
      case 'edit':
        return {
          section: t('ប្រតិបត្តិការ', 'Operations'),
          current: t('កែសម្រួលលិខិត', 'Edit Mission'),
          detail: selectedMission?.code || selectedMission?.title,
        };
      case 'preview':
        return {
          section: t('ប្រតិបត្តិការ', 'Operations'),
          current: t('ទម្រង់លិខិតផ្លូវការ', 'Official Letter'),
          detail: selectedMission?.code || selectedMission?.title,
        };
      case 'expense-summary':
        return {
          section: t('ប្រតិបត្តិការ', 'Operations'),
          current: t('សង្ខេបចំណាយបេសកកម្ម', 'Expense Summary'),
          detail: selectedMission?.code || selectedMission?.title,
        };
      case 'printable-summary':
        return {
          section: t('ប្រតិបត្តិការ', 'Operations'),
          current: t('ទំព័រសង្ខេបបោះពុម្ព', 'Printable Summary'),
          detail: selectedMission?.code || selectedMission?.title,
        };
      case 'dashboard-expenses':
        return { section: t('ការវិភាគ', 'Insights'), current: t('ចំណាយ', 'Expenses') };
      case 'expenses':
        return { section: t('ប្រតិបត្តិការ', 'Operations'), current: t('កត់ត្រា', 'Record') };
      case 'settings':
        return { section: t('រដ្ឋបាល', 'Admin'), current: t('ការកំណត់ប្រព័ន្ធ', 'Settings') };
    }
  };

  const breadcrumbs = getBreadcrumbs();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full glass-sidebar text-slate-900 dark:text-slate-200 transition-colors">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.12] shrink-0">
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer min-w-0"
        >
          <img
            src="/logo.png"
            alt={t('ទម្រង់ចុះបេសកកម្ម', 'Mission Orders')}
            className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-amber-500/40 shadow-sm"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
              {t('ទម្រង់ចុះបេសកកម្ម', 'Mission Orders')}
            </div>
            <div className="text-[10px] text-amber-600 dark:text-amber-400/90 font-medium whitespace-nowrap truncate">
              {t('តាមដានបេសកកម្ម និងថវិកា', 'Mission Tracking & Budget')}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Ordered Navigation Groups */}
      <nav aria-label="Primary Sidebar" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {navGroups.map((group) => (
          <div key={group.groupLabel} className="space-y-1.5">
            <div className="px-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400/80 tracking-tight">
              {group.groupLabel}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = item.activeMatch
                  ? item.activeMatch.includes(view)
                  : view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-b from-amber-400/25 via-amber-500/15 to-amber-600/10 text-amber-800 dark:text-amber-300 font-semibold border border-amber-500/35 shadow-[0_4px_14px_rgba(245,158,11,0.12),inset_0_1px_0_rgba(255,255,255,0.35)]'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.08] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={
                          isActive
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {item.icon}
                      </span>
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          isActive
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quiet Sidebar Organization Context Footer */}
      <div className="px-4 py-4 border-t border-slate-200/70 dark:border-white/[0.12] space-y-1 shrink-0">
        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
          {formatOrgPresetName(settings.defaultOrganization, lang)}
        </div>
        <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
          {formatOrgPresetName(settings.defaultSubOrganization, lang)}
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-0.5">
          $1 = {settings.defaultExchangeRate.toLocaleString()} ៛ ·{' '}
          {getCurrencyShortLabel(settings.defaultCurrency, lang)}
        </div>
      </div>
    </div>
  );

  const appShell = (
    <div className="relative min-h-screen bg-[#EAF0F6] dark:bg-[#090C13] text-slate-900 dark:text-slate-200 font-sans flex flex-col transition-colors print:min-h-0 print:bg-white print:text-black print:block">
      {/* Subtle atmospheric backdrop layer so frosted glass cards refract ambient depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden"
      >
        <div className="absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full bg-teal-400/20 dark:bg-teal-500/14 blur-[120px]" />
        <div className="absolute top-1/4 -right-32 w-[480px] h-[480px] rounded-full bg-sky-400/20 dark:bg-sky-500/12 blur-[130px]" />
        <div className="absolute -bottom-36 left-1/3 w-[520px] h-[420px] rounded-full bg-amber-300/20 dark:bg-amber-500/10 blur-[130px]" />
      </div>

      {gmpQuotaExceeded && (
        <div className="relative z-50 bg-amber-50/90 backdrop-blur-md border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 shadow-sm print:hidden">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="relative z-10 flex-1 flex min-w-0 print:block">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/80 dark:border-white/[0.16] z-30 print:hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 dark:bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full border-r border-white/80 dark:border-white/[0.16] z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Workspace Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64 print:pl-0 print:block">
        {/* Enterprise Top Breadcrumb & Action Bar */}
        <header className="h-[52px] md:h-16 sticky top-0 z-20 glass-header border-b border-white/80 dark:border-white/[0.16] print:hidden">
          <div className="h-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: Drawer Trigger + Breadcrumbs */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="hidden md:flex lg:hidden p-2 -ml-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05] rounded-xl transition cursor-pointer shrink-0 min-h-[38px] min-w-[38px] items-center justify-center"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="lg:hidden shrink-0 cursor-pointer"
                aria-label={t('ទម្រង់ចុះបេសកកម្ម', 'Mission Orders')}
              >
                <img
                  src="/logo.png"
                  alt={t('ទម្រង់ចុះបេសកកម្ម', 'Mission Orders')}
                  className="w-7 h-7 rounded-full object-cover ring-1 ring-amber-500/40"
                />
              </button>

              <div className="flex items-center gap-1.5 text-xs min-w-0">
                <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                  {breadcrumbs.section}
                </span>
                <ChevronRight className="hidden sm:inline w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                <span className="font-semibold text-slate-900 dark:text-white whitespace-nowrap truncate text-[13px] sm:text-xs">
                  {breadcrumbs.current}
                </span>
                {breadcrumbs.detail && (
                  <>
                    <ChevronRight className="hidden md:inline w-3.5 h-3.5 text-slate-400 dark:text-slate-600 shrink-0" />
                    <span className="hidden md:inline text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                      {breadcrumbs.detail}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Right: Notifications + Cloud Sync + Instant Language Switcher + Primary Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <BudgetNotificationCenter
                alerts={budgetAlerts}
                readSignatures={readAlertSignatures}
                currency={settings.defaultCurrency}
                exchangeRate={settings.defaultExchangeRate}
                languageMode={lang}
                onMarkAllRead={handleMarkAllBudgetAlertsRead}
                onInspectMission={(id) => navigateTo('expense-summary', id)}
                onOpenSettings={() => navigateTo('settings')}
              />

              <PWAInstallButton languageMode={lang} />

              {cloudUser ? (
                <button
                  type="button"
                  onClick={() => navigateTo('settings')}
                  title={
                    cloudUser.email
                      ? `${t('បានភ្ជាប់ Cloud Sync', 'Cloud Sync Active')}: ${cloudUser.email}`
                      : t('បានភ្ជាប់ Cloud Sync', 'Cloud Sync Active')
                  }
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/25 transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {cloudSyncBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5" />
                  )}
                  <span className="max-w-[110px] truncate">
                    {cloudUser.displayName?.split(' ')[0] || t('Cloud រួចរាល់', 'Synced')}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleCloudSignIn()}
                  disabled={!authReady || cloudSyncBusy}
                  title={t('ភ្ជាប់គណនី Google ដើម្បីរក្សាទុកទិន្នន័យលើ Cloud', 'Sign in with Google for Cloud Sync')}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold glass-subpanel text-slate-700 dark:text-slate-200 hover:border-amber-500/40 transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {cloudSyncBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>{t('ភ្ជាប់ Cloud', 'Cloud Sync')}</span>
                </button>
              )}

              {/* Instant Language Switcher (ខ្មែរ / ខ្មែរ·EN / EN) */}
              <div
                role="group"
                aria-label={t('ប្តូរភាសា', 'Switch Language')}
                className="flex items-center gap-0.5 p-0.5 glass-subpanel rounded-xl"
              >
                <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ml-1.5 mr-0.5 hidden sm:block shrink-0" />
                {(
                  [
                    { key: 'km', label: 'ខ្មែរ', title: 'ភាសាខ្មែរ (Khmer)' },
                    { key: 'bilingual', label: 'ខ្មែរ·EN', title: 'ទ្វេភាសា (Bilingual)' },
                    { key: 'en', label: 'EN', title: 'English Only' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.title}
                    onClick={() => handleLanguageChange(opt.key)}
                    className={`px-1.5 sm:px-2 py-1 text-[10.5px] sm:text-[11px] font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                      lang === opt.key
                        ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black font-bold shadow-[0_2px_8px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)]'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  exportFullWorkbookToExcel(missions, dailyExpenses, settings.defaultExchangeRate, lang)
                }
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.12] transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{t('នាំចេញ Excel', 'Export Excel')}</span>
              </button>

              <button
                type="button"
                onClick={() => navigateTo('create')}
                className="hidden md:flex items-center gap-1.5 px-3 py-2 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black rounded-xl text-xs font-bold border border-white/40 shadow-[0_6px_16px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.5)] transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>{t('បង្កើតថ្មី', 'New Mission')}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={isDarkMode ? t('ប្ដូរទៅទម្រង់ភ្លឺ', 'Switch to Light Mode') : t('ប្ដូរទៅទម្រង់ងងឹត', 'Switch to Dark Mode')}
                title={isDarkMode ? t('ប្ដូរទៅទម្រង់ភ្លឺ (Light Mode)', 'Switch to Light Mode') : t('ប្ដូរទៅទម្រង់ងងឹត (Dark Mode)', 'Switch to Dark Mode')}
                className="flex items-center justify-center gap-1.5 px-2 sm:px-3 py-2 min-h-[36px] min-w-[36px] glass-subpanel hover:bg-white/80 dark:hover:bg-white/[0.14] text-amber-600 dark:text-amber-400 border border-amber-500/35 rounded-xl text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isDarkMode ? (
                  <>
                    <Sun className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline text-slate-700 dark:text-slate-200">{t('ភ្លឺ', 'Light')}</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline text-slate-700 dark:text-slate-200">{t('ងងឹត', 'Dark')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8 pb-24 lg:pb-8 print:max-w-none print:p-0 print:m-0">
          {view === 'dashboard' && (
            <Dashboard
              missions={missions}
              dailyExpenses={dailyExpenses}
              settings={settings}
              onNavigate={handleDashboardNavigate}
            />
          )}

          {view === 'analytics' && (
            <AllDataAnalytics
              missions={missions}
              dailyExpenses={dailyExpenses}
              defaultExchangeRate={settings.defaultExchangeRate}
              defaultCurrency={settings.defaultCurrency}
              languageMode={lang}
              theme={settings.theme}
              onViewMission={(id) => navigateTo('preview', id)}
              onViewExpenseSummary={(id) => navigateTo('expense-summary', id)}
              onEditMission={(id) => navigateTo('edit', id)}
              onNavigateExpenses={() => navigateTo('expenses')}
            />
          )}

          {view === 'reports' && (
            <MonthlyReports
              missions={missions}
              dailyExpenses={dailyExpenses}
              defaultExchangeRate={settings.defaultExchangeRate}
              defaultCurrency={settings.defaultCurrency}
              languageMode={lang}
              theme={settings.theme}
              onViewMissionSummary={(id) => navigateTo('expense-summary', id)}
              onNavigateExpenses={() => navigateTo('expenses')}
            />
          )}

          {view === 'dashboard-expenses' && (
            <DashboardExpensesView
              expenses={dailyExpenses}
              missions={missions}
              defaultExchangeRate={settings.defaultExchangeRate}
              defaultCurrency={settings.defaultCurrency}
              languageMode={lang}
              theme={settings.theme}
              savedSignatureDataUrl={settings.savedSignatureDataUrl}
              savedStampDataUrl={settings.savedStampDataUrl}
              initialExpandedExpenseId={expandedDashboardExpenseId}
              onBackToDashboard={() => navigateTo('dashboard')}
              onViewMissionSummary={(id) => navigateTo('expense-summary', id)}
            />
          )}

          {view === 'list' && (
            <MissionList
              missions={missions}
              dailyExpenses={dailyExpenses}
              exchangeRate={settings.defaultExchangeRate}
              warningThresholdPercent={budgetThreshold}
              languageMode={lang}
              onView={(id) => navigateTo('preview', id)}
              onEdit={(id) => navigateTo('edit', id)}
              onDuplicate={handleDuplicateMission}
              onDelete={handleDeleteMission}
              onUpdateStatus={handleUpdateStatus}
              onViewExpenseSummary={(id) => navigateTo('expense-summary', id)}
              onViewPrintableSummary={(id) => navigateTo('printable-summary', id)}
            />
          )}

          {view === 'map' && (
            <MissionMapView
              missions={missions}
              languageMode={lang}
              theme={settings.theme}
              onViewMission={(id) => navigateTo('preview', id)}
              onViewExpenseSummary={(id) => navigateTo('expense-summary', id)}
              onCreateMission={() => navigateTo('create')}
              onUpdateBranchCheckIns={handleUpdateBranchCheckIns}
            />
          )}

          {(view === 'create' || view === 'edit') && (
            <MissionForm
              initialMission={view === 'edit' ? selectedMission : undefined}
              defaultSettings={settings}
              existingOrganizations={missions.map((m) => m.organization)}
              existingSubOrganizations={missions.map((m) => m.subOrganization)}
              existingMissionCodes={missions
                .filter((m) => m.id !== (view === 'edit' ? selectedMission?.id : ''))
                .map((m) => m.code)}
              onSave={handleSaveMission}
              onCancel={() => navigateTo('list')}
            />
          )}

          {view === 'preview' && selectedMission && (
            <MissionLetterPreview
              mission={selectedMission}
              savedSignatureDataUrl={settings.savedSignatureDataUrl}
              savedStampDataUrl={settings.savedStampDataUrl}
              languageMode={lang}
              onBack={() => navigateTo('list')}
              onUpdateStatus={handleUpdateStatus}
              onUpdateSignature={handleUpdateMissionSignature}
              onViewExpenseSummary={(id) => navigateTo('expense-summary', id)}
              onViewPrintableSummary={(id) => navigateTo('printable-summary', id)}
            />
          )}

          {view === 'expense-summary' && selectedMission && (
            <MissionExpenseSummary
              mission={selectedMission}
              missions={missions}
              expenses={dailyExpenses}
              defaultExchangeRate={settings.defaultExchangeRate}
              defaultCurrency={settings.defaultCurrency}
              budgetWarningThresholdPercent={budgetThreshold}
              paymentQrConfig={paymentQrConfig}
              languageMode={lang}
              theme={settings.theme}
              onSelectMission={(id) => setSelectedMissionId(id)}
              onBack={() => navigateTo('list')}
              onViewLetter={() => setView('preview')}
              onViewPrintableSummary={() => setView('printable-summary')}
              onAddExpenseForMission={(id) => {
                setPreselectedExpenseMissionId(id);
                setView('expenses');
              }}
            />
          )}

          {view === 'printable-summary' && selectedMission && (
            <MissionPrintableSummary
              mission={selectedMission}
              missions={missions}
              expenses={dailyExpenses}
              defaultExchangeRate={settings.defaultExchangeRate}
              languageMode={lang}
              onSelectMission={(id) => setSelectedMissionId(id)}
              onBack={() => navigateTo('list')}
              onViewLetter={() => setView('preview')}
              onViewFullSummary={() => setView('expense-summary')}
              onAddExpenseForMission={(id) => {
                setPreselectedExpenseMissionId(id);
                setView('expenses');
              }}
            />
          )}

          {view === 'expenses' && (
            <DailyExpenses
              expenses={dailyExpenses}
              missions={missions}
              initialMissionId={preselectedExpenseMissionId}
              defaultExchangeRate={settings.defaultExchangeRate}
              defaultCurrency={settings.defaultCurrency}
              budgetWarningThresholdPercent={budgetThreshold}
              paymentQrConfig={paymentQrConfig}
              onSavePaymentQrConfig={handleSavePaymentQrConfig}
              languageMode={lang}
              savedSignatureDataUrl={settings.savedSignatureDataUrl}
              savedStampDataUrl={settings.savedStampDataUrl}
              onSaveDefaultSignature={(sig) =>
                saveSettingsToStorage({
                  ...settings,
                  savedSignatureDataUrl: sig.digitalSignatureDataUrl,
                  savedStampDataUrl: sig.officialStampDataUrl,
                })
              }
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onBatchUpdateExpenses={handleBatchUpdateExpenses}
              onDeleteExpense={handleDeleteExpense}
              onRenamePerson={handleRenamePerson}
              onViewMissionSummary={(id) => navigateTo('expense-summary', id)}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              settings={settings}
              missions={missions}
              dailyExpenses={dailyExpenses}
              cloudUser={cloudUser}
              authReady={authReady}
              cloudConnected={cloudConnected}
              cloudSyncBusy={cloudSyncBusy}
              cloudSyncError={cloudSyncError}
              cloudMissionCount={cloudMissionIds.size}
              cloudExpenseCount={cloudExpenseIds.size}
              onCloudSignIn={handleCloudSignIn}
              onCloudSignOut={handleCloudSignOut}
              onPushLocalToCloud={handlePushLocalToCloud}
              onSaveSettings={saveSettingsToStorage}
              onImportBackup={handleImportBackup}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>

        {/* Quiet Copyright Footer - HIDDEN IN PRINT */}
        <footer className="border-t border-slate-200/70 dark:border-white/[0.12] py-4 pb-24 lg:pb-4 px-4 sm:px-6 lg:px-8 print:hidden text-slate-500 dark:text-slate-400 text-xs">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>
                {t('ប្រព័ន្ធគ្រប់គ្រងលិខិតបញ្ជាបេសកកម្ម និងថវិកា', 'MissionOps Enterprise Suite')}
              </span>
            </div>
            <span className="font-mono tabular-nums text-slate-500">© 2026</span>
          </div>
        </footer>
      </div>

      {/* Floating Pill Mobile/Tablet Navigation Bar (<1024px) */}
      <FloatingPillNavbar
        currentView={view}
        languageMode={lang}
        theme={settings.theme}
        onNavigate={(target) => navigateTo(target)}
      />

      <BudgetToastStack
        toasts={budgetToasts}
        currency={settings.defaultCurrency}
        exchangeRate={settings.defaultExchangeRate}
        languageMode={lang}
        onDismiss={(toastId) =>
          setBudgetToasts((prev) => prev.filter((item) => item.toastId !== toastId))
        }
        onInspectMission={(missionId, toastId) => {
          setBudgetToasts((prev) => prev.filter((item) => item.toastId !== toastId));
          navigateTo('expense-summary', missionId);
        }}
      />
      </div>
    </div>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return appShell;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language={lang === 'km' ? 'km' : 'en'}
      region="KH"
      libraries={['marker', 'routes']}
      onError={(err) => {
        if (isQuotaExceededError(err)) {
          setGmpQuotaExceeded(true);
        }
      }}
    >
      {appShell}
    </APIProvider>
  );
}
