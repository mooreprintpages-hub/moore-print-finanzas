// The connected test catalog is loaded from the database; no duplicate tariffs or fixtures.
export function catalogOptions(products,variants,rates){const prices=new Map(rates.map(t=>[t.product_id+":"+t.variant_id,t]));return products.map(p=>({...p,variants:variants.filter(v=>v.product_id===p.product_id).map(v=>({...v,tariff:prices.get(v.product_id+":"+v.variant_id)??null}))}));}
