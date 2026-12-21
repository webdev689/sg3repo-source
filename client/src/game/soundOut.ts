// The game's sound as its thread makes it: commands gathered through the frame and sent to the page together as the
// frame begins to draw (`flush`), so a slow draw holds none of them back. The page plays each as it arrives.
import type { ScoreCommand } from '../platform/messages.ts';
import type { Sound } from '../platform/platform.ts';

export class SoundOut implements Sound {
  private commands: ScoreCommand[] = [];
  private readonly send: (commands: readonly ScoreCommand[]) => void;

  constructor(send: (commands: readonly ScoreCommand[]) => void) {
    this.send = send;
  }

  score(command: ScoreCommand): void {
    this.commands.push(command);
  }

  flush(): void {
    if (this.commands.length === 0) return;
    const commands = this.commands;
    this.commands = [];
    this.send(commands);
  }
}
