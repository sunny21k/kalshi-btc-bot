import { useState } from 'react';
import { nbaHeadshot } from '../../lib/nbaFeed';
import { SubjectSilhouette } from '../ui/SubjectSilhouette';

type Props = { src?: string | null; size?: number; loading?: 'eager' | 'lazy' };

export function NbaPlayerAvatar({ src, size = 26, loading = 'lazy' }: Props) {
  const source = nbaHeadshot(src);
  const [failedSource, setFailedSource] = useState<string | null>(null);

  return <span className="nba-player-avatar" style={{ width: size, height: size }} aria-hidden="true">
    {source && source !== failedSource
      ? <img key={source} src={source} alt="" width={size} height={size} loading={loading} decoding="async" referrerPolicy="no-referrer" onError={() => setFailedSource(source)}/>
      : <SubjectSilhouette subject="players" size={Math.round(size * .72)}/>}
  </span>;
}
