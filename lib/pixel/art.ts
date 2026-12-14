/**
 * PIXEL OLAMI — 16-bit grafika. Hammasi kod bilan chiziladi (tashqi rasm yo'q),
 * bir marta offscreen canvas'ga "pishiriladi" va keshlanadi.
 * Plitka o'lchami — 16×16, qahramon — 16×24.
 */

export const T = 16;

export const SKIN = ["#f6d3b3", "#e9b98f", "#d39a6a", "#a8693f", "#7a4a2a", "#fbe2cf", "#f0c7a0", "#c98a5c", "#8e5634", "#5c3620"];
export const HAIR = ["#2b1d14", "#5a3a22", "#8b5a2b", "#d9a441", "#1c1c1c", "#a33b20", "#6b6b6b", "#f1e2b0"];
export const SHIRT = ["#2f8f4e", "#2d6fc4", "#c8402a", "#e0a92e", "#7d4fb5", "#e9e4d8", "#1f2a44", "#e46aa0"];
export const PANTS = ["#2a3550", "#4a3b2a", "#3b3b3b", "#5b6e8a", "#6a2f2f", "#2f5a3a"];
export const ROOF: Record<string, [string, string]> = {
  red: ["#c8402a", "#9c2f1e"],
  blue: ["#2d6fc4", "#1f4f91"],
  green: ["#2f8f4e", "#1f6636"],
  purple: ["#7d4fb5", "#5a3787"],
};
export const WALL: Record<string, [string, string]> = {
  cream: ["#efe3c6", "#d8c9a3"],
  mint: ["#cdebd6", "#a9d4b6"],
  sky: ["#d3e5f5", "#adc8e2"],
  rose: ["#f3d6d8", "#ddb2b6"],
};
export const HAIR_STYLES = ["Qisqa", "Uzun", "Jingalak", "Kokil", "Kepka", "Ro'mol", "Tikka", "Yon taralgan", "Ikki o'rim", "Tugun", "Afro", "Kalta"];

// ─────────────── GARDEROB ───────────────
// price — pullik (o'yin tangasi bilan Eko-bozordan olinadi); key — serverdagi nomi
export type WearItem = { i: number; name: string; price?: number; key?: string };
export const TOPS: WearItem[] = [
  { i: 0, name: "Futbolka" },
  { i: 1, name: "Ko'ylak" },
  { i: 2, name: "Sviter" },
  { i: 3, name: "Xudi" },
  { i: 4, name: "Kurtka" },
  { i: 5, name: "Maktab formasi" },
  { i: 6, name: "Chopon", price: 60, key: "w_top6" },
  { i: 7, name: "Sport formasi", price: 45, key: "w_top7" },
];
export const BOTTOMS: WearItem[] = [
  { i: 0, name: "Shim" },
  { i: 1, name: "Jinsi" },
  { i: 2, name: "Shorti" },
  { i: 3, name: "Yubka" },
  { i: 4, name: "Sport shim" },
];
export const SHOES: WearItem[] = [
  { i: 0, name: "Krossovka" },
  { i: 1, name: "Tufli" },
  { i: 2, name: "Etik", price: 35, key: "w_shoes2" },
];
export const HATS: WearItem[] = [
  { i: 0, name: "Yo'q" },
  { i: 1, name: "Qalpoq" },
  { i: 2, name: "Shlyapa", price: 40, key: "w_hat2" },
  { i: 3, name: "Kepka" },
];
export const ACCESSORIES: { key: string; name: string; price?: number; wkey?: string }[] = [
  { key: "kozoynak", name: "Ko'zoynak" },
  { key: "sepkil", name: "Sepkil" },
  { key: "soat", name: "Qo'l soati" },
  { key: "sharf", name: "Sharf" },
  { key: "moylov", name: "Mo'ylov" },
  { key: "soqol", name: "Soqol" },
  { key: "quyosh", name: "Quyosh ko'zoynagi", price: 40, wkey: "w_quyosh" },
  { key: "quloqchin", name: "Quloqchin", price: 50, wkey: "w_quloqchin" },
  { key: "ryukzak", name: "Ryukzak", price: 30, wkey: "w_ryukzak" },
];
export const PALETTE = ["#f2efe6", "#1f2a44", "#2d6fc4", "#5ab8e6", "#2f8f4e", "#7fd65a", "#e0a92e", "#ff9a5a", "#c8402a", "#e46aa0", "#7d4fb5", "#3b3b3b", "#8a5a2f", "#6b6b6b"];

export type Avatar = {
  base?: number; skin?: number | string; hair?: number | string; shirt?: number; pants?: number;
  top?: number; topC?: string; top2C?: string; bottom?: number; bottomC?: string; shoes?: number; shoesC?: string;
  hat?: number; hatC?: string; acc?: string[];
};
export type Dir = 0 | 1 | 2 | 3; // pastga, yuqoriga, chapga, o'ngga

const cache = new Map<string, HTMLCanvasElement>();

function mk(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  return [c, x] as const;
}

function outlinePass(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Tanlab chiziladigan kontur: har bir chegara pikseli qo'shni rangning to'q varianti
  const d = ctx.getImageData(0, 0, w, h), s = d.data, o = new Uint8ClampedArray(s);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (s[i + 3] > 60) continue;
      let j = -1;
      if (y > 0 && s[i - w * 4 + 3] >= 200) j = i - w * 4;
      else if (y < h - 1 && s[i + w * 4 + 3] >= 200) j = i + w * 4;
      else if (x > 0 && s[i - 4 + 3] >= 200) j = i - 4;
      else if (x < w - 1 && s[i + 4 + 3] >= 200) j = i + 4;
      if (j < 0) continue;
      o[i] = s[j] * 0.28 + 14;
      o[i + 1] = s[j + 1] * 0.28 + 12;
      o[i + 2] = s[j + 2] * 0.32 + 22;
      o[i + 3] = 255;
    }
  ctx.putImageData(new ImageData(o, w, h), 0, 0);
}

function baked(key: string, w: number, h: number, draw: (p: (x: number, y: number, w?: number, h?: number, c?: string) => void, ctx: CanvasRenderingContext2D) => void, outline = false) {
  const hit = cache.get(key);
  if (hit) return hit;
  const [c, ctx] = mk(w, h);
  let col = "#000";
  const p = (x: number, y: number, ww = 1, hh = 1, cc?: string) => {
    if (cc) col = cc;
    ctx.fillStyle = col;
    ctx.fillRect(x, y, ww, hh);
  };
  draw(p, ctx);
  if (outline) outlinePass(ctx, w, h);
  cache.set(key, c);
  return c;
}

// Deterministik tasodif (har plitka bir xil ko'rinsin)
export function hash(a: number, b: number, s = 0) {
  let h = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ─────────────── PLITKALAR ───────────────
export const GRASS = ["#6fbf4a", "#5fae3e", "#86d05a", "#4f9a35", "#9ad96a"];

export function grass(v: number) {
  return baked(`grass${v}`, T, T, (p) => {
    p(0, 0, T, T, GRASS[0]);
    // yumshoq dog'lar
    if (v % 3 === 0) p(2 + (v % 5), 3 + (v % 4), 6, 4, "#74c44e");
    if (v % 4 === 1) p(8, 9, 5, 4, "#69b845");
    // o't tolalari
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(hash(v, i, 1) * 15), y = 1 + Math.floor(hash(v, i, 2) * 14);
      p(x, y, 1, 2, GRASS[1]);
      p(x + 1, y - 1, 1, 2, GRASS[3]);
      p(x, y - 1, 1, 1, GRASS[2]);
    }
    for (let i = 0; i < 4; i++) p(Math.floor(hash(v, i, 4) * 16), Math.floor(hash(v, i, 5) * 16), 1, 1, GRASS[4]);
    if (v === 5) {
      // beda (klever)
      p(10, 5, 2, 1, "#4f9a35");
      p(9, 6, 4, 1, "#58a83c");
      p(10, 7, 2, 1, "#4f9a35");
    }
  });
}

export function flowersTile(v: number) {
  return baked(`flowers${v}`, T, T, (p, ctx) => {
    ctx.drawImage(grass(v), 0, 0);
    const cols = [["#f7e26b", "#e0a92e"], ["#f08bb4", "#c9558a"], ["#ffffff", "#c8d4e8"], ["#9fc2ff", "#5f86d6"], ["#ff9a5a", "#d8622a"]];
    for (let i = 0; i < 3; i++) {
      const x = 2 + Math.floor(hash(v, i, 5) * 11), y = 3 + Math.floor(hash(v, i, 6) * 10);
      const [c1, c2] = cols[(v + i) % cols.length];
      p(x, y + 2, 1, 3, "#3f8a2e");
      p(x + 1, y + 3, 1, 1, "#58b45a");
      p(x - 1, y, 3, 1, c1);
      p(x, y - 1, 1, 3, c1);
      p(x + 1, y + 1, 1, 1, c2);
      p(x, y, 1, 1, "#ffe9a0");
    }
  });
}

