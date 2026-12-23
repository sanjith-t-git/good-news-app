import { pictureWords } from "@/lib/picture-words";
import type { Picture } from "@/lib/present";

/** A paper-cut picture. It illustrates a story's subject and is not a photo of it. */
export function Art({
  name,
  className,
  eager = false,
  alt = pictureWords(name),
}: {
  name: Picture;
  className: string;
  eager?: boolean;
  /** Empty where the picture is only decoration. */
  alt?: string;
}) {
  return (
    <span className={`art ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing */}
      <img src={`/art/${name}.svg`} alt={alt} width={360} height={220} loading={eager ? "eager" : "lazy"} />
    </span>
  );
}
