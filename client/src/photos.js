// Every photo on the site, and who took it. All were cut from larger pictures; the licences ask for the credit.
const SPEKKING = 'Raimond Spekking';
const commons = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(' ', '_'))}`;
const BY_SA_4 = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'];

export const CREDITS = [
  ['Opened phone', SPEKKING, BY_SA_4, commons('Redmi Note 8 - case opened-4336.jpg')],
  ['Opened laptop', SPEKKING, BY_SA_4, commons('Lenovo G500s - case opened-9632.jpg')],
  ['Phone screen', SPEKKING, BY_SA_4, commons('IPhone 5s (model A1457) - display and digitizer-5115.jpg')],
  ['Phone battery', SPEKKING, BY_SA_4, commons('LG P710 Optimus L7 II - Li-ion Battery BL-59JH-0003.jpg')],
  ['Back cover', 'treaki', ['CC BY-SA 3.0 DE', 'https://creativecommons.org/licenses/by-sa/3.0/de/deed.en'], commons('Smartphone Battery cover with NFC antenna front.jpg')],
  ['Charging board', SPEKKING, BY_SA_4, commons('IPhone 4, model A1332 - dock connector-9443.jpg')],
  ['Camera', SPEKKING, BY_SA_4, commons('IPhone 6s - rear camera - separated-93114.jpg')],
  ['Frame', SPEKKING, BY_SA_4, commons('Samsung Galaxy J5 (2017, SM-J530F-DS) - front view, display removed-1033.jpg')],
  ['SIM trays', '01x07x2022000', ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'], commons('SIM TRAY.jpg')],
  ['Laptop screen', SPEKKING, BY_SA_4, commons('LG Display LCD LED LP125WH2-4416.jpg')],
  ['Laptop battery', SPEKKING, BY_SA_4, commons('HP Pavilion 14-q030sg - Lithium-Ionen battery A23004XL-1177.jpg')],
  ['Keyboard', SPEKKING, BY_SA_4, commons('Keyboard, German layout, Lenovo ThinkPad CS12BL-85DO-0945.jpg')],
  ['Charger', 'Siarhei Besarab', BY_SA_4, commons('Lenovo 65W 20V AC adapter (FRU 42T5283) for ThinkPad laptops.jpg')],
];

/** Screens and batteries look different on a laptop. The other kinds have one photo each. */
export const photoFor = (part) => (part.device === 'LAPTOP' && ['screen', 'battery'].includes(part.category.slug) ? `laptop-${part.category.slug}` : part.category.slug);
