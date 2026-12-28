import {
  BusinessDefinition,
  CarBodyType,
  ItemCategory,
  SkillDefinition,
  StaffDefinition,
} from './types';

export interface CarModelSpec {
  modelId: string;
  brand: string;
  name: string;
  bodyType: CarBodyType;
  yearRange: [number, number];
  basePrice: number;
  length: number;
  width: number;
  height: number;
  wheelBase: number;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  grip: number;
  colors: string[];
}

export const CAR_MODELS: CarModelSpec[] = [
  {
    modelId: 'lada_nova',
    brand: 'ВАЗ',
    name: 'Веста Спорт',
    bodyType: 'sedan',
    yearRange: [2018, 2024],
    basePrice: 820_000,
    length: 4.35,
    width: 1.82,
    height: 1.44,
    wheelBase: 2.65,
    maxSpeed: 31,
    accel: 12.5,
    grip: 7.2,
    colors: ['#d93829', '#2563eb', '#e5e7eb', '#f59e0b', '#1f2937'],
  },
  {
    modelId: 'golf_hatch',
    brand: 'Vortex',
    name: 'Hatch GTI',
    bodyType: 'hatchback',
    yearRange: [2015, 2023],
    basePrice: 1_250_000,
    length: 4.1,
    width: 1.84,
    height: 1.42,
    wheelBase: 2.58,
    maxSpeed: 35,
    accel: 14.8,
    grip: 8.1,
    colors: ['#0ea5e9', '#ef4444', '#10b981', '#f3f4f6', '#374151'],
  },
  {
    modelId: 'retro_2105',
    brand: 'Классик',
    name: 'Жигули Турбо',
    bodyType: 'retro',
    yearRange: [1988, 2004],
    basePrice: 420_000,
    length: 4.15,
    width: 1.72,
    height: 1.42,
    wheelBase: 2.48,
    maxSpeed: 28,
    accel: 11.2,
    grip: 6.2,
    colors: ['#c2410c', '#15803d', '#eab308', '#fef3c7', '#4b5563'],
  },
  {
    modelId: 'coupe_zr',
    brand: 'Kuro',
    name: 'GT-R 350 Coupe',
    bodyType: 'coupe',
    yearRange: [2016, 2024],
    basePrice: 2_650_000,
    length: 4.5,
    width: 1.94,
    height: 1.28,
    wheelBase: 2.72,
    maxSpeed: 42,
    accel: 18.5,
    grip: 9.0,
    colors: ['#f59e0b', '#dc2626', '#1e40af', '#e2e8f0', '#111827'],
  },
  {
    modelId: 'suv_titan',
    brand: 'Nordic',
    name: 'Cruiser 4x4',
    bodyType: 'suv',
    yearRange: [2017, 2025],
    basePrice: 3_400_000,
    length: 4.82,
    width: 2.04,
    height: 1.82,
    wheelBase: 2.86,
    maxSpeed: 33,
    accel: 13.8,
    grip: 7.4,
    colors: ['#1f2937', '#f8fafc', '#4d7c0f', '#7c2d12', '#475569'],
  },
  {
    modelId: 'exec_m5',
    brand: 'Bavaria',
    name: 'M-Line 550i',
    bodyType: 'executive',
    yearRange: [2019, 2025],
    basePrice: 4_850_000,
    length: 4.92,
    width: 1.96,
    height: 1.4,
    wheelBase: 2.92,
    maxSpeed: 45,
    accel: 20.0,
    grip: 9.4,
    colors: ['#0f172a', '#1d4ed8', '#991b1b', '#d1d5db', '#065f46'],
  },
  {
    modelId: 'super_apex',
    brand: 'Valore',
    name: 'Apex V10',
    bodyType: 'supercar',
    yearRange: [2021, 2026],
    basePrice: 9_800_000,
    length: 4.65,
    width: 2.08,
    height: 1.16,
    wheelBase: 2.75,
    maxSpeed: 54,
    accel: 25.0,
    grip: 10.6,
    colors: ['#f97316', '#facc15', '#e11d48', '#22d3ee', '#fafafa'],
  },
];

export const PAINT_SWATCHES: { color: string; name: string }[] = [
  { color: '#f59e0b', name: 'Янтарь' },
  { color: '#dc2626', name: 'Рубин' },
  { color: '#2563eb', name: 'Кобальт' },
  { color: '#0ea5e9', name: 'Лёд' },
  { color: '#10b981', name: 'Изумруд' },
  { color: '#1f2937', name: 'Графит' },
  { color: '#f3f4f6', name: 'Жемчуг' },
  { color: '#7c2d12', name: 'Бронза' },
  { color: '#9333ea', name: 'Ультра' },
  { color: '#f97316', name: 'Манго' },
];

