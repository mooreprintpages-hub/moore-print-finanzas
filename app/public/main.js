import {catalog} from "../domain/catalog.js";
import {quoteLona,formatMXN} from "../domain/quote.js";
import {environment} from "../config/environment.js";
const $ = id => document.getElementById(id);
const search=$("search"), products=$("products"), filters=$("filters"), result=$("result");
const categories=["Todos",...new Set(catalog.map(x=>x.category))];
let category="Todos";
const normalize=value=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es-MX");
function element(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;}
function render(){
 const filtered=catalog.filter(x=>(category==="Todos"||x.category===category)&&normalize(x.name+" "+x.detail).includes(normalize(search.value.trim())));
 products.replaceChildren();$("count").textContent=filtered.length+" productos";
 for(const p of filtered){
  const card=element("article","","product");card.append(element("span",p.category,"eyebrow"),element("h3",p.name),element("p",p.detail,"muted"),element("p",p.referenceRateCents?formatMXN(p.referenceRateCents)+"/m² · referencia":"Precio por confirmar","price"));
  if(p.id==="lona"){const link=element("a","Cotizar","text-link");link.href="#cotizador";card.append(link);}products.append(card);
 }
 if(!filtered.length)products.append(element("p","No se encontraron productos."));
 for(const btn of filters.children)btn.setAttribute("aria-pressed",String(btn.textContent===category));
}
for(const c of categories){const btn=element("button",c);btn.type="button";btn.addEventListener("click",()=>{category=c;render()});filters.append(btn);}
search.addEventListener("input",render);
$("quote").addEventListener("submit",event=>{
 event.preventDefault();const data=new FormData(event.currentTarget);result.replaceChildren();
 try{const q=quoteLona(String(data.get("width")).trim().replace(",","."),String(data.get("height")).trim().replace(",","."),Number(data.get("quantity")),catalog.find(x=>x.id==="lona").referenceRateCents);result.append(element("p","Total estimado","eyebrow"),element("strong",formatMXN(q.totalCents)),element("p",formatMXN(q.pieceCents)+" por pieza","muted"));}
 catch(error){result.append(element("p",error instanceof RangeError?error.message:"No se pudo calcular.","error"));}
});
$("version").textContent=environment.version;render();