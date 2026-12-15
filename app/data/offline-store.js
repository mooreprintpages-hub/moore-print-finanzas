// Private WebView IndexedDB. Only encrypted payloads; no access tokens or passwords.
let database;
function db(){if(!database)database=new Promise((resolve,reject)=>{const request=indexedDB.open("mooreprint-offline-v1",4);request.onupgradeneeded=()=>{const d=request.result;if(!d.objectStoreNames.contains("meta"))d.createObjectStore("meta",{keyPath:"id"});if(!d.objectStoreNames.contains("orders"))d.createObjectStore("orders",{keyPath:"id"});if(!d.objectStoreNames.contains("cache"))d.createObjectStore("cache",{keyPath:"id"});if(!d.objectStoreNames.contains("stages"))d.createObjectStore("stages",{keyPath:"id"});if(!d.objectStoreNames.contains("payments"))d.createObjectStore("payments",{keyPath:"id"});};request.onsuccess=()=>{const d=request.result;d.onversionchange=()=>{d.close();database=null;};resolve(d);};request.onerror=()=>{database=null;reject(Error("No se pudo abrir el almacenamiento local."));};request.onblocked=()=>{database=null;reject(Error("Cierra otras ventanas de la aplicación."));};});return database;}
async function operation(store,mode,work){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(store,mode);let request;try{request=work(tx.objectStore(store));}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve(request.result);tx.onabort=tx.onerror=()=>reject(Error("No se confirmó el almacenamiento local."));});}
export const getVault=()=>operation("meta","readonly",s=>s.get("vault"));
export const addVault=meta=>operation("meta","readwrite",s=>s.add(meta));
export const addOfflineOrder=row=>operation("orders","readwrite",s=>s.add(row));
export const getOfflineOrder=id=>operation("orders","readonly",s=>s.get(id));
export const putOfflineOrder=row=>operation("orders","readwrite",s=>s.put(row));
export const removeOfflineOrder=id=>operation("orders","readwrite",s=>s.delete(id));
export const countOfflineOrders=()=>operation("orders","readonly",s=>s.count());
export async function offlinePage(after=null){const rows=await operation("orders","readonly",s=>s.getAll(after?IDBKeyRange.lowerBound(after,true):null,51));return {rows:rows.slice(0,50),more:rows.length>50};}

export async function putCacheBatch(rows){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction("cache","readwrite"),s=tx.objectStore("cache");try{for(const row of rows)s.put(row);}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error("No se confirmó la descarga local."));});}
export async function cachePage(kind,after=null){if(!["clients","orders"].includes(kind))throw Error("Tipo inválido.");const prefix=kind+":",range=IDBKeyRange.bound(after??prefix,prefix+"\uffff",Boolean(after));const rows=await operation("cache","readonly",s=>s.getAll(range,51));return {rows:rows.slice(0,50),more:rows.length>50};}

export const addStage=row=>operation("stages","readwrite",s=>s.add(row));
export const getStage=id=>operation("stages","readonly",s=>s.get(id));
export const putStage=row=>operation("stages","readwrite",s=>s.put(row));
export const countStages=()=>operation("stages","readonly",s=>s.count());
export async function stagePage(after=null){const rows=await operation("stages","readonly",s=>s.getAll(after?IDBKeyRange.lowerBound(after,true):null,51));return {rows:rows.slice(0,50),more:rows.length>50};}
export async function finishStage(id,cacheRow){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(["stages","cache"],"readwrite");try{if(cacheRow)tx.objectStore("cache").put(cacheRow);tx.objectStore("stages").delete(id);}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error("No se confirmó el cambio local."));});}

export const addOfflinePayment=row=>operation("payments","readwrite",s=>s.add(row));
export const getOfflinePayment=id=>operation("payments","readonly",s=>s.get(id));
export const countOfflinePayments=()=>operation("payments","readonly",s=>s.count());
export async function offlinePaymentPage(after=null){const rows=await operation("payments","readonly",s=>s.getAll(after?IDBKeyRange.lowerBound(after,true):null,51));return {rows:rows.slice(0,50),more:rows.length>50};}
export async function finishOfflinePayment(id,cacheRow){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(["payments","cache"],"readwrite");try{if(cacheRow)tx.objectStore("cache").put(cacheRow);tx.objectStore("payments").delete(id);}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error("No se confirmó el pago local."));});}

const backupStores=["orders","stages","payments"];
export async function snapshotPending(){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(backupStores,"readonly"),requests=Object.fromEntries(backupStores.map(k=>[k,tx.objectStore(k).getAll()]));tx.oncomplete=()=>resolve(Object.fromEntries(backupStores.map(k=>[k,requests[k].result])));tx.onabort=tx.onerror=()=>reject(Error("No se pudo leer la cola completa."));});}
export async function installBackup(meta,stores){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(["meta","cache",...backupStores],"readwrite");let failure="No se confirmó la restauración.";const checks=["meta","cache",...backupStores].map(k=>tx.objectStore(k).count());let finished=0;for(const request of checks)request.onsuccess=()=>{if(++finished!==checks.length)return;if(checks.some(r=>r.result!==0)){failure="La restauración requiere una instalación sin bóveda ni datos locales.";tx.abort();return;}try{tx.objectStore("meta").add(meta);for(const k of backupStores)for(const row of stores[k])tx.objectStore(k).add(row);}catch(e){tx.abort();}};tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error(failure));});}