export function pathTile(v: number) {
  return baked(`path${v}`, T, T, (p) => {
    p(0, 0, T, T, "#d9b77c");
    for (let i = 0; i < 14; i++) p(Math.floor(hash(v, i, 3) * 16), Math.floor(hash(v, i, 4) * 16), 1, 1, i % 2 ? "#c9a46a" : "#e5c995");
    for (let i = 0; i < 3; i++) {
      const x = 1 + Math.floor(hash(v, i, 8) * 13), y = 1 + Math.floor(hash(v, i, 9) * 13);
      p(x, y, 2, 2, "#b9a07a");
      p(x, y, 1, 1, "#e8dcc4");
      p(x + 1, y + 1, 1, 1, "#8f7a5a");
    }
  });
}

export function stoneTile(v: number) {
  return baked(`stone${v}`, T, T, (p) => {
    p(0, 0, T, T, "#d6cfbe");
    const bricks: [number, number, number, number][] = v % 2 ? [[0, 0, 5, 7], [5, 0, 11, 7], [0, 8, 9, 7], [9, 8, 7, 7]] : [[0, 0, 10, 7], [10, 0, 6, 7], [0, 8, 4, 7], [4, 8, 12, 7]];
    for (const [x, y, w, h] of bricks) {
      p(x, y, w, h, (x + y + v) % 3 ? "#d6cfbe" : "#dcd5c5");
      p(x, y, w, 1, "#ebe6da");
      p(x, y, 1, h, "#e4dfd2");
      p(x, y + h, w, 1, "#a99f8b");
      p(x + w - 1, y, 1, h, "#bdb4a1");
    }
    if (v % 3 === 0) p(3 + v, 4, 2, 1, "#b8ae98");
  });
}

export function waterTile(frame: number) {
  return baked(`water${frame}`, T, T, (p) => {
    p(0, 0, T, T, "#3e8fd8");
    p(0, 8, T, 8, "#3a86cf");
    const o = frame * 4;
    p((2 + o) % 16, 3, 4, 1, "#78c0f2");
    p((3 + o) % 16, 4, 2, 1, "#5aa6e8");
    p((10 + o) % 16, 9, 3, 1, "#78c0f2");
    p((6 + o) % 16, 13, 4, 1, "#5aa6e8");
    if (frame % 2 === 0) p((12 + o) % 16, 2, 1, 1, "#e4f6ff");
  });
}

export function bridgeTile() {
  return baked("bridge", T, T, (p) => {
    p(0, 0, T, T, "#b07a44");
    for (let y = 0; y < 16; y += 4) {
      p(0, y, T, 1, "#d09a5e");
      p(0, y + 3, T, 1, "#7d5230");
    }
    p(3, 1, 1, 1, "#6d4524");
    p(12, 9, 1, 1, "#6d4524");
    p(7, 5, 1, 1, "#6d4524");
    p(0, 0, T, 1, "#5c3a1e");
    p(0, 15, T, 1, "#5c3a1e");
  });
}

export function soilTile(wet: boolean) {
  return baked(`soil${wet}`, T, T, (p) => {
    const a = wet ? "#5e3a22" : "#8f5d36", b = wet ? "#47291a" : "#734726", c = wet ? "#77502f" : "#a8754a";
    p(0, 0, T, T, a);
    for (let y = 1; y < 16; y += 5) {
      p(1, y, 14, 2, b);
      p(1, y + 2, 14, 1, c);
    }
    p(0, 0, T, 1, c);
    p(0, 0, 1, T, c);
    p(15, 0, 1, T, b);
    p(0, 15, T, 1, b);
    if (wet) {
      p(4, 5, 1, 1, "#9ec3e6");
      p(11, 12, 1, 1, "#9ec3e6");
      p(8, 2, 1, 1, "#9ec3e6");
    }
  });
}

export function sandEdge() {
  return baked("sandedge", T, 4, (p) => {
    p(0, 0, T, 4, "#e6d39b");
    p(0, 3, T, 1, "#cbb57a");
  });
}

// ─────────────── O'SIMLIKLAR, BUYUMLAR ───────────────
export function tree(kind: "oak" | "fruit" | "pine", v = 0) {
  return baked(`tree${kind}${v}`, 32, 40, (p) => {
    p(7, 35, 18, 3, "rgba(0,0,0,.2)");
    p(9, 37, 14, 2, "rgba(0,0,0,.12)");
    // tana
    p(13, 25, 6, 12, "#7a4a2a");
    p(13, 25, 2, 12, "#9a6236");
    p(17, 25, 2, 12, "#5c351c");
    p(11, 35, 3, 2, "#6d4224");
    p(18, 35, 3, 2, "#5c351c");
    p(15, 29, 1, 2, "#4a2a14");
    if (kind === "pine") {
      const g = ["#2b7a40", "#236a36", "#3f9450", "#1a522a"];
      for (let i = 0; i < 4; i++) {
        const w = 8 + i * 6, y = 1 + i * 6;
        p(16 - w / 2, y + 2, w, 7, g[0]);
        p(16 - w / 2 + 1, y + 1, w - 2, 1, g[0]);
        p(16 - w / 2, y + 2, Math.ceil(w / 3), 4, g[2]);
        p(16 - w / 2, y + 7, w, 2, g[3]);
        p(16 + w / 2 - 3, y + 3, 3, 4, g[1]);
      }
      return;
    }
    const D = "#2c7a38", M = "#3f9a47", L = "#5cb85a", H = "#86d36c";
    // tashqi qatlam
    p(5, 9, 22, 16, D);
    p(3, 13, 26, 9, D);
    p(8, 4, 16, 6, D);
    p(11, 2, 10, 3, D);
    // o'rta
    p(6, 7, 19, 15, M);
    p(4, 12, 23, 8, M);
    p(10, 3, 12, 5, M);
    // yorug' tomon (yuqori-chap)
    p(8, 5, 9, 5, L);
    p(5, 11, 8, 6, L);
    p(16, 8, 7, 4, L);
    p(10, 4, 4, 2, H);
    p(6, 12, 3, 2, H);
    p(17, 9, 3, 1, H);
    // pastki soya
    p(4, 20, 24, 3, D);
    p(7, 23, 18, 2, "#246b30");
    // barg teshiklari
    p(21, 15, 2, 2, D);
    p(12, 17, 2, 1, D);
    if (kind === "fruit") {
      const f = v % 2 ? ["#f0b43a", "#c98a1c"] : ["#e2412f", "#a82a1c"];
      for (const [x, y] of [[8, 12], [20, 10], [14, 16], [24, 17], [6, 18], [17, 5], [11, 8]]) {
        p(x, y, 2, 2, f[0]);
        p(x + 1, y + 1, 1, 1, f[1]);
        p(x, y, 1, 1, "#fff2d0");
      }
    }
  }, true);
}

export function bush(v = 0) {
  return baked(`bush${v}`, T, T, (p) => {
    p(2, 13, 12, 2, "rgba(0,0,0,.18)");
    p(2, 6, 12, 8, "#2f8a3e");
    p(3, 4, 10, 4, "#3f9a47");
    p(1, 8, 14, 4, "#3f9a47");
    p(4, 4, 4, 3, "#5cb85a");
    p(3, 8, 3, 2, "#5cb85a");
    p(5, 5, 1, 1, "#86d36c");
    p(2, 11, 12, 2, "#2a7a36");
    if (v % 2) {
      p(5, 7, 1, 1, "#f08bb4");
      p(10, 9, 1, 1, "#f08bb4");
      p(8, 5, 1, 1, "#ffffff");
    } else if (v % 3 === 0) {
      p(6, 8, 1, 1, "#4f6fd8");
      p(10, 6, 1, 1, "#4f6fd8");
    }
  }, true);
}

export function rock() {
  return baked("rock", T, T, (p) => {
    p(3, 13, 11, 2, "rgba(0,0,0,.18)");
    p(3, 7, 10, 7, "#959ca3");
    p(5, 5, 7, 3, "#959ca3");
    p(5, 6, 4, 2, "#c5cbcf");
    p(4, 8, 2, 2, "#b0b7bc");
    p(3, 12, 10, 2, "#6f767c");
    p(10, 7, 2, 4, "#7d848a");
    p(7, 10, 1, 1, "#6f767c");
  }, true);
}

