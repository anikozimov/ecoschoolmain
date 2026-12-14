import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Maxfiylik siyosati",
  description: "ECO SCHOOL qaysi ma’lumotlarni saqlaydi, nima uchun va ularni qanday o‘chirish mumkin.",
};

const UPDATED = "14-dekabr, 2026";

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "1. Biz kimmiz",
    items: [
      "ECO SCHOOL — Eco Future Andijan loyihasi doirasidagi maktab ekologik platformasi (ecoschool.uz).",
      "Platformadan maktab o‘quvchilari, o‘qituvchilar va loyiha xodimlari foydalanadi.",
    ],
  },
  {
    title: "2. Qanday ma’lumotlarni saqlaymiz",
    items: [
      "Ro‘yxatdan o‘tishda: ism-familiya, login, maktab va sinf. Parol shifrlangan holda saqlanadi — uni hech kim (adminlar ham) ko‘ra olmaydi.",
      "Faoliyat: challenge, recycling, tadqiqot va volontyorlik yozuvlari, ularga yuklangan rasmlar, XP va EcoCoin, eko-dars natijalari.",
      "Pixel Olami o‘yini: personaj ko‘rinishi, o‘yin progressi, chatdagi xabarlar va o‘yinda o‘tkazilgan vaqt.",
      "Xavfsizlik: qurilma (brauzer) turi va kirish vaqti — hisobingizni boshqalardan himoya qilish uchun.",
      "Ixtiyoriy: profil rasmi; Telegram ulasangiz — Telegram chat raqami (xabar yuborish uchun).",
      "Biz telefon raqami, manzil, pasport yoki tug‘ilgan sana so‘ramaymiz.",
    ],
  },
  {
    title: "3. Nima uchun",
    items: [
      "Ballar, reyting, sertifikat va mukofotlarni hisoblash.",
      "O‘qituvchi va ota-onaga bolaning ekologik faolligini ko‘rsatish.",
      "Chat va o‘yinni xavfsiz saqlash (haqoratli so‘zlar filtri, shikoyatlar).",
      "Ma’lumotlar sotilmaydi, reklamaga berilmaydi va maktab ekologik dasturidan boshqa maqsadda ishlatilmaydi.",
    ],
  },
  {
    title: "4. Kim ko‘radi",
    items: [
      "Siz — o‘z ma’lumotlaringizning hammasini.",
      "Sinfdoshlar — faqat ism, sinf, ball va o‘yindagi personaj (reytinglarda).",
      "Sinf rahbari — o‘z sinfi o‘quvchilarining faollik ko‘rsatkichlarini.",
      "Tekshiruvchi va adminlar — o‘z maktabi ishlarini tekshirish uchun zarur ma’lumotlarni. Ularning har bir amali jurnalga yoziladi.",
      "Ota-ona — farzandi bergan maxsus havola orqali faqat haftalik hisobotni.",
    ],
  },
  {
    title: "5. Bolalar va ota-ona roziligi",
    items: [
      "Saytdan foydalanish uchun o‘quvchi maxfiylik siyosatiga rozilik beradi va ota-onasi xabardor ekanini tasdiqlaydi.",
      "O‘quvchi Profil → “Ota-ona uchun” bo‘limidan ota-onasiga havola yuboradi; ota-ona u orqali roziligini tasdiqlaydi va haftalik hisobotni ko‘radi.",
      "O‘yinda 22:00–06:00 oralig‘ida mukofot berilmaydi va kunlik cheklovlar bor. Chatda telefon raqami, havola va manzil yozish taqiqlangan.",
    ],
  },
  {
    title: "6. Saqlash va xavfsizlik",
    items: [
      "Ma’lumotlar Supabase bulut bazasida, shifrlangan ulanish (HTTPS) orqali saqlanadi. Har bir jadvalga qat’iy kirish qoidalari (RLS) qo‘yilgan.",
      "Bildirishnomalar 90 kundan, sayt xatolari jurnali 30 kundan keyin avtomatik o‘chiriladi.",
      "Hisob o‘chirilganda unga bog‘liq barcha ma’lumotlar (ishlar, ballar, o‘yin, xabarlar) butunlay o‘chiriladi.",
    ],
  },
  {
    title: "7. Sizning huquqlaringiz",
    items: [
      "Ma’lumotlaringizni istalgan vaqtda yuklab olish: Profil → “Ma’lumotlarim” → “Yuklab olish”.",
      "Xato ma’lumotni tuzatish: ismingiz va rasmingizni o‘zingiz o‘zgartirasiz; sinf/maktabni admin tuzatadi.",
      "Hisobni o‘chirish: Profil → “Hisobni o‘chirishni so‘rash”. So‘rov bosh admin tomonidan ko‘rib chiqiladi.",
      "Telegram va ota-ona havolasini istalgan vaqtda uzish mumkin.",
    ],
  },
  {
    title: "8. Bog‘lanish",
    items: [
      "Savollar bo‘yicha maktabingizdagi ECO SCHOOL mas’uli yoki Telegram kanalimiz orqali murojaat qiling.",
      "Siyosat o‘zgarsa, sanasi shu sahifada yangilanadi.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="container-page max-w-3xl pb-24 pt-10">
      <p className="eyebrow"><span className="h-px w-6 bg-forest-500" />Huquqiy ma’lumot</p>
      <h1 className="mt-3 text-4xl font-semibold sm:text-5xl">Maxfiylik siyosati</h1>
      <p className="mt-3 text-sm text-muted">Oxirgi yangilanish: {UPDATED}</p>
      <p className="mt-6 rounded-2xl bg-leaf-100 p-5 text-[15px] leading-7">
        <b>Qisqacha:</b> biz faqat maktab ekologik dasturi uchun kerakli minimal ma’lumotni saqlaymiz, uni hech kimga sotmaymiz,
        siz va ota-onangiz istalgan vaqtda uni ko‘rishi, yuklab olishi yoki o‘chirishni so‘rashi mumkin.
      </p>
      <div className="mt-8 space-y-6">
        {SECTIONS.map((s) => (
          <section key={s.title} className="card p-6">
            <h2 className="text-xl font-semibold">{s.title}</h2>
            <ul className="mt-3 space-y-2">
              {s.items.map((t) => (
                <li key={t} className="flex gap-2.5 text-[15px] leading-7 text-ink/85">
                  <span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-forest-500" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-8 text-center text-sm">
        <Link href="/profile" className="font-bold text-accent underline">Profilim → ma’lumotlarim</Link>
      </p>
    </div>
  );
}
