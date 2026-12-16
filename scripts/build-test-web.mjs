import {cpSync,readFileSync,writeFileSync,readdirSync,rmSync} from "node:fs";
import {join} from "node:path";
import {environment} from "../app/config/environment.js";
import {validateRuntime,origins} from "./prepare-android-environment.mjs";

const config=validateRuntime(JSON.parse(readFileSync("android/test-runtime.json","utf8")),"test");
const version=JSON.parse(readFileSync("package.json","utf8")).version;
if(environment.name!=="test"||environment.apiOrigin!==config.url||version!==environment.version)
  throw Error("Entorno web de prueba inválido.");
const dest="dist/web-test";
rmSync(dest,{recursive:true,force:true});
cpSync("app",dest,{recursive:true,filter:file=>!file.endsWith("/runtime.json")});
for(const module of ["finanzas","costos","tarifas","preprensa"])rmSync(join(dest,"admin",module),{recursive:true,force:true});
writeFileSync(join(dest,"config/runtime.json"),JSON.stringify(config));
for(const entry of readdirSync(dest,{recursive:true,withFileTypes:true})){
  if(!entry.isFile()||entry.name.endsWith(".png"))continue;
  const file=join(entry.parentPath,entry.name),data=readFileSync(file,"utf8");
  if(data.includes(origins.official)||data.includes("sb_secret_"))throw Error("Entorno cruzado en "+file);
}
console.log("Paquete administrativo de pruebas validado · "+version);
