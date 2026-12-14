export class D1Storage {
 constructor(db){this.db=db;}
 async getRate(id){return (await this.db.prepare('SELECT rate_cents FROM pilot_settings WHERE owner_id = ?').bind(id).first())?.rate_cents??null;}
 async setRate(id,rate){await this.db.prepare('INSERT INTO pilot_settings (owner_id,rate_cents) VALUES (?,?) ON CONFLICT(owner_id) DO UPDATE SET rate_cents=excluded.rate_cents').bind(id,rate).run();}
 async insert(id,folio,key,payload){await this.db.prepare('INSERT INTO pilot_orders (owner_id, folio, request_key, payload) VALUES (?, ?, ?, ?) ON CONFLICT(owner_id, request_key) DO NOTHING').bind(id,folio,key,payload).run();}
 async byRequest(id,key){return await this.db.prepare('SELECT folio, payload, version FROM pilot_orders WHERE owner_id = ? AND request_key = ?').bind(id,key).first();}
 async list(id){const res=await this.db.prepare('SELECT version, payload FROM pilot_orders WHERE owner_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 100').bind(id).all();return res.results??[];}
 async byFolio(id,folio){return await this.db.prepare('SELECT version,payload FROM pilot_orders WHERE owner_id = ? AND folio = ?').bind(id,folio).first();}
 async cas(id,folio,version,payload){ const res=await this.db.prepare('UPDATE pilot_orders SET payload=?,version=version+1 WHERE owner_id=? AND folio=? AND version=?').bind(payload,id,folio,version).run();return res.meta?.changes===1;}
}
