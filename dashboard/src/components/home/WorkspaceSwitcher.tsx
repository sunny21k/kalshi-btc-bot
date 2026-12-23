import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { BRANDS } from '../../content/brands';
import { AppLink } from '../layout/AppLink';
import { BrandMark } from '../layout/BrandMark';
import { DomainArtwork } from './DomainArtwork';

export function WorkspaceSwitcher() {
  const [area, setArea] = React.useState<'sports' | 'trading'>('sports');
  const brand = BRANDS[area];
  return <div className={`workspace-switcher switcher-${area}`}><div className="workspace-switcher-tabs" role="group" aria-label="Choose a research area"><button type="button" aria-pressed={area === 'sports'} onClick={() => setArea('sports')}>Sports research</button><button type="button" aria-pressed={area === 'trading'} onClick={() => setArea('trading')}>Trading</button></div><div className="workspace-switcher-identity"><BrandMark brand={area} size={31}/><div><strong>{brand.name}</strong><span>{brand.label}</span></div><span>{area === 'sports' ? '01 / NBA FIRST' : '02 / BTC'}</span></div><DomainArtwork area={area}/><div className="workspace-switcher-bottom"><p>{area === 'sports' ? 'Player logs. Minutes. Prop-line comparisons.' : 'Market replay. Saved rules. Trade records.'}</p><AppLink href={brand.href}>Open {brand.name}<ArrowUpRight size={14}/></AppLink></div></div>;
}
