import { WideForest } from "./wide-forest";

/** The paper-cut forest at the bottom of a page header. Colors follow the theme. */
export function Treeline() {
  return (
    <>
      <Trees className="absolute inset-x-0 -bottom-9 h-[238px] w-full tablet:hidden" />
      <WideForest className="absolute -bottom-9 left-0 hidden h-[238px] w-[3250px] max-w-none tablet:block" />
    </>
  );
}

/** As wide as a phone, or as the menu at the side. */
export function Trees({ className, id = "trees" }: { className: string; /** Its own for each one on a page. */ id?: string }) {
  const url = `url(#${id})`;
  return (
    <svg viewBox="0 0 360 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className}>
      <defs>
        <filter id={id} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0.8" dy="2.2" stdDeviation="1.5" floodColor="#1d1509" floodOpacity="0.36" />
        </filter>
      </defs>
      <circle cx="300" cy="84" r="32" fill="var(--sky-light)" filter={url} />
      <path d="M-10 96 Q70 66 160 88 T400 70 L400 220 L-10 220 Z" fill="var(--tree-1)" filter={url} />
      <path d="M14 60 L20.5 75.8 L17.3 75.8 L23.5 88.2 L18.8 88.2 L25.9 100.9 L2.1 100.9 L9.2 88.2 L4.5 88.2 L10.7 75.8 L7.5 75.8 Z" fill="var(--tree-1)" filter={url} />
      <path d="M40 50 L48.0 69.4 L44.1 69.4 L51.7 84.6 L45.8 84.6 L54.6 100.2 L25.4 100.2 L34.2 84.6 L28.3 84.6 L35.9 69.4 L32.0 69.4 Z" fill="var(--tree-1)" filter={url} />
      <path d="M64 62 L70.2 77.1 L67.2 77.1 L73.1 88.9 L68.5 88.9 L75.3 101.1 L52.7 101.1 L59.5 88.9 L54.9 88.9 L60.8 77.1 L57.8 77.1 Z" fill="var(--tree-1)" filter={url} />
      <path d="M120 64 L125.9 78.4 L123.0 78.4 L128.6 89.6 L124.3 89.6 L130.8 101.2 L109.2 101.2 L115.7 89.6 L111.4 89.6 L117.0 78.4 L114.1 78.4 Z" fill="var(--tree-1)" filter={url} />
      <path d="M224 62 L230.2 77.1 L227.2 77.1 L233.1 88.9 L228.5 88.9 L235.3 101.1 L212.7 101.1 L219.5 88.9 L214.9 88.9 L220.8 77.1 L217.8 77.1 Z" fill="var(--tree-1)" filter={url} />
      <path d="M246 54 L253.4 72.0 L249.8 72.0 L256.8 86.0 L251.4 86.0 L259.5 100.5 L232.5 100.5 L240.6 86.0 L235.2 86.0 L242.2 72.0 L238.6 72.0 Z" fill="var(--tree-1)" filter={url} />
      <path d="M345 56 L352.1 73.3 L348.6 73.3 L355.4 86.7 L350.2 86.7 L358.0 100.6 L332.0 100.6 L339.8 86.7 L334.6 86.7 L341.4 73.3 L337.9 73.3 Z" fill="var(--tree-1)" filter={url} />
      <path d="M330 68 L335.3 81.0 L332.7 81.0 L337.8 91.0 L333.9 91.0 L339.7 101.5 L320.3 101.5 L326.1 91.0 L322.2 91.0 L327.3 81.0 L324.7 81.0 Z" fill="var(--tree-1)" filter={url} />
      <path d="M-10 128 Q90 98 200 122 T400 108 L400 220 L-10 220 Z" fill="var(--tree-2)" filter={url} />
      <path d="M88 74 L96.6 94.9 L92.4 94.9 L100.5 111.1 L94.3 111.1 L103.7 127.9 L72.3 127.9 L81.7 111.1 L75.5 111.1 L83.6 94.9 L79.4 94.9 Z" fill="var(--tree-2)" filter={url} />
      <path d="M106 56 L117.3 83.4 L111.7 83.4 L122.4 104.6 L114.2 104.6 L126.5 126.7 L85.5 126.7 L97.8 104.6 L89.6 104.6 L100.3 83.4 L94.7 83.4 Z" fill="var(--tree-2)" filter={url} />
      <path d="M180 82 L187.4 100.0 L183.8 100.0 L190.8 114.0 L185.4 114.0 L193.5 128.5 L166.5 128.5 L174.6 114.0 L169.2 114.0 L176.2 100.0 L172.6 100.0 Z" fill="var(--tree-2)" filter={url} />
      <path d="M196 64 L206.1 88.5 L201.1 88.5 L210.7 107.5 L203.3 107.5 L214.4 127.2 L177.6 127.2 L188.7 107.5 L181.3 107.5 L190.9 88.5 L185.9 88.5 Z" fill="var(--tree-2)" filter={url} />
      <path d="M290 72 L298.9 93.6 L294.5 93.6 L303.0 110.4 L296.5 110.4 L306.2 127.8 L273.8 127.8 L283.5 110.4 L277.0 110.4 L285.5 93.6 L281.1 93.6 Z" fill="var(--tree-2)" filter={url} />
      <path d="M312 52 L323.9 80.8 L318.0 80.8 L329.3 103.2 L320.6 103.2 L333.6 126.4 L290.4 126.4 L303.4 103.2 L294.7 103.2 L306.0 80.8 L300.1 80.8 Z" fill="var(--tree-2)" filter={url} />
      <path d="M336 76 L344.3 96.2 L340.2 96.2 L348.1 111.8 L342.0 111.8 L351.1 128.1 L320.9 128.1 L330.0 111.8 L323.9 111.8 L331.8 96.2 L327.7 96.2 Z" fill="var(--tree-2)" filter={url} />
      <path d="M-10 156 Q80 128 180 150 T400 138 L400 220 L-10 220 Z" fill="var(--tree-3)" filter={url} />
      <path d="M10 96 L19.5 119.0 L14.8 119.0 L23.8 137.0 L16.9 137.0 L27.3 155.5 L-7.3 155.5 L3.1 137.0 L-3.8 137.0 L5.2 119.0 L0.5 119.0 Z" fill="var(--tree-3)" filter={url} />
      <path d="M34 72 L47.1 103.7 L40.7 103.7 L53.0 128.3 L43.5 128.3 L57.8 153.8 L10.2 153.8 L24.5 128.3 L15.0 128.3 L27.3 103.7 L20.9 103.7 Z" fill="var(--tree-3)" filter={url} />
      <path d="M58 100 L66.9 121.6 L62.5 121.6 L71.0 138.4 L64.5 138.4 L74.2 155.8 L41.8 155.8 L51.5 138.4 L45.0 138.4 L53.5 121.6 L49.1 121.6 Z" fill="var(--tree-3)" filter={url} />
      <path d="M142 104 L150.3 124.2 L146.2 124.2 L154.1 139.8 L148.0 139.8 L157.1 156.1 L126.9 156.1 L136.0 139.8 L129.9 139.8 L137.8 124.2 L133.7 124.2 Z" fill="var(--tree-3)" filter={url} />
      <path d="M160 86 L171.0 112.6 L165.6 112.6 L176.0 133.4 L168.0 133.4 L180.0 154.8 L140.0 154.8 L152.0 133.4 L144.0 133.4 L154.4 112.6 L149.0 112.6 Z" fill="var(--tree-3)" filter={url} />
      <path d="M254 106 L262.0 125.4 L258.1 125.4 L265.7 140.6 L259.8 140.6 L268.6 156.2 L239.4 156.2 L248.2 140.6 L242.3 140.6 L249.9 125.4 L246.0 125.4 Z" fill="var(--tree-3)" filter={url} />
      <path d="M352 88 L362.7 113.9 L357.4 113.9 L367.6 134.1 L359.8 134.1 L371.4 155.0 L332.6 155.0 L344.2 134.1 L336.4 134.1 L346.6 113.9 L341.3 113.9 Z" fill="var(--tree-3)" filter={url} />
      <path d="M-10 182 Q90 156 200 178 T400 166 L400 230 L-10 230 Z" fill="var(--bg)" filter={url} />
      <path d="M-10 182 Q90 156 200 178 T400 166 L400 230 L-10 230 Z" fill="var(--bg)" />
    </svg>
  );
}
