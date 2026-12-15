import {formatMXN} from "../domain/quote.js";
export const $=id=>document.getElementById(id);
export function el(tag,text="",style=""){
  const node=document.createElement(tag);
  node.textContent=text;
  if(style)node.className=style;
  return node;
}
export function line(label,value){
  const row=el("div","","line-row");
  row.append(el("span",label),el("strong",value));
  return row;
}
export function button(label,fn){
  const node=el("button",label,"secondary");
  node.type="button";node.onclick=fn;return node;
}
export function options(select,pairs){
  const prev=select.value;
  select.replaceChildren(...pairs.map(([key,name])=>new Option(name,key)));
  if(pairs.some(([key])=>String(key)===prev))select.value=prev;
}
export const moneyLine=(name,cents)=>line(name,formatMXN(cents));
export const stamp=value=>new Date(value).toLocaleString("es-MX",{timeZone:"America/Mexico_City",dateStyle:"short",timeStyle:"short"});
export function fields(form){return Object.fromEntries(new FormData(form));}
