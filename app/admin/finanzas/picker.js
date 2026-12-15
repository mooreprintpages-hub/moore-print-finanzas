import {orderReferencePage} from "../../data/client.js";
import {mergeById} from "../../domain/paging.js";
import {$,el,button,options} from "../../shared/operations-ui.js";

export function orderPicker(id,business){
  const root=$(id+"-destination"),search=el("input"),select=el("select"),status=el("p","","muted");
  const more=button("Ver más pedidos",()=>load(true));
  const label=el("label","Buscar por cliente o folio"),destination=el("label","Destino");
  search.type="search";select.name="order";
  label.append(search);destination.append(select);root.append(label,destination,more,status);
  const empty=id==="usage"?"Merma":"Gasto general";
  let rows=[],cursor=null,seq=0,timer,selected=null;
  function render(){
    const all=mergeById(rows,selected?[selected]:[],"request_id");
    options(select,[["",empty],...all.map(x=>[x.request_id,x.folio+" · "+x.client_name])]);
  }
  async function load(append=false){
    const n=++seq,bid=business();
    if(!bid)return;
    if(!append){rows=[];cursor=null;}
    more.disabled=true;status.textContent="Consultando…";
    try{
      const page=await orderReferencePage(bid,search.value,cursor);
      if(n!==seq)return;
      rows=mergeById(rows,page.rows,"request_id");cursor=rows.at(-1)?.request_id;
      status.textContent=page.more?"Hay más pedidos.":"";
      more.hidden=!page.more;render();
    }catch(error){if(n===seq)status.textContent=error.message;}
    finally{if(n===seq)more.disabled=false;}
  }
  search.oninput=()=>{clearTimeout(timer);seq++;more.hidden=true;timer=setTimeout(()=>load(),300);};
  select.onchange=()=>{selected=rows.find(x=>x.request_id===select.value)??null;};
  function reset(){
    clearTimeout(timer);seq++;rows=[];cursor=selected=null;search.value="";
    select.replaceChildren();status.textContent="";more.hidden=true;render();
  }
  reset();return {reset,load};
}
