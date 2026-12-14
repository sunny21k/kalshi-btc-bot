import React from 'react';
import { Plus, SlidersHorizontal, Coins, ListChecks, ShieldCheck, Save, RotateCcw, Loader2 } from 'lucide-react';
import type { BotStatus } from '../../types/bots';
import { saveBotSettings } from '../../api/dashboard';
import { draftEntryRules, newRule, reorderRule, serializeSettings, settingsDraft } from '../../lib/botSettings';
import { ruleObservation } from '../../lib/ruleEvaluation';
import { fmtDateTime } from '../../utils/format';
import { botDisplayName } from '../../content/bots';
import { PopupCard } from '../layout/PopupCard';
import { EntryRuleEditor } from './EntryRuleEditor';
import { EntryPriceSettings } from './EntryPriceSettings';
import { GeneralParameterFields, EntryCheckFields, ScalpExitFields } from './BotParameterFields';

type SettingsSection = 'general' | 'rules' | 'checks';

export function BotSettings({ bot, onClose, onSaved, initialSection = 'general' }: { bot: BotStatus; onClose: () => void; onSaved?: () => Promise<void>; initialSection?: SettingsSection }) {
  const initial = bot.settings;
  const [draft, setDraft] = React.useState(() => initial ? settingsDraft(initial) : null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [active, setActive] = React.useState<SettingsSection>(initialSection);
  const scalp = bot.id === 'scalp_paper';
  const observation = ruleObservation(bot.runtime, draft ? draftEntryRules(draft) : [], Date.now(),
    initial?.entryChecks && draft ? { ...draft.entryChecks, confirmationPolls: Number(draft.entryChecks.confirmationPolls) } : undefined);
  const dirty = !!draft && !!initial && JSON.stringify(draft) !== JSON.stringify(settingsDraft(initial));
  const running = bot.running || bot.runtime?.processAlive;
  const sections = [{ id: 'general', label: 'Trading', Icon: Coins }, { id: 'rules', label: 'Entry rules', Icon: ListChecks },
    { id: 'checks', label: scalp ? 'Exits' : 'Entry checks', Icon: ShieldCheck }] as const;
  const change: typeof setDraft = value => { setNotice(''); setError(''); setDraft(value); };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!initial || !draft) return;
    setError(''); setNotice('');
    try {
      const settings = serializeSettings(draft, initial);
      setBusy(true);
      const response = await saveBotSettings(bot.id, settings);
      setDraft(settingsDraft(response.settings));
      setNotice('Settings saved. They apply the next time this bot starts.');
      try { await onSaved?.(); }
      catch { setNotice('Settings saved. The dashboard will pick them up on its next refresh.'); }
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not save settings.'); }
    finally { setBusy(false); }
  };

  return <PopupCard title="Bot settings" subtitle={`${botDisplayName(bot)} · ${bot.mode === 'live' ? 'Real money' : 'Paper only'}`} closeLabel="Close bot settings" onClose={onClose} className="bot-settings-dialog" icon={<SlidersHorizontal size={21} />}>
    {!draft || !initial ? <p className="bot-details-note">Restart the dashboard server to load editable settings.</p> : <form className="bot-settings-form" onSubmit={save} noValidate>
      <div className="settings-state"><span className={dirty ? 'settings-dirty' : 'muted-text'}>{dirty ? 'Unsaved changes' : 'Saved configuration'}</span><span>{running ? 'Running · changes apply on next start' : 'Stopped · ready for next start'}</span></div>
      {bot.settingsError && <p className="money-negative" role="alert">{bot.settingsError}</p>}
      <nav className="settings-tabs" role="tablist" aria-label="Settings sections">{sections.map(({ id, label, Icon }, index) => <button key={id} type="button" role="tab" id={`${bot.id}-settings-tab-${id}`} aria-controls={`${bot.id}-settings-panel-${id}`} aria-selected={active === id} tabIndex={active === id ? 0 : -1} disabled={busy} onClick={() => setActive(id)} onKeyDown={event => {
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % sections.length;
        else if (event.key === 'ArrowLeft') next = (index + sections.length - 1) % sections.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = sections.length - 1;
        else return;
        event.preventDefault(); setActive(sections[next].id);
        event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
      }}><Icon size={15} aria-hidden="true" />{label}</button>)}</nav>
      <fieldset disabled={busy}>
        <section className="settings-tab-panel" role="tabpanel" id={`${bot.id}-settings-panel-general`} aria-labelledby={`${bot.id}-settings-tab-general`} hidden={active !== 'general'}>
        {(initial.tradeBudget !== undefined || initial.dailyLiveOrderLimit !== undefined) && <div className="settings-field-grid">
          {initial.tradeBudget !== undefined && <label className="rule-field" htmlFor={`${bot.id}-settings-budget`}><span>Entry budget ($)</span><input id={`${bot.id}-settings-budget`} type="number" min=".01" step=".01" inputMode="decimal" value={draft.tradeBudget} onChange={event => change({ ...draft, tradeBudget: event.target.value })} /><small>Per trade, before fees</small></label>}
          {initial.dailyLiveOrderLimit !== undefined && <div><label className="rule-field" htmlFor={`${bot.id}-settings-cap`}><span>Daily order limit (UTC)</span><input id={`${bot.id}-settings-cap`} type="number" min="1" step="1" disabled={draft.noDailyCap} value={draft.dailyLimit} onChange={event => change({ ...draft, dailyLimit: event.target.value })} /></label><label className="entry-rule-direction"><input type="checkbox" checked={draft.noDailyCap} onChange={event => change({ ...draft, noDailyCap: event.target.checked })} /> No daily cap</label></div>}
        </div>}
        <GeneralParameterFields id={bot.id} initial={initial} draft={draft} onChange={change} />
        </section>
        <section className="settings-tab-panel" role="tabpanel" id={`${bot.id}-settings-panel-rules`} aria-labelledby={`${bot.id}-settings-tab-rules`} hidden={active !== 'rules'}>
        <div className="settings-rules-heading"><h3>{scalp ? 'Extra entry filters' : 'Entry rules'}</h3><button type="button" className="surface-button" disabled={draft.rules.length >= 20} onClick={() => change({ ...draft, rules: [...draft.rules, newRule(bot.id)] })}><Plus size={14} /> Add rule</button></div>
        {!scalp && <div className="rule-builder-observation">{observation.state === 'changed' ? 'Draft · not evaluated' : observation.evaluation ? `${observation.state === 'live' ? 'Latest' : 'Previous'} sample · ${fmtDateTime(observation.evaluation.at)}` : 'No rule observations'}</div>}
        {!draft.rules.length && <p className="settings-empty">{scalp ? 'No extra filters. Candle entries remain enabled.' : 'No entry rules. This bot will wait without taking new trades.'}</p>}
        <div className="settings-rule-list">{draft.rules.map((rule, index) => <EntryRuleEditor key={rule.id} botId={bot.id} rule={rule} index={index} total={draft.rules.length} observation={observation}
          onChange={updated => change({ ...draft, rules: draft.rules.map(item => item.id === rule.id ? updated : item) })}
          onRemove={() => change({ ...draft, rules: draft.rules.filter(item => item.id !== rule.id) })}
          onMove={direction => change({ ...draft, rules: reorderRule(draft.rules, index, direction) })} />)}</div>
        {scalp && <EntryPriceSettings bot={bot} value={draft.entryPrices} onChange={value => change({ ...draft, entryPrices: value })} disabled={false} />}
        </section>
        <section className="settings-tab-panel" role="tabpanel" id={`${bot.id}-settings-panel-checks`} aria-labelledby={`${bot.id}-settings-tab-checks`} hidden={active !== 'checks'}>
          {initial.entryChecks && <EntryCheckFields id={bot.id} draft={draft} onChange={change} />}
          {initial.scalpSettings && <ScalpExitFields id={bot.id} draft={draft} onChange={change} />}
          {initial.paperStopLossCents !== undefined && <div className="settings-subsection"><h3>Paper exit</h3><label className="rule-field" htmlFor={`${bot.id}-settings-stop-loss`}><span>Stop loss (¢ per contract)</span><input id={`${bot.id}-settings-stop-loss`} type="number" min="0" max="100" step=".01" inputMode="decimal" value={draft.paperStopLossCents} onChange={event => change({ ...draft, paperStopLossCents: event.target.value })} /><small>Per contract. Set 0 to disable. Checked at the sell bid; gaps can exceed the threshold.</small></label></div>}
          {!initial.entryChecks && !initial.scalpSettings && initial.paperStopLossCents === undefined && <p className="settings-empty">No editable checks reported.</p>}
        </section>
      </fieldset>
      <div className="settings-feedback" aria-live="polite">{error && <p className="money-negative" role="alert">{error}</p>}{notice && <p className="money-positive" role="status">{notice}</p>}</div>
      <footer className="settings-actions"><button type="button" className="surface-button" disabled={busy || !bot.settingsDefaults} onClick={() => { if (bot.settingsDefaults) { setDraft(settingsDraft(bot.settingsDefaults)); setError(''); setNotice('Defaults loaded. Press Save settings to keep them.'); } }}><RotateCcw size={14} />Restore defaults</button><button type="submit" className="primary-button" disabled={busy}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}{busy ? 'Saving…' : 'Save settings'}</button></footer>
    </form>}
  </PopupCard>;
}