export interface ItemTemplate {
  templateId: string;
  name: string;
  category: ItemCategory;
  description: string;
  basePrice: number;
  dailyRent?: number;
  possibleDefects: string[];
}

export const ITEM_TEMPLATES: ItemTemplate[] = [
  // Gadgets
  {
    templateId: 'phone_15_pro',
    name: 'iPhone 15 Pro 256GB',
    category: 'gadget',
    description: 'Флагманский смартфон в титановом корпусе',
    basePrice: 92_000,
    possibleDefects: ['Износ батареи 81%', 'Царапина на экране', 'Нет коробки', 'Менялся дисплей'],
  },
  {
    templateId: 'phone_fold',
    name: 'Galaxy Fold 5',
    category: 'gadget',
    description: 'Складной смартфон для бизнеса и игр',
    basePrice: 118_000,
    possibleDefects: ['Складка по центру', 'Потёртый шарнир', 'Слабый заряд', 'Люфт заглушки'],
  },
  {
    templateId: 'console_ps5',
    name: 'PlayStation 5 Slim',
    category: 'gadget',
    description: 'Игровая приставка с двумя геймпадами',
    basePrice: 54_000,
    possibleDefects: ['Дрифт стика DualSense', 'Шумит кулер', 'Потёртости глянца', 'Неродной HDMI'],
  },
  {
    templateId: 'laptop_pro',
    name: 'MacBook Pro 14 M3',
    category: 'gadget',
    description: 'Мощный ноутбук для монтажа и кода',
    basePrice: 165_000,
    possibleDefects: ['Битый пиксель', 'Следы на клавиатуре', 'Циклы АКБ > 300', 'Нет зарядки'],
  },
  {
    templateId: 'watch_ultra',
    name: 'Watch Ultra Titan',
    category: 'gadget',
    description: 'Защищённые смарт-часы с GPS',
    basePrice: 68_000,
    possibleDefects: ['Царапина на безеле', 'Неоригинальный ремешок', 'Быстрый разряд'],
  },
  {
    templateId: 'drone_air',
    name: 'Квадрокоптер Air 3',
    category: 'gadget',
    description: 'Дрон с 4K камерой и двумя аккумуляторами',
    basePrice: 112_000,
    possibleDefects: ['Скол на лопасти', 'Калибровка подвеса', 'Лёгкий удар в корпус'],
  },
  // PC Parts
  {
    templateId: 'gpu_4090',
    name: 'Видеокарта RTX 4090',
    category: 'pc_part',
    description: 'Топовый ускоритель 24 ГБ VRAM',
    basePrice: 185_000,
    possibleDefects: ['После майнинга', 'Свист дросселей', 'Высокие температуры VRAM', 'Вскрывалась пломба'],
  },
  {
    templateId: 'gpu_4070ti',
    name: 'Видеокарта RTX 4070 Ti',
    category: 'pc_part',
    description: 'Отличная карта для 2K-гейминга',
    basePrice: 79_000,
    possibleDefects: ['Пыль в радиаторе', 'Шумит вентилятор', 'Без чека и гарантии'],
  },
  {
    templateId: 'cpu_7800x3d',
    name: 'Процессор Ryzen 7 7800X3D',
    category: 'pc_part',
    description: 'Игровой лидер с 3D V-Cache',
    basePrice: 44_000,
    possibleDefects: ['Погнута ножка сокета', 'Следы термопасты', 'Без бокс-кулера'],
  },
  {
    templateId: 'ram_ddr5',
    name: 'ОЗУ DDR5 64GB 6400MHz',
    category: 'pc_part',
    description: 'Комплект 2×32 ГБ для рабочих станций',
    basePrice: 28_000,
    possibleDefects: ['Не держит XMP', 'Царапина на радиаторе', 'Нет упаковки'],
  },
  {
    templateId: 'ssd_4tb',
    name: 'NVMe SSD 4TB Pro',
    category: 'pc_part',
    description: 'Сверхбыстрый PCIe 4.0 накопитель',
    basePrice: 36_000,
    possibleDefects: ['Ресурс TBW 72%', 'Греется контроллер', 'Снята наклейка'],
  },
  {
    templateId: 'monitor_oled',
    name: 'OLED Монитор 34" 175Hz',
    category: 'pc_part',
    description: 'Изогнутый широкоформатный экран',
    basePrice: 88_000,
    possibleDefects: ['Лёгкое выгорание', 'Битый субпиксель', 'Нет подставки'],
  },
  // Real Estate
  {
    templateId: 'prop_garage',
    name: 'Капитальный гараж 24м²',
    category: 'property',
    description: 'Сухой бокс с ямой и светом в ГСК',
    basePrice: 650_000,
    dailyRent: 14_000,
    possibleDefects: ['Течёт крыша', 'Старая проводка', 'Ржавые ворота'],
  },
  {
    templateId: 'prop_studio',
    name: 'Студия у парка 28м²',
    category: 'property',
    description: 'Ликвидная квартира под аренду',
    basePrice: 2_800_000,
    dailyRent: 52_000,
    possibleDefects: ['Требуется косметика', 'Старые окна', 'Слабая сантехника'],
  },
  {
    templateId: 'prop_1room',
    name: '1-комн. квартира в центре',
    category: 'property',
    description: 'Кирпичный дом рядом с авторынком',
    basePrice: 4_400_000,
    dailyRent: 84_000,
    possibleDefects: ['Уставший ламинат', 'Советский санузел', 'Шумные соседи'],
  },
  {
    templateId: 'prop_commercial',
    name: 'Торговый павильон 45м²',
    category: 'property',
    description: 'Первая линия, высокий трафик',
    basePrice: 6_200_000,
    dailyRent: 130_000,
    possibleDefects: ['Ремонт фасада', 'Нужна вывеска', 'Слабый кондиционер'],
  },
  {
    templateId: 'prop_townhouse',
    name: 'Таунхаус с парковкой',
    category: 'property',
    description: '2 этажа, терраса и свой заезд',
    basePrice: 9_600_000,
    dailyRent: 195_000,
    possibleDefects: ['Недоделан второй этаж', 'Разбита отмостка', 'Требует забор'],
  },
  {
    templateId: 'prop_villa',
    name: 'Загородная вилла 240м²',
    category: 'property',
    description: 'Бассейн, панорамные окна, гараж на 3 авто',
    basePrice: 18_500_000,
    dailyRent: 380_000,
    possibleDefects: ['Обслуживание котла', 'Ландшафт не готов', 'Перекос террасы'],
  },
];

