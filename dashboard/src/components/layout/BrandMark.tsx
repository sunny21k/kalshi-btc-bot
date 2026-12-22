import type { BrandKey } from '../../content/brands';

export function BrandMark({ brand = 'hub', size = 30, className = '' }: { brand?: BrandKey; size?: number; className?: string }) {
  return <svg className={`brand-mark brand-mark-${brand} ${className}`} width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
    {brand === 'hub' ? <><path d="M5 6h10l16 24H21L5 6Z" fill="currentColor"/><path d="m29 6-7 10M14 22l-7 8" stroke="currentColor" strokeWidth="4" strokeLinecap="square"/></> : brand === 'sports' ? <><circle cx="18" cy="18" r="14" stroke="currentColor" strokeWidth="2"/><path d="M4 18h28M18 4v28M8 8c12 5 12 15 0 20M28 8c-12 5-12 15 0 20" stroke="currentColor" strokeWidth="1.5"/></> : <><path d="M7 8v21M18 4v24M29 7v20" stroke="currentColor" strokeWidth="1.5"/><path d="M4 16h6v9H4zM15 8h6v14h-6zM26 12h6v8h-6z" fill="currentColor"/><path d="M4 33h28" stroke="currentColor" strokeWidth="1.5"/></>}
  </svg>;
}
