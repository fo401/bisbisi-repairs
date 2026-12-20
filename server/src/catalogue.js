// Seed data for a fictional shop. Branches, stock and prices are invented, and fitment is illustrative: don't order by it.
// `fits` lists every phone or laptop a part fits: [brand, model, modelCode?].

export const branches = [
  { code: 'LUTHULI', name: 'Luthuli Avenue', town: 'Nairobi', county: 'Nairobi', hours: 'Mon to Sat, 8:00 to 18:30' },
  { code: 'MOI', name: 'Moi Avenue', town: 'Nairobi', county: 'Nairobi', hours: 'Mon to Sat, 8:30 to 19:00' },
  { code: 'THIKA', name: 'Thika', town: 'Thika', county: 'Kiambu', hours: 'Mon to Sat, 8:00 to 18:00' },
  { code: 'NAKURU', name: 'Nakuru', town: 'Nakuru', county: 'Nakuru', hours: 'Mon to Sat, 8:00 to 18:00' },
  { code: 'ELDORET', name: 'Eldoret', town: 'Eldoret', county: 'Uasin Gishu', hours: 'Mon to Sat, 8:30 to 18:00' },
  { code: 'KISUMU', name: 'Kisumu', town: 'Kisumu', county: 'Kisumu', hours: 'Mon to Sat, 8:30 to 18:30' },
  { code: 'MOMBASA', name: 'Mombasa', town: 'Mombasa', county: 'Mombasa', hours: 'Mon to Sat, 8:30 to 19:00' },
];

export const categories = [
  { slug: 'screen', name: 'Screens' },
  { slug: 'battery', name: 'Batteries' },
  { slug: 'back-cover', name: 'Back covers' },
  { slug: 'charging', name: 'Charging boards' },
  { slug: 'camera', name: 'Cameras' },
  { slug: 'frame', name: 'Frames' },
  { slug: 'sim-tray', name: 'SIM trays' },
  { slug: 'keyboard', name: 'Keyboards' },
  { slug: 'charger', name: 'Chargers' },
];

export const deliveryZones = [
  { county: 'Nairobi', fee: 150, eta: 6 },
  { county: 'Kiambu', fee: 200, eta: 12 },
  { county: 'Machakos', fee: 250, eta: 24 },
  { county: 'Nakuru', fee: 300, eta: 24 },
  { county: 'Nyeri', fee: 300, eta: 24 },
  { county: 'Uasin Gishu', fee: 350, eta: 24 },
  { county: 'Kisumu', fee: 350, eta: 24 },
  { county: 'Mombasa', fee: 400, eta: 24 },
  { county: 'Garissa', fee: 500, eta: 48 },
];

const A05 = ['Samsung', 'Galaxy A05', 'SM-A055'];
const A05S = ['Samsung', 'Galaxy A05s', 'SM-A057'];
const A10 = ['Samsung', 'Galaxy A10', 'SM-A105'];
const M10 = ['Samsung', 'Galaxy M10', 'SM-M105'];
const A14 = ['Samsung', 'Galaxy A14', 'SM-A145'];
const A15 = ['Samsung', 'Galaxy A15', 'SM-A155'];
const SPARK10P = ['Tecno', 'Spark 10 Pro', 'KI7'];
const SPARK20P = ['Tecno', 'Spark 20 Pro', 'KJ6'];
const CAMON20 = ['Tecno', 'Camon 20', 'CK6'];
const CAMON20P = ['Tecno', 'Camon 20 Pro', 'CK7'];
const POP8 = ['Tecno', 'Pop 8', 'BG6'];
const HOT40I = ['Infinix', 'Hot 40i', 'X6528'];
const SMART8 = ['Infinix', 'Smart 8', 'X6525'];
const NOTE30 = ['Infinix', 'Note 30', 'X6833'];
const ITELA70 = ['Itel', 'A70', 'A665L'];
const REDMI13C = ['Xiaomi', 'Redmi 13C'];
const POCOC65 = ['Xiaomi', 'Poco C65'];
const REDMIA3 = ['Xiaomi', 'Redmi A3'];
const REDMI12 = ['Xiaomi', 'Redmi 12'];
const NOTE12 = ['Xiaomi', 'Redmi Note 12'];
const OPPOA18 = ['Oppo', 'A18', 'CPH2591'];
const OPPOA38 = ['Oppo', 'A38', 'CPH2579'];
const OPPOA78 = ['Oppo', 'A78', 'CPH2565'];
const VIVOY03 = ['Vivo', 'Y03'];
const VIVOY17S = ['Vivo', 'Y17s'];
const IP11 = ['Apple', 'iPhone 11'];
const IP11P = ['Apple', 'iPhone 11 Pro'];
const IP12 = ['Apple', 'iPhone 12'];
const IP12P = ['Apple', 'iPhone 12 Pro'];
const IP13 = ['Apple', 'iPhone 13'];

