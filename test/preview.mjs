import {createServer} from 'node:http';
import worker from '../dist/server/index.js';
import {createDB} from './sqlite-adapter.mjs';
const DB=createDB();
const option=(key)=>process.argv.includes(key)?process.argv[process.argv.indexOf(key)+1]:undefined;
const port=Number(option('--port')||process.env.PORT||5173);const host=option('--host')||process.env.HOST||'0.0.0.0';
createServer(async(req,res)=>{
 const chunks=[];for await(const ch of req)chunks.push(ch);
 const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id','local-fake-owner');
 const request=new Request('http://localhost:'+port+req.url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
 const response=await worker.fetch(request,{DB});
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port,host,()=>console.log('Preview local '+port+' (datos ficticios y en memoria)'));
