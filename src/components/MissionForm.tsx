/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppSettings, BudgetPackagePreset, MissionOrder, MissionMember, BudgetItem } from '../types';
import {
  formatOrgPresetName,
  getBudgetCategoryLabel,
  getCurrencyLabel,
  getGenderLabel,
  getMemberRoleLabel,
  getTransportLabel,
  tr,
} from '../utils/i18n';
import {
  getSavedBudgetPackages,
  getSavedCompanies,
  getSavedDepartments,
  saveCustomBudgetPackage,
  saveCustomCompany,
  saveCustomDepartment,
} from '../utils/orgPresets';
import {
  generateLocationMissionCode,
  getLocationPrefixForDestinations,
  isLegacyRandomMissionCode,
} from '../utils/missionCode';
import CambodiaMap from './CambodiaMap';
import MissionApprovalStepper from './MissionApprovalStepper';
import MissionObjectiveAssistant from './MissionObjectiveAssistant';
import { 
  Building2, Calendar, Users, Sparkles, DollarSign, 
  Signature, ArrowRight, ArrowLeft, Trash2, Plus, AlertCircle, Loader2,
  CheckCircle2, RotateCcw, Wallet, Edit3, Check, X
} from 'lucide-react';

interface MissionFormProps {
  initialMission?: MissionOrder;
  defaultSettings?: AppSettings;
  existingOrganizations?: string[];
  existingSubOrganizations?: string[];
  existingMissionCodes?: string[];
  onSave: (mission: MissionOrder) => void;
  onCancel: () => void;
}