export function fence(horizontal = true) {
  return baked(`fence${horizontal}`, T, T, (p) => {
    if (horizontal) {
      p(0, 7, T, 2, "#b07a42");
      p(0, 11, T, 2, "#b07a42");
      p(2, 5, 3, 10, "#8a5a2f");
      p(11, 5, 3, 10, "#8a5a2f");
    } else {
      p(6, 0, 3, T, "#8a5a2f");
    }
  }, true);
}

export function placeable(item: string) {
  return baked(`pl_${item}`, T, 24, (p) => {
    switch (item) {
      case "skameyka":
        p(1, 20, 14, 2, "rgba(0,0,0,.18)");
        p(1, 12, 14, 3, "#a8743f");
        p(1, 16, 14, 2, "#a8743f");
        p(1, 12, 14, 1, "#c48e55");
        p(2, 18, 2, 4, "#5c351c");
        p(12, 18, 2, 4, "#5c351c");
        break;
      case "chiroq":
        p(5, 21, 6, 2, "rgba(0,0,0,.18)");
        p(7, 4, 2, 18, "#3b3b3b");
        p(5, 1, 6, 5, "#3b3b3b");
        p(6, 2, 4, 3, "#ffe08a");
        p(5, 20, 6, 2, "#3b3b3b");
        break;
      case "ahlat_paqir":
        p(3, 21, 10, 2, "rgba(0,0,0,.18)");
        p(3, 11, 10, 11, "#2f8f4e");
        p(2, 9, 12, 3, "#1f6636");
        p(6, 14, 4, 4, "#e9e4d8");
        p(7, 15, 2, 2, "#2f8f4e");
        break;
      case "qush_uychasi":
        p(7, 10, 2, 13, "#7a4a2a");
        p(3, 3, 10, 8, "#c48e55");
        p(2, 1, 12, 3, "#c8402a");
        p(7, 6, 2, 2, "#3b2412");
        break;
      case "gul_tuvak":
        p(4, 21, 8, 2, "rgba(0,0,0,.18)");
        p(4, 16, 8, 6, "#c46a3a");
        p(3, 15, 10, 2, "#a8552b");
        p(5, 10, 6, 6, "#3f9a47");
        p(4, 9, 2, 2, "#f08bb4");
        p(9, 8, 2, 2, "#f7e26b");
        p(7, 11, 2, 2, "#ffffff");
        break;
      case "nihol":
        p(5, 21, 6, 2, "rgba(0,0,0,.18)");
        p(7, 12, 2, 10, "#7a4a2a");
        p(4, 8, 8, 6, "#58b45a");
        p(6, 6, 4, 3, "#58b45a");
        p(4, 12, 8, 2, "#3f9a47");
        break;
      case "sign":
        p(7, 14, 2, 9, "#7a4a2a");
        p(1, 8, 14, 8, "#c48e55");
        p(1, 8, 14, 1, "#e0b27a");
        p(1, 15, 14, 1, "#8a5a2f");
        break;
      case "bin":
        p(3, 21, 10, 2, "rgba(0,0,0,.2)");
        p(3, 10, 10, 12, "#2d6fc4");
        p(2, 8, 12, 3, "#1f4f91");
        p(5, 13, 6, 1, "#e9e4d8");
        p(5, 16, 6, 1, "#e9e4d8");
        break;
    }
  }, true);
}

export function trash(v: number) {
  return baked(`trash${v % 3}`, T, T, (p) => {
    if (v % 3 === 0) {
      p(5, 9, 6, 4, "#d9e6ee");
      p(6, 8, 4, 1, "#2d6fc4");
    } else if (v % 3 === 1) {
      p(4, 10, 8, 3, "#e9e4d8");
      p(5, 9, 3, 1, "#cfc8b8");
    } else {
      p(6, 8, 3, 6, "#6aa37a");
      p(6, 7, 3, 1, "#3f6e4c");
    }
  });
}

// Ekinlar: 0 urug', 1 nihol, 2 o'smoqda, 3 tayyor
export function crop(kind: string, stage: number, golden = false) {
  return baked(`crop${kind}${stage}${golden}`, T, T, (p) => {
    const leaf = golden ? "#e7c64a" : "#3f9a47", leaf2 = golden ? "#f5dc7a" : "#58b45a";
    if (stage === 0) {
      p(4, 9, 2, 1, "#4b2d1a");
      p(10, 7, 2, 1, "#4b2d1a");
      p(7, 11, 2, 1, "#4b2d1a");
      return;
    }
    if (stage === 1) {
      p(7, 8, 2, 4, leaf);
      p(5, 7, 2, 2, leaf2);
      p(9, 7, 2, 2, leaf2);
      return;
    }
    if (kind === "sabzi") {
      p(5, 3, 2, 7, leaf);
      p(8, 2, 2, 8, leaf2);
      p(11, 4, 2, 6, leaf);
      if (stage === 3) {
        p(6, 10, 5, 3, golden ? "#f5c542" : "#ec7a2a");
        p(7, 13, 3, 1, golden ? "#f5c542" : "#ec7a2a");
      }
    } else if (kind === "qulupnay") {
      p(3, 6, 10, 6, leaf);
      p(5, 4, 6, 3, leaf2);
      if (stage === 3) {
        for (const [x, y] of [[4, 10], [10, 9], [7, 12]]) {
          p(x, y, 3, 3, golden ? "#f5c542" : "#d8392b");
          p(x + 1, y, 1, 1, "#fff2b0");
        }
      }
    } else {
      p(2, 7, 12, 3, leaf);
      p(4, 5, 4, 3, leaf2);
      if (stage === 3) {
        p(4, 8, 8, 6, golden ? "#f5c542" : "#e8892c");
        p(6, 8, 1, 6, golden ? "#d9a92a" : "#c9701c");
        p(9, 8, 1, 6, golden ? "#d9a92a" : "#c9701c");
        p(7, 6, 2, 2, "#5c351c");
      }
    }
    if (golden) {
      p(2, 2, 1, 1, "#fff6c8");
      p(13, 5, 1, 1, "#fff6c8");
    }
  }, stage > 0);
}

// Uy (3×3 plitka)
export function house(roof = "red", wall = "cream", night = false) {
  return baked(`house${roof}${wall}${night}`, 48, 56, (p) => {
    const [r1, r2] = ROOF[roof] ?? ROOF.red, [w1, w2] = WALL[wall] ?? WALL.cream;
    const rL = shade(r1, 1.22), rD = shade(r2, 0.8);
    p(3, 52, 44, 3, "rgba(0,0,0,.22)");
    // devor: taxtalar
    p(5, 26, 38, 26, w1);
    for (let y = 29; y < 51; y += 4) p(5, y, 38, 1, w2);
    p(5, 26, 38, 2, shade(w2, 0.85));
    p(5, 26, 2, 26, w2);
    p(41, 26, 2, 26, shade(w2, 0.9));
    // poydevor toshlari
    p(4, 50, 40, 3, "#9aa1a6");
    for (let x = 4; x < 44; x += 6) {
      p(x, 50, 5, 1, "#c5cbcf");
      p(x + 5, 50, 1, 3, "#767d82");
    }
    // mo'ri
    p(32, 4, 7, 14, "#9a5a4a");
    for (let y = 6; y < 18; y += 3) p(32, y, 7, 1, "#7a4438");
    p(31, 2, 9, 3, "#6d3c30");
    p(32, 2, 7, 1, "#8a5244");
    // tom: cherepitsa qatorlari
    for (let i = 0; i < 12; i++) {
      const y = 25 - i * 2, x = 2 + i, w = 44 - i * 2;
      p(x, y, w, 2, i % 2 ? r1 : r2);
      p(x, y, w, 1, i % 2 ? rL : r1);
      for (let sx = x + (i % 2 ? 2 : 5); sx < x + w - 1; sx += 6) p(sx, y, 1, 2, rD);
    }
    p(0, 24, 48, 3, r2);
    p(0, 24, 48, 1, rL);
    p(0, 26, 48, 1, rD);
    p(14, 3, 20, 1, rL);
    // eshik + ramka + zinapoya
    p(18, 36, 12, 15, "#5c351c");
    p(19, 37, 10, 14, "#9a6233");
    p(19, 37, 10, 1, "#b8783e");
    p(23, 37, 1, 14, "#7a4a2a");
    p(20, 40, 2, 4, "#b8783e");
    p(25, 40, 2, 4, "#b8783e");
    p(27, 45, 1, 2, "#f5c542");
    p(16, 51, 16, 2, "#b8b09e");
    p(16, 51, 16, 1, "#d3ccbb");
    // derazalar + gul qutilari
    const win = night ? "#ffd970" : "#9fd0f0", win2 = night ? "#ffc040" : "#7ab8e2";
    for (const x of [8, 32]) {
      p(x - 1, 32, 10, 10, "#5c351c");
      p(x, 33, 8, 8, win);
      p(x, 37, 8, 4, win2);
      p(x + 3, 33, 2, 8, "#7a4a2a");
      p(x, 36, 8, 1, "#7a4a2a");
      if (!night) {
        p(x + 1, 34, 2, 1, "#e6f5ff");
        p(x + 1, 35, 1, 1, "#e6f5ff");
      }
      p(x - 2, 42, 12, 3, "#8a5a2f");
      p(x - 2, 42, 12, 1, "#a8743f");
      p(x - 1, 40, 2, 2, "#3f9a47");
      p(x + 3, 40, 2, 2, "#3f9a47");
      p(x + 7, 40, 2, 2, "#3f9a47");
      p(x - 1, 40, 1, 1, "#f08bb4");
      p(x + 4, 40, 1, 1, "#f7e26b");
      p(x + 8, 40, 1, 1, "#f08bb4");
    }
  }, true);
}

