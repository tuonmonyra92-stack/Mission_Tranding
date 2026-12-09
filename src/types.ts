/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface MissionMember {
  id: string;
  name: string;
  gender: 'ប្រុស' | 'ស្រី';
  position: string; // មុខតំណែង (e.g. ប្រធាននាយកដ្ឋាន, អនុប្រធានការិយាល័យ)
  department: string; // អង្គភាព/នាយកដ្ឋាន
  role: string; // តួនាទីក្នុងបេសកកម្ម (e.g. ប្រធានក្រុម, សមាជិក)
}

export interface BudgetItem {
  id: string;
  category: 'ថ្លៃស្នាក់នៅ' | 'ហូបចុក' | 'មធ្យោបាយធ្វើដំណើរ' | 'ប្រេងឥន្ធនៈ' | 'ផ្សេងៗ';
  description: string;
  quantity: number; // ចំនួនថ្ងៃ ឬចំនួនដង ឬចំនួនលីត្រ
  unitPrice: number; // តម្លៃរាយ (រៀល ឬ ដុល្លារ)
  currency: 'រៀល' | 'ដុល្លារ';
  total: number;
}

export type ExpenseCategory =
  | 'ហូបចុក'
  | 'កាហ្វេ & ភេសជ្ជៈ'
  | 'ស្នាក់នៅ'
  | 'ធ្វើដំណើរ'
  | 'ប្រេងឥន្ធនៈ'
  | 'ឧបករណ៍ & បច្ចេកទេស'
  | 'សម្ភារៈការិយាល័យ'
  | 'ទំនាក់ទំនង'
  | 'ជួសជុល & ថែទាំ'
  | 'ថ្លៃសេវា & រដ្ឋបាល'
  | 'ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន'
  | 'ទទួលភ្ញៀវ & ប្រជុំ'
  | 'សុខភាព & ឱសថ'
  | 'ផ្សេងៗ';

export type PaymentMethod =
  | 'សាច់ប្រាក់'
  | 'ABA / ធនាគារ'
  | 'SBI / ធនាគារ'
  | 'ថវិកាអង្គភាព'
  | 'ប័ណ្ណឥណទាន';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'ហូបចុក',
  'កាហ្វេ & ភេសជ្ជៈ',
  'ស្នាក់នៅ',
  'ធ្វើដំណើរ',
  'ប្រេងឥន្ធនៈ',
  'ឧបករណ៍ & បច្ចេកទេស',
  'សម្ភារៈការិយាល័យ',
  'ទំនាក់ទំនង',
  'ជួសជុល & ថែទាំ',
  'ថ្លៃសេវា & រដ្ឋបាល',
  'ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន',
  'ទទួលភ្ញៀវ & ប្រជុំ',
  'សុខភាព & ឱសថ',
  'ផ្សេងៗ',
];

export const PAYMENT_METHODS: PaymentMethod[] = [
  'សាច់ប្រាក់',
  'ABA / ធនាគារ',
  'SBI / ធនាគារ',
  'ថវិកាអង្គភាព',
  'ប័ណ្ណឥណទាន',
];

