/**
 * Eko-shahar grafikasi: har bir katak 100×100 SVG.
 * Binolar katakdan biroz yuqoriga chiqib turadi (chuqurlik hissi uchun).
 */
import type { BuildingKey, Terrain } from "@/lib/ecocity/data";

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const k = Math.max(0, Math.min(1, t));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * k).toString(16).padStart(2, "0")).join("");
}

/** Ifloslanishga qarab yer rangi: 0 — yam-yashil, 100 — kulrang-jigarrang */
export function groundColor(p: number) {
  return p > 50 ? mix("#b7c27a", "#a89a7e", (p - 50) / 50) : mix("#6cc067", "#b7c27a", p / 50);
}
export function waterColor(p: number) {
  return p > 50 ? mix("#5fa7a8", "#7d7a4a", (p - 50) / 50) : mix("#3fa7e6", "#5fa7a8", p / 50);
}

export function TerrainArt({ t, p, fixed, seed }: { t: Terrain; p: number; fixed: boolean; seed: number }) {
  const water = t === "water";
  const base = water ? waterColor(p) : groundColor(p);
  const dark = water ? mix(base, "#1c4f6e", 0.25) : mix(base, "#3d3a2a", 0.18);
  const r = (n: number) => ((seed * 9301 + n * 49297) % 233280) / 233280;
  return (
    <g>
      <rect x="1" y="1" width="98" height="98" rx="10" fill={base} />
      <rect x="1" y="86" width="98" height="13" rx="6" fill={dark} opacity="0.45" />
      {water ? (
        <g stroke="#fff" strokeOpacity={p < 50 ? 0.55 : 0.25} strokeWidth="3" strokeLinecap="round" fill="none" className="ec-wave">
          <path d={`M14 ${34 + r(1) * 10} q8 -6 16 0 t16 0`} />
          <path d={`M50 ${62 + r(2) * 10} q8 -6 16 0 t16 0`} />
          {p >= 55 && <ellipse cx={30 + r(3) * 40} cy={50} rx="16" ry="7" fill="#7f8f3a" stroke="none" opacity="0.6" />}
        </g>
      ) : (
        <g>
          {p < 45
            ? [0, 1, 2].map((k) => (
                <path key={k} d={`M${16 + r(k) * 66} ${30 + r(k + 5) * 50} l3 -8 l3 8 m-1 0 l4 -6 l2 6`} stroke="#3e9a44" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              ))
            : [0, 1, 2, 3].map((k) => <circle key={k} cx={12 + r(k) * 76} cy={16 + r(k + 9) * 66} r={1.6 + r(k + 3) * 1.6} fill="#8a7b60" opacity="0.6" />)}
        </g>
      )}
      {t === "rock" && (
        <g>
          <path d="M18 80 L30 46 L52 38 L70 52 L84 80 Z" fill="#8f9592" />
          <path d="M30 46 L52 38 L58 60 L40 66 Z" fill="#a9afac" />
          <path d="M60 80 L72 62 L88 70 L90 80 Z" fill="#7c8380" />
        </g>
      )}
      {t === "trash" && (
        <g>
          <ellipse cx="50" cy="76" rx="34" ry="9" fill="#000" opacity="0.15" />
          <path d="M20 74 C24 52 40 44 52 48 C66 42 80 54 82 74 Z" fill="#6f665a" />
          <circle cx="36" cy="58" r="10" fill="#2e2e2e" />
          <circle cx="58" cy="54" r="11" fill="#3d4a3a" />
          <rect x="62" y="56" width="8" height="18" rx="2" fill="#5fb6e6" transform="rotate(30 66 65)" />
          <rect x="26" y="62" width="14" height="10" fill="#c9a36b" />
          <circle cx="47" cy="66" r="5" fill="#e45b4b" />
          <g className="ec-fly" fill="#222">
            <circle cx="40" cy="36" r="1.6" />
            <circle cx="56" cy="30" r="1.6" />
          </g>
        </g>
      )}
      {t === "site" && (
        <g>
          <path d="M12 78 L32 52 L52 78 Z" fill="#d8b36a" />
          <path d="M44 78 L62 58 L82 78 Z" fill="#c9a256" />
          <rect x="70" y="20" width="4" height="58" fill="#e0a41b" />
          <rect x="44" y="20" width="44" height="4" fill="#e0a41b" />
          <line x1="52" y1="24" x2="52" y2="40" stroke="#555" strokeWidth="1.5" />
          <g fill="#d8c08a" opacity="0.7" className="ec-dust">
            <circle cx="28" cy="44" r="6" />
            <circle cx="40" cy="36" r="5" />
          </g>
        </g>
      )}
      {t === "landfill" && (
        <g>
          <path d="M8 82 C14 50 40 40 56 46 C74 40 92 56 94 82 Z" fill="#4a453c" />
          <path d="M30 60 C36 54 44 56 46 62" stroke="#ff8a3d" strokeWidth="4" fill="none" />
          <g fill="#5a5a5a" className="ec-smoke">
            <circle cx="40" cy="34" r="10" opacity="0.6" />
            <circle cx="52" cy="20" r="13" opacity="0.45" />
          </g>
        </g>
      )}
      {t === "farm" && (
        <g>
          {[22, 40, 58, 76].map((y) => (
            <path key={y} d={`M10 ${y} H90`} stroke={fixed ? "#5aa13e" : "#a7a43a"} strokeWidth="7" strokeLinecap="round" />
          ))}
          {fixed && <rect x="84" y="8" width="12" height="84" rx="5" fill="#2f8a43" />}
          {!fixed && <circle cx="80" cy="20" r="6" fill="#e9e3c7" />}
        </g>
      )}
      {t === "carwash" && (
        <g>
          <rect x="14" y="34" width="72" height="44" rx="4" fill="#dfe6ea" />
          <rect x="14" y="28" width="72" height="10" rx="3" fill="#3c8fd0" />
          <rect x="28" y="56" width="34" height="14" rx="5" fill="#e45b4b" />
          <circle cx="34" cy="72" r="4" fill="#222" />
          <circle cx="56" cy="72" r="4" fill="#222" />
          {fixed ? <rect x="70" y="46" width="12" height="30" rx="5" fill="#2f8a43" /> : <path d="M86 70 C92 76 92 86 98 90" stroke="#f1f1f1" strokeWidth="5" fill="none" />}
        </g>
      )}
      {(t === "boiler" || t === "factory") && null}
      {t === "orchard" && (
        <g>
          {[
            [28, 40],
            [68, 36],
            [46, 70],
          ].map(([x, y], k) => (
            <g key={k}>
              <rect x={x - 2} y={y} width="4" height="14" fill="#7a4a2a" />
              <circle cx={x} cy={y - 2} r="13" fill="#3f9a4a" />
              <circle cx={x - 5} cy={y - 4} r="3" fill="#f2a1b8" />
              <circle cx={x + 5} cy={y} r="3" fill="#fff" />
            </g>
          ))}
        </g>
      )}
      {t === "saline" && (
        <g>
          {!fixed ? (
            <g fill="#f4f4ee" opacity="0.85">
              <ellipse cx="30" cy="34" rx="16" ry="6" />
              <ellipse cx="64" cy="60" rx="20" ry="7" />
              <ellipse cx="40" cy="78" rx="12" ry="4" />
            </g>
          ) : (
            [24, 50, 76].map((y) => <line key={y} x1="10" y1={y} x2="90" y2={y} stroke="#2a6fae" strokeWidth="2" strokeDasharray="2 6" />)
          )}
          {[30, 60].map((x) => (
            <path key={x} d={`M${x} 52 l0 -10 m0 4 l-5 -4 m5 4 l5 -4`} stroke={fixed ? "#3f9a4a" : "#a59a6a"} strokeWidth="2.4" fill="none" />
          ))}
        </g>
      )}
    </g>
  );
}