const HP840G3 = ['HP', 'EliteBook 840 G3'];
const HP840G5 = ['HP', 'EliteBook 840 G5'];
const HP250 = ['HP', '250 G8'];
const DELL5490 = ['Dell', 'Latitude 5490'];
const DELL7480 = ['Dell', 'Latitude 7480'];
const T480 = ['Lenovo', 'ThinkPad T480'];
const X270 = ['Lenovo', 'ThinkPad X270'];
const AIR13 = ['Apple', 'MacBook Air 13', 'A1466'];

const part = (sku, name, cat, price, fits, grade = 'COMPATIBLE') => ({ sku, name, device: 'PHONE', cat, price, fits, grade });
const laptopPart = (...args) => ({ ...part(...args), device: 'LAPTOP' });

export const parts = [
  part('SC-A055', 'Galaxy A05 screen', 'screen', 1850, [A05]),
  part('SC-A057', 'Galaxy A05s screen', 'screen', 1950, [A05S]),
  part('SC-A105', 'Galaxy A10 and M10 screen', 'screen', 1650, [A10, M10]),
  part('SC-A145', 'Galaxy A14 screen', 'screen', 2350, [A14], 'SERVICE_PACK'),
  part('SC-A155', 'Galaxy A15 screen', 'screen', 4900, [A15], 'ORIGINAL'),
  part('SC-KI7', 'Spark 10 Pro screen', 'screen', 2100, [SPARK10P]),
  part('SC-KJ6', 'Spark 20 Pro screen', 'screen', 2400, [SPARK20P]),
  part('SC-BG6', 'Pop 8 screen', 'screen', 1600, [POP8]),
  part('SC-X6528', 'Hot 40i screen', 'screen', 1750, [HOT40I]),
  part('SC-X6525', 'Smart 8 screen', 'screen', 1700, [SMART8]),
  part('SC-A665', 'Itel A70 screen', 'screen', 1550, [ITELA70]),
  part('SC-R13C', 'Redmi 13C and Poco C65 screen', 'screen', 1800, [REDMI13C, POCOC65]),
  part('SC-RA3', 'Redmi A3 screen', 'screen', 1700, [REDMIA3]),
  part('SC-RN12', 'Redmi Note 12 screen', 'screen', 4200, [NOTE12], 'ORIGINAL'),
  part('SC-CPH2591', 'Oppo A18 and A38 screen', 'screen', 1900, [OPPOA18, OPPOA38]),
  part('SC-IP11', 'iPhone 11 screen', 'screen', 3900, [IP11]),
  part('SC-IP11P', 'iPhone 11 Pro screen', 'screen', 7800, [IP11P], 'ORIGINAL'),
  part('SC-IP12', 'iPhone 12 and 12 Pro screen', 'screen', 8900, [IP12, IP12P], 'SERVICE_PACK'),

  part('BT-A055', 'Galaxy A05 battery', 'battery', 1150, [A05, A05S]),
  part('BT-CK6', 'Camon 20 and 20 Pro battery', 'battery', 1100, [CAMON20, CAMON20P]),
  part('BT-X6528', 'Hot 40i battery', 'battery', 950, [HOT40I, SMART8]),
  part('BT-A665', 'Itel A70 battery', 'battery', 800, [ITELA70]),
  part('BT-R13C', 'Redmi 13C battery', 'battery', 1050, [REDMI13C, POCOC65]),
  part('BT-Y03', 'Vivo Y03 battery', 'battery', 950, [VIVOY03]),
  part('BT-IP11', 'iPhone 11 battery', 'battery', 2200, [IP11]),
  part('BT-IP13', 'iPhone 13 battery', 'battery', 3400, [IP13], 'ORIGINAL'),

  part('BC-A145', 'Galaxy A14 back cover', 'back-cover', 550, [A14]),
  part('BC-BG6', 'Pop 8 back cover', 'back-cover', 400, [POP8]),
  part('BC-KI7', 'Spark 10 Pro back cover', 'back-cover', 550, [SPARK10P]),
  part('BC-R12', 'Redmi 12 back glass', 'back-cover', 750, [REDMI12]),
  part('BC-Y17S', 'Vivo Y17s back cover', 'back-cover', 500, [VIVOY17S]),
  part('BC-IP12', 'iPhone 12 back glass', 'back-cover', 1600, [IP12]),

  part('CB-A055', 'Galaxy A05 charging board', 'charging', 450, [A05]),
  part('CB-KI7', 'Spark 10 Pro charging board', 'charging', 400, [SPARK10P]),
  part('CB-X6833', 'Note 30 charging board', 'charging', 500, [NOTE30]),
  part('CB-A665', 'Itel A70 charging board', 'charging', 350, [ITELA70]),
  part('CB-CPH2565', 'Oppo A78 charging board', 'charging', 600, [OPPOA78]),
  part('CB-IP11', 'iPhone 11 charging flex', 'charging', 1400, [IP11]),

  part('CM-A145', 'Galaxy A14 main camera', 'camera', 1500, [A14], 'ORIGINAL'),
  part('CM-X6528', 'Hot 40i main camera', 'camera', 1200, [HOT40I]),
  part('CM-R13C', 'Redmi 13C main camera', 'camera', 1300, [REDMI13C]),
  part('CM-IP11', 'iPhone 11 rear cameras', 'camera', 4500, [IP11], 'ORIGINAL'),

  part('FR-A105', 'Galaxy A10 frame', 'frame', 650, [A10]),
  part('FR-BG6', 'Pop 8 frame', 'frame', 600, [POP8]),
  part('FR-IP11', 'iPhone 11 frame', 'frame', 3800, [IP11]),


  part('ST-BG6', 'Pop 8 SIM tray', 'sim-tray', 150, [POP8]),
  part('ST-Y03', 'Vivo Y03 SIM tray', 'sim-tray', 150, [VIVOY03]),
  part('ST-IP11', 'iPhone 11 SIM tray', 'sim-tray', 300, [IP11]),

  laptopPart('LS-840G3', 'EliteBook 840 G3 screen', 'screen', 7800, [HP840G3]),
  laptopPart('LS-840G5', 'EliteBook 840 G5 screen', 'screen', 9500, [HP840G5], 'ORIGINAL'),
  laptopPart('LS-250G8', 'HP 250 G8 screen', 'screen', 6900, [HP250]),
  laptopPart('LS-5490', 'Latitude 5490 and 7480 screen', 'screen', 8200, [DELL5490, DELL7480]),
  laptopPart('LS-T480', 'ThinkPad T480 screen', 'screen', 8500, [T480], 'ORIGINAL'),
  laptopPart('LB-840G3', 'EliteBook 840 G3 battery', 'battery', 4200, [HP840G3]),
  laptopPart('LB-840G5', 'EliteBook 840 G5 battery', 'battery', 4800, [HP840G5]),
  laptopPart('LB-5490', 'Latitude 5490 and 7480 battery', 'battery', 5200, [DELL5490, DELL7480], 'ORIGINAL'),
  laptopPart('LB-T480', 'ThinkPad T480 and X270 rear battery', 'battery', 4500, [T480, X270]),
  laptopPart('LB-A1466', 'MacBook Air 13 battery', 'battery', 6800, [AIR13]),
  laptopPart('LK-840G3', 'EliteBook 840 G3 keyboard', 'keyboard', 2900, [HP840G3]),
  laptopPart('LK-250G8', 'HP 250 G8 keyboard', 'keyboard', 2200, [HP250]),
  laptopPart('LK-5490', 'Latitude 5490 keyboard', 'keyboard', 2800, [DELL5490]),
  laptopPart('LK-T480', 'ThinkPad T480 keyboard', 'keyboard', 3600, [T480], 'ORIGINAL'),
  laptopPart('LC-HP65', 'HP 65 W charger', 'charger', 1800, [HP840G3, HP840G5, HP250]),
  laptopPart('LC-DELL65', 'Dell 65 W charger', 'charger', 1900, [DELL5490, DELL7480]),
  laptopPart('LC-LEN65', 'Lenovo 65 W USB-C charger', 'charger', 2100, [T480], 'ORIGINAL'),
  laptopPart('LC-MAG45', 'MacBook Air 45 W charger', 'charger', 3200, [AIR13]),
];

