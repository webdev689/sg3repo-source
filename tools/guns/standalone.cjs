// node standalone.cjs [target.html] — no remote dependencies or global fetch interception.
const fs = require('node:fs'),
  path = require('node:path');
const base = path.join(__dirname, 'page');
const file = (f) => fs.readFileSync(path.join(base, f)),
  str = (f) => file(f).toString('utf8'),
  b64 = (f) => file(f).toString('base64');
const range = fs.existsSync(path.join(base, 'range/range.js'));
const files = range ? ['mission.wasm', ...fs.readdirSync(base + '/range/art').map((f) => 'art/' + f)] : [];
const archive = Object.fromEntries(files.map((f) => [f, b64('range/' + f)]));
const bundle = `((files)=>{
const cache=new Map()
const types={wasm:'application/wasm',mp3:'audio/mpeg',json:'application/json',woff2:'font/woff2',png:'image/png'}
// Decode directly to bytes. Iterating the entire audio or WASM payload with
// TypedArray.from briefly allocates an additional element for every byte.
function unpack(value){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(value)
 const text=atob(value),bytes=new Uint8Array(text.length)
 for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i)
 return bytes
}
const fetch=async(url,init={})=>{
 const f=String(url).split('range/').pop().split('?')[0]
 if(!Object.hasOwn(files,f))throw Error('Missing offline range asset '+f)
 if(!cache.has(f)){cache.set(f,unpack(files[f]));files[f]=''}
 const payload=cache.get(f),headers=new Headers({'content-type':types[f.split('.').pop()]||'application/octet-stream','accept-ranges':'bytes'})
 const r=/^bytes=(\\d+)-(\\d*)$/.exec(new Headers(init.headers).get('range')||'')
 const start=r?Number(r[1]):0,end=r&&r[2]?Math.min(Number(r[2])+1,payload.length):payload.length
 if(start>=end)return new Response(null,{status:416})
 if(r)headers.set('content-range','bytes '+start+'-'+(end-1)+'/'+payload.length)
 headers.set('content-length',String(end-start))
 return new Response(payload.subarray(start,end),{status:r?206:200,headers})
}
window.armoryCues=()=>fetch('range/art/cues.bin')
${range ? require('./range-script.cjs')(path.join(base, 'range/range.js')) : ''}
})(${JSON.stringify(archive)})`;
const script = (js) => '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>';
const css = str('style.css').replace(/url\(["']?(range\/art\/[^"')]+\.woff2)["']?\)/g, (_, f) =>
  range ? 'url(data:font/woff2;base64,' + b64(f) + ')' : 'local(sans-serif)',
);
const html = str('index.html')
  .replace(/<link rel="stylesheet" href="style.css"\s*\/?>/, () => '<style>' + css + '</style>')
  .replace(
    /<script src="([^"]+)"><\/script>/g,
    (_, f) => (f === 'src/play.js' && range ? script(bundle) : '') + script(str(f)),
  );
// An optional R5 pack adds a live, offline third-person inspection panel.
const actorPack = process.argv[3];
const viewer = actorPack
  ? require('node:child_process').execFileSync(
      'python3',
      ['-B', path.join(__dirname, 'field/actors.py'), actorPack, '--viewer'],
      { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    )
  : '';
const target = process.argv[2] || path.join(__dirname, 'out/workbench.html');
const result = viewer ? html.replace('</body>', () => script(viewer) + '\n</body>') : html;
fs.writeFileSync(target, result);
console.log(target, Buffer.byteLength(result));
