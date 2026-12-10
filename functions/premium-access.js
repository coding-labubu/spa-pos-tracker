'use strict';
// Read-only entitlement lookup; never accepts customer or price IDs from callers.
function parseConfig(raw) {
  const c = JSON.parse(raw);
  if (!/^(sk|rk)_(test|live)_/.test(c.key || '')) throw Error('billing-config');
  const prices = [c.businessPrice,c.premiumPrice];
  if (c.businessYearlyPrice !== undefined || c.premiumYearlyPrice !== undefined) prices.push(c.businessYearlyPrice,c.premiumYearlyPrice);
  if (prices.some(p=>typeof p !== 'string' || !/^price_/.test(p)) || new Set(prices).size !== prices.length) throw Error('billing-config');
  return {key:c.key,testMode:c.key.includes('_test_'),premium:[c.premiumPrice,c.premiumYearlyPrice].filter(Boolean)};
}
function eligible(s, customer, config, now) {
  return s.customer === customer && s.livemode === !config.testMode && ['active','trialing'].includes(s.status) &&
    (!s.cancel_at || s.cancel_at > now) && (!s.trial_end || s.status !== 'trialing' || s.trial_end > now) &&
    s.items?.data?.some(i=>config.premium.includes(i.price?.id));
}
async function hasPremium({db,uid,raw,allowTest=false,fetcher=fetch,now=Math.floor(Date.now()/1000)}) {
  const config=parseConfig(raw);
  if(config.testMode && !allowTest) return false;
  const customer=(await db.collection(config.testMode?'merchantBillingTest':'merchantBillingLive').doc(uid).get()).data()?.customer;
  if(typeof customer !== 'string' || !/^cus_[A-Za-z0-9]+$/.test(customer)) return false;
  let cursor;
  for(let page=0;page<10;page++) {
    const query=new URLSearchParams({customer,status:'all',limit:'100'});
    if(cursor) query.set('starting_after',cursor);
    const response=await fetcher('https://api.stripe.com/v1/subscriptions?'+query,{headers:{Authorization:'Bearer '+config.key},signal:AbortSignal.timeout(8000)});
    if(!response.ok) throw Error('billing-unavailable');
    const result=await response.json();
    if(!Array.isArray(result.data)) throw Error('billing-unavailable');
    if(result.data.some(s=>eligible(s,customer,config,now))) return true;
    if(!result.has_more) return false;
    const next=result.data.at(-1)?.id;
    if(!next || next===cursor) throw Error('billing-pagination');
    cursor=next;
  }
  throw Error('billing-pagination');
}
module.exports={hasPremium,parseConfig,eligible};