export const DESCRIPTION_PRESETS: Record<ExpenseCategory, string[]> = {
  'ហូបចុក': [
    'អាហារពេលព្រឹក',
    'អាហារថ្ងៃត្រង់ក្រុមការងារ',
    'អាហារពេលល្ងាច',
    'ទឹកសុទ្ធ & អាហារសម្រន់',
    'ម្ហូបប្រចាំថ្ងៃ',
  ],
  'កាហ្វេ & ភេសជ្ជៈ': [
    'កាហ្វេ',
    'កាហ្វេក្រុមការងារ',
    'តែ & ភេសជ្ជៈ',
    'ទឹកផ្លែឈើ / ទឹកបរិសុទ្ធ',
  ],
  'ស្នាក់នៅ': [
    'ថ្លៃបន្ទប់សណ្ឋាគារ',
    'ថ្លៃផ្ទះសំណាក់',
    'បន្ថែមម៉ោង / បន្ទប់បន្ថែម',
  ],
  'ធ្វើដំណើរ': [
    'សំបុត្រឡានក្រុង',
    'ថ្លៃ PassApp / Grab',
    'ជួលរថយន្តបេសកកម្ម',
    'ថ្លៃផ្លូវល្បឿនលឿន (Expressway)',
    'ថ្លៃផ្ញើម៉ូតូ / ឡាន (Parking)',
  ],
  'ប្រេងឥន្ធនៈ': [
    'ចាក់សាំងរថយន្ត',
    'ចាក់ប្រេងម៉ាស៊ូត',
    'ចាក់សាំងម៉ូតូ',
  ],
  'ឧបករណ៍ & បច្ចេកទេស': [
    'សម្ភារៈតំឡើង Access Point / Network',
    'ទិញខ្សែ LAN / Fiber',
    'ដុំភ្លើង / ព្រីភ្លើង & គ្រឿងបន្លាស់',
    'ឧបករណ៍ជាង & បច្ចេកទេស',
  ],
  'សម្ភារៈការិយាល័យ': [
    'ក្រដាស A4 / សៀវភៅ',
    'ប៊ិច / ហ្វឺត / សម្ភារៈសរសេរ',
    'ព្រីន & ថតចម្លងឯកសារ (Print/Copy)',
  ],
  'ទំនាក់ទំនង': [
    'កាតទូរស័ព្ទ',
    'បញ្ចូលទឹកប្រាក់អ៊ីនធឺណិត (4G/Wi-Fi)',
    'សេវាទូរស័ព្ទ & ទំនាក់ទំនង',
  ],
  'ជួសជុល & ថែទាំ': [
    'លាងរថយន្តបេសកកម្ម',
    'ប៉ះកង់ / ប្តូរកង់ឡាន',
    'ប្តូរប្រេងម៉ាស៊ីន / ថែទាំរថយន្ត',
    'ជួសជុលឧបករណ៍',
  ],
  'ថ្លៃសេវា & រដ្ឋបាល': [
    'ថ្លៃសេវារដ្ឋបាល / ឯកសារ',
    'ថ្លៃសេវាវេរប្រាក់ / ធនាគារ',
    'បោះត្រា / បញ្ជាក់ឯកសារ',
  ],
  'ផ្ញើឥវ៉ាន់ & ដឹកជញ្ជូន': [
    'ថ្លៃផ្ញើឥវ៉ាន់ (J&T / Virak Buntham)',
    'ថ្លៃដឹកជញ្ជូនសម្ភារៈបេសកកម្ម',
  ],
  'ទទួលភ្ញៀវ & ប្រជុំ': [
    'ទទួលភ្ញៀវការងារ',
    'អាហារសម្រន់ពេលប្រជុំ',
    'កាហ្វេ & ទឹកសម្រាប់អង្គប្រជុំ',
  ],
  'សុខភាព & ឱសថ': [
    'ទិញថ្នាំពេទ្យ',
    'ម៉ាស & ទឹកអាល់កុល',
    'សម្ភារៈសង្គ្រោះបឋម',
  ],
  'ផ្សេងៗ': [
    'ចំណាយទូទៅផ្សេងៗ',
    'ទិញសម្ភារៈប្រើប្រាស់ចាំបាច់',
  ],
};

export const LOCATION_PRESETS: string[] = [
  'ការិយាល័យកណ្តាល',
  'សាលាខេត្ត / សាលាស្រុក',
  'មន្ទីរ / អង្គភាពចុះជួប',
  'សណ្ឋាគារ / ផ្ទះសំណាក់',
  'ភោជនីយដ្ឋាន / អាហារដ្ឋាន',
  'ហាងកាហ្វេ (Café)',
  'ស្ថានីយ៍ប្រេងឥន្ធនៈ',
  'ទីតាំងតំឡើង / ការដ្ឋាន',
  'ផ្សារ / ហាងលក់សម្ភារៈ',
  'ផ្លូវល្បឿនលឿន / ចំណតរថយន្ត',
];

