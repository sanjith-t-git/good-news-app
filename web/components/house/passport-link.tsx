import Link from "next/link";
import { goingFromHouse } from "@/lib/house-visit";
import { play } from "@/lib/sound";
import { menuPicked } from "../page-slide";

/** The way to the passport on a phone, across from the jar. A wide screen has it in the menu. */
export function PassportLink() {
  return (
    <Link
      href="/passport"
      prefetch
      aria-label="Your passport"
      className="house-passport"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        play("page");
        goingFromHouse();
        menuPicked();
      }}
    >
      <svg viewBox="0 0 58 72" aria-hidden="true">
        <g transform="rotate(-7 29 40)">
          <path d="M12 9h36q4 0 4 4v50q0 4-4 4H12z" fill="#fffaf0" stroke="#1d1509" strokeOpacity={0.35} strokeWidth={1.2} />
          <path d="M9 6h36q5 0 5 5v49q0 5-5 5H9q-3 0-3-3V9q0-3 3-3z" fill="#7c2f2a" />
          <path d="M6 9q0-3 3-3h3v59H9q-3 0-3-3z" fill="#5f221f" />
          <circle cx="31" cy="30" r="10.5" fill="#f2be3a" />
          <path d="M25 28.5q6-6 12 0z" fill="#7d5231" />
          <path d="M26 30h10q0 6-5 8-5-2-5-8z" fill="#c98448" />
          <path d="M22 50h18M25 55.5h12" stroke="#f2be3a" strokeWidth={2.4} strokeLinecap="round" />
        </g>
      </svg>
      <span aria-hidden="true">Passport</span>
    </Link>
  );
}
