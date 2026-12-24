type Props = { subject: 'basketball' | 'players' | 'ledger'; size?: number };
export function SubjectSilhouette({ subject, size = 20 }: Props) {
  return <svg className="subject-silhouette" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    {subject === 'players' ? <><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/></> : subject === 'ledger' ? <path fillRule="evenodd" d="M5 2h14a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm2 4v2h10V6zm0 5v2h10v-2zm0 5v2h6v-2z"/> : <><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2v20M4 5c9 0 15 6 15 15M20 4C11 4 4 11 4 20" fill="none" stroke="var(--panel-bg)" strokeWidth="1.3"/></>}
  </svg>;
}
