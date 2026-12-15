import {financePage} from "../data/workshop.js";
import {button,el} from "./operations-ui.js";

// Same keyset cursor for the picker and the list. Invalidate late responses after logout.
export function financeList(type,container,business,render,search=()=>"") {
  const status=el("p","","muted"),content=el("div","","ledger");
  const more=button("Ver más",()=>load(true));
  let rows=[],cursor=null,epoch=0,loaded=false;
  container.replaceChildren(content,status,more);
  more.hidden=true;
  function clear(){
    epoch++;rows=[];cursor=null;loaded=false;
    status.textContent="";content.replaceChildren();more.hidden=true;
  }
  async function load(append=false) {
    if(!append)clear();
    const e=++epoch,bid=business();
    if(!bid)return;
    status.textContent="Consultando…";more.disabled=true;
    try{
      const page=await financePage(type,bid,cursor,search());
      if(e!==epoch)return;
      rows=rows.concat(page.rows);cursor=rows.at(-1);loaded=true;
      more.hidden=!page.more;
      status.textContent=page.more?"Hay más resultados.":rows.length?"":"Sin registros.";
      content.replaceChildren();render(content,rows);
    }catch(error){
      if(e===epoch){status.textContent=error.message;more.hidden=false;}
    }finally{if(e===epoch)more.disabled=false;}
  }
  return {load,clear,ensure:()=>loaded?null:load(),rows:()=>rows};
}
