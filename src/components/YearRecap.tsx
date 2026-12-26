import type { ReactNode } from "react";
import type { YearStats } from "../lib/api";
import { newYearMode } from "../lib/dailyModes";
import CelebrationOverlay from "./CelebrationOverlay";

const n = (v: number) => v.toLocaleString("fr-FR");

function fmtPlayTime(secs: number): string {
  const min = Math.round(secs / 60);
  if (min < 60) return `${min} min`;
  return `${n(Math.floor(min / 60))} h ${String(min % 60).padStart(2, "0")}`;
}

interface Props {
  year: number;
  name: string;
  /** undefined = chargement, null = pas assez de défis (ou stats indisponibles) */
  stats: YearStats | null | undefined;
  buttonLabel: string;
  onClose: () => void;
}

export default function YearRecap({ year, name, stats, buttonLabel, onClose }: Props) {
  return (
    <CelebrationOverlay label={String(year + 1)} compact={!!stats} buttonLabel={buttonLabel} onClose={onClose}>
      {stats ? (
        <StatsCard year={year} name={name} stats={stats} />
      ) : (
        <p style={{ color: "#e2e8f0", fontSize: "0.95rem", textAlign: "center", zIndex: 1 }}>
          {stats === undefined ? `On retrouve ton année ${year}…` : "Meilleurs vœux, et à demain sur Griddle."}
        </p>
      )}
    </CelebrationOverlay>
  );
}

function StatsCard({ year, name, stats }: { year: number; name: string; stats: YearStats }) {
  const palette = newYearMode.palette;
  const rows: [string, ReactNode][] = [
    ["Mots trouvés", n(stats.words)],
    ["Trouvés par toi seul", n(stats.soloWords)],
    ["Mots de 8 lettres ou plus", n(stats.longWords)],
    ["Pyramides complètes", n(stats.completed)],
  ];
  if (stats.beatenPct !== null) rows.push(["Adversaires battus", `${stats.beatenPct} %`]);
  rows.push(["Temps de jeu", fmtPlayTime(stats.playSecs)]);
  if (stats.favoriteHour !== null) rows.push(["Ton heure préférée", stats.favoriteHour === 0 ? "minuit" : `${stats.favoriteHour} h`]);

  return (
    <div
      style={{
        width: "100%",
        maxWidth: "22rem",
        background: `${palette.cardBg}, #0f172a`,
        border: palette.cardBorder,
        borderRadius: "1.5rem",
        padding: "1rem 1.25rem 0.8rem",
        zIndex: 1,
        color: "#f1f5f9",
        fontSize: "0.88rem",
        animation: "msg-fade 0.6s ease-out both",
      }}
    >
      <p style={{ fontSize: "0.8rem", fontWeight: 600, color: palette.accentSoft }}>
        Ton année {year}{name ? `, ${name}` : ""}
      </p>
      <p style={{ display: "flex", alignItems: "baseline", gap: "0.6rem", margin: "0.2rem 0 0.7rem", fontSize: "1rem" }}>
        <span style={{ fontSize: "2.8rem", fontWeight: 900, lineHeight: 1, color: palette.accent, fontVariantNumeric: "tabular-nums" }}>
          {n(stats.played)}
        </span>
        défis joués
      </p>
      <dl style={{ margin: 0 }}>
        {rows.map(([label, value]) => (
          <div
            key={label}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "0.75rem",
              padding: "0.4rem 0",
              borderTop: palette.slotBorder,
              whiteSpace: "nowrap",
            }}
          >
            <dt style={{ color: "#cbd5e1" }}>{label}</dt>
            <dd style={{ margin: 0, fontWeight: 700, color: "white", fontVariantNumeric: "tabular-nums" }}>{value}</dd>
          </div>
        ))}
      </dl>
      {stats.rival && (
        <div style={{ borderTop: palette.slotBorder, paddingTop: "0.5rem" }}>
          <p style={{ fontWeight: 700, color: palette.accent }}>Ton rival : {stats.rival.name}</p>
          <p style={{ color: "#cbd5e1", fontSize: "0.82rem", marginTop: "0.1rem" }}>
            {stats.rival.days} jours côte à côte au classement, {stats.rival.ahead} fois devant
          </p>
        </div>
      )}
    </div>
  );
}
