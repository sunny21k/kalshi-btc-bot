import { BrandMark } from './BrandMark';

export function LogoMark({ size = 30, className = '' }: { size?: number; className?: string }) {
  return <BrandMark brand="trading" size={size} className={className}/>;
}