export default function MissionForm({
  initialMission,
  defaultSettings,
  existingOrganizations = [],
  existingSubOrganizations = [],
  existingMissionCodes = [],
  onSave,
  onCancel,
}: MissionFormProps) {
  const lang = defaultSettings?.languageMode || 'bilingual';
  const t = (km: string, en: string) => tr(lang, km, en);

  // Current active form tab
  const [activeTab, setActiveTab] = useState<'general' | 'schedule' | 'team' | 'ai-objective' | 'budget' | 'approval'>('general');

  // Form states
  const [id] = useState(initialMission?.id || crypto.randomUUID());
  const [isAutoCode, setIsAutoCode] = useState<boolean>(() => !initialMission);
  const [code, setCode] = useState(() =>
    initialMission?.code ||
    generateLocationMissionCode({
      destinations: initialMission?.destinations || [],
      startDate: initialMission?.startDate,
      signedDate: initialMission?.signedDate,
      existingCodes: existingMissionCodes,
    })
  );
  const [title, setTitle] = useState(initialMission?.title || '');
  const [organization, setOrganization] = useState(
    initialMission?.organization || defaultSettings?.defaultOrganization || 'ក្រសួងសេដ្ឋកិច្ច និងហិរញ្ញវត្ថុ'
  );
  const [subOrganization, setSubOrganization] = useState(
    initialMission?.subOrganization || defaultSettings?.defaultSubOrganization || 'នាយកដ្ឋានព័ត៌មានវិទ្យា'
  );
  const [destinations, setDestinations] = useState<string[]>(initialMission?.destinations || []);
  const [destinationDistricts, setDestinationDistricts] = useState<Record<string, string[]>>(
    initialMission?.destinationDistricts || {}
  );
  const [startDate, setStartDate] = useState(initialMission?.startDate || '');
  const [endDate, setEndDate] = useState(initialMission?.endDate || '');
  const [durationDays, setDurationDays] = useState<number>(initialMission?.durationDays || 1);
  const [transportation, setTransportation] = useState(initialMission?.transportation || 'ឡានក្រុមហ៊ុន/ឡានរដ្ឋ');
  const [objective, setObjective] = useState(initialMission?.objective || '');
  const [expectedOutcome, setExpectedOutcome] = useState(initialMission?.expectedOutcome || '');
  const [members, setMembers] = useState<MissionMember[]>(initialMission?.members || []);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>(initialMission?.budgetItems || []);
  const [companyBudgetRiels, setCompanyBudgetRiels] = useState<number>(
    initialMission?.companyBudgetRiels ?? 0
  );
  const [companyBudgetDollars, setCompanyBudgetDollars] = useState<number>(
    initialMission?.companyBudgetDollars ?? 0
  );
  const [companyBudgetNote, setCompanyBudgetNote] = useState<string>(
    initialMission?.companyBudgetNote || ''
  );
  const [companyOptions, setCompanyOptions] = useState<string[]>(() =>
    getSavedCompanies([
      defaultSettings?.defaultOrganization || '',
      initialMission?.organization || '',
      ...existingOrganizations,
    ])
  );
  const [departmentOptions, setDepartmentOptions] = useState<string[]>(() =>
    getSavedDepartments([
      defaultSettings?.defaultSubOrganization || '',
      initialMission?.subOrganization || '',
      ...existingSubOrganizations,
    ])
  );
  const [budgetPackages, setBudgetPackages] = useState<BudgetPackagePreset[]>(() =>
    getSavedBudgetPackages()
  );
  const [signedPlace, setSignedPlace] = useState(
    initialMission?.signedPlace || defaultSettings?.defaultSignedPlace || 'រាជធានីភ្នំពេញ'
  );
  const [signedDate, setSignedDate] = useState(initialMission?.signedDate || new Date().toISOString().split('T')[0]);
  const [signatoryTitle, setSignatoryTitle] = useState(
    initialMission?.signatoryTitle || defaultSettings?.defaultSignatoryTitle || 'អគ្គនាយក'
  );
  const [signatoryName, setSignatoryName] = useState(
    initialMission?.signatoryName || defaultSettings?.defaultSignatoryName || 'សុខ ជា'
  );
  const [status, setStatus] = useState<MissionOrder['status']>(initialMission?.status || 'draft');

  // AI Assistant & inline validation states
  const [aiDraftNotes, setAiDraftNotes] = useState('');
  const [formError, setFormError] = useState('');

  const draftStorageKey = initialMission
    ? `cambodia_mission_draft_edit_${initialMission.id}`
    : 'cambodia_mission_draft_new';

  // Auto-save states
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const isHydratingRef = useRef(true);
  const hasUserEditedRef = useRef(false);

  // Temporary state for adding a team member
  const [tempMember, setTempMember] = useState<Partial<MissionMember>>({
    name: '',
    gender: 'ប្រុស',
    position: '',
    department: '',
    role: 'សមាជិក'
  });

  // Temporary state for adding a budget item
  const [tempBudget, setTempBudget] = useState<Partial<BudgetItem>>({
    category: 'ហូបចុក',
    description: '',
    quantity: 1,
    unitPrice: 0,
    currency: defaultSettings?.defaultCurrency || 'រៀល'
  });

  // Restore saved draft from localStorage on mount / draft key change
  useEffect(() => {
    isHydratingRef.current = true;
    hasUserEditedRef.current = false;
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft && typeof draft === 'object') {
          if (draft.activeTab) setActiveTab(draft.activeTab);
          if (typeof draft.isAutoCode === 'boolean') {
            setIsAutoCode(draft.isAutoCode);
          }
          if (typeof draft.code === 'string') {
            if (
              draft.isAutoCode !== false &&
              (!draft.code.trim() || isLegacyRandomMissionCode(draft.code))
            ) {
              setIsAutoCode(true);
            } else {
              setCode(draft.code);
            }
          }
          if (typeof draft.title === 'string') setTitle(draft.title);
          if (typeof draft.organization === 'string') setOrganization(draft.organization);
          if (typeof draft.subOrganization === 'string') setSubOrganization(draft.subOrganization);
          if (Array.isArray(draft.destinations)) setDestinations(draft.destinations);
          if (draft.destinationDistricts && typeof draft.destinationDistricts === 'object') {
            setDestinationDistricts(draft.destinationDistricts);
          }
          if (typeof draft.startDate === 'string') setStartDate(draft.startDate);
          if (typeof draft.endDate === 'string') setEndDate(draft.endDate);
          if (typeof draft.durationDays === 'number') setDurationDays(draft.durationDays);
          if (typeof draft.transportation === 'string') setTransportation(draft.transportation);
          if (typeof draft.objective === 'string') setObjective(draft.objective);
          if (typeof draft.expectedOutcome === 'string') setExpectedOutcome(draft.expectedOutcome);
          if (Array.isArray(draft.members)) setMembers(draft.members);
          if (Array.isArray(draft.budgetItems)) setBudgetItems(draft.budgetItems);
          if (typeof draft.companyBudgetRiels === 'number') setCompanyBudgetRiels(draft.companyBudgetRiels);
          if (typeof draft.companyBudgetDollars === 'number') setCompanyBudgetDollars(draft.companyBudgetDollars);
          if (typeof draft.companyBudgetNote === 'string') setCompanyBudgetNote(draft.companyBudgetNote);
          if (typeof draft.signedPlace === 'string') setSignedPlace(draft.signedPlace);
          if (typeof draft.signedDate === 'string') setSignedDate(draft.signedDate);
          if (typeof draft.signatoryTitle === 'string') setSignatoryTitle(draft.signatoryTitle);
          if (typeof draft.signatoryName === 'string') setSignatoryName(draft.signatoryName);
          if (draft.status) setStatus(draft.status);
          if (typeof draft.aiDraftNotes === 'string') setAiDraftNotes(draft.aiDraftNotes);
          if (typeof draft.savedAt === 'string') {
            setRestoredDraftAt(draft.savedAt);
            setLastSavedAt(draft.savedAt);
            setAutoSaveStatus('saved');
          }
        }
      }
    } catch {
      // Ignore malformed localStorage draft
    }

    const timer = setTimeout(() => {
      isHydratingRef.current = false;
    }, 50);
    return () => clearTimeout(timer);
  }, [draftStorageKey]);

  const buildDraftPayload = useCallback(() => ({
    activeTab,
    isAutoCode,
    code,
    title,
    organization,
    subOrganization,
    destinations,
    destinationDistricts,
    startDate,
    endDate,
    durationDays,
    transportation,
    objective,
    expectedOutcome,
    members,
    budgetItems,
    companyBudgetRiels,
    companyBudgetDollars,
    companyBudgetNote,
    signedPlace,
    signedDate,
    signatoryTitle,
    signatoryName,
    status,
    aiDraftNotes,
    savedAt: new Date().toISOString(),
  }), [
    activeTab,
    isAutoCode,
    code,
    title,
    organization,
    subOrganization,
    destinations,
    destinationDistricts,
    startDate,
    endDate,
    durationDays,
    transportation,
    objective,
    expectedOutcome,
    members,
    budgetItems,
    companyBudgetRiels,
    companyBudgetDollars,
    companyBudgetNote,
    signedPlace,
    signedDate,
    signatoryTitle,
    signatoryName,
    status,
    aiDraftNotes,
  ]);

  // Auto-save form changes to localStorage every ~2 seconds while editing
  useEffect(() => {
    if (isHydratingRef.current) return;

    hasUserEditedRef.current = true;
    setAutoSaveStatus('saving');
    const timeoutId = window.setTimeout(() => {
      try {
        const payload = buildDraftPayload();
        localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setLastSavedAt(payload.savedAt);
        setAutoSaveStatus('saved');
      } catch {
        // Ignore storage quota errors
      }
    }, 2000);

    return () => window.clearTimeout(timeoutId);
  }, [buildDraftPayload, draftStorageKey]);

  // Periodic safety flush every 5 seconds & before page unload if user edited
  useEffect(() => {
    const flushNow = () => {
      if (!hasUserEditedRef.current || isHydratingRef.current) return;
      try {
        const payload = buildDraftPayload();
        localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setLastSavedAt(payload.savedAt);
        setAutoSaveStatus('saved');
      } catch {
        // Ignore storage errors
      }
    };

    const intervalId = window.setInterval(flushNow, 5000);
    window.addEventListener('beforeunload', flushNow);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', flushNow);
    };
  }, [buildDraftPayload, draftStorageKey]);

  const handleDiscardDraft = () => {
    localStorage.removeItem(draftStorageKey);
    isHydratingRef.current = true;
    hasUserEditedRef.current = false;
    setRestoredDraftAt(null);
    setLastSavedAt(null);
    setAutoSaveStatus('idle');
    setActiveTab('general');
    setIsAutoCode(!initialMission);
    setCode(
      initialMission?.code ||
        generateLocationMissionCode({
          destinations: initialMission?.destinations || [],
          startDate: initialMission?.startDate,
          signedDate: initialMission?.signedDate,
          existingCodes: existingMissionCodes,
        })
    );
    setTitle(initialMission?.title || '');
    setOrganization(
      initialMission?.organization || defaultSettings?.defaultOrganization || 'ក្រសួងសេដ្ឋកិច្ច និងហិរញ្ញវត្ថុ'
    );
    setSubOrganization(
      initialMission?.subOrganization || defaultSettings?.defaultSubOrganization || 'នាយកដ្ឋានព័ត៌មានវិទ្យា'
    );
    setDestinations(initialMission?.destinations || []);
    setDestinationDistricts(initialMission?.destinationDistricts || {});
    setStartDate(initialMission?.startDate || '');
    setEndDate(initialMission?.endDate || '');
    setDurationDays(initialMission?.durationDays || 1);
    setTransportation(initialMission?.transportation || 'ឡានក្រុមហ៊ុន/ឡានរដ្ឋ');
    setObjective(initialMission?.objective || '');
    setExpectedOutcome(initialMission?.expectedOutcome || '');
    setMembers(initialMission?.members || []);
    setBudgetItems(initialMission?.budgetItems || []);
    setCompanyBudgetRiels(initialMission?.companyBudgetRiels ?? 0);
    setCompanyBudgetDollars(initialMission?.companyBudgetDollars ?? 0);
    setCompanyBudgetNote(initialMission?.companyBudgetNote || '');
    setSignedPlace(
      initialMission?.signedPlace || defaultSettings?.defaultSignedPlace || 'រាជធានីភ្នំពេញ'
    );
    setSignedDate(initialMission?.signedDate || new Date().toISOString().split('T')[0]);
    setSignatoryTitle(
      initialMission?.signatoryTitle || defaultSettings?.defaultSignatoryTitle || 'អគ្គនាយក'
    );
    setSignatoryName(
      initialMission?.signatoryName || defaultSettings?.defaultSignatoryName || 'សុខ ជា'
    );
    setStatus(initialMission?.status || 'draft');
    setAiDraftNotes('');
    window.setTimeout(() => {
      isHydratingRef.current = false;
    }, 50);
  };

  // Auto-calculate duration days when start and end dates change
  useEffect(() => {
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffTime = end.getTime() - start.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
      if (diffDays > 0) {
        setDurationDays(diffDays);
      }
    }
  }, [startDate, endDate]);

  // Auto-sync Mission Order Code based on destination province & year when Auto mode is active
  useEffect(() => {
    if (!isAutoCode) return;
    const autoCode = generateLocationMissionCode({
      destinations,
      startDate,
      signedDate,
      existingCodes: existingMissionCodes,
    });
    setCode((prev) => (prev === autoCode ? prev : autoCode));
  }, [isAutoCode, destinations, startDate, signedDate, existingMissionCodes]);

  // Add team member
  const handleAddMember = () => {
    if (!tempMember.name || !tempMember.position) {
      setFormError(t('សូមបំពេញឈ្មោះ និងមុខតំណែងសមាជិកក្រុមការងារ!', 'Please enter the member name and official position!'));
      return;
    }
    setFormError('');
    const newMember: MissionMember = {
      id: crypto.randomUUID(),
      name: tempMember.name,
      gender: tempMember.gender as 'ប្រុស' | 'ស្រី',
      position: tempMember.position,
      department: tempMember.department || subOrganization || organization,
      role: tempMember.role || 'សមាជិក'
    };
    setMembers([...members, newMember]);
    setTempMember({
      name: '',
      gender: 'ប្រុស',
      position: '',
      department: '',
      role: 'សមាជិក'
    });
  };

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingMemberDraft, setEditingMemberDraft] = useState<Partial<MissionMember>>({});

  // Remove team member
  const handleRemoveMember = (memberId: string) => {
    setMembers(members.filter((m) => m.id !== memberId));
    if (editingMemberId === memberId) {
      setEditingMemberId(null);
      setEditingMemberDraft({});
    }
  };

  const handleStartEditMember = (member: MissionMember) => {
    setEditingMemberId(member.id);
    setEditingMemberDraft({ ...member });
  };

  const handleSaveEditMember = () => {
    if (!editingMemberId) return;
    const cleanName = (editingMemberDraft.name || '').trim();
    if (!cleanName) {
      setFormError(t('សូមបញ្ចូលឈ្មោះសមាជិកក្រុមការងារ!', 'Please enter the member name!'));
      return;
    }
    setFormError('');
    setMembers(
      members.map((m) =>
        m.id === editingMemberId
          ? {
              ...m,
              name: cleanName,
              gender: (editingMemberDraft.gender as 'ប្រុស' | 'ស្រី') || m.gender,
              position: (editingMemberDraft.position ?? m.position).trim() || m.position,
              department: (editingMemberDraft.department ?? m.department).trim(),
              role: editingMemberDraft.role || m.role,
            }
          : m
      )
    );
    setEditingMemberId(null);
    setEditingMemberDraft({});
  };

  // Add budget item
  const handleAddBudgetItem = () => {
    if (!tempBudget.description || !tempBudget.unitPrice) {
      setFormError(t('សូមបំពេញការពិពណ៌នា និងតម្លៃរាយរបស់ថវិកា!', 'Please enter the budget description and unit price!'));
      return;
    }
    setFormError('');
    const qty = Number(tempBudget.quantity) || 1;
    const price = Number(tempBudget.unitPrice) || 0;
    const newBudget: BudgetItem = {
      id: crypto.randomUUID(),
      category: tempBudget.category as BudgetItem['category'],
      description: tempBudget.description,
      quantity: qty,
      unitPrice: price,
      currency: tempBudget.currency as BudgetItem['currency'],
      total: qty * price
    };
    setBudgetItems([...budgetItems, newBudget]);
    setTempBudget({
      category: 'ហូបចុក',
      description: '',
      quantity: 1,
      unitPrice: 0,
      currency: defaultSettings?.defaultCurrency || 'រៀល'
    });
  };

  // Remove budget item
  const handleRemoveBudgetItem = (itemId: string) => {
    setBudgetItems(budgetItems.filter((item) => item.id !== itemId));
  };

  // Calculate totals
  const itemizedBudgetRiels = budgetItems
    .filter((item) => item.currency === 'រៀល')
    .reduce((sum, item) => sum + item.total, 0);

  const itemizedBudgetDollars = budgetItems
    .filter((item) => item.currency === 'ដុល្លារ')
    .reduce((sum, item) => sum + item.total, 0);

  const hasCompanyBudget = companyBudgetRiels > 0 || companyBudgetDollars > 0;
  const totalBudgetRiels = hasCompanyBudget ? companyBudgetRiels : itemizedBudgetRiels;
  const totalBudgetDollars = hasCompanyBudget ? companyBudgetDollars : itemizedBudgetDollars;

  const handleSelectBudgetPackage = (pkgId: string) => {
    const found = budgetPackages.find((p) => p.id === pkgId);
    if (!found) return;
    setCompanyBudgetRiels(found.riels);
    setCompanyBudgetDollars(found.dollars);
    setCompanyBudgetNote(lang === 'en' ? found.labelEn : found.labelKm);
  };

  const handleSaveCustomOrganization = () => {
    if (!organization.trim()) return;
    setCompanyOptions(saveCustomCompany(organization));
  };

  const handleSaveCustomDepartment = () => {
    if (!subOrganization.trim()) return;
    setDepartmentOptions(saveCustomDepartment(subOrganization));
  };

  const handleSaveCurrentBudgetPackage = () => {
    if (companyBudgetRiels <= 0 && companyBudgetDollars <= 0) return;
    setBudgetPackages(
      saveCustomBudgetPackage(companyBudgetRiels, companyBudgetDollars, companyBudgetNote)
    );
  };

  // Form submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) {
      setFormError(t('សូមបំពេញឈ្មោះបេសកកម្ម!', 'Please enter the mission title!'));
      setActiveTab('general');
      return;
    }
    if (destinations.length === 0) {
      setFormError(t('សូមជ្រើសរើសខេត្តគោលដៅយ៉ាងហោចណាស់មួយ!', 'Please select at least one destination province!'));
      setActiveTab('schedule');
      return;
    }
    if (members.length === 0) {
      setFormError(t('សូមបន្ថែមសមាជិកក្រុមការងារយ៉ាងហោចណាស់ម្នាក់!', 'Please add at least one team member!'));
      setActiveTab('team');
      return;
    }
    setFormError('');

    if (organization.trim()) {
      setCompanyOptions(saveCustomCompany(organization));
    }
    if (subOrganization.trim()) {
      setDepartmentOptions(saveCustomDepartment(subOrganization));
    }

    const mission: MissionOrder = {
      id,
      code,
      title,
      organization: organization.trim(),
      subOrganization: subOrganization.trim(),
      destinations,
      destinationDistricts:
        Object.keys(destinationDistricts).length > 0 ? destinationDistricts : undefined,
      startDate,
      endDate,
      durationDays,
      transportation,
      objective,
      expectedOutcome,
      members,
      budgetItems,
      companyBudgetRiels: companyBudgetRiels > 0 ? companyBudgetRiels : undefined,
      companyBudgetDollars: companyBudgetDollars > 0 ? companyBudgetDollars : undefined,
      companyBudgetNote: companyBudgetNote.trim() || undefined,
      totalBudgetRiels,
      totalBudgetDollars,
      status,
      approvalHistory: {
        ...(initialMission?.approvalHistory || {}),
        [status]: initialMission?.approvalHistory?.[status] || new Date().toISOString(),
      },
      signedPlace,
      signedDate,
      signatoryTitle,
      signatoryName,
      createdAt: initialMission?.createdAt || new Date().toISOString()
    };

    localStorage.removeItem(draftStorageKey);
    hasUserEditedRef.current = false;
    onSave(mission);
  };

  // Navigation handlers
  const tabs: { key: typeof activeTab; label: string; icon: React.ReactNode }[] = [
    { key: 'general', label: t('ព័ត៌មានទូទៅ', 'General Info'), icon: <Building2 className="w-4 h-4" /> },
    { key: 'schedule', label: t('ទីកន្លែង & កាលវិភាគ', 'Schedule & Route'), icon: <Calendar className="w-4 h-4" /> },
    { key: 'team', label: t('ក្រុមការងារ', 'Team Members'), icon: <Users className="w-4 h-4" /> },
    { key: 'ai-objective', label: t('កម្មវត្ថុ & ជំនួយការ AI', 'Objectives & AI'), icon: <Sparkles className="w-4 h-4" /> },
    { key: 'budget', label: t('ការប៉ាន់ប្រមាណថវិកា', 'Budget Estimate'), icon: <DollarSign className="w-4 h-4" /> },
    { key: 'approval', label: t('ការអនុម័ត & ហត្ថលេខា', 'Approval & Sign'), icon: <Signature className="w-4 h-4" /> },
  ];

  const currentTabIndex = tabs.findIndex(t => t.key === activeTab);
  
  const handleNext = () => {
    if (currentTabIndex < tabs.length - 1) {
      setActiveTab(tabs[currentTabIndex + 1].key);
    }
  };

  const handlePrev = () => {
    if (currentTabIndex > 0) {
      setActiveTab(tabs[currentTabIndex - 1].key);
    }
  };

  const formatCurrency = (val: number, currency: string) => {
    return currency === 'រៀល' 
      ? val.toLocaleString() + ' ៛'
      : '$' + val.toLocaleString();
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-5xl mx-auto space-y-5 sm:space-y-6">
      
      {/* Title block */}
      <div className="glass-panel p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white font-sans">
              {initialMission
                ? t('កែសម្រួលលិខិតបញ្ជាបេសកកម្ម', 'Edit Mission Order')
                : t('បង្កើតលិខិតបញ្ជាបេសកកម្មថ្មី', 'Create New Mission Order')}
            </h2>

            {autoSaveStatus !== 'idle' && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border backdrop-blur-sm ${
                  autoSaveStatus === 'saving'
                    ? 'bg-amber-50/80 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                    : 'bg-emerald-50/80 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                }`}
              >
                {autoSaveStatus === 'saving' ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{t('កំពុងរក្សាទុកស្វ័យប្រវត្តិ...', 'Auto-saving...')}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {t('រក្សាទុកស្វ័យប្រវត្តិ', 'Auto-saved')}
                      {lastSavedAt
                        ? ` · ${new Date(lastSavedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}`
                        : ''}
                    </span>
                  </>
                )}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'សូមបំពេញព័ត៌មានជាជំហានៗ ដើម្បីបង្កើតលិខិតផ្លូវការស្របតាមទម្រង់រដ្ឋបាលជាតិ។',
              'Complete each step to generate an official administrative mission order.'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 font-medium rounded-xl transition whitespace-nowrap cursor-pointer"
          >
            {t('បោះបង់', 'Cancel')}
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-semibold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] transition whitespace-nowrap cursor-pointer"
          >
            {t('រក្សាទុកលិខិត', 'Save Order')}
          </button>
        </div>
      </div>

      {restoredDraftAt && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-sky-50/80 dark:bg-sky-950/35 backdrop-blur-md border border-sky-200/80 dark:border-sky-500/30 text-sky-800 dark:text-sky-200 px-4 py-2.5 rounded-xl text-xs">
          <span>
            {t(
              `បានស្ដារទិន្នន័យព្រាងដែលបានរក្សាទុកស្វ័យប្រវត្តិ (${new Date(restoredDraftAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })})`,
              `Restored auto-saved draft (${new Date(restoredDraftAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })})`
            )}
          </span>
          <button
            type="button"
            onClick={handleDiscardDraft}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg glass-subpanel hover:bg-white/80 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t('បោះបង់ព្រាង', 'Discard Draft')}</span>
          </button>
        </div>
      )}

      {formError && (
        <div className="flex items-center justify-between gap-3 bg-red-50/85 dark:bg-red-950/35 backdrop-blur-md border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0" />
            <span>{formError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFormError('')}
            className="text-red-600 dark:text-red-300 hover:text-red-800 dark:hover:text-white font-semibold shrink-0 cursor-pointer"
          >
            {t('បិទ', 'Close')}
          </button>
        </div>
      )}

      {/* Tabs navigation panel */}
      <div className="overflow-x-auto glass-panel rounded-2xl p-1.5 flex gap-1 scrollbar-none">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl transition shrink-0 whitespace-nowrap cursor-pointer ${
              activeTab === tab.key
                ? 'bg-gradient-to-b from-amber-400 to-amber-500 text-black shadow-[0_4px_12px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/[0.08]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab content wrapper */}
      <div className="glass-panel rounded-2xl p-4 sm:p-6 min-h-[380px]">
        
        {/* Tab 1: General Info */}
        {activeTab === 'general' && (
          <div className="space-y-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 pb-2 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-500" />
              {t('ព័ត៌មានស្ថាប័ន និងបេសកកម្មទូទៅ', 'Organization & General Mission Info')}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Company / Organization: Selectable + Editable + Saveable */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">
                  {t('ក្រសួង/ស្ថាប័ន/ក្រុមហ៊ុន', 'Ministry / Organization / Company')}{' '}
                  <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <select
                  aria-label={t('ជ្រើសរើសក្រុមហ៊ុន ឬស្ថាប័ន', 'Select Company or Organization')}
                  value={companyOptions.includes(organization) ? organization : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setOrganization('');
                    } else {
                      setOrganization(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  {companyOptions.map((opt) => (
                    <option key={opt} value={opt} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                      {formatOrgPresetName(opt, lang)}
                    </option>
                  ))}
                  <option value="__custom__" className="bg-white dark:bg-[#1C212C] text-amber-600 dark:text-amber-400">
                    + {t('បញ្ចូលឈ្មោះក្រុមហ៊ុន / ស្ថាប័នថ្មី...', 'Enter custom company / organization...')}
                  </option>
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={t('ឧ. ក្រុមហ៊ុន ធនាគារ អេស ប៊ី អាយ (ខេមបូឌា) ម.ក', 'e.g. SBI Bank (Cambodia) Plc.')}
                    className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                  />
                  {organization.trim() && !companyOptions.includes(organization.trim()) && (
                    <button
                      type="button"
                      onClick={handleSaveCustomOrganization}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                      title={t('រក្សាទុកក្នុងបញ្ជីជ្រើសរើស', 'Save to selectable list')}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('បន្ថែម', 'Add')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Department / Unit: Selectable + Editable + Saveable */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">
                  {t('អគ្គនាយកដ្ឋាន/នាយកដ្ឋាន/ផ្នែក', 'Department / Division / Unit')}
                </label>
                <select
                  aria-label={t('ជ្រើសរើសនាយកដ្ឋាន ឬផ្នែក', 'Select Department or Unit')}
                  value={departmentOptions.includes(subOrganization) ? subOrganization : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setSubOrganization('');
                    } else {
                      setSubOrganization(e.target.value);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  {departmentOptions.map((opt) => (
                    <option key={opt} value={opt} className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200">
                      {formatOrgPresetName(opt, lang)}
                    </option>
                  ))}
                  <option value="__custom__" className="bg-white dark:bg-[#1C212C] text-amber-600 dark:text-amber-400">
                    + {t('បញ្ចូលឈ្មោះផ្នែក / នាយកដ្ឋានថ្មី...', 'Enter custom department / unit...')}
                  </option>
                </select>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={subOrganization}
                    onChange={(e) => setSubOrganization(e.target.value)}
                    placeholder={t('ឧ. ហេដ្ឋារចនាសម្ព័ន្ធ និងប្រតិបត្តិការ', 'e.g. Infrastructure & Operations')}
                    className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                  />
                  {subOrganization.trim() && !departmentOptions.includes(subOrganization.trim()) && (
                    <button
                      type="button"
                      onClick={handleSaveCustomDepartment}
                      className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                      title={t('រក្សាទុកក្នុងបញ្ជីជ្រើសរើស', 'Save to selectable list')}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('បន្ថែម', 'Add')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {t('លេខលិខិតបញ្ជាបេសកកម្ម', 'Mission Order Code')}{' '}
                    <span className="text-red-500 dark:text-red-400">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAutoCode(true);
                      setCode(
                        generateLocationMissionCode({
                          destinations,
                          startDate,
                          signedDate,
                          existingCodes: existingMissionCodes,
                        })
                      );
                    }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                      isAutoCode
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                        : 'glass-subpanel text-amber-700 dark:text-amber-300 border-amber-500/35 hover:bg-amber-500/15'
                    }`}
                    title={t(
                      'កំណត់កូដខ្លីស្វ័យប្រវត្តិតាមទីតាំងខេត្តគោលដៅ',
                      'Auto-generate short code matching destination location'
                    )}
                  >
                    {isAutoCode ? (
                      <>
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>
                          {t('ស្វ័យប្រវត្តិ', 'Auto')} · {getLocationPrefixForDestinations(destinations)}
                        </span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-2.5 h-2.5" />
                        <span>{t('ចាប់ Auto តាមទីតាំង', 'Auto Sync')}</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => {
                    setIsAutoCode(false);
                    setCode(e.target.value);
                  }}
                  placeholder={t('ឧ. PP-01/26', 'e.g. PP-01/26')}
                  className="w-full px-3.5 py-2 text-sm font-mono font-bold tracking-wide glass-subpanel text-slate-900 dark:text-amber-300 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t(
                    'ទម្រង់ខ្លីស្វ័យប្រវត្តិតាមទីតាំង (ឧ. PP-01/26 ភ្នំពេញ, SR-01/26 សៀមរាប)',
                    'Short location-based auto code (e.g. PP-01/26 Phnom Penh, SR-01/26 Siem Reap)'
                  )}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('ឈ្មោះបេសកកម្ម/កម្មវិធី', 'Mission / Program Title')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('ឧ. ចុះរៀបចំវគ្គបណ្តុះបណ្តាលប្រព័ន្ធគ្រប់គ្រងថវិកា', 'e.g. Provincial Branch Network Audit')}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>
            </div>

            {/* Company-Provided Budget Package Card */}
            <div className="glass-subpanel rounded-2xl p-4 space-y-3.5 border border-emerald-500/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    <Wallet className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {t('កញ្ចប់ថវិកាដែលក្រុមហ៊ុនផ្ដល់ឱ្យ', 'Company-Provided Budget Package')}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t(
                        'ជ្រើសរើសកញ្ចប់ថវិកាស្រាប់ ឬបញ្ចូលចំនួនទឹកប្រាក់ដែលក្រុមហ៊ុនផ្ដល់ឱ្យសម្រាប់បេសកកម្មនេះ',
                        'Select a preset budget package or enter custom USD/KHR amounts provided by the company'
                      )}
                    </p>
                  </div>
                </div>

                {hasCompanyBudget && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold font-mono tabular-nums">
                    {companyBudgetDollars > 0 ? `$${companyBudgetDollars.toLocaleString()}` : ''}
                    {companyBudgetDollars > 0 && companyBudgetRiels > 0 ? ' + ' : ''}
                    {companyBudgetRiels > 0 ? `${companyBudgetRiels.toLocaleString()} ៛` : ''}
                  </span>
                )}
              </div>

              {/* Quick preset buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {budgetPackages.map((pkg) => {
                  const isActive =
                    companyBudgetRiels === pkg.riels && companyBudgetDollars === pkg.dollars;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => handleSelectBudgetPackage(pkg.id)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer font-mono tabular-nums ${
                        isActive
                          ? 'bg-gradient-to-b from-emerald-400 to-emerald-500 text-black border-white/40 font-bold shadow-[0_3px_10px_rgba(16,185,129,0.28)]'
                          : 'glass-subpanel text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-white/10'
                      }`}
                    >
                      {lang === 'en' ? pkg.labelEn : pkg.labelKm}
                    </button>
                  );
                })}
                {hasCompanyBudget && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompanyBudgetRiels(0);
                      setCompanyBudgetDollars(0);
                      setCompanyBudgetNote('');
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                  >
                    {t('សម្អាត', 'Clear')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                    {t('កញ្ចប់ថវិកា (ដុល្លារ $)', 'Package Amount (USD $)')}
                  </label>
                  <div className="flex items-center gap-1.5 px-3 py-2 glass-subpanel rounded-xl">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">$</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={companyBudgetDollars || ''}
                      onChange={(e) => setCompanyBudgetDollars(Math.max(0, Number(e.target.value) || 0))}
                      placeholder="0"
                      className="w-full bg-transparent text-sm font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                    {t('កញ្ចប់ថវិកា (រៀល ៛)', 'Package Amount (KHR ៛)')}
                  </label>
                  <div className="flex items-center gap-1.5 px-3 py-2 glass-subpanel rounded-xl">
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={companyBudgetRiels || ''}
                      onChange={(e) => setCompanyBudgetRiels(Math.max(0, Number(e.target.value) || 0))}
                      placeholder="0"
                      className="w-full bg-transparent text-sm font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                    />
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">៛</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                    {t('ឈ្មោះ ឬកំណត់សម្គាល់កញ្ចប់ថវិកា', 'Package Name / Note')}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={companyBudgetNote}
                      onChange={(e) => setCompanyBudgetNote(e.target.value)}
                      placeholder={t('ឧ. កញ្ចប់ថវិកាប្រតិបត្តិការ SBI', 'e.g. SBI Mission Allowance')}
                      className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 transition"
                    />
                    {hasCompanyBudget &&
                      !budgetPackages.some(
                        (p) => p.riels === companyBudgetRiels && p.dollars === companyBudgetDollars
                      ) && (
                        <button
                          type="button"
                          onClick={handleSaveCurrentBudgetPackage}
                          className="px-2.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer"
                          title={t('រក្សាទុកជាកញ្ចប់ជ្រើសរើស', 'Save as preset package')}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Schedule & destinations */}
        {activeTab === 'schedule' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 pb-2 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-500" />
              {t('ទីកន្លែងចុះ និងកាលវិភាគការងារ', 'Destinations & Schedule')}
            </h3>

            {/* Date selections */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('កាលបរិច្ឆេទចាប់ផ្តើម', 'Departure Date')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('កាលបរិច្ឆេទបញ្ចប់', 'Return Date')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('រយៈពេលសរុប (ថ្ងៃ)', 'Duration (Days)')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-1 md:col-span-3">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('មធ្យោបាយធ្វើដំណើរ', 'Transportation')} <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <select
                  value={transportation}
                  onChange={(e) => setTransportation(e.target.value)}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  {[
                    'ឡានក្រុមហ៊ុន/ឡានរដ្ឋ',
                    'ម៉ូតូស្ថាប័ន/ម៉ូតូផ្ទាល់ខ្លួន',
                    'ឡានឈ្នួល/មធ្យោបាយសាធារណៈ',
                    'យន្តហោះ',
                    'មធ្យោបាយចម្រុះ',
                  ].map((opt) => (
                    <option
                      key={opt}
                      value={opt}
                      className="bg-white dark:bg-[#1C212C] text-slate-900 dark:text-slate-200"
                    >
                      {getTransportLabel(opt, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live location-based Mission Code preview bar */}
            <div className="glass-subpanel rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {t(
                    'លេខលិខិតតាមទីតាំងបេសកកម្ម៖',
                    'Location Mission Code:'
                  )}
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-amber-300 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30">
                  {code}
                </span>
              </div>
              {!isAutoCode && (
                <button
                  type="button"
                  onClick={() => {
                    setIsAutoCode(true);
                    setCode(
                      generateLocationMissionCode({
                        destinations,
                        startDate,
                        signedDate,
                        existingCodes: existingMissionCodes,
                      })
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-bold transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{t('ចាប់ Auto តាមទីតាំង', 'Auto Sync')}</span>
                </button>
              )}
            </div>

            {/* Cambodia Map selection component */}
            <CambodiaMap
              selectedProvinces={destinations}
              onChange={setDestinations}
              selectedDistricts={destinationDistricts}
              onDistrictsChange={setDestinationDistricts}
              languageMode={lang}
            />
          </div>
        )}

        {/* Tab 3: Team members */}
        {activeTab === 'team' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-white/5 pb-2 flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-500" />
              {t('សមាសភាពក្រុមការងារចុះបេសកកម្ម', 'Mission Team Composition')}
            </h3>

            {/* Entry fields for adding members */}
            <div className="glass-subpanel rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-3 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('គោត្តនាម-នាមខ្លួន', 'Full Name')}
                </label>
                <input
                  type="text"
                  value={tempMember.name}
                  onChange={(e) => setTempMember({ ...tempMember, name: e.target.value })}
                  placeholder={t('ឧ. សុខ ពិសិដ្ឋ', 'e.g. Sok Piseth')}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="lg:col-span-1 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('ភេទ', 'Gender')}
                </label>
                <select
                  value={tempMember.gender}
                  onChange={(e) => setTempMember({ ...tempMember, gender: e.target.value as 'ប្រុស' | 'ស្រី' })}
                  className="w-full px-2.5 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  <option value="ប្រុស" className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                    {getGenderLabel('ប្រុស', lang)}
                  </option>
                  <option value="ស្រី" className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                    {getGenderLabel('ស្រី', lang)}
                  </option>
                </select>
              </div>

              <div className="lg:col-span-3 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('មុខតំណែងផ្លូវការ', 'Official Position')}
                </label>
                <input
                  type="text"
                  value={tempMember.position}
                  onChange={(e) => setTempMember({ ...tempMember, position: e.target.value })}
                  placeholder={t('ឧ. ប្រធានការិយាល័យ', 'e.g. Office Manager')}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('អង្គភាព/នាយកដ្ឋាន', 'Department / Unit')}
                </label>
                <input
                  type="text"
                  value={tempMember.department}
                  onChange={(e) => setTempMember({ ...tempMember, department: e.target.value })}
                  placeholder={t('លំនាំដើម៖ អង្គភាពខាងលើ', 'Default: Same as above')}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('តួនាទីបេសកកម្ម', 'Mission Role')}
                </label>
                <select
                  value={tempMember.role}
                  onChange={(e) => setTempMember({ ...tempMember, role: e.target.value })}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  {['ប្រធានក្រុម', 'អនុប្រធានក្រុម', 'សមាជិក', 'ជំនួយការ'].map((r) => (
                    <option key={r} value={r} className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                      {getMemberRoleLabel(r, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="w-full flex justify-center items-center gap-1.5 p-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition cursor-pointer shadow-md shadow-amber-500/10"
                  title={t('បន្ថែមសមាជិក', 'Add Member')}
                >
                  <Plus className="w-4 h-4" />
                  <span className="lg:hidden">{t('បន្ថែមសមាជិក', 'Add Member')}</span>
                </button>
              </div>
            </div>

            {/* List of currently added members */}
            <div className="glass-subpanel rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
                    <tr>
                      <th className="p-3 text-center w-12">{t('ល.រ', 'No.')}</th>
                      <th className="p-3 whitespace-nowrap">{t('ឈ្មោះ', 'Name')}</th>
                      <th className="p-3 text-center w-16 whitespace-nowrap">{t('ភេទ', 'Gender')}</th>
                      <th className="p-3 whitespace-nowrap">{t('មុខតំណែង', 'Position')}</th>
                      <th className="p-3 whitespace-nowrap">{t('អង្គភាព', 'Department')}</th>
                      <th className="p-3 text-center w-28 whitespace-nowrap">{t('តួនាទីបេសកកម្ម', 'Role')}</th>
                      <th className="p-3 text-center w-16 whitespace-nowrap">{t('សកម្មភាព', 'Action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {members.length > 0 ? (
                      members.map((member, index) => {
                        const isEditingRow = editingMemberId === member.id;
                        return (
                        <tr key={member.id} className="hover:bg-white/45 dark:hover:bg-white/[0.05] transition">
                          <td className="p-3 text-center font-semibold font-mono tabular-nums">{index + 1}</td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {isEditingRow ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingMemberDraft.name || ''}
                                onChange={(e) =>
                                  setEditingMemberDraft((prev) => ({ ...prev, name: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveEditMember();
                                  } else if (e.key === 'Escape') {
                                    setEditingMemberId(null);
                                    setEditingMemberDraft({});
                                  }
                                }}
                                className="w-36 px-2 py-1 text-xs rounded-lg glass-subpanel border border-amber-500/50 text-slate-900 dark:text-white focus:outline-none"
                              />
                            ) : (
                              member.name
                            )}
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            {isEditingRow ? (
                              <select
                                value={editingMemberDraft.gender || member.gender}
                                onChange={(e) =>
                                  setEditingMemberDraft((prev) => ({
                                    ...prev,
                                    gender: e.target.value as 'ប្រុស' | 'ស្រី',
                                  }))
                                }
                                className="px-2 py-1 text-xs rounded-lg glass-subpanel text-slate-900 dark:text-white focus:outline-none"
                              >
                                <option value="ប្រុស" className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                                  {getGenderLabel('ប្រុស', lang)}
                                </option>
                                <option value="ស្រី" className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                                  {getGenderLabel('ស្រី', lang)}
                                </option>
                              </select>
                            ) : (
                              getGenderLabel(member.gender, lang)
                            )}
                          </td>
                          <td className="p-3 text-slate-700 dark:text-slate-300">
                            {isEditingRow ? (
                              <input
                                type="text"
                                value={editingMemberDraft.position || ''}
                                onChange={(e) =>
                                  setEditingMemberDraft((prev) => ({
                                    ...prev,
                                    position: e.target.value,
                                  }))
                                }
                                className="w-36 px-2 py-1 text-xs rounded-lg glass-subpanel text-slate-900 dark:text-white focus:outline-none"
                              />
                            ) : (
                              member.position
                            )}
                          </td>
                          <td className="p-3 text-slate-500 dark:text-slate-400">
                            {isEditingRow ? (
                              <input
                                type="text"
                                value={editingMemberDraft.department || ''}
                                onChange={(e) =>
                                  setEditingMemberDraft((prev) => ({
                                    ...prev,
                                    department: e.target.value,
                                  }))
                                }
                                className="w-36 px-2 py-1 text-xs rounded-lg glass-subpanel text-slate-900 dark:text-white focus:outline-none"
                              />
                            ) : (
                              member.department
                            )}
                          </td>
                          <td className="p-3 text-center whitespace-nowrap">
                            {isEditingRow ? (
                              <select
                                value={editingMemberDraft.role || member.role}
                                onChange={(e) =>
                                  setEditingMemberDraft((prev) => ({
                                    ...prev,
                                    role: e.target.value,
                                  }))
                                }
                                className="px-2 py-1 text-xs rounded-lg glass-subpanel text-slate-900 dark:text-white focus:outline-none"
                              >
                                {['ប្រធានក្រុម', 'អនុប្រធានក្រុម', 'សមាជិក', 'ជំនួយការ'].map((r) => (
                                  <option key={r} value={r} className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                                    {getMemberRoleLabel(r, lang)}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold ${
                                member.role === 'ប្រធានក្រុម' ? 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/20' :
                                member.role === 'អនុប្រធានក្រុម' ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-400 dark:border-blue-500/20' :
                                'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-white/5 dark:text-slate-400 dark:border-white/5'
                              }`}>
                                {getMemberRoleLabel(member.role, lang)}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <div className="inline-flex items-center justify-center gap-1">
                              {isEditingRow ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={handleSaveEditMember}
                                    className="p-1 text-emerald-600 hover:bg-emerald-500/15 dark:text-emerald-400 rounded-md transition cursor-pointer"
                                    title={t('រក្សាទុក', 'Save')}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMemberId(null);
                                      setEditingMemberDraft({});
                                    }}
                                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
                                    title={t('បោះបង់', 'Cancel')}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditMember(member)}
                                    className="p-1 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 rounded-md hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
                                    title={t('កែប្រែ', 'Edit')}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMember(member.id)}
                                    className="p-1 text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded-md hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
                                    title={t('លុប', 'Delete')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                          {t(
                            'មិនទាន់មានសមាជិកក្រុមបន្ថែមនៅឡើយ។ សូមបំពេញទិន្នន័យខាងលើរួចចុច (+) ដើម្បីបន្ថែម។',
                            'No team members added yet. Fill out the fields above and click (+) to add.'
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Objective & AI writer */}
        {activeTab === 'ai-objective' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 pb-2 flex items-center gap-2">
              <Sparkles className="w-4.5 h-4.5 text-amber-500" />
              {t('កម្មវត្ថុនៃបេសកកម្ម និងជំនួយការសរសេរ AI', 'Mission Objectives & AI Writing Assistant')}
            </h3>

            {/* Dedicated Gemini AI Objective Assistant Module */}
            <MissionObjectiveAssistant
              destinations={destinations}
              destinationDistricts={destinationDistricts}
              organization={organization}
              subOrganization={subOrganization}
              title={title}
              durationDays={durationDays}
              transportation={transportation}
              teamSize={members.length}
              purposeNotes={aiDraftNotes}
              onPurposeNotesChange={setAiDraftNotes}
              languageMode={lang}
              onApplySuggestion={(suggestion, includeTitle) => {
                if (suggestion.objective) {
                  setObjective(suggestion.objective);
                }
                if (suggestion.expectedOutcome) {
                  setExpectedOutcome(suggestion.expectedOutcome);
                }
                if (includeTitle && suggestion.titleSuggestion) {
                  setTitle(suggestion.titleSuggestion);
                }
              }}
            />

            {/* Standard inputs for objective and expected outcomes */}
            <div className="grid grid-cols-1 gap-4 mt-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">
                  {t('កម្មវត្ថុ និងគោលបំណងផ្លូវការ (ប្រការ ២)', 'Official Objective & Purpose (Article 2)')}{' '}
                  <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <textarea
                  required
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder={t(
                    'កម្មវត្ថុផ្លូវការនៃការចុះបេសកកម្ម ឧ. ដើម្បីចុះវាយតម្លៃការអនុវត្តប្រព័ន្ធបច្ចេកវិទ្យាព័ត៌មាន...',
                    'Official mission objective e.g. To evaluate IT systems deployment across regional branches...'
                  )}
                  className="w-full h-24 p-3 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition font-sans"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">
                  {t('លទ្ធផលរំពឹងទុក', 'Expected Outcomes')}
                </label>
                <textarea
                  value={expectedOutcome}
                  onChange={(e) => setExpectedOutcome(e.target.value)}
                  placeholder={t(
                    'ឧ. ទទួលបានរបាយការណ៍បច្ចេកទេស និងផែនការកែលម្អ...',
                    'e.g. Technical inspection report and corrective action plan...'
                  )}
                  className="w-full h-20 p-3 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition font-sans"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Budget estimate */}
        {activeTab === 'budget' && (
          <div className="space-y-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-white/5 pb-2 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-amber-500" />
              {t('ការប៉ាន់ប្រមាណ និងគ្រោងថវិការបស់បេសកកម្ម', 'Mission Budget Package & Estimate')}
            </h3>

            {/* Synced Company Budget Package quick control */}
            <div className="glass-subpanel rounded-xl p-4 space-y-3 border border-emerald-500/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {t('កញ្ចប់ថវិកាដែលក្រុមហ៊ុនផ្ដល់ឱ្យ', 'Company-Provided Budget Package')}
                  </span>
                </div>
                {hasCompanyBudget && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompanyBudgetRiels(0);
                      setCompanyBudgetDollars(0);
                      setCompanyBudgetNote('');
                    }}
                    className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    {t('ប្រើផលបូករាយជំនួស', 'Use Itemized Sum Instead')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                    {t('ថវិកា (ដុល្លារ $)', 'Amount (USD $)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={companyBudgetDollars || ''}
                    onChange={(e) => setCompanyBudgetDollars(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 font-mono tabular-nums rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                    {t('ថវិកា (រៀល ៛)', 'Amount (KHR ៛)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={companyBudgetRiels || ''}
                    onChange={(e) => setCompanyBudgetRiels(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 font-mono tabular-nums rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                    {t('កំណត់សម្គាល់កញ្ចប់ថវិកា', 'Budget Package Note')}
                  </label>
                  <input
                    type="text"
                    value={companyBudgetNote}
                    onChange={(e) => setCompanyBudgetNote(e.target.value)}
                    placeholder={t('ឧ. កញ្ចប់ថវិកាក្រុមហ៊ុន SBI', 'e.g. SBI Company Package')}
                    className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
              </div>
            </div>

            {/* Form to enter budget items */}
            <div className="glass-subpanel rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('ប្រភេទចំណាយ', 'Category')}
                </label>
                <select
                  value={tempBudget.category}
                  onChange={(e) => setTempBudget({ ...tempBudget, category: e.target.value as BudgetItem['category'] })}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  {(['ហូបចុក', 'ថ្លៃស្នាក់នៅ', 'មធ្យោបាយធ្វើដំណើរ', 'ប្រេងឥន្ធនៈ', 'ផ្សេងៗ'] as const).map(
                    (cat) => (
                      <option
                        key={cat}
                        value={cat}
                        className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200"
                      >
                        {getBudgetCategoryLabel(cat, lang)}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="lg:col-span-3 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('ការពិពណ៌នាលម្អិត', 'Description')}
                </label>
                <input
                  type="text"
                  value={tempBudget.description}
                  onChange={(e) => setTempBudget({ ...tempBudget, description: e.target.value })}
                  placeholder={t('ឧ. ប្រាក់ហូបចុក ៣នាក់ x ៥ថ្ងៃ', 'e.g. Meals for 3 pax x 5 days')}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('ចំនួន', 'Qty')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={tempBudget.quantity}
                  onChange={(e) => setTempBudget({ ...tempBudget, quantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 font-mono tabular-nums rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('តម្លៃរាយ', 'Unit Price')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={tempBudget.unitPrice}
                  onChange={(e) => setTempBudget({ ...tempBudget, unitPrice: Number(e.target.value) })}
                  placeholder={t('តម្លៃ', 'Price')}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 font-mono tabular-nums placeholder-slate-400 dark:placeholder-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="lg:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block">
                  {t('រូបិយប័ណ្ណ', 'Currency')}
                </label>
                <select
                  value={tempBudget.currency}
                  onChange={(e) => setTempBudget({ ...tempBudget, currency: e.target.value as 'រៀល' | 'ដុល្លារ' })}
                  className="w-full px-3 py-2 text-xs glass-subpanel text-slate-900 dark:text-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                >
                  <option value="រៀល" className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                    {getCurrencyLabel('រៀល', lang)}
                  </option>
                  <option value="ដុល្លារ" className="bg-white dark:bg-[#161922] text-slate-900 dark:text-slate-200">
                    {getCurrencyLabel('ដុល្លារ', lang)}
                  </option>
                </select>
              </div>

              <div className="lg:col-span-1">
                <button
                  type="button"
                  onClick={handleAddBudgetItem}
                  className="w-full flex justify-center items-center gap-1.5 p-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition cursor-pointer shadow-md shadow-amber-500/10"
                  title={t('បន្ថែមថវិកា', 'Add Budget Line')}
                >
                  <Plus className="w-4 h-4" />
                  <span className="lg:hidden">{t('បន្ថែមថវិកា', 'Add Budget Line')}</span>
                </button>
              </div>
            </div>

            {/* List of currently entered budget lines */}
            <div className="glass-subpanel rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-white/40 dark:bg-white/[0.06] border-b border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold">
                    <tr>
                      <th className="p-3 text-center w-12">{t('ល.រ', 'No.')}</th>
                      <th className="p-3 whitespace-nowrap">{t('ប្រភេទចំណាយ', 'Category')}</th>
                      <th className="p-3">{t('ការពិពណ៌នា', 'Description')}</th>
                      <th className="p-3 text-center w-16 whitespace-nowrap">{t('ចំនួន', 'Qty')}</th>
                      <th className="p-3 text-right whitespace-nowrap">{t('តម្លៃរាយ', 'Unit Price')}</th>
                      <th className="p-3 text-right whitespace-nowrap">{t('សរុបរង', 'Subtotal')}</th>
                      <th className="p-3 text-center w-16 whitespace-nowrap">{t('សកម្មភាព', 'Action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {budgetItems.length > 0 ? (
                      budgetItems.map((item, index) => (
                        <tr key={item.id} className="hover:bg-white/45 dark:hover:bg-white/[0.05] transition">
                          <td className="p-3 text-center font-semibold font-mono tabular-nums">{index + 1}</td>
                          <td className="p-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                            {getBudgetCategoryLabel(item.category, lang)}
                          </td>
                          <td className="p-3 text-slate-700 dark:text-slate-300">{item.description}</td>
                          <td className="p-3 text-center text-slate-500 dark:text-slate-400 font-mono tabular-nums">{item.quantity}</td>
                          <td className="p-3 text-right text-slate-700 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">{formatCurrency(item.unitPrice, item.currency)}</td>
                          <td className="p-3 text-right font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums whitespace-nowrap">{formatCurrency(item.total, item.currency)}</td>
                          <td className="p-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveBudgetItem(item.id)}
                              className="p-1 text-slate-400 hover:text-red-500 dark:hover:text-red-400 rounded-md hover:bg-slate-100 dark:hover:bg-white/5 transition cursor-pointer"
                              title={t('លុប', 'Delete')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                          {t(
                            'មិនទាន់មានទិន្នន័យចំណាយត្រូវបានបន្ថែមនៅឡើយទេ។ សូមបំពេញរួចចុច (+) ដើម្បីបន្ថែម ឬប្រើកញ្ចប់ថវិកាដែលក្រុមហ៊ុនផ្ដល់ឱ្យខាងលើ។',
                            'No itemized budget lines added yet. Fill in above and click (+) or use a Company Budget Package.'
                          )}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Total display box */}
            <div className="flex flex-wrap items-center justify-between gap-4 glass-subpanel p-4 rounded-xl font-mono tabular-nums">
              {hasCompanyBudget && budgetItems.length > 0 ? (
                <div className="text-xs font-sans text-slate-600 dark:text-slate-300">
                  {t('ប៉ាន់ស្មានតាមបញ្ជីរាយ:', 'Itemized Estimate:')}{' '}
                  <span className="font-mono font-bold">
                    {itemizedBudgetRiels.toLocaleString()} ៛ · ${itemizedBudgetDollars.toLocaleString()}
                  </span>
                </div>
              ) : (
                <div className="text-xs font-sans text-slate-500 dark:text-slate-400">
                  {hasCompanyBudget
                    ? t('កញ្ចប់ថវិកាក្រុមហ៊ុនផ្ដល់ឱ្យ (ថវិកាផ្លូវការ)', 'Company Budget Package (Active Mission Budget)')
                    : t('សរុបតាមតារាងប៉ាន់ប្រមាណ', 'Total from itemized budget')}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 sm:gap-6 ml-auto">
                <div className="text-right">
                  <span className="text-[10px] font-bold font-sans text-slate-500 dark:text-slate-400 uppercase block">
                    {t('ថវិកាសរុប (រៀល)', 'Total Budget (KHR)')}
                  </span>
                  <span className="text-base font-extrabold text-amber-600 dark:text-amber-500 mt-0.5 block">
                    {totalBudgetRiels.toLocaleString()} ៛
                  </span>
                </div>
                <div className="w-px h-8 bg-slate-200 dark:bg-white/10"></div>
                <div className="text-right">
                  <span className="text-[10px] font-bold font-sans text-slate-500 dark:text-slate-400 uppercase block">
                    {t('ថវិកាសរុប (ដុល្លារ)', 'Total Budget (USD)')}
                  </span>
                  <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                    ${totalBudgetDollars.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 6: Signatures & approval */}
        {activeTab === 'approval' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 pb-2 flex items-center gap-2">
              <Signature className="w-4 h-4 text-amber-500" />
              {t('ព័ត៌មានចុះហត្ថលេខា និងសិទ្ធិអនុម័តលិខិត', 'Signatory & Mission Approval')}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('ទីកន្លែងចុះហត្ថលេខា', 'Signed Place')}
                </label>
                <input
                  type="text"
                  value={signedPlace}
                  onChange={(e) => setSignedPlace(e.target.value)}
                  placeholder={t('ឧ. រាជធានីភ្នំពេញ', 'e.g. Phnom Penh')}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('កាលបរិច្ឆេទចុះហត្ថលេខា', 'Signed Date')}
                </label>
                <input
                  type="date"
                  value={signedDate}
                  onChange={(e) => setSignedDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('តួនាទីអ្នកមានសិទ្ធិចុះហត្ថលេខា', 'Signatory Title')}{' '}
                  <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={signatoryTitle}
                  onChange={(e) => setSignatoryTitle(e.target.value)}
                  placeholder={t('ឧ. អគ្គនាយក ឬ ប្រធានក្រុមហ៊ុន', 'e.g. Director General or CEO')}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {t('គោត្តនាម-នាមខ្លួនអ្នកចុះហត្ថលេខា', 'Signatory Name')}{' '}
                  <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={signatoryName}
                  onChange={(e) => setSignatoryName(e.target.value)}
                  placeholder={t('ឧ. សុខ ជា', 'e.g. Sok Chea')}
                  className="w-full px-3 py-2 text-sm glass-subpanel text-slate-900 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500 transition"
                />
              </div>

              <div className="space-y-2 md:col-span-2 pt-2">
                <MissionApprovalStepper
                  status={status}
                  approvalHistory={initialMission?.approvalHistory}
                  languageMode={lang}
                  variant="full"
                  onChangeStatus={setStatus}
                />
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Navigation Buttons Row */}
      <div className="glass-panel p-4 rounded-2xl flex justify-between items-center">
        <button
          type="button"
          disabled={currentTabIndex === 0}
          onClick={handlePrev}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white glass-subpanel hover:bg-white/80 dark:hover:bg-white/10 rounded-xl font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('ត្រឡប់ថយក្រោយ', 'Previous')}
        </button>

        {currentTabIndex < tabs.length - 1 ? (
          <button
            type="button"
            onClick={handleNext}
            className="flex items-center gap-1.5 px-4 py-2 text-xs bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black font-semibold rounded-xl border border-white/40 shadow-[0_6px_16px_rgba(245,158,11,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] transition cursor-pointer"
          >
            {t('បន្តទៅជំហានបន្ទាប់', 'Next Step')}
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="submit"
            className="flex items-center gap-1.5 px-5 py-2 text-xs bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-extrabold rounded-xl border border-white/30 shadow-[0_6px_16px_rgba(16,185,129,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] transition cursor-pointer"
          >
            {t('រក្សាទុក និងបង្កើតលិខិតបញ្ជា', 'Save & Generate Order')}
          </button>
        )}
      </div>

    </form>
  );
}
