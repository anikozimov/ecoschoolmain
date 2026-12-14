/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * DEMO REJIM: 14-dekabr funksiyalari (bildirishnomalar, darslar, maxfiylik, sinf rahbari, liga, xatolar).
 * Haqiqiy saytda ishlatilmaydi — u yerda hammasini Supabase'dagi SQL funksiyalari bajaradi.
 */

type DB = Record<string, any[]>;

const LESSONS = [
  {
    id: 1, title: "Plastik qayerga ketadi?", emoji: "🧴", category: "Chiqindilar", minutes: 3, xp: 20, sort_order: 1, published: true,
    summary: "Bir martalik plastik tabiatda yuzlab yil yo‘qolmaydi. Uni qanday kamaytirish mumkin?",
    body: "Plastik — arzon va qulay, lekin u tabiatda deyarli parchalanmaydi. Oddiy plastik butilka 400 yildan ko‘proq saqlanishi mumkin.\n\nEng yaxshi yechim — «3R» qoidasi:\n• Reduce (kamaytir) — bir martalik idishdan voz kech.\n• Reuse (qayta ishlat) — o‘z suv idishingni olib yur.\n• Recycle (qayta ishla) — plastikni alohida yig‘.\n\nKichik qadam: bugun bitta bir martalik narsadan voz kech!",
    q: [
      ["Plastik butilka tabiatda taxminan qancha vaqt saqlanadi?", ["1–2 yil", "10 yil", "400 yildan ko‘p", "1 oy"], 2, "Plastik juda sekin parchalanadi — yuzlab yil."],
      ["Mikroplastik nima?", ["Plastikning mayda bo‘laklari", "Yangi turdagi qog‘oz", "Organik o‘g‘it", "Shisha turi"], 0, "Katta plastik vaqt o‘tib mayda zarrachalarga bo‘linadi."],
      ["«3R» ichida eng birinchi qadam qaysi?", ["Recycle", "Reduce — kamaytirish", "Reuse", "Hammasi bir xil"], 1, "Chiqindi umuman paydo bo‘lmasa — eng yaxshisi."],
      ["Qaysi raqamli plastik eng oson qayta ishlanadi?", ["7", "3", "1 (PET)", "6"], 2, "PET (1) va HDPE (2) eng ko‘p qayta ishlanadi."],
      ["Qaysi odat plastikni eng ko‘p kamaytiradi?", ["Har kuni yangi butilka", "O‘z suv idishingni olib yurish", "Paketni yerga tashlash", "Plastikni yoqish"], 1, "Qayta ishlatiladigan idish yuzlab butilkani tejaydi."],
    ],
  },
  {
    id: 2, title: "Suvni asraymiz", emoji: "💧", category: "Suv", minutes: 3, xp: 20, sort_order: 2, published: true,
    summary: "O‘zbekiston suv tanqis hududda joylashgan. Har bir tomchi muhim.",
    body: "Yer yuzidagi suvning faqat taxminan 2,5 foizi chuchuk suv.\n\nUyda suv tejash yo‘llari:\n• Tish yuvayotganda jo‘mrakni yop.\n• Vannadan ko‘ra qisqa dush yaxshiroq.\n• Oqayotgan jo‘mrakni darhol tuzattir.",
    q: [
      ["Yerdagi suvning qancha qismi chuchuk suv?", ["Yarmi", "Taxminan 2,5%", "30%", "90%"], 1, "Suvning asosiy qismi sho‘r okean suvi."],
      ["Qaysi biri suvni ko‘proq tejaydi?", ["To‘la vanna", "Qisqa dush", "Ikki marta vanna", "Jo‘mrakni ochiq qoldirish"], 1, "Qisqa dush ancha kam suv sarflaydi."],
      ["Ekinlarni qachon sug‘orish yaxshiroq?", ["Peshinda", "Ertalab yoki kechqurun", "Faqat yomg‘irda", "Farqi yo‘q"], 1, "Salqin vaqtda suv kamroq bug‘lanadi."],
    ],
  },
  {
    id: 3, title: "Energiyani tejash sirlari", emoji: "💡", category: "Energiya", minutes: 3, xp: 20, sort_order: 3, published: true,
    summary: "Elektr energiyasi qayerdan keladi va uni qanday tejash mumkin?",
    body: "Elektrning katta qismi gaz va ko‘mir yoqib olinadi.\n\n• Xonadan chiqayotganda chiroqni o‘chir.\n• LED lampochka ishlat.\n• Zaryadlovchini rozetkadan sug‘urib qo‘y.",
    q: [
      ["Qaysi biri qayta tiklanadigan energiya manbai?", ["Ko‘mir", "Quyosh", "Neft", "Tabiiy gaz"], 1, "Quyosh energiyasi tugamaydi."],
      ["LED lampochka oddiy lampochkaga nisbatan qanday?", ["Ko‘proq tok sarflaydi", "Ancha kam tok sarflaydi", "Bir xil", "Faqat kunduzi ishlaydi"], 1, "LED 5–8 barobar tejamkor."],
      ["Zaryadlovchini ishlatmayotganda nima qilish kerak?", ["Rozetkada qoldirish", "Rozetkadan sug‘urish", "Suvga solish", "Farqi yo‘q"], 1, "Bo‘sh zaryadlovchi ham tok tortadi."],
    ],
  },
];

