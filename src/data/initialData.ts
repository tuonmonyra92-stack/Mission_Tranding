/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DailyExpense, MissionOrder } from '../types';

export const INITIAL_MOCK_MISSIONS: MissionOrder[] = [
  {
    id: 'mock-mission-1',
    code: 'SR-01/26',
    title: 'ចុះពិនិត្យការរៀបចំវគ្គបណ្តុះបណ្តាលប្រព័ន្ធគ្រប់គ្រងហិរញ្ញវត្ថុ',
    organization: 'ក្រសួងសេដ្ឋកិច្ច និងហិរញ្ញវត្ថុ',
    subOrganization: 'នាយកដ្ឋានព័ត៌មានវិទ្យា',
    destinations: ['សៀមរាប', 'បាត់ដំបង'],
    startDate: '2026-07-10',
    endDate: '2026-07-15',
    durationDays: 6,
    transportation: 'ឡានក្រុមហ៊ុន/ឡានរដ្ឋ',
    objective:
      'ចុះពិនិត្យស្ថានភាពការងារជាក់ស្តែង និងរៀបចំវគ្គបណ្តុះបណ្តាលស្តីពីការប្រើប្រាស់ប្រព័ន្ធបច្ចេកវិទ្យាព័ត៌មានគ្រប់គ្រងហិរញ្ញវត្ថុ ដើម្បីពង្រឹងសមត្ថភាពការងារជូនដល់មន្ត្រីជំនាញនៅតាមមន្ទីរក្នុងខេត្តសៀមរាប និងបាត់ដំបង។',
    expectedOutcome:
      'មន្ត្រីថ្នាក់ខេត្តទទួលបានការយល់ដឹងច្បាស់លាស់ពីប្រព័ន្ធថ្មី និងទទួលបានរបាយការណ៍វាយតម្លៃវគ្គសិក្សាត្រឡប់មកវិញ។',
    members: [
      {
        id: 'member-1',
        name: 'សឿង រដ្ឋា',
        gender: 'ប្រុស',
        position: 'ប្រធានការិយាល័យបច្ចេកវិទ្យា',
        department: 'នាយកដ្ឋានព័ត៌មានវិទ្យា',
        role: 'ប្រធានក្រុម',
      },
      {
        id: 'member-2',
        name: 'គីម ស្រីអូន',
        gender: 'ស្រី',
        position: 'អនុប្រធានការិយាល័យ',
        department: 'នាយកដ្ឋានព័ត៌មានវិទ្យា',
        role: 'អនុប្រធានក្រុម',
      },
      {
        id: 'member-3',
        name: 'ឡេង វុទ្ធី',
        gender: 'ប្រុស',
        position: 'មន្ត្រីបច្ចេកទេស',
        department: 'នាយកដ្ឋានព័ត៌មានវិទ្យា',
        role: 'សមាជិក',
      },
    ],
    budgetItems: [
      {
        id: 'budget-1',
        category: 'ហូបចុក',
        description: 'ប្រាក់ឧបត្ថម្ភហូបចុក ៣នាក់ x ៦ថ្ងៃ',
        quantity: 18,
        unitPrice: 40000,
        currency: 'រៀល',
        total: 720000,
      },
      {
        id: 'budget-2',
        category: 'ថ្លៃស្នាក់នៅ',
        description: 'ថ្លៃបន្ទប់ស្នាក់នៅ ៣នាក់ x ៥យប់ (បន្ទប់ពីរ)',
        quantity: 10,
        unitPrice: 20,
        currency: 'ដុល្លារ',
        total: 200,
      },
      {
        id: 'budget-3',
        category: 'ប្រេងឥន្ធនៈ',
        description: 'សាំងឡានធ្វើដំណើរទៅមកខេត្ត',
        quantity: 120,
        unitPrice: 4200,
        currency: 'រៀល',
        total: 504000,
      },
    ],
    totalBudgetRiels: 1224000,
    totalBudgetDollars: 200,
    status: 'approved',
    signedPlace: 'រាជធានីភ្នំពេញ',
    signedDate: '2026-07-02',
    signatoryTitle: 'អគ្គនាយកព័ត៌មានវិទ្យា',
    signatoryName: 'ឯកឧត្តម លឹម ជា',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'mock-mission-2',
    code: 'SHV-01/26',
    title: 'ចុះវាយតម្លៃ និងសវនកម្មប្រព័ន្ធគ្រប់គ្រងកំពង់ផែស្វយ័ត',
    organization: 'កំពង់ផែស្វយ័តក្រុងព្រះសីហនុ',
    subOrganization: 'នាយកដ្ឋានសវនកម្មផ្ទៃក្នុង',
    destinations: ['ព្រះសីហនុ', 'កែប'],
    startDate: '2026-07-20',
    endDate: '2026-07-23',
    durationDays: 4,
    transportation: 'ឡានក្រុមហ៊ុន/ឡានរដ្ឋ',
    objective:
      'ចុះធ្វើសវនកម្មការិយាល័យ និងវាយតម្លៃលើលំហូរដំណើរការបច្ចេកវិទ្យាកំពង់ផែ ដើម្បីពង្រឹងសន្តិសុខទិន្នន័យ និងប្រសិទ្ធភាពការងារដឹកជញ្ជូន។',
    expectedOutcome:
      'របាយការណ៍សវនកម្មទិន្នន័យកំពង់ផែផ្លូវការ និងសំណើកែលម្អសុវត្ថិភាព។',
    members: [
      {
        id: 'member-4',
        name: 'ចាន់ សុភ័ក្ត្រ',
        gender: 'ប្រុស',
        position: 'ប្រធាននាយកដ្ឋានសវនកម្ម',
        department: 'នាយកដ្ឋានសវនកម្មផ្ទៃក្នុង',
        role: 'ប្រធានក្រុម',
      },
      {
        id: 'member-5',
        name: 'សាន សុខា',
        gender: 'ស្រី',
        position: 'ជំនួយការការងារសវនកម្ម',
        department: 'នាយកដ្ឋានសវនកម្មផ្ទៃក្នុង',
        role: 'សមាជិក',
      },
    ],
    budgetItems: [
      {
        id: 'budget-4',
        category: 'ហូបចុក',
        description: 'ប្រាក់ហូបចុក ២នាក់ x ៤ថ្ងៃ',
        quantity: 8,
        unitPrice: 50000,
        currency: 'រៀល',
        total: 400000,
      },
      {
        id: 'budget-5',
        category: 'ថ្លៃស្នាក់នៅ',
        description: 'ស្នាក់នៅសណ្ឋាគារ ២បន្ទប់ x ៣យប់',
        quantity: 6,
        unitPrice: 25,
        currency: 'ដុល្លារ',
        total: 150,
      },
    ],
    totalBudgetRiels: 400000,
    totalBudgetDollars: 150,
    status: 'draft',
    signedPlace: 'ខេត្តព្រះសីហនុ',
    signedDate: '2026-07-02',
    signatoryTitle: 'ប្រធានក្រុមប្រឹក្សាភិបាល',
    signatoryName: 'លោក លី ហួរ',
    createdAt: new Date().toISOString(),
  },
];

const getLocalTodayISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const getOffsetDateISO = (offsetDays: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export const INITIAL_DAILY_EXPENSES: DailyExpense[] = [
  {
    id: 'exp-1',
    date: getLocalTodayISO(),
    category: 'ហូបចុក',
    description: 'អាហារថ្ងៃត្រង់ក្រុមការងារចុះបេសកកម្ម (៣នាក់)',
    amount: 95000,
    currency: 'រៀល',
    paymentMethod: 'សាច់ប្រាក់',
    missionId: 'mock-mission-1',
    receiptNote: 'INV-101',
    isSplit: true,
    splitCount: 3,
    splitWith: ['សឿង រដ្ឋា', 'គីម ស្រីអូន', 'ឡេង វុទ្ធី'],
    paidBy: 'សឿង រដ្ឋា',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'exp-2',
    date: getLocalTodayISO(),
    category: 'ប្រេងឥន្ធនៈ',
    description: 'ចាក់ប្រេងម៉ាស៊ូតឡានរដ្ឋធ្វើដំណើរទៅសៀមរាប',
    amount: 168000,
    currency: 'រៀល',
    paymentMethod: 'ថវិកាអង្គភាព',
    missionId: 'mock-mission-1',
    receiptNote: 'ស្ថានីយ Total',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'exp-3',
    date: getOffsetDateISO(-1),
    category: 'ស្នាក់នៅ',
    description: 'បង់ថ្លៃបន្ទប់សណ្ឋាគារ ២បន្ទប់ (១យប់)',
    amount: 45,
    currency: 'ដុល្លារ',
    paymentMethod: 'ABA / ធនាគារ',
    missionId: 'mock-mission-1',
    receiptNote: 'HTL-204',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'exp-4',
    date: getOffsetDateISO(-1),
    category: 'សម្ភារៈការិយាល័យ',
    description: 'ទិញក្រដាស A4 និងប៊ិចសម្រាប់ឯកសារវគ្គបណ្តុះបណ្តាល',
    amount: 32000,
    currency: 'រៀល',
    paymentMethod: 'សាច់ប្រាក់',
    receiptNote: 'ST-08',
    createdAt: new Date().toISOString(),
  },
];
