/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AppSettings,
  BudgetItem,
  CAMBODIA_PROVINCES,
  ExpenseCategory,
  MissionStatus,
  PaymentMethod,
} from '../types';
import { CAMBODIA_DISTRICTS } from '../data/cambodiaDistricts';

export type LanguageMode = AppSettings['languageMode'];

export function tr(lang: LanguageMode, km: string, en: string): string {
  if (lang === 'km') return km;
  if (lang === 'en') return en;
  if (km === en) return km;
  return `${km} · ${en}`;
}

export const CATEGORY_EN_MAP: Record<ExpenseCategory, string> = {
  'ហូបចុក': 'Food & Meals',
  'កាហ្វេ & ភេសជ្ជៈ': 'Coffee & Drinks',
  'ស្នាក់នៅ': 'Lodging',
  'ធ្វើដំណើរ': 'Travel',
  'ប្រេងឥន្ធនៈ': 'Fuel',
  'ឧបករណ៍ & បច្ចេកទេស': 'Equipment & Tech',
  'សម្ភារៈការិយាល័យ': 'Office Supplies',
  'ទំនាក់ទំនង': 'Communications',
  'ជួសជុល & ថែទាំ': 'Repair & Maintenance',
  'ថ្លៃសេវា & រដ្ឋបាល': 'Service & Admin',
  'ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន': 'Delivery & Courier',
  'ទទួលភ្ញៀវ & ប្រជុំ': 'Hospitality & Meetings',
  'សុខភាព & ឱសថ': 'Health & Pharmacy',
  'ផ្សេងៗ': 'Other',
};

export function getCategoryLabel(cat: ExpenseCategory, lang: LanguageMode): string {
  const en = CATEGORY_EN_MAP[cat] || cat;
  return tr(lang, cat, en);
}

export const PAYMENT_METHOD_EN_MAP: Record<PaymentMethod, string> = {
  'សាច់ប្រាក់': 'Cash',
  'ABA / ធនាគារ': 'ABA / Bank',
  'SBI / ធនាគារ': 'SBI / Bank',
  'ថវិកាអង្គភាព': 'Org Budget',
  'ប័ណ្ណឥណទាន': 'Credit Card',
};

export function getPaymentMethodLabel(method: PaymentMethod, lang: LanguageMode): string {
  const en = PAYMENT_METHOD_EN_MAP[method] || method;
  return tr(lang, method, en);
}

export const MISSION_STATUS_LABELS: Record<
  MissionStatus,
  { km: string; kmShort: string; en: string }
> = {
  draft: { km: 'សេចក្តីព្រាង', kmShort: 'ព្រាង', en: 'Draft' },
  pending: { km: 'រង់ចាំពិនិត្យ', kmShort: 'រង់ចាំ', en: 'Pending' },
  approved: { km: 'បានអនុម័ត', kmShort: 'អនុម័ត', en: 'Approved' },
  ongoing: { km: 'កំពុងដំណើរការ', kmShort: 'ដំណើរការ', en: 'Ongoing' },
  completed: { km: 'បានបញ្ចប់', kmShort: 'បញ្ចប់', en: 'Completed' },
};

export function getMissionStatusLabel(
  status: MissionStatus,
  lang: LanguageMode,
  compact = false
): string {
  const meta = MISSION_STATUS_LABELS[status];
  const kmText = compact ? meta.kmShort : meta.km;
  return tr(lang, kmText, meta.en);
}

export function formatProvinceName(
  provInput: string,
  lang: LanguageMode,
  bilingualBoth = false
): string {
  if (!provInput) return '';
  const match = CAMBODIA_PROVINCES.find(
    (p) => p.nameKh === provInput || p.nameEn.toLowerCase() === provInput.toLowerCase()
  );
  if (!match) return provInput;
  if (lang === 'en') return match.nameEn;
  if (lang === 'km') return match.nameKh;
  return bilingualBoth ? `${match.nameKh} (${match.nameEn})` : match.nameKh;
}

