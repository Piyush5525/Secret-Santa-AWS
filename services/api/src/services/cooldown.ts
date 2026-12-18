/** A simple in-memory cooldown per key (used to space out login-code requests). */
export class Cooldown {
  private readonly last = new Map<string, number>();

  constructor(private readonly windowMs: number) {}

  /**
   * Returns 0 and starts the cooldown if the key may go ahead, otherwise the whole seconds
   * left to wait.
   */
  take(key: string, nowMs: number): number {
    this.prune(nowMs);
    const previous = this.last.get(key);
    if (previous !== undefined && nowMs - previous < this.windowMs) {
      return Math.ceil((this.windowMs - (nowMs - previous)) / 1000);
    }
    this.last.set(key, nowMs);
    return 0;
  }

  private prune(nowMs: number): void {
    for (const [key, at] of this.last) if (nowMs - at >= this.windowMs) this.last.delete(key);
  }
}
