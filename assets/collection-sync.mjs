// Read-only shadow observer. Never writes, replays or replaces live POS state.
export function createCollectionObserver({subscribe, groups, onUpdate=()=>{}}){
  const states=new Map(), stops=[]; let closed=false;
  for(const group of groups){
    const s={ready:false,rows:new Map(),changes:0,error:null,at:null};states.set(group,s);
    try{stops.push(subscribe(group,snap=>{
      if(closed||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      const changes=s.ready?snap.docChanges():snap.docs.map(doc=>({type:'added',doc}));
      for(const c of changes){if(c.type==='removed')s.rows.delete(c.doc.id);else {const d=c.doc.data();s.rows.set(c.doc.id,d.id===c.doc.id);}}
      s.ready=true;s.changes+=changes.length;s.error=null;s.at=new Date().toISOString();onUpdate();
    },err=>{if(closed)return;s.ready=false;s.error=err.code||'listener-error';onUpdate();}));}catch(err){s.error=err.code||'subscribe-error';}
  }
  return {report(manifests={}){return Object.fromEntries([...states].map(([g,s])=>{const ids=manifests[g],expected=new Set(Array.isArray(ids)?ids:[]);return [g,{ready:s.ready,count:s.rows.size,changes:s.changes,at:s.at,error:s.error,invalid:s.ready?[...s.rows.values()].filter(v=>!v).length:null,missing:s.ready&&Array.isArray(ids)?[...expected].filter(id=>!s.rows.has(id)).length:null,extra:s.ready&&Array.isArray(ids)?[...s.rows.keys()].filter(id=>!expected.has(id)).length:null}];}));},close(){closed=true;for(const stop of stops)stop();states.clear();}};
}
