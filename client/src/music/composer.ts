// What the page may ask of the music's thread, and its answers.
import type { PlanetMusic } from '../platform/planetMusic.ts';
import { type Part, Renderer } from './render.ts';
import type { Stereo } from './sound.ts';
import { type Sting, sting, stingsOn } from './stings.ts';
import { type Theme, themeOf } from './theme.ts';

/** `turn` tells one planet's asks from the last's, whose answers may still be on their way. */
export type ToMusic = { readonly turn: number; readonly planet: PlanetMusic } & (
  { readonly ask: 'stings' } | { readonly ask: 'part'; readonly index: number; readonly last: boolean }
);
export type FromMusic = { readonly turn: number } & (
  { readonly stings: Readonly<Partial<Record<Sting, Stereo>>> } | { readonly part: Part }
);

export class Composer {
  private readonly renderer = new Renderer();
  private theme: Theme | undefined;
  private planet = '';

  answer(ask: ToMusic): FromMusic {
    const { id, ground, seed } = ask.planet;
    if (!this.theme || this.planet !== id || this.theme.ground !== ground)
      [this.theme, this.planet] = [themeOf(id, ground), id];
    const { theme, renderer } = this;
    if (ask.ask === 'part') return { turn: ask.turn, part: renderer.part(theme, seed, ask.index, ask.last) };
    const made = stingsOn(ground).map((name) => [name, sting(renderer, theme, name)] as const);
    return { turn: ask.turn, stings: Object.fromEntries(made) };
  }
}
