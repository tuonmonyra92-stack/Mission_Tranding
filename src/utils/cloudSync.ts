/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AppSettings, DailyExpense, MissionOrder } from '../types';

const sanitizeId = (rawId: string): string => {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  return cleaned || crypto.randomUUID();
};

const clampString = (val: unknown, maxLen: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val : fallback;
  return s.slice(0, maxLen);
};

const clampNumber = (val: unknown, fallback = 0): number => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const stripUndefinedDeep = <T>(obj: T): T => {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(obj as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return obj;
};

export function buildMissionFirestoreCreatePayload(mission: MissionOrder, uid: string) {
  const missionId = sanitizeId(mission.id);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id: missionId,
    code: clampString(mission.code, 120),
    title: clampString(mission.title, 300),
    organization: clampString(mission.organization, 240),
    subOrganization: clampString(mission.subOrganization, 240),
    destinations: (mission.destinations || []).slice(0, 30).map((d) => clampString(d, 120)),
    startDate: clampString(mission.startDate, 32),
    endDate: clampString(mission.endDate, 32),
    durationDays: Math.min(3650, Math.max(0, clampNumber(mission.durationDays, 1))),
    transportation: clampString(mission.transportation, 200),
    objective: clampString(mission.objective, 4000),
    expectedOutcome: clampString(mission.expectedOutcome, 4000),
    members: stripUndefinedDeep((mission.members || []).slice(0, 50)),
    budgetItems: stripUndefinedDeep((mission.budgetItems || []).slice(0, 100)),
    totalBudgetRiels: clampNumber(mission.totalBudgetRiels, 0),
    totalBudgetDollars: clampNumber(mission.totalBudgetDollars, 0),
    status: mission.status || 'draft',
    signedPlace: clampString(mission.signedPlace, 120),
    signedDate: clampString(mission.signedDate, 64),
    signatoryTitle: clampString(mission.signatoryTitle, 160),
    signatoryName: clampString(mission.signatoryName, 160),
    createdAt: clampString(mission.createdAt || new Date().toISOString(), 64),
    firestoreCreatedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (mission.destinationDistricts) {
    payload.destinationDistricts = stripUndefinedDeep(mission.destinationDistricts);
  }
  if (mission.branchCheckIns) {
    payload.branchCheckIns = stripUndefinedDeep(mission.branchCheckIns.slice(0, 50));
  }
  if (typeof mission.companyBudgetRiels === 'number') {
    payload.companyBudgetRiels = clampNumber(mission.companyBudgetRiels, 0);
  }
  if (typeof mission.companyBudgetDollars === 'number') {
    payload.companyBudgetDollars = clampNumber(mission.companyBudgetDollars, 0);
  }
  if (typeof mission.companyBudgetNote === 'string' && mission.companyBudgetNote.trim()) {
    payload.companyBudgetNote = clampString(mission.companyBudgetNote, 500);
  }
  if (mission.approvalHistory) {
    payload.approvalHistory = stripUndefinedDeep(mission.approvalHistory);
  }
  if (typeof mission.digitalSignatureDataUrl === 'string' && mission.digitalSignatureDataUrl) {
    payload.digitalSignatureDataUrl = clampString(mission.digitalSignatureDataUrl, 180000);
  }
  if (typeof mission.officialStampDataUrl === 'string' && mission.officialStampDataUrl) {
    payload.officialStampDataUrl = clampString(mission.officialStampDataUrl, 180000);
  }
  if (typeof mission.signedByName === 'string' && mission.signedByName) {
    payload.signedByName = clampString(mission.signedByName, 160);
  }
  if (typeof mission.signedAt === 'string' && mission.signedAt) {
    payload.signedAt = clampString(mission.signedAt, 64);
  }

  return { missionId, payload };
}

export function buildMissionFirestoreUpdatePayload(mission: MissionOrder) {
  return {
    code: clampString(mission.code, 120),
    title: clampString(mission.title, 300),
    organization: clampString(mission.organization, 240),
    subOrganization: clampString(mission.subOrganization, 240),
    destinations: (mission.destinations || []).slice(0, 30).map((d) => clampString(d, 120)),
    destinationDistricts: mission.destinationDistricts
      ? stripUndefinedDeep(mission.destinationDistricts)
      : deleteField(),
    branchCheckIns: mission.branchCheckIns
      ? stripUndefinedDeep(mission.branchCheckIns.slice(0, 50))
      : deleteField(),
    startDate: clampString(mission.startDate, 32),
    endDate: clampString(mission.endDate, 32),
    durationDays: Math.min(3650, Math.max(0, clampNumber(mission.durationDays, 1))),
    transportation: clampString(mission.transportation, 200),
    objective: clampString(mission.objective, 4000),
    expectedOutcome: clampString(mission.expectedOutcome, 4000),
    members: stripUndefinedDeep((mission.members || []).slice(0, 50)),
    budgetItems: stripUndefinedDeep((mission.budgetItems || []).slice(0, 100)),
    companyBudgetRiels:
      typeof mission.companyBudgetRiels === 'number'
        ? clampNumber(mission.companyBudgetRiels, 0)
        : deleteField(),
    companyBudgetDollars:
      typeof mission.companyBudgetDollars === 'number'
        ? clampNumber(mission.companyBudgetDollars, 0)
        : deleteField(),
    companyBudgetNote:
      typeof mission.companyBudgetNote === 'string' && mission.companyBudgetNote.trim()
        ? clampString(mission.companyBudgetNote, 500)
        : deleteField(),
    totalBudgetRiels: clampNumber(mission.totalBudgetRiels, 0),
    totalBudgetDollars: clampNumber(mission.totalBudgetDollars, 0),
    status: mission.status || 'draft',
    approvalHistory: mission.approvalHistory
      ? stripUndefinedDeep(mission.approvalHistory)
      : deleteField(),
    signedPlace: clampString(mission.signedPlace, 120),
    signedDate: clampString(mission.signedDate, 64),
    signatoryTitle: clampString(mission.signatoryTitle, 160),
    signatoryName: clampString(mission.signatoryName, 160),
    digitalSignatureDataUrl:
      typeof mission.digitalSignatureDataUrl === 'string' && mission.digitalSignatureDataUrl
        ? clampString(mission.digitalSignatureDataUrl, 180000)
        : deleteField(),
    officialStampDataUrl:
      typeof mission.officialStampDataUrl === 'string' && mission.officialStampDataUrl
        ? clampString(mission.officialStampDataUrl, 180000)
        : deleteField(),
    signedByName:
      typeof mission.signedByName === 'string' && mission.signedByName
        ? clampString(mission.signedByName, 160)
        : deleteField(),
    signedAt:
      typeof mission.signedAt === 'string' && mission.signedAt
        ? clampString(mission.signedAt, 64)
        : deleteField(),
    updatedAt: serverTimestamp(),
  };
}

export function buildExpenseFirestoreCreatePayload(expense: DailyExpense, uid: string) {
  const expenseId = sanitizeId(expense.id);
  const payload: Record<string, unknown> = {
    ownerId: uid,
    id: expenseId,
    date: clampString(expense.date, 32),
    category: clampString(expense.category, 80),
    description: clampString(expense.description, 500),
    amount: Math.max(0, clampNumber(expense.amount, 0)),
    currency: expense.currency === 'ដុល្លារ' ? 'ដុល្លារ' : 'រៀល',
    paymentMethod: clampString(expense.paymentMethod, 80),
    createdAt: clampString(expense.createdAt || new Date().toISOString(), 64),
    firestoreCreatedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (expense.time) payload.time = clampString(expense.time, 16);
  if (expense.province) payload.province = clampString(expense.province, 120);
  if (expense.district) payload.district = clampString(expense.district, 120);
  if (expense.location) payload.location = clampString(expense.location, 240);
  if (expense.missionId) payload.missionId = clampString(expense.missionId, 128);
  if (expense.receiptNote) payload.receiptNote = clampString(expense.receiptNote, 300);
  if (typeof expense.isSplit === 'boolean') payload.isSplit = expense.isSplit;
  if (typeof expense.splitCount === 'number') payload.splitCount = clampNumber(expense.splitCount, 2);
  if (expense.splitWith) {
    payload.splitWith = expense.splitWith.slice(0, 50).map((s) => clampString(s, 120));
  }
  if (expense.splitAmounts) {
    payload.splitAmounts = stripUndefinedDeep(expense.splitAmounts);
  }
  if (expense.paidBy) payload.paidBy = clampString(expense.paidBy, 120);
  if (typeof expense.isSettled === 'boolean') payload.isSettled = expense.isSettled;
  if (expense.settledAt) payload.settledAt = clampString(expense.settledAt, 64);
  if (expense.settledParticipants) {
    payload.settledParticipants = expense.settledParticipants
      .slice(0, 50)
      .map((s) => clampString(s, 120));
  }

  return { expenseId, payload };
}

export function buildExpenseFirestoreUpdatePayload(expense: DailyExpense) {
  return {
    date: clampString(expense.date, 32),
    time: expense.time ? clampString(expense.time, 16) : deleteField(),
    category: clampString(expense.category, 80),
    description: clampString(expense.description, 500),
    amount: Math.max(0, clampNumber(expense.amount, 0)),
    currency: expense.currency === 'ដុល្លារ' ? 'ដុល្លារ' : 'រៀល',
    paymentMethod: clampString(expense.paymentMethod, 80),
    province: expense.province ? clampString(expense.province, 120) : deleteField(),
    district: expense.district ? clampString(expense.district, 120) : deleteField(),
    location: expense.location ? clampString(expense.location, 240) : deleteField(),
    missionId: expense.missionId ? clampString(expense.missionId, 128) : deleteField(),
    receiptNote: expense.receiptNote ? clampString(expense.receiptNote, 300) : deleteField(),
    isSplit: typeof expense.isSplit === 'boolean' ? expense.isSplit : deleteField(),
    splitCount:
      typeof expense.splitCount === 'number' ? clampNumber(expense.splitCount, 2) : deleteField(),
    splitWith: expense.splitWith
      ? expense.splitWith.slice(0, 50).map((s) => clampString(s, 120))
      : deleteField(),
    splitAmounts: expense.splitAmounts ? stripUndefinedDeep(expense.splitAmounts) : deleteField(),
    paidBy: expense.paidBy ? clampString(expense.paidBy, 120) : deleteField(),
    isSettled: typeof expense.isSettled === 'boolean' ? expense.isSettled : deleteField(),
    settledAt: expense.settledAt ? clampString(expense.settledAt, 64) : deleteField(),
    settledParticipants: expense.settledParticipants
      ? expense.settledParticipants.slice(0, 50).map((s) => clampString(s, 120))
      : deleteField(),
    updatedAt: serverTimestamp(),
  };
}

export function buildSettingsFirestoreCreatePayload(settings: AppSettings, uid: string) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    defaultOrganization: clampString(settings.defaultOrganization, 240),
    defaultSubOrganization: clampString(settings.defaultSubOrganization, 240),
    defaultSignedPlace: clampString(settings.defaultSignedPlace, 120),
    defaultSignatoryTitle: clampString(settings.defaultSignatoryTitle, 160),
    defaultSignatoryName: clampString(settings.defaultSignatoryName, 160),
    defaultExchangeRate: Math.min(1000000, Math.max(1, clampNumber(settings.defaultExchangeRate, 4000))),
    defaultCurrency: settings.defaultCurrency === 'ដុល្លារ' ? 'ដុល្លារ' : 'រៀល',
    languageMode: settings.languageMode || 'bilingual',
    theme: settings.theme === 'light' ? 'light' : 'dark',
    budgetWarningThresholdPercent: Math.min(
      99,
      Math.max(50, Math.round(clampNumber(settings.budgetWarningThresholdPercent, 80)))
    ),
    enableBudgetNotifications: settings.enableBudgetNotifications !== false,
    firestoreCreatedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (settings.savedSignatureDataUrl) {
    payload.savedSignatureDataUrl = clampString(settings.savedSignatureDataUrl, 180000);
  }
  if (settings.savedStampDataUrl) {
    payload.savedStampDataUrl = clampString(settings.savedStampDataUrl, 180000);
  }
  if (settings.paymentQrDataUrl) {
    payload.paymentQrDataUrl = clampString(settings.paymentQrDataUrl, 180000);
  }
  if (settings.paymentQrLink) {
    payload.paymentQrLink = clampString(settings.paymentQrLink, 500);
  }
  if (settings.paymentQrBankName) {
    payload.paymentQrBankName = clampString(settings.paymentQrBankName, 120);
  }
  if (settings.paymentQrAccountName) {
    payload.paymentQrAccountName = clampString(settings.paymentQrAccountName, 120);
  }
  if (settings.paymentQrAccountNumber) {
    payload.paymentQrAccountNumber = clampString(settings.paymentQrAccountNumber, 80);
  }
  return payload;
}

export function buildSettingsFirestoreUpdatePayload(settings: AppSettings) {
  return {
    defaultOrganization: clampString(settings.defaultOrganization, 240),
    defaultSubOrganization: clampString(settings.defaultSubOrganization, 240),
    defaultSignedPlace: clampString(settings.defaultSignedPlace, 120),
    defaultSignatoryTitle: clampString(settings.defaultSignatoryTitle, 160),
    defaultSignatoryName: clampString(settings.defaultSignatoryName, 160),
    defaultExchangeRate: Math.min(1000000, Math.max(1, clampNumber(settings.defaultExchangeRate, 4000))),
    defaultCurrency: settings.defaultCurrency === 'ដុល្លារ' ? 'ដុល្លារ' : 'រៀល',
    languageMode: settings.languageMode || 'bilingual',
    theme: settings.theme === 'light' ? 'light' : 'dark',
    budgetWarningThresholdPercent: Math.min(
      99,
      Math.max(50, Math.round(clampNumber(settings.budgetWarningThresholdPercent, 80)))
    ),
    enableBudgetNotifications: settings.enableBudgetNotifications !== false,
    savedSignatureDataUrl: settings.savedSignatureDataUrl
      ? clampString(settings.savedSignatureDataUrl, 180000)
      : deleteField(),
    savedStampDataUrl: settings.savedStampDataUrl
      ? clampString(settings.savedStampDataUrl, 180000)
      : deleteField(),
    paymentQrDataUrl: settings.paymentQrDataUrl
      ? clampString(settings.paymentQrDataUrl, 180000)
      : deleteField(),
    paymentQrLink: settings.paymentQrLink
      ? clampString(settings.paymentQrLink, 500)
      : deleteField(),
    paymentQrBankName: settings.paymentQrBankName
      ? clampString(settings.paymentQrBankName, 120)
      : deleteField(),
    paymentQrAccountName: settings.paymentQrAccountName
      ? clampString(settings.paymentQrAccountName, 120)
      : deleteField(),
    paymentQrAccountNumber: settings.paymentQrAccountNumber
      ? clampString(settings.paymentQrAccountNumber, 80)
      : deleteField(),
    updatedAt: serverTimestamp(),
  };
}

export function subscribeUserMissions(
  uid: string,
  onData: (missions: MissionOrder[], cloudIds: Set<string>) => void,
  onError?: (err: unknown) => void
) {
  const path = `users/${uid}/missions`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const ids = new Set<string>();
      const list: MissionOrder[] = snapshot.docs.map((d) => {
        ids.add(d.id);
        const raw = d.data() as Record<string, unknown>;
        const {
          ownerId: _ownerId,
          firestoreCreatedAt: _fc,
          updatedAt: _ua,
          ...rest
        } = raw;
        return rest as unknown as MissionOrder;
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(list, ids);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserExpenses(
  uid: string,
  onData: (expenses: DailyExpense[], cloudIds: Set<string>) => void,
  onError?: (err: unknown) => void
) {
  const path = `users/${uid}/expenses`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(500));
  return onSnapshot(
    q,
    (snapshot) => {
      const ids = new Set<string>();
      const list: DailyExpense[] = snapshot.docs.map((d) => {
        ids.add(d.id);
        const raw = d.data() as Record<string, unknown>;
        const {
          ownerId: _ownerId,
          firestoreCreatedAt: _fc,
          updatedAt: _ua,
          ...rest
        } = raw;
        return rest as unknown as DailyExpense;
      });
      list.sort((a, b) =>
        a.date !== b.date
          ? (b.date || '').localeCompare(a.date || '')
          : (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      onData(list, ids);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeUserSettings(
  uid: string,
  onData: (settings: Partial<AppSettings> | null, existsInCloud: boolean) => void,
  onError?: (err: unknown) => void
) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null, false);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      const {
        ownerId: _ownerId,
        firestoreCreatedAt: _fc,
        updatedAt: _ua,
        ...rest
      } = raw;
      onData(rest as Partial<AppSettings>, true);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveMissionToCloud(
  uid: string,
  mission: MissionOrder,
  existsInCloud: boolean
): Promise<string> {
  const { missionId, payload } = buildMissionFirestoreCreatePayload(mission, uid);
  const path = `users/${uid}/missions/${missionId}`;
  try {
    const ref = doc(db, 'users', uid, 'missions', missionId);
    if (existsInCloud) {
      await updateDoc(ref, buildMissionFirestoreUpdatePayload(mission));
    } else {
      await setDoc(ref, payload);
    }
    return missionId;
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMissionFromCloud(uid: string, missionId: string): Promise<void> {
  const cleanId = sanitizeId(missionId);
  const path = `users/${uid}/missions/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'missions', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveExpenseToCloud(
  uid: string,
  expense: DailyExpense,
  existsInCloud: boolean
): Promise<string> {
  const { expenseId, payload } = buildExpenseFirestoreCreatePayload(expense, uid);
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    const ref = doc(db, 'users', uid, 'expenses', expenseId);
    if (existsInCloud) {
      await updateDoc(ref, buildExpenseFirestoreUpdatePayload(expense));
    } else {
      await setDoc(ref, payload);
    }
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExpenseFromCloud(uid: string, expenseId: string): Promise<void> {
  const cleanId = sanitizeId(expenseId);
  const path = `users/${uid}/expenses/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSettingsToCloud(
  uid: string,
  settings: AppSettings,
  existsInCloud: boolean
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    if (existsInCloud) {
      await updateDoc(ref, buildSettingsFirestoreUpdatePayload(settings));
    } else {
      await setDoc(ref, buildSettingsFirestoreCreatePayload(settings, uid));
    }
  } catch (error) {
    handleFirestoreError(error, existsInCloud ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function batchSyncToCloud(params: {
  uid: string;
  missions: MissionOrder[];
  expenses: DailyExpense[];
  settings?: AppSettings;
  existingMissionIds: Set<string>;
  existingExpenseIds: Set<string>;
  settingsExistsInCloud: boolean;
}): Promise<void> {
  const {
    uid,
    missions,
    expenses,
    settings,
    existingMissionIds,
    existingExpenseIds,
    settingsExistsInCloud,
  } = params;
  const operations: Array<() => void> = [];
  let batch = writeBatch(db);
  let opCount = 0;
  const commits: Promise<void>[] = [];

  const flushIfNeeded = () => {
    if (opCount >= 400) {
      commits.push(batch.commit());
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  if (settings) {
    const ref = doc(db, 'users', uid);
    if (settingsExistsInCloud) {
      batch.update(ref, buildSettingsFirestoreUpdatePayload(settings));
    } else {
      batch.set(ref, buildSettingsFirestoreCreatePayload(settings, uid));
    }
    opCount += 1;
    flushIfNeeded();
  }

  for (const m of missions) {
    const { missionId, payload } = buildMissionFirestoreCreatePayload(m, uid);
    const ref = doc(db, 'users', uid, 'missions', missionId);
    if (existingMissionIds.has(missionId)) {
      batch.update(ref, buildMissionFirestoreUpdatePayload(m));
    } else {
      batch.set(ref, payload);
    }
    opCount += 1;
    flushIfNeeded();
  }

  for (const e of expenses) {
    const { expenseId, payload } = buildExpenseFirestoreCreatePayload(e, uid);
    const ref = doc(db, 'users', uid, 'expenses', expenseId);
    if (existingExpenseIds.has(expenseId)) {
      batch.update(ref, buildExpenseFirestoreUpdatePayload(e));
    } else {
      batch.set(ref, payload);
    }
    opCount += 1;
    flushIfNeeded();
  }

  if (opCount > 0) {
    commits.push(batch.commit());
  }

  try {
    await Promise.all(commits);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
  void operations;
}

export async function clearUserCloudData(
  uid: string,
  missionIds: string[],
  expenseIds: string[]
): Promise<void> {
  let batch = writeBatch(db);
  let opCount = 0;
  const commits: Promise<void>[] = [];

  const flushIfNeeded = () => {
    if (opCount >= 400) {
      commits.push(batch.commit());
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  for (const id of missionIds) {
    batch.delete(doc(db, 'users', uid, 'missions', sanitizeId(id)));
    opCount += 1;
    flushIfNeeded();
  }
  for (const id of expenseIds) {
    batch.delete(doc(db, 'users', uid, 'expenses', sanitizeId(id)));
    opCount += 1;
    flushIfNeeded();
  }

  if (opCount > 0) {
    commits.push(batch.commit());
  }

  try {
    await Promise.all(commits);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
