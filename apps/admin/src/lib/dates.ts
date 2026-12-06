/** <input type="datetime-local"> works in local time; the API stores UTC ISO strings. */
const pad = (n: number) => String(n).padStart(2, '0');
export function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);
export const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '');