export interface DailyExpense {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  category: ExpenseCategory;
  description: string;
  amount: number;
  currency: 'រៀល' | 'ដុល្លារ';
  paymentMethod: PaymentMethod;
  province?: string; // ខេត្ត / រាជធានី
  district?: string; // ស្រុក / ក្រុង / ខណ្ឌ
  location?: string; // ទីតាំងជាក់ស្តែង
  missionId?: string; // ភ្ជាប់ជាមួយលិខិតបញ្ជាបេសកកម្ម (Optional)
  receiptNote?: string; // លេខវិក្កយបត្រ ឬកំណត់សម្គាល់
  isSplit?: boolean; // តើជាការចំណាយចែកគ្នាឬទេ
  splitCount?: number; // ចំនួនមនុស្សត្រូវគិតចែកសរុប
  splitWith?: string[]; // ឈ្មោះមនុស្សដែលត្រូវគិតជាមួយ
  splitAmounts?: Record<string, number>; // ចំនួនទឹកប្រាក់តាមមនុស្សម្នាក់ៗ (Custom split)
  paidBy?: string; // អ្នកចេញប្រាក់មុន (Optional)
  isSettled?: boolean; // តើបានទូទាត់សងប្រាក់រួចរាល់ និងសម្អាតប្រាក់ឬនៅ
  settledAt?: string; // កាលបរិច្ឆេទទូទាត់រួច
  settledParticipants?: string[]; // ឈ្មោះអ្នកដែលបានសងប្រាក់ទៅអ្នកចេញមុនរួចរាល់
  createdAt: string;
}

export type MissionStatus = 'draft' | 'pending' | 'approved' | 'ongoing' | 'completed';

export const DEFAULT_COMPANY_PRESETS: string[] = [
  'ក្រុមហ៊ុន ធនាគារ អេស ប៊ី អាយ (ខេមបូឌា) ម.ក',
  'ក្រសួងសេដ្ឋកិច្ច និងហិរញ្ញវត្ថុ',
];

export const DEFAULT_DEPARTMENT_PRESETS: string[] = [
  'ហេដ្ឋារចនាសម្ព័ន្ធ និងប្រតិបត្តិការ',
  'នាយកដ្ឋានព័ត៌មានវិទ្យា',
];

export interface BudgetPackagePreset {
  id: string;
  labelKm: string;
  labelEn: string;
  riels: number;
  dollars: number;
}

export const DEFAULT_COMPANY_BUDGET_PACKAGES: BudgetPackagePreset[] = [
  { id: 'pkg-100', labelKm: 'កញ្ចប់ $100', labelEn: '$100 Package', riels: 0, dollars: 100 },
  { id: 'pkg-250', labelKm: 'កញ្ចប់ $250', labelEn: '$250 Package', riels: 0, dollars: 250 },
  { id: 'pkg-500', labelKm: 'កញ្ចប់ $500', labelEn: '$500 Package', riels: 0, dollars: 500 },
  { id: 'pkg-1000', labelKm: 'កញ្ចប់ $1,000', labelEn: '$1,000 Package', riels: 0, dollars: 1000 },
  { id: 'pkg-1m-khr', labelKm: 'កញ្ចប់ ១,០០០,០០០ ៛', labelEn: '1,000,000 KHR', riels: 1000000, dollars: 0 },
  { id: 'pkg-2m-khr', labelKm: 'កញ្ចប់ ២,០០០,០០០ ៛', labelEn: '2,000,000 KHR', riels: 2000000, dollars: 0 },
];

export interface BranchPinCheckIn {
  id: string;
  branchName: string;
  province?: string;
  district?: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  note?: string;
  source: 'gps' | 'map' | 'manual';
  arrivedAt: string; // ISO timestamp
}

