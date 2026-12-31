// On layouts such as German, Shift+7 produces a slash. The number row belongs to the field.
export function opensChat(key: string, code: string) {
  return key.toLowerCase() === 'y' || (key === '/' && !/^Digit\d$/.test(code));
}

/** Held movement keys must not type in the field. Held typing keys, including the key that closed
 *  the dialog, must not become game actions once focus returns to the canvas. */
export class ChatKeys {
  private readonly held = new Set<string>();
  private readonly captured = new Set<string>();

  capture() {
    for (const key of this.held) this.captured.add(key);
  }

  down(key: string, repeat: boolean) {
    // A browser can lose a keyup when the window blurs. A fresh press belongs to the new target.
    if (!repeat) this.captured.delete(key);
    this.held.add(key);
    return this.captured.has(key);
  }

  up(key: string) {
    this.held.delete(key);
    return this.captured.delete(key);
  }
}
