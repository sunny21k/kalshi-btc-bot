export function LogoMark({ size = 30, className = '' }: { size?: number; className?: string }) {
  return <svg className={`logo-mark ${className}`} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true"><rect x="1" y="1" width="34" height="34" rx="2" stroke="currentColor" strokeOpacity=".4"/><path d="M10 7v22M26 8L15 18l11 10" stroke="currentColor" strokeWidth="3" strokeLinecap="square"/><path d="M7 12h6v11H7z" fill="currentColor"/><path d="M18 7h8M19 29h7" stroke="currentColor" strokeWidth="1" strokeOpacity=".5"/></svg>;
}
