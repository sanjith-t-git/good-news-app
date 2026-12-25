/**
 * The passport as it stands beside the tree. Its cover opens on a page with stamps. The picture has room around the
 * book for that: while it moves, Safari cuts off anything drawn outside the picture's own box.
 */
export function PassportPicture() {
  return (
    <svg viewBox="-14 -16 86 104" aria-hidden="true">
      <g transform="rotate(-7 29 40)">
        <path d="M12 9h36q4 0 4 4v50q0 4-4 4H12z" fill="#fffaf0" stroke="#1d1509" strokeOpacity={0.35} strokeWidth={1.2} />
        <g className="passport-small-stamps" fill="none" strokeWidth={1.8} strokeLinecap="round">
          <circle cx="27" cy="23" r="8" stroke="#3f7d5c" />
          <path d="M23 23h8" stroke="#3f7d5c" />
          <path d="M31 36l14 3-2.5 11-14-3z" stroke="#c0563c" strokeLinejoin="round" />
          <path d="M34 42l6 1.3" stroke="#c0563c" />
          <path d="M19 58h22" stroke="#d9c9a6" />
        </g>
        <path d="M9 6h3v59H9q-3 0-3-3V9q0-3 3-3z" fill="#5f221f" />
        <g className="passport-small-cover">
          <path d="M12 6h33q5 0 5 5v49q0 5-5 5H12z" fill="#7c2f2a" />
          <circle cx="31" cy="30" r="10.5" fill="#f2be3a" />
          <path d="M25 28.5q6-6 12 0z" fill="#7d5231" />
          <path d="M26 30h10q0 6-5 8-5-2-5-8z" fill="#c98448" />
          <path d="M22 50h18M25 55.5h12" stroke="#f2be3a" strokeWidth={2.4} strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}
