/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CAMBODIA_PROVINCES,
  DailyExpense,
  DESCRIPTION_PRESETS,
  EXPENSE_CATEGORIES,
  ExpenseCategory,
  LOCATION_PRESETS,
  MissionOrder,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../types';
import { getDistrictsForProvince } from '../data/cambodiaDistricts';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Filter,
  Landmark,
  Layers,
  List,
  Loader2,
  MapPin,
  PenTool,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { exportExpensesOnlyToExcel } from '../utils/excelExport';
import {
  buildPersonSplitSummaries,
  exportCombinedExpensesPdf,
  exportPerPersonSplitPdf,
  getExpensePersonShare,
  hasCustomSplitAmounts,
} from '../utils/pdfExport';
import {
  formatDistrictName,
  formatLocalizedDate,
  formatOrgPresetName,
  formatProvinceName,
  getCategoryLabel,
  getCurrencyShortLabel,
  getDescriptionPresetLabel,
  getLocationPresetLabel,
  getPaymentMethodLabel,
  LanguageMode,
  tr,
} from '../utils/i18n';
import MissionBudgetProgress from './MissionBudgetProgress';
import PaymentQrModal from './PaymentQrModal';
import SignaturePadModal from './SignaturePadModal';
import { computeMissionBudgetMetrics } from '../utils/budgetMetrics';
import {
  hasConfiguredPaymentQr,
  PaymentQrConfig,
  resolvePaymentQrImage,
} from '../utils/paymentQr';

interface DailyExpensesProps {
  expenses: DailyExpense[];
  missions: MissionOrder[];
  initialMissionId?: string;
  defaultExchangeRate?: number;
  defaultCurrency?: 'រៀល' | 'ដុល្លារ';
  languageMode?: LanguageMode;
  savedSignatureDataUrl?: string;
  savedStampDataUrl?: string;
  budgetWarningThresholdPercent?: number;
  paymentQrConfig?: PaymentQrConfig;
  onSavePaymentQrConfig?: (config: PaymentQrConfig) => void;
  onSaveDefaultSignature?: (sig: {
    digitalSignatureDataUrl?: string;
    officialStampDataUrl?: string;
  }) => void;
  onAddExpense: (expense: DailyExpense) => void;
  onUpdateExpense: (expense: DailyExpense) => void;
  onBatchUpdateExpenses?: (expenses: DailyExpense[]) => void;
  onDeleteExpense: (id: string) => void;
  onRenamePerson?: (oldName: string, newName: string) => void;
  onViewMissionSummary?: (missionId: string) => void;
}

const DEFAULT_EXCHANGE_RATE = 4000;

