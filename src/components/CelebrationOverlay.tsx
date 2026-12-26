import { useState, type ReactNode } from "react";

// Plein écran festif (anniversaires, Nouvel An) : grand texte, confettis, bouton.
export default function CelebrationOverlay({ label, compact = false, buttonLabel = "Voir mes résultats", onClose, children }: {
  label: string;
  /** Réduit le grand texte pour laisser la place à `children`. */
  compact?: boolean;
  buttonLabel?: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  const colors = ["#fbbf24", "#f472b6", "#60a5fa", "#34d399", "#a78bfa", "#f87171"];
  // Tiré une seule fois : l'overlay se re-rend quand le bilan annuel arrive.
  const [confetti] = useState(() => Array.from({ length: 80 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 1.5,
    duration: 2.5 + Math.random() * 2,
    color: colors[i % colors.length],
    size: 6 + Math.random() * 8,
    rotate: Math.random() * 360,
  })));
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(11,17,32,0.92)",
        zIndex: 50,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: compact ? "0.9rem" : "1.5rem",
        overflow: "hidden",
        padding: "1rem",
      }}
    >
      <style>{`
        @keyframes confetti-fall {
          0% { transform: translateY(-20vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(110vh) rotate(720deg); opacity: 0.8; }
        }
        @keyframes sixty-pop {
          0% { transform: scale(0.2) rotate(-15deg); opacity: 0; }
          60% { transform: scale(1.15) rotate(5deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes sixty-glow {
          0%, 100% { filter: drop-shadow(0 0 25px rgba(251,191,36,0.6)); }
          50% { filter: drop-shadow(0 0 50px rgba(251,191,36,1)); }
        }
        @keyframes msg-fade {
          0% { opacity: 0; transform: translateY(15px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      {confetti.map((c, i) => (
        <span
          key={i}
          style={{
            position: "absolute",
            left: `${c.left}%`,
            top: 0,
            width: `${c.size}px`,
            height: `${c.size * 0.4}px`,
            background: c.color,
            transform: `rotate(${c.rotate}deg)`,
            animation: `confetti-fall ${c.duration}s ${c.delay}s linear infinite`,
            borderRadius: "1px",
          }}
        />
      ))}
      <div
        style={{
          fontSize: compact ? "4.2rem" : "clamp(5rem, 22vw, 9rem)",
          fontWeight: 900,
          background: "linear-gradient(135deg, #fbbf24 0%, #f472b6 50%, #60a5fa 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
          lineHeight: 1,
          letterSpacing: "-0.02em",
          animation: "sixty-pop 0.9s cubic-bezier(0.34,1.56,0.64,1) both, sixty-glow 2.5s ease-in-out 0.9s infinite",
        }}
      >
        {label}
      </div>
      {children}
      <button
        onClick={onClose}
        style={{
          marginTop: compact ? 0 : "0.5rem",
          padding: "0.75rem 2rem",
          borderRadius: "999px",
          background: "white",
          color: "#0b1120",
          border: "none",
          fontWeight: 700,
          fontSize: "0.95rem",
          cursor: "pointer",
          animation: "msg-fade 0.6s ease-out 1.1s both",
          zIndex: 1,
        }}
      >
        {buttonLabel}
      </button>
    </div>
  );
}
