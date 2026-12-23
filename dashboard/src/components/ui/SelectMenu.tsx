import React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { findOptionIndex, nextOptionIndex } from '../../lib/selectMenu';

type Option = { value: string; label: string };
type Props = { label: string; value: string; options: Option[]; onChange: (value: string) => void };

export function SelectMenu({ label, value, options, onChange }: Props) {
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const [above, setAbove] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLUListElement>(null);
  const typed = React.useRef({ text: '', at: 0 });
  const id = React.useId();
  const selected = options.findIndex(option => option.value === value);
  const close = (restoreFocus = false) => { setOpen(false); if (restoreFocus) trigger.current?.focus(); };
  const show = (index = selected) => { setActive(Math.max(0, index)); setOpen(true); typed.current = { text: '', at: 0 }; };
  const choose = (index: number) => { if (options[index]) onChange(options[index].value); close(true); };

  React.useEffect(() => {
    if (!open) return;
    const rect = root.current?.getBoundingClientRect();
    if (rect) setAbove(rect.bottom + options.length * 34 + 12 > window.innerHeight && rect.top > options.length * 34 + 12);
    list.current?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, options.length]);

  const typeAhead = (key: string) => {
    const now = Date.now();
    const text = now - typed.current.at < 700 ? typed.current.text + key : key;
    typed.current = { text, at: now };
    const index = findOptionIndex(options.map(option => option.label), text, active);
    if (index >= 0) setActive(index);
  };

  return (
    <div className="select-menu" ref={root}>
      <button ref={trigger} className="select-menu-trigger" type="button" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} onClick={() => open ? close() : show()} onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); show(); } }}><span>{options[selected]?.label ?? 'Choose'}</span><ChevronDown size={13}/></button>
      {open && <ul ref={list} id={`${id}-list`} className="select-menu-list" data-above={above} role="listbox" aria-label={label} aria-activedescendant={`${id}-${active}`} tabIndex={-1} onKeyDown={event => {
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { event.preventDefault(); setActive(index => nextOptionIndex(index, event.key, options.length)); }
        else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(active); }
        else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
        else if (event.key === 'Tab') close(true);
        else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); typeAhead(event.key); }
      }}>{options.map((option, index) => <li id={`${id}-${index}`} key={option.value} role="option" aria-selected={value === option.value} data-active={active === index} onPointerMove={() => setActive(index)} onClick={() => choose(index)}><span>{option.label}</span>{value === option.value && <Check size={13}/>}</li>)}</ul>}
    </div>
  );
}