export function portal(frame: number) {
  return baked(`portal${frame}`, 32, 40, (p) => {
    p(4, 36, 24, 3, "rgba(0,0,0,.2)");
    p(3, 6, 4, 32, "#8a8f99");
    p(25, 6, 4, 32, "#8a8f99");
    p(3, 2, 26, 5, "#8a8f99");
    p(4, 3, 24, 1, "#b8bec8");
    const c = ["#7fd6c4", "#5ab8e6", "#a68be6", "#7fd65a"];
    for (let i = 0; i < 6; i++) {
      p(7, 7 + i * 5, 18, 5, c[(i + frame) % 4]);
    }
    p(10, 10, 2, 2, "#ffffff");
    p(19, 22 - frame * 2, 2, 2, "#ffffff");
    p(14, 30 - frame * 3, 1, 1, "#ffffff");
  }, true);
}

export function pedestal() {
  return baked("pedestal", 28, 14, (p) => {
    p(1, 11, 26, 3, "rgba(0,0,0,.2)");
    p(2, 2, 24, 10, "#b8b09e");
    p(0, 0, 28, 3, "#d3ccbb");
    p(2, 10, 24, 2, "#8f887a");
    p(8, 5, 12, 3, "#e0a92e");
  }, true);
}

export function fountain(frame: number) {
  return baked(`fountain${frame}`, 48, 48, (p) => {
    p(2, 40, 44, 5, "rgba(0,0,0,.18)");
    p(2, 16, 44, 26, "#b8b09e");
    p(2, 16, 44, 2, "#e4dfd2");
    p(2, 38, 44, 4, "#8f887a");
    for (let x = 6; x < 44; x += 8) p(x, 40, 1, 2, "#767064");
    p(5, 19, 38, 20, "#3f8fd6");
    p(5, 19, 38, 2, "#2f74b8");
    p(20, 8, 8, 16, "#d3ccbb");
    p(16, 6, 16, 3, "#d3ccbb");
    for (let i = 0; i < 4; i++) {
      const y = 2 + ((i * 3 + frame * 2) % 10);
      p(18 + i * 4, y, 2, 2, "#bfe4fb");
    }
    p(9 + frame * 6, 26, 4, 1, "#7fc3f0");
    p(30 - frame * 4, 33, 5, 1, "#7fc3f0");
  }, true);
}

// Katta binolar (maktab maydoni)
export function building(kind: "school" | "greenhouse" | "police" | "jail" | "market" | "board", night = false) {
  const size: Record<string, [number, number]> = {
    school: [160, 96], greenhouse: [96, 72], police: [80, 72], jail: [64, 56], market: [48, 40], board: [32, 32],
  };
  const [w, h] = size[kind];
  return baked(`bld${kind}${night}`, w, h, (p) => {
    const win = night ? "#ffd970" : "#9fd0f0";
    p(3, h - 4, w - 6, 4, "rgba(0,0,0,.2)");
    if (kind === "school") {
      p(6, 30, w - 12, h - 34, "#efe3c6");
      p(6, 30, w - 12, 3, "#d8c9a3");
      for (let i = 0; i < 10; i++) p(2 + i, 29 - i * 3, w - 4 - i * 2, 3, i % 2 ? "#c8402a" : "#9c2f1e");
      p(w / 2 - 14, 4, 28, 26, "#efe3c6");
      p(w / 2 - 16, 1, 32, 5, "#9c2f1e");
      p(w / 2 - 6, 10, 12, 12, "#ffffff");
      p(w / 2 - 1, 12, 2, 6, "#3b3b3b");
      p(w / 2 - 1, 16, 5, 2, "#3b3b3b");
      for (let i = 0; i < 6; i++) {
        const x = 14 + i * 24 + (i >= 3 ? 8 : 0);
        p(x, 44, 12, 14, "#7a4a2a");
        p(x + 1, 45, 10, 12, win);
        p(x + 1, 50, 10, 1, "#7a4a2a");
        p(x, 66, 12, 12, "#7a4a2a");
        p(x + 1, 67, 10, 10, win);
      }
      p(w / 2 - 10, h - 30, 20, 26, "#7a4a2a");
      p(w / 2 - 9, h - 29, 9, 25, "#9a6233");
      p(w / 2 + 1, h - 29, 8, 25, "#9a6233");
      p(w / 2 - 22, h - 34, 44, 3, "#2f8f4e");
      p(w / 2 - 20, h - 33, 40, 1, "#58b45a");
    } else if (kind === "greenhouse") {
      p(6, 20, w - 12, h - 24, "#cfe9e6");
      for (let i = 0; i < 8; i++) p(4 + i, 19 - i * 2, w - 8 - i * 2, 2, i % 2 ? "#d9f1ee" : "#bfe1dc");
      for (let x = 6; x < w - 6; x += 14) p(x, 6, 2, h - 10, "#6aa37a");
      p(6, 40, w - 12, 2, "#6aa37a");
      for (let x = 10; x < w - 12; x += 8) {
        p(x, 46, 5, 6, "#3f9a47");
        p(x + 1, 44, 3, 2, x % 16 ? "#f08bb4" : "#f7e26b");
      }
      p(w / 2 - 7, h - 22, 14, 18, "#a9d4cf");
      p(w / 2 - 1, h - 22, 2, 18, "#6aa37a");
    } else if (kind === "police") {
      p(4, 22, w - 8, h - 26, "#d3e5f5");
      p(2, 16, w - 4, 8, "#1f4f91");
      p(2, 16, w - 4, 2, "#2d6fc4");
      p(w / 2 - 14, 18, 28, 5, "#ffffff");
      p(w / 2 - 12, 19, 24, 3, "#1f4f91");
      p(w / 2 - 3, 4, 6, 12, "#1f2a44");
      p(w / 2 - 3, 2, 6, 4, night ? "#ff5a5a" : "#5a8af0");
      for (const x of [10, w - 22]) {
        p(x, 32, 12, 12, "#1f2a44");
        p(x + 1, 33, 10, 10, win);
      }
      p(w / 2 - 7, h - 26, 14, 22, "#1f2a44");
      p(w / 2 - 6, h - 25, 12, 21, "#2d6fc4");
    } else if (kind === "jail") {
      p(2, 8, w - 4, h - 12, "#9aa1a6");
      p(2, 8, w - 4, 3, "#767d82");
      p(6, 14, w - 12, h - 22, "#4a4f55");
      for (let x = 8; x < w - 8; x += 6) p(x, 14, 2, h - 22, "#c5cbcf");
      p(6, 14, w - 12, 2, "#c5cbcf");
      p(6, h - 10, w - 12, 2, "#c5cbcf");
    } else if (kind === "market") {
      p(4, 20, w - 8, 18, "#c48e55");
      p(4, 20, w - 8, 3, "#e0b27a");
      for (let i = 0; i < 6; i++) p(2 + i * 8, 6, 8, 12, i % 2 ? "#ffffff" : "#c8402a");
      p(2, 16, w - 4, 3, "#9c2f1e");
      p(4, 6, 2, 30, "#7a4a2a");
      p(w - 6, 6, 2, 30, "#7a4a2a");
      p(10, 24, 6, 4, "#ec7a2a");
      p(20, 24, 6, 4, "#d8392b");
      p(30, 24, 6, 4, "#e8892c");
    } else {
      p(14, 20, 4, 12, "#7a4a2a");
      p(1, 2, 30, 20, "#8a5a2f");
      p(3, 4, 26, 16, "#f3ead2");
      for (let y = 6; y < 18; y += 3) p(5, y, 22 - (y % 6), 1, "#9aa1a6");
      p(3, 4, 26, 1, "#c8402a");
    }
  }, true);
}