export function formatDistrictName(
  provKh: string,
  distInput: string,
  lang: LanguageMode,
  bilingualBoth = false
): string {
  if (!distInput) return '';
  const list = CAMBODIA_DISTRICTS[provKh] || [];
  const match = list.find(
    (d) => d.nameKh === distInput || d.nameEn.toLowerCase() === distInput.toLowerCase()
  );
  if (!match) return distInput;
  if (lang === 'en') return match.nameEn;
  if (lang === 'km') return match.nameKh;
  return bilingualBoth ? `${match.nameKh} (${match.nameEn})` : match.nameKh;
}

export function formatDestinationsList(
  destinations: string[] = [],
  lang: LanguageMode
): string {
  if (!destinations || destinations.length === 0) return '';
  return destinations.map((p) => formatProvinceName(p, lang)).join(', ');
}

export const GENDER_EN_MAP: Record<string, string> = {
  'ប្រុស': 'Male',
  'ស្រី': 'Female',
};

export function getGenderLabel(gender: string, lang: LanguageMode): string {
  const en = GENDER_EN_MAP[gender] || gender;
  return tr(lang, gender, en);
}

export const MEMBER_ROLE_EN_MAP: Record<string, string> = {
  'ប្រធានក្រុម': 'Team Leader',
  'អនុប្រធានក្រុម': 'Deputy Leader',
  'សមាជិក': 'Member',
  'ជំនួយការ': 'Assistant',
};

export function getMemberRoleLabel(role: string, lang: LanguageMode): string {
  const en = MEMBER_ROLE_EN_MAP[role] || role;
  return tr(lang, role, en);
}

export const BUDGET_CAT_EN_MAP: Record<BudgetItem['category'], string> = {
  'ហូបចុក': 'Meals',
  'ថ្លៃស្នាក់នៅ': 'Accommodation',
  'មធ្យោបាយធ្វើដំណើរ': 'Transportation',
  'ប្រេងឥន្ធនៈ': 'Fuel',
  'ផ្សេងៗ': 'Other',
};

export function getBudgetCategoryLabel(
  cat: BudgetItem['category'] | string,
  lang: LanguageMode
): string {
  const en = BUDGET_CAT_EN_MAP[cat as BudgetItem['category']] || cat;
  return tr(lang, cat, en);
}

export const TRANSPORT_EN_MAP: Record<string, string> = {
  'ឡានក្រុមហ៊ុន/ឡានរដ្ឋ': 'Company / Official Car',
  'ម៉ូតូស្ថាប័ន/ម៉ូតូផ្ទាល់ខ្លួន': 'Official / Personal Motorbike',
  'ឡានឈ្នួល/មធ្យោបាយសាធារណៈ': 'Rental / Public Transport',
  'យន្តហោះ': 'Air Travel',
  'មធ្យោបាយចម្រុះ': 'Mixed Transport',
};

export function getTransportLabel(trans: string, lang: LanguageMode): string {
  const en = TRANSPORT_EN_MAP[trans] || trans;
  return tr(lang, trans, en);
}

export function getCurrencyLabel(
  currency: 'រៀល' | 'ដុល្លារ',
  lang: LanguageMode
): string {
  if (currency === 'រៀល') {
    return tr(lang, 'រៀល (៛)', 'KHR (៛)');
  }
  return tr(lang, 'ដុល្លារ ($)', 'USD ($)');
}

export function getCurrencyShortLabel(
  currency: 'រៀល' | 'ដុល្លារ',
  lang: LanguageMode
): string {
  if (currency === 'រៀល') {
    return tr(lang, 'រៀល', 'KHR');
  }
  return tr(lang, 'ដុល្លារ', 'USD');
}

export const ORG_PRESET_EN_MAP: Record<string, string> = {
  'ក្រុមហ៊ុន ធនាគារ អេស ប៊ី អាយ (ខេមបូឌា) ម.ក': 'SBI Bank (Cambodia) Plc.',
  'ក្រសួងសេដ្ឋកិច្ច និងហិរញ្ញវត្ថុ': 'Ministry of Economy and Finance',
  'ហេដ្ឋារចនាសម្ព័ន្ធ និងប្រតិបត្តិការ': 'Infrastructure & Operations',
  'នាយកដ្ឋានព័ត៌មានវិទ្យា': 'Department of Information Technology',
  'រាជធានីភ្នំពេញ': 'Phnom Penh',
  'អគ្គនាយក': 'Director General',
};

