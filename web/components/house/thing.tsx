import { shapeOf, type Thing } from "@/lib/house";

export function Parcel({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 92" aria-hidden="true" className={className}>
      <path d="M8 34h84v56H8z" fill="#b98552" />
      <path d="M8 34h84v12H8z" fill="#8a5f38" opacity={0.5} />
      <path d="M3 24h94v17H3z" fill="#cc9a64" />
      <path d="M42 24h16v66H42z" fill="#d4573f" />
      <path d="M50 24C30 22 18 4 30 3S48 12 50 24C52 12 58 2 70 3S70 22 50 24z" fill="#d4573f" />
      <path d="M50 24C38 20 28 8 32 8s16 8 18 16c2-8 14-16 18-16s-6 12-18 16z" fill="#a93f2c" />
    </svg>
  );
}

/** The file for a thing, and its size. A picture without a cut-out is shown whole. */
export function pictureOf(thing: Thing) {
  const shape = thing.kind === "souvenir" ? shapeOf(thing.picture) : null;
  const [width, height] = shape ?? [360, 220];
  return { src: `/${shape ? "souvenirs" : "art"}/${thing.picture}.svg`, width, height, framed: !shape };
}

/** A souvenir stands on its own, a keepsake is a small picture in a frame, and a story that is
 * still going is wrapped up. Sized by the class names of the place it stands in. */
export function ThingPicture({ thing }: { thing: Thing }) {
  if (thing.kind === "parcel") return <Parcel className="thing-parcel" />;
  const { src, width, height, framed } = pictureOf(thing);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small SVG files need no resizing
    <img
      src={src}
      alt=""
      width={width}
      height={height}
      className={framed ? "thing-framed" : "thing-souvenir"}
    />
  );
}
