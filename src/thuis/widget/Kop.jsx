// Kop van elke widgettegel.
export const SunIco = ({ size = "1em" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" /><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" /></svg>
);

export function Head({ ico, color, children, right }) {
  return (
    <div className="wg-head">
      <span className="wg-ico" style={{ color }}>{ico}</span>
      <span className="wg-label">{children}</span>
      {right && <span className="wg-right">{right}</span>}
    </div>
  );
}