export interface MissionOrder {
  id: string;
  code: string; // លេខលិខិត (e.g. PP-01/26, SR-01/26)
  title: string; // ឈ្មោះបេសកកម្ម
  organization: string; // ក្រសួង ស្ថាប័ន ឬក្រុមហ៊ុន
  subOrganization: string; // អគ្គនាយកដ្ឋាន ឬនាយកដ្ឋាន
  destinations: string[]; // ទីកន្លែងចុះបេសកកម្ម (រាជធានី-ខេត្ត)
  destinationDistricts?: Record<string, string[]>; // ស្រុក/ក្រុង/ខណ្ឌ តាមរាជធានី-ខេត្តនីមួយៗ
  branchCheckIns?: BranchPinCheckIn[]; // ទីតាំង PIN ពេលទៅដល់សាខា
  startDate: string;
  endDate: string;
  durationDays: number;
  transportation: string; // មធ្យោបាយធ្វើដំណើរ (ឡានរដ្ឋ, ឡានឈ្នួល, ម៉ូតូ, ...)
  objective: string; // កម្មវត្ថុនៃការចុះបេសកកម្ម (ផ្លូវការ)
  expectedOutcome: string; // លទ្ធផលរំពឹងទុក
  members: MissionMember[];
  budgetItems: BudgetItem[];
  companyBudgetRiels?: number; // កញ្ចប់ថវិកាដែលក្រុមហ៊ុនផ្ដល់ឱ្យ (រៀល)
  companyBudgetDollars?: number; // កញ្ចប់ថវិកាដែលក្រុមហ៊ុនផ្ដល់ឱ្យ ($)
  companyBudgetNote?: string; // កំណត់សម្គាល់កញ្ចប់ថវិកាក្រុមហ៊ុន
  totalBudgetRiels: number;
  totalBudgetDollars: number;
  status: MissionStatus;
  approvalHistory?: Partial<Record<MissionStatus, string>>;
  signedPlace: string; // ទីកន្លែងចុះហត្ថលេខា (e.g. រាជធានីភ្នំពេញ)
  signedDate: string; // កាលបរិច្ឆេទចុះហត្ថលេខា
  signatoryTitle: string; // តំណែងអ្នកចុះហត្ថលេខា (e.g. រដ្ឋមន្ត្រី, អគ្គនាយក)
  signatoryName: string; // ឈ្មោះអ្នកចុះហត្ថលេខា
  digitalSignatureDataUrl?: string; // រូបភាពហត្ថលេខាអេឡិចត្រូនិក
  officialStampDataUrl?: string; // រូបភាពត្រាផ្លូវការអេឡិចត្រូនិក
  signedByName?: string; // ឈ្មោះអ្នកចុះហត្ថលេខាឌីជីថល
  signedAt?: string; // ពេលវេលាចុះហត្ថលេខា (ISO)
  createdAt: string;
}

export interface CambodiaProvince {
  nameKh: string;
  nameEn: string;
  region: 'Plains' | 'Tonle Sap' | 'Coastal' | 'Plateau';
  lat: number;
  lng: number;
}

