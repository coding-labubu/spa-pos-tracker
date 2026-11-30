// Product-only pilot. No payment or ledger operations accepted.
export async function commitProduct({run, productRef, receiptRef, timestamp, operation, authorized}) {
  return run(async tx => {
    if (!authorized()) throw Error('Session changed');
    const receipt = await tx.get(receiptRef);
    if (receipt.exists()) {
      const r=receipt.data();
      if(r.productId!==operation.productId || r.uid!==operation.uid || r.revision!==operation.base+1) throw Error('Receipt mismatch');
      return 'already-committed';
    }
    const old=await tx.get(productRef);
    if ((old.exists()?old.data().revision:0)!==operation.base) throw Error('Product revision conflict');
    if (!authorized()) throw Error('Session changed');
    tx.set(productRef,{...operation.data,revision:operation.base+1,updatedAt:timestamp()});
    tx.set(receiptRef,{productId:operation.productId,uid:operation.uid,revision:operation.base+1,committedAt:timestamp()});
    return 'committed';
  });
}
export function productQueue(scope, storage=globalThis.localStorage) {
  const key='pos-product-queue-v1:'+encodeURIComponent(scope);
  return {
    read(){const raw=storage.getItem(key);return raw?JSON.parse(raw):null;},
    put(op){if(storage.getItem(key))throw Error('Pending product operation exists');storage.setItem(key,JSON.stringify(op));},
    clear(id){const raw=storage.getItem(key);if(raw&&JSON.parse(raw).id===id)storage.removeItem(key);}
  };
}