export function createPlatformDemo(DB: DB, UID: string) {
  const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const me = () => DB.profiles[0];
  let nid = 5000;
  let parentToken: string | null = null;
  const tg = { self: false, parents: 0 };

  DB.eco_lessons = LESSONS.map(({ q: _q, ...l }) => ({ ...l, created_at: ago(500) }));
  DB.eco_quiz_questions = LESSONS.flatMap((l) =>
    l.q.map(([question, options, correct, explain], i) => ({ id: l.id * 100 + i, lesson_id: l.id, question, options, correct, explain, sort_order: i + 1 }))
  );
  DB.eco_lesson_progress = [{ student_id: UID, lesson_id: 2, attempts: 1, best_score: 3, total: 3, passed_at: ago(30), xp_awarded: 20, last_attempt_at: ago(30) }];
  DB.notifications = [
    { id: 1, user_id: UID, kind: "approved", title: "✅ Challenge tasdiqlandi: Chiroqni o‘chir!", body: "+15 XP qo‘shildi. Barakalla!", link: "/challenges", read_at: null, created_at: ago(2) },
    { id: 2, user_id: UID, kind: "event", title: "📅 Yangi tadbir: Daraxt ekish kuni", body: "Maktab hovlisi", link: "/calendar", read_at: null, created_at: ago(20) },
    { id: 3, user_id: UID, kind: "lesson", title: "📖 Dars tugatildi: Suvni asraymiz", body: "+20 XP · 3/3 to‘g‘ri", link: "/lessons", read_at: ago(29), created_at: ago(30) },
  ];
  DB.notif_broadcasts = [];
  DB.data_requests = [
    { id: 1, user_id: "s-bekzod", user_label: "Bekzod Aliyev · 8-B · @bekzod_a", kind: "delete", note: "Boshqa maktabga o‘tdim", status: "pending", created_at: ago(5), handled_at: null },
  ];
  DB.client_errors = [
    { id: 1, day: new Date().toISOString().slice(0, 10), message: "TypeError: Cannot read properties of undefined (reading 'map')", stack: "TypeError: …\n    at Shop (shop/page.js:1:2345)", path: "/shop", ua: "Mozilla/5.0 (Linux; Android 13) Chrome/131", count: 3, first_at: ago(6), last_at: ago(1) },
  ];
  // Demo: barcha profillar rozilik bergan (localStorage "eco-demo-consent" = "0" bo'lsa — rozilik oynasi chiqadi)
  DB.profiles.forEach((p, i) => {
    p.privacy_accepted_at ??= ago(48 + i);
    p.parent_confirmed_at ??= i % 2 ? ago(40) : null;
  });
  try {
    if (localStorage.getItem("eco-demo-consent") === "0") me().privacy_accepted_at = null;
  } catch {
    /* e'tiborsiz */
  }

  const notify = (user: string, kind: string, title: string, body: string | null, link: string | null) =>
    DB.notifications.unshift({ id: nid++, user_id: user, kind, title, body, link, read_at: null, created_at: new Date().toISOString() });

  const report = (uid: string) => {
    const p = DB.profiles.find((x) => x.id === uid) ?? me();
    const days = [6, 5, 4, 3, 2, 1, 0].map((d) => {
      const x = new Date(Date.now() + 5 * 3600_000 - d * 86400_000);
      return { day: x.toISOString().slice(0, 10), minutes: [35, 0, 52, 80, 20, 64, 15][d] };
    });
    return {
      name: String(p.full_name ?? "").split(" ")[0], class_name: p.class_name, school: "Andijon shahar 21-maktab", points: p.points,
      week_xp: 55, challenges: 1, recycling_kg: 1.1, lessons: DB.eco_lesson_progress.filter((l) => l.student_id === uid && l.passed_at).length,
      volunteer_hours: 0, game_minutes: days.reduce((a, d) => a + d.minutes, 0), late_minutes: 12, days,
      parent_confirmed: !!p.parent_confirmed_at,
    };
  };

  const rpc: Record<string, (p: any) => any> = {
    notif_list: (p) => DB.notifications.filter((n) => n.user_id === UID).slice(0, p.p_limit ?? 30),
    notif_unread: () => DB.notifications.filter((n) => n.user_id === UID && !n.read_at).length,
    notif_read: (p) => {
      DB.notifications.forEach((n) => {
        if (n.user_id === UID && !n.read_at && (p.p_id == null || n.id === p.p_id)) n.read_at = new Date().toISOString();
      });
    },
    staff_broadcast: (p) => {
      const title = String(p.p_title ?? "").trim();
      if (title.length < 3) throw new Error("Sarlavha 3–120 belgi bo‘lsin");
      const scope = me().role === "teacher" ? "class" : p.p_scope;
      const cls = String((me().role === "teacher" ? me().class_name : p.p_class) ?? "").toUpperCase();
      const targets = DB.profiles.filter((x) => x.id !== UID && (scope !== "class" || String(x.class_name ?? "").toUpperCase() === cls));
      DB.notif_broadcasts.unshift({ id: nid++, scope, class_name: cls || null, title, recipients: targets.length, created_at: new Date().toISOString() });
      return targets.length;
    },
    tg_new_code: (p) => (p.p_kind === "parent" ? "P" : "S") + "A1B2C3D4E5F6",
    tg_status: () => [{ self_linked: tg.self, parents: tg.parents }],
    tg_unlink: (p) => {
      if (p.p_kind === "parent") tg.parents = 0;
      else tg.self = false;
    },
    lessons_list: () =>
      DB.eco_lessons.filter((l) => l.published).sort((a, b) => a.sort_order - b.sort_order).map((l) => {
        const pr = DB.eco_lesson_progress.find((x) => x.lesson_id === l.id && x.student_id === UID);
        return { ...l, questions: DB.eco_quiz_questions.filter((q) => q.lesson_id === l.id).length, attempts: pr?.attempts ?? 0, best_score: pr?.best_score ?? 0, passed: !!pr?.passed_at };
      }),
    lesson_get: (p) => {
      const l = DB.eco_lessons.find((x) => x.id === Number(p.p_id));
      if (!l) return null;
      const pr = DB.eco_lesson_progress.find((x) => x.lesson_id === l.id && x.student_id === UID);
      return {
        ...l, passed: !!pr?.passed_at, attempts: pr?.attempts ?? 0,
        questions: DB.eco_quiz_questions.filter((q) => q.lesson_id === l.id).sort((a, b) => a.sort_order - b.sort_order).map((q) => ({ id: q.id, question: q.question, options: q.options })),
      };
    },
    lesson_submit: (p) => {
      const l = DB.eco_lessons.find((x) => x.id === Number(p.p_id));
      if (!l) throw new Error("Dars topilmadi");
      const qs = DB.eco_quiz_questions.filter((q) => q.lesson_id === l.id).sort((a, b) => a.sort_order - b.sort_order);
      const ans: number[] = p.p_answers ?? [];
      if (ans.length !== qs.length) throw new Error("Barcha savollarga javob bering");
      let pr = DB.eco_lesson_progress.find((x) => x.lesson_id === l.id && x.student_id === UID);
      if (!pr) DB.eco_lesson_progress.push((pr = { student_id: UID, lesson_id: l.id, attempts: 0, best_score: 0, total: qs.length, passed_at: null, xp_awarded: 0, last_attempt_at: null }));
      if (pr.last_attempt_at && Date.now() - new Date(pr.last_attempt_at).getTime() < 20_000) throw new Error("Biroz kuting — keyingi urinish 20 soniyadan keyin");
      const score = qs.reduce((a, q, i) => a + (ans[i] === q.correct ? 1 : 0), 0);
      const passed = score * 100 >= qs.length * 80;
      let xp = 0;
      const firstPass = passed && !pr.passed_at;
      if (firstPass) {
        xp = Math.max(1, Math.round(l.xp * (pr.attempts === 0 ? 1 : pr.attempts === 1 ? 0.75 : 0.5)));
        me().points += xp;
        pr.passed_at = new Date().toISOString();
        pr.xp_awarded += xp;
        notify(UID, "lesson", `📖 Dars tugatildi: ${l.title}`, `+${xp} XP · ${score}/${qs.length} to‘g‘ri`, "/lessons");
      }
      const reveal = passed || (!!pr.passed_at && !firstPass);
      pr.attempts += 1;
      pr.best_score = Math.max(pr.best_score, score);
      pr.last_attempt_at = new Date().toISOString();
      return {
        score, total: qs.length, passed, xp, first_pass: firstPass,
        results: qs.map((q, i) => (reveal ? { id: q.id, ok: ans[i] === q.correct, right: q.correct, explain: q.explain } : { id: q.id, ok: ans[i] === q.correct })),
      };
    },
    accept_privacy: (p) => {
      me().privacy_accepted_at = new Date().toISOString();
      me().parent_ack = !!p.p_parent;
      try {
        localStorage.removeItem("eco-demo-consent");
      } catch {
        /* e'tiborsiz */
      }
    },
    my_privacy: () => [{ privacy_accepted_at: me().privacy_accepted_at, parent_ack: !!me().parent_ack, parent_confirmed_at: me().parent_confirmed_at ?? null, has_parent_link: !!parentToken }],
    parent_link_token: () => (parentToken = Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("")),
    parent_link_revoke: () => {
      parentToken = null;
      tg.parents = 0;
    },
    parent_report: (p) => (/^[0-9a-f]{32}$/.test(p.p_token ?? "") && (p.p_token === parentToken || p.p_token === "d".repeat(32)) ? report(UID) : null),
    parent_confirm: (p) => {
      if (!/^[0-9a-f]{32}$/.test(p.p_token ?? "")) return false;
      me().parent_confirmed_at ??= new Date().toISOString();
      return true;
    },
    my_data_export: () => ({
      exported_at: new Date().toISOString(),
      profile: { ...me() },
      challenge_submissions: DB.challenge_submissions.filter((x) => x.student_id === UID),
      lessons: DB.eco_lesson_progress.filter((x) => x.student_id === UID),
      notifications: DB.notifications.filter((x) => x.user_id === UID),
    }),
    request_data_change: (p) => {
      if (DB.data_requests.some((r) => r.user_id === UID && r.status === "pending" && r.kind === p.p_kind)) throw new Error("So‘rovingiz allaqachon ko‘rib chiqilmoqda");
      DB.data_requests.unshift({ id: nid++, user_id: UID, user_label: `${me().full_name} · ${me().class_name}`, kind: p.p_kind, note: p.p_note || null, status: "pending", created_at: new Date().toISOString(), handled_at: null });
    },
    owner_delete_user: (p) => {
      if (p.p_user === UID) throw new Error("Bosh adminni o‘chirib bo‘lmaydi");
      DB.profiles = DB.profiles.filter((x) => x.id !== p.p_user);
      DB.data_requests.forEach((r) => {
        if (r.user_id === p.p_user && r.status === "pending") Object.assign(r, { status: "done", handled_at: new Date().toISOString(), user_id: null });
      });
    },
    teacher_overview: (p) => {
      const cls = String((me().role === "teacher" ? me().class_name : p.p_class) ?? "").toUpperCase();
      const classes = ["7-A", "7-V", "8-B", "9-A", "10-A", "11-B"];
      if (!cls) return { school_id: 1, class_name: null, classes, students: [] };
      const list = DB.profiles.filter((x) => String(x.class_name ?? "").toUpperCase() === cls && ["student", "volunteer"].includes(x.role));
      return {
        school_id: 1, school: "Andijon shahar 21-maktab", class_name: cls, classes: me().role === "teacher" ? [] : classes, pending: 1,
        students: list.map((x, i) => ({
          id: x.id, full_name: x.full_name, role: x.role, points: x.points, week_xp: [45, 0, 120, 15][i % 4], challenges_week: i % 3, lessons: (i + 1) % 4,
          recycling_kg: [3.5, 0, 1.2, 6][i % 4], game_minutes_week: [140, 30, 720, 60][i % 4], late_minutes_week: [0, 0, 95, 5][i % 4],
          last_seen: ago(i * 7 + 1), privacy_ok: true, parent_ok: i % 2 === 0,
        })),
      };
    },
    school_league: () => [
      { school_id: 1, name: "Andijon shahar 21-maktab", students: 6, active: 5, xp: 1645, score: 164.5, recycling_kg: 33.5, lessons: 7, is_mine: true },
      { school_id: 2, name: "Asaka tumani 7-maktab", students: 14, active: 9, xp: 1890, score: 135, recycling_kg: 21, lessons: 12, is_mine: false },
      { school_id: 3, name: "Xonobod 3-maktab", students: 4, active: 1, xp: 90, score: 9, recycling_kg: 0, lessons: 1, is_mine: false },
    ],
    log_client_error: () => null,
  };
  return rpc;
}
