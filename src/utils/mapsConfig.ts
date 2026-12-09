/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CAMBODIA_PROVINCES, CambodiaProvince } from '../types';

export const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export const GMP_ATTRIBUTION_IDS: string[] = ['gmp_mcp_codeassist_v1_aistudio'];

export const CAMBODIA_CENTER: google.maps.LatLngLiteral = {
  lat: 12.5657,
  lng: 104.991,
};

export const PHNOM_PENH_HUB: CambodiaProvince =
  CAMBODIA_PROVINCES.find((p) => p.nameEn === 'Phnom Penh') || {
    nameKh: 'ភ្នំពេញ',
    nameEn: 'Phnom Penh',
    region: 'Plains',
    lat: 11.5564,
    lng: 104.9282,
  };

export function findProvinceByName(name: string): CambodiaProvince | undefined {
  const normalized = name.trim().toLowerCase();
  if (!normalized) return undefined;
  return CAMBODIA_PROVINCES.find(
    (p) =>
      p.nameKh.toLowerCase() === normalized ||
      p.nameEn.toLowerCase() === normalized ||
      normalized.includes(p.nameKh.toLowerCase()) ||
      normalized.includes(p.nameEn.toLowerCase())
  );
}

export function dispatchGmpQuotaExceeded(): void {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { status?: unknown; code?: unknown; message?: unknown };
  };
  const statusStr = String(anyErr.status || anyErr.error?.status || '');
  const codeNum = Number(anyErr.code || anyErr.error?.code || 0);
  const messageStr = String(anyErr.message || anyErr.error?.message || err);

  return (
    codeNum === 429 ||
    statusStr === 'RESOURCE_EXHAUSTED' ||
    statusStr === 'OVER_QUERY_LIMIT' ||
    messageStr.includes('RESOURCE_EXHAUSTED') ||
    messageStr.includes('OVER_QUERY_LIMIT') ||
    messageStr.includes('OverQuotaMapError') ||
    messageStr.includes('QuotaExceededError') ||
    messageStr.includes('429')
  );
}

export function formatDurationCompact(minutes: number, lang: 'bilingual' | 'km' | 'en'): string {
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (lang === 'en') {
    if (hrs === 0) return `${mins} min`;
    return `${hrs}h ${mins}m`;
  }
  if (hrs === 0) return `${mins} នាទី`;
  return `${hrs} ម៉ោង ${mins} នាទី`;
}
