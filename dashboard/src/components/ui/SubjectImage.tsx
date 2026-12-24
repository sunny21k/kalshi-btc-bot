type Subject = 'basketball' | 'bitcoin' | 'players' | 'ledger';

export function SubjectImage({ subject, size = 20 }: { subject: Subject; size?: number }) {
  return <img className="subject-image" src={`/illustrations/${subject}.svg`} width={size} height={size} alt="" aria-hidden="true" decoding="async"/>;
}