export const DAMAGE_NOTES: Record<string, string[]> = {
  body: ['Вмятина на крыле', 'Сколы ЛКП и рыжики', 'Вторичный окрас капота', 'Порог с коррозией'],
  engine: ['Троит на холодную', 'Подтёки масла ГБЦ', 'Дымит из выхлопной', 'Растянута цепь ГРМ'],
  suspension: ['Стук стоек спереди', 'Люфт рулевой рейки', 'Изношены сайлентблоки', 'Тянет вправо'],
  interior: ['Затёртый руль и сиденье', 'Не работает климат', 'Ошибки по датчикам ABS', 'Скрип пластика'],
};

export const SKILLS: SkillDefinition[] = [
  {
    id: 'appraisal',
    name: 'Глаз-алмаз (Оценка)',
    shortDesc: 'Узнавай реальную рыночную цену машин и вещей.',
    maxLevel: 3,
    costs: [1, 1, 2],
    xpHint: 'Даёт точность цены на всех рынках',
    levelBenefits: [
      'Точность оценки: ±12%',
      'Точность оценки: ±4%',
      'ТОЧНАЯ рыночная цена до рубля!',
    ],
  },
  {
    id: 'diagnost',
    name: 'Диагност (Осмотр)',
    shortDesc: 'Выявляй скрытые дефекты и точный минус в рублях.',
    maxLevel: 3,
    costs: [1, 1, 2],
    xpHint: 'Открывает цену каждого повреждения (-₽)',
    levelBenefits: [
      'Показывает скрытые поломки кузова и мотора',
      'Точный ущерб в ₽ по каждому узлу',
      'Полный отчёт + мгновенный осмотр дешевле на 50%',
    ],
  },
  {
    id: 'charisma',
    name: 'Мастер торга',
    shortDesc: 'Сбивай цену сильнее и дольше держи настроение продавца.',
    maxLevel: 3,
    costs: [1, 1, 2],
    xpHint: 'Больше раундов и лучшая скидка',
    levelBenefits: [
      '+12% терпение и -4% к порогу покупки',
      '+24% терпение и -8% к порогу покупки',
      '+38% терпение, +12% к цене продажи!',
    ],
  },
  {
    id: 'mechanic',
    name: 'Свои люди (Ремонт)',
    shortDesc: 'Скидки на ремонт, тюнинг и рост цены после детейлинга.',
    maxLevel: 3,
    costs: [1, 1, 2],
    xpHint: 'Выгоднее восстанавливать авто и дома',
    levelBenefits: [
      '-15% стоимость ремонта и тюнинга',
      '-28% стоимость ремонта и мойки',
      '-40% ремонт и +10% к ценности после детейлинга',
    ],
  },
  {
    id: 'analyst',
    name: 'Аналитик рынка',
    shortDesc: 'Видишь горячие сделки и получаешь бонус к трендам.',
    maxLevel: 3,
    costs: [1, 2, 2],
    xpHint: 'Больше выгодных лотов каждый день',
    levelBenefits: [
      'Помечает горячие лоты на рынке',
      '+6% к марже при продаже в тренде',
      'Регулярные VIP-лоты и +12% к продажам',
    ],
  },
];