// The public demo's staff logins. They only ever open demo data, and the login page shows them.
export const staff = [
  { name: 'Head office', username: 'office', password: 'office-demo', role: 'ADMIN', branch: null },
  { name: 'Luthuli counter', username: 'luthuli', password: 'luthuli-demo', role: 'BRANCH_STAFF', branch: 'LUTHULI' },
];

// Orders already in the system when a visitor opens the staff side. `day` is days ago, `at` is East Africa Time.
// Customers are invented. `end` is how far the order got.
export const sampleOrders = [
  { day: 9, at: '09:12', name: 'Mercy Achieng', phone: '254700000101', branch: 'KISUMU', items: [['SC-R13C', 1]], end: 'COMPLETED' },
  { day: 8, at: '11:40', name: 'Brian Mutiso', phone: '254700000102', branch: 'LUTHULI', items: [['SC-KI7', 2], ['BC-KI7', 2]], end: 'COMPLETED' },
  { day: 7, at: '15:05', name: 'Halima Yusuf', phone: '254700000103', branch: 'MOMBASA', items: [['BT-IP11', 1]], end: 'COMPLETED' },
  { day: 6, at: '10:22', name: 'Kevin Otieno', phone: '254700000104', branch: 'LUTHULI', county: 'Kisumu', town: 'Maseno', items: [['SC-IP11', 1]], end: 'COMPLETED', carrier: 'Night bus parcel', parcelNo: 'KSM-2231' },
  { day: 5, at: '13:48', name: 'Faith Njeri', phone: '254700000105', branch: 'THIKA', items: [['CB-A055', 3]], end: 'COMPLETED' },
  { day: 4, at: '09:31', name: 'Samuel Kiprono', phone: '254700000106', branch: 'ELDORET', items: [['SC-X6528', 1], ['BT-X6528', 1]], end: 'COMPLETED' },
  { day: 3, at: '16:10', name: 'Lucy Wambui', phone: '254700000107', branch: 'MOI', items: [['SC-A155', 1]], end: 'COMPLETED' },
  { day: 2, at: '10:55', name: 'Dennis Mwangi', phone: '254700000108', branch: 'LUTHULI', county: 'Nyeri', town: 'Karatina', items: [['SC-A105', 2], ['FR-A105', 1]], end: 'DISPATCHED', carrier: 'Matatu parcel', parcelNo: 'NYR-0418' },
  { day: 2, at: '14:20', name: 'Grace Atieno', phone: '254700000109', branch: 'NAKURU', items: [['SC-BG6', 1]], end: 'READY_FOR_PICKUP' },
  { day: 1, at: '11:15', name: 'Peter Kamau', phone: '254700000110', branch: 'LUTHULI', items: [['BT-CK6', 2]], end: 'READY_FOR_PICKUP' },
  { day: 1, at: '12:38', name: 'Amina Hassan', phone: '254700000111', branch: 'MOMBASA', items: [['SC-CPH2591', 1]], end: 'PAYMENT_FAILED' },
  { day: 1, at: '15:26', name: 'James Barasa', phone: '254700000112', branch: 'LUTHULI', items: [['SC-RA3', 1]], end: 'NEEDS_ATTENTION' },
  { day: 1, at: '17:02', name: 'Esther Chebet', phone: '254700000113', branch: 'LUTHULI', county: 'Uasin Gishu', town: 'Turbo', items: [['SC-KJ6', 1]], end: 'PAID' },
  { day: 1, at: '17:44', name: 'Victor Ouma', phone: '254700000114', branch: 'LUTHULI', items: [['SC-A055', 1], ['CB-A055', 1]], end: 'PAID' },
];

