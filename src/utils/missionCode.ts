/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CAMBODIA_PROVINCES } from '../types';

export const PROVINCE_SHORT_CODES: Record<string, string> = {
  'ភ្នំពេញ': 'PP',
  'សៀមរាប': 'SR',
  'ព្រះសីហនុ': 'SHV',
  'បាត់ដំបង': 'BTB',
  'កំពត': 'KP',
  'កែប': 'KEP',
  'កោះកុង': 'KKG',
  'កំពង់ចាម': 'KCM',
  'កំពង់ធំ': 'KTH',
  'កំពង់ឆ្នាំង': 'KCH',
  'កំពង់ស្ពឺ': 'KSP',
  'កណ្តាល': 'KDL',
  'តាកែវ': 'TKO',
  'ព្រៃវែង': 'PVG',
  'ស្វាយរៀង': 'SVR',
  'ត្បូងឃ្មុំ': 'TKM',
  'បន្ទាយមានជ័យ': 'BMC',
  'ប៉ៃលិន': 'PLN',
  'ពោធិ៍សាត់': 'PST',
  'ឧត្តរមានជ័យ': 'OMC',
  'ព្រះវិហារ': 'PVH',
  'ស្ទឹងត្រែង': 'STR',
  'ក្រចេះ': 'KRT',
  'មណ្ឌលគិរី': 'MDK',
  'រតនគិរី': 'RTK',
};

export function getProvinceShortCode(provinceInput?: string): string {
  if (!provinceInput) return 'MO';
  const trimmed = provinceInput.trim();
  if (PROVINCE_SHORT_CODES[trimmed]) {
    return PROVINCE_SHORT_CODES[trimmed];
  }
  const match = CAMBODIA_PROVINCES.find(
    (p) => p.nameKh === trimmed || p.nameEn.toLowerCase() === trimmed.toLowerCase()
  );
  if (match && PROVINCE_SHORT_CODES[match.nameKh]) {
    return PROVINCE_SHORT_CODES[match.nameKh];
  }
  return 'MO';
}

export function getLocationPrefixForDestinations(destinations: string[] = []): string {
  if (!destinations || destinations.length === 0) return 'MO';
  return getProvinceShortCode(destinations[0]);
}

function resolveTwoDigitYear(dateStr?: string): string {
  if (dateStr && /^\d{4}/.test(dateStr)) {
    return dateStr.slice(2, 4);
  }
  return new Date().getFullYear().toString().slice(-2);
}

/**
 * Generates a short, clean location-based Mission Order Code, e.g.:
 * - Phnom Penh: `PP-01/26`
 * - Siem Reap: `SR-02/26`
 * - Default (no destination selected yet): `MO-01/26`
 */
export function generateLocationMissionCode(options: {
  destinations?: string[];
  startDate?: string;
  signedDate?: string;
  existingCodes?: string[];
}): string {
  const { destinations = [], startDate, signedDate, existingCodes = [] } = options;
  const prefix = getLocationPrefixForDestinations(destinations);
  const yy = resolveTwoDigitYear(startDate || signedDate);

  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^${escapedPrefix}-(\\d+)/${yy}$`, 'i');

  let maxSeq = 0;
  const normalizedExisting = new Set<string>();

  for (const rawCode of existingCodes) {
    const clean = (rawCode || '').trim();
    if (!clean) continue;
    normalizedExisting.add(clean.toUpperCase());
    const match = clean.match(pattern);
    if (match) {
      const seq = Number(match[1]);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${prefix}-${String(nextSeq).padStart(2, '0')}/${yy}`;
  while (normalizedExisting.has(candidate.toUpperCase())) {
    nextSeq += 1;
    candidate = `${prefix}-${String(nextSeq).padStart(2, '0')}/${yy}`;
  }

  return candidate;
}

/**
 * Checks whether a code looks like an auto-generated code (either the legacy `លេខ៖ 123/26 ប.ក` format
 * or the clean short `{PREFIX}-{SEQ}/{YY}` format).
 */
export function isLegacyRandomMissionCode(code: string): boolean {
  return /^លេខ៖\s*[\d០-៩]+\/[\d០-៩]+\s*ប\.ក$/u.test((code || '').trim());
}

/**
 * Strips any redundant `លេខ៖` / `Ref:` prefix when rendering official document headers.
 */
export function stripMissionCodePrefix(code?: string): string {
  if (!code) return '';
  return code
    .replace(/^(លេខ៖|លេខ:|Ref:)\s*/i, '')
    .trim();
}
