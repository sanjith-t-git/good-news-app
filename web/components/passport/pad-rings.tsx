/** The rings a pad hangs on. As a button, they bring the sheet before back down. */
export function PadRings({ onBack, first = true }: { onBack?: () => void; first?: boolean }) {
  const rings = Array.from({ length: 9 }, (_, i) => <i key={i} />);
  if (!onBack) return <span className="pad-rings">{rings}</span>;
  return (
    <button type="button" className="pad-rings" aria-label="Sheet before" disabled={first} onClick={onBack}>
      {rings}
    </button>
  );
}
