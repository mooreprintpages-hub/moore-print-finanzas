import {quoteInput,unitFor,formatMXN} from "../domain/quote.js";import {quoteVariant} from "../data/client.js";
export function createQuoteForm(form,products,bid,{onQuote=()=>{},onChange=()=>{},initial={}}={}){
 const p=form.elements.product,v=form.elements.variant,w=form.elements.width,h=form.elements.height,result=form.querySelector("[data-result]"),rate=form.querySelector("[data-rate]"),button=form.querySelector("[data-calculate]");let revision=0;
 function options(el,values){el.replaceChildren();for(const [value,label] of values){const o=document.createElement("option");o.value=value;o.textContent=label;el.append(o);}}
 function current(){return products.find(x=>x.product_id===p.value)?.variants.find(x=>x.variant_id===v.value);}
 function clear(){revision++;result.textContent="";button.disabled=!current();onChange();}
 function dimensions(){const x=current();if(!x){button.disabled=true;return;}button.disabled=false;const mode=x.pricing_mode;w.closest("label").hidden=!(mode==="area"||mode==="length");h.closest("label").hidden=mode!=="area";w.required=!w.closest("label").hidden;h.required=!h.closest("label").hidden;w.closest("label").firstChild.textContent=mode==="length"?"Largo (m)":"Ancho (m)";rate.textContent=x.tariff?formatMXN(x.tariff.rate_cents)+"/"+unitFor(mode)+" · tarifa de prueba":"Precio por confirmar";clear();}
 function chooseVariant(preferred){const item=products.find(x=>x.product_id===p.value);options(v,(item?.variants??[]).map(x=>[x.variant_id,x.label]));v.closest("label").hidden=v.options.length===1;if([...v.options].some(x=>x.value===preferred))v.value=preferred;dimensions();}
 options(p,products.map(x=>[x.product_id,x.name]));if([...p.options].some(x=>x.value===initial.product))p.value=initial.product;chooseVariant(initial.variant);
 for(const [key,control] of [["width",w],["height",h],["quantity",form.elements.quantity]])if(initial[key])control.value=initial[key];
 p.onchange=()=>chooseVariant();v.onchange=dimensions;for(const x of [w,h,form.elements.quantity])x.oninput=clear;
 form.onsubmit=async e=>{e.preventDefault();const x=current(),rev=++revision;if(!x)return;onChange();button.disabled=true;try{const payload=quoteInput(bid,x,Object.fromEntries(new FormData(form)));const q=await quoteVariant(payload);if(rev!==revision)return;result.textContent=q.total_cents===null?"Precio por confirmar":formatMXN(q.total_cents)+" total · "+formatMXN(q.piece_cents)+" por pieza";onQuote({payload,quote:q,variant:x});}catch(err){if(rev===revision)result.textContent=err.message;}finally{if(rev===revision)button.disabled=false;}};
 return {select(product,variant){p.value=product;chooseVariant(variant);},reset(){form.reset();chooseVariant();}};
}
