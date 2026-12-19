/** Goody's acorn. Takes its line color from the text around it. */
export function Acorn({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" stroke="currentColor" strokeWidth="2">
      <path data-part="stem" d="M16 6Q16 3 19.5 2" fill="none" strokeLinecap="round" />
      <path data-part="nut" d="M8 14Q8 27 16 29.5 24 27 24 14Z" fill="#d08a4e" strokeLinejoin="round" />
      <path data-part="cap" d="M4.5 14.5Q5 6 16 6 27 6 27.5 14.5Z" fill="#8a5a3a" strokeLinejoin="round" />
    </svg>
  );
}