// ─────────────── QAHRAMONLAR ───────────────
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k + (k > 1 ? 12 : 0))));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Qahramon 16×24: konturli, yorug'-soyali, ko'zlari yaltiraydi.
 * frame: 0 — turibdi, 1 — chap oyoq oldinda, 2 — o'ng oyoq oldinda.
 */
/**
 * Qahramon 16×24 — qatlam-qatlam: oyoq kiyim, pastki kiyim, ustki kiyim, bosh,
 * yuz (ko'zoynak, soqol, sepkil), soch, bosh kiyim, aksessuarlar. Ranglar ixtiyoriy
 * (#rrggbb) — shuning uchun rasmdan olingan aniq ranglar ishlatiladi.
 * frame: 0 — turibdi, 1 — chap oyoq oldinda, 2 — o'ng oyoq oldinda.
 */
const HEX = /^#[0-9a-fA-F]{6}$/;
const hexOr = (v: unknown, def: string) => (typeof v === "string" && HEX.test(v) ? v : def);
const idxOr = (v: unknown, list: string[], def: string) => (typeof v === "string" && HEX.test(v) ? v : typeof v === "number" && list[v] ? list[v] : def);

export function resolveAvatar(av: Avatar) {
  return {
    base: Math.max(0, Math.min(HAIR_STYLES.length - 1, Number(av.base ?? 0) | 0)),
    sk: idxOr(av.skin, SKIN, SKIN[0]),
    hr: idxOr(av.hair, HAIR, HAIR[0]),
    top: Math.max(0, Math.min(TOPS.length - 1, Number(av.top ?? 0) | 0)),
    topC: hexOr(av.topC, SHIRT[Number(av.shirt ?? 0)] ?? SHIRT[0]),
    top2C: hexOr(av.top2C, "#f2efe6"),
    bottom: Math.max(0, Math.min(BOTTOMS.length - 1, Number(av.bottom ?? 0) | 0)),
    bottomC: hexOr(av.bottomC, PANTS[Number(av.pants ?? 0)] ?? PANTS[0]),
    shoes: Math.max(0, Math.min(SHOES.length - 1, Number(av.shoes ?? 0) | 0)),
    shoesC: hexOr(av.shoesC, "#3a2a22"),
    hat: Math.max(0, Math.min(HATS.length - 1, Number(av.hat ?? 0) | 0)),
    hatC: hexOr(av.hatC, "#2d6fc4"),
    acc: new Set((Array.isArray(av.acc) ? av.acc : []).filter((a) => ACCESSORIES.some((x) => x.key === a)).slice(0, 5)),
  };
}

