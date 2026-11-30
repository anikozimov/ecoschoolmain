/**
 * "Timo: Eko-shahar" — o‘yin ma‘lumotlari.
 * Xarita: 9×7 katak. Har bir mavze tashlandiq holatda boshlanadi.
 */

export const COLS = 9;
export const ROWS = 7;

export type BuildingKey =
  | "tree"
  | "ecohome"
  | "park"
  | "solar"
  | "sorting"
  | "bike"
  | "recycle"
  | "filter"
  | "turbine"
  | "lab"
  | "meadow"
  | "tower"
  | "oldhome"
  | "factory2";

export type Building = {
  key: BuildingKey;
  name: string;
  cost: number;
  text: string;
  /** Energiya: + ishlab chiqaradi, − iste‘mol qiladi */
  energy: number;
  pop: number;
  /** Kunlik daromad (aholi baxtiga qarab o‘zgaradi) */
  income: number;
  /** Kunlik chiqindi */
  waste: number;
  /** Qurilganda darhol havoni tozalash: [o‘zi, qo‘shnilari] */
  onPlace: [number, number];
  /** Har kuni tozalash: [o‘zi, qo‘shnilari] */
  daily: [number, number];
  /** Sotib olinmaydi (xaritada tayyor turadi) */
  fixed?: boolean;
  /** Faqat suv yonida qurish mumkin */
  needsWater?: boolean;
  /** Ochilishi uchun qaysi tergov yechilishi kerak */
  unlock?: CaseId;
};

export const BUILDINGS: Record<BuildingKey, Building> = {
  tree: { key: "tree", name: "Daraxt", cost: 15, text: "Havoni tozalaydi. Daraxtlar va bog‘ yonida ko‘proq ball beradi.", energy: 0, pop: 0, income: 0, waste: 0, onPlace: [-18, -7], daily: [-3, -1.5] },
  ecohome: { key: "ecohome", name: "Eko-uy", cost: 50, text: "10 aholi, daromad beradi. Bog‘ va daraxt yonida baxtliroq, zavod yonida — yo‘q.", energy: -1, pop: 10, income: 6, waste: 1, onPlace: [0, 0], daily: [0, 0] },
  park: { key: "park", name: "Bog‘", cost: 40, text: "Atrofdagi uylar baxtini oshiradi. Uylar orasida eng foydali.", energy: 0, pop: 0, income: 0, waste: 0, onPlace: [-14, -6], daily: [-2, -1] },
  solar: { key: "solar", name: "Quyosh paneli", cost: 35, text: "+3 energiya. Uylar yonida yaxshi, daraxt soyasida yomonroq ishlaydi.", energy: 3, pop: 0, income: 0, waste: 0, onPlace: [0, 0], daily: [0, 0] },
  sorting: { key: "sorting", name: "Saralash punkti", cost: 45, text: "Kuniga 3 birlik chiqindini saralaydi. Uylar va zavod yonida samarali.", energy: 0, pop: 0, income: 0, waste: 0, onPlace: [0, 0], daily: [0, 0] },
  bike: { key: "bike", name: "Velo-bekat", cost: 30, text: "Mashina tutunini kamaytiradi, uylar va bog‘lar yonida foydali.", energy: 0, pop: 0, income: 0, waste: 0, onPlace: [-8, -4], daily: [-1, -1], unlock: "c1" },
  recycle: { key: "recycle", name: "Qayta ishlash zavodi", cost: 120, text: "Saralangan chiqindidan tanga ishlab chiqaradi. Saralash punktlari yaqinida qo‘ying, uylardan uzoqroq.", energy: -2, pop: 0, income: 0, waste: 0, onPlace: [0, 0], daily: [0, 0], unlock: "c2" },
  filter: { key: "filter", name: "Suv tozalash", cost: 90, text: "Atrofdagi suvni har kuni tozalaydi. Faqat suv yonida quriladi.", energy: -2, pop: 0, income: 0, waste: 0, onPlace: [0, 0], daily: [0, 0], needsWater: true, unlock: "c3" },
  turbine: { key: "turbine", name: "Shamol generatori", cost: 70, text: "+6 energiya. Chekka va tosh yonida kuchli, uylar yonida shovqin qiladi.", energy: 6, pop: 0, income: 0, waste: 0, onPlace: [0, 0], daily: [0, 0], unlock: "c4" },
  lab: { key: "lab", name: "Eko-laboratoriya", cost: 100, text: "Har bir tergovda +1 qadam. Daraxtlar yonida ko‘proq ball.", energy: -1, pop: 0, income: 0, waste: 0, onPlace: [0, 0], daily: [0, 0], unlock: "c5" },
  meadow: { key: "meadow", name: "Gulzor", cost: 25, text: "Asalarilar uchun gullar. Daraxt va bog‘ yonida chiroyli kombinatsiya.", energy: 0, pop: 0, income: 0, waste: 0, onPlace: [-10, -4], daily: [-1.5, -0.5], unlock: "c7" },
  tower: { key: "tower", name: "Eko-minora", cost: 600, text: "Shaharning ramzi. Atrofdagi barcha uylar baxtini keskin oshiradi.", energy: 2, pop: 0, income: 10, waste: 0, onPlace: [-10, -5], daily: [-2, -1], unlock: "c8" },
  oldhome: { key: "oldhome", name: "Eski uy", cost: 0, text: "6 aholi. Ko‘p energiya va chiqindi. Buzib, o‘rniga eko-uy qurish mumkin.", energy: -2, pop: 6, income: 4, waste: 1, onPlace: [0, 0], daily: [0.3, 0], fixed: true },
  factory2: { key: "factory2", name: "Yashil zavod", cost: 0, text: "Modernizatsiya qilingan zavod: toza ishlaydi va daromad beradi.", energy: -2, pop: 0, income: 15, waste: 0, onPlace: [0, 0], daily: [0, 0], fixed: true },
};

