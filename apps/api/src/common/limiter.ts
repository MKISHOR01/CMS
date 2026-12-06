/** Sliding-window counter kept in memory. Fine for one API instance; use Redis if you scale out. */
export class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}

  private live(key: string) {
    const now = Date.now();
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (arr.length) this.hits.set(key, arr); else this.hits.delete(key);
    return arr;
  }
  /** true while the key is still under its limit */
  allowed(key: string) { return this.live(key).length < this.max; }
  hit(key: string) {
    const arr = this.live(key); arr.push(Date.now()); this.hits.set(key, arr);
    if (this.hits.size > 10000) for (const k of this.hits.keys()) this.live(k);
  }
  reset(key: string) { this.hits.delete(key); }
  retryAfterMinutes(key: string) {
    const arr = this.live(key);
    return arr.length ? Math.max(1, Math.ceil((this.windowMs - (Date.now() - arr[0])) / 60000)) : 0;
  }
}
