'use client';
import { OptionGroup } from '@cms/shared';
import Rupees from './Rupees';
/** Choice groups such as Size or Colour, each choice with an optional extra price. */
export default function OptionsEditor({ value, onChange }: { value: OptionGroup[]; onChange: (v: OptionGroup[]) => void }) {
  const setGroup = (gi: number, patch: Partial<OptionGroup>) => onChange(value.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const setChoice = (gi: number, ci: number, patch: any) => setGroup(gi, { choices: value[gi].choices.map((c, i) => (i === ci ? { ...c, ...patch } : c)) });
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">Choices (size, colour, extras...)</div>
      {value.map((g, gi) => (
        <div key={gi} className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-3">
            <input className="input !w-48" placeholder="e.g. Size" value={g.name} onChange={(e) => setGroup(gi, { name: e.target.value })} aria-label="Group name" />
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!g.required} onChange={(e) => setGroup(gi, { required: e.target.checked })} /> Must choose</label>
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!g.multi} onChange={(e) => setGroup(gi, { multi: e.target.checked })} /> Can pick several</label>
            <button type="button" className="btn-danger !px-2 !py-1" onClick={() => onChange(value.filter((_, i) => i !== gi))}>Remove</button>
          </div>
          {g.choices.map((c, ci) => (
            <div key={ci} className="flex items-center gap-2">
              <input className="input" placeholder="Choice" value={c.name} onChange={(e) => setChoice(gi, ci, { name: e.target.value })} aria-label="Choice" />
              <div className="w-36"><Rupees value={c.price} placeholder="extra price" onChange={(price) => setChoice(gi, ci, { price })} /></div>
              <button type="button" className="btn-ghost !px-2" aria-label="Remove choice" onClick={() => setGroup(gi, { choices: g.choices.filter((_, i) => i !== ci) })}>✕</button>
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={() => setGroup(gi, { choices: [...g.choices, { name: '', price: 0 }] })}>+ Add choice</button>
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => onChange([...value, { name: '', required: false, multi: false, choices: [{ name: '', price: 0 }] }])}>+ Add a group of choices</button>
    </div>
  );
}
