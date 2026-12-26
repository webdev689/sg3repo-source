const esbuild=require('../../node_modules/esbuild'),path=require('node:path');
esbuild.build({entryPoints:['app.ts'],format:'esm',bundle:true,minify:true,outfile:'app.js',metafile:true,plugins:[{
 name:'range-tree',setup(build){
 build.onResolve({filter:/^\..*\.ts$/},a=>({path:path.resolve(a.resolveDir,a.path),sideEffects:false}));
 }
}]}).then(r=>{let x=r.metafile.outputs['app.js'].inputs;console.log('Bytes',r.metafile.outputs['app.js'].bytes,Object.entries(x).filter(([k,v])=>/raum.ts|elsewhere.ts|calledHud.ts|mastiffRig.ts|motorPool.ts/.test(k)))})
