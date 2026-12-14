import { readdir,readFile,mkdir,writeFile,cp,access } from 'node:fs/promises';
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',svg:'image/svg+xml; charset=utf-8',webmanifest:'application/manifest+json; charset=utf-8',png:'image/png'};
const files=await readdir('dist/static');const items={};
for(const n of files){const ext=n.split('.').at(-1),type=types[ext];if(type){const binary=ext==='png';items['/'+n]=[type,await readFile('dist/static/'+n,binary?'base64':'utf8'),binary];}}
if(!items['/index.html']||!items['/app.js']) throw new Error('Missing site frontend');
const mods=await Promise.all(['domain','supabase-storage','d1-storage'].map(async n=>(await readFile('src/'+n+'.mjs','utf8')).replace(/^export\s+(?=(class|function|const|let)\b)/gm,'')));
if (mods.some(d=>/^import\s/m.test(d))) throw new Error('Modules must have no imports');
const w=await readFile('src/worker.mjs','utf8');
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js','const assets = Object.assign(Object.create(null), '+JSON.stringify(items)+');\n'+mods.join('\n')+'\n'+w);
try{await access('.openai/hosting.json');await cp('.openai/hosting.json','dist/.openai/hosting.json');}catch(e){if(e.code!=='ENOENT')throw e;}
await cp('drizzle','dist/drizzle',{recursive:true});
console.log('Moore Print base bundled');