export const BUILD_ORDER: BuildingKey[] = ["tree", "ecohome", "park", "solar", "sorting", "bike", "recycle", "filter", "turbine", "lab", "meadow", "tower"];

/** Joy turlari */
export type Terrain =
  | "ground" // changli yer
  | "grass"
  | "trash" // chiqindi uyumi — avval tozalash kerak
  | "rock"
  | "water"
  | "site" // ochiq qurilish maydoni (c1)
  | "landfill" // yonayotgan chiqindixona (c2)
  | "farm" // o‘g‘it ishlatadigan dala (c3)
  | "carwash" // avtoyuvish (c4)
  | "boiler" // filtrsiz qozonxona (c5)
  | "factory" // eski zavod — c5 dan keyin modernizatsiya
  | "orchard" // mevali bog‘ (c7)
  | "saline"; // sho‘rlangan dala (c8)

export const TERRAIN_CHAR: Record<string, Terrain | "oldhome"> = {
  ".": "ground",
  g: "grass",
  x: "trash",
  r: "rock",
  w: "water",
  c: "site",
  l: "landfill",
  a: "farm",
  k: "carwash",
  q: "boiler",
  f: "factory",
  o: "orchard",
  v: "saline",
  h: "oldhome",
};

/** Boshlang‘ich ifloslanish (0 — toza, 100 — juda iflos) */
export const TERRAIN_START: Record<Terrain, number> = {
  ground: 58,
  grass: 32,
  trash: 82,
  rock: 40,
  water: 72,
  site: 80,
  landfill: 92,
  farm: 42,
  carwash: 60,
  boiler: 88,
  factory: 86,
  orchard: 30,
  saline: 50,
};

export const TERRAIN_NAME: Record<Terrain, string> = {
  ground: "Changli yer",
  grass: "O‘tloq",
  trash: "Chiqindi uyumi",
  rock: "Tosh / tepalik",
  water: "Suv",
  site: "Qurilish maydoni",
  landfill: "Chiqindixona",
  farm: "Dala",
  carwash: "Avtoyuvish",
  boiler: "Qozonxona",
  factory: "Eski zavod",
  orchard: "Mevali bog‘",
  saline: "Sho‘rlangan dala",
};

/** Ifloslantiruvchi manbalar (tegishli tergov yechilguncha) — kunlik: [o‘zi, 1-halqa, 2-halqa] */
export const SOURCES: Partial<Record<Terrain, { add: [number, number, number]; water?: boolean; until?: CaseId }>> = {
  trash: { add: [1.2, 0.4, 0] },
  site: { add: [2, 0.8, 0.2], until: "c1" },
  landfill: { add: [2.5, 1.2, 0.4], until: "c2" },
  farm: { add: [0, 1.6, 1], water: true, until: "c3" },
  carwash: { add: [1, 1.6, 0], water: true, until: "c4" },
  boiler: { add: [2.5, 1.2, 0.5], until: "c5" },
  factory: { add: [2, 0.8, 0.3] },
  saline: { add: [0.6, 0, 0], until: "c8" },
};

