import {makeDraft} from "./order-draft.js";
export const choices=["minimum","low","recommended","high","manual"];
export function proposal(d,comparison,row,index){
  const {s}=comparison,offer=row.offer;
  const price=index===4?row.manual:row.prices[index];
  if(!price||!choices[index])throw Error("Selecciona un precio.");
  const sheet=offer.basis==="sheet",area=sheet||offer.basis==="area";
  const size=area?d.width+" × "+d.height+" mm":offer.basis==="length"?d.width+" mm":
    offer.basis==="litre"?d.volume+" ml/pieza":"";
  const description=[s.qty+" × "+offer.product,size].filter(Boolean).join(" · ");
  return {offer_id:offer.id,description,quantity:s.qty,cost_cents:row.cost,sale_cents:price.price,choice:choices[index],
    breakdown:{material:row.material,shipment:offer.freight_cents,transit:offer.transit_cents,
      overhead:s.overhead,extra:s.extra,travel:s.travel,labor:s.labor,units:row.units,discount:row.discount,
      prices:row.prices.map(p=>p.price),manual:s.manual,margins:s.margins,step:s.step,
      layout:sheet?{gap:d.gap,edge:d.edge,count:row.layout.count,rotated:row.layout.rotated}:null}};
}
export function authorizedDraft(bid,previous,estimate){
  if(previous?.pending)throw Error("Primero confirma el pedido en curso.");
  if(!estimate.id||estimate.order_id)throw Error("La propuesta ya se usó o no está disponible.");
  const fields={...previous?.fields,notes:estimate.description,total:(estimate.sale_cents/100).toFixed(2),
    advance:"0",physicalNote:"",method:"cash"};
  const payload={p_business:bid,p_product:"libre",p_variant:"standard",p_width:null,p_height:null,
    p_quantity:estimate.quantity,p_estimate:estimate.id};
  return makeDraft(fields,{payload,quote:{total_cents:estimate.sale_cents,tariff_id:null}});
}
