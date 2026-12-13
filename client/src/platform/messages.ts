/** Every message the page sends the game's thread. */
export type ToGame = { readonly kind: 'start' };

/**
 * The default of a switch over every kind of message. The compiler refuses the switch while a kind is missed, and a
 * message no case knows, from a page of another version, throws here instead of passing unseen.
 */
export function unhandled(kind: never): never {
  throw new Error(`no case handles a message of kind ${JSON.stringify(kind)}`);
}
