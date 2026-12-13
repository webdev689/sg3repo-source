/** What one thread may ask the other, by name: what each asks with, and what it is answered. */
export type Calls = Record<string, { readonly ask: unknown; readonly answer: unknown }>;

/** A question of one of `C`'s calls: its number, its name and what it asks. */
export type Asked<C extends Calls> = {
  [Name in keyof C & string]: {
    readonly kind: 'ask';
    readonly id: number;
    readonly name: Name;
    readonly ask: C[Name]['ask'];
  };
}[keyof C & string];

/** The answer to the question numbered `id`: what it came to, or why it failed. */
export type Answered =
  | { readonly kind: 'answer'; readonly id: number; readonly answer: unknown }
  | { readonly kind: 'answer'; readonly id: number; readonly failed: string };

interface Waiting {
  readonly done: (answer: unknown) => void;
  readonly failed: (why: Error) => void;
}

/** One side's questions to the other: each numbered, settled by its answer, and every one still waiting refused at
 *  once when the other side stops or faults, so nothing waits on a thread that will never answer. */
export class Caller<C extends Calls> {
  private next = 1;
  private readonly waiting = new Map<number, Waiting>();
  private stoppedBy: Error | null = null;
  private readonly post: (asked: Asked<C>, transfer: Transferable[]) => void;

  constructor(post: (asked: Asked<C>, transfer: Transferable[]) => void) {
    this.post = post;
  }

  /** Asks the other side `name` with `ask`, handing over `transfer`; refused at once once the other side stopped. */
  call<Name extends keyof C & string>(
    name: Name,
    ask: C[Name]['ask'],
    transfer: Transferable[] = [],
  ): Promise<C[Name]['answer']> {
    if (this.stoppedBy) return Promise.reject(this.stoppedBy);
    const id = this.next++;
    return new Promise((done, failed) => {
      this.waiting.set(id, { done, failed });
      this.post({ kind: 'ask', id, name, ask }, transfer);
    });
  }

  /** The other side answered; an answer to no question waiting (one already refused) is let go. */
  answered(answer: Answered): void {
    const waiting = this.waiting.get(answer.id);
    if (!waiting) return;
    this.waiting.delete(answer.id);
    if ('failed' in answer) waiting.failed(new Error(answer.failed));
    else waiting.done(answer.answer);
  }

  /** The other side stopped or faulted: every question waiting, and every one asked from now on, is refused. */
  stop(why: Error): void {
    this.stoppedBy ??= why;
    for (const waiting of this.waiting.values()) waiting.failed(why);
    this.waiting.clear();
  }
}

/** Answers the question numbered `id` with what `work` comes to, or with why it failed. */
export function answer(id: number, work: () => Promise<unknown>, post: (answered: Answered) => void): void {
  void Promise.resolve()
    .then(work)
    .then(
      (value) => post({ kind: 'answer', id, answer: value }),
      (error: unknown) => post({ kind: 'answer', id, failed: String(error) }),
    );
}