export type DistrictId = "d1" | "d2" | "d3" | "d4";

export type DistrictDef = {
  id: DistrictId;
  name: string;
  icon: string;
  text: string;
  map: string[];
  /** Ochilishi uchun yechilishi kerak bo‘lgan tergov */
  unlock?: CaseId;
};

export const DISTRICTS: DistrictDef[] = [
  {
    id: "d1",
    name: "Changli mavze",
    icon: "🏘️",
    text: "Chang, chiqindi uyumlari va tutun. Hammasi shu yerdan boshlanadi.",
    map: ["r..x..h.r", ".h...x...", "..x.c.h..", "h...l..x.", ".x..g...h", "..h..x...", "r...h..xr"],
  },
  {
    id: "d2",
    name: "Daryo bo‘yi",
    icon: "🏞️",
    text: "Daryo ifloslangan, baliqlar yo‘qolgan. Suvni qutqaring.",
    map: ["aa..ww..h", "aa.ww....", "a..w..k.h", "..ww.....", ".h.w.x..h", "..ww...g.", "h.w...h.r"],
    unlock: "c2",
  },
  {
    id: "d3",
    name: "Sanoat zonasi",
    icon: "🏭",
    text: "Eski zavodlar va qora tutun. Energiyani to‘g‘ri boshqaring.",
    map: ["ff..r..h.", "ff.x...q.", "...h..x..", "r.x..f..h", "..h......", ".x..h.x.r", "h....r..h"],
    unlock: "c4",
  },
  {
    id: "d4",
    name: "Yashil tepalik",
    icon: "⛰️",
    text: "Bog‘lar va dalalar quriyapti. Tabiatni qayta tiklang.",
    map: ["rr.oo..rr", "r..oo.h.r", "..vv..x..", ".vvv.h...", "..h..oo.x", "r...h.oo.", "rr..g..rr"],
    unlock: "c6",
  },
];

/** Mavze "gullab-yashnadi" bo‘lishi uchun */
export const GOAL = { air: 75, water: 70, happy: 65 };

/* ═════════════ TERGOVLAR ═════════════ */

export type CaseId = "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7" | "c8";

export type Spot = { col: number; row: number; name: string; kind: "Kuzatuv" | "Guvoh" | "Namuna" | "Hujjat" | "O‘lchov"; clue: string; key: boolean };

export type CaseDef = {
  id: CaseId;
  district: DistrictId;
  title: string;
  brief: string;
  spots: Spot[];
  causes: { id: string; text: string }[];
  cause: string;
  solutions: { id: string; text: string; good: boolean }[];
  explain: string;
  reward: number;
  /** Ochish sharti: oldingi tergov + mavze ko‘rsatkichi */
  requires?: { case?: CaseId; air?: number; water?: number };
  unlockText: string;
};

