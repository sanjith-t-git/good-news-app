/**
 * The jar as it stands beside the tree, with a few letters in it. The picture has room above the jar for the
 * open lid: while the jar moves, Safari cuts off anything drawn outside the picture's own box.
 */
export function JarPicture() {
  return (
    <svg viewBox="-12 -34 82 106" aria-hidden="true">
      <path d="M9 13h40q5 3 5 10v33q0 8-8 8H12q-8 0-8-8V23q0-7 5-10z" fill="#cfe3da" opacity={0.72} />
      <g className="jar-small-letters" stroke="#1d1509" strokeOpacity={0.35} strokeWidth={1.2} strokeLinejoin="round">
        <path d="M8 47l17-3 2 13-17 3z" fill="#e9a0a0" />
        <path d="M8 47l10 6 7-9" fill="none" />
        <path d="M29 46l17 1-1 13-17-1z" fill="#f2be3a" />
        <path d="M29 46l8 8 9-7" fill="none" />
        <path d="M17 34l16 5-4 12-16-5z" fill="#fffaf0" />
        <path d="M17 34l5 9 11-4" fill="none" />
        <path d="M34 34l15-5 4 12-15 5z" fill="#8fb7c9" />
        <path d="M34 34l10 4 5-9" fill="none" />
      </g>
      <path d="M9 13h40q5 3 5 10v33q0 8-8 8H12q-8 0-8-8V23q0-7 5-10z" fill="none" stroke="#fffaf0" strokeWidth={2.4} />
      <path d="M9 14q20 4 40 0" fill="none" stroke="#d4573f" strokeWidth={2.6} />
      <g className="jar-small-lid">
        <rect x={9} y={3} width={40} height={9} rx={2.5} fill="#9a6a42" />
        <path d="M9 7.5h40" stroke="#7d5231" strokeWidth={1.2} />
      </g>
    </svg>
  );
}
