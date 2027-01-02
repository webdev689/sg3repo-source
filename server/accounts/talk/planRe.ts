// Long patterns written over several lines of code: a line break and the spaces after it are no part of them.

/** The words of a pattern, its own signs kept as they are typed. */
export const raw = (strings: TemplateStringsArray, ...values: readonly string[]): string =>
  String.raw({ raw: strings.raw.map((part) => part.replace(/\n\s*/g, '')) }, ...values);
export const pattern = (strings: TemplateStringsArray, ...values: readonly string[]): RegExp =>
  new RegExp(raw(strings, ...values));