export const CASES: CaseDef[] = [
  {
    id: "c1",
    district: "d1",
    title: "Chang to‘zoni",
    brief: "Mavze havosi chang bilan to‘lib qoldi, odamlar yo‘talmoqda. Changning asosiy manbaini toping.",
    spots: [
      { col: 4, row: 2, name: "Qurilish maydoni", kind: "Kuzatuv", clue: "Katta qum va shag‘al uyumlari ochiq turibdi, usti yopilmagan. Shamol esganda ustidan chang ko‘tariladi.", key: true },
      { col: 0, row: 3, name: "Keksa qo‘shni", kind: "Guvoh", clue: "«Chang qurilish boshlangandan keyin ko‘paydi, ayniqsa shamolli kunlari.»", key: true },
      { col: 8, row: 4, name: "Shamol o‘lchagichi", kind: "O‘lchov", clue: "Shamol asosan qurilish maydoni tomondan mahallaga qarab esmoqda.", key: true },
      { col: 1, row: 5, name: "Ko‘cha chekkasi", kind: "Kuzatuv", clue: "Ko‘cha bo‘ylab birorta ham daraxt yo‘q — changni ushlab qoladigan yashil to‘siq yo‘q.", key: true },
      { col: 6, row: 0, name: "Novvoyxona", kind: "Kuzatuv", clue: "Tandirdan ozgina tutun chiqadi, lekin faqat ertalab va u chang emas.", key: false },
      { col: 7, row: 6, name: "Avtoturargoh", kind: "Kuzatuv", clue: "Mashinalar kam, asfalt butun — chang bu yerdan ko‘tarilmayapti.", key: false },
    ],
    causes: [
      { id: "a", text: "Ochiq qum uyumlari va qurilish changi" },
      { id: "b", text: "Novvoyxona tutuni" },
      { id: "c", text: "Mashinalarning chiqindi gazi" },
      { id: "d", text: "Daryodan kelayotgan namlik" },
    ],
    cause: "a",
    solutions: [
      { id: "s1", text: "Qum uyumlarini brezent bilan yopish va suv sepib turish", good: true },
      { id: "s2", text: "Ko‘cha bo‘ylab daraxtlar qatorini ekish", good: true },
      { id: "s3", text: "Novvoyxonani yopib qo‘yish", good: false },
      { id: "s4", text: "Uyda derazalarni doim yopiq tutish", good: false },
      { id: "s5", text: "Qurilishni tunda davom ettirish", good: false },
    ],
    explain: "Ochiq qum va tuproq — shahar changining keng tarqalgan manbai. Yopish va namlash changni keskin kamaytiradi, daraxtlar qatori esa shamolni sekinlashtirib, changni ushlab qoladi.",
    reward: 120,
    unlockText: "Velo-bekat ochildi, qurilish maydoni tozalandi",
  },
  {
    id: "c2",
    district: "d1",
    title: "Tungi tutun",
    brief: "Kechalari mavzeni achchiq hid va tutun qoplaydi. Kim yoki nima sababchi?",
    spots: [
      { col: 4, row: 3, name: "Chiqindixona", kind: "Namuna", clue: "Kul ichida yarim yonib ketgan plastik va paket qoldiqlari bor.", key: true },
      { col: 2, row: 5, name: "Tungi qorovul", kind: "Guvoh", clue: "«Konteynerlar to‘lib ketgach, kimdir kechqurun chiqindini yoqib yuboradi.»", key: true },
      { col: 7, row: 1, name: "Konteyner maydoni", kind: "Kuzatuv", clue: "Butun mavzega bitta konteyner, u ham to‘lib-toshgan. Saralash yo‘q.", key: true },
      { col: 6, row: 2, name: "Shifokor", kind: "Hujjat", clue: "Oxirgi oyda yo‘tal va bosh og‘rig‘i bilan murojaatlar ko‘paygan.", key: false },
      { col: 0, row: 0, name: "Avtobus bekati", kind: "Kuzatuv", clue: "Avtobuslar faqat kunduzi qatnaydi, kechasi qatnov yo‘q.", key: false },
      { col: 8, row: 4, name: "Oshxona", kind: "Kuzatuv", clue: "Oshxona soat 18:00 da yopiladi, kechasi ishlamaydi.", key: false },
    ],
    causes: [
      { id: "a", text: "Avtobuslar tutuni" },
      { id: "b", text: "Chiqindini ochiq havoda yoqish" },
      { id: "c", text: "Oshxona mo‘risi" },
      { id: "d", text: "Qo‘shni shahardan kelgan bulut" },
    ],
    cause: "b",
    solutions: [
      { id: "s1", text: "Chiqindi yoqishni taqiqlash va nazorat qilish", good: true },
      { id: "s2", text: "Chiqindini saralash va qayta ishlashga yo‘naltirish", good: true },
      { id: "s3", text: "Chiqindini yerga ko‘mib yuborish", good: false },
      { id: "s4", text: "Aholiga niqob tarqatish", good: false },
      { id: "s5", text: "Konteynerni olib ketish", good: false },
    ],
    explain: "Plastik va aralash chiqindini ochiq yoqish havoga zaharli moddalar va mayda zarrachalarni chiqaradi. Niqob faqat oqibatni yumshatadi. Asosiy yechim — chiqindini yoqmaslik va uni saralab qayta ishlash.",
    reward: 150,
    requires: { case: "c1", air: 55 },
    unlockText: "Qayta ishlash zavodi va «Daryo bo‘yi» mavzesi ochildi",
  },
  {
    id: "c3",
    district: "d2",
    title: "Nobud bo‘lgan baliqlar",
    brief: "Daryoda baliqlar nobud bo‘lyapti, suv yashil rangga kirgan. Sababini aniqlang.",
    spots: [
      { col: 3, row: 2, name: "Daryo yuzasi", kind: "Kuzatuv", clue: "Suv yuzasini qalin yashil suvo‘tlar qoplagan, suv loyqa.", key: true },
      { col: 4, row: 1, name: "Suv namunasi", kind: "Namuna", clue: "Tahlil: suvda azot va fosfor birikmalari juda ko‘p, erigan kislorod esa kam.", key: true },
      { col: 0, row: 1, name: "Fermer", kind: "Guvoh", clue: "«Yomg‘irdan bir kun oldin dalaga ko‘p o‘g‘it sepgandim.» Dala daryo tomonga qiya.", key: true },
      { col: 6, row: 2, name: "Avtoyuvish ariqchasi", kind: "Kuzatuv", clue: "Ariqcha daryoning quyi qismiga quyiladi, baliqlar esa yuqorida nobud bo‘lgan.", key: false },
      { col: 1, row: 4, name: "Baliqchi", kind: "Guvoh", clue: "«Kimdir zahar tashlagan!» — lekin buni hech narsa bilan tasdiqlay olmadi.", key: false },
      { col: 5, row: 5, name: "Harorat o‘lchovi", kind: "O‘lchov", clue: "Suv harorati yilning shu faslidagi odatiy darajada.", key: false },
    ],
    causes: [
      { id: "a", text: "Avtoyuvish kimyoviy moddalari" },
      { id: "b", text: "Kimdir ataylab zahar tashlagan" },
      { id: "c", text: "Daladan yuvilgan o‘g‘it: suvo‘tlar ko‘payib, kislorod kamaygan" },
      { id: "d", text: "Suv haddan tashqari isib ketgan" },
    ],
    cause: "c",
    solutions: [
      { id: "s1", text: "Daryo bo‘yida o‘simliklardan himoya tasmasi (bufer) yaratish", good: true },
      { id: "s2", text: "O‘g‘itni tuproq tahliliga qarab, me‘yorida va yomg‘irdan oldin emas berish", good: true },
      { id: "s3", text: "Daryoga ko‘proq baliq qo‘yib yuborish", good: false },
      { id: "s4", text: "Suvga xlor quyish", good: false },
      { id: "s5", text: "Dalani butunlay tashlab qo‘yish", good: false },
    ],
    explain: "Ortiqcha azot va fosfor suvo‘tlarning portlashiga (evtrofikatsiya) olib keladi. Suvo‘tlar chiriganda suvdagi kislorod kamayadi va baliqlar bo‘g‘iladi. Bufer o‘simliklar va o‘g‘itni me‘yorida berish oqimni keskin kamaytiradi.",
    reward: 160,
    requires: { case: "c2" },
    unlockText: "Suv tozalash inshooti ochildi, fermer bufer tasma ekdi",
  },
  {
    id: "c4",
    district: "d2",
    title: "Ko‘pikli ariq",
    brief: "Ariqda oq ko‘pik paydo bo‘ldi, suvdan sovun hidi kelyapti.",
    spots: [
      { col: 6, row: 2, name: "Avtoyuvish", kind: "Kuzatuv", clue: "Yuvilgan suv hech qanday filtrsiz to‘g‘ridan-to‘g‘ri ariqqa oqizilmoqda.", key: true },
      { col: 3, row: 3, name: "Ko‘pik namunasi", kind: "Namuna", clue: "Tarkibida yuvish vositalari (sirt-faol moddalar) va fosfatlar bor.", key: true },
      { col: 8, row: 2, name: "Mahalla raisi", kind: "Guvoh", clue: "«Ko‘pik avtoyuvish ochilgandan keyin paydo bo‘ldi.»", key: true },
      { col: 0, row: 0, name: "Dala", kind: "Kuzatuv", clue: "Fermer endi bufer tasma bilan ishlaydi, daladan oqim deyarli yo‘q.", key: false },
      { col: 7, row: 5, name: "Bog‘ sug‘orish", kind: "Kuzatuv", clue: "Bog‘lar oddiy ariq suvi bilan sug‘oriladi, hech narsa qo‘shilmaydi.", key: false },
      { col: 4, row: 6, name: "Ob-havo", kind: "O‘lchov", clue: "Bir haftadan beri yomg‘ir yog‘magan.", key: false },
    ],
    causes: [
      { id: "a", text: "Ferma o‘g‘iti" },
      { id: "b", text: "Yomg‘ir suvi" },
      { id: "c", text: "Tabiiy ko‘pik" },
      { id: "d", text: "Avtoyuvishning tozalanmagan oqova suvi" },
    ],
    cause: "d",
    solutions: [
      { id: "s1", text: "Avtoyuvishga suvni tozalab qayta ishlatadigan tizim o‘rnatish", good: true },
      { id: "s2", text: "Fosfatsiz, biologik parchalanadigan vositalarga o‘tish", good: true },
      { id: "s3", text: "Ko‘pikni qum bilan ko‘mib tashlash", good: false },
      { id: "s4", text: "Ariqni quvurga berkitish", good: false },
      { id: "s5", text: "Avtoyuvishni ariqning boshqa joyiga ko‘chirish", good: false },
    ],
    explain: "Fosfatli yuvish vositalari suvni ifloslaydi va suvo‘tlarni ko‘paytiradi. Suvni filtrlab qayta ishlatish ham daryoni himoya qiladi, ham suvni tejaydi.",
    reward: 170,
    requires: { case: "c3", water: 60 },
    unlockText: "Shamol generatori va «Sanoat zonasi» ochildi",
  },
  {
    id: "c5",
    district: "d3",
    title: "Qora tutun",
    brief: "Qishda sanoat zonasi havosi qorayadi, qor ustiga qora dog‘lar tushyapti.",
    spots: [
      { col: 7, row: 1, name: "Eski qozonxona", kind: "Kuzatuv", clue: "Mo‘rida filtr yo‘q, ko‘mir va eski moy yoqilmoqda.", key: true },
      { col: 3, row: 4, name: "Qor namunasi", kind: "Namuna", clue: "Qor ustidagi qora dog‘lar — kuyindi (qurum) zarrachalari.", key: true },
      { col: 8, row: 3, name: "Shamol yo‘nalishi", kind: "O‘lchov", clue: "Tutun bulutlari qozonxona tomondan kelmoqda.", key: true },
      { col: 0, row: 0, name: "Eski zavod", kind: "Hujjat", clue: "Zavod ikki haftadan beri ta‘mirda, umuman ishlamayapti.", key: false },
      { col: 4, row: 6, name: "Avtobus parki", kind: "Kuzatuv", clue: "Avtobuslar yangi, gazda yuradi.", key: false },
      { col: 3, row: 2, name: "Maktab oshxonasi", kind: "Kuzatuv", clue: "Oshxona tabiiy gazda ishlaydi, mo‘risi toza.", key: false },
    ],
    causes: [
      { id: "a", text: "Filtrsiz qozonxona va iflos yoqilg‘i" },
      { id: "b", text: "Ta‘mirdagi zavod" },
      { id: "c", text: "Avtobuslar" },
      { id: "d", text: "Maktab oshxonasi" },
    ],
    cause: "a",
    solutions: [
      { id: "s1", text: "Qozonxonaga tutun filtrlarini o‘rnatish", good: true },
      { id: "s2", text: "Ko‘mirdan tozaroq yoqilg‘i yoki quyosh-issiqlik tizimiga o‘tish", good: true },
      { id: "s3", text: "Mo‘rini balandroq qilish", good: false },
      { id: "s4", text: "Qozonxonani faqat kechasi ishlatish", good: false },
      { id: "s5", text: "Qorni kurab tashlash", good: false },
    ],
    explain: "Filtrsiz yoqilg‘i yoqish mayda zarrachalar (PM2.5) va kuyindini chiqaradi — ular o‘pkaga chuqur kiradi. Baland mo‘ri ifloslanishni yo‘qotmaydi, faqat uzoqroqqa tarqatadi. Filtr va toza energiya — haqiqiy yechim.",
    reward: 180,
    requires: { case: "c4" },
    unlockText: "Eko-laboratoriya ochildi, zavodlarni modernizatsiya qilish mumkin",
  },
  {
    id: "c6",
    district: "d3",
    title: "Yo‘qolgan energiya",
    brief: "Mavzeda elektr har kuni yetishmayapti, lekin yangi iste‘molchi qo‘shilmagan.",
    spots: [
      { col: 3, row: 2, name: "Maktab", kind: "Kuzatuv", clue: "Bo‘sh sinflarda kun bo‘yi chiroqlar yonib turadi, lampalar eski cho‘g‘lanma.", key: true },
      { col: 8, row: 3, name: "Ofis binosi", kind: "Kuzatuv", clue: "Konditsionerlar derazalar ochiq holda ishlayapti.", key: true },
      { col: 4, row: 4, name: "Elektr hisoblagich", kind: "O‘lchov", clue: "Kechasi iste‘mol kunduzgidan atigi biroz kam — keraksiz yonib qolgan asboblar ko‘p.", key: true },
      { col: 0, row: 6, name: "Elektr stansiyasi", kind: "Hujjat", clue: "Stansiya me‘yorida ishlayapti, nosozlik qayd etilmagan.", key: false },
      { col: 0, row: 0, name: "Zavod hududi", kind: "Kuzatuv", clue: "Hech qanday yangi zavod ochilmagan.", key: false },
      { col: 6, row: 5, name: "Qo‘shni", kind: "Guvoh", clue: "«Kimdir simdan elektr o‘g‘irlayapti!» — tekshiruvda ruxsatsiz ulanish topilmadi.", key: false },
    ],
    causes: [
      { id: "a", text: "Stansiya buzilgan" },
      { id: "b", text: "Energiya isrofi: keraksiz chiroqlar va asboblar" },
      { id: "c", text: "Yangi zavod" },
      { id: "d", text: "Elektr o‘g‘irlanyapti" },
    ],
    cause: "b",
    solutions: [
      { id: "s1", text: "LED lampalar va harakat sensorlari o‘rnatish", good: true },
      { id: "s2", text: "Konditsionerni derazalar yopiq holda ishlatish, kechasi asboblarni o‘chirish", good: true },
      { id: "s3", text: "Yana bitta ko‘mir stansiyasi qurish", good: false },
      { id: "s4", text: "Elektrni kuniga 5 soat o‘chirib turish", good: false },
      { id: "s5", text: "Quyosh panellarini olib tashlash", good: false },
    ],
    explain: "LED lampalar cho‘g‘lanma lampalarga qaraganda bir necha barobar kam energiya sarflaydi. Eng arzon va toza energiya — tejalgan energiya.",
    reward: 190,
    requires: { case: "c5", air: 58 },
    unlockText: "«Yashil tepalik» ochildi, barcha uylar energiyani 50% kam sarflaydi",
  },
  {
    id: "c7",
    district: "d4",
    title: "Yo‘qolgan asalarilar",
    brief: "Bog‘larda asalarilar kamaydi, mevalar kam tugyapti.",
    spots: [
      { col: 3, row: 0, name: "Mevali bog‘", kind: "Hujjat", clue: "Daraxtlar gullayotgan paytda kunduzi pestitsid sepilgan.", key: true },
      { col: 6, row: 1, name: "Asalarichi", kind: "Guvoh", clue: "«Purkashdan keyingi kuni uyalar oldida o‘lik asalarilar topdim.»", key: true },
      { col: 4, row: 3, name: "O‘tloq", kind: "Kuzatuv", clue: "Yovvoyi gullar o‘rib tashlangan — asalarilar uchun boshqa oziq qolmagan.", key: true },
      { col: 8, row: 2, name: "Telefon minorasi", kind: "Hujjat", clue: "Minora 10 yildan beri turibdi, asalarilar ilgari ham ko‘p bo‘lgan.", key: false },
      { col: 2, row: 6, name: "Ob-havo", kind: "O‘lchov", clue: "Bahor odatdagidek iliq kelgan.", key: false },
      { col: 7, row: 5, name: "Qushlar", kind: "Kuzatuv", clue: "Qushlar soni o‘zgarmagan.", key: false },
    ],
    causes: [
      { id: "a", text: "Telefon minorasi" },
      { id: "b", text: "Sovuq ob-havo" },
      { id: "c", text: "Qushlar" },
      { id: "d", text: "Gullash vaqtida pestitsid purkash va gullarning yo‘qolishi" },
    ],
    cause: "d",
    solutions: [
      { id: "s1", text: "Gullash paytida purkamaslik, zarur bo‘lsa kechqurun xavfsizroq vosita bilan ishlash", good: true },
      { id: "s2", text: "Yovvoyi gulzorlar va asalari uylarini barpo etish", good: true },
      { id: "s3", text: "Boshqa joydan asalari olib kelib qo‘yish", good: false },
      { id: "s4", text: "Minorani buzish", good: false },
      { id: "s5", text: "Bog‘ni kesib tashlash", good: false },
    ],
    explain: "Asalarilar mevali daraxtlarni changlatadi. Pestitsidlar ular uchun xavfli, ayniqsa gullash paytida kunduzi purkalganda. Turli gullar asalarilarni butun mavsum oziq bilan ta‘minlaydi.",
    reward: 200,
    requires: { case: "c6" },
    unlockText: "Gulzor ochildi",
  },
  {
    id: "c8",
    district: "d4",
    title: "Quriyotgan dalalar",
    brief: "Tepalik etagidagi dalalar quriyapti, yer yuzasida oq qatlam paydo bo‘ldi.",
    spots: [
      { col: 2, row: 2, name: "Dala tuprog‘i", kind: "Kuzatuv", clue: "Tuproq yuzasida oq tuz qatlami bor.", key: true },
      { col: 1, row: 3, name: "Sug‘orish ariqi", kind: "Kuzatuv", clue: "Dalaga juda ko‘p suv quyilmoqda, zovur (drenaj) esa ko‘milib qolgan.", key: true },
      { col: 3, row: 3, name: "Tuproq tahlili", kind: "Namuna", clue: "Tuz miqdori me‘yordan ancha yuqori, yer osti suvi sathi ko‘tarilgan.", key: true },
      { col: 6, row: 4, name: "Barglar", kind: "Kuzatuv", clue: "Barglarda zararkunanda izi yo‘q.", key: false },
      { col: 4, row: 6, name: "Ob-havo", kind: "O‘lchov", clue: "Bu yil sovuq urmagan.", key: false },
      { col: 5, row: 1, name: "Asalarichi", kind: "Guvoh", clue: "«Asalarilar qaytib keldi, bog‘lar yaxshi gullayapti.»", key: false },
    ],
    causes: [
      { id: "a", text: "Ortiqcha sug‘orish va zovur yo‘qligi tufayli tuproq sho‘rlanishi" },
      { id: "b", text: "Zararkunandalar" },
      { id: "c", text: "Sovuq urishi" },
      { id: "d", text: "Asalarilar yo‘qligi" },
    ],
    cause: "a",
    solutions: [
      { id: "s1", text: "Tomchilatib sug‘orishga o‘tish", good: true },
      { id: "s2", text: "Zovurlarni tozalash va tuzga chidamli ekinlar ekish", good: true },
      { id: "s3", text: "Suvni yanada ko‘proq quyish", good: false },
      { id: "s4", text: "Dalani o‘z holiga tashlab qo‘yish", good: false },
      { id: "s5", text: "Hamma daraxtlarni kesish", good: false },
    ],
    explain: "Zovursiz ortiqcha sug‘orish yer osti suvini ko‘taradi; suv bug‘langanda tuz yuzada qoladi. Bu Markaziy Osiyoda keng tarqalgan muammo. Tomchilatib sug‘orish suvni tejaydi va sho‘rlanishni kamaytiradi.",
    reward: 250,
    requires: { case: "c7", air: 65 },
    unlockText: "Eko-minora ochildi — shahringiz ramzini quring!",
  },
];

/** Eko-ball bosqichlari (Timo sovg‘asi) */
export const MILESTONES = [60, 150, 280, 450, 650, 900, 1200, 1550, 1950, 2400, 3000, 3700];

/** Har bir yechilgan tergov qaysi joyni "tuzatadi" */
export const FIXES: Partial<Record<CaseId, Terrain[]>> = {
  c1: ["site"],
  c2: ["landfill"],
  c3: ["farm"],
  c4: ["carwash"],
  c5: ["boiler"],
  c8: ["saline"],
};

export const START_COINS = 160;
export const STEPS_PER_CASE = 4;
export const CLEAN_COST = 12;
export const MODERNIZE_COST = 140;