export function formatOrgPresetName(value: string, lang: LanguageMode): string {
  if (!value) return '';
  if (lang === 'en') {
    return ORG_PRESET_EN_MAP[value] || value;
  }
  return value;
}

export const DESCRIPTION_PRESET_EN_MAP: Record<string, string> = {
  'អាហារពេលព្រឹក': 'Breakfast',
  'អាហារថ្ងៃត្រង់ក្រុមការងារ': 'Team Lunch',
  'អាហារពេលល្ងាច': 'Dinner',
  'ទឹកសុទ្ធ & អាហារសម្រន់': 'Water & Snacks',
  'ម្ហូបប្រចាំថ្ងៃ': 'Daily Meals',
  'កាហ្វេ': 'Coffee',
  'កាហ្វេក្រុមការងារ': 'Team Coffee',
  'តែ & ភេសជ្ជៈ': 'Tea & Drinks',
  'ទឹកផ្លែឈើ / ទឹកបរិសុទ្ធ': 'Juice / Bottled Water',
  'ថ្លៃបន្ទប់សណ្ឋាគារ': 'Hotel Room',
  'ថ្លៃផ្ទះសំណាក់': 'Guesthouse Room',
  'បន្ថែមម៉ោង / បន្ទប់បន្ថែម': 'Late Checkout / Extra Room',
  'សំបុត្រឡានក្រុង': 'Bus Ticket',
  'ថ្លៃ PassApp / Grab': 'PassApp / Grab Ride',
  'ជួលរថយន្តបេសកកម្ម': 'Mission Vehicle Rental',
  'ថ្លៃផ្លូវល្បឿនលឿន (Expressway)': 'Expressway Toll',
  'ថ្លៃផ្ញើម៉ូតូ / ឡាន (Parking)': 'Parking Fee',
  'ចាក់សាំងរថយន្ត': 'Car Gasoline',
  'ចាក់ប្រេងម៉ាស៊ូត': 'Diesel Fuel',
  'ចាក់សាំងម៉ូតូ': 'Motorbike Gasoline',
  'សម្ភារៈតំឡើង Access Point / Network': 'Access Point / Network Gear',
  'ទិញខ្សែ LAN / Fiber': 'LAN / Fiber Cables',
  'ដុំភ្លើង / ព្រីភ្លើង & គ្រឿងបន្លាស់': 'Power Adapter / Strip & Parts',
  'ឧបករណ៍ជាង & បច្ចេកទេស': 'Technical & Field Tools',
  'ក្រដាស A4 / សៀវភៅ': 'A4 Paper / Notebooks',
  'ប៊ិច / ហ្វឺត / សម្ភារៈសរសេរ': 'Pens / Markers / Stationery',
  'ព្រីន & ថតចម្លងឯកសារ (Print/Copy)': 'Printing & Photocopying',
  'កាតទូរស័ព្ទ': 'Phone Top-up Card',
  'បញ្ចូលទឹកប្រាក់អ៊ីនធឺណិត (4G/Wi-Fi)': 'Internet Data Plan (4G/Wi-Fi)',
  'សេវាទូរស័ព្ទ & ទំនាក់ទំនង': 'Phone & Communication Fee',
  'លាងរថយន្តបេសកកម្ម': 'Mission Car Wash',
  'ប៉ះកង់ / ប្តូរកង់ឡាន': 'Tire Repair / Replacement',
  'ប្តូរប្រេងម៉ាស៊ីន / ថែទាំរថយន្ត': 'Oil Change / Car Maintenance',
  'ជួសជុលឧបករណ៍': 'Equipment Repair',
  'ថ្លៃសេវារដ្ឋបាល / ឯកសារ': 'Admin / Document Fee',
  'ថ្លៃសេវាវេរប្រាក់ / ធនាគារ': 'Bank / Transfer Fee',
  'បោះត្រា / បញ្ជាក់ឯកសារ': 'Stamping & Document Certification',
  'ថ្លៃផ្ញើឥវ៉ាន់ (J&T / Virak Buntham)': 'Parcel Delivery (J&T / Virak Buntham)',
  'ថ្លៃដឹកជញ្ជូនសម្ភារៈបេសកកម្ម': 'Mission Equipment Delivery',
  'ទទួលភ្ញៀវការងារ': 'Client / Official Hospitality',
  'អាហារសម្រន់ពេលប្រជុំ': 'Meeting Refreshments',
  'កាហ្វេ & ទឹកសម្រាប់អង្គប្រជុំ': 'Coffee & Water for Meeting',
  'ទិញថ្នាំពេទ្យ': 'Medicine',
  'ម៉ាស & ទឹកអាល់កុល': 'Masks & Sanitizer',
  'សម្ភារៈសង្គ្រោះបឋម': 'First Aid Supplies',
  'ចំណាយទូទៅផ្សេងៗ': 'Miscellaneous General Expense',
  'ទិញសម្ភារៈប្រើប្រាស់ចាំបាច់': 'Essential Field Supplies',
};

