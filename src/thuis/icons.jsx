export const P = {
  nu: "M13 2.5 4.5 13.5H11l-1 8 8.5-11H12l1-8z",
  lampen: "M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-3.8 11.8c.7.5 1.1 1.3 1.1 2.2h5.4c0-.9.4-1.7 1.1-2.2A6.5 6.5 0 0 0 12 2.5z",
  inzicht: "M4 20V12M9.3 20V6M14.7 20V9.5M20 20V4",
  laden: "M4 16.5V13l2-5.2A2 2 0 0 1 7.9 6.5h8.2A2 2 0 0 1 18 7.8l2 5.2v3.5M3 16.5h18M6.5 16.5v2.5M17.5 16.5v2.5",
  huis: "M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z",
  roomba: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6.5 10h11M12 14.5h.01",
  tv: "M3 5.5h18v11H3zM8 20h8M12 16.5V20",
  vaat: "M5 3h14v18H5zM5 8h14M15.5 14.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z",
  ipad: "M5 2.5h14v19H5zM11 18.5h2",
  nefit: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3 2",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8h.01M11 12h1v5h1",
  heat: "M8 4c-1.5 2 1.5 3 0 5M12 4c-1.5 2 1.5 3 0 5M16 4c-1.5 2 1.5 3 0 5M4 14h16v3a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z",
  weg: "M14 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1H14M10.5 12H21M17.5 8.5 21 12l-3.5 3.5",
  acties: "M7.5 4h9a4 4 0 0 1 0 8h-9a4 4 0 0 1 0-8zM7.5 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7.5 13h9a4 4 0 0 1 0 8h-9a4 4 0 0 1 0-8zM16.5 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  grid: "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z",
  afval: "M4.5 6.5h15M9.5 6.5V4h5v2.5M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6",
  refresh: "M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4",
};

export function Icon({ d, size = 22, sw = 1.8, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>
      <path d={d} />
    </svg>
  );
}

export const Sun = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
export const Moon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M21 13.2A9 9 0 1 1 10.8 3a7 7 0 0 0 10.2 10.2z" />
  </svg>
);