export function character(av: Avatar, dir: Dir, frame: number) {
  const R = resolveAvatar(av);
  const d = dir === 3 ? 2 : dir;
  const key = `ch3${JSON.stringify(R, (_k, v) => (v instanceof Set ? [...v].sort() : v))}${d}${frame}`;
  const c = baked(key, 16, 24, (p) => {
    const { base, sk, hr, top, topC, top2C, bottom, bottomC, shoes, shoesC, hat, hatC, acc } = R;
    const skD = shade(sk, 0.84), skL = shade(sk, 1.06), hrD = shade(hr, 0.68), hrL = shade(hr, 1.4);
    const shD = shade(topC, 0.72), shL = shade(topC, 1.2), t2D = shade(top2C, 0.8);
    const paD = shade(bottomC, 0.7), paL = shade(bottomC, 1.25);
    const shoeL = shade(shoesC, 1.5);
    const eye = "#241a2e", blush = "#f0a0a0", mouth = "#a8524a";
    const scarf = topC === "#e9e4d8" ? "#c8402a" : shade(topC, 1.18), scarfD = shade(scarf, 0.78), scarfL = shade(scarf, 1.18);
    const cap = "#c8402a", capD = "#922c1c", capL = "#e86a4e";
    const b = frame ? 1 : 0;
    const hy = 1 + b, ty = 12 + b;
    const longTop = top === 6; // chopon tizzagacha
    const sleeveShort = top === 0 || top === 7;

    p(4, 22, 8, 1, "rgba(0,0,0,.28)");
    p(5, 23, 6, 1, "rgba(0,0,0,.16)");

    // ── orqadagi qatlamlar ──
    if (d === 0 && (base === 1 || base === 8)) {
      p(3, hy + 4, 2, 10, hr);
      p(11, hy + 4, 2, 10, hrD);
    }
    if (d === 0 && base === 3) {
      p(12, hy + 3, 2, 2, hrD);
      p(13, hy + 5, 1, 5, hr);
    }
    if (d === 0 && base === 10) {
      p(2, hy, 12, 8, hr);
    }
    if (d === 2 && acc.has("ryukzak")) {
      p(10, ty, 3, 6, "#8a5a2f");
      p(10, ty, 3, 1, "#a8743f");
    }

    // ── oyoqlar va pastki kiyim ──
    const legC = bottom === 2 || bottom === 3 ? sk : bottomC; // shorti va yubkada oyoq ochiq
    const legD = bottom === 2 || bottom === 3 ? skD : paD;
    const bootH = shoes === 2 ? 2 : 1;
    if (d === 2) {
      if (frame === 0) {
        p(6, 18, 4, 3, legC);
        p(8, 18, 1, 3, legD);
      } else {
        const f = frame === 1;
        p(f ? 4 : 9, 18, 3, 3, f ? legC : legD);
        p(f ? 9 : 4, 18, 3, 2, f ? legD : legC);
      }
      if (bottom === 2) p(5, 18, 6, 1, bottomC);
      if (bottom === 3) {
        p(4, 17, 8, 2, bottomC);
        p(4, 18, 8, 1, paD);
      }
      if (bottom === 4) p(frame === 1 ? 5 : 7, 18, 1, 3, "#f2efe6");
      // oyoq kiyim
      if (frame === 0) {
        p(5, 22 - bootH, 5, bootH, shoesC);
        p(5, 21, 1, 1, shoeL);
      } else {
        const f = frame === 1;
        p(f ? 3 : 8, 22 - bootH, 4, bootH, shoesC);
        p(f ? 9 : 4, 21 - bootH, 3, bootH, shoesC);
        p(f ? 3 : 8, 21, 1, 1, shoeL);
      }
      if (shoes === 0) p(5, 21, 4, 1, frame === 0 ? "#f2efe6" : shoesC);
    } else {
      const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
      p(5, 18, 3, 3 - lUp, legC);
      p(8, 18, 3, 3 - rUp, legC);
      p(7, 18, 2, 3, legD);
      if (bottom === 0 || bottom === 1 || bottom === 4) p(5, 18, 1, 2, paL);
      if (bottom === 1) {
        p(6, 19, 1, 1, paL);
        p(9, 19, 1, 1, paL);
      }
      if (bottom === 2) p(5, 18, 6, 1, bottomC);
      if (bottom === 3) {
        p(4, 17, 8, 2, bottomC);
        p(3, 19, 10, 1, bottomC);
        p(4, 19, 1, 1, paD);
        p(11, 19, 1, 1, paD);
      }
      if (bottom === 4) {
        p(5, 18, 1, 3 - lUp, "#f2efe6");
        p(10, 18, 1, 3 - rUp, "#f2efe6");
      }
      p(5, 22 - bootH - lUp, 3, bootH, shoesC);
      p(8, 22 - bootH - rUp, 3, bootH, shoesC);
      p(5, 22 - bootH - lUp, 1, 1, shoeL);
      p(8, 22 - bootH - rUp, 1, 1, shoeL);
      if (shoes === 0) {
        p(5, 21 - lUp, 3, 1, "#f2efe6");
        p(8, 21 - rUp, 3, 1, "#f2efe6");
      }
    }

    // ── ustki kiyim ──
    if (d === 2) {
      p(5, ty, 6, longTop ? 8 : 6, topC);
      p(5, ty, 2, 5, shL);
      p(9, ty, 2, longTop ? 8 : 6, shD);
      if (top === 2) for (let y = ty + 1; y < ty + 6; y += 2) p(5, y, 6, 1, top2C);
      if (top === 6) for (let x = 5; x < 11; x += 2) p(x, ty, 1, 8, top2C);
      if (top === 3) p(9, ty - 1, 3, 2, shD);
      if (top === 4) p(5, ty, 1, 6, top2C);
      if (top === 5) {
        p(5, ty, 6, 6, "#f2efe6");
        p(6, ty + 1, 4, 4, topC);
      }
      if (!longTop) p(5, ty + 5, 6, 1, paD);
      if (top === 6) p(5, ty + 4, 6, 1, "#c8402a");
      const hx = frame === 1 ? 5 : frame === 2 ? 9 : 7;
      p(7, ty + 1, 2, sleeveShort ? 1 : 3, shD);
      if (sleeveShort) p(7, ty + 2, 2, 2, skD);
      p(hx, ty + 4, 2, 2, sk);
      p(hx + 1, ty + 5, 1, 1, skD);
      if (acc.has("soat") && !sleeveShort) p(hx, ty + 4, 1, 1, "#c9921a");
    } else {
      p(4, ty, 8, longTop ? 8 : 6, topC);
      p(5, ty + 1, 1, 3, shL);
      p(10, ty, 2, longTop ? 8 : 6, shD);
      if (d === 0) {
        if (top === 0 || top === 7) {
          p(6, ty, 4, 1, skD);
          p(7, ty, 2, 2, sk);
        }
        if (top === 1) {
          p(6, ty, 4, 1, top2C);
          p(7, ty + 1, 2, 1, sk);
          p(8, ty + 2, 1, 3, shD);
        }
        if (top === 2) for (let y = ty + 1; y < ty + 6; y += 2) p(4, y, 8, 1, top2C);
        if (top === 3) {
          p(5, ty, 6, 1, shD);
          p(6, ty + 1, 1, 2, top2C);
          p(9, ty + 1, 1, 2, top2C);
          p(6, ty + 3, 4, 2, shD);
        }
        if (top === 4) {
          p(6, ty, 4, 6, top2C);
          p(7, ty, 2, 1, sk);
          p(6, ty, 1, 6, shD);
          p(9, ty, 1, 6, shD);
        }
        if (top === 5) {
          p(4, ty, 8, 6, "#f2efe6");
          p(4, ty + 1, 2, 5, topC);
          p(10, ty + 1, 2, 5, topC);
          p(7, ty, 2, 1, sk);
          p(7, ty + 1, 2, 4, top2C);
          p(7, ty + 5, 2, 1, t2D);
        }
        if (top === 6) {
          for (let x = 4; x < 12; x += 2) p(x, ty, 1, 8, top2C);
          p(7, ty, 2, 8, shD);
          p(4, ty + 4, 8, 1, "#c8402a");
          p(7, ty, 2, 1, sk);
        }
        if (top === 7) {
          p(7, ty + 2, 2, 1, "#ffffff");
          p(8, ty + 3, 1, 2, "#ffffff");
          p(4, ty, 1, 6, top2C);
          p(11, ty, 1, 6, top2C);
        }
      } else {
        if (top === 2) for (let y = ty + 1; y < ty + 6; y += 2) p(4, y, 8, 1, top2C);
        if (top === 6) for (let x = 4; x < 12; x += 2) p(x, ty, 1, 8, top2C);
        if (top === 3) {
          p(4, ty - 1, 8, 3, shD);
          p(5, ty - 1, 6, 1, topC);
        }
        if (top === 7) {
          p(6, ty + 1, 1, 3, "#ffffff");
          p(9, ty + 1, 1, 3, "#ffffff");
          p(7, ty + 1, 2, 1, "#ffffff");
        }
        if (acc.has("ryukzak")) {
          p(4, ty, 8, 6, "#8a5a2f");
          p(4, ty, 8, 1, "#a8743f");
          p(5, ty + 3, 6, 2, "#6d4524");
          p(7, ty + 3, 2, 1, "#f5c542");
        }
      }
      if (!longTop) p(4, ty + 5, 8, 1, top === 5 ? "#f2efe6" : paD);
      if (d === 0 && acc.has("ryukzak")) {
        p(5, ty, 1, 5, "#6d4524");
        p(10, ty, 1, 5, "#6d4524");
      }
      // qo'llar
      const la = frame === 1 ? -1 : frame === 2 ? 1 : 0;
      if (sleeveShort) {
        p(3, ty + 1, 1, 2, shL);
        p(12, ty + 1, 1, 2, shD);
        p(3, ty + 3, 1, 2, sk);
        p(12, ty + 3, 1, 2, skD);
      } else {
        p(3, ty + 1, 1, 4, top === 5 ? "#f2efe6" : shL);
        p(12, ty + 1, 1, 4, top === 5 ? "#e0dccf" : shD);
      }
      p(3, ty + 5 + la, 1, 1, sk);
      p(12, ty + 5 - la, 1, 1, skD);
      if (acc.has("soat")) p(3, ty + 4 + la, 1, 1, "#c9921a");
      if (acc.has("sharf") && d === 0) {
        p(5, ty - 1, 6, 2, hatC);
        p(9, ty + 1, 2, 3, hatC);
        p(9, ty + 3, 2, 1, shade(hatC, 0.75));
      }
    }

    // ── bosh ──
    p(5, hy + 2, 6, 1, sk);
    p(4, hy + 3, 8, 6, sk);
    p(5, hy + 9, 6, 1, skD);
    p(4, hy + 8, 1, 1, skD);
    p(11, hy + 4, 1, 5, skD);
    p(6, ty - 1, 4, 1, skD);

    if (d === 0) {
      p(3, hy + 5, 1, 2, sk);
      p(12, hy + 5, 1, 2, skD);
      p(5, hy + 4, 1, 1, skL);
      p(6, hy + 5, 1, 2, eye);
      p(9, hy + 5, 1, 2, eye);
      p(6, hy + 5, 1, 1, "#ffffff");
      p(9, hy + 5, 1, 1, "#ffffff");
      if (!acc.has("soqol")) {
        p(5, hy + 7, 1, 1, blush);
        p(10, hy + 7, 1, 1, blush);
      }
      p(7, hy + 8, 2, 1, mouth);
      if (acc.has("sepkil")) {
        p(5, hy + 6, 1, 1, shade(sk, 0.7));
        p(10, hy + 6, 1, 1, shade(sk, 0.7));
        p(6, hy + 7, 1, 1, shade(sk, 0.75));
      }
      if (acc.has("soqol")) {
        p(4, hy + 7, 1, 2, hr);
        p(11, hy + 7, 1, 2, hrD);
        p(5, hy + 8, 2, 2, hr);
        p(9, hy + 8, 2, 2, hrD);
        p(5, hy + 9, 6, 1, hr);
      }
      if (acc.has("moylov")) p(6, hy + 7, 4, 1, hr);
      if (acc.has("kozoynak")) {
        p(5, hy + 4, 3, 3, "#2a2a32");
        p(8, hy + 4, 3, 3, "#2a2a32");
        p(6, hy + 5, 1, 1, "#d8eef8");
        p(9, hy + 5, 1, 1, "#d8eef8");
        p(6, hy + 6, 1, 1, eye);
        p(9, hy + 6, 1, 1, eye);
        p(3, hy + 5, 2, 1, "#2a2a32");
        p(11, hy + 5, 2, 1, "#2a2a32");
      }
      if (acc.has("quyosh")) {
        p(4, hy + 5, 8, 1, "#141418");
        p(5, hy + 5, 3, 2, "#141418");
        p(8, hy + 5, 3, 2, "#141418");
        p(5, hy + 5, 1, 1, "#7a8aa8");
        p(8, hy + 5, 1, 1, "#7a8aa8");
      }
    } else if (d === 2) {
      p(5, hy + 5, 1, 2, eye);
      p(5, hy + 5, 1, 1, "#ffffff");
      p(3, hy + 6, 1, 1, sk);
      if (!acc.has("soqol")) p(5, hy + 7, 1, 1, blush);
      p(4, hy + 8, 2, 1, mouth);
      p(9, hy + 5, 1, 2, skD);
      if (acc.has("sepkil")) p(6, hy + 6, 1, 1, shade(sk, 0.7));
      if (acc.has("soqol")) {
        p(4, hy + 8, 6, 2, hr);
        p(8, hy + 6, 2, 3, hr);
      }
      if (acc.has("moylov")) p(3, hy + 7, 3, 1, hr);
      if (acc.has("kozoynak")) {
        p(4, hy + 4, 3, 3, "#2a2a32");
        p(5, hy + 5, 1, 1, "#d8eef8");
        p(7, hy + 5, 3, 1, "#2a2a32");
      }
      if (acc.has("quyosh")) {
        p(3, hy + 5, 4, 2, "#141418");
        p(7, hy + 5, 3, 1, "#141418");
      }
    }

    // ── soch / ro'mol / kepka ──
    if (base === 5) {
      if (d === 1) {
        p(3, hy, 10, 11, scarf);
        p(4, hy - 1, 8, 1, scarf);
        p(4, hy, 4, 2, scarfL);
        p(11, hy + 2, 2, 9, scarfD);
      } else if (d === 0) {
        p(4, hy - 1, 8, 1, scarf);
        p(3, hy, 10, 4, scarf);
        p(3, hy + 4, 2, 7, scarf);
        p(11, hy + 4, 2, 7, scarfD);
        p(4, hy + 10, 8, 2, scarf);
        p(5, hy, 4, 1, scarfL);
        p(4, hy + 3, 8, 1, scarfD);
      } else {
        p(4, hy - 1, 8, 1, scarf);
        p(3, hy, 10, 4, scarf);
        p(8, hy + 3, 5, 8, scarf);
        p(4, hy + 9, 6, 2, scarf);
        p(5, hy, 4, 1, scarfL);
        p(11, hy + 3, 2, 8, scarfD);
      }
    } else if (base === 11) {
      // juda qisqa
      if (d === 1) {
        p(4, hy + 1, 8, 7, hrD);
        p(5, hy + 1, 3, 1, hr);
      } else {
        p(4, hy + 1, 8, 2, hrD);
        p(5, hy + 1, 3, 1, hr);
        if (d === 2) p(8, hy + 2, 4, 4, hrD);
      }
    } else if (d === 1) {
      p(4, hy - 1, 8, 1, hr);
      p(3, hy, 10, 9, hr);
      p(4, hy + 9, 8, 1, hrD);
      p(5, hy, 4, 2, hrL);
      p(11, hy + 1, 2, 7, hrD);
      if (base === 1) {
        p(4, hy + 9, 8, 5, hr);
        p(10, hy + 9, 2, 5, hrD);
      }
      if (base === 2) {
        for (const x of [3, 6, 9, 12]) p(x, hy - 2, 2, 1, hr);
        p(2, hy + 1, 1, 6, hr);
        p(13, hy + 1, 1, 6, hrD);
      }
      if (base === 3) {
        p(7, hy + 3, 2, 2, hrD);
        p(7, hy + 5, 2, 8, hr);
        p(8, hy + 5, 1, 8, hrD);
      }
      if (base === 4) {
        p(3, hy - 1, 10, 4, cap);
        p(4, hy - 1, 4, 1, capL);
        p(6, hy + 3, 4, 1, capD);
      }
      if (base === 6) for (const x of [3, 5, 7, 9, 11]) p(x, hy - 2, 2, 2, hr);
      if (base === 8) {
        p(4, hy + 9, 2, 6, hr);
        p(10, hy + 9, 2, 6, hrD);
        p(4, hy + 15, 2, 1, "#e46aa0");
        p(10, hy + 15, 2, 1, "#e46aa0");
      }
      if (base === 9) {
        p(6, hy - 3, 4, 3, hr);
        p(7, hy - 3, 2, 1, hrL);
      }
      if (base === 10) {
        p(1, hy - 2, 14, 12, hr);
        p(3, hy - 3, 10, 1, hr);
        p(4, hy - 2, 5, 2, hrL);
        p(12, hy, 2, 9, hrD);
      }
    } else if (d === 0) {
      p(4, hy - 1, 8, 1, hr);
      p(3, hy, 10, 3, hr);
      p(3, hy + 3, 3, 1, hr);
      p(7, hy + 3, 2, 1, hr);
      p(10, hy + 3, 3, 1, hr);
      p(3, hy + 3, 1, 3, hr);
      p(12, hy + 3, 1, 3, hrD);
      p(5, hy, 3, 1, hrL);
      p(4, hy + 1, 1, 1, hrL);
      p(9, hy + 2, 3, 1, hrD);
      if (base === 1) {
        p(3, hy + 3, 1, 8, hr);
        p(12, hy + 3, 1, 8, hrD);
      }
      if (base === 2) {
        for (const x of [3, 6, 9, 12]) p(x, hy - 2, 2, 1, hr);
        p(2, hy + 1, 1, 5, hr);
        p(13, hy + 1, 1, 5, hrD);
        p(4, hy - 2, 1, 1, hrL);
      }
      if (base === 3) p(12, hy + 1, 2, 2, "#e46aa0");
      if (base === 4) {
        p(4, hy - 2, 8, 1, cap);
        p(3, hy - 1, 10, 3, cap);
        p(5, hy - 1, 3, 1, capL);
        p(2, hy + 2, 12, 1, capD);
        p(7, hy, 2, 1, "#ffffff");
      }
      if (base === 6) {
        for (const x of [3, 5, 7, 9, 11]) p(x, hy - 2, 2, 2, hr);
        p(5, hy - 2, 1, 1, hrL);
        p(9, hy - 2, 1, 1, hrL);
      }
      if (base === 7) {
        p(3, hy + 3, 6, 1, hr);
        p(9, hy + 3, 4, 1, hrD);
        p(4, hy + 4, 3, 1, hr);
        p(9, hy, 1, 3, hrD);
      }
      if (base === 8) {
        p(3, hy + 3, 1, 9, hr);
        p(12, hy + 3, 1, 9, hrD);
        for (let y = hy + 5; y < hy + 12; y += 2) {
          p(3, y, 1, 1, hrD);
          p(12, y, 1, 1, hr);
        }
        p(3, hy + 12, 1, 1, "#e46aa0");
        p(12, hy + 12, 1, 1, "#e46aa0");
      }
      if (base === 9) {
        p(6, hy - 3, 4, 2, hr);
        p(7, hy - 3, 2, 1, hrL);
      }
      if (base === 10) {
        p(1, hy - 2, 14, 5, hr);
        p(3, hy - 3, 10, 1, hr);
        p(1, hy + 3, 2, 5, hr);
        p(13, hy + 3, 2, 5, hrD);
        p(4, hy - 2, 5, 1, hrL);
      }
    } else {
      p(5, hy - 1, 7, 1, hr);
      p(4, hy, 9, 3, hr);
      p(8, hy + 3, 5, 4, hr);
      p(4, hy + 3, 2, 1, hr);
      p(6, hy, 3, 1, hrL);
      p(11, hy + 1, 2, 6, hrD);
      p(8, hy + 7, 4, 1, hrD);
      if (base === 1) {
        p(9, hy + 7, 4, 6, hr);
        p(11, hy + 7, 2, 6, hrD);
      }
      if (base === 2) {
        for (const x of [4, 7, 10]) p(x, hy - 2, 2, 1, hr);
        p(13, hy + 1, 1, 6, hrD);
      }
      if (base === 3) {
        p(12, hy + 2, 2, 2, "#e46aa0");
        p(13, hy + 4, 2, 6, hr);
        p(14, hy + 4, 1, 6, hrD);
      }
      if (base === 4) {
        p(4, hy - 2, 9, 1, cap);
        p(4, hy - 1, 9, 3, cap);
        p(6, hy - 1, 3, 1, capL);
        p(1, hy + 2, 6, 1, capD);
      }
      if (base === 6) for (const x of [4, 6, 8, 10]) p(x, hy - 2, 2, 2, hr);
      if (base === 8) {
        p(10, hy + 7, 2, 7, hr);
        p(10, hy + 14, 2, 1, "#e46aa0");
      }
      if (base === 9) p(10, hy - 2, 4, 3, hr);
      if (base === 10) {
        p(3, hy - 2, 12, 11, hr);
        p(5, hy - 2, 4, 2, hrL);
      }
    }

    // ── bosh kiyim (soch ustidan) ──
    if (hat && base !== 5) {
      const H = hatC, HD = shade(hatC, 0.72), HL = shade(hatC, 1.25);
      if (hat === 1) {
        // qalpoq (shapka)
        p(3, hy - 2, 10, 4, H);
        p(4, hy - 3, 8, 1, H);
        p(3, hy + 1, 10, 1, HD);
        p(5, hy - 2, 3, 1, HL);
        p(7, hy - 4, 2, 1, "#f2efe6");
      } else if (hat === 2) {
        // shlyapa
        p(4, hy - 3, 8, 3, H);
        p(5, hy - 3, 3, 1, HL);
        p(4, hy - 1, 8, 1, "#3a2a22");
        if (d === 2) p(1, hy, 13, 1, HD);
        else p(1, hy, 14, 1, HD);
      } else if (hat === 3) {
        // kepka
        p(3, hy - 2, 10, 3, H);
        p(4, hy - 3, 8, 1, H);
        p(5, hy - 2, 3, 1, HL);
        if (d === 0) p(3, hy + 1, 10, 1, HD);
        else if (d === 2) p(0, hy + 1, 6, 1, HD);
        else p(5, hy + 1, 6, 1, HD);
      }
    }
    if (acc.has("quloqchin")) {
      p(3, hy - 2, 10, 1, "#2a2a32");
      p(4, hy - 3, 8, 1, "#2a2a32");
      if (d === 0 || d === 1) {
        p(2, hy + 3, 2, 3, "#2a2a32");
        p(12, hy + 3, 2, 3, "#2a2a32");
        p(2, hy + 4, 1, 1, "#e2412f");
        p(13, hy + 4, 1, 1, "#e2412f");
      } else p(8, hy + 3, 3, 3, "#2a2a32");
    }
  }, true);
  if (dir !== 3) return c;
  return baked(key + "R", 16, 24, (_p, ctx) => {
    ctx.translate(16, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(c, 0, 0);
  });
}

// Avatarini hali tanlamaganlar bir xil ko'rinmasin: id'dan doimiy, har xil qiyofa
export function autoAvatar(id: string, av: Avatar | null | undefined): Avatar {
  if (av && (av.topC || (av.skin !== undefined && av.hair !== undefined && av.shirt !== undefined))) return av;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const r = (n: number, s: number) => ((h >>> s) & 0xffff) % n;
  return {
    base: av?.base && av.base > 0 ? av.base : [0, 1, 2, 3, 6, 7, 8, 9][r(8, 0)],
    skin: r(5, 3), hair: r(8, 6),
    top: r(6, 9), topC: PALETTE[r(PALETTE.length, 11)], top2C: PALETTE[r(PALETTE.length, 15)],
    bottom: [0, 1, 1, 4, 2][r(5, 13)], bottomC: ["#2a3550", "#3a5a8a", "#3b3b3b", "#4a3b2a"][r(4, 17)],
    shoes: r(2, 19), shoesC: ["#3a2a22", "#2d6fc4", "#c8402a", "#3b3b3b"][r(4, 21)],
  };
}

// Uxlayotgan qahramon: ko'zlari yumuq
export function sleeping(av: Avatar) {
  const c = character(av, 0, 0);
  return baked(`sl${JSON.stringify(av)}`, 16, 24, (p, ctx) => {
    ctx.drawImage(c, 0, 0);
    const sk = resolveAvatar(av).sk;
    p(6, 6, 1, 2, sk);
    p(9, 6, 1, 2, sk);
    p(5, 7, 2, 1, "#5a3a3a");
    p(9, 7, 2, 1, "#5a3a3a");
    p(7, 9, 2, 1, sk);
    p(7, 9, 1, 1, "#a8524a");
  });
}

// Rasmdan yasalgan sprayt (16×24 PNG)
const sprites = new Map<string, HTMLImageElement>();
export function spriteImage(url: string | null | undefined) {
  if (!url) return null;
  let im = sprites.get(url);
  if (!im) {
    im = new Image();
    im.src = url;
    sprites.set(url, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

// Oltin haykal uchun: rasmni oltin rangga o'tkazish
export function golden(src: CanvasImageSource, key: string, w: number, h: number) {
  return baked(`gold${key}`, w, h, (_p, ctx) => {
    ctx.drawImage(src, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) {
      if (d.data[i + 3] < 40) continue;
      const l = (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) / 255;
      const t = Math.min(1, l * 1.3 + 0.1);
      d.data[i] = 150 + 105 * t;
      d.data[i + 1] = 100 + 120 * t;
      d.data[i + 2] = 20 + 90 * t * t;
      d.data[i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
  });
}

// ─────────────── UY HAYVONLARI VA YOVVOYI TABIAT ───────────────
export function pet(kind: string, frame: number) {
  return baked(`pet${kind}${frame}`, 14, 12, (p) => {
    p(2, 10, 10, 2, "rgba(0,0,0,.18)");
    const f = frame % 2;
    if (kind === "tipratikan") {
      p(2, 4, 9, 6, "#7a5a3a");
      for (let x = 2; x < 11; x += 2) p(x, 3, 1, 2, "#5c4026");
      p(10, 6, 3, 3, "#d9b48a");
      p(12, 7, 1, 1, "#2b1d14");
      p(3 + f, 10, 2, 1, "#5c4026");
      p(8 - f, 10, 2, 1, "#5c4026");
      return;
    }
    const c = kind === "mushuk" ? "#e8a24a" : "#c49a6c", c2 = kind === "mushuk" ? "#c97f2a" : "#8f6a45";
    p(1, 4, 9, 5, c);
    p(9, 2, 4, 5, c);
    p(9, 1, 1, 2, c2);
    p(12, 1, 1, 2, c2);
    if (kind === "kuchuk") {
      p(9, 2, 1, 4, c2);
      p(12, 2, 1, 4, c2);
    }
    p(11, 4, 1, 1, "#2b1d14");
    p(0, f ? 2 : 3, 2, 3, c2);
    p(2, 9, 2, 2 - f, c2);
    p(7, 9, 2, 1 + f, c2);
    if (kind === "mushuk") {
      p(3, 5, 1, 3, c2);
      p(6, 5, 1, 3, c2);
    }
  }, true);
}

export function critter(kind: string, frame: number) {
  return baked(`cr${kind}${frame}`, 14, 14, (p) => {
    const f = frame % 2;
    switch (kind) {
      case "butterfly":
        p(6, 6, 1, 4, "#2b1d14");
        p(f ? 3 : 2, 5, f ? 3 : 4, 3, "#f08bb4");
        p(f ? 7 : 7, 5, f ? 3 : 4, 3, "#f08bb4");
        p(3, 8, 3, 2, "#f7e26b");
        p(7, 8, 3, 2, "#f7e26b");
        break;
      case "bird":
        p(4, 7, 6, 4, "#8a5a3a");
        p(9, 6, 3, 3, "#8a5a3a");
        p(12, 7, 2, 1, "#e0a92e");
        p(10, 7, 1, 1, "#000");
        p(4, f ? 4 : 8, 4, 2, "#6d4524");
        p(6, 11, 1, 2, "#e0a92e");
        break;
      case "rabbit":
        p(3, 7, 8, 5, "#e9e4d8");
        p(9, 5, 4, 4, "#e9e4d8");
        p(10, 1 + f, 1, 4, "#e9e4d8");
        p(12, 1, 1, 4, "#e9e4d8");
        p(12, 6, 1, 1, "#2b1d14");
        p(2, 8, 2, 2, "#ffffff");
        break;
      case "duck":
        p(2, 7, 9, 4, "#ffffff");
        p(8, 3, 4, 4, "#2f8a3e");
        p(12, 5, 2, 1, "#e0a92e");
        p(10, 4, 1, 1, "#000");
        p(1, 11, 11, 1, "#7fc3f0");
        p(3 + f, 12, 6, 1, "#5aa0d8");
        break;
      case "fox":
        p(2, 6, 9, 4, "#e2722c");
        p(9, 3, 4, 5, "#e2722c");
        p(9, 2, 1, 2, "#c25a1c");
        p(12, 2, 1, 2, "#c25a1c");
        p(11, 6, 2, 2, "#ffffff");
        p(11, 4, 1, 1, "#2b1d14");
        p(0, 4 + f, 3, 3, "#e2722c");
        p(0, 4 + f, 1, 2, "#ffffff");
        p(3, 10, 1, 3 - f, "#5c351c");
        p(8, 10, 1, 2 + f, "#5c351c");
        break;
      case "heron":
        p(5, 4, 5, 5, "#c5cbcf");
        p(9, 1, 2, 4, "#c5cbcf");
        p(10, 0, 3, 2, "#e9e4d8");
        p(13, 1, 1, 1, "#e0a92e");
        p(6, 9, 1, 5, "#5c351c");
        p(8, 9, 1, 5 - f, "#5c351c");
        p(4, 5, 2, 3, "#9aa1a6");
        break;
    }
  }, true);
}

export function bubbleIcon(kind: "zzz" | "water" | "heart" | "star" | "alert") {
  return baked(`ic${kind}`, 10, 10, (p) => {
    if (kind === "zzz") {
      p(1, 1, 5, 1, "#ffffff");
      p(4, 2, 1, 1);
      p(3, 3, 1, 1);
      p(2, 4, 1, 1);
      p(1, 5, 5, 1);
    } else if (kind === "water") {
      p(4, 1, 2, 2, "#5ab8e6");
      p(3, 3, 4, 4);
      p(4, 7, 2, 1);
      p(4, 3, 1, 1, "#ffffff");
    } else if (kind === "heart") {
      p(1, 2, 3, 3, "#e46aa0");
      p(6, 2, 3, 3);
      p(2, 5, 6, 2);
      p(3, 7, 4, 1);
      p(4, 8, 2, 1);
    } else if (kind === "star") {
      p(4, 0, 2, 10, "#f5c542");
      p(0, 4, 10, 2);
      p(2, 2, 6, 6);
    } else {
      p(4, 0, 2, 6, "#c8402a");
      p(4, 8, 2, 2);
    }
  });
}