const getTodayISO = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCurrentTimeHHMM = (): string => {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

const formatTimeFromISO = (isoStr?: string): string => {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const compressReceiptImage = (
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        // Fallback: send original base64 if image decode in canvas fails (e.g. HEIC)
        const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
        if (match) {
          resolve({ base64: match[2], mimeType: match[1] || file.type || 'image/jpeg', previewUrl: dataUrl });
        } else {
          reject(new Error('Invalid image data'));
        }
      };
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
          resolve({
            base64: match ? match[2] : '',
            mimeType: match ? match[1] : 'image/jpeg',
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
        const base64 = compressedUrl.split(',')[1] || '';
        resolve({ base64, mimeType: 'image/jpeg', previewUrl: compressedUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

// Date formatting handled by formatLocalizedDate in ../utils/i18n

export default function DailyExpenses({
  expenses,
  missions,
  initialMissionId,
  defaultExchangeRate,
  defaultCurrency,
  languageMode = 'bilingual',
  savedSignatureDataUrl,
  savedStampDataUrl,
  budgetWarningThresholdPercent = 80,
  paymentQrConfig,
  onSavePaymentQrConfig,
  onSaveDefaultSignature,
  onAddExpense,
  onUpdateExpense,
  onBatchUpdateExpenses,
  onDeleteExpense,
  onRenamePerson,
  onViewMissionSummary,
}: DailyExpensesProps) {
  const t = (kh: string, en: string) => tr(languageMode, kh, en);
  const todayISO = getTodayISO();
  const safeExchangeRate =
    defaultExchangeRate && defaultExchangeRate > 0 ? defaultExchangeRate : DEFAULT_EXCHANGE_RATE;

  // Form state (supports both Create & Edit)
  const [isFormOpen, setIsFormOpen] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState<string>(todayISO);
  const [time, setTime] = useState<string>(() => getCurrentTimeHHMM());
  const [isAutoTime, setIsAutoTime] = useState<boolean>(true);
  const [category, setCategory] = useState<ExpenseCategory>('ហូបចុក');
  const [description, setDescription] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [currency, setCurrency] = useState<'រៀល' | 'ដុល្លារ'>(defaultCurrency || 'រៀល');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('សាច់ប្រាក់');
  const [province, setProvince] = useState<string>('');
  const [district, setDistrict] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [missionId, setMissionId] = useState<string>(initialMissionId || '');
  const [receiptNote, setReceiptNote] = useState<string>('');
  const [isSplit, setIsSplit] = useState<boolean>(false);
  const [splitCount, setSplitCount] = useState<number>(2);
  const [splitWith, setSplitWith] = useState<string[]>([]);
  const [splitNameInput, setSplitNameInput] = useState<string>('');
  const [splitAmounts, setSplitAmounts] = useState<Record<string, string>>({});
  const [hasCustomSplits, setHasCustomSplits] = useState<boolean>(false);
  const [lastEditedSplitPerson, setLastEditedSplitPerson] = useState<string | null>(null);
  const [paidBy, setPaidBy] = useState<string>('');
  const [isSettled, setIsSettled] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  // Filter & view state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [datePreset, setDatePreset] = useState<'all' | 'today' | 'week' | 'month' | 'custom'>('all');
  const [customDate, setCustomDate] = useState<string>(todayISO);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [missionFilter, setMissionFilter] = useState<string>(initialMissionId || 'All');
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'ledger' | 'split-summary'>('ledger');
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrInitialPersonName, setQrInitialPersonName] = useState<string | undefined>(undefined);
  const [localQrConfig, setLocalQrConfig] = useState<PaymentQrConfig>(paymentQrConfig || {});
  const [pdfSignatureDataUrl, setPdfSignatureDataUrl] = useState<string | undefined>(
    savedSignatureDataUrl
  );
  const [pdfStampDataUrl, setPdfStampDataUrl] = useState<string | undefined>(savedStampDataUrl);
  const [pdfSignedByName, setPdfSignedByName] = useState<string | undefined>(() => {
    try {
      return localStorage.getItem('cambodia_expense_pdf_signer_name') || undefined;
    } catch {
      return undefined;
    }
  });

  useEffect(() => {
    setPdfSignatureDataUrl(savedSignatureDataUrl);
  }, [savedSignatureDataUrl]);

  useEffect(() => {
    setPdfStampDataUrl(savedStampDataUrl);
  }, [savedStampDataUrl]);

  useEffect(() => {
    if (paymentQrConfig) {
      setLocalQrConfig(paymentQrConfig);
    }
  }, [paymentQrConfig]);

  const activeQrConfig = paymentQrConfig || localQrConfig;

  // AI auto-categorization state
  const [isAutoCategorizeEnabled, setIsAutoCategorizeEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cambodia_ai_auto_categorize') !== 'false';
    } catch {
      return true;
    }
  });
  const [manualCategoryOverride, setManualCategoryOverride] = useState<boolean>(false);
  const [isCategorizingAi, setIsCategorizingAi] = useState<boolean>(false);
  const [aiCategoryBadge, setAiCategoryBadge] = useState<ExpenseCategory | null>(null);
  const [aiCategorizeError, setAiCategorizeError] = useState<string | null>(null);
  const lastAnalyzedDescriptionRef = useRef<string>('');
  const categorizeAbortRef = useRef<AbortController | null>(null);
  const skipNextAutoCategorizeRef = useRef<boolean>(false);

  // AI Receipt Photo Scanner state
  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const [isScanningReceipt, setIsScanningReceipt] = useState<boolean>(false);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [scanReceiptError, setScanReceiptError] = useState<string | null>(null);
  const [scanReceiptSuccess, setScanReceiptSuccess] = useState<boolean>(false);

  // Editable names state (quick-pick payer list, split participant rows, summary rows)
  const [customQuickNames, setCustomQuickNames] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('cambodia_custom_quick_people');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [hiddenQuickNames, setHiddenQuickNames] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('cambodia_hidden_quick_people');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [isEditingQuickNames, setIsEditingQuickNames] = useState(false);
  const [editingQuickNameTarget, setEditingQuickNameTarget] = useState<string | null>(null);
  const [editingQuickNameValue, setEditingQuickNameValue] = useState('');
  const [newQuickNameInput, setNewQuickNameInput] = useState('');
  const [editingSplitPersonTarget, setEditingSplitPersonTarget] = useState<string | null>(null);
  const [editingSplitPersonValue, setEditingSplitPersonValue] = useState('');
  const [editingSummaryPersonTarget, setEditingSummaryPersonTarget] = useState<string | null>(null);
  const [editingSummaryPersonValue, setEditingSummaryPersonValue] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem('cambodia_ai_auto_categorize', String(isAutoCategorizeEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [isAutoCategorizeEnabled]);

  useEffect(() => {
    return () => {
      categorizeAbortRef.current?.abort();
    };
  }, []);

  const runAiCategorize = async (rawDesc: string, force = false) => {
    const cleanDesc = rawDesc.trim();
    if (!cleanDesc || (!force && cleanDesc.length < 2)) return;
    if (force) {
      setManualCategoryOverride(false);
    }

    categorizeAbortRef.current?.abort();
    const controller = new AbortController();
    categorizeAbortRef.current = controller;

    setIsCategorizingAi(true);
    setAiCategorizeError(null);

    try {
      const response = await fetch('/api/ai/categorize-expense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: cleanDesc }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as {
        category?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string' && data.error
            ? data.error
            : tr(languageMode, 'មិនអាចវិភាគប្រភេទដោយ AI បានទេ។', 'Could not analyze category with AI.')
        );
      }

      if (
        typeof data?.category === 'string' &&
        EXPENSE_CATEGORIES.includes(data.category as ExpenseCategory)
      ) {
        const matched = data.category as ExpenseCategory;
        setCategory(matched);
        setAiCategoryBadge(matched);
        lastAnalyzedDescriptionRef.current = cleanDesc;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setAiCategorizeError(
        err?.message ||
          tr(languageMode, 'មានបញ្ហាក្នុងការវិភាគប្រភេទដោយ AI។', 'Failed to categorize expense with AI.')
      );
    } finally {
      if (categorizeAbortRef.current === controller) {
        categorizeAbortRef.current = null;
        setIsCategorizingAi(false);
      }
    }
  };

  useEffect(() => {
    if (skipNextAutoCategorizeRef.current) {
      skipNextAutoCategorizeRef.current = false;
      return;
    }
    const cleanDesc = description.trim();
    if (!cleanDesc) {
      lastAnalyzedDescriptionRef.current = '';
      if (!editingId) {
        setManualCategoryOverride(false);
      }
      setAiCategoryBadge(null);
      return;
    }
    if (!isAutoCategorizeEnabled || manualCategoryOverride || editingId) return;
    if (cleanDesc.length < 2) return;
    if (cleanDesc === lastAnalyzedDescriptionRef.current) return;

    const timer = window.setTimeout(() => {
      void runAiCategorize(cleanDesc);
    }, 500);

    return () => window.clearTimeout(timer);
  }, [description, isAutoCategorizeEnabled, manualCategoryOverride, editingId]);

  const handleReceiptFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (receiptInputRef.current) receiptInputRef.current.value = '';

    setScanReceiptError(null);
    setScanReceiptSuccess(false);
    setIsScanningReceipt(true);
    setFormError('');

    try {
      const { base64, mimeType, previewUrl } = await compressReceiptImage(file);
      setReceiptPreviewUrl(previewUrl);

      const response = await fetch('/api/ai/scan-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        description?: string;
        category?: string;
        amount?: number;
        currency?: 'រៀល' | 'ដុល្លារ';
        date?: string;
        time?: string;
        paymentMethod?: PaymentMethod;
        location?: string;
        receiptNote?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string' && data.error
            ? data.error
            : tr(languageMode, 'មិនអាចស្កេនវិក្កយបត្របានទេ។', 'Could not scan receipt image.')
        );
      }

      skipNextAutoCategorizeRef.current = true;
      setManualCategoryOverride(false);

      if (typeof data.description === 'string' && data.description.trim()) {
        const cleanDesc = data.description.trim();
        setDescription(cleanDesc);
        lastAnalyzedDescriptionRef.current = cleanDesc;
      }
      if (
        typeof data.category === 'string' &&
        EXPENSE_CATEGORIES.includes(data.category as ExpenseCategory)
      ) {
        const matchedCat = data.category as ExpenseCategory;
        setCategory(matchedCat);
        setAiCategoryBadge(matchedCat);
      }
      if (typeof data.amount === 'number' && Number.isFinite(data.amount) && data.amount > 0) {
        setAmount(String(data.amount));
      }
      if (data.currency === 'រៀល' || data.currency === 'ដុល្លារ') {
        setCurrency(data.currency);
      }
      if (typeof data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
        setDate(data.date);
      }
      if (typeof data.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)) {
        setIsAutoTime(false);
        setTime(data.time);
      }
      if (
        typeof data.paymentMethod === 'string' &&
        PAYMENT_METHODS.includes(data.paymentMethod as PaymentMethod)
      ) {
        setPaymentMethod(data.paymentMethod as PaymentMethod);
      }
      if (typeof data.location === 'string' && data.location.trim()) {
        setLocation(data.location.trim());
      }
      if (typeof data.receiptNote === 'string' && data.receiptNote.trim()) {
        setReceiptNote(data.receiptNote.trim());
      }

      setScanReceiptSuccess(true);
    } catch (err: any) {
      setScanReceiptError(
        err?.message ||
          tr(languageMode, 'មានបញ្ហាក្នុងការស្កេនវិក្កយបត្រដោយ AI។', 'Failed to scan receipt with AI.')
      );
    } finally {
      setIsScanningReceipt(false);
    }
  };

  useEffect(() => {
    if (initialMissionId) {
      setMissionId(initialMissionId);
      setMissionFilter(initialMissionId);
      setIsFormOpen(true);
    }
  }, [initialMissionId]);

  const isBackdated = Boolean(date && date < todayISO);

  useEffect(() => {
    if (!isAutoTime || isBackdated || editingId) return;
    const syncClock = () => {
      const nowTime = getCurrentTimeHHMM();
      setTime((prev) => (prev === nowTime ? prev : nowTime));
    };
    syncClock();
    const timer = window.setInterval(syncClock, 1000);
    return () => window.clearInterval(timer);
  }, [isAutoTime, isBackdated, editingId]);

  const missionMap = useMemo(() => {
    const map = new Map<string, MissionOrder>();
    missions.forEach((m) => map.set(m.id, m));
    return map;
  }, [missions]);

  const resetForm = () => {
    categorizeAbortRef.current?.abort();
    categorizeAbortRef.current = null;
    skipNextAutoCategorizeRef.current = false;
    lastAnalyzedDescriptionRef.current = '';
    setManualCategoryOverride(false);
    setIsCategorizingAi(false);
    setAiCategoryBadge(null);
    setAiCategorizeError(null);
    setReceiptPreviewUrl(null);
    setScanReceiptError(null);
    setScanReceiptSuccess(false);
    setEditingId(null);
    setDate(todayISO);
    setIsAutoTime(true);
    setTime(getCurrentTimeHHMM());
    setCategory('ហូបចុក');
    setDescription('');
    setAmount('');
    setCurrency(defaultCurrency || 'រៀល');
    setPaymentMethod('សាច់ប្រាក់');
    setProvince('');
    setDistrict('');
    setLocation('');
    setMissionId('');
    setReceiptNote('');
    setIsSplit(false);
    setSplitCount(2);
    setSplitWith([]);
    setSplitNameInput('');
    setSplitAmounts({});
    setHasCustomSplits(false);
    setLastEditedSplitPerson(null);
    setPaidBy('');
    setIsSettled(false);
    setFormError('');
  };

  const handleStartEdit = (exp: DailyExpense) => {
    setActiveSubTab('ledger');
    categorizeAbortRef.current?.abort();
    categorizeAbortRef.current = null;
    skipNextAutoCategorizeRef.current = true;
    lastAnalyzedDescriptionRef.current = exp.description.trim();
    setManualCategoryOverride(true);
    setIsCategorizingAi(false);
    setAiCategoryBadge(null);
    setAiCategorizeError(null);
    setReceiptPreviewUrl(null);
    setScanReceiptError(null);
    setScanReceiptSuccess(false);
    setEditingId(exp.id);
    setDate(exp.date);
    setIsAutoTime(false);
    setTime(exp.time || formatTimeFromISO(exp.createdAt) || getCurrentTimeHHMM());
    setCategory(exp.category);
    setDescription(exp.description);
    setAmount(String(exp.amount));
    setCurrency(exp.currency);
    setPaymentMethod(exp.paymentMethod);
    setProvince(exp.province || '');
    setDistrict(exp.district || '');
    setLocation(exp.location || '');
    setMissionId(exp.missionId || '');
    setReceiptNote(exp.receiptNote || '');
    setIsSplit(Boolean(exp.isSplit));
    const nextSplitCount =
      exp.splitCount && exp.splitCount >= 2 ? exp.splitCount : Math.max(2, exp.splitWith?.length || 2);
    const nextSplitWith = exp.splitWith ? [...exp.splitWith] : [];
    setSplitCount(nextSplitCount);
    setSplitWith(nextSplitWith);
    setSplitNameInput('');
    if (exp.isSplit && hasCustomSplitAmounts(exp) && nextSplitWith.length > 0) {
      const initialMap: Record<string, string> = {};
      nextSplitWith.forEach((n) => {
        const share = getExpensePersonShare(exp, n);
        initialMap[n] =
          exp.currency === 'រៀល'
            ? String(Math.round(share))
            : String(Number(share.toFixed(2)));
      });
      setSplitAmounts(initialMap);
      setHasCustomSplits(true);
    } else {
      setSplitAmounts({});
      setHasCustomSplits(false);
    }
    setLastEditedSplitPerson(null);
    setPaidBy(exp.paidBy || '');
    setIsSettled(Boolean(exp.isSettled));
    setFormError('');
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedFormMission = missionId ? missionMap.get(missionId) : undefined;

  const persistCustomQuickNames = (next: string[]) => {
    setCustomQuickNames(next);
    localStorage.setItem('cambodia_custom_quick_people', JSON.stringify(next));
  };

  const persistHiddenQuickNames = (next: string[]) => {
    setHiddenQuickNames(next);
    localStorage.setItem('cambodia_hidden_quick_people', JSON.stringify(next));
  };

  const hiddenQuickSet = useMemo(
    () => new Set(hiddenQuickNames.map((n) => n.trim()).filter(Boolean)),
    [hiddenQuickNames]
  );

  // Unique known person names (selected mission team members first, then custom quick-pick, split names, expenses, other missions)
  const knownPeopleNames = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const pushName = (raw?: string) => {
      const clean = (raw || '').trim();
      if (!clean || seen.has(clean) || hiddenQuickSet.has(clean)) return;
      seen.add(clean);
      ordered.push(clean);
    };

    selectedFormMission?.members?.forEach((m) => pushName(m.name));
    customQuickNames.forEach((n) => pushName(n));
    splitWith.forEach((n) => pushName(n));
    expenses.forEach((e) => {
      pushName(e.paidBy);
      e.splitWith?.forEach((n) => pushName(n));
    });
    missions.forEach((m) => {
      m.members?.forEach((mem) => pushName(mem.name));
    });

    return ordered;
  }, [selectedFormMission, customQuickNames, splitWith, expenses, missions, hiddenQuickSet]);

  const renameActiveFormPerson = (rawOld: string, rawNew: string) => {
    const oldName = rawOld.trim();
    const newName = rawNew.trim();
    if (!oldName || !newName || oldName === newName) return;

    if (paidBy.trim() === oldName) {
      setPaidBy(newName);
    }

    if (splitWith.some((n) => n.trim() === oldName)) {
      const nextList = Array.from(
        new Set<string>(splitWith.map((n) => (n.trim() === oldName ? newName : n.trim())).filter(Boolean))
      );
      setSplitWith(nextList);
      setSplitCount((prev) => Math.max(2, prev, nextList.length));

      if (hasCustomSplits) {
        setSplitAmounts((prev) => {
          const updated = { ...prev };
          const oldVal = updated[oldName];
          if (oldVal !== undefined) {
            delete updated[oldName];
            if (updated[newName] !== undefined) {
              const combined = (Number(updated[newName]) || 0) + (Number(oldVal) || 0);
              updated[newName] =
                currency === 'រៀល'
                  ? String(Math.round(combined))
                  : String(Number(combined.toFixed(2)));
            } else {
              updated[newName] = oldVal;
            }
          }
          return updated;
        });
      }
    }

    if (lastEditedSplitPerson === oldName) {
      setLastEditedSplitPerson(newName);
    }

    if (customQuickNames.some((n) => n.trim() === oldName)) {
      const nextCustom = Array.from(
        new Set<string>(
          customQuickNames.map((n) => (n.trim() === oldName ? newName : n.trim())).filter(Boolean)
        )
      );
      persistCustomQuickNames(nextCustom);
    }
    if (hiddenQuickNames.includes(newName)) {
      persistHiddenQuickNames(hiddenQuickNames.filter((n) => n !== newName));
    }
  };

  const handleCommitGlobalRename = (rawOld: string, rawNew: string) => {
    const oldName = rawOld.trim();
    const newName = rawNew.trim();
    if (!oldName || !newName || oldName === newName) {
      setEditingQuickNameTarget(null);
      setEditingSummaryPersonTarget(null);
      return;
    }

    renameActiveFormPerson(oldName, newName);

    if (onRenamePerson) {
      onRenamePerson(oldName, newName);
    } else {
      // Fallback: update expenses locally if onRenamePerson is not provided
      const updated = expenses
        .filter(
          (e) =>
            (e.paidBy || '').trim() === oldName ||
            (e.splitWith || []).some((n) => n.trim() === oldName)
        )
        .map((e) => ({
          ...e,
          paidBy: (e.paidBy || '').trim() === oldName ? newName : e.paidBy,
          splitWith: e.splitWith
            ? Array.from(
                new Set(e.splitWith.map((n) => (n.trim() === oldName ? newName : n.trim())))
              )
            : undefined,
        }));
      applyBatchUpdates(updated);
    }

    setEditingQuickNameTarget(null);
    setEditingQuickNameValue('');
    setEditingSummaryPersonTarget(null);
    setEditingSummaryPersonValue('');
  };

  const handleAddQuickName = () => {
    const clean = newQuickNameInput.trim();
    if (!clean) return;
    if (!customQuickNames.includes(clean)) {
      persistCustomQuickNames([clean, ...customQuickNames]);
    }
    if (hiddenQuickNames.includes(clean)) {
      persistHiddenQuickNames(hiddenQuickNames.filter((n) => n !== clean));
    }
    setNewQuickNameInput('');
  };

  const handleHideQuickName = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    if (customQuickNames.includes(clean)) {
      persistCustomQuickNames(customQuickNames.filter((n) => n !== clean));
    }
    if (!hiddenQuickNames.includes(clean)) {
      persistHiddenQuickNames([...hiddenQuickNames, clean]);
    }
    if (editingQuickNameTarget === clean) {
      setEditingQuickNameTarget(null);
      setEditingQuickNameValue('');
    }
  };

  const handleCommitSplitPersonRename = (oldName: string, rawNew: string) => {
    const cleanNew = rawNew.trim();
    if (!cleanNew || cleanNew === oldName) {
      setEditingSplitPersonTarget(null);
      setEditingSplitPersonValue('');
      return;
    }
    renameActiveFormPerson(oldName, cleanNew);
    setEditingSplitPersonTarget(null);
    setEditingSplitPersonValue('');
  };

  const handleSelectPayer = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPaidBy(clean);
    if (!splitWith.includes(clean)) {
      const next = [...splitWith, clean];
      setSplitWith(next);
      setSplitCount((prev) => Math.max(2, prev, next.length));
      if (hasCustomSplits) {
        setSplitAmounts((prev) => ({ ...prev, [clean]: prev[clean] ?? '0' }));
      }
    }
    setFormError('');
  };

  const handleAddSplitNames = () => {
    const rawParts = splitNameInput
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawParts.length === 0) return;
    const next = [...splitWith];
    const added: string[] = [];
    rawParts.forEach((name) => {
      if (!next.includes(name)) {
        next.push(name);
        added.push(name);
      }
    });
    setSplitWith(next);
    setSplitCount((prev) => Math.max(prev, next.length, 2));
    if (hasCustomSplits && added.length > 0) {
      setSplitAmounts((prev) => {
        const updated = { ...prev };
        added.forEach((n) => {
          if (updated[n] === undefined) updated[n] = '0';
        });
        return updated;
      });
    }
    setSplitNameInput('');
    setFormError('');
  };

  const handleToggleSplitMember = (memberName: string) => {
    const exists = splitWith.includes(memberName);
    const next = exists ? splitWith.filter((n) => n !== memberName) : [...splitWith, memberName];
    setSplitWith(next);
    if (!exists) {
      setSplitCount((prev) => Math.max(prev, next.length, 2));
      if (hasCustomSplits) {
        setSplitAmounts((prev) => ({ ...prev, [memberName]: prev[memberName] ?? '0' }));
      }
    } else {
      if (splitCount === splitWith.length) {
        setSplitCount(Math.max(2, next.length));
      }
      if (hasCustomSplits) {
        setSplitAmounts((prev) => {
          const updated = { ...prev };
          delete updated[memberName];
          return updated;
        });
        if (next.length === 0) setHasCustomSplits(false);
      }
    }
    setFormError('');
  };

  const handleSelectAllMissionMembers = () => {
    if (!selectedFormMission?.members?.length) return;
    const names = selectedFormMission.members.map((m) => m.name.trim()).filter(Boolean);
    const merged = Array.from(new Set([...splitWith, ...names]));
    setSplitWith(merged);
    setSplitCount(Math.max(2, merged.length));
    if (hasCustomSplits) {
      setSplitAmounts((prev) => {
        const updated = { ...prev };
        merged.forEach((n) => {
          if (updated[n] === undefined) updated[n] = '0';
        });
        return updated;
      });
    }
    setFormError('');
  };

  const handleRemoveSplitPerson = (name: string) => {
    const next = splitWith.filter((n) => n !== name);
    setSplitWith(next);
    if (splitCount === splitWith.length) {
      setSplitCount(Math.max(2, next.length));
    }
    if (hasCustomSplits) {
      setSplitAmounts((prev) => {
        const updated = { ...prev };
        delete updated[name];
        return updated;
      });
      if (next.length === 0) setHasCustomSplits(false);
    }
    if (lastEditedSplitPerson === name) {
      setLastEditedSplitPerson(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawParsedAmount = Number(amount);
    const parsedAmount =
      (!rawParsedAmount || rawParsedAmount <= 0 || Number.isNaN(rawParsedAmount)) &&
      isSplit &&
      hasCustomSplits &&
      customSplitSum > 0
        ? currency === 'រៀល'
          ? Math.round(customSplitSum)
          : Number(customSplitSum.toFixed(2))
        : rawParsedAmount;
    if (!description.trim()) {
      setFormError(t('សូមបញ្ចូលបរិយាយអំពីការចំណាយជាមុនសិន។', 'Please enter an expense description.'));
      return;
    }
    if (!parsedAmount || parsedAmount <= 0 || Number.isNaN(parsedAmount)) {
      setFormError(t('សូមបញ្ចូលចំនួនទឹកប្រាក់ដែលត្រឹមត្រូវ (ធំជាង ០)។', 'Please enter a valid amount (> 0).'));
      return;
    }
    if (!date) {
      setFormError(t('សូមជ្រើសរើសកាលបរិច្ឆេទចំណាយ។', 'Please select a date.'));
      return;
    }

    if (isSplit && !paidBy.trim()) {
      setFormError(
        t(
          'សូមបញ្ចូល ឬជ្រើសរើសឈ្មោះអ្នកដែលចេញលុយមុនសិនសម្រាប់ចំណាយរួម។',
          'Please enter or select the name of the person who paid upfront first for this shared expense.'
        )
      );
      return;
    }

    let finalSplitWith = [...splitWith];
    if (isSplit && splitNameInput.trim()) {
      splitNameInput
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((n) => {
          if (!finalSplitWith.includes(n)) finalSplitWith.push(n);
        });
    }

    const finalSplitCount = isSplit ? Math.max(2, Number(splitCount) || 2, finalSplitWith.length) : undefined;

    if (isSplit && finalSplitWith.length === 0) {
      setFormError(
        t(
          'សូមបញ្ចូល ឬជ្រើសរើសឈ្មោះមនុស្សដែលត្រូវគិតជាមួយយ៉ាងហោចណាស់ ១ នាក់។',
          'Please enter or select at least 1 person name to split this expense with.'
        )
      );
      return;
    }

    let finalSplitAmounts: Record<string, number> | undefined;
    if (isSplit && hasCustomSplits && finalSplitCount) {
      const parsedMap: Record<string, number> = {};
      for (const personName of finalSplitWith) {
        const rawVal = splitAmounts[personName] ?? '0';
        const numVal = Number(rawVal);
        if (Number.isNaN(numVal) || numVal < 0) {
          setFormError(
            t(
              `ចំនួនទឹកប្រាក់សម្រាប់ "${personName}" មិនត្រឹមត្រូវទេ។`,
              `Invalid split amount for "${personName}".`
            )
          );
          return;
        }
        parsedMap[personName] =
          currency === 'រៀល' ? Math.round(numVal) : Number(numVal.toFixed(2));
      }

      const sumCustom = Object.values(parsedMap).reduce((s, v) => s + v, 0);
      const tol = currency === 'រៀល' ? 1 : 0.01;
      if (finalSplitWith.length >= finalSplitCount && Math.abs(sumCustom - parsedAmount) > tol) {
        setFormError(
          t(
            `ផលបូកចំណែកម្នាក់ៗ (${formatAmountDisplay(sumCustom, currency)}) មិនស្មើនឹងទឹកប្រាក់សរុប (${formatAmountDisplay(parsedAmount, currency)}) ទេ។ សូមកែតម្រូវ ឬចុចប៊ូតុងកំណត់ប្រាក់សរុប។`,
            `Sum of individual amounts (${formatAmountDisplay(sumCustom, currency)}) does not match total (${formatAmountDisplay(parsedAmount, currency)}).`
          )
        );
        return;
      }
      if (finalSplitWith.length < finalSplitCount && sumCustom > parsedAmount + tol) {
        setFormError(
          t(
            `ផលបូកចំណែកម្នាក់ៗ (${formatAmountDisplay(sumCustom, currency)}) លើសពីទឹកប្រាក់សរុប (${formatAmountDisplay(parsedAmount, currency)})។`,
            `Sum of individual amounts (${formatAmountDisplay(sumCustom, currency)}) exceeds total (${formatAmountDisplay(parsedAmount, currency)}).`
          )
        );
        return;
      }

      const equalShare = parsedAmount / finalSplitCount;
      const isActuallyCustom = finalSplitWith.some(
        (n) => Math.abs((parsedMap[n] ?? equalShare) - equalShare) > tol
      );
      if (isActuallyCustom) {
        finalSplitAmounts = parsedMap;
      }
    }

    const existing = editingId ? expenses.find((x) => x.id === editingId) : undefined;
    const settledAt =
      isSplit && isSettled
        ? existing?.settledAt || new Date().toISOString()
        : undefined;
    const submitTime =
      isAutoTime && !isBackdated && !editingId
        ? getCurrentTimeHHMM()
        : time || getCurrentTimeHHMM();
    const payload: DailyExpense = {
      id: editingId || crypto.randomUUID(),
      date,
      time: submitTime,
      category,
      description: description.trim(),
      amount: parsedAmount,
      currency,
      paymentMethod,
      province: province.trim() || undefined,
      district: district.trim() || undefined,
      location: location.trim() || undefined,
      missionId: missionId || undefined,
      receiptNote: receiptNote.trim() || undefined,
      isSplit: isSplit || undefined,
      splitCount: isSplit ? finalSplitCount : undefined,
      splitWith: isSplit ? finalSplitWith : undefined,
      splitAmounts: isSplit ? finalSplitAmounts : undefined,
      paidBy: isSplit && paidBy.trim() ? paidBy.trim() : undefined,
      isSettled: isSplit && isSettled ? true : undefined,
      settledAt,
      settledParticipants:
        isSplit && isSettled
          ? [...finalSplitWith]
          : isSplit
          ? existing?.settledParticipants?.filter((n) => finalSplitWith.includes(n))
          : undefined,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    if (editingId) {
      onUpdateExpense(payload);
    } else {
      onAddExpense(payload);
    }
    resetForm();
  };

  const applyBatchUpdates = (updatedList: DailyExpense[]) => {
    if (updatedList.length === 0) return;
    if (onBatchUpdateExpenses) {
      onBatchUpdateExpenses(updatedList);
    } else if (updatedList.length === 1) {
      onUpdateExpense(updatedList[0]);
    } else {
      updatedList.forEach((u) => onUpdateExpense(u));
    }
  };

  const handleToggleExpenseSettled = (exp: DailyExpense) => {
    if (!exp.isSplit) return;
    const nextSettled = !exp.isSettled;
    const updated: DailyExpense = {
      ...exp,
      isSettled: nextSettled ? true : undefined,
      settledAt: nextSettled ? new Date().toISOString() : undefined,
      settledParticipants: nextSettled
        ? [...(exp.splitWith || [])]
        : [],
    };
    onUpdateExpense(updated);
  };

  // Filtered & sorted expenses
  const filteredExpenses = useMemo(() => {
    const now = new Date();
    const currentMonthPrefix = todayISO.slice(0, 7);
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 6);
    const sevenDaysAgoISO = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, '0')}-${String(sevenDaysAgo.getDate()).padStart(2, '0')}`;

    return expenses
      .filter((exp) => {
        if (categoryFilter !== 'All' && exp.category !== categoryFilter) return false;

        if (missionFilter === 'general' && exp.missionId) return false;
        if (missionFilter !== 'All' && missionFilter !== 'general' && exp.missionId !== missionFilter) {
          return false;
        }

        if (datePreset === 'today' && exp.date !== todayISO) return false;
        if (datePreset === 'week' && (exp.date < sevenDaysAgoISO || exp.date > todayISO)) return false;
        if (datePreset === 'month' && !exp.date.startsWith(currentMonthPrefix)) return false;
        if (datePreset === 'custom' && customDate && exp.date !== customDate) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const linkedMission = exp.missionId ? missionMap.get(exp.missionId) : undefined;
          const matchesDesc = exp.description.toLowerCase().includes(q);
          const matchesNote = (exp.receiptNote || '').toLowerCase().includes(q);
          const matchesCat = exp.category.toLowerCase().includes(q);
          const matchesLocation =
            (exp.province || '').toLowerCase().includes(q) ||
            (exp.district || '').toLowerCase().includes(q) ||
            (exp.location || '').toLowerCase().includes(q);
          const matchesMission = linkedMission
            ? linkedMission.title.toLowerCase().includes(q) || linkedMission.code.toLowerCase().includes(q)
            : false;
          const matchesSplitNames =
            (exp.splitWith || []).some((name) => name.toLowerCase().includes(q)) ||
            (exp.paidBy || '').toLowerCase().includes(q);
          if (!matchesDesc && !matchesNote && !matchesCat && !matchesLocation && !matchesMission && !matchesSplitNames) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        const timeA = a.time || formatTimeFromISO(a.createdAt);
        const timeB = b.time || formatTimeFromISO(b.createdAt);
        if (timeA !== timeB) return timeB.localeCompare(timeA);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [expenses, categoryFilter, missionFilter, datePreset, customDate, searchQuery, todayISO, missionMap]);

  // Group filtered expenses by date
  const groupedByDate = useMemo(() => {
    const groups = new Map<
      string,
      { date: string; items: DailyExpense[]; totalRiels: number; totalDollars: number }
    >();

    filteredExpenses.forEach((exp) => {
      const existing = groups.get(exp.date) || {
        date: exp.date,
        items: [],
        totalRiels: 0,
        totalDollars: 0,
      };
      existing.items.push(exp);
      if (exp.currency === 'រៀល') {
        existing.totalRiels += exp.amount;
      } else {
        existing.totalDollars += exp.amount;
      }
      groups.set(exp.date, existing);
    });

    return Array.from(groups.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredExpenses]);

  // KPI calculations
  const kpis = useMemo(() => {
    const currentMonthPrefix = todayISO.slice(0, 7);

    let todayRiels = 0;
    let todayDollars = 0;
    let monthRiels = 0;
    let monthDollars = 0;

    expenses.forEach((exp) => {
      if (exp.date === todayISO) {
        if (exp.currency === 'រៀល') todayRiels += exp.amount;
        else todayDollars += exp.amount;
      }
      if (exp.date.startsWith(currentMonthPrefix)) {
        if (exp.currency === 'រៀល') monthRiels += exp.amount;
        else monthDollars += exp.amount;
      }
    });

    let filteredRiels = 0;
    let filteredDollars = 0;
    filteredExpenses.forEach((exp) => {
      if (exp.currency === 'រៀល') filteredRiels += exp.amount;
      else filteredDollars += exp.amount;
    });

    return {
      todayRiels,
      todayDollars,
      monthRiels,
      monthDollars,
      filteredRiels,
      filteredDollars,
      filteredCount: filteredExpenses.length,
    };
  }, [expenses, filteredExpenses, todayISO]);

  // Mission budget vs actual daily spend
  const missionComparison = useMemo(() => {
    return missions
      .map((m) => {
        const linked = expenses.filter((e) => e.missionId === m.id);
        const spentRiels = linked
          .filter((e) => e.currency === 'រៀល')
          .reduce((sum, e) => sum + e.amount, 0);
        const spentDollars = linked
          .filter((e) => e.currency === 'ដុល្លារ')
          .reduce((sum, e) => sum + e.amount, 0);

        const plannedEquiv = (m.totalBudgetRiels || 0) + (m.totalBudgetDollars || 0) * safeExchangeRate;
        const spentEquiv = spentRiels + spentDollars * safeExchangeRate;
        const pct = plannedEquiv > 0 ? Math.min(100, (spentEquiv / plannedEquiv) * 100) : 0;

        return {
          mission: m,
          entryCount: linked.length,
          spentRiels,
          spentDollars,
          plannedEquiv,
          spentEquiv,
          pct,
        };
      })
      .filter((row) => row.entryCount > 0 || row.plannedEquiv > 0)
      .slice(0, 4);
  }, [missions, expenses, safeExchangeRate]);

  // Per-person shared split aggregation on filtered expenses
  const splitPersonSummary = useMemo(
    () => buildPersonSplitSummaries(filteredExpenses, missions, safeExchangeRate, languageMode),
    [filteredExpenses, missions, safeExchangeRate, languageMode]
  );

  const getActivePdfSignatureOptions = (linkedMission?: MissionOrder) => ({
    digitalSignatureDataUrl:
      pdfSignatureDataUrl || linkedMission?.digitalSignatureDataUrl || savedSignatureDataUrl,
    officialStampDataUrl:
      pdfStampDataUrl || linkedMission?.officialStampDataUrl || savedStampDataUrl,
    signedByName:
      pdfSignedByName || linkedMission?.signedByName || linkedMission?.signatoryName,
    signatoryTitle: linkedMission?.signatoryTitle
      ? formatOrgPresetName(linkedMission.signatoryTitle, languageMode)
      : undefined,
  });

  const handleExportCombinedPdf = async () => {
    if (filteredExpenses.length === 0 || exportingPdf) return;
    setExportingPdf('combined');
    setPdfError(null);
    try {
      const linkedMission =
        missionFilter !== 'All' && missionFilter !== 'general'
          ? missionMap.get(missionFilter)
          : undefined;
      const sigOpts = getActivePdfSignatureOptions(linkedMission);
      const qrImg = await resolvePaymentQrImage(activeQrConfig);
      await exportCombinedExpensesPdf({
        expenses: filteredExpenses,
        missions,
        exchangeRate: safeExchangeRate,
        organization: linkedMission
          ? formatOrgPresetName(linkedMission.organization, languageMode)
          : t('ព្រះរាជាណាចក្រកម្ពុជា', 'Kingdom of Cambodia'),
        subOrganization: linkedMission
          ? formatOrgPresetName(linkedMission.subOrganization, languageMode)
          : t('របាយការណ៍ចំណាយប្រចាំថ្ងៃ និងបេសកកម្ម', 'Daily & Mission Expense Report'),
        subtitle: t('របាយការណ៍សរុបការចំណាយរួម', 'Combined Expense Summary Report'),
        missionTitle: linkedMission?.title,
        ...sigOpts,
        paymentQrImageDataUrl: qrImg,
        paymentQrBankName: activeQrConfig.paymentQrBankName,
        paymentQrAccountName: activeQrConfig.paymentQrAccountName,
        paymentQrAccountNumber: activeQrConfig.paymentQrAccountNumber,
        languageMode,
      });
    } catch (err) {
      console.error('Combined PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF រួមបានទេ។ សូមសាកល្បងម្តងទៀត។',
          'Failed to export combined PDF. Please try again.'
        )
      );
    } finally {
      setExportingPdf(null);
    }
  };

  const handleExportPerPersonPdf = async (personName?: string) => {
    if (splitPersonSummary.people.length === 0 || exportingPdf) return;
    setExportingPdf(personName || 'all-people');
    setPdfError(null);
    try {
      const linkedMission =
        missionFilter !== 'All' && missionFilter !== 'general'
          ? missionMap.get(missionFilter)
          : undefined;
      const sigOpts = getActivePdfSignatureOptions(linkedMission);
      const qrImg = await resolvePaymentQrImage(activeQrConfig);
      await exportPerPersonSplitPdf({
        expenses: filteredExpenses,
        missions,
        exchangeRate: safeExchangeRate,
        organization: linkedMission
          ? formatOrgPresetName(linkedMission.organization, languageMode)
          : t('ព្រះរាជាណាចក្រកម្ពុជា', 'Kingdom of Cambodia'),
        subOrganization: linkedMission
          ? formatOrgPresetName(linkedMission.subOrganization, languageMode)
          : t('របាយការណ៍បែងចែកការចំណាយតាមឈ្មោះ', 'Per-Person Expense Split Report'),
        subtitle: t(
          'របាយការណ៍បែងចែកការចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ',
          'Per-Person Split Expense Report'
        ),
        missionTitle: linkedMission?.title,
        ...sigOpts,
        paymentQrImageDataUrl: qrImg,
        paymentQrBankName: activeQrConfig.paymentQrBankName,
        paymentQrAccountName: activeQrConfig.paymentQrAccountName,
        paymentQrAccountNumber: activeQrConfig.paymentQrAccountNumber,
        filterPersonName: personName,
        languageMode,
      });
    } catch (err) {
      console.error('Per-person PDF export failed:', err);
      setPdfError(
        t(
          'មិនអាចនាំចេញ PDF តាមឈ្មោះបានទេ។ សូមសាកល្បងម្តងទៀត។',
          'Failed to export per-person split PDF. Please try again.'
        )
      );
    } finally {
      setExportingPdf(null);
    }
  };

  // CSV Export with UTF-8 BOM
  const handleExportCSV = () => {
    const headers = [
      t('កាលបរិច្ឆេទ', 'Date'),
      t('ម៉ោង', 'Time'),
      t('ប្រភេទចំណាយ', 'Category'),
      t('បរិយាយ', 'Description'),
      t('ទឹកប្រាក់', 'Amount'),
      t('រូបិយប័ណ្ណ', 'Currency'),
      t('វិធីទូទាត់', 'Payment Method'),
      t('ខេត្ត / រាជធានី', 'Province / City'),
      t('ក្រុង / ស្រុក / ខណ្ឌ', 'District / Khan'),
      t('ទីតាំង', 'Location'),
      t('បេសកកម្មពាក់ព័ន្ធ', 'Linked Mission'),
      t('វិក្កយបត្រ / កំណត់សម្គាល់', 'Receipt / Note'),
      t('ចែកគ្នា', 'Split'),
      t('ចំនួនមនុស្ស', 'Split Count'),
      t('ឈ្មោះមនុស្សគិតជាមួយ', 'Split With'),
      t('អ្នកចេញប្រាក់មុន', 'Paid By'),
      t('ចំណែកក្នុងម្នាក់', 'Per Person'),
    ];

    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredExpenses.map((exp) => {
      const m = exp.missionId ? missionMap.get(exp.missionId) : undefined;
      const effCount = exp.isSplit
        ? Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)
        : 1;
      const customSplit = hasCustomSplitAmounts(exp);
      const perPerson = exp.isSplit
        ? customSplit
          ? t('តាមម្នាក់ៗ', 'Custom')
          : Number((exp.amount / effCount).toFixed(2))
        : exp.amount;
      const splitWithStr =
        exp.isSplit && exp.splitWith?.length
          ? customSplit
            ? exp.splitWith
                .map((n) => `${n} (${getExpensePersonShare(exp, n)})`)
                .join(', ')
            : exp.splitWith.join(', ')
          : '';
      return [
        exp.date,
        exp.time || formatTimeFromISO(exp.createdAt),
        getCategoryLabel(exp.category, languageMode),
        exp.description,
        exp.amount,
        getCurrencyShortLabel(exp.currency, languageMode),
        getPaymentMethodLabel(exp.paymentMethod, languageMode),
        exp.province ? formatProvinceName(exp.province, languageMode) : '',
        exp.province && exp.district
          ? formatDistrictName(exp.province, exp.district, languageMode)
          : exp.district || '',
        exp.location ? getLocationPresetLabel(exp.location, languageMode) : '',
        m ? `${m.code} - ${m.title}` : t('ចំណាយទូទៅប្រចាំថ្ងៃ', 'General Daily Expense'),
        exp.receiptNote || '',
        exp.isSplit ? t('ចែកគ្នា', 'Yes') : t('ទូទៅ', 'No'),
        exp.isSplit ? effCount : 1,
        splitWithStr,
        exp.paidBy || '',
        perPerson,
      ]
        .map(escapeCsv)
        .join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daily-expenses-${todayISO}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatAmountDisplay = (val: number, curr: 'រៀល' | 'ដុល្លារ') => {
    return curr === 'រៀល'
      ? `${Math.round(val).toLocaleString()} ៛`
      : `$${val.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  };

  const effectiveFormSplitCount = isSplit ? Math.max(2, splitCount || 2, splitWith.length) : 1;
  const parsedFormAmount = Number(amount) || 0;
  const formPerPerson = isSplit && parsedFormAmount > 0 ? parsedFormAmount / effectiveFormSplitCount : 0;

  const formatShareInputDefault = (val: number, curr: 'រៀល' | 'ដុល្លារ'): string => {
    if (!val || val <= 0 || Number.isNaN(val)) return '';
    return curr === 'រៀល' ? String(Math.round(val)) : String(Number(val.toFixed(2)));
  };

  const getFormPersonShareString = (name: string): string => {
    if (hasCustomSplits) {
      return splitAmounts[name] ?? '';
    }
    return formatShareInputDefault(formPerPerson, currency);
  };

  const customSplitSum = isSplit
    ? splitWith.reduce((sum, name) => sum + (Number(getFormPersonShareString(name)) || 0), 0)
    : 0;
  const splitTolerance = currency === 'រៀល' ? 1 : 0.01;
  const splitDiff = parsedFormAmount - customSplitSum;

  const handleChangePersonShare = (targetName: string, rawValue: string) => {
    setSplitAmounts((prev) => {
      const next: Record<string, string> = {};
      splitWith.forEach((n) => {
        next[n] = hasCustomSplits
          ? prev[n] ?? formatShareInputDefault(formPerPerson, currency)
          : formatShareInputDefault(formPerPerson, currency);
      });
      next[targetName] = rawValue;
      return next;
    });
    setHasCustomSplits(true);
    setLastEditedSplitPerson(targetName);
    if (formError) setFormError('');
  };

  const handleResetEqualSplit = () => {
    setHasCustomSplits(false);
    setSplitAmounts({});
    setLastEditedSplitPerson(null);
    if (formError) setFormError('');
  };

  const handleUseCustomSumAsTotal = () => {
    const formatted =
      currency === 'រៀល'
        ? String(Math.round(customSplitSum))
        : String(Number(customSplitSum.toFixed(2)));
    setAmount(formatted);
    if (formError) setFormError('');
  };

  const handleDistributeRemainder = () => {
    if (parsedFormAmount <= 0 || splitWith.length < 2) return;
    const anchor =
      lastEditedSplitPerson && splitWith.includes(lastEditedSplitPerson)
        ? lastEditedSplitPerson
        : splitWith[0];
    const anchorVal = Number(getFormPersonShareString(anchor)) || 0;
    const others = splitWith.filter((n) => n !== anchor);
    if (others.length === 0) return;
    const remaining = Math.max(0, parsedFormAmount - anchorVal);
    const eachOther = remaining / others.length;

    setSplitAmounts((prev) => {
      const next: Record<string, string> = { ...prev };
      next[anchor] = getFormPersonShareString(anchor) || '0';
      others.forEach((n) => {
        next[n] =
          currency === 'រៀល'
            ? String(Math.round(eachOther))
            : String(Number(eachOther.toFixed(2)));
      });
      return next;
    });
    setHasCustomSplits(true);
    if (formError) setFormError('');
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Top Action Bar */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-sans flex items-center gap-2">
            <Wallet className="w-5 h-5 text-amber-500 shrink-0" />
            <span>{t('កត់ត្រាការចំណាយ', 'Daily Expenses & Records')}</span>
          </h2>
          <p className="text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            {t(
              'កត់ត្រាចំណាយប្រចាំថ្ងៃ និងសង្ខេបចែកចំណាយតាមមនុស្សម្នាក់ៗ',
              'Record daily expenses and summarize split expenses by person'
            )}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => {
              if (activeSubTab !== 'ledger') {
                setActiveSubTab('ledger');
                setIsFormOpen(true);
              } else if (editingId) {
                resetForm();
                setIsFormOpen(true);
              } else {
                setIsFormOpen((prev) => !prev);
              }
            }}
            className="col-span-2 sm:col-span-1 sm:order-last px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)] text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFormOpen && !editingId && activeSubTab === 'ledger' ? (
              <>
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                {t('បិទទម្រង់', 'Close Form')}
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                {t('កត់ត្រាថ្មី', 'Add Expense')}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportCombinedPdf}
            disabled={filteredExpenses.length === 0 || Boolean(exportingPdf)}
            className="px-3 sm:px-3.5 py-2 min-h-[40px] sm:min-h-0 bg-rose-500/12 hover:bg-rose-500/20 text-rose-700 border border-rose-400/35 dark:text-rose-300 dark:border-rose-400/30 backdrop-blur-md font-bold rounded-xl text-[11.5px] sm:text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
            title={t('នាំចេញ PDF សរុបរួម', 'Export Combined Expenses PDF')}
          >
            {exportingPdf === 'combined' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            <span className="truncate">{t('PDF រួម', 'Combined PDF')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleExportPerPersonPdf()}
            disabled={splitPersonSummary.people.length === 0 || Boolean(exportingPdf)}
            className="px-3 sm:px-3.5 py-2 min-h-[40px] sm:min-h-0 bg-sky-500/12 hover:bg-sky-500/20 text-sky-700 border border-sky-400/35 dark:text-sky-300 dark:border-sky-400/30 backdrop-blur-md font-bold rounded-xl text-[11.5px] sm:text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
            title={t(
              'នាំចេញ PDF បែងចែកការចំណាយតាមឈ្មោះមនុស្សម្នាក់ៗ',
              'Export Per-Person Split Expenses PDF'
            )}
          >
            {exportingPdf === 'all-people' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Users className="w-3.5 h-3.5" />
            )}
            <span className="truncate">{t('PDF ម្នាក់ៗ', 'Per-Person PDF')}</span>
          </button>

          <button
            type="button"
            onClick={() => exportExpensesOnlyToExcel(filteredExpenses, missions, languageMode)}
            disabled={filteredExpenses.length === 0}
            className="px-3 sm:px-3.5 py-2 min-h-[40px] sm:min-h-0 bg-gradient-to-b from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 text-black font-bold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] text-[11.5px] sm:text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span className="truncate">{t('នាំចេញ Excel', 'Export Excel')}</span>
          </button>

          <button
            type="button"
            onClick={() => setSignatureModalOpen(true)}
            className={`px-3 sm:px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-[11.5px] sm:text-xs font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border ${
              pdfSignatureDataUrl || pdfStampDataUrl
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 border-emerald-500/40 dark:text-emerald-300'
                : 'glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border-transparent'
            }`}
            title={t('ដាក់ហត្ថលេខាឌីជីថលសម្រាប់ PDF', 'Attach Digital Signature for PDF')}
          >
            <PenTool className="w-3.5 h-3.5" />
            <span className="truncate">
              {pdfSignatureDataUrl || pdfStampDataUrl
                ? t('✓ ហត្ថលេខា PDF', '✓ Digital Sign')
                : t('ហត្ថលេខា PDF', 'Digital Sign')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQrInitialPersonName(undefined);
              setQrModalOpen(true);
            }}
            className={`px-3 sm:px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-[11.5px] sm:text-xs font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border ${
              hasConfiguredPaymentQr(activeQrConfig)
                ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 border-amber-500/40 dark:text-amber-300'
                : 'glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border-transparent'
            }`}
            title={t(
              'បង្កើត QR Code និងនាំចេញ PDF ដើម្បីឱ្យគេស្កេនសងប្រាក់',
              'Generate & Export Repayment QR Code PDF'
            )}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span className="truncate">
              {hasConfiguredPaymentQr(activeQrConfig)
                ? t('✓ QR សងប្រាក់', '✓ Payment QR')
                : t('QR សងប្រាក់', 'Payment QR')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredExpenses.length === 0}
            className="px-3 sm:px-3.5 py-2 min-h-[40px] sm:min-h-0 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-xl text-[11.5px] sm:text-xs font-semibold transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="truncate">{t('នាំចេញ CSV', 'Export CSV')}</span>
          </button>
        </div>
      </div>

      {/* Sub-Tab Navigation Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-white/15 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('ledger')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'ledger'
              ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_4px_12px_rgba(245,158,11,0.25)]'
              : 'glass-subpanel text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>{t('បញ្ចូលការចាយវាយប្រចាំថ្ងៃ', 'Record Daily Expenses')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('split-summary')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'split-summary'
              ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_4px_12px_rgba(245,158,11,0.25)]'
              : 'glass-subpanel text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t('សង្ខេបចែកចំណាយតាមមនុស្ស', 'Split Summary by Person')}</span>
        </button>
      </div>

      {pdfError && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2">
          <span>{pdfError}</span>
          <button
            type="button"
            onClick={() => setPdfError(null)}
            className="text-red-700 hover:text-red-900 dark:text-red-200 dark:hover:text-white font-semibold cursor-pointer"
          >
            {t('បិទ', 'Close')}
          </button>
        </div>
      )}

      {activeSubTab === 'ledger' ? (
        <>
          {/* Summary KPI Strip (2x2 compact grid on mobile, 4-col on desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2 sm:p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
              {t('ចំណាយថ្ងៃនេះ', "Today's Spend")}
            </span>
            <div className="mt-1 space-y-0.5 font-mono tabular-nums">
              <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white block truncate">
                {kpis.todayRiels.toLocaleString()} ៛
              </span>
              {kpis.todayDollars > 0 && (
                <span className="text-[11px] sm:text-xs font-semibold text-emerald-600 dark:text-emerald-400 block">
                  +${kpis.todayDollars.toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2 sm:p-3 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
              {t('ចំណាយខែនេះ', 'This Month')}
            </span>
            <div className="mt-1 space-y-0.5 font-mono tabular-nums">
              <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white block truncate">
                {kpis.monthRiels.toLocaleString()} ៛
              </span>
              {kpis.monthDollars > 0 && (
                <span className="text-[11px] sm:text-xs font-semibold text-emerald-600 dark:text-emerald-400 block">
                  +${kpis.monthDollars.toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2 sm:p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <Landmark className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
              {t('សរុបតាមតម្រង (រៀល)', 'Filtered (KHR)')}
            </span>
            <span className="text-sm sm:text-base font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums block mt-1 truncate">
              {kpis.filteredRiels.toLocaleString()} ៛
            </span>
          </div>
        </div>

        <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
          <div className="p-2 sm:p-3 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
              {t('សរុបតាមតម្រង ($)', 'Filtered (USD)')}
            </span>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
              <span className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400">
                ${kpis.filteredDollars.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                · {kpis.filteredCount} {t('ប្រតិបត្តិការ', 'entries')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Expense Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="glass-panel rounded-2xl p-3.5 sm:p-5 md:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-white/10 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {editingId ? (
                <>
                  <Edit3 className="w-4 h-4 text-amber-500" />
                  {t('កែសម្រួលប្រតិបត្តិការចំណាយ', 'Edit Expense Entry')}
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-amber-500" />
                  {t('បញ្ចូលការចាយវាយប្រចាំថ្ងៃ', 'Record Daily Expense')}
                </>
              )}
            </h3>
            <div className="flex items-center gap-2">
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleReceiptFileSelected(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isScanningReceipt}
                onClick={() => receiptInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-b from-sky-400/25 to-sky-500/20 hover:from-sky-400/35 hover:to-sky-500/30 border border-sky-500/40 text-sky-700 dark:text-sky-300 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isScanningReceipt ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <span>
                  {isScanningReceipt
                    ? t('កំពុងស្កេនវិក្កយបត្រ...', 'Scanning Receipt...')
                    : t('ស្កេនវិក្កយបត្រ AI', 'Scan Receipt AI')}
                </span>
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                >
                  {t('បោះបង់ការកែប្រែ', 'Cancel Edit')}
                </button>
              )}
            </div>
          </div>

          {(receiptPreviewUrl || scanReceiptError || scanReceiptSuccess) && (
            <div className="p-3 rounded-xl glass-subpanel flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {receiptPreviewUrl && (
                  <img
                    src={receiptPreviewUrl}
                    alt="Receipt preview"
                    className="w-12 h-12 rounded-lg object-cover border border-slate-300 dark:border-white/15 shrink-0"
                  />
                )}
                <div className="min-w-0 text-xs space-y-0.5">
                  {isScanningReceipt && (
                    <div className="flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>
                        {t(
                          'AI កំពុងអានទិន្នន័យពីវិក្កយបត្រ...',
                          'AI is reading amount, date & merchant from receipt...'
                        )}
                      </span>
                    </div>
                  )}
                  {scanReceiptSuccess && !isScanningReceipt && (
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {t(
                          'បានអាន និងបំពេញទិន្នន័យពីវិក្កយបត្រដោយ AI រួចរាល់! សូមពិនិត្យមុនរក្សាទុក។',
                          'Receipt details extracted and filled by AI! Review before saving.'
                        )}
                      </span>
                    </div>
                  )}
                  {scanReceiptError && !isScanningReceipt && (
                    <div className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{scanReceiptError}</span>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReceiptPreviewUrl(null);
                  setScanReceiptError(null);
                  setScanReceiptSuccess(false);
                }}
                aria-label={t('បិទ', 'Dismiss')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-12 gap-3 sm:gap-4">
            <div className="col-span-12 space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {t('ភ្ជាប់នឹងលិខិតបញ្ជាបេសកកម្ម (ជម្រើស)', 'Link Mission Order (Optional)')}
              </label>
              <select
                value={missionId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setMissionId(nextId);
                  if (nextId && !province.trim()) {
                    const m = missionMap.get(nextId);
                    if (m?.destinations?.length) {
                      const firstProv = m.destinations[0];
                      setProvince(firstProv);
                      const firstDist = m.destinationDistricts?.[firstProv]?.[0];
                      if (firstDist) setDistrict(firstDist);
                    }
                  }
                }}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              >
                <option value="" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                  {t('ចំណាយទូទៅប្រចាំថ្ងៃ (មិនភ្ជាប់បេសកកម្ម)', 'General Daily Expense (Unlinked)')}
                </option>
                {missions.map((m) => (
                  <option key={m.id} value={m.id} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {m.code ? `${m.code} — ` : ''}
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            {selectedFormMission && (() => {
              const draftEquivRiels = (() => {
                const num = Number(amount);
                if (!Number.isFinite(num) || num <= 0) return 0;
                return currency === 'រៀល' ? num : num * safeExchangeRate;
              })();
              const formMetrics = computeMissionBudgetMetrics(
                selectedFormMission,
                expenses,
                safeExchangeRate,
                draftEquivRiels,
                editingId,
                budgetWarningThresholdPercent
              );
              return (
                <div className="col-span-12 space-y-2">
                  <MissionBudgetProgress
                    metrics={formMetrics}
                    currency={currency}
                    exchangeRate={safeExchangeRate}
                    languageMode={languageMode}
                    variant="banner"
                  />
                  {formMetrics.level === 'over' && (
                    <div className="px-3.5 py-2 rounded-xl bg-red-500/12 border border-red-500/35 text-red-700 dark:text-red-300 text-xs font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {t(
                          `ការជូនដំណឹងថវិកា៖ ចំណាយនេះនាំឱ្យបេសកកម្មប្រើប្រាស់ថវិកាលើសដែនកំណត់ (${Math.round(formMetrics.usedPercent)}%)!`,
                          `Budget Overrun Alert: This entry pushes mission spending over the limit (${Math.round(formMetrics.usedPercent)}%)!`
                        )}
                      </span>
                    </div>
                  )}
                  {formMetrics.level === 'warning' && (
                    <div className="px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-700 dark:text-amber-300 text-xs font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {t(
                          `ការព្រមានថវិកា៖ ការចំណាយជិតដល់ដែនកំណត់ហើយ (${Math.round(formMetrics.usedPercent)}% >= ${formMetrics.warningThresholdPercent}%)។`,
                          `Threshold Warning: Mission budget usage is at ${Math.round(formMetrics.usedPercent)}% (limit alert at ${formMetrics.warningThresholdPercent}%).`
                        )}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="col-span-6 md:col-span-4 lg:col-span-2 space-y-1.5">
              <div className="h-6 flex items-center justify-between gap-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 whitespace-nowrap">
                  <Calendar className="w-3 h-3 text-amber-500 shrink-0" />
                  <span>{t('កាលបរិច្ឆេទ', 'Date')}</span>
                </label>
              </div>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setDate(nextDate);
                  if (nextDate && nextDate < todayISO) {
                    setIsAutoTime(false);
                  } else if (!editingId && nextDate >= todayISO) {
                    setIsAutoTime(true);
                    setTime(getCurrentTimeHHMM());
                  }
                }}
                className="w-full h-[42px] px-2.5 sm:px-3 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              />
            </div>

            <div className="col-span-6 md:col-span-4 lg:col-span-2 space-y-1.5">
              <div className="h-6 flex items-center justify-between gap-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 whitespace-nowrap">
                  <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                  <span>{t('ម៉ោង', 'Time')}</span>
                </label>
                {!isBackdated ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (isAutoTime) {
                        setIsAutoTime(false);
                      } else {
                        setIsAutoTime(true);
                        setTime(getCurrentTimeHHMM());
                      }
                    }}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] leading-none font-bold border transition cursor-pointer shrink-0 ${
                      isAutoTime
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'glass-subpanel text-amber-700 dark:text-amber-300 border-amber-500/35 hover:bg-amber-500/15'
                    }`}
                    title={
                      isAutoTime
                        ? t('កំពុង Auto Sync ម៉ោងបច្ចុប្បន្ន (ចុចដើម្បីកែដោយដៃ)', 'Auto-syncing live time (click to edit manually)')
                        : t('ចុចដើម្បីភ្ជាប់ Auto Sync ម៉ោងបច្ចុប្បន្ន', 'Click to re-enable live Auto Sync')
                    }
                  >
                    {isAutoTime && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    )}
                    <span>{isAutoTime ? 'Auto' : t('ចាប់ Auto', 'Auto')}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] leading-none font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shrink-0">
                    {t('ដោយដៃ', 'Manual')}
                  </span>
                )}
              </div>
              <input
                type="time"
                required
                value={time}
                readOnly={isAutoTime && !isBackdated}
                onChange={(e) => {
                  setIsAutoTime(false);
                  setTime(e.target.value);
                }}
                className={`w-full h-[42px] px-2.5 sm:px-3 text-xs rounded-xl glass-subpanel font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 ${
                  isAutoTime && !isBackdated
                    ? 'text-emerald-700 dark:text-emerald-300 font-semibold cursor-default'
                    : 'text-slate-900 dark:text-slate-200'
                }`}
              />
            </div>

            <div className="col-span-12 md:col-span-4 lg:col-span-3 space-y-1.5">
              <div className="h-6 flex items-center justify-between gap-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {t('ប្រភេទចំណាយ', 'Category')}
                </label>
                <div className="flex items-center gap-1.5">
                  {isCategorizingAi ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {t('កំពុងវិភាគ...', 'AI...')}
                    </span>
                  ) : aiCategoryBadge === category ? (
                    <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Sparkles className="w-3 h-3" />
                      {t('AI ជ្រើស', 'AI matched')}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isAutoCategorizeEnabled;
                      setIsAutoCategorizeEnabled(next);
                      if (next) {
                        setManualCategoryOverride(false);
                        lastAnalyzedDescriptionRef.current = '';
                        if (description.trim().length >= 2 && !editingId) {
                          void runAiCategorize(description, true);
                        }
                      }
                    }}
                    title={
                      isAutoCategorizeEnabled
                        ? t('បិទការជ្រើសប្រភេទដោយ AI ស្វ័យប្រវត្តិ', 'Disable automatic AI categorization')
                        : t('បើកការជ្រើសប្រភេទដោយ AI ស្វ័យប្រវត្តិ', 'Enable automatic AI categorization')
                    }
                    className={`px-1.5 py-0.5 rounded-lg text-[10px] leading-none font-semibold border transition inline-flex items-center gap-1 cursor-pointer ${
                      isAutoCategorizeEnabled
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                        : 'glass-subpanel text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {t('AI អូតូ', 'Auto AI')}
                  </button>
                </div>
              </div>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as ExpenseCategory);
                  setManualCategoryOverride(true);
                  setAiCategoryBadge(null);
                  setAiCategorizeError(null);
                }}
                className={`w-full h-[42px] px-3 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition ${
                  aiCategoryBadge === category
                    ? 'border-emerald-500/60 ring-1 ring-emerald-500/35'
                    : ''
                }`}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {getCategoryLabel(cat, languageMode)}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-12 lg:col-span-5 space-y-1.5">
              <div className="h-6 flex items-center justify-between gap-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {t('បរិយាយការចំណាយ', 'Description')}
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  list="expense-description-presets"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (aiCategorizeError) setAiCategorizeError(null);
                  }}
                  placeholder={t(
                    'ឧ. ចាក់សាំង, សណ្ឋាគារ, អាហារថ្ងៃត្រង់...',
                    'e.g. fuel, hotel, lunch...'
                  )}
                  className="flex-1 min-w-0 h-[42px] px-3 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={() => void runAiCategorize(description, true)}
                  disabled={!description.trim() || isCategorizingAi}
                  title={t('វិភាគបរិយាយ និងជ្រើសប្រភេទចំណាយដោយ AI', 'Analyze description and fill category with AI')}
                  className="h-[42px] px-3 text-xs font-semibold rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 disabled:opacity-45 disabled:cursor-not-allowed transition inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {isCategorizingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{t('AI ជ្រើស', 'AI')}</span>
                </button>
              </div>
              <datalist id="expense-description-presets">
                {Array.from(
                  new Set([
                    ...(DESCRIPTION_PRESETS[category] || []).map((p) =>
                      getDescriptionPresetLabel(p, languageMode)
                    ),
                    ...expenses
                      .filter((e) => e.category === category && e.description)
                      .map((e) => e.description),
                  ])
                ).map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  {t('គំរូ៖', 'Templates:')}
                </span>
                {(DESCRIPTION_PRESETS[category] || []).map((preset) => {
                  const displayPreset = getDescriptionPresetLabel(preset, languageMode);
                  const isActive =
                    description.trim() === displayPreset || description.trim() === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        skipNextAutoCategorizeRef.current = true;
                        setDescription(displayPreset);
                        setAiCategoryBadge(null);
                        setAiCategorizeError(null);
                        if (formError) setFormError('');
                      }}
                      className={`px-2 py-1 sm:py-0.5 rounded-md text-[11px] border transition cursor-pointer ${
                        isActive
                          ? 'bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300 font-semibold backdrop-blur-xs'
                          : 'glass-subpanel text-slate-700 hover:text-slate-900 hover:border-amber-400 dark:text-slate-300 dark:hover:text-white dark:hover:border-amber-500/30'
                      }`}
                    >
                      {displayPreset}
                    </button>
                  );
                })}
              </div>
              {aiCategorizeError && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-700 dark:text-rose-300">
                  <span>{aiCategorizeError}</span>
                  <button
                    type="button"
                    onClick={() => setAiCategorizeError(null)}
                    aria-label={t('បិទ', 'Dismiss')}
                    className="p-0.5 hover:bg-rose-500/20 rounded cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="col-span-6 md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {t('ទឹកប្រាក់', 'Amount')}
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 font-mono tabular-nums placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              />
            </div>

            <div className="col-span-6 md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {t('រូបិយប័ណ្ណ', 'Currency')}
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 min-h-[42px] sm:min-h-0 glass-subpanel rounded-xl">
                <button
                  type="button"
                  onClick={() => setCurrency('រៀល')}
                  className={`py-1.5 text-[11.5px] sm:text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                    currency === 'រៀល'
                      ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {t('រៀល (៛)', 'KHR (៛)')}
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('ដុល្លារ')}
                  className={`py-1.5 text-[11.5px] sm:text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                    currency === 'ដុល្លារ'
                      ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-black shadow-[0_3px_10px_rgba(16,185,129,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {t('ដុល្លារ ($)', 'USD ($)')}
                </button>
              </div>
            </div>

            <div className="col-span-6 md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {t('វិធីទូទាត់', 'Payment Method')}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-2.5 sm:px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {getPaymentMethodLabel(pm, languageMode)}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-6 md:col-span-3 space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block truncate">
                {t('លេខវិក្កយបត្រ / កំណត់សម្គាល់', 'Receipt # / Note')}
              </label>
              <input
                type="text"
                value={receiptNote}
                onChange={(e) => setReceiptNote(e.target.value)}
                placeholder={t('ឧ. INV-042 ឬ ហាង...', 'e.g. INV-042 or vendor...')}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              />
            </div>

            {/* Province with Quick Presets */}
            <div className="col-span-12 md:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {t('ខេត្ត / រាជធានី', 'Province / City')}
              </label>
              <select
                value={province}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  setProvince(nextProv);
                  const allowed = getDistrictsForProvince(nextProv).map((d) => d.nameKh);
                  if (!nextProv || !allowed.includes(district)) {
                    setDistrict(selectedFormMission?.destinationDistricts?.[nextProv]?.[0] || '');
                  }
                }}
                className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              >
                <option value="" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                  {t('-- ជ្រើសរើសរាជធានី / ខេត្ត --', '-- Select Province / City --')}
                </option>
                {CAMBODIA_PROVINCES.map((p) => (
                  <option key={p.nameKh} value={p.nameKh} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {formatProvinceName(p.nameKh, languageMode, true)}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap items-center gap-1">
                {Array.from(
                  new Set([
                    ...(selectedFormMission?.destinations || []),
                    'ភ្នំពេញ',
                    'កណ្តាល',
                    'សៀមរាប',
                    'ព្រះសីហនុ',
                    'បាត់ដំបង',
                    'កំពត',
                  ])
                )
                  .slice(0, 6)
                  .map((prov) => {
                    const active = province === prov;
                    return (
                      <button
                        key={prov}
                        type="button"
                        onClick={() => {
                          const nextProv = active ? '' : prov;
                          setProvince(nextProv);
                          const allowed = getDistrictsForProvince(nextProv).map((d) => d.nameKh);
                          if (!nextProv || !allowed.includes(district)) {
                            setDistrict(selectedFormMission?.destinationDistricts?.[nextProv]?.[0] || '');
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[10.5px] border transition cursor-pointer ${
                          active
                            ? 'bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300 font-semibold backdrop-blur-xs'
                            : 'glass-subpanel text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {formatProvinceName(prov, languageMode)}
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* District / Khan / Krong */}
            <div className="col-span-12 md:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {t('ក្រុង / ស្រុក / ខណ្ឌ', 'District / Khan / Krong')}
              </label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                disabled={!province}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                  {province
                    ? t('-- ជ្រើសរើស ក្រុង / ស្រុក / ខណ្ឌ --', '-- Select District / Khan --')
                    : t('សូមជ្រើសរើសខេត្តជាមុនសិន', 'Select a province first')}
                </option>
                {getDistrictsForProvince(province).map((d) => (
                  <option
                    key={d.nameKh}
                    value={d.nameKh}
                    className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200"
                  >
                    {formatDistrictName(province, d.nameKh, languageMode, true)}
                  </option>
                ))}
              </select>
              {province && (selectedFormMission?.destinationDistricts?.[province]?.length || 0) > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {(selectedFormMission?.destinationDistricts?.[province] || [])
                    .slice(0, 6)
                    .map((dist) => {
                      const active = district === dist;
                      return (
                        <button
                          key={dist}
                          type="button"
                          onClick={() => setDistrict(active ? '' : dist)}
                          className={`px-2 py-0.5 rounded text-[10.5px] border transition cursor-pointer ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/40 dark:text-emerald-300 font-semibold backdrop-blur-xs'
                              : 'glass-subpanel text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                          }`}
                        >
                          {formatDistrictName(province, dist, languageMode)}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Expense Location with Quick Presets */}
            <div className="col-span-12 md:col-span-4 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {t('ទីតាំងចំណាយ (មានគំរូ)', 'Expense Location (with presets)')}
              </label>
              <input
                type="text"
                list="expense-location-presets"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t(
                  'ឧ. សាលាខេត្ត, ហាងកាហ្វេ, PTT Station...',
                  'e.g. Provincial Hall, Café, PTT Station...'
                )}
                className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
              />
              <datalist id="expense-location-presets">
                {Array.from(
                  new Set([
                    ...LOCATION_PRESETS.map((l) => getLocationPresetLabel(l, languageMode)),
                    ...expenses.map((e) => e.location || '').filter(Boolean),
                  ])
                ).map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
              <div className="flex flex-wrap items-center gap-1">
                {LOCATION_PRESETS.slice(0, 6).map((loc) => {
                  const displayLoc = getLocationPresetLabel(loc, languageMode);
                  const active = location.trim() === displayLoc || location.trim() === loc;
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setLocation(active ? '' : displayLoc)}
                      className={`px-2 py-0.5 rounded text-[10.5px] border transition cursor-pointer ${
                        active
                          ? 'bg-sky-500/15 text-sky-700 border-sky-500/40 dark:text-sky-300 font-semibold backdrop-blur-xs'
                          : 'glass-subpanel text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {displayLoc}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="col-span-12 flex justify-end pt-1">
              <button
                type="submit"
                className="w-full md:w-auto md:min-w-[200px] px-5 py-3 sm:py-2.5 min-h-[44px] sm:min-h-0 bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 whitespace-nowrap shadow-[0_6px_18px_rgba(245,158,11,0.3),inset_0_1px_0_rgba(255,255,255,0.45)] cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {editingId
                  ? t('រក្សាទុកការកែប្រែ', 'Save Changes')
                  : t('រក្សាទុកចំណាយ', 'Save Expense')}
              </button>
            </div>
          </div>

          {/* Shared Expense Split Controls */}
          <div className="pt-3 border-t border-slate-200 dark:border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isSplit}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsSplit(checked);
                    if (checked && splitWith.length === 0 && selectedFormMission?.members?.length) {
                      const names = selectedFormMission.members.map((m) => m.name.trim()).filter(Boolean);
                      setSplitWith(names);
                      setSplitCount(Math.max(2, names.length));
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 dark:border-white/20 bg-white dark:bg-[#1C212C] accent-amber-500 cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  {t(
                    'ចំណាយរួម / ចែកគ្នាបង់',
                    'Shared / Split Expense among people'
                  )}
                </span>
              </label>

              {isSplit && (
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums glass-subpanel border-sky-400/35 rounded-xl px-3 py-1.5">
                  <span className="text-slate-500 dark:text-slate-400 font-sans">
                    {t('ចំណែកម្នាក់៖', 'Per person:')}
                  </span>
                  <span className="font-bold text-sky-700 dark:text-sky-400">
                    {hasCustomSplits
                      ? t('កែសម្រួលតាមម្នាក់ៗ', 'Custom per person')
                      : parsedFormAmount > 0
                      ? `${formatAmountDisplay(formPerPerson, currency)} / ${effectiveFormSplitCount} ${t('នាក់', 'ppl')}`
                      : `÷ ${effectiveFormSplitCount} ${t('នាក់', 'ppl')}`}
                  </span>
                </div>
              )}
            </div>

            {isSplit && (
              <div className="glass-subpanel rounded-2xl p-3.5 sm:p-4 space-y-4">
                {/* Step 1 FIRST: Who Paid Upfront First (អ្នកចេញលុយមុនសិន) */}
                <div className="pb-3.5 border-b border-slate-200/70 dark:border-white/[0.1] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-emerald-700 dark:text-emerald-400 block">
                      {t(
                        '១. ឈ្មោះអ្នកដែលចេញលុយមុនសិន (សម្រាប់ចំណាយរួម) *',
                        '1. Who Paid Upfront First (Shared Expense Payer) *'
                      )}
                    </label>
                    {paidBy.trim() && !splitWith.includes(paidBy.trim()) && (
                      <button
                        type="button"
                        onClick={() => handleSelectPayer(paidBy)}
                        className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-300 dark:hover:text-sky-200 transition cursor-pointer"
                      >
                        {t(
                          `+ បញ្ចូល "${paidBy.trim()}" ចូលបញ្ជីចែកគ្នាដែរ`,
                          `+ Include "${paidBy.trim()}" in split list`
                        )}
                      </button>
                    )}
                    {paidBy.trim() && splitWith.includes(paidBy.trim()) && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        {t('✓ បានបញ្ចូលក្នុងបញ្ជីចែកគ្នារួចរាល់', '✓ Included in split list')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                    <div className="md:col-span-6">
                      <input
                        type="text"
                        list="known-payer-names"
                        value={paidBy}
                        onChange={(e) => {
                          setPaidBy(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder={t(
                          'វាយបញ្ចូល ឬចុចជ្រើសឈ្មោះអ្នកចេញលុយមុន...',
                          'Type or pick the person who paid upfront...'
                        )}
                        className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel border-emerald-400/35 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                      />
                      <datalist id="known-payer-names">
                        {knownPeopleNames.map((name) => (
                          <option key={name} value={name} />
                        ))}
                      </datalist>
                    </div>
                    <div className="md:col-span-6 text-[11px] text-slate-500 dark:text-slate-400">
                      {t(
                        'បញ្ជាក់អ្នកចេញប្រាក់មុនជាមុនសិន ដើម្បីឱ្យប្រព័ន្ធគណនាសមតុល្យទូទាត់សងគ្នាបានត្រឹមត្រូវ។',
                        'Specify the upfront payer first so net reimbursements are calculated accurately.'
                      )}
                    </div>
                  </div>

                  {(knownPeopleNames.length > 0 || hiddenQuickNames.length > 0) && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('ជ្រើសអ្នកចេញមុនរហ័ស៖', 'Quick pick payer:')}
                        </span>
                        <div className="flex items-center gap-2">
                          {isEditingQuickNames && hiddenQuickNames.length > 0 && (
                            <button
                              type="button"
                              onClick={() => persistHiddenQuickNames([])}
                              className="text-[11px] text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 font-medium cursor-pointer"
                            >
                              {t(
                                `ស្ដារឈ្មោះ (${hiddenQuickNames.length})`,
                                `Restore (${hiddenQuickNames.length})`
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingQuickNames((v) => !v);
                              setEditingQuickNameTarget(null);
                              setEditingQuickNameValue('');
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                              isEditingQuickNames
                                ? 'bg-amber-500 text-black border-amber-500'
                                : 'glass-subpanel text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            {isEditingQuickNames ? (
                              <>
                                <Check className="w-3 h-3" />
                                {t('រួចរាល់', 'Done')}
                              </>
                            ) : (
                              <>
                                <Edit3 className="w-3 h-3" />
                                {t('កែឈ្មោះ', 'Edit Names')}
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {knownPeopleNames.slice(0, 16).map((name) => {
                          const isSelectedPayer = paidBy.trim() === name;
                          const isRenamingThis =
                            isEditingQuickNames && editingQuickNameTarget === name;

                          if (isRenamingThis) {
                            return (
                              <div
                                key={name}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg glass-subpanel border border-amber-500/60"
                              >
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingQuickNameValue}
                                  onChange={(e) => setEditingQuickNameValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleCommitGlobalRename(name, editingQuickNameValue);
                                    } else if (e.key === 'Escape') {
                                      setEditingQuickNameTarget(null);
                                      setEditingQuickNameValue('');
                                    }
                                  }}
                                  className="w-28 sm:w-32 px-1.5 py-0.5 text-[11px] bg-transparent text-slate-900 dark:text-white focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleCommitGlobalRename(name, editingQuickNameValue)}
                                  className="p-0.5 rounded text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400 cursor-pointer"
                                  title={t('រក្សាទុកឈ្មោះ', 'Save name')}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingQuickNameTarget(null);
                                    setEditingQuickNameValue('');
                                  }}
                                  className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                  title={t('បោះបង់', 'Cancel')}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          }

                          if (isEditingQuickNames) {
                            return (
                              <div
                                key={name}
                                className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-lg text-[11px] font-medium glass-subpanel border border-amber-400/35 text-slate-800 dark:text-slate-200"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingQuickNameTarget(name);
                                    setEditingQuickNameValue(name);
                                  }}
                                  className="hover:text-amber-600 dark:hover:text-amber-300 cursor-pointer"
                                  title={t('ចុចដើម្បីកែឈ្មោះ', 'Click to edit name')}
                                >
                                  {name}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingQuickNameTarget(name);
                                    setEditingQuickNameValue(name);
                                  }}
                                  className="p-0.5 rounded text-amber-600 hover:bg-amber-500/15 dark:text-amber-400 cursor-pointer"
                                  aria-label={t(`កែ ${name}`, `Edit ${name}`)}
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleHideQuickName(name)}
                                  className="p-0.5 rounded text-slate-400 hover:text-red-500 hover:bg-red-500/10 dark:hover:text-red-400 cursor-pointer"
                                  aria-label={t(`ដក ${name} ពីបញ្ជីរហ័ស`, `Remove ${name} from quick list`)}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          }

                          return (
                            <button
                              key={name}
                              type="button"
                              onClick={() => handleSelectPayer(name)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                                isSelectedPayer
                                  ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/40 dark:text-emerald-300 font-bold backdrop-blur-xs'
                                  : 'glass-subpanel text-slate-700 hover:text-slate-900 hover:border-emerald-400 dark:text-slate-300 dark:hover:text-white dark:hover:border-emerald-500/30'
                              }`}
                            >
                              {isSelectedPayer ? '✓ ' : ''}
                              {name}
                            </button>
                          );
                        })}
                      </div>

                      {isEditingQuickNames && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <input
                            type="text"
                            value={newQuickNameInput}
                            onChange={(e) => setNewQuickNameInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddQuickName();
                              }
                            }}
                            placeholder={t('បន្ថែមឈ្មោះរហ័សថ្មី...', 'Add quick-pick name...')}
                            className="flex-1 min-w-[160px] max-w-[240px] px-2.5 py-1 text-[11px] rounded-lg glass-subpanel text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/50"
                          />
                          <button
                            type="button"
                            onClick={handleAddQuickName}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            {t('បន្ថែម', 'Add')}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Step 2: Split Participants & Count */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Split Count */}
                  <div className="md:col-span-3 space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      {t('២. ចំនួនមនុស្សចែក', '2. Split Count')}
                    </label>
                    <input
                      type="number"
                      min={Math.max(2, splitWith.length)}
                      value={Math.max(2, splitCount, splitWith.length)}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setSplitCount(Number.isNaN(val) ? 2 : Math.max(2, val, splitWith.length));
                      }}
                      className="w-full px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-amber-600 dark:text-amber-400 font-mono font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                    />
                  </div>

                  {/* Add Participant Name */}
                  <div className="md:col-span-9 space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      {t(
                        'ឈ្មោះមនុស្សដែលត្រូវគិតរួមគ្នា (វាយបញ្ចូល រួចចុច +)',
                        'Names of People Sharing This Expense (type name & click +)'
                      )}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={splitNameInput}
                        onChange={(e) => setSplitNameInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSplitNames();
                          }
                        }}
                        placeholder={t(
                          'ឧ. សុខ ដារ៉ា, ចាន់ សុភា (ក្បៀស)',
                          'e.g. Dara, Sophea (comma-separated)'
                        )}
                        className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                      />
                      <button
                        type="button"
                        onClick={handleAddSplitNames}
                        className="px-3.5 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 bg-sky-500 hover:bg-sky-400 text-black font-bold rounded-xl text-xs transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {t('បន្ថែមឈ្មោះ', 'Add Name')}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Select Mission Team Members */}
                {selectedFormMission && selectedFormMission.members.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-white/[0.06] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {t('ជ្រើសរើសរហ័សពីសមាជិកបេសកកម្ម៖', 'Quick select from mission team:')}
                      </span>
                      <button
                        type="button"
                        onClick={handleSelectAllMissionMembers}
                        className="text-[11px] font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300 transition cursor-pointer"
                      >
                        {t('+ ជ្រើសសមាជិកទាំងអស់', '+ Select All Members')}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedFormMission.members.map((m) => {
                        const selected = splitWith.includes(m.name);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleToggleSplitMember(m.name)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                              selected
                                ? 'bg-sky-500/15 text-sky-700 border-sky-500/40 dark:text-sky-300 font-semibold backdrop-blur-xs'
                                : 'glass-subpanel text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                            }`}
                          >
                            {selected ? '✓ ' : '+ '}
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Selected Participant Rows with Editable Per-Person Amounts */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <span>
                      {t('បញ្ជីឈ្មោះអ្នកត្រូវគិតជាមួយ៖', 'Splitting with:')}{' '}
                      <strong className="text-slate-900 dark:text-white font-mono">
                        {splitWith.length} / {effectiveFormSplitCount} {t('នាក់', 'people')}
                      </strong>
                    </span>
                    <div className="flex items-center gap-3">
                      {hasCustomSplits && splitWith.length > 0 && (
                        <button
                          type="button"
                          onClick={handleResetEqualSplit}
                          className="text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300 font-semibold transition cursor-pointer"
                        >
                          {t('ចែកស្មើគ្នាវិញ', 'Reset Equal')}
                        </button>
                      )}
                      {splitWith.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSplitWith([]);
                            setSplitAmounts({});
                            setHasCustomSplits(false);
                            setLastEditedSplitPerson(null);
                          }}
                          className="text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition cursor-pointer"
                        >
                          {t('សម្អាតឈ្មោះ', 'Clear Names')}
                        </button>
                      )}
                    </div>
                  </div>

                  {splitWith.length > 0 ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {splitWith.map((name, idx) => {
                          const isEditingThisSplitName = editingSplitPersonTarget === name;
                          return (
                          <div
                            key={name}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl glass-subpanel border-sky-400/35 dark:border-sky-400/30 text-xs text-slate-900 dark:text-slate-200"
                          >
                            <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-mono text-sky-600 dark:text-sky-400 shrink-0">
                                {idx + 1}.
                              </span>
                              {isEditingThisSplitName ? (
                                <div className="flex items-center gap-1 flex-1 min-w-[110px]">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingSplitPersonValue}
                                    onChange={(e) => setEditingSplitPersonValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleCommitSplitPersonRename(name, editingSplitPersonValue);
                                      } else if (e.key === 'Escape') {
                                        setEditingSplitPersonTarget(null);
                                        setEditingSplitPersonValue('');
                                      }
                                    }}
                                    className="w-full min-w-0 px-2 py-0.5 text-xs rounded-md glass-subpanel border border-sky-500/50 text-slate-900 dark:text-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCommitSplitPersonRename(name, editingSplitPersonValue)
                                    }
                                    className="p-0.5 rounded text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400 cursor-pointer shrink-0"
                                    title={t('រក្សាទុកឈ្មោះ', 'Save name')}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSplitPersonTarget(null);
                                      setEditingSplitPersonValue('');
                                    }}
                                    className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
                                    title={t('បោះបង់', 'Cancel')}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <span className="font-medium truncate">{name}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSplitPersonTarget(name);
                                      setEditingSplitPersonValue(name);
                                    }}
                                    className="p-0.5 rounded text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer shrink-0"
                                    title={t('កែឈ្មោះ', 'Edit name')}
                                    aria-label={t(`កែឈ្មោះ ${name}`, `Edit name ${name}`)}
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  {paidBy.trim() === name && (
                                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                      ({t('ចេញមុន', 'Payer')})
                                    </span>
                                  )}
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="flex items-center glass-subpanel focus-within:border-sky-500 dark:focus-within:border-sky-400 rounded-lg px-2 py-1">
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  value={getFormPersonShareString(name)}
                                  onChange={(e) => handleChangePersonShare(name, e.target.value)}
                                  placeholder="0"
                                  aria-label={`${name} ${t('ទឹកប្រាក់', 'amount')}`}
                                  className="w-20 sm:w-24 bg-transparent text-right text-xs font-mono font-bold tabular-nums text-sky-700 dark:text-sky-300 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
                                />
                                <span className="ml-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 select-none">
                                  {currency === 'រៀល' ? '៛' : '$'}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveSplitPerson(name)}
                                className="p-1 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition cursor-pointer"
                                aria-label={t(`ដក ${name} ចេញ`, `Remove ${name}`)}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          );
                        })}
                      </div>

                      {hasCustomSplits && (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[11px] ${
                            Math.abs(splitDiff) > splitTolerance
                              ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/25 dark:border-amber-500/35 dark:text-amber-200'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-500/30 dark:text-emerald-300'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                            <span className="font-sans text-slate-600 dark:text-slate-300">
                              {t('ផលបូកចំណែក៖', 'Split sum:')}
                            </span>
                            <strong>{formatAmountDisplay(customSplitSum, currency)}</strong>
                            {parsedFormAmount > 0 && (
                              <>
                                <span className="text-slate-400 dark:text-slate-500">/</span>
                                <span className="font-sans text-slate-600 dark:text-slate-300">
                                  {t('សរុប៖', 'Total:')}{' '}
                                  <strong>{formatAmountDisplay(parsedFormAmount, currency)}</strong>
                                </span>
                                {Math.abs(splitDiff) > splitTolerance && (
                                  <span className="font-semibold text-amber-700 dark:text-amber-300">
                                    ({splitDiff > 0 ? t('នៅសល់', 'Left') : t('លើស', 'Over')}:{' '}
                                    {formatAmountDisplay(Math.abs(splitDiff), currency)})
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          {Math.abs(splitDiff) > splitTolerance && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {customSplitSum > 0 && (
                                <button
                                  type="button"
                                  onClick={handleUseCustomSumAsTotal}
                                  className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black font-bold transition cursor-pointer"
                                >
                                  {t(
                                    `ប្រើ ${formatAmountDisplay(customSplitSum, currency)} ជាប្រាក់សរុប`,
                                    `Set Total = ${formatAmountDisplay(customSplitSum, currency)}`
                                  )}
                                </button>
                              )}
                              {parsedFormAmount > 0 && splitWith.length >= 2 && (
                                <button
                                  type="button"
                                  onClick={handleDistributeRemainder}
                                  className="px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 dark:bg-sky-500/20 dark:hover:bg-sky-500/30 dark:text-sky-300 dark:border-sky-500/35 font-semibold transition cursor-pointer"
                                >
                                  {t('ចែកសល់ឱ្យអ្នកផ្សេង', 'Assign Rest to Others')}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">
                      {t(
                        'មិនទាន់បានបន្ថែមឈ្មោះមនុស្សនៅឡើយទេ។ សូមវាយបញ្ចូលឈ្មោះ ឬជ្រើសរើសសមាជិកខាងលើ។',
                        'No names added yet. Type names above or quick-select mission team members.'
                      )}
                    </p>
                  )}
                </div>

                {/* Payback & Clear Money Status Toggle inside Form */}
                <div className="pt-2.5 border-t border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {t('ស្ថានភាពទូទាត់សងប្រាក់៖', 'Payback Status:')}
                  </span>
                  <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-1 p-1 glass-subpanel rounded-xl">
                    <button
                      type="button"
                      onClick={() => setIsSettled(false)}
                      className={`px-2.5 py-2 sm:py-1 text-[11px] font-semibold rounded-lg transition text-center cursor-pointer ${
                        !isSettled
                          ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      {t('រង់ចាំទូទាត់', 'Pending Payback')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSettled(true)}
                      className={`px-2.5 py-2 sm:py-1 text-[11px] font-semibold rounded-lg transition flex items-center justify-center gap-1 cursor-pointer ${
                        isSettled
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">{t('ទូទាត់រួច & សម្អាតប្រាក់', 'Cleared')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </form>
      )}

      {/* Main Content Grid: Left Ledger (8 cols) + Right Analytics (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left: Filters + Daily Expense Ledger */}
        <div className="lg:col-span-8 space-y-4">
          {/* Filter Bar */}
          <div className="glass-panel rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              {/* Date Range Segmented Control (single-row scrollable on mobile) */}
              <div className="w-full sm:w-auto flex items-center gap-1 p-1 glass-subpanel rounded-xl overflow-x-auto scrollbar-none">
                {(
                  [
                    { key: 'all', km: 'ទាំងអស់', en: 'All' },
                    { key: 'today', km: 'ថ្ងៃនេះ', en: 'Today' },
                    { key: 'week', km: '៧ថ្ងៃ', en: '7D' },
                    { key: 'month', km: 'ខែនេះ', en: 'Month' },
                    { key: 'custom', km: 'ជ្រើសថ្ងៃ', en: 'Date' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setDatePreset(item.key)}
                    className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                      datePreset === item.key
                        ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_3px_10px_rgba(245,158,11,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {t(item.km, item.en)}
                  </button>
                ))}
              </div>

              {/* View Mode Switch */}
              <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-1 p-1 glass-subpanel rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('grouped')}
                  className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    viewMode === 'grouped'
                      ? 'bg-white/85 dark:bg-white/[0.15] text-amber-600 dark:text-amber-300 border border-white/80 dark:border-white/20 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {t('តាមថ្ងៃ', 'By Date')}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-3 py-2 sm:py-1.5 text-xs font-semibold rounded-lg transition flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white/85 dark:bg-white/[0.15] text-amber-600 dark:text-amber-300 border border-white/80 dark:border-white/20 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  {t('តារាងលម្អិត', 'Table')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(
                    'ស្វែងរកបរិយាយ វិក្កយបត្រ ឬបេសកកម្ម...',
                    'Search description, receipt or mission...'
                  )}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                />
              </div>

              <div className="md:col-span-3 relative">
                <Filter className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                >
                  <option value="All" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {t('គ្រប់ប្រភេទចំណាយ', 'All Categories')}
                  </option>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                      {getCategoryLabel(cat, languageMode)}
                    </option>
                  ))}
                </select>
              </div>

              <div className={datePreset === 'custom' ? 'md:col-span-2' : 'md:col-span-4'}>
                <select
                  value={missionFilter}
                  onChange={(e) => setMissionFilter(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                >
                  <option value="All" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {t('គ្រប់ប្រភព (ទូទៅ & បេសកកម្ម)', 'All Sources (General & Missions)')}
                  </option>
                  <option value="general" className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                    {t('តែចំណាយទូទៅប្រចាំថ្ងៃ', 'General Daily Only')}
                  </option>
                  {missions.map((m) => (
                    <option key={m.id} value={m.id} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                      {m.code || m.title}
                    </option>
                  ))}
                </select>
              </div>

              {datePreset === 'custom' && (
                <div className="md:col-span-2">
                  <input
                    type="date"
                    value={customDate}
                    onChange={(e) => setCustomDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs rounded-xl glass-subpanel text-slate-900 dark:text-slate-200 font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Empty State */}
          {filteredExpenses.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl glass-subpanel flex items-center justify-center mx-auto text-slate-500 dark:text-slate-400">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('មិនទាន់មានទិន្នន័យចំណាយត្រូវនឹងតម្រងឡើយ', 'No expenses match your filter')}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'បញ្ចូលការចាយវាយប្រចាំថ្ងៃថ្មីនៅខាងលើ ឬប្តូរតម្រងស្វែងរកដើម្បីមើលកំណត់ត្រាទាំងអស់។',
                    'Record a new daily expense above or adjust your filters to view all entries.'
                  )}
                </p>
              </div>
              {(searchQuery || categoryFilter !== 'All' || missionFilter !== 'All' || datePreset !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('All');
                    setMissionFilter('All');
                    setDatePreset('all');
                  }}
                  className="px-4 py-2 glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition cursor-pointer"
                >
                  {t('សម្អាតតម្រងទាំងអស់', 'Clear All Filters')}
                </button>
              )}
            </div>
          ) : viewMode === 'grouped' ? (
            /* Grouped by Date View */
            <div className="space-y-4">
              {groupedByDate.map((group) => (
                <div
                  key={group.date}
                  className="glass-panel rounded-2xl overflow-hidden"
                >
                  {/* Group Date Header */}
                  <div className="bg-white/40 dark:bg-white/[0.06] px-3.5 sm:px-5 py-3 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatLocalizedDate(group.date, languageMode)}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500">·</span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">{group.date}</span>
                      <span className="text-slate-400 dark:text-slate-500">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {group.items.length} {t('មុខ', 'items')}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 font-mono tabular-nums text-xs font-bold">
                      {group.totalRiels > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">{group.totalRiels.toLocaleString()} ៛</span>
                      )}
                      {group.totalDollars > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">${group.totalDollars.toLocaleString()}</span>
                      )}
                    </div>
                  </div>

                  {/* Group Items */}
                  <div className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                    {group.items.map((exp) => {
                      const linkedMission = exp.missionId ? missionMap.get(exp.missionId) : undefined;
                      const isDeleting = confirmDeleteId === exp.id;

                      return (
                        <div
                          key={exp.id}
                          className="px-3.5 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/50 dark:hover:bg-white/[0.05] transition"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {exp.description}
                              </p>
                              {exp.isSplit && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30 whitespace-nowrap">
                                  <Users className="w-3 h-3" />
                                  {t('ចែក', 'Split')}{' '}
                                  {Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)}{' '}
                                  {t('នាក់', 'ppl')}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {(exp.time || formatTimeFromISO(exp.createdAt)) && (
                                <>
                                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                    <Clock className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                                    {exp.time || formatTimeFromISO(exp.createdAt)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                {getCategoryLabel(exp.category, languageMode)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{getPaymentMethodLabel(exp.paymentMethod, languageMode)}</span>
                              {(exp.province || exp.district || exp.location) && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-300/90">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    {[
                                      exp.province ? formatProvinceName(exp.province, languageMode) : '',
                                      exp.province && exp.district
                                        ? formatDistrictName(exp.province, exp.district, languageMode)
                                        : exp.district || '',
                                      exp.location ? getLocationPresetLabel(exp.location, languageMode) : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' — ')}
                                  </span>
                                </>
                              )}
                              {linkedMission && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-700 dark:text-slate-300 truncate max-w-[220px]">
                                    {linkedMission.code || linkedMission.title}
                                  </span>
                                </>
                              )}
                              {exp.receiptNote && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-slate-500 dark:text-slate-400">{exp.receiptNote}</span>
                                </>
                              )}
                            </div>
                            {exp.isSplit && (
                              <div className="text-[11px] text-sky-700 dark:text-sky-300/90 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                                {hasCustomSplitAmounts(exp) ? (
                                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                                    {t('បែងចែកតាមម្នាក់ៗ៖', 'Custom:')}{' '}
                                    <span className="text-slate-700 dark:text-slate-200 font-normal">
                                      {(exp.splitWith || [])
                                        .map(
                                          (n) =>
                                            `${n} (${formatAmountDisplay(
                                              getExpensePersonShare(exp, n),
                                              exp.currency
                                            )})`
                                        )
                                        .join(', ')}
                                    </span>
                                  </span>
                                ) : (
                                  <>
                                    <span className="font-mono tabular-nums font-semibold">
                                      {formatAmountDisplay(
                                        exp.amount / Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0),
                                        exp.currency
                                      )}
                                      /{t('ម្នាក់', 'ea')}
                                    </span>
                                    {exp.splitWith && exp.splitWith.length > 0 && (
                                      <>
                                        <span className="text-slate-400 dark:text-slate-500">·</span>
                                        <span className="text-slate-700 dark:text-slate-300">
                                          {t('គិតជាមួយ៖', 'With:')} {exp.splitWith.join(', ')}
                                        </span>
                                      </>
                                    )}
                                  </>
                                )}
                                {exp.paidBy && (
                                  <>
                                    <span className="text-slate-400 dark:text-slate-500">·</span>
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                      {t('ចេញមុន៖', 'Paid by:')} {exp.paidBy}
                                    </span>
                                  </>
                                )}
                                <span className="text-slate-400 dark:text-slate-500">·</span>
                                <span
                                  className={`font-semibold ${
                                    exp.isSettled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {exp.isSettled
                                    ? t('✓ ទូទាត់រួច', '✓ Payback Cleared')
                                    : t('រង់ចាំទូទាត់', 'Pending Payback')}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <span
                              className={`text-sm font-bold font-mono tabular-nums ${
                                exp.currency === 'រៀល' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {formatAmountDisplay(exp.amount, exp.currency)}
                            </span>

                            <div className="flex items-center gap-1">
                              {exp.isSplit && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleExpenseSettled(exp)}
                                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                                    exp.isSettled
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35 dark:hover:bg-emerald-500/25'
                                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35 dark:hover:bg-amber-500/25'
                                  }`}
                                  title={
                                    exp.isSettled
                                      ? t('បើកការទូទាត់ឡើងវិញ', 'Reopen Payback')
                                      : t('ទូទាត់សងប្រាក់រួច & សម្អាតប្រាក់', 'Complete Payback & Clear Money')
                                  }
                                >
                                  {exp.isSettled ? (
                                    <>
                                      <RotateCcw className="w-3 h-3" />
                                      <span>{t('ទូទាត់រួច', 'Cleared')}</span>
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>{t('សងរួច', 'Settle')}</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleStartEdit(exp)}
                                className="p-1.5 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                                title={t('កែប្រែ', 'Edit')}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              {isDeleting ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteExpense(exp.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-1 text-[11px] font-semibold bg-red-600 hover:bg-red-500 text-white rounded transition cursor-pointer"
                                  >
                                    {t('លុប', 'Delete')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 text-[11px] font-semibold glass-subpanel text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white rounded-lg transition cursor-pointer"
                                  >
                                    {t('ទេ', 'No')}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(exp.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                                  title={t('លុប', 'Delete')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* Flat High-Density Table View */
            <div className="glass-panel rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">{t('កាលបរិច្ឆេទ', 'Date')}</th>
                      <th className="px-4 py-3 whitespace-nowrap">{t('ប្រភេទ', 'Category')}</th>
                      <th className="px-4 py-3">{t('បរិយាយ & ប្រភព', 'Description & Source')}</th>
                      <th className="px-4 py-3 whitespace-nowrap">{t('វិធីទូទាត់', 'Method')}</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">{t('ទឹកប្រាក់', 'Amount')}</th>
                      <th className="px-4 py-3 text-center whitespace-nowrap">{t('សកម្មភាព', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.08]">
                    {filteredExpenses.map((exp) => {
                      const linkedMission = exp.missionId ? missionMap.get(exp.missionId) : undefined;
                      const isDeleting = confirmDeleteId === exp.id;

                      return (
                        <tr key={exp.id} className="hover:bg-white/50 dark:hover:bg-white/[0.05] transition">
                          <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            <span>{exp.date}</span>
                            {(exp.time || formatTimeFromISO(exp.createdAt)) && (
                              <span className="ml-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                                {exp.time || formatTimeFromISO(exp.createdAt)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            {getCategoryLabel(exp.category, languageMode)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">{exp.description}</span>
                              {exp.isSplit && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30 whitespace-nowrap">
                                  <Users className="w-3 h-3" />
                                  {Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0)} {t('នាក់', 'ppl')}
                                </span>
                              )}
                            </div>
                            {(linkedMission || exp.province || exp.district || exp.location || exp.receiptNote) && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                {linkedMission && (
                                  <span>{linkedMission.code || linkedMission.title}</span>
                                )}
                                {(exp.province || exp.district || exp.location) && (
                                  <span className="text-emerald-600 dark:text-emerald-300/90 inline-flex items-center gap-1">
                                    {linkedMission ? '· ' : ''}
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    {[
                                      exp.province ? formatProvinceName(exp.province, languageMode) : '',
                                      exp.province && exp.district
                                        ? formatDistrictName(exp.province, exp.district, languageMode)
                                        : exp.district || '',
                                      exp.location ? getLocationPresetLabel(exp.location, languageMode) : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' — ')}
                                  </span>
                                )}
                                {exp.receiptNote && (
                                  <span>
                                    {linkedMission || exp.province || exp.district || exp.location ? '· ' : ''}
                                    {exp.receiptNote}
                                  </span>
                                )}
                              </div>
                            )}
                            {exp.isSplit && ((exp.splitWith && exp.splitWith.length > 0) || exp.paidBy) && (
                              <div className="text-[11px] text-sky-700 dark:text-sky-300/90 mt-0.5">
                                {hasCustomSplitAmounts(exp) ? (
                                  <span>
                                    {(exp.splitWith || [])
                                      .map(
                                        (n) =>
                                          `${n} (${formatAmountDisplay(
                                            getExpensePersonShare(exp, n),
                                            exp.currency
                                          )})`
                                      )
                                      .join(', ')}
                                  </span>
                                ) : (
                                  <>
                                    {formatAmountDisplay(
                                      exp.amount / Math.max(2, exp.splitCount || 0, exp.splitWith?.length || 0),
                                      exp.currency
                                    )}
                                    /{t('ម្នាក់', 'ea')}
                                    {exp.splitWith && exp.splitWith.length > 0
                                      ? ` · ${exp.splitWith.join(', ')}`
                                      : ''}
                                  </>
                                )}
                                {exp.paidBy ? (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold ml-1.5">
                                    · {t('ចេញមុន៖', 'Paid by:')} {exp.paidBy}
                                  </span>
                                ) : null}
                                <span
                                  className={`font-semibold ml-1.5 ${
                                    exp.isSettled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  ·{' '}
                                  {exp.isSettled
                                    ? t('✓ ទូទាត់រួច', '✓ Cleared')
                                    : t('រង់ចាំទូទាត់', 'Pending')}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {getPaymentMethodLabel(exp.paymentMethod, languageMode)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                              exp.currency === 'រៀល' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {formatAmountDisplay(exp.amount, exp.currency)}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {exp.isSplit && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleExpenseSettled(exp)}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold border transition inline-flex items-center gap-1 cursor-pointer ${
                                    exp.isSettled
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/35'
                                      : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/35 dark:hover:bg-amber-500/25'
                                  }`}
                                  title={
                                    exp.isSettled
                                      ? t('បើកវិញ', 'Reopen')
                                      : t('ទូទាត់រួច & សម្អាតប្រាក់', 'Complete Payback & Clear')
                                  }
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {exp.isSettled ? t('រួច', 'Cleared') : t('សងរួច', 'Settle')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleStartEdit(exp)}
                                className="p-1.5 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                                title={t('កែប្រែ', 'Edit')}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {isDeleting ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteExpense(exp.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-0.5 text-[11px] font-semibold bg-red-600 hover:bg-red-500 text-white rounded cursor-pointer"
                                  >
                                    {t('លុប', 'Delete')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-0.5 text-[11px] font-semibold glass-subpanel text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
                                  >
                                    {t('ទេ', 'No')}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(exp.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md transition cursor-pointer"
                                  title={t('លុប', 'Delete')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right: Split Summary by Person + Mission Budget Comparison */}
        <div className="lg:col-span-4 space-y-6">
          {/* Quick Split Summary Widget */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-500" />
                <span>{t('សង្ខេបចែកចំណាយតាមមនុស្ស', 'Split Summary by Person')}</span>
              </h3>
              {splitPersonSummary.splitBillCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-sky-500/12 text-sky-700 dark:text-sky-300">
                  {splitPersonSummary.splitBillCount} {t('វិក្កយបត្រ', 'bills')}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t(
                'ពិនិត្យសមតុល្យចំណាយចែកគ្នារវាងសមាជិក ការចេញលុយមុន និងទូទាត់សងប្រាក់។',
                'Inspect shared spending balances among participants, upfront payments and settlements.'
              )}
            </p>
            <button
              type="button"
              onClick={() => setActiveSubTab('split-summary')}
              className="w-full py-2.5 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-400/35 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <span>{t('បើកមើលផ្ទាំងសង្ខេបចែកចំណាយ', 'Open Split Summary')}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mission Budget vs Actual Spending */}
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {t('ការចាយវាយជាក់ស្តែងធៀបនឹងបេសកកម្ម', 'Actual vs. Mission Budget')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t(
                  'តាមដានការចំណាយប្រចាំថ្ងៃដែលភ្ជាប់នឹងលិខិតបញ្ជាបេសកកម្ម',
                  'Track daily expenses linked to official mission orders'
                )}
              </p>
            </div>

            {missionComparison.length > 0 ? (
              <div className="space-y-4 divide-y divide-slate-200/70 dark:divide-white/10">
                {missionComparison.map((row) => (
                  <div key={row.mission.id} className="pt-3 first:pt-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {row.mission.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {row.mission.code} · {row.entryCount} {t('កំណត់ត្រា', 'entries')}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 shrink-0">
                        {row.pct.toFixed(0)}%
                      </span>
                    </div>

                    <div className="w-full h-1.5 bg-slate-900/10 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          row.spentEquiv > row.plannedEquiv ? 'bg-red-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, row.pct)}%` }}
                      />
                    </div>

                    <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>
                        {t('ចាយជាក់ស្តែង:', 'Actual:')} {row.spentRiels.toLocaleString()} ៛
                        {row.spentDollars > 0 ? ` + $${row.spentDollars.toLocaleString()}` : ''}
                      </span>
                      <span>
                        {t('គ្រោង:', 'Plan:')} {(row.mission.totalBudgetRiels || 0).toLocaleString()} ៛
                        {(row.mission.totalBudgetDollars || 0) > 0
                          ? ` + $${row.mission.totalBudgetDollars.toLocaleString()}`
                          : ''}
                      </span>
                    </div>

                    {onViewMissionSummary && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onViewMissionSummary(row.mission.id)}
                          className="text-[11px] font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-300 flex items-center gap-1 transition cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          {t('សង្ខេប & បោះពុម្ពរបាយការណ៍', 'Summary & Print Report')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                {t('មិនទាន់មានបេសកកម្ម ឬចំណាយភ្ជាប់នឹងបេសកកម្មនៅឡើយទេ។', 'No mission-linked expenses yet.')}
              </p>
            )}
          </div>
        </div>
      </div>
    </>
  ) : (
      /* Dedicated Full Split Summary by Person View */
      <div className="space-y-6">
        {/* Split Overview KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 glass-subpanel text-sky-600 dark:text-sky-400 rounded-xl shrink-0">
              <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
                {t('វិក្កយបត្រចែកគ្នាសរុប', 'Total Shared Bills')}
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums block mt-1 truncate">
                {splitPersonSummary.splitBillCount} {t('វិក្កយបត្រ', 'bills')}
              </span>
            </div>
          </div>

          <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 glass-subpanel text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
              <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
                {t('មិនទាន់ទូទាត់សង', 'Pending Payback')}
              </span>
              <span className="text-sm sm:text-base font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums block mt-1 truncate">
                {splitPersonSummary.pendingSplitBillCount} {t('វិក្កយបត្រ', 'bills')}
              </span>
            </div>
          </div>

          <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 glass-subpanel text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
                {t('ចំនួនមនុស្សចូលរួម', 'People Involved')}
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums block mt-1 truncate">
                {splitPersonSummary.people.length} {t('នាក់', 'members')}
              </span>
            </div>
          </div>

          <div className="glass-panel p-3.5 sm:p-5 rounded-2xl flex items-start sm:items-center gap-2.5 sm:gap-4">
            <div className="p-2 sm:p-3 glass-subpanel text-teal-600 dark:text-teal-400 rounded-xl shrink-0">
              <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 block truncate">
                {t('ស្ថានភាពទូទាត់រួម', 'Overall Payback')}
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block mt-1 truncate">
                {splitPersonSummary.splitBillCount === 0
                  ? t('គ្មានចំណាយចែកគ្នា', 'No shared bills')
                  : splitPersonSummary.pendingSplitBillCount === 0
                  ? t('✓ បានទូទាត់រួចទាំងអស់', '✓ All Cleared')
                  : t('កំពុងរង់ចាំទូទាត់សង', 'Pending Settlement')}
              </span>
            </div>
          </div>
        </div>

        {/* Action Header Banner */}
        <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="space-y-0.5">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-500 shrink-0" />
              <span>{t('សង្ខេបចែកចំណាយតាមមនុស្ស', 'Split Summary by Person')}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t(
                'គ្រប់គ្រងសមតុល្យមនុស្សម្នាក់ៗ ការចេញលុយមុន ចំណែកត្រូវចេញ និងទូទាត់សងប្រាក់រួចសម្អាត',
                'Manage per-person balances, upfront payments, fair shares, and payback settlements'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {splitPersonSummary.splitBillCount > 0 && (
              <>
                {splitPersonSummary.pendingSplitBillCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const nowIso = new Date().toISOString();
                      const toSettle = filteredExpenses
                        .filter((exp) => exp.isSplit && !exp.isSettled)
                        .map((exp) => ({
                          ...exp,
                          isSettled: true,
                          settledAt: nowIso,
                          settledParticipants: [...(exp.splitWith || [])],
                        }));
                      applyBatchUpdates(toSettle);
                    }}
                    className="px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-black shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t('ទូទាត់រួច & សម្អាតប្រាក់ទាំងអស់', 'Complete Payback & Clear All')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const toReopen = filteredExpenses
                        .filter((exp) => exp.isSplit && exp.isSettled)
                        .map((exp) => ({
                          ...exp,
                          isSettled: undefined,
                          settledAt: undefined,
                          settledParticipants: [],
                        }));
                      applyBatchUpdates(toReopen);
                    }}
                    className="px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs font-semibold glass-subpanel text-slate-700 dark:text-slate-200 hover:text-amber-600 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('បើកទិន្នន័យទូទាត់វិញ', 'Reopen Payback')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleExportPerPersonPdf()}
                  disabled={Boolean(exportingPdf)}
                  className="px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 border border-sky-400/35 dark:text-sky-300 transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {exportingPdf === 'all-people' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{t('PDF គ្រប់មនុស្សទាំងអស់', 'Export All People PDF')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setActiveSubTab('ledger');
                setIsSplit(true);
                setIsFormOpen(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl text-xs font-bold bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('កត់ត្រាចំណាយចែកគ្នាថ្មី', 'Add Split Expense')}</span>
            </button>
          </div>
        </div>

        {/* Per-Person Settlement Cards */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            {t('សមតុល្យមនុស្សម្នាក់ៗ', 'Individual Member Balances')}
          </h4>

          {splitPersonSummary.people.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
              {splitPersonSummary.people.map((person) => {
                const netEquiv = person.netRiels + person.netDollars * safeExchangeRate;
                const netParts = [
                  Math.round(person.netRiels) !== 0
                    ? `${person.netRiels > 0 ? '+' : '-'}${Math.abs(Math.round(person.netRiels)).toLocaleString()} ៛`
                    : '',
                  Math.abs(person.netDollars) > 0.005
                    ? `${person.netDollars > 0 ? '+$' : '-$'}${Math.abs(person.netDollars).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' / ');

                const handleSettlePerson = () => {
                  const nowIso = new Date().toISOString();
                  const updated: DailyExpense[] = [];

                  filteredExpenses.forEach((exp) => {
                    if (!exp.isSplit || exp.isSettled) return;
                    const payer = (exp.paidBy || '').trim();
                    const participants = (exp.splitWith || []).map((n) => n.trim()).filter(Boolean);

                    if (netEquiv > 0 && payer === person.name) {
                      updated.push({
                        ...exp,
                        isSettled: true,
                        settledAt: nowIso,
                        settledParticipants: [...participants],
                      });
                    } else if (netEquiv < 0 && participants.includes(person.name) && payer !== person.name) {
                      const existingSettled = new Set(exp.settledParticipants || []);
                      if (!existingSettled.has(person.name)) {
                        existingSettled.add(person.name);
                        const nextSettledList = Array.from(existingSettled);
                        const nonPayerParticipants = participants.filter((n) => n !== payer);
                        const allDone =
                          nonPayerParticipants.length > 0 &&
                          nonPayerParticipants.every((n) => existingSettled.has(n));
                        updated.push({
                          ...exp,
                          settledParticipants: nextSettledList,
                          isSettled: allDone ? true : exp.isSettled,
                          settledAt: allDone ? nowIso : exp.settledAt,
                        });
                      }
                    }
                  });

                  applyBatchUpdates(updated);
                };

                return (
                  <div
                    key={person.name}
                    className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 border border-white/20 dark:border-white/10 hover:border-amber-500/30 transition shadow-sm"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/[0.08] pb-3">
                        {editingSummaryPersonTarget === person.name ? (
                          <div className="flex items-center gap-1 flex-1">
                            <input
                              type="text"
                              autoFocus
                              value={editingSummaryPersonValue}
                              onChange={(e) => setEditingSummaryPersonValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleCommitGlobalRename(person.name, editingSummaryPersonValue);
                                } else if (e.key === 'Escape') {
                                  setEditingSummaryPersonTarget(null);
                                  setEditingSummaryPersonValue('');
                                }
                              }}
                              className="flex-1 min-w-0 px-2 py-1 text-xs rounded-lg glass-subpanel border border-amber-500/50 text-slate-900 dark:text-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitGlobalRename(person.name, editingSummaryPersonValue)}
                              className="p-1 rounded-md text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400 cursor-pointer"
                              title={t('រក្សាទុកឈ្មោះ', 'Save name')}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSummaryPersonTarget(null);
                                setEditingSummaryPersonValue('');
                              }}
                              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                              title={t('បោះបង់', 'Cancel')}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
                            <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                              {person.name}
                            </h4>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSummaryPersonTarget(person.name);
                                setEditingSummaryPersonValue(person.name);
                              }}
                              className="p-0.5 rounded text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition cursor-pointer shrink-0"
                              title={t('កែឈ្មោះ', 'Edit name')}
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setQrInitialPersonName(person.name);
                              setQrModalOpen(true);
                            }}
                            className={`p-1.5 rounded-lg glass-subpanel border transition cursor-pointer ${
                              person.netRiels + person.netDollars * safeExchangeRate < -0.5
                                ? 'bg-amber-500/12 border-amber-500/35 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                                : 'border-transparent text-slate-500 hover:text-amber-600 dark:text-slate-300 dark:hover:text-amber-300'
                            }`}
                            title={t(
                              `នាំចេញ QR សងប្រាក់សម្រាប់ ${person.name}`,
                              `Export Repayment QR PDF for ${person.name}`
                            )}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportPerPersonPdf(person.name)}
                            disabled={Boolean(exportingPdf)}
                            className="p-1.5 rounded-lg glass-subpanel hover:bg-sky-500/15 text-slate-500 hover:text-sky-600 dark:text-slate-300 dark:hover:text-sky-300 border border-transparent hover:border-sky-400/40 transition disabled:opacity-50 cursor-pointer shrink-0"
                            title={t(`នាំចេញ PDF សម្រាប់ ${person.name}`, `Export PDF for ${person.name}`)}
                          >
                            {exportingPdf === person.name ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl glass-subpanel space-y-0.5">
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block truncate">
                            {t('ចេញលុយមុន', 'Paid Upfront')}
                          </span>
                          <span className="font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 block truncate">
                            {person.paidRiels > 0 ? `${Math.round(person.paidRiels).toLocaleString()} ៛` : ''}
                            {person.paidRiels > 0 && person.paidDollars > 0 ? ' + ' : ''}
                            {person.paidDollars > 0 ? `$${person.paidDollars.toLocaleString()}` : ''}
                            {person.paidRiels === 0 && person.paidDollars === 0 ? '0 ៛' : ''}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-xl glass-subpanel space-y-0.5">
                          <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block truncate">
                            {t('ចំណែកត្រូវចេញ', 'Fair Share')}
                          </span>
                          <span className="font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 block truncate">
                            {person.shareRiels > 0 ? `${Math.round(person.shareRiels).toLocaleString()} ៛` : ''}
                            {person.shareRiels > 0 && person.shareDollars > 0 ? ' + ' : ''}
                            {person.shareDollars > 0 ? `$${person.shareDollars.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : ''}
                            {person.shareRiels === 0 && person.shareDollars === 0 ? '0 ៛' : ''}
                          </span>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                        <span>{t('វិក្កយបត្រចូលរួម៖', 'Bills involved:')}</span>
                        <span className="font-mono font-semibold">{person.billCount} {t('លើក', 'bills')}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200/60 dark:border-white/[0.08] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        {netParts ? (
                          <div className="space-y-0.5">
                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block">
                              {netEquiv > 0 ? t('ត្រូវទទួលវិញ៖', 'Owed back:') : t('ត្រូវបង់បន្ថែម៖', 'Owes:')}
                            </span>
                            <span
                              className={`text-xs font-mono tabular-nums font-bold block truncate ${
                                netEquiv > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {netParts}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('សម្អាតប្រាក់រួច (0 ៛)', 'Cleared (0)')}</span>
                          </span>
                        )}
                      </div>

                      {netParts && (
                        <button
                          type="button"
                          onClick={handleSettlePerson}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 dark:text-emerald-300 dark:border-emerald-500/40 transition cursor-pointer whitespace-nowrap"
                        >
                          {netEquiv > 0 ? t('✓ ទទួលរួច & សម្អាត', '✓ Clear') : t('✓ សងរួច & សម្អាត', '✓ Paid & Clear')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
              <Users className="w-10 h-10 mx-auto text-slate-400" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('មិនទាន់មានកំណត់ត្រាចំណាយចែកគ្នានៅឡើយទេ', 'No shared split expenses yet')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t(
                  'កត់ត្រាចំណាយថ្មី រួចបើកជម្រើស «ចែកចំណាយគ្នា» ដើម្បីតាមដានសមតុល្យមនុស្សម្នាក់ៗ។',
                  'Record a new expense and toggle "Split Expense" to track balances for each member.'
                )}
              </p>
            </div>
          )}
        </div>

        {/* Shared Bills Transaction Log */}
        <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/[0.08] pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-amber-500" />
                <span>{t('បញ្ជីវិក្កយបត្រចំណាយចែកគ្នា', 'Shared Split Bills Log')}</span>
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {t('វិក្កយបត្រទាំងអស់ដែលបានចែកចំណាយជាមួយសមាជិក', 'All expenses that have split participants')}
              </p>
            </div>

            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
              {filteredExpenses.filter((e) => e.isSplit).length} {t('វិក្កយបត្រ', 'bills')}
            </span>
          </div>

          <div className="space-y-3">
            {filteredExpenses.filter((e) => e.isSplit).length > 0 ? (
              filteredExpenses
                .filter((e) => e.isSplit)
                .map((exp) => (
                  <div
                    key={exp.id}
                    className="p-3.5 rounded-xl glass-subpanel flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900 dark:text-white text-sm">
                          {exp.description}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          {getCategoryLabel(exp.category, languageMode)}
                        </span>
                        {exp.paidBy && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                            · {t('ចេញមុនដោយ', 'Paid by')}: <strong>{exp.paidBy}</strong>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono flex-wrap">
                        <span>{formatLocalizedDate(exp.date, languageMode)}</span>
                        {exp.time && <span>{exp.time}</span>}
                        {exp.splitWith && exp.splitWith.length > 0 && (
                          <span>· {t('ចែកគ្នា', 'Split with')}: {exp.splitWith.join(', ')}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 justify-between md:justify-end">
                      <div className="text-right font-mono tabular-nums">
                        <span className="text-sm font-bold text-slate-900 dark:text-white block">
                          {exp.amount.toLocaleString()} {getCurrencyShortLabel(exp.currency, languageMode)}
                        </span>
                        {exp.splitCount && (
                          <span className="text-[10.5px] text-slate-500 block">
                            ~{Math.round(exp.amount / exp.splitCount).toLocaleString()} / {t('នាក់', 'person')}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleExpenseSettled(exp)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1 ${
                          exp.isSettled
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 hover:bg-amber-500/25'
                        }`}
                      >
                        {exp.isSettled ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('ទូទាត់រួច', 'Settled')}</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5" />
                            <span>{t('រង់ចាំទូទាត់', 'Pending')}</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(exp)}
                          className="p-1.5 rounded-lg glass-subpanel text-slate-500 hover:text-amber-600 dark:text-slate-300 dark:hover:text-amber-400 transition cursor-pointer"
                          title={t('កែសម្រួល', 'Edit')}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          className="p-1.5 rounded-lg glass-subpanel text-slate-500 hover:text-red-500 dark:text-slate-300 dark:hover:text-red-400 transition cursor-pointer"
                          title={t('លុប', 'Delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">
                {t('មិនទាន់មានវិក្កយបត្រចែកគ្នានៅឡើយទេ។', 'No shared split bills recorded.')}
              </p>
            )}
          </div>
        </div>
      </div>
    )}

    <SignaturePadModal
      isOpen={signatureModalOpen}
      initialSignatureDataUrl={pdfSignatureDataUrl}
      initialStampDataUrl={pdfStampDataUrl}
      savedDefaultSignatureDataUrl={savedSignatureDataUrl}
      savedDefaultStampDataUrl={savedStampDataUrl}
      initialSignedByName={pdfSignedByName}
      languageMode={languageMode}
      onClose={() => setSignatureModalOpen(false)}
      onSave={(payload) => {
        setPdfSignatureDataUrl(payload.digitalSignatureDataUrl);
        setPdfStampDataUrl(payload.officialStampDataUrl);
        setPdfSignedByName(payload.signedByName);
        try {
          if (payload.signedByName) {
            localStorage.setItem('cambodia_expense_pdf_signer_name', payload.signedByName);
          } else {
            localStorage.removeItem('cambodia_expense_pdf_signer_name');
          }
        } catch {
          // ignore storage failures
        }
        if (onSaveDefaultSignature && (payload.saveAsDefault || !payload.digitalSignatureDataUrl)) {
          onSaveDefaultSignature({
            digitalSignatureDataUrl: payload.digitalSignatureDataUrl,
            officialStampDataUrl: payload.officialStampDataUrl,
          });
        }
      }}
    />

    <PaymentQrModal
      isOpen={qrModalOpen}
      initialConfig={activeQrConfig}
      splitPeople={splitPersonSummary.people}
      initialPersonName={qrInitialPersonName}
      exchangeRate={safeExchangeRate}
      missionTitle={
        missionFilter !== 'All' && missionFilter !== 'general'
          ? missionMap.get(missionFilter)?.title
          : selectedFormMission?.title
      }
      organization={
        missionFilter !== 'All' && missionFilter !== 'general'
          ? formatOrgPresetName(
              missionMap.get(missionFilter)?.organization || '',
              languageMode
            ) || undefined
          : undefined
      }
      subOrganization={
        missionFilter !== 'All' && missionFilter !== 'general'
          ? formatOrgPresetName(
              missionMap.get(missionFilter)?.subOrganization || '',
              languageMode
            ) || undefined
          : undefined
      }
      languageMode={languageMode}
      onClose={() => setQrModalOpen(false)}
      onSaveConfig={(cfg) => {
        setLocalQrConfig(cfg);
        onSavePaymentQrConfig?.(cfg);
      }}
    />
    </div>
  );
}