export const STAFF_DEFS: StaffDefinition[] = [
  {
    id: 'mechanic',
    name: 'Механик',
    hireCost: 180_000,
    salaryPerDay: 22_000,
    description: 'Автоматически подремонтирует авто в гараже каждый день.',
    bonusLabel: '-10% износ / день и скидка на СТО',
  },
  {
    id: 'appraiser',
    name: 'Оценщик',
    hireCost: 240_000,
    salaryPerDay: 28_000,
    description: 'Улучшает точность оценки цены и ускоряет осмотр.',
    bonusLabel: '+1 уровень точности цены',
  },
  {
    id: 'salesperson',
    name: 'Менеджер продаж',
    hireCost: 310_000,
    salaryPerDay: 35_000,
    description: 'Приводит выгодных покупателей на выставленные лоты.',
    bonusLabel: '+8% к цене продажи',
  },
  {
    id: 'scout',
    name: 'Разведчик',
    hireCost: 270_000,
    salaryPerDay: 30_000,
    description: 'Находит недооценённые машины и гаджеты ниже рынка.',
    bonusLabel: 'Горячие лоты каждый цикл',
  },
];

export const STAFF_NAMES = [
  'Артём',
  'Максим',
  'Дмитрий',
  'Игорь',
  'Олег',
  'Елена',
  'Виктор',
  'Сергей',
  'Кирилл',
  'Алина',
  'Никита',
  'Павел',
];

export const BUSINESS_DEFS: BusinessDefinition[] = [
  {
    id: 'car_wash',
    name: 'Автомойка самообслуживания',
    description: 'Стабильный поток машин у главной дороги.',
    basePrice: 450_000,
    baseIncomePerDay: 65_000,
    maxLevel: 5,
    bonusText: 'Бесплатная мойка своих авто',
  },
  {
    id: 'pawnshop',
    name: 'Комиссионка гаджетов',
    description: 'Скупка и перепродажа техники с витрины.',
    basePrice: 900_000,
    baseIncomePerDay: 135_000,
    maxLevel: 5,
    bonusText: '+8% к прибыли с гаджетов и комплектующих',
  },
  {
    id: 'detailing',
    name: 'Детейлинг-студия',
    description: 'Полировка, керамика и перешив салонов.',
    basePrice: 1_450_000,
    baseIncomePerDay: 210_000,
    maxLevel: 5,
    bonusText: '+10% к цене ухоженных авто',
  },
  {
    id: 'service',
    name: 'Автосервис «Гараж ПРО»',
    description: 'Подъёмники, диагностика и капиталка ДВС.',
    basePrice: 2_600_000,
    baseIncomePerDay: 380_000,
    maxLevel: 5,
    bonusText: '-12% на любой ремонт',
  },
  {
    id: 'it_lab',
    name: 'IT-мастерская и майнинг',
    description: 'Восстановление видеокарт, сборка ПК.',
    basePrice: 3_800_000,
    baseIncomePerDay: 560_000,
    maxLevel: 5,
    bonusText: '+12% к прибыли с комплектующих',
  },
  {
    id: 'showroom',
    name: 'Мини-автосалон',
    description: 'Собственный крытый шоурум на центральной площади.',
    basePrice: 6_500_000,
    baseIncomePerDay: 980_000,
    maxLevel: 5,
    bonusText: '+15% к продажам автомобилей',
  },
];

export const DAMAGE_PART_META: Record<string, { label: string; weight: number }> = {
  body: { label: 'Кузов и ЛКП', weight: 0.28 },
  engine: { label: 'Двигатель и КПП', weight: 0.36 },
  suspension: { label: 'Ходовая и тормоза', weight: 0.2 },
  interior: { label: 'Салон и электрика', weight: 0.16 },
};
