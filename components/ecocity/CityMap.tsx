"use client";

import { memo } from "react";
import { COLS, type BuildingKey, type Terrain } from "@/lib/ecocity/data";
import type { DistrictState, ScorePart } from "@/lib/ecocity/engine";
import { BuildingArt, Smog, TerrainArt } from "./Art";

export type MapMode =
  | { kind: "idle" }
  | { kind: "build"; key: BuildingKey; valid: Set<number>; target: number | null; parts: ScorePart[]; total: number }
  | { kind: "case"; spots: { i: number; found: boolean; label: string }[] };

const Tile = memo(function Tile({
  i,
  t,
  b,
  p,
  lv,
  fixed,
  selected,
  dim,
  valid,
  target,
  ghost,
  part,
  spot,
  onTap,
}: {
  i: number;
  t: Terrain;
  b: BuildingKey | null;
  p: number;
  lv: number;
  fixed: boolean;
  selected: boolean;
  dim: boolean;
  valid: boolean;
  target: boolean;
  ghost: BuildingKey | null;
  part: number;
  spot: { found: boolean; label: string } | null;
  onTap: (i: number) => void;
}) {
  const art = b ?? (t === "boiler" || t === "factory" ? t : null);
  return (
    <button
      type="button"
      onClick={() => onTap(i)}
      className={`ec-tile relative aspect-square ${dim ? "ec-dim" : ""}`}
      aria-label={`Katak ${i + 1}${b ? `, bino` : ""}`}
      data-row={Math.floor(i / COLS)}
    >
      <svg viewBox="0 -22 100 122" className="pointer-events-none absolute inset-x-0 bottom-0 h-[122%] w-full overflow-visible" aria-hidden>
        <TerrainArt t={t} p={p} fixed={fixed} seed={i + 1} />
        {art && <BuildingArt b={art} lv={lv} terrain={t} active={!(t === "boiler" && fixed)} />}
        {!b && t !== "water" && <Smog p={p} />}
        {ghost && (
          <g opacity="0.75" className="ec-ghost">
            <BuildingArt b={ghost} lv={1} />
          </g>
        )}
        {(valid || target || selected) && (
          <rect
            x="3"
            y="3"
            width="94"
            height="94"
            rx="10"
            fill={target ? "rgb(255 255 255 / 0.18)" : "none"}
            stroke={target ? "#ffffff" : selected ? "#12302a" : "#ffffff"}
            strokeWidth={target || selected ? 5 : 3}
            strokeDasharray={valid && !target ? "8 6" : undefined}
            opacity={valid && !target ? 0.85 : 1}
          />
        )}
      </svg>
      {part !== 0 && (
        <span className={`ec-chip ${part > 0 ? "bg-[#1f7a45]" : "bg-[#c84026]"}`}>{part > 0 ? `+${part}` : part}</span>
      )}
      {spot && (
        <span className={`ec-spot ${spot.found ? "ec-spot-found" : ""}`} title={spot.label}>
          {spot.found ? "✓" : "🔍"}
        </span>
      )}
      {lv > 1 && b && <span className="ec-lv">{"★".repeat(lv - 1)}</span>}
    </button>
  );
});

export function CityMap({
  d,
  isFixed,
  mode,
  selected,
  onTap,
  flash,
}: {
  d: DistrictState;
  isFixed: (t: Terrain) => boolean;
  mode: MapMode;
  selected: number | null;
  onTap: (i: number) => void;
  flash?: number | null;
}) {
  const partMap = new Map<number, number>();
  if (mode.kind === "build" && mode.target !== null) for (const x of mode.parts) partMap.set(x.i, (partMap.get(x.i) ?? 0) + x.v);
  const spotMap = new Map<number, { found: boolean; label: string }>();
  if (mode.kind === "case") for (const s of mode.spots) spotMap.set(s.i, { found: s.found, label: s.label });

  return (
    <div className="ec-board relative rounded-[18px] p-2 sm:p-3">
      <div className="grid gap-[3px] sm:gap-1" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
        {d.tiles.map((tile, i) => {
          const build = mode.kind === "build";
          const valid = build && mode.valid.has(i) && mode.target !== i;
          const target = build && mode.target === i;
          return (
            <Tile
              key={i}
              i={i}
              t={tile.t}
              b={tile.b}
              p={tile.p}
              lv={tile.lv ?? 1}
              fixed={isFixed(tile.t)}
              selected={selected === i || flash === i}
              dim={(build && !mode.valid.has(i)) || (mode.kind === "case" && !spotMap.has(i))}
              valid={valid}
              target={target}
              ghost={target ? mode.key : null}
              part={target ? 0 : partMap.get(i) ?? 0}
              spot={spotMap.get(i) ?? null}
              onTap={onTap}
            />
          );
        })}
      </div>
      {mode.kind === "build" && mode.target !== null && (
        <div className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-[#12302a] px-3.5 py-1.5 text-sm font-semibold text-white shadow-lg">
          {mode.total > 0 ? `+${mode.total} eko-ball` : "0 eko-ball"}
        </div>
      )}
    </div>
  );
}
