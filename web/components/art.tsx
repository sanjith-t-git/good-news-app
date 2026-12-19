import type { Picture } from "@/lib/present";

/** Paper-cut pictures illustrate a story's subject and are not photos of it, so they carry no
 * text for screen readers. */
export function Art({
  name,
  className,
  eager = false,
}: {
  name: Picture;
  className: string;
  eager?: boolean;
}) {
  return (
    <span className={`art ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={`/art/${name}.svg`} alt="" width={360} height={220} loading={eager ? "eager" : "lazy"} />
    </span>
  );
}
