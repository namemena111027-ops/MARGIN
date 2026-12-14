/**
 * MARGIN mark, redrawn as SVG from the provided logo: a graphite "M" whose
 * inner space holds a rising green bar (the "margin" between income and spending).
 * The M uses currentColor so it works on the dark sidebar and light pages.
 */
export function LogoMark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-12 -12 421 399"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      style={{ flex: 'none' }}
    >
      <polygon
        points="0,0 65,0 199,87 332,0 397,0 397,375 309,375 309,107 199,182 87,107 87,375 0,375"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="18"
        strokeLinejoin="round"
      />
      <polygon points="132,306 262,198 262,375 132,375" fill="var(--brand-green)" stroke="var(--brand-green)" strokeWidth="14" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 28, subtitle = true }: { size?: number; subtitle?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <LogoMark size={size} />
      <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
        <span style={{ fontWeight: 700, letterSpacing: '0.14em', fontSize: 15 }}>MARGIN</span>
        {subtitle && <span style={{ fontSize: 11, opacity: 0.72, letterSpacing: '0.01em', marginTop: 3 }}>Understand where your money goes.</span>}
      </span>
    </span>
  );
}
