// Only non-financial operations; receipt-backed replay. No fallback to volatile storage.
export const retryable=e=>['unavailable','deadline-exceeded','aborted','network-request-failed'].includes(String(e?.code||'').split('/').pop());
export function openQueue(scope){
 const dbp=new Promise((resolve,reject)=>{const r=indexedDB.open('spa-pos-operation-queue',1);r.onupgradeneeded=()=>r.result.createObjectStore('ops',{keyPath:'key'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Queue database blocked'));});
 async function action(mode,fn){const db=await dbp;return new Promise((resolve,reject)=>{const t=db.transaction('ops',mode);let r;try{r=fn(t.objectStore('ops'));}catch(e){t.abort();reject(e);return;}t.oncomplete=()=>resolve(r.result);t.onabort=t.onerror=()=>reject(t.error||Error('Queue storage failed'));});}
 const key=id=>JSON.stringify([scope,id]);
 return {async add(kind,id,payload){if(!['product','schedule','employee','appointment'].includes(kind))throw Error('Unsupported operation');await action('readwrite',s=>s.add({key:key(id),scope,id,kind,payload,created:Date.now()}));},async list(){return (await action('readonly',s=>s.getAll())).filter(x=>x.scope===scope).sort((a,b)=>a.created-b.created);},async remove(id){await action('readwrite',s=>s.delete(key(id)));},async close(){(await dbp).close();}};
}
export async function locked(scope,fn){if(!globalThis.navigator?.locks)throw Error('Web Locks unavailable; recovery disabled');return navigator.locks.request('spa-pos-queue:'+scope,{ifAvailable:true},lock=>{if(!lock)throw Error('Another tab is processing operations');return fn();});}
export async function recoverRows(rows,execute,remove,authorized){const result=[];for(const row of rows){if(!authorized())break;try{await execute(row);await remove(row.id);result.push({id:row.id,status:'confirmed'});}catch(e){result.push({id:row.id,status:retryable(e)?'retry':'blocked',error:String(e.message||e)});break;}}return result;}
