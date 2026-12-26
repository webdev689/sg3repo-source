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

/** The body of `fn name` in `file`, to the end of its function. */
export function body(file: string, name: string): string {
  const text = rust(file),
    start = text.indexOf(`fn ${name}(`);
  assert.ok(start >= 0, `fn ${name} is in ${file}`);
  return text.slice(start, text.indexOf('\n    }\n', start));
}