export function getDescriptionPresetLabel(preset: string, lang: LanguageMode): string {
  const en = DESCRIPTION_PRESET_EN_MAP[preset] || preset;
  if (lang === 'en') return en;
  if (lang === 'km') return preset;
  return preset;
}

export const LOCATION_PRESET_EN_MAP: Record<string, string> = {
  'ការិយាល័យកណ្តាល': 'Headquarters',
  'សាលាខេត្ត / សាលាស្រុក': 'Provincial / District Hall',
  'មន្ទីរ / អង្គភាពចុះជួប': 'Department / Branch Visit',
  'សណ្ឋាគារ / ផ្ទះសំណាក់': 'Hotel / Guesthouse',
  'ភោជនីយដ្ឋាន / អាហារដ្ឋាន': 'Restaurant / Eatery',
  'ហាងកាហ្វេ (Café)': 'Coffee Shop (Café)',
  'ស្ថានីយ៍ប្រេងឥន្ធនៈ': 'Fuel Station',
  'ទីតាំងតំឡើង / ការដ្ឋាន': 'Installation Site / Field',
  'ផ្សារ / ហាងលក់សម្ភារៈ': 'Market / Supply Store',
  'ផ្លូវល្បឿនលឿន / ចំណតរថយន្ត': 'Expressway / Parking',
};

export function getLocationPresetLabel(preset: string, lang: LanguageMode): string {
  const en = LOCATION_PRESET_EN_MAP[preset] || preset;
  if (lang === 'en') return en;
  return preset;
}

const KHMER_DIGITS = ['០', '១', '២', '៣', '៤', '៥', '៦', '៧', '៨', '៩'];
const KHMER_MONTHS = [
  'មករា',
  'កុម្ភៈ',
  'មីនា',
  'មេសា',
  'ឧសភា',
  'មិថុនា',
  'កក្កដា',
  'សីហា',
  'កញ្ញា',
  'តុលា',
  'វិច្ឆិកា',
  'ធ្នូ',
];
const EN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toKhmerDigits(input: string | number): string {
  return String(input)
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 48 && code <= 57) {
        return KHMER_DIGITS[code - 48];
      }
      return ch;
    })
    .join('');
}

export function formatLocalizedDate(dateStr: string, lang: LanguageMode): string {
  if (!dateStr) return lang === 'en' ? 'N/A' : 'គ្មានកាលបរិច្ឆេទ';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  if (lang === 'en') {
    const monthName = EN_MONTHS[m - 1] || String(m);
    return `${monthName} ${d}, ${y}`;
  }
  const khDate = `ថ្ងៃទី ${toKhmerDigits(d)} ខែ${KHMER_MONTHS[m - 1] || ''} ឆ្នាំ${toKhmerDigits(y)}`;
  if (lang === 'km') return khDate;
  return `${khDate} (${dateStr})`;
}

export function formatLocalizedMonth(yyyyMm: string, lang: LanguageMode): string {
  if (!yyyyMm || !yyyyMm.includes('-')) return yyyyMm;
  const [yStr, mStr] = yyyyMm.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return yyyyMm;
  if (lang === 'en') {
    return `${EN_MONTHS[m - 1] || mStr} ${yStr}`;
  }
  const khMonth = `ខែ${KHMER_MONTHS[m - 1] || mStr} ឆ្នាំ${toKhmerDigits(yStr)}`;
  if (lang === 'km') return khMonth;
  return `${khMonth} (${yyyyMm})`;
}
