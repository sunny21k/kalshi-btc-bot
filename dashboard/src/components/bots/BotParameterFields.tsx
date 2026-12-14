import type { BotPreferences } from '../../types/bots';
import type { EntryChecksDraft, ScalpSettingsDraft, SettingsDraft } from '../../lib/botSettings';

type Props = { id: string; initial: BotPreferences; draft: SettingsDraft; onChange: (draft: SettingsDraft) => void };

function NumberField({ id, label, value, onChange, min, max, step = '.01', note }: {
  id: string; label: string; value: string; onChange: (value: string) => void; min: string; max?: string; step?: string; note?: string;
}) {
  return <label className="rule-field" htmlFor={id}><span>{label}</span><input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={event => onChange(event.target.value)} />{note && <small>{note}</small>}</label>;
}

export function GeneralParameterFields({ id, initial, draft, onChange }: Props) {
  const scalp = (key: keyof ScalpSettingsDraft, value: string) => onChange({ ...draft, scalpSettings: { ...draft.scalpSettings, [key]: value } });
  return <>
    <div className="settings-field-grid">
      {initial.pollSeconds !== undefined && <NumberField id={`${id}-poll-seconds`} label="Poll interval (seconds)" min="1" max="60" step="1" value={draft.pollSeconds} onChange={pollSeconds => onChange({ ...draft, pollSeconds })} />}
      {initial.scalpSettings && <>
        <NumberField id={`${id}-scalp-contracts`} label="Contracts per entry" min="1" max="100000" step="1" value={draft.scalpSettings.contracts} onChange={value => scalp('contracts', value)} />
        <NumberField id={`${id}-scalp-cooldown`} label="Cooldown after exit (seconds)" min="0" max="3600" value={draft.scalpSettings.cooldownSeconds} onChange={value => scalp('cooldownSeconds', value)} />
        <NumberField id={`${id}-scalp-cutoff`} label="Minimum time left (seconds)" min="0" max="900" value={draft.scalpSettings.minSecondsRemaining} onChange={value => scalp('minSecondsRemaining', value)} />
      </>}
    </div>
    {initial.scalpSettings && <fieldset className="settings-side-options"><legend>Allowed sides</legend>{(['YES', 'NO'] as const).map(side => <label key={side}><input type="checkbox" checked={draft.scalpSettings.allowedSides.includes(side)} onChange={event => onChange({ ...draft, scalpSettings: { ...draft.scalpSettings, allowedSides: event.target.checked ? [...draft.scalpSettings.allowedSides, side] : draft.scalpSettings.allowedSides.filter(value => value !== side) } })} />{side}</label>)}</fieldset>}
  </>;
}

export function EntryCheckFields({ id, draft, onChange }: Omit<Props, 'initial'>) {
  const change = (key: keyof EntryChecksDraft, value: string | boolean) => onChange({ ...draft, entryChecks: { ...draft.entryChecks, [key]: value } });
  return <>
    <div className="settings-field-grid">
      <NumberField id={`${id}-max-spread`} label="Maximum spread (¢)" min="0" max="100" value={draft.entryChecks.maxSpreadCents} onChange={value => change('maxSpreadCents', value)} />
      <NumberField id={`${id}-confirmation-polls`} label="Confirmation polls" min="1" max="100" step="1" value={draft.entryChecks.confirmationPolls} onChange={value => change('confirmationPolls', value)} />
      <NumberField id={`${id}-entry-cutoff`} label="Entry cutoff (seconds left)" min="0" max="899" value={draft.entryChecks.minSecondsRemaining} onChange={value => change('minSecondsRemaining', value)} />
      <NumberField id={`${id}-max-chase`} label="Maximum ask increase (¢)" min="0" max="100" value={draft.entryChecks.maxAskChaseCents} onChange={value => change('maxAskChaseCents', value)} />
      <NumberField id={`${id}-max-reversal`} label="Maximum BTC reversal ($)" min=".01" max="1000000" value={draft.entryChecks.maxReversalDollars} onChange={value => change('maxReversalDollars', value)} />
    </div>
    <label className="settings-check-option"><input type="checkbox" checked={draft.entryChecks.requireMomentum} onChange={event => change('requireMomentum', event.target.checked)} /><span>Require matching BTC momentum</span></label>
  </>;
}

export function ScalpExitFields({ id, draft, onChange }: Omit<Props, 'initial'>) {
  const change = (key: keyof ScalpSettingsDraft, value: string) => onChange({ ...draft, scalpSettings: { ...draft.scalpSettings, [key]: value } });
  return <div className="settings-field-grid">
    <NumberField id={`${id}-scalp-stop-loss`} label="Stop loss ($)" min=".01" max="1000000" note="Total position" value={draft.scalpSettings.stopLossDollars} onChange={value => change('stopLossDollars', value)} />
    <NumberField id={`${id}-trailing-activation`} label="Trailing activation ($)" min=".01" max="1000000" note="Total position profit" value={draft.scalpSettings.trailingActivationDollars} onChange={value => change('trailingActivationDollars', value)} />
    <NumberField id={`${id}-trailing-giveback`} label="Trailing giveback ($)" min=".01" max="1000000" note="Drop from peak position profit" value={draft.scalpSettings.trailingGivebackDollars} onChange={value => change('trailingGivebackDollars', value)} />
  </div>;
}
