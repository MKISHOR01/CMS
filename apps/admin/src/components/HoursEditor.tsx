'use client';
import { DAYS, Day, OpeningHours } from '@cms/shared';
const NAMES: Record<Day, string> = { sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday' };
/** Weekly hours: any number of ranges per day, none = closed. A range must end the same day. */
export default function HoursEditor({ value, onChange }: { value: OpeningHours; onChange: (v: OpeningHours) => void }) {
  const set = (d: Day, ranges: { open: string; close: string }[]) => onChange({ ...value, [d]: ranges });
  return (
    <div className="space-y-1">
      {DAYS.map((d) => {
        const ranges = value[d] ?? [];
        return (
          <div key={d} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="w-24">{NAMES[d]}</span>
            {ranges.length === 0 && <span className="text-slate-500">Closed</span>}
            {ranges.map((r, i) => (
              <span key={i} className="flex items-center gap-1">
                <input type="time" className="input !w-28 !py-1" value={r.open} aria-label={`${NAMES[d]} opens`} onChange={(e) => set(d, ranges.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)))} />
                to
                <input type="time" className="input !w-28 !py-1" value={r.close} aria-label={`${NAMES[d]} closes`} onChange={(e) => set(d, ranges.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)))} />
                <button type="button" className="btn-ghost !px-2 !py-1" aria-label="Remove hours" onClick={() => set(d, ranges.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
            <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => set(d, [...ranges, { open: '09:00', close: '17:00' }])}>+ hours</button>
          </div>
        );
      })}
    </div>
  );
}
