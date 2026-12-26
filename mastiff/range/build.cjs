const fs=require('fs');
const src=f=>fs.readFileSync(f);
let out=src('range.html').toString();
for(const [name,file] of Object.entries({BANK:'../Stargrim-Mastiff-R4.bin',VIDEO:'../Stargrim-Mastiff-R3.mp4',POSTER:'shots/0007.jpg',WASM:'../../generated/wasm/mission.wasm',CODE:'app.js'})){
const code=name==='CODE'?src(file).toString('utf8').replace(/<\/script/ig,'<\\/script'):src(file).toString('base64');
out=out.replace('__'+name+'__',()=>code);
}
fs.writeFileSync('../local-preview.html',out)