// Laptops already on the bench. `part` and `labour` are what staff quoted; `end` is how far the repair got.
export const sampleRepairs = [
  { day: 8, at: '09:40', name: 'Naomi Cherono', phone: '254700000201', branch: 'LUTHULI', laptop: 'HP EliteBook 840 G3', fault: 'KEYS', part: 'LK-840G3', labour: 800, end: 'COLLECTED' },
  { day: 6, at: '11:05', name: 'George Maina', phone: '254700000202', branch: 'NAKURU', laptop: 'Lenovo ThinkPad T480', fault: 'SCREEN', part: 'LS-T480', labour: 1500, end: 'COLLECTED' },
  { day: 5, at: '10:15', name: 'Fatuma Ali', phone: '254700000203', branch: 'MOMBASA', laptop: 'Apple MacBook Air 13', fault: 'LIQUID', labour: 9500, end: 'DECLINED' },
  { day: 3, at: '09:25', name: 'Collins Wekesa', phone: '254700000204', branch: 'LUTHULI', laptop: 'Dell Latitude 5490', fault: 'BATTERY', part: 'LB-5490', labour: 700, end: 'PAID' },
  { day: 2, at: '12:10', name: 'Irene Nduta', phone: '254700000205', branch: 'LUTHULI', laptop: 'HP EliteBook 840 G5', fault: 'SCREEN', part: 'LS-840G5', labour: 1500, end: 'REPAIRED' },
  { day: 2, at: '14:35', name: 'Daniel Koech', phone: '254700000206', branch: 'ELDORET', laptop: 'HP 250 G8', fault: 'HEAT', labour: 1200, end: 'APPROVED' },
  { day: 1, at: '10:20', name: 'Sharon Moraa', phone: '254700000207', branch: 'LUTHULI', laptop: 'HP EliteBook 840 G3', fault: 'BATTERY', part: 'LB-840G3', labour: 700, end: 'APPROVED' },
  { day: 1, at: '13:15', name: 'Ahmed Noor', phone: '254700000208', branch: 'MOI', laptop: 'Dell Latitude 7480', fault: 'CHARGING', part: 'LC-DELL65', labour: 500, end: 'QUOTED' },
  { day: 1, at: '15:50', name: 'Beatrice Akoth', phone: '254700000209', branch: 'LUTHULI', laptop: 'Lenovo ThinkPad X270', fault: 'POWER', labour: 0, end: 'BOOKED' },
];
