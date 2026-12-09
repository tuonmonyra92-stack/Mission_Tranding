/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CAMBODIA_PROVINCES } from '../types';
import type { LanguageMode } from '../utils/i18n';

export interface CambodiaDistrict {
  nameKh: string;
  nameEn: string;
  type: 'krong' | 'srok' | 'khan';
}

export const CAMBODIA_DISTRICTS: Record<string, CambodiaDistrict[]> = {
  'ភ្នំពេញ': [
    { nameKh: 'ខណ្ឌចំការមន', nameEn: 'Khan Chamkar Mon', type: 'khan' },
    { nameKh: 'ខណ្ឌដូនពេញ', nameEn: 'Khan Doun Penh', type: 'khan' },
    { nameKh: 'ខណ្ឌ៧មករា', nameEn: 'Khan Prampir Makara', type: 'khan' },
    { nameKh: 'ខណ្ឌទួលគោក', nameEn: 'Khan Tuol Kouk', type: 'khan' },
    { nameKh: 'ខណ្ឌដង្កោ', nameEn: 'Khan Dangkao', type: 'khan' },
    { nameKh: 'ខណ្ឌមានជ័យ', nameEn: 'Khan Mean Chey', type: 'khan' },
    { nameKh: 'ខណ្ឌឫស្សីកែវ', nameEn: 'Khan Russey Keo', type: 'khan' },
    { nameKh: 'ខណ្ឌសែនសុខ', nameEn: 'Khan Saensokh', type: 'khan' },
    { nameKh: 'ខណ្ឌពោធិ៍សែនជ័យ', nameEn: 'Khan Pou Senchey', type: 'khan' },
    { nameKh: 'ខណ្ឌជ្រោយចង្វារ', nameEn: 'Khan Chrouy Changvar', type: 'khan' },
    { nameKh: 'ខណ្ឌព្រែកព្នៅ', nameEn: 'Khan Praek Pnov', type: 'khan' },
    { nameKh: 'ខណ្ឌច្បារអំពៅ', nameEn: 'Khan Chbar Ampov', type: 'khan' },
    { nameKh: 'ខណ្ឌបឹងកេងកង', nameEn: 'Khan Boeng Keng Kang', type: 'khan' },
    { nameKh: 'ខណ្ឌកំបូល', nameEn: 'Khan Kamboul', type: 'khan' },
  ],
  'កណ្តាល': [
    { nameKh: 'ក្រុងតាខ្មៅ', nameEn: 'Krong Ta Khmau', type: 'krong' },
    { nameKh: 'ក្រុងសំពៅពូន', nameEn: 'Krong Sampeou Poun', type: 'krong' },
    { nameKh: 'ក្រុងអរិយក្សត្រ', nameEn: 'Krong Akreiy Ksatr', type: 'krong' },
    { nameKh: 'ស្រុកកណ្តាលស្ទឹង', nameEn: 'Srok Kandal Stueng', type: 'srok' },
    { nameKh: 'ស្រុកគៀនស្វាយ', nameEn: 'Srok Kien Svay', type: 'srok' },
    { nameKh: 'ស្រុកខ្សាច់កណ្តាល', nameEn: 'Srok Khsach Kandal', type: 'srok' },
    { nameKh: 'ស្រុកកោះធំ', nameEn: 'Srok Kaoh Thum', type: 'srok' },
    { nameKh: 'ស្រុកលើកដែក', nameEn: 'Srok Leuk Daek', type: 'srok' },
    { nameKh: 'ស្រុកល្វាឯម', nameEn: 'Srok Lvea Aem', type: 'srok' },
    { nameKh: 'ស្រុកមុខកំពូល', nameEn: 'Srok Mukh Kampul', type: 'srok' },
    { nameKh: 'ស្រុកអង្គស្នួល', nameEn: 'Srok Angk Snuol', type: 'srok' },
    { nameKh: 'ស្រុកពញាឮ', nameEn: 'Srok Ponhea Lueu', type: 'srok' },
    { nameKh: 'ស្រុកស្អាង', nameEn: 'Srok S\'ang', type: 'srok' },
  ],
  'កំពង់ចាម': [
    { nameKh: 'ក្រុងកំពង់ចាម', nameEn: 'Krong Kampong Cham', type: 'krong' },
    { nameKh: 'ស្រុកបាធាយ', nameEn: 'Srok Batheay', type: 'srok' },
    { nameKh: 'ស្រុកចំការលើ', nameEn: 'Srok Chamkar Leu', type: 'srok' },
    { nameKh: 'ស្រុកជើងព្រៃ', nameEn: 'Srok Cheung Prey', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់សៀម', nameEn: 'Srok Kampong Siem', type: 'srok' },
    { nameKh: 'ស្រុកកងមាស', nameEn: 'Srok Kang Meas', type: 'srok' },
    { nameKh: 'ស្រុកកោះសូទិន', nameEn: 'Srok Kaoh Soutin', type: 'srok' },
    { nameKh: 'ស្រុកព្រៃឈរ', nameEn: 'Srok Prey Chhor', type: 'srok' },
    { nameKh: 'ស្រុកស្រីសន្ធរ', nameEn: 'Srok Srei Santhor', type: 'srok' },
    { nameKh: 'ស្រុកស្ទឹងត្រង់', nameEn: 'Srok Stueng Trang', type: 'srok' },
  ],
  'កំពង់ឆ្នាំង': [
    { nameKh: 'ក្រុងកំពង់ឆ្នាំង', nameEn: 'Krong Kampong Chhnang', type: 'krong' },
    { nameKh: 'ស្រុកបរិបូរណ៍', nameEn: 'Srok Baribour', type: 'srok' },
    { nameKh: 'ស្រុកជលគីរី', nameEn: 'Srok Chol Kiri', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់លែង', nameEn: 'Srok Kampong Leaeng', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់ត្រឡាច', nameEn: 'Srok Kampong Tralach', type: 'srok' },
    { nameKh: 'ស្រុករលាប្អៀរ', nameEn: 'Srok Rolea B\'ier', type: 'srok' },
    { nameKh: 'ស្រុកសាមគ្គីមានជ័យ', nameEn: 'Srok Sameakki Mean Chey', type: 'srok' },
    { nameKh: 'ស្រុកទឹកផុស', nameEn: 'Srok Tuek Phos', type: 'srok' },
  ],
  'កំពង់ស្ពឺ': [
    { nameKh: 'ក្រុងច្បារមន', nameEn: 'Krong Chbar Mon', type: 'krong' },
    { nameKh: 'ក្រុងឧដុង្គម៉ែជ័យ', nameEn: 'Krong Odongk Maechay', type: 'krong' },
    { nameKh: 'ស្រុកបរសេដ្ឋ', nameEn: 'Srok Basedth', type: 'srok' },
    { nameKh: 'ស្រុកគងពិសី', nameEn: 'Srok Kong Pisei', type: 'srok' },
    { nameKh: 'ស្រុកឱរ៉ាល់', nameEn: 'Srok Aoral', type: 'srok' },
    { nameKh: 'ស្រុកភ្នំស្រួច', nameEn: 'Srok Phnom Sruoch', type: 'srok' },
    { nameKh: 'ស្រុកសំរោងទង', nameEn: 'Srok Samraong Tong', type: 'srok' },
    { nameKh: 'ស្រុកថ្ពង', nameEn: 'Srok Thpong', type: 'srok' },
    { nameKh: 'ស្រុកសាមគ្គីមុនីជ័យ', nameEn: 'Srok Samkkei Munichay', type: 'srok' },
  ],
  'កំពង់ធំ': [
    { nameKh: 'ក្រុងស្ទឹងសែន', nameEn: 'Krong Stueng Saen', type: 'krong' },
    { nameKh: 'ស្រុកបារាយណ៍', nameEn: 'Srok Baray', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់ស្វាយ', nameEn: 'Srok Kampong Svay', type: 'srok' },
    { nameKh: 'ស្រុកប្រាសាទបល្ល័ង្ក', nameEn: 'Srok Prasat Balangk', type: 'srok' },
    { nameKh: 'ស្រុកប្រាសាទសំបូរ', nameEn: 'Srok Prasat Sambour', type: 'srok' },
    { nameKh: 'ស្រុកសណ្តាន់', nameEn: 'Srok Sandan', type: 'srok' },
    { nameKh: 'ស្រុកសន្ទុក', nameEn: 'Srok Santuk', type: 'srok' },
    { nameKh: 'ស្រុកស្ទោង', nameEn: 'Srok Stoung', type: 'srok' },
    { nameKh: 'ស្រុកតាំងគោក', nameEn: 'Srok Taing Kouk', type: 'srok' },
  ],
  'កំពត': [
    { nameKh: 'ក្រុងកំពត', nameEn: 'Krong Kampot', type: 'krong' },
    { nameKh: 'ក្រុងបូកគោ', nameEn: 'Krong Bokor', type: 'krong' },
    { nameKh: 'ស្រុកអង្គរជ័យ', nameEn: 'Srok Angkor Chey', type: 'srok' },
    { nameKh: 'ស្រុកបន្ទាយមាស', nameEn: 'Srok Banteay Meas', type: 'srok' },
    { nameKh: 'ស្រុកឈូក', nameEn: 'Srok Chhuk', type: 'srok' },
    { nameKh: 'ស្រុកជុំគីរី', nameEn: 'Srok Chum Kiri', type: 'srok' },
    { nameKh: 'ស្រុកដងទង់', nameEn: 'Srok Dang Tong', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់ត្រាច', nameEn: 'Srok Kampong Trach', type: 'srok' },
    { nameKh: 'ស្រុកទឹកឈូ', nameEn: 'Srok Tuek Chhou', type: 'srok' },
  ],
  'កែប': [
    { nameKh: 'ក្រុងកែប', nameEn: 'Krong Kep', type: 'krong' },
    { nameKh: 'ស្រុកដំណាក់ចង្អើរ', nameEn: 'Srok Damnak Chang\'aeur', type: 'srok' },
  ],
  'កោះកុង': [
    { nameKh: 'ក្រុងខេមរភូមិន្ទ', nameEn: 'Krong Khemarak Phoumin', type: 'krong' },
    { nameKh: 'ស្រុកបូទុមសាគរ', nameEn: 'Srok Botum Sakor', type: 'srok' },
    { nameKh: 'ស្រុកគីរីសាគរ', nameEn: 'Srok Kiri Sakor', type: 'srok' },
    { nameKh: 'ស្រុកកោះកុង', nameEn: 'Srok Koh Kong', type: 'srok' },
    { nameKh: 'ស្រុកមណ្ឌលសីមា', nameEn: 'Srok Mondol Seima', type: 'srok' },
    { nameKh: 'ស្រុកស្រែអំបិល', nameEn: 'Srok Srae Ambel', type: 'srok' },
    { nameKh: 'ស្រុកថ្មបាំង', nameEn: 'Srok Thma Bang', type: 'srok' },
  ],
  'ក្រចេះ': [
    { nameKh: 'ក្រុងក្រចេះ', nameEn: 'Krong Kratie', type: 'krong' },
    { nameKh: 'ស្រុកឆ្លូង', nameEn: 'Srok Chhloung', type: 'srok' },
    { nameKh: 'ស្រុកចិត្របុរី', nameEn: 'Srok Chetr Borei', type: 'srok' },
    { nameKh: 'ស្រុកព្រែកប្រសព្វ', nameEn: 'Srok Prek Prasab', type: 'srok' },
    { nameKh: 'ស្រុកសំបូរ', nameEn: 'Srok Sambour', type: 'srok' },
    { nameKh: 'ស្រុកស្នួល', nameEn: 'Srok Snuol', type: 'srok' },
    { nameKh: 'ស្រុកអូរគ្រៀងសែនជ័យ', nameEn: 'Srok Ou Krieng Saenchey', type: 'srok' },
  ],
  'មណ្ឌលគិរី': [
    { nameKh: 'ក្រុងសែនមនោរម្យ', nameEn: 'Krong Saen Monourom', type: 'krong' },
    { nameKh: 'ស្រុកកែវសីម៉ា', nameEn: 'Srok Kaev Seima', type: 'srok' },
    { nameKh: 'ស្រុកកោះញែក', nameEn: 'Srok Kaoh Nheaek', type: 'srok' },
    { nameKh: 'ស្រុកអូររាំង', nameEn: 'Srok Ou Reang', type: 'srok' },
    { nameKh: 'ស្រុកពេជ្រាដា', nameEn: 'Srok Pech Chreada', type: 'srok' },
  ],
  'ឧត្តរមានជ័យ': [
    { nameKh: 'ក្រុងសំរោង', nameEn: 'Krong Samraong', type: 'krong' },
    { nameKh: 'ស្រុកអន្លង់វែង', nameEn: 'Srok Anlong Veaeng', type: 'srok' },
    { nameKh: 'ស្រុកបន្ទាយអំពិល', nameEn: 'Srok Banteay Ampil', type: 'srok' },
    { nameKh: 'ស្រុកចុងកាល់', nameEn: 'Srok Chong Kal', type: 'srok' },
    { nameKh: 'ស្រុកត្រពាំងប្រាសាទ', nameEn: 'Srok Trapeang Prasat', type: 'srok' },
  ],
  'ប៉ៃលិន': [
    { nameKh: 'ក្រុងប៉ៃលិន', nameEn: 'Krong Pailin', type: 'krong' },
    { nameKh: 'ស្រុកសាលាក្រៅ', nameEn: 'Srok Sala Krau', type: 'srok' },
  ],
  'ព្រះសីហនុ': [
    { nameKh: 'ក្រុងព្រះសីហនុ', nameEn: 'Krong Preah Sihanouk', type: 'krong' },
    { nameKh: 'ក្រុងកោះរ៉ុង', nameEn: 'Krong Kaoh Rung', type: 'krong' },
    { nameKh: 'ក្រុងកំពង់សោម', nameEn: 'Krong Kampong Soam', type: 'krong' },
    { nameKh: 'ស្រុកព្រៃនប់', nameEn: 'Srok Prey Nob', type: 'srok' },
    { nameKh: 'ស្រុកស្ទឹងហាវ', nameEn: 'Srok Stueng Hav', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់សីលា', nameEn: 'Srok Kampong Seila', type: 'srok' },
  ],
  'ព្រះវិហារ': [
    { nameKh: 'ក្រុងព្រះវិហារ', nameEn: 'Krong Preah Vihear', type: 'krong' },
    { nameKh: 'ស្រុកជ័យសែន', nameEn: 'Srok Chey Saen', type: 'srok' },
    { nameKh: 'ស្រុកឆែប', nameEn: 'Srok Chhaeb', type: 'srok' },
    { nameKh: 'ស្រុកជាំក្សាន្ត', nameEn: 'Srok Choam Khsant', type: 'srok' },
    { nameKh: 'ស្រុកគូលែន', nameEn: 'Srok Kuleaen', type: 'srok' },
    { nameKh: 'ស្រុករវៀង', nameEn: 'Srok Rovieng', type: 'srok' },
    { nameKh: 'ស្រុកសង្គមថ្មី', nameEn: 'Srok Sangkum Thmei', type: 'srok' },
    { nameKh: 'ស្រុកត្បែងមានជ័យ', nameEn: 'Srok Tbaeng Mean Chey', type: 'srok' },
  ],
  'ព្រៃវែង': [
    { nameKh: 'ក្រុងព្រៃវែង', nameEn: 'Krong Prey Veng', type: 'krong' },
    { nameKh: 'ស្រុកបាភ្នំ', nameEn: 'Srok Ba Phnum', type: 'srok' },
    { nameKh: 'ស្រុកកំចាយមារ', nameEn: 'Srok Kamchay Mear', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់ត្របែក', nameEn: 'Srok Kampong Trabaek', type: 'srok' },
    { nameKh: 'ស្រុកកញ្ជ្រៀច', nameEn: 'Srok Kanhchriech', type: 'srok' },
    { nameKh: 'ស្រុកមេសាង', nameEn: 'Srok Me Sang', type: 'srok' },
    { nameKh: 'ស្រុកពាមជរ', nameEn: 'Srok Peam Chor', type: 'srok' },
    { nameKh: 'ស្រុកពាមរក៍', nameEn: 'Srok Peam Ro', type: 'srok' },
    { nameKh: 'ស្រុកពារាំង', nameEn: 'Srok Pea Reang', type: 'srok' },
    { nameKh: 'ស្រុកព្រះស្តេច', nameEn: 'Srok Preah Sdach', type: 'srok' },
    { nameKh: 'ស្រុកពោធិ៍រៀង', nameEn: 'Srok Pou Rieng', type: 'srok' },
    { nameKh: 'ស្រុកស៊ីធរកណ្តាល', nameEn: 'Srok Sithor Kandal', type: 'srok' },
    { nameKh: 'ស្រុកស្វាយអន្ទរ', nameEn: 'Srok Svay Antor', type: 'srok' },
  ],
  'ពោធិ៍សាត់': [
    { nameKh: 'ក្រុងពោធិ៍សាត់', nameEn: 'Krong Pursat', type: 'krong' },
    { nameKh: 'ស្រុកបាកាន', nameEn: 'Srok Bakan', type: 'srok' },
    { nameKh: 'ស្រុកកណ្តៀង', nameEn: 'Srok Kandieng', type: 'srok' },
    { nameKh: 'ស្រុកក្រគរ', nameEn: 'Srok Krakor', type: 'srok' },
    { nameKh: 'ស្រុកភ្នំក្រវាញ', nameEn: 'Srok Phnum Kravanh', type: 'srok' },
    { nameKh: 'ស្រុកវាលវែង', nameEn: 'Srok Veal Veng', type: 'srok' },
    { nameKh: 'ស្រុកតាលោសែនជ័យ', nameEn: 'Srok Talou Sen Chey', type: 'srok' },
  ],
  'រតនគិរី': [
    { nameKh: 'ក្រុងបានលុង', nameEn: 'Krong Ban Lung', type: 'krong' },
    { nameKh: 'ស្រុកអណ្តូងមាស', nameEn: 'Srok Andoung Meas', type: 'srok' },
    { nameKh: 'ស្រុកបរកែវ', nameEn: 'Srok Bar Kaev', type: 'srok' },
    { nameKh: 'ស្រុកកូនមុំ', nameEn: 'Srok Koun Mom', type: 'srok' },
    { nameKh: 'ស្រុកលំផាត់', nameEn: 'Srok Lumphat', type: 'srok' },
    { nameKh: 'ស្រុកអូរជុំ', nameEn: 'Srok Ou Chum', type: 'srok' },
    { nameKh: 'ស្រុកអូរយ៉ាដាវ', nameEn: 'Srok Ou Ya Dav', type: 'srok' },
    { nameKh: 'ស្រុកតាវែង', nameEn: 'Srok Ta Veaeng', type: 'srok' },
    { nameKh: 'ស្រុកវើនសៃ', nameEn: 'Srok Veun Sai', type: 'srok' },
  ],
  'សៀមរាប': [
    { nameKh: 'ក្រុងសៀមរាប', nameEn: 'Krong Siem Reap', type: 'krong' },
    { nameKh: 'ក្រុងរុនតាឯកតេជោសែន', nameEn: 'Krong Run Ta Aek Techo Sen', type: 'krong' },
    { nameKh: 'ស្រុកអង្គរជុំ', nameEn: 'Srok Angkor Chum', type: 'srok' },
    { nameKh: 'ស្រុកអង្គរធំ', nameEn: 'Srok Angkor Thum', type: 'srok' },
    { nameKh: 'ស្រុកបន្ទាយស្រី', nameEn: 'Srok Banteay Srei', type: 'srok' },
    { nameKh: 'ស្រុកជីក្រែង', nameEn: 'Srok Chi Kraeng', type: 'srok' },
    { nameKh: 'ស្រុកក្រឡាញ់', nameEn: 'Srok Kralanh', type: 'srok' },
    { nameKh: 'ស្រុកពួក', nameEn: 'Srok Puok', type: 'srok' },
    { nameKh: 'ស្រុកប្រាសាទបាគង', nameEn: 'Srok Prasat Bakong', type: 'srok' },
    { nameKh: 'ស្រុកសូទ្រនិគម', nameEn: 'Srok Soutr Nikom', type: 'srok' },
    { nameKh: 'ស្រុកស្រីស្នំ', nameEn: 'Srok Srei Snam', type: 'srok' },
    { nameKh: 'ស្រុកស្វាយលើ', nameEn: 'Srok Svay Leu', type: 'srok' },
    { nameKh: 'ស្រុកវ៉ារិន', nameEn: 'Srok Varin', type: 'srok' },
  ],
  'ស្ទឹងត្រែង': [
    { nameKh: 'ក្រុងស្ទឹងត្រែង', nameEn: 'Krong Stueng Traeng', type: 'krong' },
    { nameKh: 'ស្រុកសេសាន', nameEn: 'Srok Sesan', type: 'srok' },
    { nameKh: 'ស្រុកសៀមបូក', nameEn: 'Srok Siem Bouk', type: 'srok' },
    { nameKh: 'ស្រុកសៀមប៉ាង', nameEn: 'Srok Siem Pang', type: 'srok' },
    { nameKh: 'ស្រុកថាលាបរិវ៉ាត់', nameEn: 'Srok Thala Borivat', type: 'srok' },
    { nameKh: 'ស្រុកបុរីអូរស្វាយសែនជ័យ', nameEn: 'Srok Borei O\'Svay Sen Chey', type: 'srok' },
  ],
  'ស្វាយរៀង': [
    { nameKh: 'ក្រុងស្វាយរៀង', nameEn: 'Krong Svay Rieng', type: 'krong' },
    { nameKh: 'ក្រុងបាវិត', nameEn: 'Krong Bavet', type: 'krong' },
    { nameKh: 'ស្រុកចន្ទ្រា', nameEn: 'Srok Chantrea', type: 'srok' },
    { nameKh: 'ស្រុកកំពង់រោទិ៍', nameEn: 'Srok Kampong Rou', type: 'srok' },
    { nameKh: 'ស្រុករំដួល', nameEn: 'Srok Rumduol', type: 'srok' },
    { nameKh: 'ស្រុករមាសហែក', nameEn: 'Srok Romeas Haek', type: 'srok' },
    { nameKh: 'ស្រុកស្វាយជ្រំ', nameEn: 'Srok Svay Chrum', type: 'srok' },
    { nameKh: 'ស្រុកស្វាយទាប', nameEn: 'Srok Svay Teab', type: 'srok' },
  ],
  'តាកែវ': [
    { nameKh: 'ក្រុងដូនកែវ', nameEn: 'Krong Doun Kaev', type: 'krong' },
    { nameKh: 'ស្រុកអង្គរបូរី', nameEn: 'Srok Angkor Borei', type: 'srok' },
    { nameKh: 'ស្រុកបាទី', nameEn: 'Srok Bati', type: 'srok' },
    { nameKh: 'ស្រុកបុរីជលសារ', nameEn: 'Srok Bourei Cholsar', type: 'srok' },
    { nameKh: 'ស្រុកគីរីវង់', nameEn: 'Srok Kiri Vong', type: 'srok' },
    { nameKh: 'ស្រុកកោះអណ្តែត', nameEn: 'Srok Kaoh Andaet', type: 'srok' },
    { nameKh: 'ស្រុកព្រៃកប្បាស', nameEn: 'Srok Prey Kabbas', type: 'srok' },
    { nameKh: 'ស្រុកសំរោង', nameEn: 'Srok Samraong', type: 'srok' },
    { nameKh: 'ស្រុកត្រាំកក់', nameEn: 'Srok Tram Kak', type: 'srok' },
    { nameKh: 'ស្រុកទ្រាំង', nameEn: 'Srok Treang', type: 'srok' },
  ],
  'ត្បូងឃ្មុំ': [
    { nameKh: 'ក្រុងសួង', nameEn: 'Krong Suong', type: 'krong' },
    { nameKh: 'ស្រុកតំបែរ', nameEn: 'Srok Dambae', type: 'srok' },
    { nameKh: 'ស្រុកក្រូចឆ្មារ', nameEn: 'Srok Krouch Chhmar', type: 'srok' },
    { nameKh: 'ស្រុកមេមត់', nameEn: 'Srok Memot', type: 'srok' },
    { nameKh: 'ស្រុកអូររាំងឪ', nameEn: 'Srok Ou Reang Ov', type: 'srok' },
    { nameKh: 'ស្រុកពញាក្រែក', nameEn: 'Srok Ponhea Kraek', type: 'srok' },
    { nameKh: 'ស្រុកត្បូងឃ្មុំ', nameEn: 'Srok Tboung Khmum', type: 'srok' },
  ],
  'បន្ទាយមានជ័យ': [
    { nameKh: 'ក្រុងសិរីសោភ័ណ', nameEn: 'Krong Serei Saophoan', type: 'krong' },
    { nameKh: 'ក្រុងប៉ោយប៉ែត', nameEn: 'Krong Poipet', type: 'krong' },
    { nameKh: 'ស្រុកមង្គលបូរី', nameEn: 'Srok Mongkol Borei', type: 'srok' },
    { nameKh: 'ស្រុកភ្នំស្រុក', nameEn: 'Srok Phnom Srok', type: 'srok' },
    { nameKh: 'ស្រុកព្រះនេត្រព្រះ', nameEn: 'Srok Preah Netr Preah', type: 'srok' },
    { nameKh: 'ស្រុកអូរជ្រៅ', nameEn: 'Srok Ou Chrov', type: 'srok' },
    { nameKh: 'ស្រុកថ្មពួក', nameEn: 'Srok Thma Puok', type: 'srok' },
    { nameKh: 'ស្រុកស្វាយចេក', nameEn: 'Srok Svay Chek', type: 'srok' },
    { nameKh: 'ស្រុកម៉ាឡៃ', nameEn: 'Srok Malai', type: 'srok' },
  ],
  'បាត់ដំបង': [
    { nameKh: 'ក្រុងបាត់ដំបង', nameEn: 'Krong Battambang', type: 'krong' },
    { nameKh: 'ស្រុកបាណន់', nameEn: 'Srok Banan', type: 'srok' },
    { nameKh: 'ស្រុកថ្មគោល', nameEn: 'Srok Thma Koul', type: 'srok' },
    { nameKh: 'ស្រុកបវេល', nameEn: 'Srok Bavel', type: 'srok' },
    { nameKh: 'ស្រុកឯកភ្នំ', nameEn: 'Srok Aek Phnum', type: 'srok' },
    { nameKh: 'ស្រុកមោងឫស្សី', nameEn: 'Srok Moung Ruessei', type: 'srok' },
    { nameKh: 'ស្រុករតនមណ្ឌល', nameEn: 'Srok Rotanak Mondol', type: 'srok' },
    { nameKh: 'ស្រុកសង្កែ', nameEn: 'Srok Sangkae', type: 'srok' },
    { nameKh: 'ស្រុកសំឡូត', nameEn: 'Srok Samlout', type: 'srok' },
    { nameKh: 'ស្រុកសំពៅលូន', nameEn: 'Srok Sampov Loun', type: 'srok' },
    { nameKh: 'ស្រុកភ្នំព្រឹក', nameEn: 'Srok Phnum Proek', type: 'srok' },
    { nameKh: 'ស្រុកកំរៀង', nameEn: 'Srok Kamrieng', type: 'srok' },
    { nameKh: 'ស្រុកគាស់ក្រឡ', nameEn: 'Srok Koas Krala', type: 'srok' },
    { nameKh: 'ស្រុករុក្ខគិរី', nameEn: 'Srok Rukhak Kiri', type: 'srok' },
  ],
};

export function getDistrictsForProvince(provinceKh: string): CambodiaDistrict[] {
  return CAMBODIA_DISTRICTS[provinceKh] || [];
}

export const TOTAL_CAMBODIA_DISTRICTS: number = Object.values(CAMBODIA_DISTRICTS).reduce(
  (sum, list) => sum + list.length,
  0
);

export function formatDestinationsWithDistricts(
  destinations: string[] = [],
  destinationDistricts?: Record<string, string[]>,
  lang: LanguageMode = 'bilingual'
): string {
  if (!destinations || destinations.length === 0) return '';
  return destinations
    .map((prov) => {
      const provObj = CAMBODIA_PROVINCES.find(
        (p) => p.nameKh === prov || p.nameEn.toLowerCase() === prov.toLowerCase()
      );
      const provLabel =
        lang === 'en' ? provObj?.nameEn || prov : provObj?.nameKh || prov;
      const dists = destinationDistricts?.[prov];
      if (dists && dists.length > 0) {
        const provDistricts = CAMBODIA_DISTRICTS[prov] || [];
        const formattedDists = dists.map((dName) => {
          const found = provDistricts.find(
            (d) => d.nameKh === dName || d.nameEn.toLowerCase() === dName.toLowerCase()
          );
          return lang === 'en' ? found?.nameEn || dName : found?.nameKh || dName;
        });
        return `${provLabel} (${formattedDists.join(', ')})`;
      }
      return provLabel;
    })
    .join(', ');
}