export const CAMBODIA_PROVINCES: CambodiaProvince[] = [
  { nameKh: 'ភ្នំពេញ', nameEn: 'Phnom Penh', region: 'Plains', lat: 11.5564, lng: 104.9282 },
  { nameKh: 'សៀមរាប', nameEn: 'Siem Reap', region: 'Tonle Sap', lat: 13.3633, lng: 103.8564 },
  { nameKh: 'ព្រះសីហនុ', nameEn: 'Preah Sihanouk', region: 'Coastal', lat: 10.6253, lng: 103.5234 },
  { nameKh: 'បាត់ដំបង', nameEn: 'Battambang', region: 'Tonle Sap', lat: 13.0957, lng: 103.2022 },
  { nameKh: 'កំពត', nameEn: 'Kampot', region: 'Coastal', lat: 10.5942, lng: 104.1814 },
  { nameKh: 'កែប', nameEn: 'Kep', region: 'Coastal', lat: 10.4828, lng: 104.2988 },
  { nameKh: 'កោះកុង', nameEn: 'Koh Kong', region: 'Coastal', lat: 11.6152, lng: 102.9838 },
  { nameKh: 'កំពង់ចាម', nameEn: 'Kampong Cham', region: 'Plains', lat: 11.9924, lng: 105.4645 },
  { nameKh: 'កំពង់ធំ', nameEn: 'Kampong Thom', region: 'Tonle Sap', lat: 12.7111, lng: 104.8887 },
  { nameKh: 'កំពង់ឆ្នាំង', nameEn: 'Kampong Chhnang', region: 'Tonle Sap', lat: 12.25, lng: 104.6667 },
  { nameKh: 'កំពង់ស្ពឺ', nameEn: 'Kampong Speu', region: 'Plains', lat: 11.4533, lng: 104.5208 },
  { nameKh: 'កណ្តាល', nameEn: 'Kandal', region: 'Plains', lat: 11.45, lng: 104.9833 },
  { nameKh: 'តាកែវ', nameEn: 'Takeo', region: 'Plains', lat: 10.9902, lng: 104.7849 },
  { nameKh: 'ព្រៃវែង', nameEn: 'Prey Veng', region: 'Plains', lat: 11.4868, lng: 105.3253 },
  { nameKh: 'ស្វាយរៀង', nameEn: 'Svay Rieng', region: 'Plains', lat: 11.0878, lng: 105.7994 },
  { nameKh: 'ត្បូងឃ្មុំ', nameEn: 'Tboung Khmum', region: 'Plains', lat: 11.8891, lng: 105.8760 },
  { nameKh: 'បន្ទាយមានជ័យ', nameEn: 'Banteay Meanchey', region: 'Tonle Sap', lat: 13.5852, lng: 102.9737 },
  { nameKh: 'ប៉ៃលិន', nameEn: 'Pailin', region: 'Tonle Sap', lat: 12.8489, lng: 102.6093 },
  { nameKh: 'ពោធិ៍សាត់', nameEn: 'Pursat', region: 'Tonle Sap', lat: 12.5333, lng: 103.9167 },
  { nameKh: 'ឧត្តរមានជ័យ', nameEn: 'Oddar Meanchey', region: 'Tonle Sap', lat: 14.1751, lng: 103.5113 },
  { nameKh: 'ព្រះវិហារ', nameEn: 'Preah Vihear', region: 'Plateau', lat: 13.8073, lng: 104.9810 },
  { nameKh: 'ស្ទឹងត្រែង', nameEn: 'Stung Treng', region: 'Plateau', lat: 13.5259, lng: 105.9683 },
  { nameKh: 'ក្រចេះ', nameEn: 'Kratie', region: 'Plateau', lat: 12.4881, lng: 106.0188 },
  { nameKh: 'មណ្ឌលគិរី', nameEn: 'Mondulkiri', region: 'Plateau', lat: 12.4558, lng: 107.1881 },
  { nameKh: 'រតនគិរី', nameEn: 'Ratanakiri', region: 'Plateau', lat: 13.7350, lng: 106.9808 }
];

export interface AppSettings {
  defaultOrganization: string;
  defaultSubOrganization: string;
  defaultSignedPlace: string;
  defaultSignatoryTitle: string;
  defaultSignatoryName: string;
  defaultExchangeRate: number;
  defaultCurrency: 'រៀល' | 'ដុល្លារ';
  languageMode: 'bilingual' | 'km' | 'en';
  theme: 'dark' | 'light';
  savedSignatureDataUrl?: string;
  savedStampDataUrl?: string;
  budgetWarningThresholdPercent?: number;
  enableBudgetNotifications?: boolean;
  paymentQrDataUrl?: string;
  paymentQrLink?: string;
  paymentQrBankName?: string;
  paymentQrAccountName?: string;
  paymentQrAccountNumber?: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultOrganization: 'ក្រសួងសេដ្ឋកិច្ច និងហិរញ្ញវត្ថុ',
  defaultSubOrganization: 'នាយកដ្ឋានព័ត៌មានវិទ្យា',
  defaultSignedPlace: 'រាជធានីភ្នំពេញ',
  defaultSignatoryTitle: 'អគ្គនាយក',
  defaultSignatoryName: 'សុខ ជា',
  defaultExchangeRate: 4000,
  defaultCurrency: 'រៀល',
  languageMode: 'bilingual',
  theme: 'dark',
  budgetWarningThresholdPercent: 80,
  enableBudgetNotifications: true,
};

