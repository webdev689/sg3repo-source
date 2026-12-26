// The rules' own figures, read out of their Rust as it stands, for the tests that hold a copy of one to it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** The source of `file` in the rules. */
export const rust = (file: string) => readFileSync(new URL(`../crates/mission/src/${file}`, import.meta.url), 'utf8');

/** What `const name` in `file` is given, as it is written. */
export function given(file: string, name: string): string {
  const value = new RegExp(`\\bconst ${name}: [^=]+=\\s+([^;]+);`).exec(rust(file))?.[1];
  assert.ok(value, `${name} is in ${file}`);
  return value;
}

/** The numbers of `const name` in `file`: one, a list, or a struct's fields in order; `17.0 / 20.0` as its quotient. */
export function constant(file: string, name: string): number[] {
  return [...given(file, name).matchAll(/-?\d+\.?\d*(?: \/ \d+\.?\d*)?/g)].map(([n]) =>
    n
      .split(' / ')
      .map(Number)
      .reduce((a, b) => a / b),
  );
}
export const one = (file: string, name: string) => constant(file, name)[0];

/** The first `fn name` of `file` whole, to the brace that stands as far in as it does. */
export function body(file: string, name: string): string {
  const found = new RegExp(`^( *)(?:\\S.*\\b)?fn ${name}\\([^]*?^\\1}$`, 'm').exec(rust(file))?.[0];
  assert.ok(found, `fn ${name} is in ${file}`);
  return found;
}
