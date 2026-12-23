import Link from "next/link";

const PAGES = [
  ["/about", "About Goody"],
  ["/privacy", "Privacy"],
  ["/cookies", "Cookies"],
  ["/terms", "Terms"],
] as const;

/** The way to the pages with small print. */
export function SmallPrint({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="About this site" className={`flex flex-wrap justify-center gap-x-5 text-sm text-muted ${className}`}>
      {PAGES.map(([href, name]) => (
        <Link key={href} href={href} prefetch={false} className="flex min-h-11 items-center underline underline-offset-4">
          {name}
        </Link>
      ))}
    </nav>
  );
}
