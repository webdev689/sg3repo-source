// Build a self-contained, offline research copy from this checkout. Fail on new module shapes.
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
export function source() {
  let js = 'function engine(watch) {\nconst modules = {};\n';
  for (const name of [
    'galaxy',
    'territory',
    'council',
    'fleet',
    'supply',
    'battlefield',
    'fleetOrders',
    'aftermath',
    'war',
  ]) {
    const exports = new Set();
    let code = stripTypeScriptTypes(read('../../shared/war/' + name + '.ts'), { mode: 'transform' });
    if (name === 'fleet') {
      if (!code.includes('const WATCH = 6;')) throw Error('Recheck watch length');
      code = code.replace('const WATCH = 6;', 'const WATCH = watch;');
    }
    code = code
      .replace(
        /import\s*\{([^}]+)\}\s*from ['"]\.\/(\w+)\.ts['"];/g,
        (_, names, dep) => 'const {' + names + '} = modules.' + dep + ';',
      )
      .replace(/export\s*\{([^}]+)\}(?:\s*from ['"]\.\/(\w+)\.ts['"])?;/g, (_, names, dep) => {
        const fields = names
          .split(',')
          .map((n) => n.trim())
          .filter(Boolean);
        for (const field of fields) exports.add(field);
        return dep
          ? 'const {' +
              fields.filter((f) => !['control', 'FACTIONS', 'holderOf', 'holdings'].includes(f)).join(',') +
              '} = modules.' +
              dep +
              ';'
          : '';
      })
      .replace(/export (const|function) (\w+)/g, (_, type, id) => {
        exports.add(id);
        return type + ' ' + id;
      });
    js += 'modules.' + name + ' = (() => {\n' + code + '\nreturn {' + [...exports].join(',') + '};})();\n';
  }
  return js + 'return modules;\n}\n';
}
export const model = () => read('model.mjs').replace(/^export /gm, '');
