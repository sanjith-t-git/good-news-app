const PATHS = {
  person: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6" />
    </>
  ),
  sound: <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />,
  theme: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M12 7.5v6M9.3 11l2.7 2.7 2.7-2.7" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5Z" />
    </>
  ),
  house: <path d="M4 11.5 12 4.5l8 7M6 10v9.5h12V10M10 19.5v-5h4v5" />,
  jar: <path d="M8 3h8v3H8zM7.5 6h9l1.5 3.5V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9.5z" />,
  mark: <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />,
  passport: (
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <circle cx="12" cy="10" r="3.4" />
      <path d="M9 17.5h6" />
    </>
  ),
  back: <path d="M15 5l-7 7 7 7" />,
  share: <path d="M12 15V4M8 7.5 12 4l4 3.5M6 12v7h12v-7" />,
  down: <path d="M7 10l5 5 5-5" />,
  pin: (
    <>
      <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </>
  ),
  out: <path d="M9 6h9v9M18 6 7 17" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3.6 6 3.6 9s-.6 6-3.6 9c-3-3-3.6-6-3.6-9s.6-6 3.6-9z" />
    </>
  ),
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />,
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  sort: <path d="M8 5v14M4.5 15.5 8 19l3.5-3.5M16 19V5M12.5 8.5 16 5l3.5 3.5" />,
  // One story filling the screen: its picture, then its words.
  reels: (
    <>
      <rect x="5" y="2.5" width="14" height="19" rx="3" />
      <path d="M5 12.5c3-1.8 5 1.4 8 .4 2.4-.8 3.6-1.2 6-.6M8.7 17.4h5" />
    </>
  ),
  // Cards in columns, the first one wider.
  grid: (
    <>
      <rect x="3.5" y="4" width="10.5" height="7" rx="1.8" />
      <rect x="17" y="4" width="3.5" height="7" rx="1.4" />
      <rect x="3.5" y="14" width="4.7" height="6" rx="1.4" />
      <rect x="11" y="14" width="9.5" height="6" rx="1.8" />
    </>
  ),
  // A list, and the open story beside it.
  beside: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.6" />
      <path d="M10 4v16M5.8 8.5h1.6M5.8 12h1.6M5.8 15.5h1.6" />
    </>
  ),
  // A lead story with smaller ones under it.
  list: (
    <>
      <rect x="4" y="3.5" width="16" height="8.5" rx="2.2" />
      <path d="M4 16.2h16M4 20.5h10" />
    </>
  ),
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2.2 2.2 0 0 0 4 0" />,
  bellOff: <path d="M8 6.6A6 6 0 0 1 18 11v4M6 10.5v6L4.5 18H17M10 20.5a2.2 2.2 0 0 0 4 0M4 4l16 16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
};

export function Icon({
  name,
  size = 22,
  weight = 1.8,
}: {
  name: keyof typeof PATHS;
  size?: number;
  weight?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {PATHS[name]}
    </svg>
  );
}