/** Ifloslangan joyda tutun bulutchasi */
export function Smog({ p }: { p: number }) {
  if (p < 62) return null;
  const o = Math.min(0.55, (p - 62) / 60);
  return (
    <g opacity={o} className="ec-smog" fill="#7d7a74">
      <circle cx="30" cy="30" r="20" />
      <circle cx="56" cy="24" r="24" />
      <circle cx="74" cy="38" r="16" />
    </g>
  );
}

const shadow = <ellipse cx="50" cy="88" rx="36" ry="8" fill="#000" opacity="0.16" />;

/** Bino rasmi — 100×120 (yuqoriga 20 birlik chiqadi) */
export function BuildingArt({ b, lv = 1, terrain, active = true }: { b: BuildingKey | "boiler" | "factory"; lv?: number; terrain?: Terrain; active?: boolean }) {
  const big = lv >= 2;
  const huge = lv >= 3;
  switch (b) {
    case "tree":
      return (
        <g className="ec-sway">
          {shadow}
          <rect x="45" y={huge ? 50 : 58} width="10" height={huge ? 38 : 30} rx="3" fill="#7a4a2a" />
          <circle cx="50" cy={huge ? 30 : big ? 40 : 48} r={huge ? 32 : big ? 28 : 24} fill="#2f8a43" />
          <circle cx="38" cy={huge ? 40 : 54} r={huge ? 20 : 16} fill="#3a9a4c" />
          <circle cx="63" cy={huge ? 42 : 54} r={huge ? 20 : 16} fill="#33914a" />
          <circle cx="44" cy={huge ? 22 : 40} r="9" fill="#58b765" opacity="0.7" />
          {huge && <circle cx="62" cy="30" r="4" fill="#e8453c" />}
        </g>
      );
    case "meadow":
      return (
        <g>
          {[
            [22, 66, "#ff7aa8"],
            [42, 74, "#ffd34d"],
            [62, 64, "#b68cff"],
            [78, 76, "#ff7a5c"],
            [34, 82, "#fff"],
            [56, 84, "#5cc8f0"],
            ...(big ? [[70, 54, "#ffd34d"], [28, 52, "#b68cff"]] : []),
          ].map(([x, y, c], k) => (
            <g key={k}>
              <line x1={x} y1={y} x2={x} y2={Number(y) + 12} stroke="#2f7d3a" strokeWidth="2" />
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx={x} cy={Number(y) - 5} rx="3" ry="5" fill={String(c)} transform={`rotate(${a} ${x} ${y})`} />
              ))}
              <circle cx={x} cy={y} r="2.4" fill="#ffb300" />
            </g>
          ))}
          <g className="ec-bee">
            <ellipse cx="50" cy="40" rx="5" ry="3.5" fill="#ffd34d" stroke="#222" strokeWidth="1" />
            <ellipse cx="48" cy="36" rx="3" ry="2" fill="#fff" opacity="0.8" />
          </g>
        </g>
      );
    case "park":
      return (
        <g>
          <rect x="6" y="40" width="88" height="54" rx="10" fill="#5cb85a" />
          <path d="M10 80 C34 66 66 66 90 54" stroke="#e3cf9c" strokeWidth="8" fill="none" strokeLinecap="round" />
          <circle cx="28" cy="48" r="13" fill="#2f8a43" />
          <circle cx="74" cy="76" r="11" fill="#3a9a4c" />
          <rect x="46" y="54" width="18" height="5" rx="2" fill="#8a5a32" />
          <rect x="47" y="59" width="2" height="6" fill="#5a3a22" />
          <rect x="61" y="59" width="2" height="6" fill="#5a3a22" />
          {big && <circle cx="62" cy="42" r="7" fill="#7fd0f5" stroke="#fff" strokeWidth="2" />}
          {huge && <circle cx="34" cy="76" r="3" fill="#ff7aa8" />}
        </g>
      );
    case "ecohome":
    case "oldhome": {
      const old = b === "oldhome";
      const floors = old ? 1 : huge ? 3 : big ? 2 : 1;
      const h = 22 * floors;
      const top = 88 - h;
      return (
        <g>
          {shadow}
          <rect x="22" y={top} width="56" height={h} rx="3" fill={old ? "#cfc6b4" : "#f4ead7"} stroke={old ? "#968b75" : "#c4a46a"} strokeWidth="2" />
          <path d={`M16 ${top + 2} L50 ${top - 22} L84 ${top + 2} Z`} fill={old ? "#8a7d6a" : "#2f8a43"} stroke={old ? "#6a5f4f" : "#1d6b33"} strokeWidth="2" strokeLinejoin="round" />
          {!old && <rect x="56" y={top - 14} width="16" height="8" rx="1" fill="#2558c4" transform={`rotate(-34 64 ${top - 10})`} />}
          {Array.from({ length: floors }).map((_, f) => (
            <g key={f}>
              <rect x="30" y={top + 6 + f * 22} width="12" height="10" rx="1.5" fill={old ? "#7d8a92" : "#ffd96b"} />
              <rect x="58" y={top + 6 + f * 22} width="12" height="10" rx="1.5" fill={old ? "#7d8a92" : "#9fd3f2"} />
            </g>
          ))}
          <rect x="45" y="72" width="10" height="16" rx="2" fill={old ? "#6a5f4f" : "#7a4a2a"} />
          {old && (
            <g className="ec-smoke" fill="#8d8d8d">
              <rect x="66" y={top - 14} width="7" height="14" fill="#6a5f4f" />
              <circle cx="70" cy={top - 20} r="5" opacity="0.6" />
            </g>
          )}
        </g>
      );
    }
    case "solar":
      return (
        <g>
          {shadow}
          <rect x="47" y="60" width="6" height="26" fill="#6b7a86" />
          <g transform="skewX(-14)">
            <rect x="30" y="34" width="58" height="34" rx="3" fill="#1f3e8a" stroke="#c9d3dd" strokeWidth="2.5" />
            {[0, 1, 2].map((k) => (
              <line key={k} x1={30 + (k + 1) * 14.5} y1="34" x2={30 + (k + 1) * 14.5} y2="68" stroke="#4d73c4" strokeWidth="1.5" />
            ))}
            <line x1="30" y1="51" x2="88" y2="51" stroke="#4d73c4" strokeWidth="1.5" />
            {big && <rect x="30" y="72" width="58" height="10" rx="2" fill="#1f3e8a" stroke="#c9d3dd" strokeWidth="2" />}
          </g>
          <circle cx="78" cy="22" r={huge ? 9 : 6} fill="#ffd34d" className="ec-glint" />
        </g>
      );
    case "turbine":
      return (
        <g>
          {shadow}
          <path d="M47 88 L49 30 L51 30 L53 88 Z" fill="#eef3f6" stroke="#b9c6cf" strokeWidth="1.4" />
          <g transform="translate(50 28)">
            <g className="ec-spin">
              <circle r="44" fill="none" />
              {[0, 120, 240].map((a) => (
                <path key={a} d="M0 0 C3 -12 4 -30 0 -42 C-4 -30 -3 -12 0 0 Z" fill="#f8fbfd" stroke="#b9c6cf" strokeWidth="1.2" transform={`rotate(${a})`} />
              ))}
            </g>
            <circle r="4.5" fill="#dfe7ec" stroke="#9aa9b3" strokeWidth="1" />
          </g>
          {big && <rect x="44" y="80" width="12" height="8" rx="1" fill="#2f8a43" />}
        </g>
      );
    case "sorting":
      return (
        <g>
          {shadow}
          {[
            ["#2558c4", 18],
            ["#e9b949", 40],
            ["#2f8a43", 62],
          ].map(([c, x]) => (
            <g key={String(c)}>
              <rect x={Number(x)} y="52" width="20" height="34" rx="3" fill={String(c)} />
              <rect x={Number(x) - 2} y="46" width="24" height="8" rx="2" fill={mix(String(c), "#000000", 0.25)} />
              <path d={`M${Number(x) + 6} 66 l4 -5 l4 5`} stroke="#fff" strokeWidth="2" fill="none" />
            </g>
          ))}
          {big && <rect x="16" y="30" width="68" height="10" rx="3" fill="#dfe7ec" />}
        </g>
      );
    case "recycle":
      return (
        <g>
          {shadow}
          <rect x="12" y="42" width="76" height="46" rx="4" fill="#dfe7ec" stroke="#9aa9b3" strokeWidth="2" />
          <path d="M12 44 L30 30 L30 44 L48 30 L48 44 L66 30 L66 44 L88 44" fill="#2f8a43" stroke="#1d6b33" strokeWidth="2" strokeLinejoin="round" />
          <rect x="72" y="16" width="10" height="28" fill="#9aa9b3" />
          <g transform="translate(50 66)" className="ec-spin-slow">
            {[0, 120, 240].map((a) => (
              <path key={a} d="M-3 -12 L6 -12 L10 -4 L14 -7 L12 4 L2 2 L6 -1 L3 -6 L-1 -6 Z" fill="#2f8a43" transform={`rotate(${a})`} />
            ))}
          </g>
          {big && <rect x="16" y="76" width="18" height="12" fill="#e9b949" />}
        </g>
      );
    case "filter":
      return (
        <g>
          {shadow}
          <ellipse cx="34" cy="62" rx="20" ry="9" fill="#5fb6e6" stroke="#2a6fae" strokeWidth="2" />
          <rect x="14" y="62" width="40" height="22" fill="#cfe3ee" />
          <ellipse cx="34" cy="84" rx="20" ry="6" fill="#b5ccd9" />
          <ellipse cx="34" cy="62" rx="12" ry="5" fill="#9fdaf7" className="ec-wave" />
          <rect x="60" y="48" width="26" height="36" rx="4" fill="#dfe7ec" stroke="#9aa9b3" strokeWidth="2" />
          <path d="M54 72 H60" stroke="#2a6fae" strokeWidth="4" />
          {big && <circle cx="73" cy="60" r="6" fill="#2f8a43" />}
        </g>
      );
    case "bike":
      return (
        <g>
          {shadow}
          <rect x="16" y="40" width="68" height="8" rx="3" fill="#2f8a43" />
          <rect x="20" y="48" width="4" height="36" fill="#6b7a86" />
          <rect x="76" y="48" width="4" height="36" fill="#6b7a86" />
          {[0, 1].map((k) => (
            <g key={k} transform={`translate(${k * 30} 0)`}>
              <circle cx="28" cy="76" r="9" fill="none" stroke="#2c3e50" strokeWidth="2.5" />
              <circle cx="48" cy="76" r="9" fill="none" stroke="#2c3e50" strokeWidth="2.5" />
              <path d="M28 76 L36 64 L48 76 M36 64 L44 64" stroke={k ? "#e45b4b" : "#2558c4"} strokeWidth="2.5" fill="none" />
            </g>
          ))}
        </g>
      );
    case "lab":
      return (
        <g>
          {shadow}
          <rect x="18" y="36" width="64" height="52" rx="4" fill="#f4f7f8" stroke="#9aa9b3" strokeWidth="2" />
          <rect x="18" y="30" width="64" height="10" rx="3" fill="#2558c4" />
          <path d="M44 50 V60 L34 78 H66 L56 60 V50 Z" fill="#9fdaf7" stroke="#2a6fae" strokeWidth="2" />
          <path d="M38 72 H62" stroke="#2f8a43" strokeWidth="6" />
          <circle cx="50" cy="44" r="3" fill="#2f8a43" className="ec-glint" />
        </g>
      );
    case "tower":
      return (
        <g>
          {shadow}
          <path d="M38 88 L42 -6 L58 -6 L62 88 Z" fill="#f4f7f8" stroke="#9aa9b3" strokeWidth="2" />
          {[8, 30, 52, 74].map((y) => (
            <ellipse key={y} cx="50" cy={y} rx="16" ry="6" fill="#2f8a43" />
          ))}
          <circle cx="50" cy="-12" r="9" fill="#b4f07f" stroke="#1d6b33" strokeWidth="2" className="ec-glint" />
        </g>
      );
    case "factory2":
    case "factory":
    case "boiler": {
      const clean = b === "factory2" || !active;
      const boiler = b === "boiler" || terrain === "boiler";
      return (
        <g>
          {shadow}
          <rect x="10" y="44" width="80" height="44" rx="3" fill={clean ? "#e6ece9" : "#8f8a80"} stroke={clean ? "#9aa9b3" : "#5f5a52"} strokeWidth="2" />
          {!boiler && <path d="M10 46 L28 32 L28 46 L46 32 L46 46 L64 32 L64 46 L90 46" fill={clean ? "#2f8a43" : "#6f6a60"} />}
          <rect x={boiler ? 56 : 70} y={boiler ? 10 : 16} width="12" height={boiler ? 36 : 30} fill={clean ? "#c9d3dd" : "#5f5a52"} />
          {clean ? (
            <g>
              <rect x="18" y="56" width="22" height="12" fill="#1f3e8a" />
              <rect x={boiler ? 54 : 68} y={boiler ? 8 : 14} width="16" height="6" rx="2" fill="#2f8a43" />
            </g>
          ) : (
            <g className="ec-smoke" fill="#3a3a3a">
              <circle cx={boiler ? 62 : 76} cy={boiler ? 2 : 8} r="9" opacity="0.7" />
              <circle cx={boiler ? 70 : 84} cy={boiler ? -10 : -4} r="12" opacity="0.55" />
            </g>
          )}
          {[22, 44].map((x) => (
            <rect key={x} x={x} y="70" width="14" height="10" fill={clean ? "#9fd3f2" : "#5f5a52"} />
          ))}
        </g>
      );
    }
    default:
      return null;
  }
}
