import { APP_CHECK_SITE_KEY } from './app-check-config.mjs?v=863';
import { bootstrapAppCheck } from './app-check-bootstrap.mjs?v=863';
import {createStaffWorkspace} from './staff-workspace.mjs?v=20261208-staff-permissions';
import {effectivePlan,planAllows,staffLimits,employeeExpansionAllowed,timerExpansionAllowed} from './plan-access.mjs?v=20261207-plan-access';
import {renderMerchantBilling} from './merchant-billing.mjs?v=20261207-onboarding';
import {createBookingVoice,bookingVoiceLanguage} from './booking-voice.mjs?v=20261206-voice-booking';
import {parseBookingText} from './booking-text.mjs?v=20261206-booking-confirmation';
import {normalizeBookingRequest,suggestBookings,recheckBookingOption,assistantBookingRows,bookingOptionChanges} from './booking-assistant.mjs?v=20261206-booking-confirmation';
import {payrollFields, payrollNet, payrollCents, payrollOverlaps, validPayrollSignature, bookingRequestReward, bookingRequestRewardRows, bookingRequestRewardTotal} from './payroll.mjs?v=20261206-request-rewards';
import {regionalLocale,regionalTimestamp,regionalClock,regionalMoney} from './regional.mjs?v=20261202-global-05c1q';
import {explicitText,loadRuntimeCatalog,placeholderPair,languageChoice,loadCatalog,catalogPair,previewChoice,loadPreview,previewText,localeOptions,resolveLocale,displayPair,systemStatus,systemMessage,accountLocaleKey,readAccountLocale,writeAccountLocale} from './i18n.mjs?v=20261202-global-05c1q';
import {buildSlotIndex} from './slot-lock.mjs';
import {initializeMarkers} from './resource-repair.mjs';
import {inspectOccupancy,markerStatus} from './resource-recovery.mjs';
import {validateOccupancy,occupancyKeys,readOccupancyMarkers} from './occupancy-engine.mjs?v=20261206-transfer';
import {writeLocks} from './resource-lock.mjs';
import { validateReservations } from './appointment-guard.mjs';
import {openQueue,locked,recoverRows} from './persistent-queue.mjs';
import { commitModule } from './module-transaction.mjs';
import { commitSchedule } from './schedule-transaction.mjs';
import { commitProduct, productQueue } from './transaction-engine.mjs';
import { createCollectionObserver } from './collection-sync.mjs';

  import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js';
  import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
  import { doc, setDoc, getDocFromServer, collection, query, where, orderBy, limit, getDocsFromServer, writeBatch, runTransaction, onSnapshot, serverTimestamp, initializeFirestore, Bytes } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
  import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence, browserLocalPersistence, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCwcwtECiFjZYiny6RruwV0qt7D6kGPcjU',
    authDomain: 'spa-pos-tracker-af386.firebaseapp.com',
    projectId: 'spa-pos-tracker-af386',
    storageBucket: 'spa-pos-tracker-af386.firebasestorage.app',
    messagingSenderId: '799158416407',
    appId: '1:799158416407:web:9a0de7a73583e7ddd45852'
  };

  const LEGACY_ADMIN_UID = '8qzT5mvmg6SX9MkEhywAb5iVB8u2';
  let ADMIN_UID = null;
  let FIRESTORE_DOC_PATH = ['pos_systems', 'default_store'];
  let activeStoreCode = 'COMFIGLOW';
  const legacyOwner = () => currentUser?.uid === LEGACY_ADMIN_UID;
  const ownerMode = () => sessionStorage.getItem('posLoginMode') === 'owner' || localStorage.getItem('posLoginMode') === 'owner';
  const zone = () => staffView?.storeZone || state.storeZone || 'America/Los_Angeles';
  function dayAt(ms=Date.now(), tz=zone()) { const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ms).map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`; }
  const todayStr = () => dayAt();
  const nowStr = () => storeTime(Date.now());
  function storeTime(ms){return new Date(ms).toLocaleString('en-US',{timeZone:zone()});}
  const displayRegion=()=>regionalLocale(activeLocale);
  const displayStoreTime=ms=>regionalTimestamp(ms,zone(),displayRegion(),activeLocale==='en');
  const displayMoney=n=>regionalMoney(n,displayRegion(),'USD');
  function storeHour(){return new Intl.DateTimeFormat('en-GB',{timeZone:zone(),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());}

  let ledgerRevision = 0;
  // Last fully hydrated/saved state is the three-way merge base for concurrent POS clients.
  let lastSyncedState = null;
  let lastHydratedRevision = 0;
  let savePendingCount = 0;
  let queuedSaveSnapshot = null;
  let remoteRefreshRequested = false;
  let remoteRefreshRunning = false;
  let state = {
    paymentPending: null,
    paymentConfig: {squareEnabled:true, methods:{}},
    lang: (localStorage.getItem('posUILang') || localStorage.getItem('posLoginLang')) === 'en' ? 'en' : 'zh',
    role: null,
    therapistViewId: null,
    storeZone: "America/Los_Angeles", dispatchDays: {}, dispatchRecords: {}, dispatchControls: {}, rewardCodes: [], contractTemplate: null,
    employees: [],
    services: [],
    orders: [],
    tips: [],
    serviceFees: [],
    expenses: [],
    timers: [],
    appointments: [],
    members: [],
    receipts: [],

    timerCancelPin: '',
    memberCfg: {
      singlePrice: 99,
      singleDisc: 10,
      doublePrice: 169,
      doubleDisc: 15,
      pointsPerDollar: 1
    },
    cardFeeConfig: { mode: 'off', value: 0 },
    revenueRules: {
      countGiftCardSale: true,
      countGiftCardUse: false,
      countCouponSale: true,
      countCouponUse: false
    },
    auditLogs: [],
    quickTips: [5, 10, 20],
    selectedStaffId: null,
    filterStaffId: null,
    tipType: '银行卡小费',
    sfPayMethod: '银行卡',
    period: 'day',
    soundEnabled: true,
    touchMode: false,
    scale: '',
    eyeCare: false
  };

  const EMPTY_STATE = structuredClone(state);

  let checkoutCart = [];
  let sensitiveUnlocked = false;
  let loggedInStaffId = null;
  let db = null;
  let auth = null;
  let currentUser = null;
  let cloudDocRef = null;
  let unsubscribeCloud = null;
  let cloudEnabled = false;
  let initialCloudLoaded = false;
  let isApplyingRemote = false;
  let saveQueue = Promise.resolve();
  let cloudDirty = false;
  let cloudRetryTimer = null;
  let cloudRetryAttempt = 0;
  let lastCloudSaveError = null;
  let sessionVersion = 0;

  function isFirebaseConfigured() {
    return Boolean(FIREBASE_CONFIG.apiKey && !FIREBASE_CONFIG.apiKey.startsWith('YOUR_') && FIREBASE_CONFIG.projectId);
  }

  let lastCloudBadge=null;
  function setCloudBadge(text, cls = 'tag-amber') {
    lastCloudBadge={text,cls};
    refreshCloudBadgeLocale();
  }
  function refreshCloudBadgeLocale(){
    const node=document.getElementById('cloudStatusBadge');
    if(!node||!lastCloudBadge)return;
    node.className=`tag ${lastCloudBadge.cls}`;
    node.textContent=systemMessage(lastCloudBadge.text,activeLocale);
  }

  function sanitizeStateData(incoming) {
    if (!incoming || typeof incoming !== 'object') return {};
    const clean = structuredClone(incoming);
    delete clean.sensitivePassword; if(currentUser && !legacyOwner() && clean.paymentConfig)clean.paymentConfig.squareEnabled=false;
    delete clean.passwords;
    delete clean.updatedAt;
    delete clean.role;
    delete clean.therapistViewId;
    return clean;
  }

  function syncClone(value) {
    return value === undefined ? undefined : Array.isArray(value) || value===null || typeof value!=='object' ? structuredClone(value) : sanitizeStateData(value);
  }
  // V2.3.3: only empty placeholders are automatically excluded from the local view.
  const validTimerId=id=>typeof id==='string'&&id.trim()!==''&&!['undefined','null'].includes(id);
  const emptyTimer=t=>t===null||t===undefined||(typeof t==='object'&&!Array.isArray(t)&&Object.keys(t).length===0);
  const ghostDispatch=(key,r)=>key==='undefined'&&r&&typeof r==='object'&&Object.keys(r).every(k=>['day','cancelled'].includes(k))&&r.cancelled===false;
  let integrityIssues=[];
  function cleanTimerView(data){
    const issues=[];
    if(Array.isArray(data.timers))data.timers=data.timers.filter((t,i)=>{if(emptyTimer(t)){issues.push({group:'timers',index:i,record:t??null});return false;}return true;});
    if(ghostDispatch('undefined',data.dispatchRecords?.undefined)){issues.push({group:'dispatchRecords',key:'undefined',record:data.dispatchRecords.undefined});delete data.dispatchRecords.undefined;}
    if(issues.length){integrityIssues.push(...issues);integrityIssues=integrityIssues.slice(-100);}
    return data;
  }
  function validateTimerRecord(t){return !!t&&typeof t==='object'&&!Array.isArray(t)&&validTimerId(t.id);}
  function integrityError(message){const e=Error(message);e.code='data-integrity';return e;}
  function downloadIntegrityBackup(data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='pos-integrity-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  // Explicit, narrowly scoped recovery: no valid service, payment or historical record is deleted.
  async function repairIntegrity(){
    if(!cloudEnabled||!initialCloudLoaded||cloudDirty||savePendingCount||confirmedStartBusy||squareBusy||state.paymentPending||!navigator.onLine)return alert(uiText("请等待当前操作完成","Finish pending operations first"));
    const session=sessionVersion,target=cloudDocRef,store=activeStoreCode;
    const local=structuredClone(state),base=structuredClone(lastSyncedState);
    downloadIntegrityBackup({store,local,base,issues:integrityIssues});
    if(!confirm(uiText("已请求导出备份。仅清理有取消证据且无已索引财务关联的空白计时占位及 undefined 排工占位；不会删除有效服务。确认已保存备份并核对门店没有正在操作？","Backup export requested. Only empty timer placeholders with cancellation evidence and no indexed financial links, and undefined dispatch placeholders, will be cleaned. Valid services will not be deleted. Confirm backup saved and store idle?")))return;
    confirmedStartBusy=true;
    try{
      await runTransaction(db,async tx=>{
        if(session!==sessionVersion)throw Error('Session changed');
        const root=await tx.get(target);if(!root.exists())throw Error('Ledger missing');const d=root.data();
        if(d.paymentPending||d.operationalSchema!==1)throw Error('Payment pending or schema not ready');
        const ids=d.operationalIds.timers, dispatchIds=d.operationalIds.dispatchRecords;
        const rows=await Promise.all(ids.map(id=>tx.get(doc(db,'businesses',store,'activeSessions',id))));
        const markers=await Promise.all(ids.map(id=>tx.get(doc(db,'businesses',store,'cancelledSessions',id))));
        const ghostRef=doc(db,'businesses',store,'dispatchRecords','r_undefined'),ghost=await tx.get(ghostRef);
        const remove=[];const evidence=[];
        const candidates=ids.filter((id,i)=>!rows[i].exists()||emptyTimer(rows[i].data().record));
        const checks=await Promise.all(candidates.map(id=>tx.get(doc(db,'businesses',store,'dispatchRecords',id))));
        const financialRefs=Object.entries(financialGroups).flatMap(([key,group])=>(d.financialIds?.[key]||[]).map(id=>doc(db,'businesses',store,group,id)));
        if(d.financialSchema!==1||financialRefs.length>400||Object.keys(financialGroups).some(k=>!Array.isArray(d.financialIds?.[k])))throw Error('Financial manifest requires manual review');
        const financial=await Promise.all(financialRefs.map(ref=>tx.get(ref)));
        if(financial.some(row=>!row.exists()))throw Error('Missing financial document');
        for(let j=0;j<candidates.length;j++){const id=candidates[j],i=ids.indexOf(id),key=decodeURIComponent(id.slice(2));const dispatch=checks[j];
          if(!(markers[i].exists()||d.cancelledTimerIds?.[id]===true)||!dispatch.exists()||dispatch.data().record?.cancelled!==true)throw integrityError('Cancellation evidence missing: '+id);
          if(financial.some(row=>JSON.stringify(row.data()).includes(key))||JSON.stringify(d.paymentPending||{}).includes(key))throw integrityError('Financial reference requires manual review: '+id);
        }
        for(let i=0;i<ids.length;i++){
          const row=rows[i].exists()?rows[i].data():null;
          if(row&&row.id===ids[i]&&typeof row.key==='string'&&'r_'+encodeURIComponent(row.key)===ids[i]&&emptyTimer(row.record)){remove.push(ids[i]);evidence.push({id:ids[i],record:row});}
          else if(!row&&markers[i].exists()){remove.push(ids[i]);evidence.push({id:ids[i],cancelled:true});}
          else if(!row||!validateTimerRecord(row.record)||row.record.id!==row.key)throw integrityError('Unresolved timer: '+ids[i]);
        }
        const g=ghost.exists()&&ghost.data().id==='r_undefined'&&ghost.data().key==='undefined'&&ghostDispatch('undefined',ghost.data().record);
        if(g)evidence.push({id:'r_undefined',record:ghost.data()});
        if(!remove.length&&!g)return;
        if(session!==sessionVersion)throw Error('Session changed');
        for(const id of remove){const i=ids.indexOf(id);if(rows[i].exists())tx.delete(rows[i].ref);if(!markers[i].exists())tx.set(markers[i].ref,{id,cancelledAt:serverTimestamp()});}
        if(g)tx.delete(ghostRef);
        tx.update(target,{operationalIds:{...d.operationalIds,timers:ids.filter(id=>!remove.includes(id)),dispatchRecords:g?dispatchIds.filter(id=>id!=='r_undefined'):dispatchIds},ledgerRevision:Number(d.ledgerRevision||0)+1,updatedAt:serverTimestamp(),auditLogs:[{time:new Date().toISOString(),role:'boss',action:'Integrity recovery',detail:JSON.stringify(evidence)},...(d.auditLogs||[])].slice(0,300)});
      });
      if(session!==sessionVersion)return;
      cleanTimerView(state);if(lastSyncedState)cleanTimerView(lastSyncedState);
      confirmedStartBusy=false;
      if(cloudDirty){if(!await saveState())throw Error('Local changes still unsynced; retain backup');}
      await refreshCloudFromServer(session);alert(uiText("修复事务已完成，请检查同步诊断","Recovery transaction completed; check diagnostics"));
    }catch(e){lastCloudSaveError=e;alert(uiText("修复未完全确认，请保留备份","Recovery not fully confirmed; keep the backup")+': '+e.message);}
    finally{if(session===sessionVersion)confirmedStartBusy=false;}
  }
  // V2.3.5: Firestore map ordering is not semantically significant.
  function canonicalSync(v){
    if(Array.isArray(v))return v.map(canonicalSync);
    if(v && typeof v==='object' && (Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalSync(v[k])]));
    return v;
  }
  function syncEqual(a,b){
    if(a===undefined||b===undefined)return a===b;
    try{return JSON.stringify(canonicalSync(a))===JSON.stringify(canonicalSync(b));}catch{return false;}
  }
  async function scanLegacyLedger(){
    if(!cloudEnabled||!cloudDocRef||!initialCloudLoaded||savePendingCount||confirmedStartBusy||squareBusy||state.paymentPending)throw Error('Finish pending operations first');
    const target=cloudDocRef,store=activeStoreCode,session=sessionVersion;
    const first=await getDocFromServer(target);if(!first.exists())throw Error('Ledger missing');const root=first.data();
    const groups=[...employeeGroups.map(group=>({group,ids:root.employeeIds,employee:true})),...Object.entries(liveGroups).map(([key,group])=>({group,key,ids:root[schemaFor(key)+'Ids']?.[key]}))];
    const snapshots=await Promise.all(groups.map(g=>getDocsFromServer(collection(db,'businesses',store,g.group))));
    const last=await getDocFromServer(target);if(session!==sessionVersion||!last.exists()||!syncEqual(root,last.data()))throw Error('Ledger changed during scan; retry when idle');
    const report={store,revision:root.ledgerRevision,schemas:{employee:root.employeeSchema,operational:root.operationalSchema,financial:root.financialSchema},dirty:cloudDirty,groups:[]};
    for(let i=0;i<groups.length;i++){
      const g=groups[i],rows=new Map(snapshots[i].docs.map(d=>[d.id,d.data()])),ids=Array.isArray(g.ids)?g.ids:[],issues=[];
      if(!Array.isArray(g.ids))issues.push('Missing manifest');
      if(new Set(ids).size!==ids.length)issues.push('Duplicate manifest IDs');
      for(const id of ids){const r=rows.get(id);if(!r){issues.push('Missing: '+id);continue;}if(r.id!==id)issues.push('ID mismatch: '+id);
        if(!g.employee&&(typeof r.key!=='string'||'r_'+encodeURIComponent(r.key)!==id||!r.record||typeof r.record!=='object'))issues.push('Invalid record: '+id);
        if(g.key==='timers'&&(!validateTimerRecord(r.record)||r.record.id!==r.key))issues.push('Invalid timer: '+id);
        if(g.key==='dispatchRecords'&&r.key==='undefined')issues.push('Undefined dispatch: '+id);
        if(g.group==='employees'){const local=state.employees.find(e=>e.id===id);if(local&&!syncEqual(local.schedule,r.schedule))issues.push('Local/server schedule differs: '+id);}
      }
      const indexed=new Set(ids);for(const id of rows.keys())if(!indexed.has(id))issues.push('Unindexed: '+id);
      report.groups.push({group:g.group,indexed:ids.length,documents:rows.size,issues});
    }
    return report;
  }

  // Three-way merge: preserve independent edits from both devices.
  // When both devices changed the same scalar field, the value already committed
  // in Firestore wins. This avoids overwriting another device's latest value.
  function mergeConcurrentValue(base, local, remote) {
    if (syncEqual(local, base)) return remote;
    if (syncEqual(remote, base)) return local;
    if (syncEqual(local, remote)) return local;
    if (base !== undefined && (local === undefined || remote === undefined)) return undefined;
    const plain = v => v && typeof v === 'object' && !Array.isArray(v) &&
      (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
    if (plain(base) || plain(local) || plain(remote)) {
      const b = plain(base) ? base : {}, l = plain(local) ? local : {}, r = plain(remote) ? remote : {};
      const out = {};
      for (const key of new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])) {
        const value = mergeConcurrentValue(b[key], l[key], r[key]);
        if (value !== undefined) out[key] = value;
      }
      return out;
    }
    if (Array.isArray(base) || Array.isArray(local) || Array.isArray(remote)) {
      const b = Array.isArray(base) ? base : [], l = Array.isArray(local) ? local : [], r = Array.isArray(remote) ? remote : [];
      const keyOf = v => v && typeof v === 'object'
        ? String(v.id ?? v.storageId ?? v.code ?? v.giftCode ?? v.sessionId ?? JSON.stringify(canonicalSync(v)))
        : JSON.stringify(v);
      const bm = new Map(b.map(v => [keyOf(v), v])), lm = new Map(l.map(v => [keyOf(v), v])), rm = new Map(r.map(v => [keyOf(v), v]));
      const out = [];
      for (const key of new Set([...bm.keys(), ...lm.keys(), ...rm.keys()])) {
        const value = mergeConcurrentValue(bm.get(key), lm.get(key), rm.get(key));
        if (value !== undefined) out.push(value);
      }
      return out;
    }
    // Same scalar changed on both devices: retain Firestore's committed value.
    return remote;
  }
  function recordMapFor(payload, key) {
    const value = key === 'resources' ? (payload.resources ?? resDefaults()) : payload[key];
    return new Map(opRows(key, value).map(row => [row.id, row]));
  }
  function rootSyncFields(payload) {
    const result = { ...payload };
    for (const key of Object.keys(liveGroups)) delete result[key];
    for (const key of ['employees','employeeIds','employeeSchema','operationalSchema','operationalIds',
      'financialSchema','financialIds','ledgerRevision','updatedAt','sensitivePassword','cancelledTimerIds']) delete result[key];
    return result;
  }
  function auditDelta(baseRows, desiredRows, remoteRows) {
    const keyOf = row => JSON.stringify([row?.time,row?.role,row?.action,row?.detail]);
    const baseKeys = new Set((baseRows || []).map(keyOf));
    const remote = [...(remoteRows || [])];
    const seen = new Set(remote.map(keyOf));
    for (const row of desiredRows || []) {
      const k = keyOf(row);
      if (!baseKeys.has(k) && !seen.has(k)) { remote.unshift(row); seen.add(k); }
    }
    return remote.slice(0, 300);
  }

  function mergeStateData(incoming) {
    const clean = cleanTimerView(sanitizeStateData(incoming));
    state = {
      ...state,
      ...clean,
      lang: resolveLocale(personalLocale(),clean.businessProfile?.defaultLanguage,clean.lang||legacyCloudLocale)==='zh'?'zh':'en',
      memberCfg: { ...state.memberCfg, ...(clean.memberCfg || {}) },
      cardFeeConfig: { ...EMPTY_STATE.cardFeeConfig, ...(clean.cardFeeConfig || {}) },
      revenueRules: { ...state.revenueRules, ...(clean.revenueRules || {}) },
      expenses: Array.isArray(clean.expenses) ? clean.expenses : state.expenses,
      appointments: Array.isArray(clean.appointments) ? clean.appointments : state.appointments,
      receipts: Array.isArray(clean.receipts) ? clean.receipts : state.receipts,
      quickTips: Array.isArray(clean.quickTips) ? clean.quickTips : state.quickTips,
      role: currentUser?.uid === ADMIN_UID ? 'boss' : null
    };
    legacyCloudLocale=clean.lang||legacyCloudLocale;
    const inherited=resolveLocale(personalLocale(),clean.businessProfile?.defaultLanguage,clean.lang||legacyCloudLocale);
    if(inherited!==activeLocale){activeLocale=inherited;loadPreview(inherited).then(()=>{if(activeLocale!==inherited)return;applyAppearance();if(!document.getElementById("appContainer").hidden)renderAll();else if(!document.getElementById("staffPortalContainer").hidden)renderStaffPortal();localizeUI();});}
    ledgerRevision = Number(incoming.ledgerRevision || ledgerRevision || 0);
    lastHydratedRevision = ledgerRevision;
    lastSyncedState = syncClone(state);
  }

  // V2.2.2: owner-only live employee documents; root retains only an ID manifest.
  const employeeGroups=['employees','employeePrivate','compensation'];
  function employeeRef(group,id){return doc(db,'businesses',activeStoreCode,group,id);}
  function splitEmployee(e){
    const {id,name,role,leaves,base,tax,schedule,...privateFields}=e;
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error('Invalid employee ID');
    return [{id,name:name||'',role:role||'',leaves:leaves||[],...(schedule?{schedule}: {})},{id,...privateFields},{id,base:base??0,tax:tax??0}];
  }
  // V2.2.2: operational collections, committed with the ledger revision.
  const operationalGroups={appointments:'appointments',services:'services',resources:'resources',timers:'activeSessions',dispatchDays:'dispatchDays',dispatchRecords:'dispatchRecords',dispatchControls:'dispatchControls'};
  const financialGroups={orders:'completedServices',tips:'tips',serviceFees:'serviceFees',expenses:'expenses',members:'memberships',receipts:'receipts',rewardCodes:'rewardCodes'};
  const liveGroups={...operationalGroups,...financialGroups};
  const schemaFor=k=>Object.hasOwn(financialGroups,k)?'financial':'operational';
  const operationalMaps=new Set(['dispatchDays','dispatchRecords','dispatchControls']);
  function opRef(key,id){return doc(db,'businesses',activeStoreCode,liveGroups[key],id);}
  function opRows(key,value){
    const entries=operationalMaps.has(key)?Object.entries(value||{}):(value||[]).map((record,index)=>[key==='receipts'?(record?.storageId??record?.id):record?.id,record]);
    const seen=new Set();return entries.map(([keyValue,record])=>{
      if(typeof keyValue!=='string'||!keyValue.length||!record||typeof record!=='object'||(key==='timers'&&!validateTimerRecord(record)))throw integrityError('Invalid operational record: '+key+' / '+String(keyValue));
      const id='r_'+encodeURIComponent(keyValue);if(id.length>1400||seen.has(id))throw Error('Invalid or duplicate operational ID: '+key);seen.add(id);
      return {id,key:keyValue,record};
    });
  }
  function operationalPayload(payload){return Object.fromEntries(Object.keys(liveGroups).map(k=>[k,opRows(k,k==='resources'?(payload.resources??resDefaults()):payload[k])]));}
  function operationalRoot(root,rows){
    root.operationalSchema=1;root.operationalIds={};root.financialSchema=1;root.financialIds={};
    for(const [key,list] of Object.entries(rows)){root[key]=operationalMaps.has(key)?{}:[];root[schemaFor(key)+'Ids'][key]=list.map(x=>x.id);}
    return root;
  }
  async function hydrateLedger(target,onRootReady){
    const session=sessionVersion;
    for(let attempt=0;attempt<8;attempt++){
      if(session!==sessionVersion)throw Error('Session changed during loading');
      try{return await hydrateLedgerOnce(target,onRootReady);}
      catch(error){
        if(error.code!=='ledger-revision-changed'||attempt===7)throw error;
        await new Promise(resolve=>setTimeout(resolve,300*Math.pow(2,attempt)));
      }
    }
  }
  async function hydrateLedgerOnce(target,onRootReady){
    // Read the root once, then fetch all manifested documents concurrently.
    // A second root read verifies that no ledger revision changed during hydration.
    const rootSnap=await getDocFromServer(target);
    if(!rootSnap.exists())return null;
    const data=rootSnap.data();
    if(typeof onRootReady==='function')onRootReady(data);
    const tasks=[];
    if(data.employeeSchema===1){
      const ids=data.employeeIds;
      if(!Array.isArray(ids)||new Set(ids).size!==ids.length)throw Error('Invalid employee manifest');
      for(const id of ids){
        for(const group of employeeGroups)tasks.push({kind:'employee',id,group,ref:employeeRef(group,id)});
      }
    }
    for(const key of Object.keys(liveGroups)){
      const schema=schemaFor(key);if(data[schema+'Schema']!==1)continue;
      const ids=data[schema+'Ids']?.[key];
      if(!Array.isArray(ids)||new Set(ids).size!==ids.length)throw Error('Invalid operational manifest: '+key);
      for(const id of ids)tasks.push({kind:'live',key,id,ref:opRef(key,id)});
    }
    const buckets=new Map();
    for(const t of tasks){const group=t.kind==='employee'?t.group:liveGroups[t.key];if(!buckets.has(group))buckets.set(group,[]);buckets.get(group).push(t);}
    const rowsByGroup=new Map(await Promise.all([...buckets.keys()].map(async group=>{
      const snap=await getDocsFromServer(collection(db,'businesses',activeStoreCode,group));
      return [group,new Map(snap.docs.map(d=>[d.id,d.data()]))];
    })));
    const results=tasks.map(t=>{const row=rowsByGroup.get(t.kind==='employee'?t.group:liveGroups[t.key])?.get(t.id);
      if(!row||row.id!==t.id||(t.kind==='live'&&'r_'+encodeURIComponent(row.key)!==t.id)){const e=Error('Manifest changed during collection read');e.code='ledger-revision-changed';throw e;}return row;});
    const employeesById=new Map(),liveRowsByKey=new Map();
    for(let i=0;i<tasks.length;i++){const t=tasks[i],row=results[i];if(t.kind==='employee'){const current=employeesById.get(t.id)||{};Object.assign(current,t.group==='employees'?row:Object.fromEntries(Object.entries(row).filter(([k])=>k!=='schedule')));employeesById.set(t.id,current);}else{if(!liveRowsByKey.has(t.key))liveRowsByKey.set(t.key,new Map());liveRowsByKey.get(t.key).set(t.id,row);}}
    if(data.employeeSchema===1)data.employees=(data.employeeIds||[]).map(id=>{const e=employeesById.get(id);if(!e||!e.name)throw Error('Incomplete employee record: '+id);return e;});
    for(const key of Object.keys(liveGroups)){
      const schema=schemaFor(key);if(data[schema+'Schema']!==1)continue;
      const ids=data[schema+'Ids']?.[key]||[],byId=liveRowsByKey.get(key)||new Map();
      const rows=ids.map(id=>byId.get(id));
      data[key]=operationalMaps.has(key)?Object.fromEntries(rows.map(x=>[x.key,x.record])):rows.map(x=>x.record);
    }
    const verify=await getDocFromServer(target);
    if(!verify.exists())throw Error('Ledger disappeared during loading');
    const latest=verify.data();
    if(Number(latest.ledgerRevision||0)!==Number(data.ledgerRevision||0)){const error=Error('门店正在被其他设备更新，系统将自动重新同步 / Store is being updated by another device; retrying synchronization.');error.code='ledger-revision-changed';throw error;}
    return data;
  }
  async function scanResourceIntegrity(includeBaseline=false){
    if(!canEditTimer()||cloudDirty||savePendingCount||remoteRefreshRunning)throw Error('Finish pending operations first');
    const target=cloudDocRef,store=activeStoreCode,session=sessionVersion,uid=currentUser.uid;
    const authorized=()=>session===sessionVersion&&store===activeStoreCode&&uid===currentUser?.uid;
    const first=await getDocFromServer(target),root=first.data();
    if(!authorized()||!root||root.operationalSchema!==1||root.paymentPending)throw Error('Schema or session not ready');
    const load=async key=>{const ids=root.operationalIds?.[key];if(!Array.isArray(ids)||new Set(ids).size!==ids.length)throw Error('Invalid manifest: '+key);const docs=await getDocsFromServer(collection(db,'businesses',store,liveGroups[key]));const map=new Map(docs.docs.map(d=>[d.id,d.data()]));return ids.map(id=>{const row=map.get(id);if(!row?.record||row.id!==id||'r_'+encodeURIComponent(row.record.id)!==id)throw Error('Invalid source: '+key);return row.record;});};
    const [appointments,timers,resources]=await Promise.all(['appointments','timers','resources'].map(load));
    if(!authorized()||zone()!==(root.storeZone||'America/Los_Angeles'))throw Error('Session or store timezone changed');
    const report=inspectOccupancy({appointments,timers,resources,epoch:resEpoch,dayAt,now:Date.now()});
    if(report.keys.length>500)throw Error('Scan exceeds 500 markers; use a scoped maintenance tool');
    const markers=[];for(let i=0;i<report.keys.length;i+=25){if(!authorized())throw Error('Session changed');markers.push(...await Promise.all(report.keys.slice(i,i+25).map(async key=>{const snap=await getDocFromServer(doc(db,'businesses',store,'appointmentLockRevisions',key));return {key,status:markerStatus(key,snap.exists()?snap.data():undefined)};})));}
    const last=await getDocFromServer(target);if(!authorized()||!last.exists()||!syncEqual(root,last.data()))throw Error('Ledger changed during scan; retry');
    const shadowSlots=buildSlotIndex({appointments,timers,resources,epoch:resEpoch,now:Date.now()});
    const result={store,revision:root.ledgerRevision,mode:'read-only',issues:report.issues,markers:markers.filter(m=>m.status!=='valid'),checked:markers.length};
    result.slotShadow={...shadowSlots,slots:undefined,slotCount:shadowSlots.slots.length};
    return includeBaseline?{report:result,baseline:root}:result;
  }
  function getCloudPayload() {
    for(const k of Object.keys(financialGroups)){for(const row of state[k]||[]){if(k==='receipts'){row.storageId??=crypto.randomUUID();}else{row.id??=crypto.randomUUID();}}} const payload=sanitizeStateData(state);payload.lang=legacyCloudLocale;return payload;
  }

  window.addEventListener('beforeunload', e=>{if(cloudDirty||savePendingCount){e.preventDefault();e.returnValue='';}});
  document.getElementById('cloudStatusBadge').addEventListener('click',()=>{
    const d=document.createElement('dialog');const title=document.createElement('h3');title.textContent='云端同步诊断 / Sync diagnostics';d.append(title);
    const pre=document.createElement('pre');pre.style.whiteSpace='pre-wrap';pre.textContent=JSON.stringify({online:navigator.onLine,connected:cloudEnabled,pending:savePendingCount,dirty:cloudDirty,revision:ledgerRevision,error:lastCloudSaveError?.code||lastCloudSaveError?.message||null,paymentPending:!!state.paymentPending,remoteRefreshRunning,confirmedStartBusy,refreshMs:syncMetrics.refreshMs,recentOperations:syncMetrics.operations,collectionListeners:hotSync?.metrics||{},integrityIssues:integrityIssues.map(({record,...meta})=>meta)},null,2);d.append(pre);
    const retry=document.createElement('button');retry.textContent='重新同步 / Retry';retry.disabled=!!(savePendingCount||state.paymentPending||squareBusy);retry.onclick=async()=>{retry.disabled=true;if(cloudDirty)await saveState();else await refreshCloudFromServer();d.close();};d.append(retry);
    const repair=document.createElement('button');repair.textContent='备份并核对修复 / Backup & repair';repair.onclick=async()=>{repair.disabled=true;await repairIntegrity();d.close();};d.append(repair);
    const scan=document.createElement('button');scan.textContent='历史账本扫描（只读） / Legacy scan';scan.onclick=async()=>{scan.disabled=true;pre.textContent='Scanning server ledger…';try{const report=await scanLegacyLedger();pre.textContent=JSON.stringify(report,null,2);const exportBtn=document.createElement('button');exportBtn.textContent='导出扫描报告 / Export report';exportBtn.onclick=()=>downloadIntegrityBackup(report);d.append(exportBtn);}catch(e){pre.textContent='Scan failed: '+e.message;}finally{scan.disabled=false;}};d.append(scan);
    const resourceScan=document.createElement('button');resourceScan.textContent='资源完整性预检（只读） / Resource integrity scan';resourceScan.onclick=async()=>{resourceScan.disabled=true;try{const report=await scanResourceIntegrity();if(d.open){pre.textContent=JSON.stringify(report,null,2);const exportBtn=document.createElement('button');exportBtn.textContent='导出资源报告 / Export resource report';exportBtn.onclick=()=>downloadIntegrityBackup(report);d.append(exportBtn);}}catch(e){if(d.open)pre.textContent='Resource scan failed: '+e.message;}finally{resourceScan.disabled=false;}};d.append(resourceScan);
    const initMarkers=document.createElement('button');initMarkers.textContent='资源版本初始化预览 / Preview marker initialization';
    initMarkers.onclick=async()=>{initMarkers.disabled=true;let completed=0;try{
      const store=activeStoreCode,session=sessionVersion,uid=currentUser?.uid,target=cloudDocRef;
      const authorized=()=>session===sessionVersion&&store===activeStoreCode&&uid===currentUser?.uid&&canEditTimer()&&!cloudDirty&&!savePendingCount&&!remoteRefreshRunning;
      const {report,baseline}=await scanResourceIntegrity(true);
      if(!d.open||!authorized())throw Error('Session changed');
      pre.textContent=JSON.stringify(report,null,2);
      if(report.issues.length||report.markers.some(m=>m.status==='invalid'))throw Error('Resolve reported anomalies before initialization');
      const keys=report.markers.filter(m=>m.status==='missing').map(m=>m.key);
      if(!keys.length)return;
      downloadIntegrityBackup(report);
      if(!confirm(uiText("仅初始化缺失版本标记，不修改营业记录。请先保存已导出的诊断报告。数量：","Create missing revision markers only, without changing business records. Save the exported diagnostic report first. Count:")+' '+keys.length))return;
      for(let i=0;i<keys.length;i+=100){if(!authorized()||!d.open)throw Error('Maintenance interrupted');const result=await initializeMarkers({run:fn=>runTransaction(db,fn),target,baseline,keys:keys.slice(i,i+100),ref:key=>doc(db,'businesses',store,'appointmentLockRevisions',key),equal:syncEqual,authorized,timestamp:serverTimestamp});completed+=result.created;pre.textContent='Initialized / 已初始化: '+completed;}
      const verified=await scanResourceIntegrity();pre.textContent=JSON.stringify({created:completed,verification:verified},null,2);
    }catch(e){pre.textContent+='\nInitialization stopped / 初始化停止: '+e.message+'; confirmed created: '+completed+'; rescan before retry.';}finally{initMarkers.disabled=false;}};d.append(initMarkers);
    let shadow=null, shadowClosed=false; const shadowSession=sessionVersion;
    const shadowButton=document.createElement('button');shadowButton.textContent='独立集合监听预检（只读） / Collection observer';
    shadowButton.disabled=!cloudEnabled||!initialCloudLoaded||state.role!=='boss';
    shadowButton.onclick=async()=>{shadowButton.disabled=true;try{
      const target=cloudDocRef,store=activeStoreCode;const root=await getDocFromServer(target);
      if(shadowClosed||shadowSession!==sessionVersion||!root.exists())return;
      const data=root.data(), manifests={};for(const g of employeeGroups)manifests[g]=data.employeeIds;
      for(const [k,g] of Object.entries(liveGroups))manifests[g]=data[schemaFor(k)+'Ids']?.[k];
      const output=document.createElement('pre');output.style.whiteSpace='pre-wrap';d.append(output);
      const draw=()=>{if(shadowClosed||shadowSession!==sessionVersion){shadow?.close();return;}if(shadow)output.textContent=JSON.stringify({mode:'read-only shadow',baselineRevision:data.ledgerRevision,note:'Manifest comparison uses initial root; concurrent writes may cause temporary differences.',groups:shadow.report(manifests)},null,2);};
      shadow=createCollectionObserver({groups:Object.keys(manifests),subscribe:(g,next,error)=>onSnapshot(collection(db,'businesses',store,g),{includeMetadataChanges:true},next,error),onUpdate:draw});draw();
    }catch(e){if(!shadowClosed)pre.textContent='Observer failed: '+(e.code||e.message);}};d.append(shadowButton);
    const close=document.createElement('button');close.textContent='关闭 / Close';close.onclick=()=>d.close();d.append(close);d.addEventListener('close',()=>{shadowClosed=true;shadow?.close();d.remove();});document.body.append(d);d.showModal();
  });
  function setDashboardLocked(locked) {
    const dashboard = document.getElementById('appContainer');
    const logoutButton = dashboard.querySelector('.logout-btn');
    dashboard.querySelectorAll('button, input, select, textarea').forEach(el => {
      if (el !== logoutButton) el.disabled = locked;
    });
  }

  function addAudit(action, detail) {
    const roleName = state.role === 'boss' ? '店长(Boss)' : '员工';
    state.auditLogs.unshift({ time: nowStr(), role: roleName, action, detail });
    if (state.auditLogs.length > 300) state.auditLogs.pop();
  }

  let bookingVoice = null;

  function closeBookingVoice() {
    bookingVoice?.dispose();
    bookingVoice = null;
  }

  function closeModal(id) {
    if(id==='staffDetailModal') staffDetailPeriod=null;
    if(id==='memberModal'){enrollmentMode=false;el(id).style.zIndex='';el(id).classList.remove('checkout-enroll-mode');el('memberEnrollSubmit').textContent='✅ 立即办卡并打印收据';}
    if(id==='extraModal'&&((el('scGrid')&&scSaving)||(el('assistantSaveStatus')?.textContent&&confirmedStartBusy)))return;
    if(id==='extraModal') closeBookingVoice();
    document.getElementById(id).classList.remove('open');
    if (id === 'memberModal') renderCheckoutAddons();
  }

  function isRetryableCloudError(error) {
    const code = String(error?.code || '');
    if (['permission-denied','unauthenticated','invalid-argument','failed-precondition',
         'ledger-schema-not-ready','payment-lock-conflict','data-integrity'].includes(code)) return false;
    return !code || ['unavailable','deadline-exceeded','aborted','resource-exhausted',
      'internal','unknown','cancelled','record-conflict','root-field-conflict'].includes(code) ||
      /network|offline|timeout|temporar|changed remotely/i.test(String(error?.message||''));
  }

  function scheduleCloudRetry() {
    if (lastCloudSaveError && !isRetryableCloudError(lastCloudSaveError)) return;
    if (cloudRetryTimer || !cloudDirty || !navigator.onLine || !cloudEnabled || !initialCloudLoaded) return;
    const delay = Math.min(30000, 1000 * Math.pow(2, Math.min(cloudRetryAttempt, 5)));
    cloudRetryAttempt++;
    cloudRetryTimer = setTimeout(() => {
      cloudRetryTimer = null;
      if (!cloudDirty || !navigator.onLine || !cloudEnabled || !initialCloudLoaded) return;
      saveState();
    }, delay);
  }

  function saveState() {
    if(confirmedStartBusy)return Promise.resolve(false);
    if (!currentUser || currentUser.uid !== ADMIN_UID || !cloudEnabled || !cloudDocRef ||
        !initialCloudLoaded || isApplyingRemote) return Promise.resolve(false);

    cleanTimerView(state);if(lastSyncedState)cleanTimerView(lastSyncedState);
    const payload = syncClone(getCloudPayload());
    const paymentKeyAtQueue = finalizingKey, paymentRecordAtQueue = finalizingRecord;
    queuedSaveSnapshot = syncClone(payload);
    const targetDoc = cloudDocRef;
    const activeSession = sessionVersion;
    savePendingCount++;
    cloudDirty = true;
    setCloudBadge('☁️ 正在同步 / Syncing...', 'tag-blue');

    const task = saveQueue.catch(err => console.error('Previous save task:', err)).then(async () => {
      if (activeSession !== sessionVersion || !currentUser) return false;
      let lastError = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const baseSnapshot = lastSyncedState ? syncClone(lastSyncedState) : null;
          await publishLedger(targetDoc, payload, baseSnapshot, paymentKeyAtQueue, paymentRecordAtQueue);
          if (activeSession !== sessionVersion) return false;
          cloudDirty = savePendingCount > 1;
          cloudRetryAttempt = 0;
          lastCloudSaveError = null;
          if (cloudRetryTimer) { clearTimeout(cloudRetryTimer); cloudRetryTimer = null; }
          setCloudBadge(cloudDirty ? '☁️ 正在同步 / Syncing...' : '☁️ 云端已同步 / Cloud synced', cloudDirty ? 'tag-blue' : 'tag-green');
          remoteRefreshRequested = true;
          return true;
        } catch (error) {
          lastError = error;
          console.warn('Cloud save attempt failed:', error.code || 'unknown', error.message);
          if (!isRetryableCloudError(error) || attempt === 4) break;
          await new Promise(resolve => setTimeout(resolve, Math.min(4000, 400 * Math.pow(2, attempt))));
        }
      }
      if (activeSession === sessionVersion) {
        cloudDirty = true;
        lastCloudSaveError = lastError;
        setCloudBadge('⚠️ '+(lastError?.code || lastError?.message || 'Save failed'), 'tag-amber');
        if (!paymentKeyAtQueue && isRetryableCloudError(lastError)) scheduleCloudRetry();
      }
      return false;
    });

    saveQueue = task.finally(() => {
      if (activeSession !== sessionVersion) return;
      savePendingCount = Math.max(0, savePendingCount - 1);
      if (savePendingCount === 0) queuedSaveSnapshot = null;
      flushHotSync();
      if (savePendingCount === 0 && remoteRefreshRequested && activeSession === sessionVersion && !cloudDirty) {
        remoteRefreshRequested = false;
        queueMicrotask(() => refreshCloudFromServer(activeSession));
      }
    });
    return saveQueue;
  }

  let hotSync=null;
  function flushHotSync(){
    const h=hotSync;if(!h||h.session!==sessionVersion||confirmedStartBusy||cloudDirty||savePendingCount||squareBusy)return;
    if(h.applied===h.generation)return;
    h.applied=h.generation;
    let changed=false;
    for(const key of ['timers','dispatchRecords']){
      const rows=h.rows.get(key);if(!rows||!h.pending?.has(key))continue;
      const valid=[...rows.values()].filter(r=>key==='timers'?(!h.cancelled.has(r.id)&&!emptyTimer(r.record)):!ghostDispatch(r.key,r.record));
      const value=key==='timers'?valid.map(r=>r.record):Object.fromEntries(valid.map(r=>[r.key,r.record]));
      if(!syncEqual(state[key],value)){if(key==='timers'){const ids=new Set(value.map(t=>t.id));for(const t of state.timers)if(!ids.has(t.id))invalidateTimerCheckout(t.id);}state[key]=syncClone(value);changed=true;}
      if(lastSyncedState)lastSyncedState[key]=syncClone(value);
    }
    if(h.cancelled.size){const removed=state.timers.filter(t=>h.cancelled.has('r_'+encodeURIComponent(t.id)));if(removed.length){for(const t of removed)invalidateTimerCheckout(t.id);state.timers=state.timers.filter(t=>!removed.includes(t));if(lastSyncedState)lastSyncedState.timers=lastSyncedState.timers.filter(t=>!h.cancelled.has('r_'+encodeURIComponent(t.id)));changed=true;}}
    h.pending?.clear();
    if(changed){renderTimers();renderDispatch();renderResources();}
  }
  async function refreshCloudFromServer(expectedSession=sessionVersion) {
    if (confirmedStartBusy || remoteRefreshRunning || expectedSession !== sessionVersion || !cloudEnabled || !initialCloudLoaded || cloudDirty) {
      remoteRefreshRequested = true;
      return;
    }
    if (savePendingCount > 0) { remoteRefreshRequested = true; return; }
    remoteRefreshRunning = true;
    remoteRefreshRequested=false;
    const hotGeneration=hotSync?.generation;
    const refreshStarted=performance.now(), refreshRevision=ledgerRevision;
    try {
      const latest = await hydrateLedger(cloudDocRef);
      if (!latest || expectedSession !== sessionVersion || confirmedStartBusy || cloudDirty || savePendingCount > 0) {
        if (savePendingCount > 0) remoteRefreshRequested = true;
        return;
      }
      const revision = Number(latest.ledgerRevision || 0);
      if (revision >= lastHydratedRevision && revision >= ledgerRevision && refreshRevision <= revision && hotGeneration===hotSync?.generation) {
        isApplyingRemote = true;
        try { mergeStateData(latest); }
        finally { isApplyingRemote = false; }
        setCloudBadge('☁️ 云端已同步 / Cloud synced', 'tag-green');
        setDashboardLocked(false);
        renderAll();
        return true;
      } else remoteRefreshRequested=true;
    } catch (error) {
      console.error('Remote refresh failed:', error.code, error.message);
      if (expectedSession === sessionVersion) {
        setCloudBadge('☁️ 同步延迟，正在自动重试 / Sync delayed; retrying', 'tag-amber');
        cloudDirty = cloudDirty || savePendingCount > 0;
        if (cloudDirty) scheduleCloudRetry();
      }
    } finally {
      remoteRefreshRunning = false;
      syncMetrics.refreshMs=Math.round(performance.now()-refreshStarted);
      if(expectedSession===sessionVersion){flushHotSync();if(remoteRefreshRequested&&!cloudDirty&&!savePendingCount&&!confirmedStartBusy&&navigator.onLine)setTimeout(()=>refreshCloudFromServer(expectedSession),250); }
    }
  }

  function setStartupLoading(title,detail){
    const overlay=document.getElementById('startupLoadingOverlay');
    if(!overlay)return;
    document.getElementById('startupLoadingTitle').textContent=title;
    document.getElementById('startupLoadingDetail').textContent=detail;
    overlay.hidden=false;
  }
  function hideStartupLoading(){const overlay=document.getElementById('startupLoadingOverlay');if(overlay)overlay.hidden=true;}

  async function startCloudSync(user) {
    if (!user || user.uid !== ADMIN_UID) throw new Error('Unauthorized account');
    const activeSession = sessionVersion;
    cloudDocRef = doc(db, FIRESTORE_DOC_PATH[0], FIRESTORE_DOC_PATH[1]);
    const targetDoc = cloudDocRef;
    cloudEnabled = false;
    initialCloudLoaded = false;
    showLogin('正在验证门店并连接云端 / Verifying business and connecting...');
    setCloudBadge('☁️ 正在连接 / Connecting...', 'tag-blue');
    try {
      let newStore = false;
      let loaded = await hydrateLedger(targetDoc, () => {
        if (activeSession !== sessionVersion) return;
        showDashboard();
        setStartupLoading('正在安全加载门店数据…','Loading employees, services, appointments and financial records');
        setCloudBadge('☁️ 正在加载门店数据 / Loading store data...','tag-blue');
      });
      if (activeSession !== sessionVersion) return;

      if (!loaded) {
        newStore = user.uid !== LEGACY_ADMIN_UID;
        if (!newStore && !confirm('No cloud ledger was found. Create a new empty store ledger?')) {
          await signOut(auth);
          return;
        }
        state = structuredClone(EMPTY_STATE); state.lang=languageChoice(localStorage.getItem('posUILang')||state.lang);
        if (!legacyOwner()) { state.paymentConfig.squareEnabled = false; state.resources = []; }
        state.role = 'boss';
        ledgerRevision = 0;
      } else {
        mergeStateData(loaded);
        ledgerRevision = Number(loaded.ledgerRevision || 0);
      }
      // Migrate old data once. Concurrent devices can safely observe that another
      // device already migrated and continue with the verified live schema.
      loaded = await ensureLiveLedgerSchema(targetDoc);

      if (activeSession !== sessionVersion) return;
      if (!loaded || loaded.employeeSchema !== 1 ||
          loaded.operationalSchema !== 1 || loaded.financialSchema !== 1) {
        throw Error('Cloud data migration could not be verified');
      }
      mergeStateData(loaded);
      ledgerRevision = Number(loaded.ledgerRevision || 0);
      lastHydratedRevision = ledgerRevision;
      lastSyncedState = syncClone(state);
      queuedSaveSnapshot = null;
      cloudDirty = false;
      cloudRetryAttempt = 0;
      state.role = 'boss';

      cloudEnabled = true;
      initialCloudLoaded = true;
      showDashboard();
      guardianStartOwnerWatch();
      void otterGuardianRefresh();
      setStartupLoading('正在整理门店工作台…','Preparing your business dashboard');
      initializeDashboard();
      observeOwnerStaffTimers(activeStoreCode,activeSession);
      setCloudBadge('☁️ 云端已同步 / Cloud synced','tag-green');
      hideStartupLoading();
      void recoverReceipts();
      void refreshPlanAccess().catch(()=>{});
      const billingReturn = new URL(location.href);
      if (['returned','canceled'].includes(billingReturn.searchParams.get('billing'))) {
        billingReturn.searchParams.delete('billing');
        history.replaceState(history.state,'',billingReturn);
        openMerchantBilling();
      } else if (newStore || sessionStorage.getItem('posPendingPlanChoice') === user.uid) {
        sessionStorage.setItem('posPendingPlanChoice', user.uid);
        openPlanDialog(null,true);
      }

      const h=hotSync={session:activeSession,rows:new Map(),cancelled:new Set(),generation:0,metrics:{}};
      const stops=[];
      for(const [key,group] of [['timers','activeSessions'],['dispatchRecords','dispatchRecords'],['cancelled','cancelledSessions']]){
        let initialized=false;
        stops.push(onSnapshot(collection(db,'businesses',activeStoreCode,group),{includeMetadataChanges:true},snap=>{
          if(activeSession!==sessionVersion||hotSync!==h||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
          const started=performance.now();
          const changes=initialized?snap.docChanges():snap.docs.map(doc=>({type:'added',doc}));
          initialized=true;if(!changes.length)return;
          if(key==='cancelled'){for(const c of changes)if(c.type!=='removed')h.cancelled.add(c.doc.id);}
          else {const rows=h.rows.get(key)||new Map();for(const c of changes){if(c.type==='removed')rows.delete(c.doc.id);else {const r=c.doc.data();if(r.id===c.doc.id&&r.record){rows.set(c.doc.id,r);if((key==='timers'&&!validateTimerRecord(r.record))||(key==='dispatchRecords'&&ghostDispatch(r.key,r.record)))integrityIssues.push({group:key,id:r.id,record:r.record});}}}h.rows.set(key,rows);}
          h.pending??=new Set();h.pending.add(key);if(key==='cancelled')h.pending.add('timers');h.generation++;h.metrics[key]={at:new Date().toISOString(),changes:changes.length,applyMs:Math.round(performance.now()-started)};
          flushHotSync();
        },error=>{lastCloudSaveError=error;h.metrics[key]={error:error.code||error.message};}));
      }
      const stopRoot = onSnapshot(targetDoc, {includeMetadataChanges:true}, async snap => {
        if (activeSession !== sessionVersion || !currentUser) return;
        if (snap.metadata.hasPendingWrites) {
          setCloudBadge('☁️ 正在提交 / Syncing...', 'tag-blue');
          return;
        }
        if (snap.metadata.fromCache) {
          setCloudBadge(navigator.onLine ? '☁️ 正在连接云端 / Reconnecting...' : '☁️ 离线，等待自动同步 / Offline queue', 'tag-amber');
          return;
        }
        if (!snap.exists()) {
          setCloudBadge('⚠️ 云端账本不可用 / Cloud ledger unavailable', 'tag-amber');
          return;
        }
        const remote = snap.data();
        if (remote.paymentPending) state.paymentPending = remote.paymentPending;
        else if (state.paymentPending && !squareBusy) remoteRefreshRequested = true;
        const remoteRevision = Number(remote.ledgerRevision || 0);
        if (remoteRevision > lastHydratedRevision) {
          if (savePendingCount > 0 || cloudDirty) {
            remoteRefreshRequested = true;
            setCloudBadge('☁️ 正在合并其他设备更新 / Merging updates...', 'tag-blue');
          } else {
            await refreshCloudFromServer(activeSession);
          }
        } else {
          if (remote.paymentConfig) {
            state.paymentConfig = remote.paymentConfig;
            if (remote.cardFeeConfig) state.cardFeeConfig = remote.cardFeeConfig;
            if (el('checkoutModal').classList.contains('open')) {
              clearCheckoutConfirmation();
              renderCheckoutSummary();
            }
          }
          if (!cloudDirty) setCloudBadge('☁️ 云端已同步 / Cloud synced', 'tag-green');
          setDashboardLocked(false);
        }
      }, error => {
        console.error('Firestore listener error:', error.code, error.message);
        setCloudBadge('☁️ 连接暂时中断，正在重连 / Reconnecting...', 'tag-amber');
        scheduleCloudRetry();
      });
      unsubscribeCloud=()=>{stopRoot();stops.forEach(stop=>stop());if(hotSync===h)hotSync=null;};
    } catch (error) {
      console.error('Cloud initialization failed:', error);
      cloudEnabled = false;
      initialCloudLoaded = false;
      hideStartupLoading();
      if (auth.currentUser) await signOut(auth).catch(console.error);
      clearSessionData();
      showLogin('Cloud connection failed: ' + (error.message || error.code));
    }
  }

  window.addEventListener('online', () => {
    if (!currentUser || !cloudEnabled || !initialCloudLoaded) return;
    setCloudBadge('☁️ 网络已恢复，正在同步 / Reconnected; syncing...', 'tag-blue');
    if (cloudDirty) scheduleCloudRetry();
    else refreshCloudFromServer(sessionVersion).then(()=>recoverReceipts());
  });
  window.addEventListener('offline', () => {
    if (currentUser && cloudEnabled) setCloudBadge('☁️ 离线，等待自动同步 / Offline queue', 'tag-amber');
  });

  async function initFirebaseSync() {
    try {
      if (!isFirebaseConfigured()) throw new Error('Firebase configuration is missing.');
      const app = initializeApp(FIREBASE_CONFIG);
      await bootstrapAppCheck(app, APP_CHECK_SITE_KEY, () => import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js'));
      auth = getAuth(app); auth.languageCode=L('zh-CN','en');
      db = initializeFirestore(app, {});
      await setPersistence(auth, browserSessionPersistence); // Default is session-only; merchant may opt into persistent login.

      document.getElementById('loginForm').addEventListener('submit', login);
      document.getElementById('businessRegisterForm').addEventListener('submit', registerBusiness);
      document.getElementById('resetPasswordBtn').addEventListener('click', resetPassword);
      document.getElementById('loginSubmitBtn').disabled = false; loginEl('staffSubmit').disabled=false;
      document.getElementById('resetPasswordBtn').disabled = false;

      onAuthStateChanged(auth, async user => {
        clearSessionData();
        if (!user) { showLogin(); return; }
        currentUser = user;
        if (user.uid !== LEGACY_ADMIN_UID && ownerMode() && !user.emailVerified) {
          // Tenant Firestore Rules require a verified owner. Never attempt to
          // initialize a tenant ledger until Firebase Auth confirms verification.
          let verificationSent = false;
          try { await sendEmailVerification(user); verificationSent = true; }
          catch (verificationError) { console.warn('Owner verification email could not be sent:', verificationError.code || verificationError.message); }
          await signOut(auth);
          sessionStorage.removeItem('posLoginMode');
          localStorage.removeItem('posLoginMode');
          clearSessionData();
          showLogin();
          switchLoginTab('admin');
          notice(
            verificationSent ? '账号已创建，验证邮件已发送。请先验证邮箱，再回来登录。' : '此店长账号尚未验证邮箱。请检查收件箱/垃圾邮件，必要时稍后重试。',
            verificationSent ? 'Account created. A verification email was sent. Verify your email, then return to sign in.' : 'This owner account is not email-verified. Check your inbox/spam and try again later if needed.'
          );
          return;
        }
        if (user.uid !== LEGACY_ADMIN_UID && !ownerMode()) { await startStaffPortal(user); return; }
        if (!/^[A-Za-z0-9_-]{3,32}$/.test(user.uid)) { await signOut(auth); showLogin('Unsupported account ID'); return; }
        ADMIN_UID = user.uid;
        activeStoreCode = user.uid === LEGACY_ADMIN_UID ? 'COMFIGLOW' : user.uid;
        FIRESTORE_DOC_PATH = ['pos_systems', user.uid === LEGACY_ADMIN_UID ? 'default_store' : 'tenant_'+user.uid];
        localeScope=accountLocaleKey('owner',activeStoreCode,user.uid);
        await startCloudSync(user);
      });
    } catch (error) {
      showLogin('Firebase configuration error: ' + error.message);
    }
  }

  function showLogin(message = '') {
    hideStartupLoading();
    document.getElementById('appContainer').hidden = true;
    document.getElementById('staffPortalContainer').hidden = true;
    document.getElementById('loginScreen').hidden = false;
    loginNotice=null; document.getElementById('loginError').textContent = message.includes(' / ')?message.split(' / ')[loginLang==='zh'?0:1]:message;
    closeBookingVoice();
    document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('open'));
  }

  function showDashboard() {
    document.getElementById('loginScreen').hidden = true;
    document.getElementById('staffPortalContainer').hidden = true;
    document.getElementById('appContainer').hidden = false;
    document.querySelectorAll('.active-store-code').forEach(e=>e.textContent=activeStoreCode);
    document.getElementById('currentUserEmail').textContent = currentUser?.email || '';
    document.getElementById('loginPassword').value = '';
  }

  function clearSessionData() {
    closeStaffTimerAccess();
    closeBookingVoice();
    clearPayrollSession();
    el('merchantPlanDialog')?.close();
    staffPage='home';
    staffPayNotice='';
    staffWorkspace?.reset();
    planState = null;
    planRequest = null;
    closePersonalLedger();
    giftBatch = [];
    reportIncomeFilter = '';
    reportTipFilter = '';
    closeReportTipEditor();
    reportTipEmployeeId = '';
    for (const id of ['reportTipEntryModal','reportIncomeEntryModal']) closeModal(id);
    for (const id of ['tipAmount','tipNote','sfAmount','sfNote','newQuickTip']) el(id).value = '';
    reportStaffFilter = '';
    el('reportTipRecords').open = el('reportIncomeRecords').open = false;
    closeModal('staffDetailModal');
    returnToOverviewAfterStart = false;
    el('managementDeleteDialog').close('cancel');
    applyDashboardLayout('vertical');
    parkManagementPanels();
    el('wideSettings').replaceChildren();
    if (el('extraBody').querySelector('.settings-body')) el('extraBody').replaceChildren();
    showDispatchBoard();
    apCloseEditor();
    el('apSettings').hidden = true;
    apDate = '';
    apView = 'month';
    resetProductCatalog();
    staffView = null; loggedInStaffId = null; localeScope=null; legacyCloudLocale='zh'; activeLocale=loginLang; loadPreview(loginLang).then(()=>{if(!currentUser)paintLogin();});
    timerMarkupKey = null;
    el('timerGrid').replaceChildren();
    applyTimerBoardColumns(1);
    sessionVersion++;integrityIssues=[];
    if (unsubscribeCloud) { unsubscribeCloud(); unsubscribeCloud = null; }
    cloudEnabled = false;
    initialCloudLoaded = false;
    isApplyingRemote = false;
    cloudDirty = false; cloudRetryAttempt = 0; lastCloudSaveError = null;
    if (cloudRetryTimer) { clearTimeout(cloudRetryTimer); cloudRetryTimer = null; }
    guardianStopAll();
    otterMessages=[];
    el("otterMessages")?.replaceChildren();
    currentUser = null; ADMIN_UID=null; activeStoreCode='COMFIGLOW';
    cloudDocRef = null;
    checkoutCart = [];
    sensitiveUnlocked = false;
    if(el("employeeEditor")){el("employeeEditor").hidden=true;employeeLock();}
    saveQueue = Promise.resolve();
    savePendingCount=0; queuedSaveSnapshot=null; lastSyncedState=null; remoteRefreshRequested=false;
    state = structuredClone(EMPTY_STATE); state.lang=languageChoice(localStorage.getItem('posUILang')||state.lang);
  }

  let localeScope=null, legacyCloudLocale='zh';
  function personalLocale(){return readAccountLocale(localStorage,localeScope);}
  let activeLocale=resolveLocale(localStorage.getItem('posPreviewLocale')||localStorage.getItem('posUILang'),null,state.lang);
  const L=(zh,en)=>explicitText(zh,en,loginLang);
  let loginLang=resolveLocale(localStorage.getItem('posLoginLang'),null,activeLocale), loginNotice=null, staffBusy=false;
  const loginEl=id=>document.getElementById(id);
  function notice(zh,en){loginNotice=[zh,en];loginEl('loginError').textContent=L(zh,en);}
  function paintLogin(){
    const langIndex = loginLang === 'zh' ? 0 : 1;
    document.documentElement.lang = loginLang==='zh'?'zh-CN':loginLang;
    document.getElementById('loginLocale').value=loginLang;
    document.querySelectorAll('#loginScreen [data-l]').forEach(node => {
      const choices = (node.getAttribute('data-l') || '').split('|');
      const label = choices[langIndex] || choices[0] || '';
      // Update only the label element's text; do not replace nested controls/icons.
      node.textContent = loginLang==='zh'?label:previewText(label,loginLang);
    });
    document.querySelectorAll('#loginScreen [data-p]').forEach(node => {
      const choices = (node.getAttribute('data-p') || '').split('|');
      node.placeholder = L(choices[0]||'',choices[1]||choices[0]||'');
    });
    document.querySelectorAll('[data-lang]').forEach(node => node.classList.toggle('active', node.dataset.lang === loginLang));
    if (loginNotice) notice(...loginNotice);
    if (auth) auth.languageCode = loginLang==='zh'?'zh-CN':loginLang;
  }
  function switchLoginTab(tab){for(const [id,t] of [['tabAdminLogin','admin'],['tabStaffLogin','staff'],['tabRegisterLogin','register']])loginEl(id).classList.toggle('active',tab===t);loginEl('loginForm').hidden=tab!=='admin';loginEl('staffLoginForm').hidden=tab!=='staff';loginEl('registerPanel').hidden=tab!=='register';notice('','');}
  function authNotice(e){const map={'auth/invalid-phone-number':['手机号格式不正确','Invalid phone number'],'auth/invalid-verification-code':['验证码错误','Incorrect verification code'],'auth/code-expired':['验证码已过期，请重新发送','Code expired. Resend it.'],'auth/too-many-requests':['请求过多，请稍后再试','Too many requests. Try again later.'],'auth/quota-exceeded':['短信额度不足，请检查 Firebase 计费','SMS quota exceeded. Check Firebase billing.'],'auth/operation-not-allowed':['请启用邮箱或 Google 登录','Enable Email or Google sign-in.'],'auth/unauthorized-domain':['请在 Firebase 添加网站授权域名','Add this website to Firebase authorized domains.'],'auth/captcha-check-failed':['人机验证失败，请刷新页面','CAPTCHA failed. Refresh the page.'],'auth/billing-not-enabled':['请启用 Firebase 计费','Enable Firebase billing.'],'auth/invalid-credential':['邮箱或密码错误','Incorrect email or password.'],'auth/network-request-failed':['网络连接失败','Network connection failed.']};const m=map[e.code]||['认证失败','Authentication failed'];notice(m[0]+' ('+(e.code||e.message)+')',m[1]+' ('+(e.code||e.message)+')');}
  /* 第11项：员工手机号自助登录查看自己的排班、状态与业绩 */
  let staffView = null, staffWorkspace = null, staffPage = 'home', staffPayNotice = '';
  function normalizePhone(value) {
    const raw = String(value || '').trim(), digits = raw.replace(/\D/g,'');
    if (raw.startsWith('+') && digits.length >= 8 && digits.length <= 15) return '+'+digits;
    if (digits.length === 10) return '+1'+digits;
    if (digits.length === 11 && digits.startsWith('1')) return '+'+digits;
    return '';
  }
  // Only explicit allowlisted fields leave the administrator ledger.
  const accessRoles=['therapist','manager','receptionist','accountant'];
  const roleLabels={therapist:'Therapist / 技师',manager:'Manager / 店长',receptionist:'Receptionist / 前台',accountant:'Accountant / 财务'};
  function safeRole(e){return accessRoles.includes(e.accessRole)?e.accessRole:'therapist';}
  // V2.2.4.1: explicit read permissions; unsupported writes cannot be granted.
  const permissionCatalog=[
    ['Operations / 门店运营',[['appointments','View appointments / 查看预约'],['services','View service menu / 查看项目'],['resources','View rooms and equipment / 查看房间设备'],['sessions','View active services / 查看服务中']]],
    ['Operational editing / 运营编辑',[['dispatchEdit','Manage dispatch / 管理排工'],['serviceStart','Start services / 开钟'],['timerExtend','Extend timers / 加钟'],['timerEnd','End early / 提前结束'],['timerCancel','Cancel timers / 取消服务'],['resourceEdit','Manage equipment / 管理设备']]],
    ['Reception / 前台',[['appointmentCreate','Create appointment / 新增预约'],['appointmentEdit','Edit appointment / 编辑预约'],['appointmentCancel','Cancel appointment / 取消预约'],['customerView','View customers / 查看客户'],['customerCreate','Create customer / 新增客户'],['customerEdit','Edit customer / 编辑客户'],['checkoutRequest','Request owner checkout / 请求店主结账'],['cashCheckout','Cash checkout / 现金结账']]],
    ['Finance / 财务',[['revenue','View service revenue / 查看营业额'],['commissions','View employee commissions / 查看提成'],['tips','View employee tips / 查看小费'],['expenses','View expenses / 查看支出']]]];
  function permissionLabel(value){const [en,zh]=value.split(' / ');return zh?uiText(zh,en):value;}
  const permissionKeys=permissionCatalog.flatMap(g=>g[1].map(x=>x[0]));
  const permissionDefaults={manager:['appointments','services','resources','sessions'],receptionist:['appointments','services','resources','sessions'],therapist:[],accountant:['revenue','commissions','tips','expenses']};
  function rolePermissions(p,role){const v=p.rolePermissions?.[role];return Array.isArray(v)?permissionKeys.filter(k=>v.includes(k)):permissionDefaults[role].slice();}
  function effectivePermissions(p,e){const base=rolePermissions(p,safeRole(e));return permissionKeys.filter(k=>typeof e.permissionOverrides?.[k]==='boolean'?e.permissionOverrides[k]:base.includes(k));}
  async function publishLedgerLegacy(target, payload) {
    const existing = await getDocsFromServer(collection(db,'store_codes',activeStoreCode,'email_portals'));
    const projectionWrites = [], keep = new Set();
    const employees = payload.employees || [];
    for (const e of employees) {
      const phone = staffEmailKey(e.loginEmail);
      if (!phone || e.portalDisabled || employees.filter(x=>staffEmailKey(x.loginEmail)===phone).length!==1) continue;
      keep.add(phone);
      const prior=existing.docs.find(d=>d.id===phone);
      if(prior && prior.data().employeeId!==e.id) throw Error("Revoke previous email assignment and sync before reuse");
      const own = key => (payload[key]||[]).filter(x=>x.staffId===e.id);
      const clean = (arr, fields) => arr.map(x=>Object.fromEntries(fields.filter(k=>x[k]!==undefined).map(k=>[k,x[k]])));
      projectionWrites.push([doc(db,'store_codes',activeStoreCode,'email_portals',phone), {
        email:phone, accessRole:safeRole(e), permissions:[], workspace:{}, ...(e.inviteExpiresAt ? {inviteExpiresAt:new Date(e.inviteExpiresAt)} : {}), storeZone:payload.storeZone||"America/Los_Angeles", employeeId:e.id, name:e.name, role:e.role||'技师',
        timers:clean(own('timers'),['id','serviceName','startTime','endTime','durationMins','status','earlyEndedAt']),
        orders:clean(own('orders'),['id','date','duration','commission','payMethod']),
        tips:clean(own('tips'),['date','amount','type']),
        appointments:clean(own('appointments'),['date','time','serviceName','status']),
        leaves:clean(e.leaves||[],['date','start','end']), updatedAt:serverTimestamp()
      }]);
    }
    const removals=existing.docs.filter(d=>!keep.has(d.id));
    const opData=operationalPayload(payload);
    if(projectionWrites.length+removals.length+employees.length*3>450)throw Error("Too many staff projections for atomic save");
    await runTransaction(db, async tx=>{
      const snap=await tx.get(target); const old=snap.data()||{};
      if(Number(old.ledgerRevision||0)!==ledgerRevision){const err=Error('Ledger changed; reload before saving');err.code='ledger-revision-changed';throw err;}
      if(old.paymentPending && old.paymentPending.key!==payload.paymentPending?.key && old.paymentPending.key!==finalizingKey)throw Error('Payment locked');
      if(old.paymentPending && !finalizingKey)throw Error('Payment pending; reconcile first');
      // All reads precede writes. Compare records so unchanged operations are not rewritten.
      const opWrites=[];
      for(const [key,rows] of Object.entries(opData)){
        const previous=old[schemaFor(key)+'Schema']===1?old[schemaFor(key)+'Ids']?.[key]:[];
        if(!Array.isArray(previous))throw Error('Invalid operational manifest');
        const next=new Map(rows.map(row=>[row.id,row]));
        const priorRows=await Promise.all(previous.filter(id=>next.has(id)).map(async id=>[id,await tx.get(opRef(key,id))]));const priorMap=new Map(priorRows);
        for(const id of previous){
          if(!next.has(id)){opWrites.push([opRef(key,id),null]);continue;}
          const prior=priorMap.get(id);if(!prior.exists())throw Error('Missing operational record: '+id);
          const row=next.get(id);if(JSON.stringify(prior.data().record)!==JSON.stringify(row.record))opWrites.push([opRef(key,id),row]);next.delete(id);
        }
        for(const row of next.values())opWrites.push([opRef(key,row.id),row]);
      }
      const deletedEmployees=(old.employeeIds||[]).filter(id=>!employees.some(e=>e.id===id));
      if(opWrites.length+projectionWrites.length+removals.length+3*(employees.length+deletedEmployees.length)+2>450)throw Error('Migration/save exceeds atomic write budget; contact support before retrying');
      for(const [ref,row] of opWrites){if(row===null)tx.delete(ref);else tx.set(ref,row);}
      for(const [ref,data] of projectionWrites)tx.set(ref,data,{mergeFields:Object.keys(data)});
      for(const d of removals)tx.delete(d.ref);
      const ids=employees.map(e=>e.id); if(new Set(ids).size!==ids.length)throw Error('Duplicate employee ID');
      const removed=(old.employeeIds||[]).filter(id=>!ids.includes(id));
      if(projectionWrites.length+removals.length+3*(ids.length+removed.length)>450)throw Error('Employee transaction too large');
      for(const e of employees){const parts=splitEmployee(e);employeeGroups.forEach((g,i)=>tx.set(employeeRef(g,e.id),parts[i]));}
      for(const id of removed)for(const g of employeeGroups)tx.delete(employeeRef(g,id));
      const root={...payload,employees:[],employeeIds:ids,employeeSchema:1,ledgerRevision:ledgerRevision+1};delete root.sensitivePassword;
      tx.set(target,operationalRoot(root,opData));
      if(finalizingKey)tx.set(doc(target,'checkoutOrders',finalizingKey),{...finalizingRecord,recordedAt:serverTimestamp()});
    }); ledgerRevision++;
    try {
      const hydrated = await hydrateLedger(target);
      if (hydrated) {
        ledgerRevision = Number(hydrated.ledgerRevision || ledgerRevision);
        lastHydratedRevision = ledgerRevision;
        lastSyncedState = syncClone(hydrated);
      }
    } catch (error) {
      console.warn('Initial ledger baseline refresh deferred:', error.code || error.message);
      lastSyncedState = null;
    }

  }

  async function ensureLiveLedgerSchema(target) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const latest = await hydrateLedger(target);
      if (latest && latest.employeeSchema === 1 &&
          latest.operationalSchema === 1 && latest.financialSchema === 1) return latest;
      if (latest) {
        mergeStateData(latest);
        ledgerRevision = Number(latest.ledgerRevision || 0);
        if (latest.paymentPending) {
          const err = Error('A checkout is still being reconciled; migration will resume after it completes.');
          err.code = 'payment-lock-conflict';
          throw err;
        }
      }
      try {
        await publishLedgerLegacy(target, getCloudPayload());
        const migrated = await hydrateLedger(target);
        if (migrated && migrated.employeeSchema === 1 &&
            migrated.operationalSchema === 1 && migrated.financialSchema === 1) return migrated;
      } catch (error) {
        if (/Ledger changed; reload before saving/i.test(error.message || '') ||
            error.code === 'ledger-revision-changed') {
          await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
          continue;
        }
        throw error;
      }
    }
    const err = Error('Unable to verify the live ledger schema after migration retries.');
    err.code = 'ledger-schema-not-ready';
    throw err;
  }

  // Concurrent publisher: merge only records changed since this device's last
  // hydrated snapshot. Firestore transaction retries serialize manifest updates,
  // while unrelated records from other devices are retained.
  async function publishLedger(target, payload, baseSnapshot, finalizingKey=null, finalizingRecord=null, startGuard=null) {
    const schemasReady = !!baseSnapshot && baseSnapshot.employeeSchema === 1 &&
      baseSnapshot.operationalSchema === 1 && baseSnapshot.financialSchema === 1;
    if (!schemasReady) {
      const err = Error('Cloud ledger migration has not completed');
      err.code = 'ledger-schema-not-ready';
      throw err;
    }

    const base = rootSyncFields(baseSnapshot);
    const desired = rootSyncFields(payload);
    const changedRoot = [];
    for (const key of new Set([...Object.keys(base), ...Object.keys(desired)])) {
      if (key === 'auditLogs') continue;
      if (!syncEqual(base[key], desired[key])) changedRoot.push(key);
    }

    const employeeBase = new Map((baseSnapshot.employees || []).map(e => [e.id, e]));
    const employeeDesired = new Map((payload.employees || []).map(e => [e.id, e]));
    const changedEmployees = [...new Set([...employeeBase.keys(), ...employeeDesired.keys()])]
      .filter(id => !syncEqual(employeeBase.get(id), employeeDesired.get(id)));

    const changedOps = {};
    for (const key of Object.keys(liveGroups)) {
      const before = recordMapFor(baseSnapshot, key);
      const after = recordMapFor(payload, key);
      const ids = [...new Set([...before.keys(), ...after.keys()])]
        .filter(id => !syncEqual(before.get(id)?.record, after.get(id)?.record));
      if (ids.length) changedOps[key] = { before, after, ids };
    }

    if (!changedRoot.length && !changedEmployees.length && !Object.keys(changedOps).length && !finalizingKey && syncEqual(baseSnapshot.auditLogs,payload.auditLogs)) return;

    let committedRevision = ledgerRevision;
    await runTransaction(db, async tx => {
      startGuard?.check();
      const rootSnap = await tx.get(target);
      if (!rootSnap.exists()) throw Error('Cloud ledger missing');
      const latest = rootSnap.data() || {};
      await startGuard?.staffRequest?.verify(tx,latest);
      if(['cancel','transfer'].includes(startGuard?.kind) && latest.paymentPending) {
        const e=Error('Payment in progress');e.code='payment-lock-conflict';throw e;
      }
      if (payload.paymentPending && latest.paymentPending &&
          latest.paymentPending.key !== payload.paymentPending.key &&
          latest.paymentPending.key !== finalizingKey) {
        const err = Error('Another checkout is currently being finalized');
        err.code = 'payment-lock-conflict';
        throw err;
      }
      if (finalizingKey && latest.paymentPending?.key !== finalizingKey) {
        const err = Error('Square checkout lock no longer matches this transaction');
        err.code = 'payment-lock-conflict';
        throw err;
      }

      const reads = [];
      for (const [key, group] of Object.entries(changedOps)) {
        for (const id of group.ids) reads.push({ type:'op', key, id, ref:opRef(key,id), base:group.before.get(id), desired:group.after.get(id) });
      }
      for (const id of changedEmployees) {
        const before = employeeBase.get(id), after = employeeDesired.get(id);
        for (let i=0;i<employeeGroups.length;i++) reads.push({type:'employee',id,group:employeeGroups[i],part:i,ref:employeeRef(employeeGroups[i],id),base:before?splitEmployee(before)[i]:undefined,desired:after?splitEmployee(after)[i]:undefined});
      }
      const snaps = await Promise.all(reads.map(item => tx.get(item.ref)));
      const timerChanges=reads.filter(x=>x.type==='op'&&x.key==='timers');
      const markerRef=id=>doc(db,'businesses',activeStoreCode,'cancelledSessions',id);
      const markers=await Promise.all(timerChanges.map(x=>tx.get(markerRef(x.id))));
      const blocked=new Set(timerChanges.filter((x,i)=>markers[i].exists()||latest.cancelledTimerIds?.[x.id]).map(x=>x.id));
      if (startGuard?.kind==='transfer') {
        const index = reads.findIndex(item => item.type==='op' && item.key==='timers' && item.id==='r_'+encodeURIComponent(startGuard.cancelId));
        if (index<0 || blocked.has(reads[index].id) || !snaps[index].exists()
          || !syncEqual(snaps[index].data().record,reads[index].base?.record)
          || (reads[index].desired.record.staffId!==reads[index].base.record.staffId && snaps[index].data().record.endTime<=Date.now())) {
          throw Error('Session changed; reopen therapist change');
        }
      }
      const newTimers=timerChanges.filter(x=>x.desired&&(!x.base||!syncEqual(x.base.record.resourcePlan,x.desired.record.resourcePlan)||x.base.record.endTime!==x.desired.record.endTime||x.base.record.staffId!==x.desired.record.staffId));
      if(newTimers.length){
        const fail=()=>{const e=Error('Employee, appointment or resource already occupied');e.code='occupancy-conflict';throw e;};
        const existing=await Promise.all((latest.operationalIds?.timers||[]).map(id=>tx.get(opRef('timers',id))));
        const replacing=new Set(newTimers.map(x=>x.id));
        const candidates=existing.filter(x=>x.exists()).map(x=>x.data().record).filter(t=>!emptyTimer(t)&&!replacing.has(t.id));
        if(candidates.some(t=>!validateTimerRecord(t)))throw integrityError("Unresolved active session");
        const resourceDocs=await Promise.all((latest.operationalIds?.resources||[]).map(id=>tx.get(opRef('resources',id))));
        const resourceMap=new Map(resourceDocs.filter(x=>x.exists()).map(x=>[x.data().record.id,x.data().record]));
        for(const item of newTimers){const t=item.desired.record;if(blocked.has(item.id))fail();
          if(candidates.some(q=>q.id!==t.id&&((q.appointmentId&&q.appointmentId===t.appointmentId&&q.resourceGroup!==t.resourceGroup)||(q.endTime>Date.now()&&((q.staffId===t.staffId&&t.endTime>Date.now())||(q.resourcePlan||[]).some(a=>(t.resourcePlan||[]).some(b=>a.start<b.end&&b.start<Math.min(a.end,q.endTime)&&(a.resourceId===b.resourceId||(resourceMap.get(a.resourceId)?.room==='couple'&&resourceMap.get(b.resourceId)?.room==='couple'&&q.resourceGroup!==t.resourceGroup)))))))))fail();
          candidates.push(t);
        }
      }
      if(startGuard?.kind==='cancel'){
        for(const cancelId of [].concat(startGuard.cancelId)){
        const id='r_'+encodeURIComponent(cancelId);
        const index=reads.findIndex(x=>x.type==='op'&&x.key==='timers'&&x.id===id);
        if(index<0 || !snaps[index].exists() || blocked.has(id)){
          const e=Error('Session already removed or changed');e.code='session-not-active';throw e;
        }
        if(Array.isArray(startGuard.cancelId)&&!syncEqual(snaps[index].data().record,reads[index].base?.record))throw Error('Session changed; review selection again');
        }
      }
      for(let i=0;i<reads.length;i++){
        const item=reads[i];if(item.type!=='op'||item.key!=='timers'||item.desired)continue;
        // Cancellation targets a specific existing unpaid session, not a stale field snapshot.
        // Checkout and all other removals retain strict snapshot validation.
        const explicitCancel=startGuard?.kind==='cancel' && [].concat(startGuard.cancelId).some(id=>item.id==='r_'+encodeURIComponent(id));
        const remoteRecord=snaps[i].exists()?snaps[i].data().record:null;
        if(!remoteRecord||blocked.has(item.id)||(explicitCancel ? !([].concat(startGuard.cancelId).includes(remoteRecord.id)) : !syncEqual(remoteRecord,item.base?.record))){
          const e=Error('Service changed or already removed; reload before checkout or cancellation');e.code='session-conflict';throw e;
        }
      }
      const writes = [], resolvedRecords = new Map();
      for (let i=0;i<reads.length;i++) {
        const item=reads[i], snap=snaps[i], actual=snap.exists()?(item.type==='op'?snap.data().record:snap.data()):undefined;
        const expected=item.base?.record ?? item.base;
        const wanted=item.desired?.record ?? item.desired;
        if (item.type==='op' && item.key==='timers' && wanted !== undefined && blocked.has(item.id)) { resolvedRecords.set(item.key+":"+item.id,undefined); continue; }
        if (syncEqual(actual,wanted)) { resolvedRecords.set((item.key||item.group)+":"+item.id,actual); continue; }
        let resolvedWanted = wanted;
        if (!syncEqual(actual,expected)) {
          resolvedWanted = mergeConcurrentValue(expected, wanted, actual);
          if (syncEqual(actual, resolvedWanted)) { resolvedRecords.set((item.key||item.group)+":"+item.id,actual); continue; }
        }
        if(item.key==='timers'&&resolvedWanted!==undefined&&(!validateTimerRecord(resolvedWanted)||'r_'+encodeURIComponent(resolvedWanted.id)!==item.id))throw integrityError("Invalid merged timer: "+item.id);
        resolvedRecords.set((item.key||item.group)+":"+item.id,resolvedWanted);
        writes.push({item,ref:item.ref,wanted:resolvedWanted});
      }

      // Validate final resolved records, not the stale local proposal. All reads precede writes.
      const occupancyChanges=writes.filter(w=>w.item.type==='op'&&['timers','appointments'].includes(w.item.key)).map(w=>({kind:w.item.key==='timers'?'timer':'appointment',id:(w.wanted||w.item.base?.record).id,before:snaps[reads.indexOf(w.item)].exists()?snaps[reads.indexOf(w.item)].data().record:undefined,after:w.wanted})).filter(c=>!c.before||!c.after||!syncEqual([c.before.status,c.before.date,c.before.time,c.before.duration,c.before.staffId,c.before.startTime,c.before.endTime,c.before.resourcePlan],[c.after.status,c.after.date,c.after.time,c.after.duration,c.after.staffId,c.after.startTime,c.after.endTime,c.after.resourcePlan]));
      let occupancyMarkers=[];
      if(occupancyChanges.length){
        const load=async key=>{const ids=latest.operationalIds?.[key]||[];const docs=await Promise.all(ids.map(id=>tx.get(opRef(key,id))));if(docs.some(d=>!d.exists()))throw integrityError('Missing occupancy source: '+key);return docs.map(d=>d.data().record);};
        if(occupancyChanges.some(c=>c.after&&(c.kind==='appointment'?c.after.status==='已预约':c.after.endTime>Date.now()))){
          const [appointments,timers,resources]=await Promise.all(['appointments','timers','resources'].map(load));
          const now = Date.now();
          if (!timerExpansionAllowed(timers,occupancyChanges.filter(change=>change.kind==='timer'),now,currentMerchantPlan())) {
            const error = Error('Free plan active timer limit');
            error.code = 'plan-timer-limit';
            throw error;
          }
          validateOccupancy({changes:occupancyChanges,appointments,timers,resources,epoch:resEpoch,now});
        }
        occupancyMarkers=await readOccupancyMarkers(tx,occupancyKeys(occupancyChanges,dayAt),key=>doc(db,'businesses',activeStoreCode,'appointmentLockRevisions',key));
      }
      const rootPatch = {};
      for (const key of changedRoot) {
        const remoteValue=latest[key], baseValue=base[key], wanted=desired[key];
        if (syncEqual(remoteValue,wanted)) continue;
        const resolved = syncEqual(remoteValue,baseValue)
          ? wanted
          : mergeConcurrentValue(baseValue, wanted, remoteValue);
        if (!syncEqual(remoteValue, resolved)) rootPatch[key] = resolved === undefined ? null : resolved;
      }
      if (!syncEqual(baseSnapshot.auditLogs || [], payload.auditLogs || [])) {
        rootPatch.auditLogs = auditDelta(baseSnapshot.auditLogs, payload.auditLogs, latest.auditLogs);
      }

      const employeeIds = new Set(Array.isArray(latest.employeeIds)?latest.employeeIds:[]);
      for (const id of changedEmployees) { if (resolvedRecords.get("employees:"+id)!==undefined) employeeIds.add(id); else employeeIds.delete(id); }
      const manifestPatch = {};
      for (const [key, group] of Object.entries(changedOps)) {
        const schema=schemaFor(key), ids=new Set(Array.isArray(latest[schema+'Ids']?.[key])?latest[schema+'Ids'][key]:[]);
        for (const id of group.ids) { if (resolvedRecords.get(key+":"+id)!==undefined) ids.add(id); else ids.delete(id); }
        manifestPatch[schema+'Ids']={...(manifestPatch[schema+'Ids']||latest[schema+'Ids']||{}),[key]:[...ids]};
        manifestPatch[schema+'Schema']=1;
      }
      if (changedEmployees.length) { manifestPatch.employeeSchema=1; manifestPatch.employeeIds=[...employeeIds]; }
      if (writes.length + timerChanges.length + occupancyMarkers.length + 1 + (finalizingKey?1:0) + (startGuard?1:0) > 450) throw Error('Concurrent save exceeds Firestore transaction write limit');

      startGuard?.check();
      if(startGuard) startGuard.commitAttempted=true;
      writeLocks(tx,occupancyMarkers,serverTimestamp);
      for (const w of writes) {
        if (w.wanted === undefined) tx.delete(w.ref);
        else if (w.item.type==='op') tx.set(w.ref,{id:w.item.id,key:w.item.desired.key,record:w.wanted});
        else tx.set(w.ref,w.wanted);
      }
      const nextRevision=Number(latest.ledgerRevision||0)+1;
      const cancelledTimerIds={...(latest.cancelledTimerIds||{})};
      for(const item of timerChanges) if(!item.desired && !blocked.has(item.id)) tx.set(markerRef(item.id),{id:item.id,cancelledAt:serverTimestamp()});
      const nextRoot={...latest,...rootPatch,...manifestPatch,cancelledTimerIds,ledgerRevision:nextRevision,updatedAt:serverTimestamp()};
      delete nextRoot.sensitivePassword;
      tx.set(target,nextRoot);
      if(startGuard)tx.set(doc(db,'businesses',activeStoreCode,'operationReceipts',startGuard.operationId),{id:startGuard.operationId,kind:startGuard.kind,revision:nextRevision,committedAt:serverTimestamp()});
      if(startGuard?.staffRequest)tx.update(startGuard.staffRequest.ref,{status:'done',finishedAt:serverTimestamp()});
      if(finalizingKey)tx.set(doc(target,'checkoutOrders',finalizingKey),{...finalizingRecord,recordedAt:serverTimestamp()});
      committedRevision=nextRevision;
    });
    ledgerRevision=Math.max(ledgerRevision,committedRevision);
    // Keep the local merge base at this device's committed view. The root listener
    // hydrates any additional remote records/changes that arrived concurrently.
    lastSyncedState=syncClone({...payload,employeeSchema:1,operationalSchema:1,financialSchema:1});
  }

  async function syncStaffAccounts(showResult=true){
    if (!canEditTimer()) return;
    const session=sessionVersion;
    try {
      await httpsCallable(getFunctions(undefined,'us-central1'),'refreshEmployeePortal')();
      if(session!==sessionVersion)return false;
      if(showResult) alert(uiText('员工账号及个人数据已同步。','Staff accounts and personal data synced.'));
      return true;
    } catch {
      if(session===sessionVersion) alert(uiText('员工账户同步暂未确认，请稍后重试。','Staff sync could not be confirmed. Retry shortly.'));
      return false;
    }
  }
  function toggleStaffAccess(id){ const e=state.employees.find(x=>x.id===id); if(!e||e.archived||currentUser?.uid!==ADMIN_UID)return; e.portalDisabled=!e.portalDisabled; addAudit('员工账号权限',e.name); saveState(); renderAll(); }
  function storeCode(){return loginEl('staffStore').value.trim();}
  function staffEmailKey(v){const e=String(v||'').trim().toLowerCase();return /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(e)&&e.length<250?e:'';}
  async function staffAuth(event,mode){event.preventDefault();if(!auth||staffBusy)return;const code=storeCode(),email=staffEmailKey(loginEl('staffEmail').value),password=loginEl('staffPassword').value;if(!/^[A-Za-z0-9_-]{3,32}$/.test(code)|| (mode!=='google'&&(!email||!password))){notice('请填写门店代码、邮箱及密码','Enter store code, email and password');return;}staffBusy=true;loginEl('staffSubmit').disabled=true;try{await setPersistence(auth,loginEl('staffRemember').checked?browserLocalPersistence:browserSessionPersistence);sessionStorage.setItem('posLoginMode','staff');sessionStorage.setItem('posStaffStore',code);if(loginEl('staffRemember').checked)localStorage.setItem('posStaffStore',code);else localStorage.removeItem('posStaffStore');if(mode==='google')await signInWithPopup(auth,new GoogleAuthProvider());else if(mode==='activate')await createUserWithEmailAndPassword(auth,email,password);else await signInWithEmailAndPassword(auth,email,password);loginEl('staffPassword').value='';}catch(e){authNotice(e);}finally{staffBusy=false;loginEl('staffSubmit').disabled=false;}}
  async function staffReset(){const email=staffEmailKey(loginEl('staffEmail').value);if(!email)return notice('请先填写邮箱','Enter your email first');try{await sendPasswordResetEmail(auth,email);notice('如账号存在，将收到重置邮件','If the account exists, a reset email will be sent');}catch(e){authNotice(e);}}
  async function inviteStaff(id){
    if (!requireMerchantPlan('business')) return;
    if(currentUser?.uid!==ADMIN_UID||state.paymentPending)return;
    const e=state.employees.find(x=>x.id===id);if(!e||e.archived)return;
    const raw=prompt(uiText("员工登录邮箱（留空撤销）","Employee email (blank to revoke)"),e.loginEmail||'');if(raw===null)return;
    const email=staffEmailKey(raw);if(raw.trim()&&!email)return alert('Invalid email');
    if(email&&state.employees.some(x=>x.id!==id&&staffEmailKey(x.loginEmail)===email))return alert('Email already assigned');
    if(!confirm(uiText("确认更新邀请？","Confirm invitation change?")))return;
    e.loginEmail=email;e.portalDisabled=!email;e.accessRole=safeRole(e);e.inviteExpiresAt=Date.now()+7*86400000;
    addAudit('员工邀请 / Staff invitation',e.name);
    if(!await saveState())return;renderAll();
    if(!await syncStaffAccounts(false))return;
    if(email){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('staffStore',activeStoreCode);url.searchParams.set('staffEmail',email);prompt(uiText("复制邀请链接并私下发送给员工（7天内激活）","Copy and privately send invitation link (activate within 7 days)"),url.toString());}
  }
  function setupBusinessZonePicker(){
    const search=document.getElementById('bp_zone_search'), select=document.getElementById('bp_zone');
    const saved=zone(), common=['America/Los_Angeles','America/Denver','America/Phoenix','America/Chicago','America/New_York','America/Anchorage','Pacific/Honolulu','UTC'];
    const fallback=["Africa/Abidjan", "Africa/Accra", "Africa/Addis_Ababa", "Africa/Algiers", "Africa/Asmara", "Africa/Asmera", "Africa/Bamako", "Africa/Bangui", "Africa/Banjul", "Africa/Bissau", "Africa/Blantyre", "Africa/Brazzaville", "Africa/Bujumbura", "Africa/Cairo", "Africa/Casablanca", "Africa/Ceuta", "Africa/Conakry", "Africa/Dakar", "Africa/Dar_es_Salaam", "Africa/Djibouti", "Africa/Douala", "Africa/El_Aaiun", "Africa/Freetown", "Africa/Gaborone", "Africa/Harare", "Africa/Johannesburg", "Africa/Juba", "Africa/Kampala", "Africa/Khartoum", "Africa/Kigali", "Africa/Kinshasa", "Africa/Lagos", "Africa/Libreville", "Africa/Lome", "Africa/Luanda", "Africa/Lubumbashi", "Africa/Lusaka", "Africa/Malabo", "Africa/Maputo", "Africa/Maseru", "Africa/Mbabane", "Africa/Mogadishu", "Africa/Monrovia", "Africa/Nairobi", "Africa/Ndjamena", "Africa/Niamey", "Africa/Nouakchott", "Africa/Ouagadougou", "Africa/Porto-Novo", "Africa/Sao_Tome", "Africa/Timbuktu", "Africa/Tripoli", "Africa/Tunis", "Africa/Windhoek", "America/Adak", "America/Anchorage", "America/Anguilla", "America/Antigua", "America/Araguaina", "America/Argentina/Buenos_Aires", "America/Argentina/Catamarca", "America/Argentina/ComodRivadavia", "America/Argentina/Cordoba", "America/Argentina/Jujuy", "America/Argentina/La_Rioja", "America/Argentina/Mendoza", "America/Argentina/Rio_Gallegos", "America/Argentina/Salta", "America/Argentina/San_Juan", "America/Argentina/San_Luis", "America/Argentina/Tucuman", "America/Argentina/Ushuaia", "America/Aruba", "America/Asuncion", "America/Atikokan", "America/Atka", "America/Bahia", "America/Bahia_Banderas", "America/Barbados", "America/Belem", "America/Belize", "America/Blanc-Sablon", "America/Boa_Vista", "America/Bogota", "America/Boise", "America/Buenos_Aires", "America/Cambridge_Bay", "America/Campo_Grande", "America/Cancun", "America/Caracas", "America/Catamarca", "America/Cayenne", "America/Cayman", "America/Chicago", "America/Chihuahua", "America/Ciudad_Juarez", "America/Coral_Harbour", "America/Cordoba", "America/Costa_Rica", "America/Coyhaique", "America/Creston", "America/Cuiaba", "America/Curacao", "America/Danmarkshavn", "America/Dawson", "America/Dawson_Creek", "America/Denver", "America/Detroit", "America/Dominica", "America/Edmonton", "America/Eirunepe", "America/El_Salvador", "America/Ensenada", "America/Fort_Nelson", "America/Fort_Wayne", "America/Fortaleza", "America/Glace_Bay", "America/Godthab", "America/Goose_Bay", "America/Grand_Turk", "America/Grenada", "America/Guadeloupe", "America/Guatemala", "America/Guayaquil", "America/Guyana", "America/Halifax", "America/Havana", "America/Hermosillo", "America/Indiana/Indianapolis", "America/Indiana/Knox", "America/Indiana/Marengo", "America/Indiana/Petersburg", "America/Indiana/Tell_City", "America/Indiana/Vevay", "America/Indiana/Vincennes", "America/Indiana/Winamac", "America/Indianapolis", "America/Inuvik", "America/Iqaluit", "America/Jamaica", "America/Jujuy", "America/Juneau", "America/Kentucky/Louisville", "America/Kentucky/Monticello", "America/Knox_IN", "America/Kralendijk", "America/La_Paz", "America/Lima", "America/Los_Angeles", "America/Louisville", "America/Lower_Princes", "America/Maceio", "America/Managua", "America/Manaus", "America/Marigot", "America/Martinique", "America/Matamoros", "America/Mazatlan", "America/Mendoza", "America/Menominee", "America/Merida", "America/Metlakatla", "America/Mexico_City", "America/Miquelon", "America/Moncton", "America/Monterrey", "America/Montevideo", "America/Montreal", "America/Montserrat", "America/Nassau", "America/New_York", "America/Nipigon", "America/Nome", "America/Noronha", "America/North_Dakota/Beulah", "America/North_Dakota/Center", "America/North_Dakota/New_Salem", "America/Nuuk", "America/Ojinaga", "America/Panama", "America/Pangnirtung", "America/Paramaribo", "America/Phoenix", "America/Port-au-Prince", "America/Port_of_Spain", "America/Porto_Acre", "America/Porto_Velho", "America/Puerto_Rico", "America/Punta_Arenas", "America/Rainy_River", "America/Rankin_Inlet", "America/Recife", "America/Regina", "America/Resolute", "America/Rio_Branco", "America/Rosario", "America/Santa_Isabel", "America/Santarem", "America/Santiago", "America/Santo_Domingo", "America/Sao_Paulo", "America/Scoresbysund", "America/Shiprock", "America/Sitka", "America/St_Barthelemy", "America/St_Johns", "America/St_Kitts", "America/St_Lucia", "America/St_Thomas", "America/St_Vincent", "America/Swift_Current", "America/Tegucigalpa", "America/Thule", "America/Thunder_Bay", "America/Tijuana", "America/Toronto", "America/Tortola", "America/Vancouver", "America/Virgin", "America/Whitehorse", "America/Winnipeg", "America/Yakutat", "America/Yellowknife", "Antarctica/Casey", "Antarctica/Davis", "Antarctica/DumontDUrville", "Antarctica/Macquarie", "Antarctica/Mawson", "Antarctica/McMurdo", "Antarctica/Palmer", "Antarctica/Rothera", "Antarctica/South_Pole", "Antarctica/Syowa", "Antarctica/Troll", "Antarctica/Vostok", "Arctic/Longyearbyen", "Asia/Aden", "Asia/Almaty", "Asia/Amman", "Asia/Anadyr", "Asia/Aqtau", "Asia/Aqtobe", "Asia/Ashgabat", "Asia/Ashkhabad", "Asia/Atyrau", "Asia/Baghdad", "Asia/Bahrain", "Asia/Baku", "Asia/Bangkok", "Asia/Barnaul", "Asia/Beirut", "Asia/Bishkek", "Asia/Brunei", "Asia/Calcutta", "Asia/Chita", "Asia/Choibalsan", "Asia/Chongqing", "Asia/Chungking", "Asia/Colombo", "Asia/Dacca", "Asia/Damascus", "Asia/Dhaka", "Asia/Dili", "Asia/Dubai", "Asia/Dushanbe", "Asia/Famagusta", "Asia/Gaza", "Asia/Harbin", "Asia/Hebron", "Asia/Ho_Chi_Minh", "Asia/Hong_Kong", "Asia/Hovd", "Asia/Irkutsk", "Asia/Istanbul", "Asia/Jakarta", "Asia/Jayapura", "Asia/Jerusalem", "Asia/Kabul", "Asia/Kamchatka", "Asia/Karachi", "Asia/Kashgar", "Asia/Kathmandu", "Asia/Katmandu", "Asia/Khandyga", "Asia/Kolkata", "Asia/Krasnoyarsk", "Asia/Kuala_Lumpur", "Asia/Kuching", "Asia/Kuwait", "Asia/Macao", "Asia/Macau", "Asia/Magadan", "Asia/Makassar", "Asia/Manila", "Asia/Muscat", "Asia/Nicosia", "Asia/Novokuznetsk", "Asia/Novosibirsk", "Asia/Omsk", "Asia/Oral", "Asia/Phnom_Penh", "Asia/Pontianak", "Asia/Pyongyang", "Asia/Qatar", "Asia/Qostanay", "Asia/Qyzylorda", "Asia/Rangoon", "Asia/Riyadh", "Asia/Saigon", "Asia/Sakhalin", "Asia/Samarkand", "Asia/Seoul", "Asia/Shanghai", "Asia/Singapore", "Asia/Srednekolymsk", "Asia/Taipei", "Asia/Tashkent", "Asia/Tbilisi", "Asia/Tehran", "Asia/Tel_Aviv", "Asia/Thimbu", "Asia/Thimphu", "Asia/Tokyo", "Asia/Tomsk", "Asia/Ujung_Pandang", "Asia/Ulaanbaatar", "Asia/Ulan_Bator", "Asia/Urumqi", "Asia/Ust-Nera", "Asia/Vientiane", "Asia/Vladivostok", "Asia/Yakutsk", "Asia/Yangon", "Asia/Yekaterinburg", "Asia/Yerevan", "Atlantic/Azores", "Atlantic/Bermuda", "Atlantic/Canary", "Atlantic/Cape_Verde", "Atlantic/Faeroe", "Atlantic/Faroe", "Atlantic/Jan_Mayen", "Atlantic/Madeira", "Atlantic/Reykjavik", "Atlantic/South_Georgia", "Atlantic/St_Helena", "Atlantic/Stanley", "Australia/ACT", "Australia/Adelaide", "Australia/Brisbane", "Australia/Broken_Hill", "Australia/Canberra", "Australia/Currie", "Australia/Darwin", "Australia/Eucla", "Australia/Hobart", "Australia/LHI", "Australia/Lindeman", "Australia/Lord_Howe", "Australia/Melbourne", "Australia/NSW", "Australia/North", "Australia/Perth", "Australia/Queensland", "Australia/South", "Australia/Sydney", "Australia/Tasmania", "Australia/Victoria", "Australia/West", "Australia/Yancowinna", "Brazil/Acre", "Brazil/DeNoronha", "Brazil/East", "Brazil/West", "Canada/Atlantic", "Canada/Central", "Canada/Eastern", "Canada/Mountain", "Canada/Newfoundland", "Canada/Pacific", "Canada/Saskatchewan", "Canada/Yukon", "Chile/Continental", "Chile/EasterIsland", "Europe/Amsterdam", "Europe/Andorra", "Europe/Astrakhan", "Europe/Athens", "Europe/Belfast", "Europe/Belgrade", "Europe/Berlin", "Europe/Bratislava", "Europe/Brussels", "Europe/Bucharest", "Europe/Budapest", "Europe/Busingen", "Europe/Chisinau", "Europe/Copenhagen", "Europe/Dublin", "Europe/Gibraltar", "Europe/Guernsey", "Europe/Helsinki", "Europe/Isle_of_Man", "Europe/Istanbul", "Europe/Jersey", "Europe/Kaliningrad", "Europe/Kiev", "Europe/Kirov", "Europe/Kyiv", "Europe/Lisbon", "Europe/Ljubljana", "Europe/London", "Europe/Luxembourg", "Europe/Madrid", "Europe/Malta", "Europe/Mariehamn", "Europe/Minsk", "Europe/Monaco", "Europe/Moscow", "Europe/Nicosia", "Europe/Oslo", "Europe/Paris", "Europe/Podgorica", "Europe/Prague", "Europe/Riga", "Europe/Rome", "Europe/Samara", "Europe/San_Marino", "Europe/Sarajevo", "Europe/Saratov", "Europe/Simferopol", "Europe/Skopje", "Europe/Sofia", "Europe/Stockholm", "Europe/Tallinn", "Europe/Tirane", "Europe/Tiraspol", "Europe/Ulyanovsk", "Europe/Uzhgorod", "Europe/Vaduz", "Europe/Vatican", "Europe/Vienna", "Europe/Vilnius", "Europe/Volgograd", "Europe/Warsaw", "Europe/Zagreb", "Europe/Zaporozhye", "Europe/Zurich", "Indian/Antananarivo", "Indian/Chagos", "Indian/Christmas", "Indian/Cocos", "Indian/Comoro", "Indian/Kerguelen", "Indian/Mahe", "Indian/Maldives", "Indian/Mauritius", "Indian/Mayotte", "Indian/Reunion", "Mexico/BajaNorte", "Mexico/BajaSur", "Mexico/General", "Pacific/Apia", "Pacific/Auckland", "Pacific/Bougainville", "Pacific/Chatham", "Pacific/Chuuk", "Pacific/Easter", "Pacific/Efate", "Pacific/Enderbury", "Pacific/Fakaofo", "Pacific/Fiji", "Pacific/Funafuti", "Pacific/Galapagos", "Pacific/Gambier", "Pacific/Guadalcanal", "Pacific/Guam", "Pacific/Honolulu", "Pacific/Johnston", "Pacific/Kanton", "Pacific/Kiritimati", "Pacific/Kosrae", "Pacific/Kwajalein", "Pacific/Majuro", "Pacific/Marquesas", "Pacific/Midway", "Pacific/Nauru", "Pacific/Niue", "Pacific/Norfolk", "Pacific/Noumea", "Pacific/Pago_Pago", "Pacific/Palau", "Pacific/Pitcairn", "Pacific/Pohnpei", "Pacific/Ponape", "Pacific/Port_Moresby", "Pacific/Rarotonga", "Pacific/Saipan", "Pacific/Samoa", "Pacific/Tahiti", "Pacific/Tarawa", "Pacific/Tongatapu", "Pacific/Truk", "Pacific/Wake", "Pacific/Wallis", "Pacific/Yap", "US/Alaska", "US/Aleutian", "US/Arizona", "US/Central", "US/East-Indiana", "US/Eastern", "US/Hawaii", "US/Indiana-Starke", "US/Michigan", "US/Mountain", "US/Pacific", "US/Samoa"];
    const supported=typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('timeZone'):fallback;
    const aliases={'America/Los_Angeles':'Pacific California Monterey 洛杉矶 太平洋','America/Denver':'Mountain 山地','America/Chicago':'Central 中部','America/New_York':'Eastern 东部','America/Phoenix':'Arizona 亚利桑那','Asia/Shanghai':'China Beijing 中国 北京 上海','Asia/Singapore':'新加坡','Pacific/Honolulu':'Hawaii 夏威夷'};
    const now=new Date();
    const entries=[...new Set([...common,...supported,saved])].flatMap(id=>{try{
      const offset=new Intl.DateTimeFormat('en',{timeZone:id,timeZoneName:'longOffset'}).formatToParts(now).find(p=>p.type==='timeZoneName')?.value||'';
      return [{id,label:offset+' — '+id.replaceAll('_',' '),keywords:(id+' '+id.replaceAll('_',' ')+' '+offset+' '+(aliases[id]||'')).toLowerCase()}];
    }catch{return [];}});
    let chosen=saved;
    function render(){const q=search.value.trim().toLowerCase();select.replaceChildren();const matches=entries.filter(e=>e.keywords.includes(q));
      const placeholder=new Option(matches.length?'Select time zone / 选择时区':'No matching time zones / 无匹配时区','');placeholder.disabled=true;select.add(placeholder);
      for(const e of matches)select.add(new Option(e.label,e.id));
      select.value=matches.some(e=>e.id===chosen)?chosen:'';
    }
    search.addEventListener('input',render);select.addEventListener('change',()=>{chosen=select.value;});render();
  }

  // V2.2 migration preview: immutable, owner-only generations; legacy ledger remains authoritative.
  let migrationBusy=false;
  async function previewDatabaseMigration(){
    if(migrationBusy || !currentUser || currentUser.uid!==ADMIN_UID || !cloudEnabled || !initialCloudLoaded)return;
    if(!confirm(uiText("创建迁移快照？现有账本不变。","Create an owner-only migration snapshot? The live ledger will remain unchanged.")))return;
    migrationBusy=true;
    const version=sessionVersion, target=cloudDocRef, uid=currentUser.uid;
    const businessId=legacyOwner()?'COMFIGLOW':uid;
    const generation=crypto.randomUUID();
    const base=doc(db,'businesses',businessId,'migrationRuns',generation);
    const status=()=>{if(version!==sessionVersion || currentUser?.uid!==uid)throw Error('Session changed');};
    try {
      await saveQueue; status();
      const snap=await getDocFromServer(target); status();
      if(!snap.exists())throw Error('Ledger missing');
      const data=await hydrateLedger(target);
      if(data.paymentPending)throw Error('Resolve pending payment before migration');
      const revision=Number(data.ledgerRevision||0);
      const rows=[]; const counts={};
      function add(group,record){const n=counts[group]||0;counts[group]=n+1;rows.push([doc(base,group,String(n).padStart(9,'0')),record]);}
      for(const e of data.employees||[]){
        const {ssn,address,emergency,phone,loginEmail,base,tax,...rest}=e;
        add('employees',{record:rest});
        add('employeePrivate',{employeeId:e.id,phone:phone||'',loginEmail:loginEmail||''});
        add('compensation',{employeeId:e.id,base:base??0,tax:tax??0});
      }
      for(const [key,group] of Object.entries({services:'services',resources:'resources',appointments:'appointments',timers:'activeSessions',orders:'completedServices',tips:'tips',serviceFees:'serviceFees',expenses:'expenses',members:'customers',receipts:'receipts',rewardCodes:'rewardCodes',auditLogs:'auditLogs'})){
        for(const record of data[key]||[])add(group,{record});
      }
      add('settings',{record:{businessProfile:data.businessProfile||{},storeZone:data.storeZone||'America/Los_Angeles',memberCfg:data.memberCfg||{},cardFeeConfig:data.cardFeeConfig||{},revenueRules:data.revenueRules||{}}});
      await setDoc(base,{ownerUid:uid,status:'building',sourceRevision:revision,sourcePath:target.path,counts,createdAt:serverTimestamp()});
      for(let i=0;i<rows.length;i+=100){status();const batch=writeBatch(db);for(const [ref,value] of rows.slice(i,i+100))batch.set(ref,value);await batch.commit();}
      status();
      for(const [group,count] of Object.entries(counts)){const check=await getDocsFromServer(collection(base,group));if(check.size!==count)throw Error('Count mismatch: '+group);}
      status();
      await runTransaction(db,async tx=>{const latest=await tx.get(target);if(latest.updateTime && snap.updateTime && !latest.updateTime.isEqual(snap.updateTime))throw Error('Ledger changed');if(!latest.exists()||Number(latest.data().ledgerRevision||0)!==revision||latest.data().paymentPending)throw Error('Ledger changed or payment pending');tx.update(base,{status:'countChecked',completedAt:serverTimestamp()});});
      alert('Migration preview created: '+generation+'\nRecords: '+rows.length+'\nLive ledger unchanged. SSN, home address and emergency contact were not copied.');
    }catch(e){alert('Migration preview incomplete: '+e.message+'\nNo live ledger changes were made. Run ID: '+generation);}finally{migrationBusy=false;}
  }
  window.previewDatabaseMigration=previewDatabaseMigration;

  function openBookingRewardSettings() {
    if (!requireMerchantPlan('premium')) return;
    if (!canEditTimer()) return;
    const current = state.bookingRewardRule || {enabled:false,mode:'fixed',value:0};
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    showExtra(uiText('点客奖励','Requested therapist reward'),`<form id="bookingRewardSettings" class="account-panel">
      <label><input name="enabled" type="checkbox" ${current.enabled?'checked':''}> ${label('启用点客奖励','Enable requested therapist rewards')}</label>
      <label class="ps-field">${label('奖励方式','Reward type')}<select name="mode">
        <option value="fixed">${label('固定金额','Fixed amount')}</option><option value="percent">${label('项目实收百分比','Percentage of service amount')}</option>
      </select></label>
      <label class="ps-field">${label('奖励数值（固定金额填美元，百分比填数字）','Reward value (dollars or percentage)')}
        <input name="value" type="number" min="0.01" step="0.01" required value="${e(current.value || '')}"></label>
      <small>${label('仅预约勾选「顾客点名」、由该技师服务并结账后计入。百分比按折扣后的项目金额计算。',
        'The requested therapist earns the reward after serving a marked booking and completing checkout. Percentages use the discounted service amount.')}</small>
      <button type="submit" class="btn-primary" name="submitRule">${label('保存设置','Save settings')}</button>
    </form>`);
    const form = el('bookingRewardSettings'), inputs = form.elements;
    inputs.mode.value = current.mode;
    const update = () => {
      inputs.mode.disabled = inputs.value.disabled = !inputs.enabled.checked;
      inputs.value.max = inputs.mode.value==='percent' ? 100 : 1000000;
    };
    inputs.enabled.onchange = inputs.mode.onchange = update;
    update();
    form.onsubmit = async event => {
      event.preventDefault();
      if (!canEditTimer() || !form.reportValidity() || inputs.submitRule.disabled) return;
      const amount = inputs.enabled.checked ? payrollCents(inputs.value.value) : payrollCents(current.value);
      if (inputs.enabled.checked && !amount) return alert(uiText('请输入有效的奖励数值。','Enter a valid reward value.'));
      state.bookingRewardRule = {enabled:inputs.enabled.checked,mode:inputs.mode.value,value:(amount || 0)/100};
      inputs.submitRule.disabled = true;
      try {
        if (await saveState()) {
          if (form.isConnected) closeModal('extraModal');
        } else alert(uiText('奖励设置尚未获云端确认。','Reward settings were not confirmed by the cloud.'));
      } finally { inputs.submitRule.disabled = false; }
    };
  }
  window.openBookingRewardSettings = openBookingRewardSettings;

  function parkManagementPanels() {
    el('managementPanels').append(el('employeePanel'), el('serviceSettingsPanel'));
  }

  function settingsSection(key, zh, en, content, expanded) {
    const detail = document.createElement('details');
    detail.className = 'settings-section';
    detail.dataset.settingsSection = key;
    detail.open = expanded.has(key);
    const summary = document.createElement('summary');
    summary.textContent = uiText(zh, en);
    detail.append(summary, content);
    return detail;
  }

  function presentBusinessSettings(title, html, configure) {
    const container = document.createElement('div');
    container.className = 'settings-body';
    container.innerHTML = html;
    parkManagementPanels();
    configure?.(container);
    if (title !== uiText('商家设置','Business settings')) {
      const heading = document.createElement('h3');
      heading.className = 'settings-page-title';
      heading.textContent = title;
      container.prepend(heading);
    }
    el('wideSettings').replaceChildren(container);
    setWidePage('settings');
    el('appContainer').scrollIntoView({block: 'start', behavior: 'instant'});
  }

  function openPageSettings() {
    const key = timerBoardColumnsKey();
    if (!key) return;
    const h = escapeHTML;
    presentBusinessSettings(uiText('页面设置', 'Page settings'), `
      <div class="account-panel">
        <label class="ps-field">${h(uiText('服务计时看板列数', 'Service timer board columns'))}
          <select id="timerBoardColumnsChoice">
            <option value="1">${h(uiText('1 列', '1 column'))}</option>
            <option value="2">${h(uiText('2 列', '2 columns'))}</option>
            <option value="3">${h(uiText('3 列', '3 columns'))}</option>
            <option value="4">${h(uiText('4 列', '4 columns'))}</option>
          </select>
        </label>
        <small>${h(uiText('所有计时均会显示，放不下的会自动换行。此设置保存在当前浏览器，并按门店与账号区分。',
          'All timers are displayed and wrap onto additional rows. This setting is saved in this browser for this store and account.'))}</small>
        <p id="timerBoardColumnsStatus" role="status"></p>
        <button class="btn-outline" type="button" id="pageSettingsBack">${h(uiText('返回商家设置', 'Back to business settings'))}</button>
      </div>`);
    const choice = el('timerBoardColumnsChoice');
    choice.value = String(timerBoardColumns);
    el('pageSettingsBack').onclick = openBusinessSettings;
    choice.onchange = () => {
      if (timerBoardColumnsKey() !== key) return;
      applyTimerBoardColumns(choice.value);
      const status = el('timerBoardColumnsStatus');
      try {
        localStorage.setItem(key, String(timerBoardColumns));
        status.textContent = uiText('列数已保存', 'Column count saved');
      } catch {
        status.textContent = uiText('已调整列数，但此浏览器无法保存设置。',
          'Column count updated. This browser could not save the setting.');
      }
    };
  }

  let planState = null, planRequest = null;
  const PLAN_CACHE_MS = 5 * 60000;

  function refreshPlanAccess(force=false) {
    if (!currentUser || currentUser.uid!==ADMIN_UID || !initialCloudLoaded) return Promise.resolve(null);
    if (planRequest) return planRequest;
    if (!force && planState && Date.now()-planState.checkedAt<60000) return Promise.resolve(planState.data);
    const session = sessionVersion;
    const lookup = httpsCallable(getFunctions(undefined,'us-central1'),'merchantBilling');
    const request = lookup({action:'status'}).then(result=>{
      if (session!==sessionVersion) return null;
      planState = {data:result.data,checkedAt:Date.now()};
      return result.data;
    }).finally(()=>{
      if (planRequest===request) planRequest = null;
    });
    planRequest = request;
    return request;
  }

  function currentMerchantPlan() {
    if (!planState || Date.now()-planState.checkedAt>=PLAN_CACHE_MS) {
      void refreshPlanAccess().catch(()=>{});
      return 'free';
    }
    if (Date.now()-planState.checkedAt>=60000) void refreshPlanAccess().catch(()=>{});
    return effectivePlan(planState.data);
  }

  function requireMerchantPlan(required) {
    if (planAllows(currentMerchantPlan(),required)) return true;
    openPlanDialog(required);
    return false;
  }

  function openPlanDialog(required=null,onboarding=false,description='') {
    if (!currentUser || currentUser.uid!==ADMIN_UID || !initialCloudLoaded) return;
    const dialog=el('merchantPlanDialog');
    const heading=el('merchantPlanTitle');
    const intro=el('merchantPlanIntro');
    heading.textContent=onboarding?uiText('选择适合您门店的套餐','Choose a plan for your spa'):
      uiText('探索 SpaTally 套餐','Explore SpaTally plans');
    intro.textContent=description || (required
      ? uiText(`此操作需要 ${required==='premium'?'Premium':'Business'} 套餐。`,
        `This action requires ${required==='premium'?'Premium':'Business'}.`)
      : uiText('可以免费开始，也可以现在开通付费套餐。之后随时可在账单设置中升级。',
        'Start Free or choose a paid plan today. You can upgrade later from billing settings.'));
    const close=el('merchantPlanClose');
    close.hidden=onboarding;
    close.onclick=()=>dialog.close();
    dialog.oncancel=event=>{if(onboarding)event.preventDefault();};
    const panel=el('merchantPlanBody');
    const content=document.createElement('div');
    panel.replaceChildren(content);
    if(!dialog.open)dialog.showModal();
    mountBillingPanel(content, onboarding ? ()=>{
      sessionStorage.removeItem('posPendingPlanChoice');
      dialog.close();
    } : null,()=>dialog.open);
  }

  function openMerchantBilling(){
    if(!currentUser || currentUser.uid!==ADMIN_UID || !initialCloudLoaded)return;
    presentBusinessSettings(uiText('软件订阅与账单','Software subscription and billing'),
      '<div class="account-panel"></div>',container=>mountBillingPanel(container.firstElementChild));
  }

  function mountBillingPanel(panel,continueFree=null,isVisible=()=>true) {
    const session = sessionVersion;
    const callable = httpsCallable(getFunctions(undefined,'us-central1'),'merchantBilling');
    const load = renderMerchantBilling(panel,{
      text:uiText,call:async data=>data.action==='status' ? refreshPlanAccess(true) : (await callable(data)).data,
      isCurrent:()=>isVisible() && sessionVersion===session && currentUser?.uid===ADMIN_UID,
      continueFree,
      navigate:url=>{
        sessionStorage.removeItem('posPendingPlanChoice');
        location.assign(url);
      },
      verifyOwner:async ()=>{
        const user = auth?.currentUser;
        const stillOwner = ()=>sessionVersion===session && user?.uid===ADMIN_UID && auth.currentUser?.uid===user?.uid;
        if (!user?.email || !stillOwner()) throw new Error('owner-session-changed');
        await user.reload();
        if (!stillOwner()) throw new Error('owner-session-changed');
        if (user.emailVerified) {
          await user.getIdToken(true);
          return 'verified';
        }
        await sendEmailVerification(user);
        return 'sent';
      }
    });
    queueMicrotask(load);
  }

  function openBusinessSettings(){
    if(!currentUser || currentUser.uid!==ADMIN_UID)return;
    const p=state.businessProfile||{}, h=escapeHTML;
    const expanded = new Set(
      [...document.querySelectorAll('.settings-section[open]')].map(section => section.dataset.settingsSection)
    );
    presentBusinessSettings(uiText('商家设置','Business settings'),`<div class="account-panel"><p>Store code: ${h(activeStoreCode)}</p>${[['name','Business name / 商家名称'],['address','Address / 地址'],['phone','Phone / 电话'],['email','Email / 邮箱']].map(([k,label])=>`<label class="ps-field">${label}<input id="bp_${k}" maxlength="250" value="${h(p[k]||'')}"></label>`).join('')}<label class="ps-field">${uiText("时区","Time zone")}<input id="bp_zone_search" type="search" placeholder="Search city or time zone / 搜索城市或时区" autocomplete="off"></label><label class="ps-field">${uiText("选择时区","Select time zone")}<select id="bp_zone" required style="width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px"></select></label><small>${uiText("显示当前UTC偏移","UTC offsets shown for today")}</small><p>${uiText("币种：USD","Currency: USD")}</p><label class="ps-field">${uiText('商家默认语言','Business default language')}<select id="bp_language">${localeOptions(p.defaultLanguage||"zh")}</select></label><label class="ps-field">${uiText('本设备语言','This device language')}<select id="bp_ui_language">${localeOptions(activeLocale)}</select></label><button type="button" id="bp_apply_language">${uiText('应用界面语言','Apply interface language')}</button><button class="btn-primary" onclick="saveBusinessProfile()"><span data-ui-key=1>保存</span></button></div><div class="account-panel"><p>${uiText("在下方分配角色。授权工作台仅供只读预览；结账及业务编辑仍仅限店主。","Assign access roles below. Delegated workspaces are read-only previews; checkout and operational edits remain owner-only.")}</p><div id="v21Team"></div><button class="btn-primary" onclick="openPermissionsCenter()"><span data-ui-key=3>权限管理中心</span></button><p>Owner: full access · Therapist: own portal · Manager / Receptionist: operational overview · Accountant: limited financial overview</p></div><div class="account-panel"><p>Owner-only snapshot. No live cutover. Sensitive legacy fields are not copied.</p><button onclick="previewDatabaseMigration()">${uiText("创建迁移预览","Create migration preview")}</button></div>`, container => {
    const layout = document.createElement('div');
    layout.className = 'account-panel';
    layout.innerHTML = `<label class="ps-field">${h(uiText('工作台版式','Dashboard layout'))}
      <select id="dashboardLayoutChoice">
        <option value="vertical">${h(uiText('竖版','Vertical'))}</option>
        <option value="wide">${h(uiText('横版','Wide'))}</option>
      </select>
    </label><small>${h(uiText('此偏好保存在当前浏览器，并按账号区分。','This preference is saved in this browser for this account.'))}</small>
    <p id="dashboardLayoutStatus" role="status"></p>`;
      const hours = document.createElement('div');
      hours.className = 'account-panel';
      hours.innerHTML = appointmentHoursFields('settingsHours');
      hours.querySelector('button').onclick = async () => {
        if (await saveAppointmentHours('settingsHours')) {
          hours.querySelector('[role=status]').textContent = uiText('营业时间已保存','Business hours saved');
        }
      };
      const tools = [
        ['页面设置','Page settings',openPageSettings],
        ['员工端权限','Staff permissions',openStaffTimerSettings],
        ['房间与设备设置','Rooms and equipment',resSettings],
        ['会员合同','Membership contracts',openContracts],
        ['支付设置','Payment settings',openPaymentSettings],
        ['软件订阅与账单','Software subscription and billing',openMerchantBilling],
        ['礼卡／优惠券设置','Gift card and coupon settings',openCardCouponModal],
        ['小票设置','Receipt settings',receiptSettings]
      ].map(([zh,en,open]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'settings-tool-link';
        button.textContent = uiText(zh,en);
        button.onclick = open;
        return button;
      });
      const [profile, team, migration] = container.children;
      container.append(
        settingsSection('profile','商家资料','Business profile',profile,expanded),
        settingsSection('hours','门店营业时间','Business hours',hours,expanded),
        settingsSection('layout','工作台版式','Dashboard layout',layout,expanded),
        settingsSection('employees','员工与账号','Employees and accounts',el('employeePanel'),expanded),
        settingsSection('services','项目与提成／积分规则','Services, commission and points',el('serviceSettingsPanel'),expanded),
        ...tools,
        settingsSection('team','团队与权限','Team and permissions',team,expanded),
        settingsSection('migration','数据库迁移预览','Database migration preview',migration,expanded)
      );
    });
    setupBusinessZonePicker();
    const choice = el('dashboardLayoutChoice');
    choice.value = el('appContainer').dataset.layout || 'vertical';
    choice.onchange = () => {
      const key = dashboardLayoutKey();
      if (!key) return;
      applyDashboardLayout(choice.value);
      setWidePage('settings');
      choice.focus({preventScroll: true});
      renderTimers();
      try {
        localStorage.setItem(key, choice.value);
        el('dashboardLayoutStatus').textContent = uiText('版式已更新','Layout updated');
      } catch {
        el('dashboardLayoutStatus').textContent = uiText('已切换版式，但此浏览器无法保存偏好。','Layout changed. This browser could not save the preference.');
      }
    };
    document.getElementById("bp_apply_language").onclick=()=>{setInterfaceLanguage(document.getElementById("bp_ui_language").value);openBusinessSettings();};
    const root=document.getElementById('v21Team');for(const e of state.employees){const row=document.createElement('div');row.className='account-row';const label=document.createElement('span');label.textContent=e.name+' · '+(e.loginEmail||'No email')+' · '+(e.portalDisabled?'Revoked':e.loginEmail?'Invited / assigned':'Not invited');row.append(label);const select=document.createElement('select');select.setAttribute('aria-label','Access role / 权限角色');for(const role of accessRoles){const option=document.createElement('option');option.value=role;option.textContent=roleLabels[role];select.append(option);}select.value=safeRole(e);select.onchange=async()=>{const prior=safeRole(e);if(state.paymentPending||!confirm(uiText("确认修改权限？","Change access role?"))){select.value=prior;return;}e.accessRole=select.value;addAudit('Access role changed',e.name+' · '+e.accessRole);if(await saveState())openBusinessSettings();else{e.accessRole=prior;select.value=prior;}};row.append(select);for(const [text,fn] of [['Invite / Renew',()=>inviteStaff(e.id)],['Revoke / 撤销',async()=>{if(!confirm('Revoke access?'))return;e.portalDisabled=true;addAudit('Revoke access',e.name);if(await saveState())openBusinessSettings();}]]){const b=document.createElement('button');b.textContent=text;b.onclick=fn;row.append(b);}root.append(row);}
  }
  let permissionBusy=false;
  function openPermissionsCenter(){
    if (!requireMerchantPlan('premium')) return;
    if(currentUser?.uid!==ADMIN_UID||!initialCloudLoaded||permissionBusy)return;
    presentBusinessSettings(uiText("权限管理中心","Permissions Center"),`<div class="account-panel"><p>${uiText("共享读取及运营编辑，默认禁止编辑。","Shared reads and delegated operations. Editing is denied by default.")}</p><label class="ps-field">${uiText("范围","Scope")}<select id="permScope"><option value="role">${uiText("角色默认","Role defaults")}</option><option value="employee">${uiText("员工单独设置","Individual employee")}</option></select></label><label class="ps-field">${uiText("角色","Role")}<select id="permRole"></select></label><label class="ps-field" id="permEmployeeLabel">${uiText("员工","Employee")}<select id="permEmployee"></select></label><div id="permFields"></div><button id="permSave" class="btn-primary"><span data-ui-key=5>保存权限</span></button> <button id="permReset"><span data-ui-key=6>恢复默认</span></button> <button onclick="openBusinessSettings()"><span data-ui-key=7>返回</span></button></div><div class="account-panel"><h3>${uiText("暂未开放","Locked")}</h3><p>${uiText("预约编辑、客户资料、结账、折扣、退款、礼卡、会员、支出编辑、导出、员工管理及支付设置需要可信后端授权。","Appointment editing, customer profiles, checkout, discounts, refunds, gift cards, memberships, expense editing, exports, employee management and payment settings require trusted backend authorization.")}</p><p>${uiText("隐私、税务及权限管理仅店主可用。","Owner-only: private employee data, tax settings, role assignment and security settings.")}</p></div>`);
    const scope=document.getElementById('permScope'), role=document.getElementById('permRole'), employee=document.getElementById('permEmployee'), fields=document.getElementById('permFields');
    for(const r of accessRoles)role.add(new Option(permissionLabel(roleLabels[r]),r));role.value='receptionist';
    for(const e of state.employees)employee.add(new Option(e.name,e.id));
    function draw(){const individual=scope.value==='employee', e=state.employees.find(x=>x.id===employee.value);document.getElementById('permEmployeeLabel').hidden=!individual;role.disabled=individual;if(individual&&e)role.value=safeRole(e);fields.replaceChildren();document.getElementById('permSave').disabled=individual&&!e;document.getElementById('permReset').disabled=individual&&!e;
      for(const [title,items] of permissionCatalog){const section=document.createElement('div');section.className='account-panel';const heading=document.createElement('h3');heading.textContent=permissionLabel(title);section.append(heading);for(const [key,label] of items){const row=document.createElement('label');row.className='account-row';const name=document.createElement('span');name.textContent=permissionLabel(label);row.append(name);const select=document.createElement('select');select.dataset.permission=key;select.setAttribute('aria-label',permissionLabel(label));if(individual)select.add(new Option(uiText("继承","Inherit"),'inherit'));select.add(new Option(uiText("允许","Allow"),'allow'));select.add(new Option(uiText("禁止","Deny"),'deny'));select.value=individual?(typeof e?.permissionOverrides?.[key]==='boolean'?(e.permissionOverrides[key]?'allow':'deny'):'inherit'):(rolePermissions(state,role.value).includes(key)?'allow':'deny');row.append(select);section.append(row);}fields.append(section);}}
    scope.onchange=role.onchange=employee.onchange=draw;draw();
    document.getElementById('permReset').onclick=()=>{for(const x of fields.querySelectorAll('select'))x.value=scope.value==='employee'?'inherit':permissionDefaults[role.value].includes(x.dataset.permission)?'allow':'deny';};
    document.getElementById('permSave').onclick=async()=>{if(permissionBusy||currentUser?.uid!==ADMIN_UID||state.paymentPending)return alert(uiText("暂无法保存","Cannot save now"));const individual=scope.value==='employee', e=state.employees.find(x=>x.id===employee.value), r=role.value;if(individual&&!e)return;const previous=structuredClone(individual?e.permissionOverrides??{}:state.rolePermissions??{}), values=[...fields.querySelectorAll('select')];if(!confirm(uiText("确认修改共享权限？","Apply shared access changes?")))return;permissionBusy=true;document.getElementById('permSave').disabled=true;scope.disabled=role.disabled=employee.disabled=true;for(const x of values)x.disabled=true;
      if(individual)e.permissionOverrides=Object.fromEntries(values.filter(x=>x.value!=='inherit').map(x=>[x.dataset.permission,x.value==='allow']));else state.rolePermissions={...(state.rolePermissions||{}),[r]:values.filter(x=>x.value==='allow').map(x=>x.dataset.permission)};
      addAudit('Permission settings changed',JSON.stringify({actor:currentUser.uid,target:individual?e.id:r,before:previous,after:individual?e.permissionOverrides:state.rolePermissions[r]}));const ok=await saveState();permissionBusy=false;if(!ok){if(individual)e.permissionOverrides=previous;else state.rolePermissions=previous;alert(uiText("保存未确认，请刷新","Permissions not confirmed; reload before retrying"));return;}alert(uiText("权限已保存","Permissions saved"));openPermissionsCenter();};
  }
  window.openPermissionsCenter=openPermissionsCenter;
  async function saveBusinessProfile(){if(currentUser?.uid!==ADMIN_UID)return;const z=document.getElementById('bp_zone').value.trim();if(!z)return alert(uiText("请选择时区","Select a time zone"));try{new Intl.DateTimeFormat('en',{timeZone:z}).format();}catch{return alert('Invalid time zone');}state.businessProfile=Object.fromEntries(['name','address','phone','email'].map(k=>[k,document.getElementById('bp_'+k).value.trim()]));state.businessProfile.defaultLanguage=previewChoice(document.getElementById("bp_language").value);state.storeZone=z;addAudit('Business profile updated','');if(await saveState()){renderAll();openBusinessSettings();}}
  Object.assign(window,{openBusinessSettings,saveBusinessProfile});
  const invitationParams=new URLSearchParams(location.search);
  if(invitationParams.has('staffStore')){loginEl('staffStore').value=invitationParams.get('staffStore');loginEl('staffEmail').value=invitationParams.get('staffEmail')||'';switchLoginTab('staff');history.replaceState(null,'',location.pathname+location.hash);}

  const staffBookingModes=['own-read','all-read','all-self-book'];
  let bookingMode='own-read', ownerBookingMode='own-read', bookingBoard=null, bookingRequest=null;
  let bookingBoardStop=null, bookingRequestStop=null, ownerBookingStop=null, ownerBookings=[], bookingBoardKey='', bookingExpiry=null;
  const bookingBoardRef=store=>doc(db,'businesses',store,'staffTimerAccess','appointments');
  const bookingRequestRef=(store,uid)=>doc(db,'businesses',store,'staffBookingRequests',uid);
  function watchStaffBookings(store,uid,session,mode) {
    bookingMode=staffBookingModes.includes(mode)?mode:'own-read';
    bookingBoardStop?.();bookingRequestStop?.();bookingBoardStop=bookingRequestStop=null;
    bookingBoard=bookingRequest=null;clearTimeout(bookingExpiry);
    if(bookingMode==='own-read')return;
    bookingBoardStop=onSnapshot(bookingBoardRef(store),{includeMetadataChanges:true},snap=>{
      if(session!==sessionVersion)return;
      bookingBoard=snap.metadata.fromCache?null:snap.data()||null;
      renderStaffPortal();
    },()=>{if(session===sessionVersion){bookingBoard=null;renderStaffPortal();}});
    if(bookingMode==='all-self-book'){
      bookingRequestStop=onSnapshot(bookingRequestRef(store,uid),{includeMetadataChanges:true},snap=>{
        if(session!==sessionVersion)return;
        bookingRequest=snap.metadata.fromCache?null:snap.data()||null;
        clearTimeout(bookingExpiry);
        const remaining=bookingRequest?.createdAt?.toMillis()+90000-Date.now();
        if(bookingRequest?.status==='pending'&&remaining>0)
          bookingExpiry=setTimeout(()=>{if(session===sessionVersion)renderStaffPortal();},remaining+10);
        renderStaffPortal();
      },()=>{if(session===sessionVersion){bookingRequest=null;renderStaffPortal();}});
    }
  }
  async function submitStaffBooking({serviceId,date,time,name}) {
    const uid=currentUser?.uid, email=staffEmailKey(currentUser?.email);
    if(!uid||!email||!staffView||!navigator.onLine||bookingMode!=='all-self-book')throw Error('not-authorized');
    await setDoc(bookingRequestRef(staffPayrollStore,uid),{uid,email,employeeId:staffView.employeeId,
      serviceId,date,time,name:name.trim(),status:'pending',createdAt:serverTimestamp()});
  }
  async function publishStaffBookings(store,session,ledger) {
    const policy=ownerBookingMode, revision=ledgerRevision, key=store+':'+revision+':'+policy;
    if(policy==='own-read'||session!==sessionVersion||key===bookingBoardKey)return;
    const anchor=apDateObj(todayStr()), from=new Date(anchor), until=new Date(anchor);
    from.setMonth(from.getMonth()-3,1);until.setMonth(until.getMonth()+7,1);
    const appointments=state.appointments.filter(a=>a.date>=apISO(from)&&a.date<apISO(until)&&a.status!=='已取消')
      .flatMap(a=>apGenderSlots(a).map(row=>({date:a.date,time:a.time,staffId:row.staffId||'',
        minutes:apDuration(row),status:a.status})));
    const columns=state.employees.filter(employeeProvider).map(({id,name})=>({id,name}));
    const services=policy==='all-self-book'?state.services.map(({id,name})=>({id,name})):[];
    const wrote=await runTransaction(db,async tx=>{
      const root=await tx.get(ledger), current=await tx.get(timerPolicyRef(store));
      if(session!==sessionVersion||cloudDirty||savePendingCount||confirmedStartBusy||
         root.data()?.ledgerRevision!==revision||current.data()?.bookingMode!==policy)return false;
      tx.set(bookingBoardRef(store),{revision,appointments,columns,services});
      return true;
    });
    if(wrote&&session===sessionVersion)bookingBoardKey=key;
  }
  async function processStaffBooking(snapshot,store,session) {
    if(!canEditTimer()||!navigator.onLine||cloudDirty||savePendingCount||confirmedStartBusy)return;
    const request=snapshot.data(), revision=ledgerRevision;
    const employee=state.employees.find(row=>row.id===request.employeeId);
    const service=state.services.find(row=>row.id===request.serviceId);
    const parsed=Date.parse(request.date+'T'+request.time+':00Z');
    const start=Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===request.date
      ? resEpoch(request.date,request.time) : NaN;
    const duration=Number(service?.duration||60);
    const end=start+duration*60000;
    const booking={id:'appt_'+crypto.randomUUID(),date:request.date,time:request.time,duration,
      serviceId:service?.id,serviceName:service?.name,staffId:employee?.id,staffName:employee?.name,
      custName:request.name || uiText('未知','Unknown'),custPhone:'',memberId:'',status:'已预约',clientCount:1,
      guestArrangements:[],excludedStaffIds:[],genderPreferences:[],resourcePreferences:[]};
    let valid=employeeProvider(employee)&&service&&Number.isInteger(duration)&&duration>=15&&duration<=720&&
      Number.isFinite(start)&&start>=Date.now()&&v4Eligible(employee,booking)&&!apValidate(booking);
    if(valid){
      try{
        validateOccupancy({changes:[{kind:'appointment',id:booking.id,after:booking}],
          appointments:state.appointments,timers:state.timers,resources:resources(),epoch:resEpoch,now:Date.now()});
      }catch{valid=false;}
    }
    const verify=async(tx,root)=>{
      const current=await tx.get(snapshot.ref), policy=await tx.get(timerPolicyRef(store));
      const portal=await tx.get(doc(db,'store_codes',store,'email_portals',request.email));
      const row=current.data(), identity=portal.data(), created=request.createdAt?.toMillis();
      if(session!==sessionVersion||root?.ledgerRevision!==revision||row?.status!=='pending'||
         row?.createdAt?.toMillis()!==created||!created||created<Date.now()-90000||
         policy.data()?.bookingMode!=='all-self-book'||created<(policy.data().updatedAt?.toMillis()||0)||
         identity?.uid!==request.uid||identity?.employeeId!==request.employeeId||identity?.portalDisabled===true)
        throw Error('staff-booking-request-changed');
    };
    if(!valid||end<=start){
      await runTransaction(db,async tx=>{
        const root=await tx.get(cloudDocRef);
        await verify(tx,root.data());
        tx.update(snapshot.ref,{status:'rejected',finishedAt:serverTimestamp()});
      });
      return;
    }
    await confirmedStart(()=>{state.appointments.push(booking);},'appointment',null,{verify,ref:snapshot.ref});
  }

  const staffTimerModes=['own-read','all-read','all-self-start'];
  let timerPolicyStop=null, timerBoardStop=null, timerRequestStop=null, ownerTimerWorker=null, staffRequestExpiry=null;
  let staffTimerMode='own-read', staffTimerBoard=null, staffTimerRequest=null, staffTimerMessage='';
  let ownerRequestBusy=false, ownerBoardKey='', ownerTimerPolicy='own-read', ownerPendingTimers=[];
  const timerPolicyRef=store=>doc(db,'businesses',store,'staffTimerAccess','policy');
  const timerBoardRef=store=>doc(db,'businesses',store,'staffTimerAccess','board');
  const timerRequestRef=(store,uid)=>doc(db,'businesses',store,'staffTimerRequests',uid);
  function closeStaffTimerAccess() {
    timerPolicyStop?.();timerBoardStop?.();timerRequestStop?.();
    bookingBoardStop?.();bookingRequestStop?.();ownerBookingStop?.();
    bookingBoardStop=bookingRequestStop=ownerBookingStop=null;
    bookingMode=ownerBookingMode='own-read';clearTimeout(bookingExpiry);bookingBoard=bookingRequest=null;ownerBookings=[];bookingBoardKey='';
    clearInterval(ownerTimerWorker);clearTimeout(staffRequestExpiry);
    timerPolicyStop=timerBoardStop=timerRequestStop=ownerTimerWorker=null;
    staffTimerMode='own-read';staffTimerBoard=staffTimerRequest=null;staffTimerMessage='';ownerBoardKey='';ownerTimerPolicy='own-read';ownerPendingTimers=[];
  }
  function observeStaffTimers(store,user,session) {
    timerPolicyStop=onSnapshot(timerPolicyRef(store),{includeMetadataChanges:true},snapshot=>{
      if(session!==sessionVersion)return;
      const mode=!snapshot.metadata.fromCache && snapshot.data()?.mode;
      staffTimerMode=staffTimerModes.includes(mode)?mode:'own-read';
      watchStaffBookings(store,user.uid,session,snapshot.metadata.fromCache?null:snapshot.data()?.bookingMode);
      timerBoardStop?.();timerBoardStop=null;staffTimerBoard=null;
      if(staffTimerMode!=='own-read'){
        timerBoardStop=onSnapshot(timerBoardRef(store),{includeMetadataChanges:true},board=>{
          if(session!==sessionVersion)return;
          staffTimerBoard=board.metadata.fromCache?null:board.data() || null;
          renderStaffPortal();
        },()=>{staffTimerBoard=null;renderStaffPortal();});
      }
      renderStaffPortal();
    },()=>{if(session===sessionVersion){staffTimerMode='own-read';staffTimerBoard=null;watchStaffBookings(store,user.uid,session,null);renderStaffPortal();}});
    timerRequestStop=onSnapshot(timerRequestRef(store,user.uid),{includeMetadataChanges:true},snapshot=>{
      if(session!==sessionVersion)return;
      staffTimerRequest=snapshot.metadata.fromCache?null:snapshot.data() || null;
      if(staffTimerRequest)staffTimerMessage='';
      clearTimeout(staffRequestExpiry);
      const remaining=staffTimerRequest?.createdAt?.toMillis()+90000-Date.now();
      if(staffTimerRequest?.status==='pending'&&remaining>0){
        staffRequestExpiry=setTimeout(()=>{if(session===sessionVersion)renderStaffPortal();},remaining+10);
      }
      renderStaffPortal();
    },()=>{if(session===sessionVersion){staffTimerRequest=null;renderStaffPortal();}});
  }
  async function submitStaffTimer(serviceId) {
    const store=staffPayrollStore, uid=currentUser?.uid, session=sessionVersion;
    if(!uid||!navigator.onLine||!staffView||staffTimerMode!=='all-self-start'||
       !staffTimerBoard?.services?.some(service=>service.id===serviceId))return;
    const email=staffEmailKey(currentUser.email);
    try {
      await setDoc(timerRequestRef(store,uid),{uid,email,employeeId:staffView.employeeId,serviceId,
        status:'pending',createdAt:serverTimestamp()});
    } catch {
      if(session!==sessionVersion)return;
      staffTimerMessage=uiText('未能提交开单，请确认权限、网络或上一笔开单结果。','Could not submit. Check access, connection or the previous request.');
      renderStaffPortal();
    }
  }
  function staffTimerNotice() {
    if(staffTimerMessage)return staffTimerMessage;
    if(staffTimerRequest?.status==='done')return uiText('已开单，已同步到店长端。','Started and synced to the manager dashboard.');
    if(staffTimerRequest?.status==='rejected')return uiText('开单未获确认。请核对班表、项目、房间与占用情况。','Start not confirmed. Check schedules, service, resources and occupancy.');
    if(staffTimerRequest?.status==='pending'&&staffTimerRequest.createdAt?.toMillis()<=Date.now()-90000)return uiText('请求已过期，可以重新提交。','The request expired. You can submit again.');
    if(staffTimerRequest?.status==='pending')return uiText('已提交，等待在线店长工作台核实。','Submitted. Waiting for the manager dashboard to confirm.');
    return '';
  }
  async function openStaffTimerSettings() {
    if(!canEditTimer())return;
    const store=activeStoreCode, session=sessionVersion;
    const escaped=(zh,en)=>escapeHTML(uiText(zh,en));
    presentBusinessSettings(uiText('员工端权限','Staff permissions'),`<div class="account-panel premium-staff-policy">
      <fieldset><legend>${escaped('员工首页显示与开单','Staff home visibility and starting services')}</legend>
      ${[
        ['own-read','仅看自己 · 只读','Own timers · view only'],
        ['all-read','查看所有 · 只读','All timers · view only'],
        ['all-self-start','查看所有 · 仅自己可开单','All timers · start own service only']
      ].map(([mode,zh,en])=>`<label><input type="radio" name="staffTimerMode" value="${mode}" disabled> ${escaped(zh,en)}</label>`).join('')}
      </fieldset><fieldset><legend>${escaped('员工预约权限','Staff booking permissions')}</legend>
      ${[
        ['own-read','仅看自己的预约 · 只读','Own appointments · view only'],
        ['all-read','查看全店日历和月历 · 只读','Store day and month calendars · view only'],
        ['all-self-book','查看全店预约 · 可为自己新增预约','Store appointments · add own appointments']
      ].map(([mode,zh,en])=>`<label><input type="radio" name="staffBookingMode" value="${mode}" disabled> ${escaped(zh,en)}</label>`).join('')}
      </fieldset><p>${escaped('员工自助开单由在线的店长工作台核实，并同步到门店看板。','Staff starts are confirmed by an online manager dashboard and synced to the store board.')}</p>
      <p id="staffTimerSaveStatus" role="status"></p><button type="button" id="staffTimerSave" class="btn-primary" disabled>${escaped('保存','Save')}</button></div>`);
    const button=el('staffTimerSave'), status=el('staffTimerSaveStatus');
    const inputs=[...button.closest('.account-panel').querySelectorAll('input')];
    try {
      const snapshot=await getDocFromServer(timerPolicyRef(store));
      if(session!==sessionVersion||!button.isConnected)return;
      const mode=snapshot.data()?.mode || 'own-read';
      for(const input of inputs){input.disabled=false;input.checked=input.value===(input.name==='staffBookingMode'?(snapshot.data()?.bookingMode||'own-read'):mode);}
      button.disabled=false;
      button.onclick=async()=>{
        if(session!==sessionVersion||!canEditTimer())return;
        const selected=inputs.find(input=>input.name==='staffTimerMode'&&input.checked)?.value;
        const bookings=inputs.find(input=>input.name==='staffBookingMode'&&input.checked)?.value;
        if(!staffTimerModes.includes(selected)||!staffBookingModes.includes(bookings))return;
        button.disabled=true;
        try{
          await setDoc(timerPolicyRef(store),{mode:selected,bookingMode:bookings,updatedAt:serverTimestamp()});
          ownerBoardKey='';
          status.textContent=uiText('已保存','Saved');
          void updateOwnerStaffTimers();
        }catch{status.textContent=uiText('保存失败，请确认云端权限。','Save failed. Check cloud permissions.');}
        finally{if(button.isConnected)button.disabled=false;}
      };
    }catch{if(status.isConnected)status.textContent=uiText('计时权限配置暂不可用。','Timer access configuration is unavailable.');}
  }
  function observeOwnerStaffTimers(store,session) {
    timerPolicyStop=onSnapshot(timerPolicyRef(store),{includeMetadataChanges:true},snapshot=>{
      if(session!==sessionVersion)return;
      ownerTimerPolicy=snapshot.metadata.fromCache?'own-read':snapshot.data()?.mode || 'own-read';
      const appointmentMode=snapshot.metadata.fromCache?null:snapshot.data()?.bookingMode;
      ownerBookingMode=staffBookingModes.includes(appointmentMode)?appointmentMode:'own-read';
      bookingBoardKey='';
      ownerBookingStop?.();ownerBookingStop=null;ownerBookings=[];
      if(ownerBookingMode==='all-self-book'){
        const pending=query(collection(db,'businesses',store,'staffBookingRequests'),where('status','==','pending'));
        ownerBookingStop=onSnapshot(pending,{includeMetadataChanges:true},snap=>{
          if(session!==sessionVersion||ownerBookingMode!=='all-self-book')return;
          ownerBookings=snap.metadata.fromCache?[]:snap.docs;
          void updateOwnerStaffTimers();
        },()=>{ownerBookings=[];});
      }
      clearInterval(ownerTimerWorker);
      ownerTimerWorker=null;
      timerRequestStop?.();timerRequestStop=null;ownerPendingTimers=[];
      if(ownerTimerPolicy==='all-self-start'){
        const pending=query(collection(db,'businesses',store,'staffTimerRequests'),where('status','==','pending'));
        timerRequestStop=onSnapshot(pending,{includeMetadataChanges:true},requests=>{
          if(session!==sessionVersion || ownerTimerPolicy!=='all-self-start')return;
          ownerPendingTimers=requests.metadata.fromCache?[]:requests.docs;
          void updateOwnerStaffTimers();
        },()=>{ownerPendingTimers=[];});
      }
      if(ownerTimerPolicy!=='own-read'||ownerBookingMode!=='own-read'){
        void updateOwnerStaffTimers();
        ownerTimerWorker=setInterval(updateOwnerStaffTimers,3500);
      }
    },()=>{if(session===sessionVersion){clearInterval(ownerTimerWorker);ownerTimerPolicy=ownerBookingMode='own-read';ownerBookingStop?.();ownerBookings=[];}});
  }
  async function updateOwnerStaffTimers() {
    if(ownerRequestBusy||!canEditTimer()||cloudDirty||savePendingCount||confirmedStartBusy)return;
    ownerRequestBusy=true;
    const session=sessionVersion, store=activeStoreCode, ledger=cloudDocRef;
    try {
      await publishStaffBookings(store,session,ledger).catch(error=>console.warn('Staff appointment board sync:',error?.code || error?.message));
      const booking=session===sessionVersion&&ownerBookingMode==='all-self-book'
        ? ownerBookings.find(item=>item.data().createdAt?.toMillis()>Date.now()-90000) : null;
      const policy=ownerTimerPolicy;
      if(booking){
        await processStaffBooking(booking,store,session).catch(error=>console.warn('Staff appointment request:',error?.code || error?.message));
        if(!canEditTimer()||cloudDirty||savePendingCount)return;
      }
      if(session!==sessionVersion||!['all-read','all-self-start'].includes(policy))return;
      const revision=ledgerRevision;
      const key=store+':'+revision+':'+policy;
      if(ownerBoardKey!==key){
        const employees=state.employees.filter(employeeProvider).map(({id,name})=>({id,name}));
        const timers=state.timers.map(({staffId,serviceName,startTime,endTime,earlyEndedAt})=>
          ({staffId,serviceName,startTime,endTime,ended:Boolean(earlyEndedAt)}));
        const services=policy==='all-self-start'?state.services.map(({id,name})=>({id,name})):[];
        const wrote=await runTransaction(db,async tx=>{
          const root=await tx.get(ledger), current=await tx.get(timerPolicyRef(store));
          if(session!==sessionVersion||cloudDirty||savePendingCount||confirmedStartBusy||
             root.data()?.ledgerRevision!==revision||current.data()?.mode!==policy)return false;
          tx.set(timerBoardRef(store),{revision,employees,timers,services});
          return true;
        });
        if(wrote&&session===sessionVersion)ownerBoardKey=key;
      }
      if(policy!=='all-self-start'||session!==sessionVersion)return;
      const pending=ownerPendingTimers.find(snapshot=>snapshot.data().createdAt?.toMillis()>Date.now()-90000);
      if(pending&&session===sessionVersion)await processStaffTimer(pending,store,session);
    }catch(error){if(error?.code!=='permission-denied')console.warn('Staff timer access:',error?.code || error?.message);}
    finally{ownerRequestBusy=false;}
  }
  async function processStaffTimer(snapshot,store,session) {
    const request=snapshot.data(), revision=ledgerRevision;
    if(!canEditTimer()||cloudDirty||savePendingCount||confirmedStartBusy||state.paymentPending||squareBusy||!currentPlanForStaffTimer())return;
    const now=Date.now(), employee=state.employees.find(row=>row.id===request.employeeId);
    const service=state.services.find(row=>row.id===request.serviceId);
    const mins=Number(service?.duration || 60), group=crypto.randomUUID();
    const allocation=employeeProvider(employee)&&service&&Number.isFinite(mins)&&mins>0&&mins<=1440&&
      staffAvailable(employee)&&dutyInfo(employee,todayStr(),storeHour(),mins).status==='空闲'
      ?resAllocate({serviceId:service.id,start:now,end:now+mins*60000,group}) : null;
    const verify=async(tx,root)=>{
      const current=await tx.get(snapshot.ref);
      const policy=await tx.get(timerPolicyRef(store));
      const portal=await tx.get(doc(db,'store_codes',store,'email_portals',request.email));
      const row=current.data(), identity=portal.data();
      if(session!==sessionVersion||!row||row.status!=='pending'||row.uid!==request.uid||
         row.createdAt?.toMillis()!==request.createdAt?.toMillis()||!row.createdAt||
         row.createdAt.toMillis()<Date.now()-90000||policy.data()?.mode!=='all-self-start'||row.createdAt.toMillis()<(policy.data().updatedAt?.toMillis()||0)||
         !identity||identity.uid!==request.uid||identity.employeeId!==request.employeeId||
         identity.portalDisabled===true||root?.ledgerRevision!==revision)throw Error('staff-request-changed');
    };
    if(!allocation||allocation.error||!timerExpansionAllowed(state.timers,[{id:group,after:{id:group,endTime:now+mins*60000}}],now,currentMerchantPlan())){
      await runTransaction(db,async tx=>{
        const latest=await tx.get(cloudDocRef);
        await verify(tx,latest.data());
        tx.update(snapshot.ref,{status:'rejected',finishedAt:serverTimestamp()});
      });
      return;
    }
    await confirmedStart(()=>{
      const timer={id:'tm_'+group,staffId:employee.id,staffName:employee.name,serviceId:service.id,
        serviceName:service.name,price:Number(service.price||0),extraCharge:0,extraNote:'',durationMins:mins,
        startTime:now,endTime:now+mins*60000,status:'running',resourcePlan:allocation.plan,resourceGroup:group,
        appointmentId:null,requestedStaffId:'',bellPlayed:false,checked:false};
      state.timers.push(timer);trackTimer(timer);
      const dispatch=control();dispatch.override=null;dispatch.skipped=[];
    },'staff-start',null,{verify,ref:snapshot.ref});
  }
  function currentPlanForStaffTimer() {
    if(planState && Date.now()-planState.checkedAt<PLAN_CACHE_MS)return true;
    void refreshPlanAccess().catch(()=>{});
    return false;
  }

  async function startStaffPortal(user){
    const phone=staffEmailKey(user.email), version=sessionVersion;
    if(!phone||!user.emailVerified){try{if(phone)await sendEmailVerification(user);}catch(e){console.error(e);}await signOut(auth);showLogin();switchLoginTab('staff');notice('请验证邮箱后重新登录（检查收件箱或垃圾邮件）','Verify your email, then sign in again. Check inbox or spam.');return;}
    const code=sessionStorage.getItem('posStaffStore')||localStorage.getItem('posStaffStore');
    if(!code||!/^[A-Za-z0-9_-]{3,32}$/.test(code)){await signOut(auth);notice('请输入门店代码后重新登录','Enter your store code and sign in again');return;}
    const ref=doc(db,'store_codes',code,'email_portals',phone);
    try{
      const snap=await getDocFromServer(ref); if(version!==sessionVersion)return;
      if(!snap.exists()||snap.data().portalDisabled===true)throw Error('staff-not-authorized');
      if(!snap.data().uid)await runTransaction(db,async tx=>{const d=await tx.get(ref);if(!d.exists()||d.data().portalDisabled===true)throw Error('Not authorized');if(!d.data().uid)tx.update(ref,{uid:user.uid});else if(d.data().uid!==user.uid)throw Error('Not authorized');});
      if(version!==sessionVersion)return;
      staffPayrollStore = code;
      localeScope=accountLocaleKey('staff',code,user.uid); setInterfaceLanguage(personalLocale()||loginLang,false);
      document.getElementById('loginScreen').hidden=true; document.getElementById('appContainer').hidden=true; document.getElementById('staffPortalContainer').hidden=false;
      renderStaffPortal();
      unsubscribeCloud=onSnapshot(ref,{includeMetadataChanges:true},snap=>{
        if(version!==sessionVersion)return;
        if(snap.metadata.fromCache){
          staffView=null;
          renderStaffPortal();
          return;
        }
        const data=snap.data();
        if(!snap.exists()||data.portalDisabled===true||data.uid!==user.uid){
          void logoutStaffPortal();
          return;
        }
        if(loggedInStaffId && loggedInStaffId!==data.employeeId){
          void logoutStaffPortal();
          return;
        }
        staffView=data;
        loggedInStaffId=data.employeeId;
        guardianStartStaffWatch(code,user.uid);
        guardianRenderStaffButton();
        if(!timerPolicyStop)observeStaffTimers(code,user,version);
        renderStaffPortal();
        if(staffPage==='payroll'&&!staffPayrollStop) subscribeStaffPayslips();
      },error=>{
        if(version!==sessionVersion)return;
        staffView=null;
        renderStaffPortal();
        if(error.code==='permission-denied') void logoutStaffPortal();
      });
    }catch(e){if(version!==sessionVersion)return;await signOut(auth);showLogin();notice('门店或员工账号未授权，请联系店长','Store or staff account not authorized. Contact your manager.');}
  }
  function renderStaffPortal(){
    if(!staffView){closeStaffPayslips();closePersonalLedger();}
    staffWorkspace ||= createStaffWorkspace(el('staffPortalBody'),{
      text:uiText,today:todayStr,locale:()=>activeLocale,
      clock:value=>value ? regionalClock(value,zone(),displayRegion(),activeLocale==='en') : '—',
      money:value=>displayMoney(value||0),
      appointmentStatus:value=>systemStatus(value||'已预约',activeLocale),
      payrollStatus:payrollStatusLabel,
      logout:logoutStaffPortal,ledger:openPersonalLedger,
      language:()=>setInterfaceLanguage(activeLocale==='en'?'zh':'en'),
      sign:signOwnPayroll, startOwnTimer:submitStaffTimer, addOwnBooking:submitStaffBooking,
      navigate:page=>{
        staffPage=page;
        if(page==='payroll')subscribeStaffPayslips();
        else closeStaffPayslips();
        renderStaffPortal();
      }
    });
    staffWorkspace.update(staffView ? {...staffView,payslips:staffPayrollRows,payNotice:staffPayNotice,bookingMode,bookingBoard,bookingRequest, timerMode:staffTimerMode,teamBoard:staffTimerMode==='own-read'?null:staffTimerBoard,timerNotice:staffTimerNotice(),timerPending:staffTimerRequest?.status==='pending' && staffTimerRequest.createdAt?.toMillis()>Date.now()-90000} : null);
  }
  async function logoutStaffPortal(){await signOut(auth);showLogin(uiText("已退出员工工作台","Signed out of staff portal"));}
  setInterval(()=>staffWorkspace?.tick(),1000);

  async function registerBusiness(event) {
    event.preventDefault(); if(!auth || auth.currentUser) return;
    const button=event.target.querySelector('button'); button.disabled=true;
    try { sessionStorage.setItem('posLoginMode','owner'); await setPersistence(auth,browserSessionPersistence);
      await createUserWithEmailAndPassword(auth,loginEl('registerEmail').value.trim(),loginEl('registerPassword').value);
      loginEl('registerPassword').value='';
    } catch(e) { authNotice(e); } finally { button.disabled=false; }
  }
  async function login(event) {
    event.preventDefault();
    if (!auth) return;
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const button = document.getElementById('loginSubmitBtn');
    const errorBox = document.getElementById('loginError');
    button.disabled = true;
    button.textContent = L('登录中…','Signing in…');
    errorBox.textContent = '';
    try {
      const remember=!!document.getElementById('ownerRemember')?.checked;
      await setPersistence(auth,remember?browserLocalPersistence:browserSessionPersistence);
      sessionStorage.setItem('posLoginMode','owner');
      if(remember)localStorage.setItem('posLoginMode','owner');else localStorage.removeItem('posLoginMode');
      await signInWithEmailAndPassword(auth, email, password);
      document.getElementById('loginPassword').value = '';
    } catch (error) {
      authNotice(error);
    } finally {
      button.disabled = false;
      button.textContent = L('安全登录','Secure sign in');
    }
  }

  async function logout() {
    if (!auth) return;
    try {
      setDashboardLocked(true);
      await Promise.race([saveQueue.then(() => true), new Promise(r => setTimeout(() => r(false), 5000))]);
      await signOut(auth);
      sessionStorage.removeItem('posLoginMode');localStorage.removeItem('posLoginMode');
      clearSessionData();
      showLogin('已退出登录 / Signed out');
      location.reload();
    } catch (error) {
      alert('Sign-out failed.');
      setDashboardLocked(false);
    }
  }

  async function resetPassword() {
    if (!auth) return;
    const email = document.getElementById('loginEmail').value.trim();
    const errorBox = document.getElementById('loginError');
    if (!email) { notice('请先输入邮箱','Enter your email first'); return; }
    try {
      await sendPasswordResetEmail(auth, email);
      notice('重置邮件已发送','Reset email sent.');
    } catch (error) {
      authNotice(error);
    }
  }

  function dashboardLayoutKey() {
    return currentUser && currentUser.uid === ADMIN_UID
      ? `posDashboardLayout:${activeStoreCode}:${currentUser.uid}`
      : null;
  }

  function applyDashboardLayout(value) {
    const wide = value === 'wide';
    el('appContainer').dataset.layout = wide ? 'wide' : 'vertical';
    el('dashboardTools').classList.remove('tools-open');
    el('wideToolsButton').setAttribute('aria-expanded', 'false');
    setWidePage('overview');
    renderWideOverview();
  }

  function toggleDashboardTools() {
    const open = el('dashboardTools').classList.toggle('tools-open');
    el('wideToolsButton').setAttribute('aria-expanded', String(open));
  }

  function setWidePage(page) {
    const dashboard = el('appContainer');
    if (page!=='appointments' && !el('apEditor').hidden) apCloseEditor();
    dashboard.dataset.page = page;
    const dispatchView = el('dispatchView');
    const dispatchSlot = el(page === 'overview' ? 'overviewDispatchSlot' : 'dispatchBoardSlot');
    if (dispatchView.parentElement !== dispatchSlot) dispatchSlot.append(dispatchView);
    if (page === 'overview') showDispatchBoard();
    for (const panel of dashboard.querySelectorAll('[data-wide-page]')) {
      panel.toggleAttribute('data-wide-inactive', !panel.dataset.widePage.split(' ').includes(page));
    }
    for (const button of dashboard.querySelectorAll('[data-nav-page]')) {
      if (button.dataset.navPage === (page === 'payroll' ? 'reports' : page)) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    renderWidePageTitle();
  }

  function renderWidePageTitle() {
    const selected = el('appContainer').querySelector('[data-nav-page][aria-current="page"] span');
    if (selected) el('widePageTitle').textContent = uiText(selected.dataset.uiZh, selected.dataset.uiEn);
  }

  function dashboardNavigate(page) {
    if (state.role !== 'boss') return;
    if (page==='guardian' && !requireMerchantPlan('premium')) return;
    if (page==='dispatch' && !requireMerchantPlan('business')) return;
    if (page === 'appointments') openAppointmentModal();
    else {
      if (page === 'dispatch') showDispatchBoard();
      setWidePage(page);
      if(page==='guardian') guardianOpenCenter();
    }
    el('appContainer').scrollIntoView({block: 'start', behavior: 'instant'});
  }
  Object.assign(window, {dashboardNavigate, toggleDashboardTools});

  function renderWideBrand() {
    const name = String(state.businessProfile?.name || '').trim() || uiText('门店工作台','Store workspace');
    for (const id of ['wideBrandName', 'wideStoreName']) {
      if (el(id).textContent !== name) el(id).textContent = name;
    }
    const logo = el('wideBrandLogo');
    const url = safeHttps(state.storeBrand?.logo) ? state.storeBrand.logo : '';
    if (url === (logo.getAttribute('src') || '')) return;
    logo.hidden = true;
    el('wideBrandFallback').hidden = false;
    logo.onload = () => {
      logo.hidden = false;
      el('wideBrandFallback').hidden = true;
    };
    logo.onerror = () => {
      logo.hidden = true;
      el('wideBrandFallback').hidden = false;
    };
    if (url) logo.setAttribute('src', url);
    else logo.removeAttribute('src');
  }

  function renderWideOverview() {
    if (state.role !== 'boss') return;
    const today = todayStr();
    const revenue = computeRevenueBreakdown(
      state.orders.filter(order => order.date === today),
      state.serviceFees.filter(fee => fee.date === today)
    );
    renderWideBrand();
    el('wideBusinessDate').dateTime = today;
    el('wideBusinessDate').textContent = today;
    el('wideRevenue').textContent = displayMoney(revenue.countedTotal);
    renderWidePageTitle();
  }

  function initializeDashboard() {
    const key = dashboardLayoutKey();
    applyDashboardLayout(key ? localStorage.getItem(key) : 'vertical');
    let savedTimerColumns;
    try {
      const columnsKey = timerBoardColumnsKey();
      if (columnsKey) savedTimerColumns = localStorage.getItem(columnsKey);
    } catch { /* Keep the default if storage is unavailable. */ }
    applyTimerBoardColumns(savedTimerColumns);
    const today = todayStr();
    ['entryDate', 'statDate', 'statStart', 'statEnd', 'apptDate', 'leaveDate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = today;
    });
    setTipType(state.tipType || '银行卡小费');
    applyAppearance();
    applyRoleVisibility();
    setDashboardLocked(false);
    renderAll();
  }

  function escapeHTML(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const I18N = {
    zh: {
      appTitle: '💆 门店收银与技师提成系统',
      entryDate: '📅 记账日期：',
      curTech: '👤 当前技师：',
      timerBoardTitle: '⏱️ 服务计时看板（支持任意分钟加钟 & 任意加钱 & 多选合并结账）',
      tipEntryTitle: '💵 小费录入（卡 / Venmo / 现金）',
      sfEntryTitle: '🛎️ 每日收入 - 服务费 / 礼卡 / 优惠券销售',
      orderEntryTitle: '📋 录入订单（点项目结账 / 点时间开钟）'
    },
    en: {
      appTitle: '💆 Spa POS & Commission System',
      entryDate: '📅 Date:',
      curTech: '👤 Therapist:',
      timerBoardTitle: '⏱️ Active Timers (Custom Extend / Extra Charge / Multi-Merge)',
      tipEntryTitle: '💵 Tip Entry (Card / Venmo / Cash)',
      sfEntryTitle: '🛎️ Daily Service Fee / Gift Card Sale',
      orderEntryTitle: '📋 Order Entry (Click Service to Pay / Time to Start)'
    }
  };

  function toggleLang(){setInterfaceLanguage(state.lang==='zh'?'en':'zh');}
  function setInterfaceLanguage(value,persist=true) {
    const locale=previewChoice(value); activeLocale=locale;
    if(persist&&localeScope)writeAccountLocale(localStorage,localeScope,locale);
    state.lang=locale==='zh'?'zh':'en';
    const refresh=()=>{if(activeLocale!==locale)return;refreshCloudBadgeLocale();applyAppearance();if(!document.getElementById('appContainer').hidden)renderAll();else if(!document.getElementById('staffPortalContainer').hidden)renderStaffPortal();localizeUI();};
    loadPreview(locale).then(refresh);refresh();
  }
  function setLoginLocale(value){loginLang=previewChoice(value);localStorage.setItem('posLoginLang',loginLang);activeLocale=loginLang;loadPreview(loginLang).then(()=>{if(!currentUser)paintLogin();});paintLogin();}
  function applyAppearance() {
    document.body.className = [state.scale, state.eyeCare ? 'eye-care' : '', state.touchMode ? 'touch-mode' : ''].filter(Boolean).join(' ');
    document.getElementById('scaleSelect').value = state.scale || '';
    document.getElementById('soundToggleBtn').textContent = state.soundEnabled ? uiText('🔔 铃声:开','🔔 Sound: On') : uiText('🔕 铃声:关','🔕 Sound: Off');
    document.getElementById('touchBtn').classList.toggle('active-pill', !!state.touchMode);
    const dict = I18N[state.lang] || I18N.zh;
    document.getElementById('appTitle').textContent = activeLocale==='zh'?dict.appTitle:previewText(dict.appTitle,activeLocale);
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.getAttribute('data-i18n');
      if (dict[k]) el.textContent = activeLocale==='zh'?dict[k]:previewText(dict[k],activeLocale);
    });
  }
  function toggleSound() { state.soundEnabled = !state.soundEnabled; saveState(); applyAppearance(); }
  function toggleTouch() { state.touchMode = !state.touchMode; saveState(); applyAppearance(); }
  function toggleTheme() { state.eyeCare = !state.eyeCare; saveState(); applyAppearance(); }
  function changeScale(v) { state.scale = v; saveState(); applyAppearance(); }

  function playBell() {
    if (!state.soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.5);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.14);
        osc.stop(ctx.currentTime + i * 0.14 + 0.52);
      });
    } catch (e) {}
  }

  function applyRoleVisibility() {
    const isAdmin = currentUser?.uid === ADMIN_UID;
    state.role = isAdmin ? 'boss' : null;
    document.getElementById('roleBadge').textContent = isAdmin ? uiText('👑 店长','👑 Administrator') : uiText('🔒 未授权','🔒 Unauthorized');
    document.querySelectorAll('.boss-only').forEach(el => { el.style.display = isAdmin ? '' : 'none'; });
    document.querySelectorAll('.non-therapist').forEach(el => { el.style.display = isAdmin ? '' : 'none'; });
  }

  /* =========================================================
     第1项：点击当前技师名字 & 技师业绩表里的技师名字跳转并打开详情弹窗
  ========================================================= */
  function selectAndFocusStaff(staffId, openPopup = false) {
    if (!staffId) return;
    state.selectedStaffId = staffId;
    reportStaffFilter = staffId;
    saveState();
    renderAll();

    goWorkflowPanel('detailSection');

    if (openPopup) openStaffDetailModal(staffId);
  }

  function openStaffDetailModal(staffId) {
    const emp = state.employees.find(e => e.id === staffId);
    if (!emp) return alert(uiText("请先选择技师","Select a therapist first."));

    if (staffDetailPeriod?.staffId!==staffId) {
      const date = el('statDate').value || todayStr(), mode = state.period;
      staffDetailPeriod = {staffId,mode,date,from:el('statStart').value || date,to:el('statEnd').value || date};
      if (!reportDateRange(mode,date,staffDetailPeriod.from,staffDetailPeriod.to)) {
        staffDetailPeriod = {staffId,mode:'day',date,from:date,to:date};
      }
    }
    const {mode,date,from,to} = staffDetailPeriod;
    const [start,end] = reportDateRange(mode,date,from,to);
    const periodOrders = state.orders.filter(o => o.staffId === emp.id && o.date>=start && o.date<=end);
    const periodTips = state.tips.filter(t => t.staffId === emp.id && t.date>=start && t.date<=end);

    const rev = periodOrders.reduce((s, o) => s + Number(o.price || 0), 0);
    const comm = periodOrders.reduce((s, o) => s + Number(o.commission || 0), 0);
    const cardTip = periodTips.filter(t => t.type === '银行卡小费').reduce((s, t) => s + Number(t.amount || 0), 0);
    const venmoTip = periodTips.filter(t => t.type === 'Venmo小费').reduce((s, t) => s + Number(t.amount || 0), 0);
    const cashTip = periodTips.filter(t => t.type === '现金小费').reduce((s, t) => s + Number(t.amount || 0), 0);
    const netPay = Number(emp.base || 0) + comm + cardTip + venmoTip + cashTip - Number(emp.tax || 0);

    document.getElementById('staffDetailTitle').textContent = `👩‍⚕️ ${emp.name} (${emp.role}) — ${uiText('业绩详情','Performance details')}`;
    document.getElementById('staffDetailContent').innerHTML = `
      ${v41Filter()}
      <p>${escapeHTML(start)} – ${escapeHTML(end)}</p>
      <div class="stat-grid">
        <div class="stat-box"><div class="stat-label">${uiText('完成单数','Completed services')}</div><div class="stat-val">${periodOrders.length} ${(activeLocale==='zh'||activeLocale==='zh-TW'?'单':'')}</div></div>
        <div class="stat-box"><div class="stat-label">${uiText('营业额','Revenue')}</div><div class="stat-val">$${rev.toFixed(2)}</div></div>
        <div class="stat-box"><div class="stat-label"><span data-ui-key=9>项目提成</span></div><div class="stat-val">$${comm.toFixed(2)}</div></div>
        <div class="stat-box"><div class="stat-label">${uiText('小费合计','Total tips')}</div><div class="stat-val">$${(cardTip + venmoTip + cashTip).toFixed(2)}</div></div>
        <div class="stat-box"><div class="stat-label">${uiText('预计实发','Estimated net pay')}</div><div class="stat-val" style="color:var(--success);">$${netPay.toFixed(2)}</div></div>
      </div>
      <h4>🧾 ${uiText('本周期服务项目明细','Services this period')}</h4>
      <div class="report-detail-table"><table>
        <thead><tr><th><span data-ui-key=10>日期</span></th><th><span data-ui-key=11>项目</span></th><th><span data-ui-key=12>实收</span></th><th><span data-ui-key=13>提成</span></th><th>${uiText('方式','Method')}</th><th>${uiText('服务时间 / 结账时间','Service time / Checkout time')}</th></tr></thead>
        <tbody>
          ${periodOrders.map(o => `<tr><td>${escapeHTML(o.date)}</td><td>${escapeHTML(o.serviceName)}</td><td>$${Number(o.price).toFixed(2)}</td><td>$${Number(o.commission).toFixed(2)}</td><td>${escapeHTML(uiTerm(o.payMethod))}</td><td>${o.serviceStart?escapeHTML(displayStoreTime(o.serviceStart)):"—"} – ${o.serviceEnd?escapeHTML(displayStoreTime(o.serviceEnd)):"—"}<br>${o.checkoutAt?escapeHTML(displayStoreTime(o.checkoutAt)):"—"}</td></tr>`).join('') || `<tr><td colspan="6">${uiText('暂无项目记录','No service records')}</td></tr>`}
        </tbody>
      </table></div>
      <h4 style="margin-top:12px;">💵 ${uiText('本周期小费明细','Tips this period')}</h4>
      <div class="report-detail-table"><table>
        <thead><tr><th><span data-ui-key=14>日期</span></th><th><span data-ui-key=15>类型</span></th><th><span data-ui-key=16>金额</span></th><th><span data-ui-key=17>备注</span></th></tr></thead>
        <tbody>
          ${periodTips.map(t => `<tr><td>${escapeHTML(t.date)}</td><td>${escapeHTML(uiTerm(t.type))}</td><td>$${Number(t.amount).toFixed(2)}</td><td>${escapeHTML(t.note || '')}</td></tr>`).join('') || `<tr><td colspan="4">${uiText('暂无小费记录','No tip records')}</td></tr>`}
        </tbody>
      </table></div>
    `;
    document.getElementById('staffDetailContent').insertAdjacentHTML('beforeend',v4Detail(emp));document.getElementById('staffDetailModal').classList.add('open');
  }

  /* =========================================================
     第2项 & 第3项：计时任意加钟、任意加钱随结账一起结、合并结账
  ========================================================= */
  let pendingResourceStart = null;
  let returnToOverviewAfterStart = false;

  function finishDispatchStart() {
    const returnToOverview = returnToOverviewAfterStart;
    returnToOverviewAfterStart = false;
    if (returnToOverview) dashboardNavigate('overview');
    else goWorkflowPanel('dispatchPanel');
  }
  function goWorkflowPanel(id) {
    const panel = el(id);
    if (!panel) return;
    const page = panel.closest('[data-wide-page]')?.dataset.widePage.split(' ')[0];
    if (page) setWidePage(page);
    if (id === 'dispatchPanel') showDispatchBoard();
    panel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  }
  function cancelResourceStart(){pendingResourceStart=null;renderResources();goWorkflowPanel("orderEntryPanel");}
  function chooseResourceStart(id){
    const p=pendingResourceStart;if(!p)return;
    const a=p.appointmentId?state.appointments.find(x=>x.id===p.appointmentId):null;
    if(p.appointmentId&&(!a||a.status!=='已预约')){cancelResourceStart();return alert(uiText("预约状态已变化","Appointment status has changed."));}
    if(isComboPick(p)){const r=resources().find(x=>x.id===id);if(r?.type==='chair')p.chair=id;else if(r?.type==='bed')p.bed=id;renderResources();return;}
    startServiceTimer(p.serviceId,p.staffId,a,id,p.group);
  }
  Object.assign(window,{cancelResourceStart,chooseResourceStart});
  function isComboPick(p){const srv=state.services.find(x=>x.id===p.serviceId),a=state.appointments.find(x=>x.id===p.appointmentId);return resRule(srv)==='combo'&&(a?apDuration(a):srv.duration)>resFirst(srv);}
  function comboMode(mode){const p=pendingResourceStart;if(!p)return;p.mode=mode;p.chair='';p.bed='';renderResources();}
  function comboConfirm(auto=false){const p=pendingResourceStart;if(!p||!isComboPick(p))return;const a=state.appointments.find(x=>x.id===p.appointmentId);if(p.appointmentId&&(!a||a.status!=='已预约')){cancelResourceStart();return alert(uiText("预约状态已变化","Appointment status has changed."));}if(!auto&&((p.mode!=='bed'&&!p.chair)||(p.mode!=='chair'&&!p.bed)))return alert(uiText("请选择完整设备","Select all required equipment."));startServiceTimer(p.serviceId,p.staffId,a,auto?'':(p.mode==='bed'?p.bed:p.chair),p.group,{mode:p.mode||'split',bed:auto?'':p.bed});}
  Object.assign(window,{comboMode,comboConfirm});
  const syncMetrics={refreshMs:null,operations:[]};
  function logCritical(kind,status,started,error){
    syncMetrics.operations.unshift({kind,status,ms:Math.round(performance.now()-started),at:new Date().toISOString(),error:error?.code||error?.message||null});
    syncMetrics.operations.length=Math.min(20,syncMetrics.operations.length);
  }
  let confirmedStartBusy=false;
  // V2.2: expire unsubmitted starts; never claim an in-flight commit failed.
  const START_CONFIRM_MS=10000;
  let activeStartGuard=null;
  async function confirmedStart(mutate,kind="start",cancelId=null,staffRequest=null){
    const started=performance.now();
    const transfer = kind==='transfer';
    if(!navigator.onLine){if(!staffRequest)alert(uiText("网络已断开，未提交开钟。恢复网络后请重新开钟。","Offline. Start not submitted. Please retry after reconnecting."));return false;}
    if(confirmedStartBusy||cloudDirty||savePendingCount||!canEditTimer()){if(!staffRequest)alert(uiText("云端正在同步或核实上一笔开钟，请稍后重试","Wait for cloud synchronization or previous start verification"));return false;}
    confirmedStartBusy=true;const session=sessionVersion,target=cloudDocRef,original=state;
    let payload,base;
    try{base=syncClone(lastSyncedState);state=syncClone(original);mutate();payload=syncClone(getCloudPayload());}
    catch(e){if(!staffRequest)alert(e.message);return false;}
    finally{state=original;if(!payload)confirmedStartBusy=false;}
    const guard={kind,cancelId,staffRequest,operationId:crypto.randomUUID(),deadline:Date.now()+START_CONFIRM_MS,expired:false,commitAttempted:false,check(){if(this.expired||Date.now()>=this.deadline||!navigator.onLine||session!==sessionVersion){const e=Error('Start request expired');e.code='start-expired';throw e;}}};
    activeStartGuard=guard;
    if (transfer) setStartupLoading('正在保存按摩师与业绩归属…','Saving therapist and performance credit');
    else setStartupLoading(kind==='cancel'?'正在确认取消服务…':'正在确认云端占用…',kind==='cancel'?'Confirming cancellation':'Confirming staff and resource availability');
    setCloudBadge(transfer ? uiText('正在保存更换','Saving therapist change') : '正在确认开钟 / Confirming start','tag-blue');
    let timer,offlineHandler;
    const pending=publishLedger(target,payload,base,null,null,guard);
    const interrupted=new Promise(resolve=>{const expire=()=>{guard.expired=true;resolve({interrupted:true});};timer=setTimeout(expire,START_CONFIRM_MS);offlineHandler=expire;window.addEventListener('offline',expire,{once:true});});
    const settled=pending.then(()=>({ok:true}),error=>({error}));
    const finish=async result=>{
      if(activeStartGuard===guard){activeStartGuard=null;confirmedStartBusy=false;}
      if(session!==sessionVersion)return false;
      hideStartupLoading();
      logCritical(kind,result.ok?'confirmed':'failed',started,result.error);
      if (!staffRequest && result.error?.code==='plan-timer-limit') alert(uiText('另一个计时仍在进行。免费版可同时运行一个计时。','Another timer is running. Free supports one running timer.'));
      if(result.ok){mergeStateData({...payload,employeeSchema:1,operationalSchema:1,financialSchema:1,ledgerRevision});if(hotSync)hotSync.applied=hotSync.generation;}
      else {lastCloudSaveError=result.error;setCloudBadge(transfer ? uiText('更换未确认','Therapist change not confirmed') : '⚠️ 开钟未确认 / Start not confirmed','tag-amber');}
      flushHotSync();renderAll();
      if(navigator.onLine){remoteRefreshRequested=true;refreshCloudFromServer(session);}
      return !!result.ok;
    };
    const result=await Promise.race([settled,interrupted]);
    clearTimeout(timer);window.removeEventListener('offline',offlineHandler);
    if(result.interrupted){
      hideStartupLoading();
      if(staffRequest){settled.then(finish);return false;}
      if(!guard.commitAttempted){
        // Any delayed SDK transaction callback is now forbidden to write.
        activeStartGuard=null;confirmedStartBusy=false;
        if (transfer) {
          setCloudBadge(uiText('更换未提交','Therapist change not submitted'),'tag-amber');
          alert(uiText('网络中断或超时，更换未提交。','Connection lost or timed out. Therapist change was not submitted.'));
          return false;
        }
        setCloudBadge('⚠️ 开钟已取消，未提交 / Start expired, not submitted','tag-amber');
        alert(uiText("网络异常或确认超时，开钟未提交。恢复网络后请重新操作。","Start not submitted. Retry after reconnecting."));
        return false;
      }
      if (transfer) {
        setCloudBadge(uiText('正在核实按摩师更换','Verifying therapist change'),'tag-amber');
        alert(uiText('正在核实更换结果，请稍后查看最新看板。','Verifying the change. Check the board shortly.'));
        settled.then(async r=>{await finish(r);});
        return false;
      }
      setCloudBadge('⚠️ 正在核实开钟结果 / Verifying start result','tag-amber');
      alert(uiText("开钟结果尚未确认，请勿重复开钟。恢复网络后系统将核实原请求。","Start outcome unknown. Do not retry until verified."));
      settled.then(async r=>{await finish(r);if(session===sessionVersion)alert(r.ok?'原开钟请求已确认成功 / Original start confirmed':'原开钟请求未获确认，请核查云端看板 / Original start not confirmed; check cloud board');});
      return false;
    }
    if(result.error&&kind==='cancel'){
      const code=result.error.code;
      alert(code==='session-not-active'?'云端服务已不存在或已取消，请核对最新看板 / Session no longer exists or was cancelled. Check the latest board.':code==='payment-lock-conflict'?'有支付正在处理，暂时无法取消 / Payment in progress; cancellation blocked.':code==='session-conflict'?'云端服务编号或状态冲突，请核对后重试 / Session conflict; check the latest board.':'取消未获云端确认，请检查最新状态 / Cancellation not confirmed: '+(code||result.error.message));
    }
    else if(result.error && transfer) alert(uiText('更换未获云端确认，请核对最新看板后再试。','The change was not confirmed. Check the board before retrying.'));
    else if(result.error&&!staffRequest)alert(result.error.code==='occupancy-conflict'?'开钟失败：技师或设备已被其他设备占用。 / Staff or resource already occupied.':'云端未确认开钟，请检查最新状态后重试 / Start not confirmed: '+(result.error.code||result.error.message));
    return finish(result);
  }
  async function startServiceTimer(serviceId, overrideStaffId = null, appointment = null, selectedResource = null, pendingGroup = null, comboOptions = {}) {
    if(!navigator.onLine)return alert(uiText("网络已断开，请恢复网络后重新开钟","Offline. Reconnect before starting."));
    const targetStaff = overrideStaffId || state.selectedStaffId;
    if (!targetStaff) return alert(uiText("请先选择「当前技师」","Select the current therapist first"));
    const srv = state.services.find(s => s.id === serviceId);
    const emp = state.employees.find(e => e.id === targetStaff);
    if (!srv || !emp) return;

    if (!canEditTimer() || !staffAvailable(emp)) return alert(uiText("该员工正在服务或休息，或云端未连接","Therapist is busy or off duty, or cloud is disconnected."));
    if(appointment){const live=state.appointments.find(x=>x.id===appointment.id);if(!live||live.status!=='已预约'||live.date!==todayStr()||apCount(live)!==1||live.staffId!==targetStaff||live.serviceId!==serviceId||!v4Eligible(emp,{...live,time:storeHour()}))return alert(uiText("预约已变化或技师不可用","Appointment changed"));appointment=live;}
    const mins = appointment ? apDuration(appointment) : (srv.duration > 0 ? srv.duration : 60);
    const now = Date.now(); const group=pendingGroup||appointment?.groupId||appointment?.id||crypto.randomUUID();
    if (!timerExpansionAllowed(state.timers,[{id:'new',after:{id:'new',endTime:now+mins*60000}}],now,currentMerchantPlan())) {
      return openPlanDialog('business',false,uiText(
        'Business 支持同时运行多个计时。免费版的待结账项目不占计时名额。',
        'Run more than one timer on Business. On Free, sessions awaiting checkout do not use a slot.'));
    }
    const rule=resRule(srv);
    if(selectedResource===null && rule && rule!=='none'){
      pendingGroupStart=null;
      pendingResourceStart={serviceId,staffId:targetStaff,appointmentId:appointment?.id||null,group};
      if(appointment){apCloseEditor();showDispatchBoard();}
      const board=el('resourceBoard');board.closest('details').open=true;renderResources();goWorkflowPanel("resourcePanel");return;
    }
    const preferred=selectedResource!==null?selectedResource:(appointment?.resourcePreferred||'');
    const allocation=resAllocate({serviceId,start:now,end:now+mins*60000,group,exclude:appointment?[appointment.id]:[],preferred,comboMode:comboOptions.mode,preferredBed:comboOptions.bed});
    if(allocation.error){renderResources();return alert(allocation.error);}
    const ok=await confirmedStart(()=>{
    if(appointment){const a=state.appointments.find(x=>x.id===appointment.id);a.status='已开钟';a.arrivedAt??=now;a.actualStartAt=now;}
    state.timers.push({
      id: 'tm_' + now + '_' + Math.random().toString(36).slice(2, 6),
      staffId: emp.id,
      staffName: emp.name,
      serviceId: srv.id,
      serviceName: srv.name,
      price: Number(srv.price || 0),
      extraCharge: 0,
      extraNote: '',
      durationMins: mins,
      startTime: now,
      endTime: now + mins * 60000,
      status: 'running',
      resourcePlan:allocation.plan, resourceGroup:group, appointmentId:appointment?.id||null,
      requestedStaffId:appointment?.requestedStaffId || '',
      bellPlayed: false,
      checked: false
    });
    trackTimer(state.timers.at(-1)); const c=control(); c.override=null;c.skipped=[];
    });
    if(ok){pendingResourceStart=null;if(appointment){apCloseEditor();showDispatchBoard();}renderTimers();renderDispatch();renderResources();finishDispatchStart();}
  }

  function timerCredit(t) {
    return {id:t.creditStaffId || t.staffId,name:t.creditStaffName || t.staffName};
  }

  function canTakeOverTimer(employee,timer,now=Date.now()) {
    if (!staffAvailable(employee) || timer.earlyEndedAt || timer.endTime<=now) return false;
    const date = dayAt(now);
    const time = storeHour();
    const remaining = Math.ceil((timer.endTime-now)/60000);
    if (dutyInfo(employee,date,time,remaining).status!=='空闲') return false;
    return !state.appointments.some(appointment => appointment.status==='已预约'
      && apGenderSlots(appointment).some(slot => {
        if (slot.staffId!==employee.id) return false;
        const start = resEpoch(slot.date,slot.time);
        return start<timer.endTime && start+apDuration(slot)*60000>now;
      }));
  }

  function timerTransferReady(id) {
    if (!canEditTimer()) {
      alert(uiText('请等待付款或云端操作完成，并确认已连接云端。','Wait for payment or cloud activity to finish and check the connection.'));
      return false;
    }
    if (el('checkoutModal').classList.contains('open') && checkoutCart.some(item=>item.timerId===id)) {
      alert(uiText('请先关闭这笔服务的结账窗口。','Close checkout for this service first.'));
      return false;
    }
    return true;
  }

  function openTimerTransfer(timerId) {
    if (!timerTransferReady(timerId)) return;
    const timer = state.timers.find(t=>t.id===timerId);
    if (!timer) return;
    const prior = timerCredit(timer);
    const originalEnd = timer.endTime;
    const current = {id:timer.staffId,name:timer.staffName};
    const original = timer.staffTransferHistory?.[0]?.from || current;
    const available = state.employees.filter(employee=>canTakeOverTimer(employee,timer));
    const candidates = new Map([[current.id,current.name],...available.map(e=>[e.id,e.name])]);
    const h = escapeHTML, label = (zh,en)=>h(uiText(zh,en));
    const option = ([id,name])=>`<option value="${h(id)}">${h(name)}</option>`;
    showExtra(uiText('更换按摩师与业绩归属','Change therapist and performance credit'),`
      <div class="account-panel">
        <p><strong>${h(timer.serviceName)}</strong> · ${h(current.name)}</p>
        <label class="ps-field">${label('接手按摩师','Taking over')}
          <select id="transferTimerStaff">${[...candidates].map(option).join('')}</select>
        </label>
        <label class="ps-field">${label('业绩与提成归属','Performance and commission credit')}
          <select id="transferTimerCredit"></select>
        </label>
        <small>${label('业绩和提成归所选按摩师，小费仍在结账时按服务按摩师录入。',
          'The selected therapist receives performance and commission credit. Tips are entered for the serving therapist at checkout.')}</small>
        <div class="inline-inputs">
          <button type="button" onclick="closeModal('extraModal')">${label('关闭','Close')}</button>
          <button type="button" class="btn-primary" id="confirmTimerTransfer">${label('保存更换','Save change')}</button>
        </div>
      </div>`);
    const staffChoice = el('transferTimerStaff'), creditChoice = el('transferTimerCredit');
    let payees;
    function renderCreditChoices() {
      const previous = creditChoice.value || prior.id;
      payees = new Map([[prior.id,prior.name],[original.id,original.name],[current.id,current.name],
        [staffChoice.value,candidates.get(staffChoice.value)]]);
      creditChoice.innerHTML = [...payees].map(option).join('');
      creditChoice.value = payees.has(previous) ? previous : prior.id;
    }
    staffChoice.onchange = renderCreditChoices;
    renderCreditChoices();
    const save = el('confirmTimerTransfer');
    save.onclick = async () => {
      if (!timerTransferReady(timerId)) return;
      const live = state.timers.find(t=>t.id===timerId);
      if (!live || live.staffId!==current.id || !syncEqual(timerCredit(live),prior) || live.endTime!==originalEnd) {
        return alert(uiText('服务状态已变化，请重新打开。','The service changed. Reopen the dialog.'));
      }
      const staffId = staffChoice.value, creditId = creditChoice.value;
      if (!candidates.has(staffId) || !payees.has(creditId)) return;
      const next = state.employees.find(employee=>employee.id===staffId);
      if (staffId!==current.id && (!next || !canTakeOverTimer(next,live))) {
        return alert(uiText('该按摩师当前不可接手，请选择其他人。','This therapist is unavailable. Choose another therapist.'));
      }
      if (staffId===current.id && creditId===prior.id) return closeModal('extraModal');
      save.disabled = true;
      try {
        const ok = await confirmedStart(()=>{
          const target = state.timers.find(t=>t.id===timerId);
          applyTimerTransfer(target,{id:staffId,name:next?.name || current.name},{id:creditId,name:payees.get(creditId)},Date.now());
        },'transfer',timerId);
        if (ok && save.isConnected) closeModal('extraModal');
      } finally { save.disabled = false; }
    };
  }

  function applyTimerTransfer(timer,staff,credit,now) {
    if (staff.id!==timer.staffId) {
      timer.staffTransferHistory ??= [];
      timer.staffTransferHistory.push({from:{id:timer.staffId,name:timer.staffName},to:staff,at:now});
      timer.staffId = staff.id;
      timer.staffName = staff.name;
      timer.staffAssignedAt = now;
    }
    timer.creditStaffId = credit.id;
    timer.creditStaffName = credit.name;
    addAudit('更换按摩师／业绩归属',`${timer.serviceName} · ${staff.name} · ${credit.name}`);
  }

  function openChangeTimerService(timerId) {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    const t = state.timers.find(x => String(x.id) === String(timerId));
    if (!t) return alert(uiText("找不到这笔服务计时","Service timer not found."));
    if (t.earlyEndedAt) return alert(uiText("服务已提前结束，不能更改项目","This service ended early; the service cannot be changed."));
    if ((state.paymentPending?.cart || []).some(x => String(x.timerId) === String(timerId))) return alert(uiText("该服务正在处理付款，暂时不能更改项目","Payment is being processed; the service cannot be changed."));
    if (checkoutCart.some(x => String(x.timerId) === String(timerId))) return alert(uiText("该服务已加入结账页面，请先关闭结账页面再更改项目","Close checkout before changing this service."));

    const elapsed = Math.max(0, Math.floor((Date.now() - Number(t.startTime)) / 60000));
    const options = state.services.map(srv => {
      const selected = String(srv.id) === String(t.serviceId) ? 'selected' : '';
      return `<option value="${escapeHTML(srv.id)}" ${selected}>${escapeHTML(srv.name)} · ${Number(srv.duration || 60)}分钟 · $${Number(srv.price || 0).toFixed(2)}</option>`;
    }).join('');
    if (!options) return alert(uiText("请先在项目设置中添加服务项目","Add services in Service Settings first"));

    showExtra('更改服务项目 / Change Service', `
      <div style="display:grid;gap:12px">
        <div style="padding:12px;border:1px solid var(--border,#dbe3ee);border-radius:10px;background:var(--surface,#f8fafc)">
          <div style="font-size:12px;color:var(--muted)"><span data-ui-key=18>当前服务</span></div>
          <strong>${escapeHTML(t.serviceName)}</strong>
          <div style="font-size:13px;color:var(--muted)">$${Number(t.price || 0).toFixed(2)} · ${Number(t.durationMins || 0)}分钟</div>
          <div style="font-size:13px;margin-top:5px"><span data-ui-zh="已服务：" data-ui-en="Elapsed:">已服务：</span><strong>${elapsed}分钟</strong> · 开始时间：${escapeHTML(displayStoreTime(t.startTime))}</div>
        </div>
        <label style="display:grid;gap:6px;font-weight:700">选择新项目
          <select id="changeTimerServiceSelect" style="width:100%;min-height:42px" onchange="previewTimerServiceChange('${escapeHTML(t.id)}')">${options}</select>
        </label>
        <div id="changeTimerServicePreview" style="padding:12px;border:1px solid var(--border,#dbe3ee);border-radius:10px"></div>
        <label style="display:grid;gap:5px;font-size:13px">更改原因（可选）
          <input id="changeTimerServiceReason" maxlength="160" placeholder="例如：客人到店后更换项目" style="width:100%;box-sizing:border-box"/>
        </label>
        <div style="font-size:12px;color:var(--muted)"><span data-ui-zh="保留原开始时间、已服务分钟、技师、合并组编号和已有加项；新项目价格及提成规则将用于本次结账。更换设备时会先检查设备可用性。" data-ui-en="Original start time, elapsed minutes, therapist, group ID and extras are retained. New pricing and commission apply. Equipment availability is checked before changes.">保留原开始时间、已服务分钟、技师、合并组编号和已有加项；新项目价格及提成规则将用于本次结账。更换设备时会先检查设备可用性。</span></div>
        <div class="inline-inputs">
          <button class="btn-outline" onclick="closeModal('extraModal')"><span data-ui-key=19>取消</span></button>
          <button class="btn-primary" style="margin-left:auto" onclick="applyTimerServiceChange('${escapeHTML(t.id)}')"><span data-ui-zh="确认更改项目" data-ui-en="Confirm service change">确认更改项目</span></button>
        </div>
      </div>`);
    previewTimerServiceChange(t.id);
  }

  function previewTimerServiceChange(timerId) {
    const t = state.timers.find(x => String(x.id) === String(timerId));
    const select = el('changeTimerServiceSelect');
    const box = el('changeTimerServicePreview');
    if (!t || !select || !box) return;
    const srv = state.services.find(x => String(x.id) === String(select.value));
    if (!srv) { box.textContent = '请选择有效项目'; return; }
    const elapsed = Math.max(0, Math.floor((Date.now() - Number(t.startTime)) / 60000));
    const duration = Math.max(1, Number(srv.duration) || 60);
    const remaining = duration - elapsed;
    const commission = calcCommission(srv, Number(srv.price || 0));
    const rule = resRule(srv);
    const ruleLabel = rule === 'chair' ? '足疗沙发' : rule === 'bed' ? '按摩床' : rule === 'either' ? '足疗沙发或按摩床' : rule === 'combo' ? '分阶段设备' : rule === 'none' ? '无需设备' : '未配置设备规则';
    box.innerHTML = `
      <div style="font-weight:700;margin-bottom:7px"><span data-ui-zh="更改后预览" data-ui-en="Change preview">更改后预览</span></div>
      <div style="display:flex;justify-content:space-between;gap:10px"><span>${escapeHTML(srv.name)}</span><strong>$${Number(srv.price || 0).toFixed(2)}</strong></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:4px"><span><span data-ui-zh="新项目时长" data-ui-en="New service duration">新项目时长</span></span><strong>${duration}分钟</strong></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:4px"><span><span data-ui-zh="已服务 / 剩余" data-ui-en="Elapsed / remaining">已服务 / 剩余</span></span><strong>${elapsed} / ${Math.max(0, remaining)}分钟</strong></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:4px"><span><span data-ui-zh="预计结束" data-ui-en="Estimated end">预计结束</span></span><strong>${remaining > 0 ? escapeHTML(displayStoreTime(Number(t.startTime) + duration * 60000)) : '已超过新项目时长'}</strong></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:4px"><span><span data-ui-zh="新提成" data-ui-en="New commission">新提成</span></span><strong>$${commission.toFixed(2)}</strong></div>
      <div style="font-size:12px;color:var(--muted);margin-top:6px">设备要求：${escapeHTML(ruleLabel)} · 已有加项 $${Number(t.extraCharge || 0).toFixed(2)} 将保留</div>
      ${remaining <= 0 ? '<div style="color:#b45309;font-size:12px;margin-top:7px">'+escapeHTML(uiText("新项目时长必须大于已经服务的分钟数。请选更长项目，或使用提前结束流程。","The new service duration must exceed elapsed service time. Select a longer service or end the session early."))+'</div>' : ''}`;
  }

  async function applyTimerServiceChange(timerId) {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    const t = state.timers.find(x => String(x.id) === String(timerId));
    const srv = state.services.find(x => String(x.id) === String(el('changeTimerServiceSelect')?.value));
    if (!t || !srv) return alert(uiText("服务或新项目不存在，请重新打开更改项目","Service not found. Reopen the change service dialog."));
    if (t.earlyEndedAt) return alert(uiText("服务已提前结束，不能更改项目","This service ended early; the service cannot be changed."));
    if ((state.paymentPending?.cart || []).some(x => String(x.timerId) === String(timerId)) ||
        checkoutCart.some(x => String(x.timerId) === String(timerId))) return alert(uiText("该服务正在结账，暂时不能更改项目","Checkout is in progress; the service cannot be changed."));

    const now = Date.now();
    const elapsed = Math.max(0, Math.floor((now - Number(t.startTime)) / 60000));
    const newDuration = Math.max(1, Number(srv.duration) || 60);
    if (newDuration <= elapsed) return alert(`客人已经服务 ${elapsed} 分钟。新项目时长必须大于已服务分钟数；如需按实际时间结束，请使用「提前结束」。`);
    const newEnd = Number(t.startTime) + newDuration * 60000;
    const rule = resRule(srv);
    if (!rule) return alert(uiText("新项目尚未设置房间与设备规则，请先到房间与设备设置中配置后再更改。","Configure room and equipment rules for the new service first."));

    // Allocate only the remaining interval. The old timer is excluded from conflict checks,
    // and the old resource plan is retained in history for audit.
    const allocation = resAllocate({
      serviceId: srv.id,
      start: now,
      end: newEnd,
      count: 1,
      group: t.resourceGroup || t.groupId || t.id,
      exclude: [t.id]
    });
    if (allocation.error) return alert(`无法更改项目：${allocation.error}`);

    const old = {
      serviceId: t.serviceId,
      serviceName: t.serviceName,
      price: Number(t.price || 0),
      durationMins: Number(t.durationMins || 0),
      endTime: Number(t.endTime || 0),
      resourcePlan: Array.isArray(t.resourcePlan) ? structuredClone(t.resourcePlan) : [],
      changedAt: now
    };
    const reason = String(el('changeTimerServiceReason')?.value || '').trim();
    t.serviceChangeHistory = Array.isArray(t.serviceChangeHistory) ? t.serviceChangeHistory : [];
    t.resourceHistory = Array.isArray(t.resourceHistory) ? t.resourceHistory : [];
    t.serviceChangeHistory.push({
      ...old,
      newServiceId: srv.id,
      newServiceName: srv.name,
      newPrice: Number(srv.price || 0),
      newDurationMins: newDuration,
      newEndTime: newEnd,
      reason,
      changedBy: currentUser?.uid || '',
      changedAt: now
    });
    if (old.resourcePlan.length) {
      t.resourceHistory.push({
        serviceId: old.serviceId,
        serviceName: old.serviceName,
        plan: old.resourcePlan,
        endedAt: now,
        reason: '更改项目'
      });
    }

    t.serviceId = srv.id;
    t.serviceName = srv.name;
    t.price = Number(srv.price || 0);
    t.durationMins = newDuration;
    t.endTime = newEnd;
    t.resourcePlan = allocation.plan;
    t.status = 'running';
    t.bellPlayed = false;
    t.earlyEndedAt = null;
    t.checked = false;
    trackTimer(t);

    const appt = t.appointmentId ? state.appointments.find(a => String(a.id) === String(t.appointmentId)) : null;
    if (appt) {
      appt.serviceChangeHistory = Array.isArray(appt.serviceChangeHistory) ? appt.serviceChangeHistory : [];
      appt.serviceChangeHistory.push({ oldServiceId: old.serviceId, oldServiceName: old.serviceName, newServiceId: srv.id, newServiceName: srv.name, changedAt: now, reason });
      appt.serviceId = srv.id;
      appt.serviceName = srv.name;
      appt.serviceType = srv.name;
    }

    invalidateTimerCheckout(timerId);
    addAudit('更改服务项目', `${t.staffName} · ${old.serviceName} → ${srv.name} · $${old.price.toFixed(2)} → $${Number(srv.price || 0).toFixed(2)} · 已服务${elapsed}分钟${reason ? ' · '+reason : ''}`);
    closeModal('extraModal');
    renderAll();
    const saved = await saveState();
    if (!saved) console.warn('Service change is queued for cloud synchronization; local state remains updated.');
  }

  function extendTimerCustom(timerId) {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    const input = document.getElementById(`extMins_${timerId}`);
    const addMins = Number(input?.value);
    if (!Number.isSafeInteger(addMins) || addMins <= 0) return alert(uiText("请输入有效的加钟分钟数","Enter a valid extension duration."));
    const t = state.timers.find(item => item.id === timerId);
    if (!t) return;
    if (t.earlyEndedAt) return alert(uiText("服务已提前结束，请结账","Service ended early. Please check out"));
    const newEnd=Math.max(Date.now(),t.endTime)+addMins*60000;
    if(!Array.isArray(t.resourcePlan))return alert(uiText("旧服务未分配设备，不能安全加钟","No equipment assigned to the original service; extension is unsafe."));
    const last=t.resourcePlan.at(-1);if(last){const candidate={...last,end:newEnd};const others=resExisting([t.id]);const r=resources().find(x=>x.id===last.resourceId);if(!r||r.enabled===false||others.unknown.some(p=>resOverlap(p,candidate))||others.rows.some(p=>resOverlap(p,candidate)&&(p.resourceId===last.resourceId||(r.room==='couple'&&resources().find(z=>z.id===p.resourceId)?.room==='couple'&&p.group!==last.group))))return alert(uiText("加钟将与后续设备预约冲突","The extension conflicts with a later equipment reservation"));last.end=newEnd;}
    t.durationMins = Math.max(1, (t.durationMins || 0) + addMins);
    t.endTime = Math.max(Date.now(), t.endTime) + addMins * 60000;
    trackTimer(t);
    t.status = 'running';
    t.bellPlayed = false;
    input.value = '';
    addAudit('服务加钟', `${t.staffName} · ${t.serviceName} +${addMins}分钟`);
    invalidateTimerCheckout(timerId);
    saveState();
    renderTimers();
  }

  function addTimerExtraCharge(timerId) {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    const amtInput = document.getElementById(`extraAmt_${timerId}`);
    const noteInput = document.getElementById(`extraNote_${timerId}`);
    const addAmt = Number(amtInput?.value);
    if (!Number.isFinite(addAmt) || addAmt < 0.01) return alert(uiText("请输入有效的加钱金额","Enter a valid extra charge."));
    const t = state.timers.find(item => item.id === timerId);
    if (!t) return;
    t.extraCharge = +((Number(t.extraCharge || 0) + addAmt).toFixed(2));
    const noteStr = noteInput?.value.trim();
    if (noteStr) t.extraNote = t.extraNote ? `${t.extraNote}; ${noteStr}` : noteStr;
    amtInput.value = '';
    noteInput.value = '';
    addAudit('服务加钱/加项', `${t.staffName} · ${t.serviceName} +$${addAmt.toFixed(2)} ${noteStr || ''}`);
    invalidateTimerCheckout(timerId);
    saveState();
    renderTimers();
  }

  function invalidateTimerCheckout(timerId) {
    if (checkoutCart.some(item => item.timerId === timerId)) {
      checkoutCart = [];
      closeModal('checkoutModal');
    }
  }

  function canEditTimer() {
    if(confirmedStartBusy || state.paymentPending || squareBusy)return false;
    return currentUser?.uid === ADMIN_UID && cloudEnabled && initialCloudLoaded && navigator.onLine;
  }

  function changeTimerCancelPin() {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    if (state.timerCancelPin) {
      const old = prompt(uiText("请输入原四位取消密码","Enter the current four-digit cancellation PIN"));
      if (old === null) return;
      if (old !== state.timerCancelPin) return alert(uiText("原密码错误","Incorrect current PIN."));
    }
    const pin = prompt(uiText("请设置四位数字取消密码（可包含前导0）","Set a four-digit cancellation PIN (leading zeros allowed)"));
    if (pin === null) return;
    if (!/^\d{4}$/.test(pin)) return alert(uiText("必须是四位数字","Enter four digits."));
    if (prompt(uiText("请再次输入新密码","Enter the new PIN again")) !== pin) return alert(uiText("两次密码不一致","PINs do not match."));
    state.timerCancelPin = pin;
    addAudit('设置取消服务密码', '店长更新取消密码');
    saveState().then(ok => { if (ok) alert(uiText("取消密码已保存","Cancellation PIN saved.")); });
  }

  async function cancelServiceTimer(timerId) {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    const t = state.timers.find(item => item.id === timerId);
    if (!t) return;
    if (!state.timerCancelPin) return alert(uiText("请先点击看板上的设置/修改结束与取消密码","Set or change the end/cancel PIN on the board first."));
    const pin = prompt(`取消 ${t.staffName} · ${t.serviceName}？请输入四位取消密码。取消后不生成订单。`);
    if (pin === null) return;
    if (pin !== state.timerCancelPin) return alert(uiText("密码错误，服务未取消","Incorrect PIN. Service was not cancelled"));
    const ok=await confirmedStart(()=>{
      const current=state.timers.find(item=>item.id===timerId);
      if(!current)throw Error('Service no longer exists');
      trackTimer(current);state.dispatchRecords[current.id].cancelled=true;
      state.timers=state.timers.filter(item=>item.id!==timerId);
      addAudit('取消服务', `${current.staffName} · ${current.serviceName} · $${(Number(current.price || 0) + Number(current.extraCharge || 0)).toFixed(2)} · ${current.id}`);
    },'cancel',timerId);
    if(ok){invalidateTimerCheckout(timerId);renderAll();}
  }

  function endServiceTimerEarly(timerId) {
    if (!canEditTimer()) return alert(uiText("请先连接云端并登录店长账号","Connect to the cloud and sign in as owner."));
    const t = state.timers.find(item => item.id === timerId);
    if (!t || t.earlyEndedAt || t.endTime <= Date.now()) return alert(uiText("服务已结束，请直接结账","Service has ended. Proceed to checkout"));
    if (!state.timerCancelPin) return alert(uiText("请先设置结束与取消密码","Set the end/cancel PIN first"));
    const pin = prompt(`提前结束 ${t.staffName} · ${t.serviceName}？请输入四位密码。将保留订单及费用，按实际分钟记录。`);
    if (pin === null) return;
    if (pin !== state.timerCancelPin) return alert(uiText("密码错误，服务继续计时","Incorrect PIN. The timer continues."));
    const now = Date.now();
    if (t.endTime <= now) return alert(uiText("服务已到点，请直接结账","Service time is up. Proceed to checkout"));
    const planned = t.durationMins;
    t.durationMins = Math.max(0, Math.floor((now - t.startTime) / 60000));
    t.earlyEndedAt = now;
    t.endTime = now;
    trackTimer(t);
    t.status = 'done';
    t.bellPlayed = true;
    invalidateTimerCheckout(timerId);
    addAudit('提前结束服务', `${t.staffName} · ${t.serviceName} · 原定${planned}分钟 · 实际${t.durationMins}分钟 · ${t.id}`);
    saveState();
    renderAll();
  }

  function toggleTimerCheck(timerId) {
    const t = state.timers.find(item => item.id === timerId);
    if (!t) return;
    t.checked = !t.checked;
    saveState();
    renderTimers();
  }

  function toggleSelectAllTimers(val) {
    state.timers.forEach(t => { t.checked = val; });
    saveState();
    renderTimers();
  }

  function buildCartItemFromTimer(t) {
    const srv = state.services.find(s => s.id === t.serviceId);
    const basePrice = Number(t.price || 0);
    const extra = Number(t.extraCharge || 0);
    const totalPrice = +(basePrice + extra).toFixed(2);
    const displayName = extra !== 0
      ? `${t.serviceName} (+加项$${extra.toFixed(2)}${t.extraNote ? ':' + t.extraNote : ''})`
      : t.serviceName;

    return {
      staffId: timerCredit(t).id,
      staffName: timerCredit(t).name,
      servingStaffId: t.staffId,
      requestedStaffId: t.requestedStaffId || '',
      servingStaffName: t.staffName,
      serviceId: t.serviceId,
      serviceName: displayName,
      price: totalPrice,
      commission: calcCommission(srv, totalPrice),
      duration: t.durationMins || 0,
      timerId: t.id,
      groupId: t.resourceGroup || t.groupId || '',
      earlyEnded: !!t.earlyEndedAt
    };
  }

  // One-click checkout for services created by the same group-start operation.
  // Only completed/early-ended services are included; running services remain unpaid.
  function openGroupCheckout(groupId) {
    if (!requireMerchantPlan('business')) return;
    if (!groupId) return alert(uiText("该服务没有合并开工组编号","This service has no group ID."));
    const groupTimers = state.timers.filter(t =>
      String(t.resourceGroup || t.groupId || '') === String(groupId)
    );
    const completed = groupTimers.filter(t =>
      t.earlyEndedAt || Number(t.endTime) <= Date.now() || t.status === 'done'
    );
    if (!completed.length) return alert(uiText("同组服务尚无已完成项目，请服务结束后再结账","No completed services in this group. Wait until service ends."));
    checkoutCart = completed.map(buildCartItemFromTimer);
    showCheckoutModal();
  }
  window.openGroupCheckout = openGroupCheckout;

  function openDirectServiceCheckout(serviceId) {
    if (!state.selectedStaffId) return alert(uiText("请先选择「当前技师」","Select the current therapist first"));
    const srv = state.services.find(s => s.id === serviceId);
    const emp = state.employees.find(e => e.id === state.selectedStaffId);
    if (!srv || !emp) return;

    checkoutCart = [{
      staffId: emp.id,
      staffName: emp.name,
      serviceId: srv.id,
      serviceName: srv.name,
      price: Number(srv.price || 0),
      commission: calcCommission(srv, srv.price),
      duration: srv.duration || 0,
      timerId: null
    }];
    showCheckoutModal();
  }

  function openTimerCheckout(timerId) {
    const t = state.timers.find(item => item.id === timerId);
    if (!t) return;
    checkoutCart = [buildCartItemFromTimer(t)];
    showCheckoutModal();
  }

  function openMergedCheckout() {
    if (!requireMerchantPlan('business')) return;
    const selected = state.timers.filter(t => t.checked);
    if (!selected.length) return alert(uiText("请先勾选需要合并结账的计时订单","Select the timer orders to combine at checkout"));
    checkoutCart = selected.map(t => buildCartItemFromTimer(t));
    showCheckoutModal();
  }

  /* =========================================================
     第4项 & 第12项：年费会员、充值卡、积分与办卡打印收据
  ========================================================= */
  function openMemberModal() {
    el("memPayMethod").value="银行卡";
    document.getElementById('cfgSinglePrice').value = (state.memberCfg.singlePrice ?? 99) || "";
    document.getElementById('cfgSingleDiscType').value = state.memberCfg.singleDiscType || 'percent';
    document.getElementById('cfgSingleDisc').value = (state.memberCfg.singleDisc ?? 10) || "";
    document.getElementById('cfgDoublePrice').value = (state.memberCfg.doublePrice ?? 169) || "";
    document.getElementById('cfgDoubleDiscType').value = state.memberCfg.doubleDiscType || 'percent';
    document.getElementById('cfgDoubleDisc').value = (state.memberCfg.doubleDisc ?? 15) || "";
    document.getElementById('cfgPointsPerDollar').value = state.memberCfg.pointsPerDollar ?? 1;
    refreshMemberExtras();
    renderMembers();
    document.getElementById('memberModal').classList.add('open');
  }

  function validMemberDiscount(value, type) { return String(value).trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0 && (type !== 'percent' || Number(value) <= 100); }
  function memberDiscountLabel(m) { return m.discountType === 'fixed' ? `$${Number(m.discount || 0).toFixed(2)} OFF / 项` : `${Number(m.discount || 0)}% OFF`; }
  function saveMemberConfig() {
    if (!requireMerchantPlan('business')) return;
    for (const k of ['Single','Double']) { if (!validMemberDiscount(document.getElementById('cfg'+k+'Disc').value, document.getElementById('cfg'+k+'DiscType').value)) return alert(uiText("请输入有效优惠：百分比 0–100，固定金额不得为负","Enter a valid discount: 0–100 percent or a nonnegative fixed amount.")); }
    state.memberCfg.singlePrice = parseFloat(document.getElementById('cfgSinglePrice').value) || 0;
    state.memberCfg.singleDiscType = document.getElementById('cfgSingleDiscType').value;
    state.memberCfg.singleDisc = parseFloat(document.getElementById('cfgSingleDisc').value) || 0;
    state.memberCfg.doublePrice = parseFloat(document.getElementById('cfgDoublePrice').value) || 0;
    state.memberCfg.doubleDiscType = document.getElementById('cfgDoubleDiscType').value;
    state.memberCfg.doubleDisc = parseFloat(document.getElementById('cfgDoubleDisc').value) || 0;
    state.memberCfg.pointsPerDollar = Math.max(0, Number(document.getElementById('cfgPointsPerDollar').value)||0);
    state.memberCfg.pointsEnabled = el("pointsEnabled").checked; state.memberCfg.pointsRate = Math.max(1, Number(el("pointsRate").value)||100);
    saveState();
    alert(uiText("会员与积分规则已保存","Membership and points rules saved"));
  }

  let enrollment=null, enrollmentMode=false;
  function checkoutEnroll(){if(!requireMerchantPlan('business'))return;openMemberModal();enrollmentMode=true;el('memberModal').classList.add('checkout-enroll-mode');el('memberModal').style.zIndex='1200';el('memTier').value=enrollment?.member.tier||'single';el('memInitBalance').value='';el('memName').value=enrollment?.member.name||'';el('memPhone').value=enrollment?.member.phone||'';el('memEmail').value=enrollment?.member.email||'';el('memBirthday').value=enrollment?.member.birthday||'';el('memDiscType').value='default';el('memCustomDisc').disabled=true;el('memberEnrollSubmit').textContent='加入本次结账 / Add to checkout';renderCheckoutAddons();el('memName').focus();}
  function removeCheckoutEnrollment(){enrollment=null;renderEnrollment();updateCheckoutTotalDisplay();}
  Object.assign(window,{checkoutEnroll,removeCheckoutEnrollment});
  function enrollmentRows(e){return e?[{id:e.member.id,amount:e.fee}]:[];}
  function enrollmentTotal(e=enrollment){return e?e.fee:0;}
  function renderEnrollment(){el('checkoutEnrollment').innerHTML=enrollment?`<p>${escapeHTML(enrollment.member.name)} · ${escapeHTML(enrollment.member.tierLabel)} · $${enrollment.fee.toFixed(2)} <button onclick="removeCheckoutEnrollment()"><span data-ui-key=20>移除</span></button></p>`:'';renderCheckoutAddons();}
  async function createMember() {
    if (!requireMerchantPlan('business')) return;
    const name = document.getElementById('memName').value.trim();
    const phone = document.getElementById('memPhone').value.trim();
    if (!name || !phone) return alert(uiText("请输入会员姓名和手机号","Enter the member’s name and mobile number."));

    const email = el("memEmail").value.trim(), birthday = el("memBirthday").value;
    if (email && !el("memEmail").checkValidity()) return alert(uiText("请输入有效邮箱","Enter a valid email address."));
    if (birthday && birthday > todayStr()) return alert(uiText("生日不能晚于今天","Birthday cannot be in the future."));
    if (state.members.some(m=>m.phone===phone)) return alert(uiText("该手机号/卡号已注册","This phone or card number is already registered."));
    const template = state.contractTemplate;
    const signature = el('contractSignature')?.value.trim();
    const signed = template && el('contractAgree')?.checked && signature && signatureInk
      && (template.format !== 'pdf' || el('contractPreview')?.dataset.ready === template.version);
    const tier = document.getElementById('memTier').value;
    const customDiscRaw = document.getElementById('memCustomDisc').value;
    const initBalance = parseFloat(document.getElementById('memInitBalance').value) || 0;
    const payMethod = document.getElementById('memPayMethod').value;

    let fee = 0, defaultDisc = 0, tierLabel = '储值卡会员';
    if (tier === 'single') { fee = Number(state.memberCfg.singlePrice || 0); defaultDisc = Number(state.memberCfg.singleDisc || 0); tierLabel = '单人年费会员'; }
    else if (tier === 'double') { fee = Number(state.memberCfg.doublePrice || 0); defaultDisc = Number(state.memberCfg.doubleDisc || 0); tierLabel = '双人年费会员'; }

    const customTier=(state.memberCfg.extraTiers||[]).find(t=>t.id===tier); if(customTier){fee=customTier.fee;defaultDisc=customTier.discount;tierLabel=customTier.name;}
    if(initBalance<0 || fee<0) return alert(uiText("金额不能为负","Amount cannot be negative."));
    const choice = customDiscRaw.trim() ? el('memDiscType').value : 'default';
    const discountType = choice === 'default' ? (tier === 'single' ? state.memberCfg.singleDiscType : tier === 'double' ? state.memberCfg.doubleDiscType : customTier?.type || 'percent') || 'percent' : choice;
    const discountInput = choice === 'default' ? defaultDisc : customDiscRaw;
    if (!validMemberDiscount(discountInput, discountType)) return alert(uiText("请输入有效优惠：百分比 0–100，固定金额不得为负","Enter a valid discount: 0–100 percent or a nonnegative fixed amount."));
    const discount = Number(discountInput);
    const totalCollected = +(fee + initBalance).toFixed(2);
    const initPoints = Math.round(totalCollected * (state.memberCfg.pointsEnabled===false?0:Number(state.memberCfg.pointsPerDollar ?? 1)));
    const dateVal = document.getElementById('entryDate').value || todayStr();

    const serviceFee=enrollmentMode?0:confirmManualFee(payMethod,totalCollected);if(serviceFee===null)return;
    const newMem = {
      id: 'mem_' + Date.now(),
      name, phone, email, birthday, tier, tierLabel, discount, discountType,
      contract: signed ? { ...template, signature, signatureImage:el("signaturePad").toDataURL("image/png"), signedAt:new Date().toISOString(), memberEmail:email, ownerEmail:currentUser.email||"", delivery:"pending" } : null,
      balance: +initBalance.toFixed(2),
      points: initPoints,
      createdAt: dateVal, expiresAt: tier==='prepaid'?'':annualExpiry(dateVal)
    };
    if(enrollmentMode){if(tier==='prepaid'||initBalance!==0)return alert(uiText("合并购买仅支持年会员，不含充值 / Annual membership only","Combined purchase supports annual memberships only, not top-ups"));enrollment={member:newMem,fee:totalCollected};enrollmentMode=false;closeModal('memberModal');el('memberModal').style.zIndex='';clearCheckoutMember();renderEnrollment();updateCheckoutTotalDisplay();return;}
    state.members.unshift(newMem);
    el("memEmail").value="";el("memBirthday").value="";refreshMemberExtras();

    const receiptLines = [];
    recordManualFee(serviceFee,dateVal,'会员办卡 '+name);
    if(serviceFee)receiptLines.push({name:'服务费 / Service Fee',amount:serviceFee});
    if (fee > 0) {
      state.serviceFees.push({ id: 'sf_mem_' + Date.now(), date: dateVal, category: '会员费', payMethod, amount: +fee.toFixed(2), note: `开通${tierLabel} - ${name}` });
      receiptLines.push({ name: `开通${tierLabel}`, amount: fee });
    }
    if (initBalance > 0) {
      state.serviceFees.push({ id: 'sf_topup_' + (Date.now() + 1), date: dateVal, category: '会员充值', payMethod, amount: +initBalance.toFixed(2), note: `会员初始充值 - ${name}` });
      receiptLines.push({ name: '会员充值卡充值金额', amount: initBalance });
    }

    document.getElementById('memName').value = '';
    document.getElementById('memPhone').value = '';
    document.getElementById('memCustomDisc').value = '';
    document.getElementById('memDiscType').value = 'default';
    document.getElementById('memCustomDisc').disabled = true;
    document.getElementById('memCustomDisc').placeholder = '使用默认优惠';
    document.getElementById('memInitBalance').value = '';
    addAudit('开通会员/充值卡', `${name} (${tierLabel}, 充值$${initBalance})`);
    const memberSaved = await saveState();
    renderMembers();
    renderAll();

    showReceiptModal({
      receiptNo: 'RC-' + Date.now().toString().slice(-6),
      time: nowStr(),
      title: '会员办卡与充值收据',
      items: receiptLines.length ? receiptLines : [{ name: tierLabel, amount: 0 }],
      totalPaid: totalCollected+serviceFee,
      payments: [{ method: payMethod, amount: totalCollected+serviceFee }],
      memberInfo: `${name} (${phone}) · 余额 $${newMem.balance.toFixed(2)} · 积分 ${newMem.points}`
    });
    if(newMem.contract){const area=el('receiptPrintArea');if(area){const button=document.createElement('button');button.textContent='下载 / 发送签署合同';button.onclick=()=>downloadContract(newMem.id);area.append(button);}}
    if(memberSaved && email && newMem.contract && MAIL_ENDPOINT && legacyOwner()) sendContractMail(newMem.id).catch(e=>alert("合同邮件："+e.message));
  }

  function topupMember(memId) {
    if (!requireMerchantPlan('business')) return;
    const m = state.members.find(x => x.id === memId);
    if (!m) return;
    const amtStr = prompt(`为会员【${m.name}】充值金额 ($)：`, '100');
    if (amtStr === null) return;
    const amt = parseFloat(amtStr);
    if (!amt || amt <= 0) return alert(uiText("请输入有效充值金额","Enter a valid top-up amount"));

    const method = prompt('请输入收款方式（银行卡 / 现金 / Venmo）：', '银行卡') || '银行卡';
    const serviceFee=confirmManualFee(method,amt);if(serviceFee===null)return;recordManualFee(serviceFee,el('entryDate').value||todayStr(),'会员充值 '+m.name);
    m.balance = +((Number(m.balance || 0) + amt).toFixed(2));
    const addedPts = Math.round(amt * (state.memberCfg.pointsEnabled===false?0:Number(state.memberCfg.pointsPerDollar ?? 1)));
    m.points = (Number(m.points || 0) + addedPts);

    state.serviceFees.push({
      id: 'sf_topup_' + Date.now(),
      date: document.getElementById('entryDate').value || todayStr(),
      category: '会员充值',
      payMethod: method,
      amount: +amt.toFixed(2),
      note: `会员续充 - ${m.name} (${m.phone}) +${addedPts}积分`
    });
    saveState();
    renderMembers();
    renderAll();

    showReceiptModal({
      receiptNo: 'RC-' + Date.now().toString().slice(-6),
      time: nowStr(),
      title: '会员充值卡续充收据',
      items: [{ name: `会员充值 (${m.name})`, amount: amt },...(serviceFee?[{name:"服务费 / Service Fee",amount:serviceFee}]:[])],
      totalPaid: amt+serviceFee,
      payments: [{ method, amount: amt+serviceFee }],
      memberInfo: `${m.name} (${m.phone}) · 充值后余额 $${m.balance.toFixed(2)} · 积分 ${m.points}`
    });
  }

  function chargeMemberTip(memId) {
    const m = state.members.find(x => x.id === memId);
    if (!m) return;
    if (!state.selectedStaffId) return alert(uiText("请先在主界面选择「当前技师」！","Select a current therapist on the home page first."));
    const emp = state.employees.find(e => e.id === state.selectedStaffId);
    const tipStr = prompt(`从会员【${m.name}】充值卡余额 ($${Number(m.balance).toFixed(2)}) 扣除小费给技师【${emp.name}】：`, '20');
    if (tipStr === null) return;
    const tipAmt = parseFloat(tipStr);
    if (!tipAmt || tipAmt <= 0) return alert(uiText("请输入有效金额","Enter a valid amount."));
    if (Number(m.balance) < tipAmt) return alert(uiText("会员充值卡余额不足！","Insufficient member balance."));

    m.balance = +((Number(m.balance) - tipAmt).toFixed(2));
    state.tips.push({
      id: 'tip_mem_' + Date.now(),
      date,
      staffId: emp.id,
      staffName: emp.name,
      type: '银行卡小费',
      amount: +tipAmt.toFixed(2),
      note: `会员卡扣小费 (${m.name})`
    });
    saveState();
    renderMembers();
    renderAll();
  }

  function editMemberDiscount(memId) {
    if (!requireMerchantPlan('business')) return;
    const m = state.members.find(x => x.id === memId);
    if (!m) return;
    const typeInput = prompt(`调整会员【${m.name}】优惠类型：输入 1 = 百分比，2 = 固定金额（每项目）`, m.discountType === 'fixed' ? '2' : '1');
    if (typeInput === null) return;
    if (!['1','2'].includes(typeInput.trim())) return alert(uiText("请输入 1 或 2","Enter 1 or 2"));
    const type = typeInput.trim() === '2' ? 'fixed' : 'percent';
    const newDisc = prompt(type === 'fixed' ? '每个服务项目减免金额 ($)' : '优惠百分比 (%)', m.discount ?? 0);
    if (newDisc === null) return;
    if (!validMemberDiscount(newDisc, type)) return alert(uiText("优惠数值无效","Invalid discount value"));
    m.discountType = type;
    m.discount = Number(newDisc);
    saveState();
    renderMembers();
  }

  function renderMembers() {
    const kw = (document.getElementById('memberSearchInput')?.value || '').trim().toLowerCase();
    const list = state.members.filter(m => !kw || m.name.toLowerCase().includes(kw) || String(m.phone||"").toLowerCase().includes(kw) || String(m.email||"").toLowerCase().includes(kw));
    document.getElementById('memberTableBody').innerHTML = list.map(m => `
      <tr>
        <td><strong>${escapeHTML(m.name)}</strong></td>
        <td>${escapeHTML(maskPhone(m.phone))}<br>${escapeHTML(maskEmail(m.email))}</td>
        <td><span class="tag tag-purple">${escapeHTML(m.tierLabel || uiText('会员','Member'))}</span></td>
        <td>${escapeHTML(memberExpiry(m)||uiText('长期有效','No expiry'))}${memberExpiry(m)&&memberExpiry(m)<todayStr()?` <span class="tag tag-red">${uiText('已过期','Expired')}</span>`:''}</td><td><strong>${memberDiscountLabel(m)}</strong></td>
        <td style="color:var(--success); font-weight:700;">$${Number(m.balance || 0).toFixed(2)}</td>
        <td><span class="tag tag-amber">${Number(m.points || 0)} ${uiText('分','pts')}</span></td>
        <td>
          <button class="btn-sm" onclick="editMemberProfile('${m.id}')">${uiText('编辑会员','Edit member')}</button><button class="btn-sm" onclick="redeemPoints('${m.id}')">${uiText('兑换积分','Redeem points')}</button>
          <button class="btn-success btn-sm" onclick="topupMember('${m.id}')">💰 ${uiText('充值','Top up')}</button>
          <button class="btn-primary btn-sm" onclick="chargeMemberTip('${m.id}')">💵 ${uiText('扣小费','Charge tip')}</button>
          <button class="btn-outline btn-sm" onclick="editMemberDiscount('${m.id}')">🏷️ ${uiText('调优惠','Edit discount')}</button>
        </td>
      </tr>
    `).join('') || `<tr><td colspan="7">${uiText('暂无会员记录','No member records')}</td></tr>`;
  }

  function calcCartEarnedPoints(items) {
    if(state.memberCfg.pointsEnabled===false)return 0;
    const ppd = (state.memberCfg.pointsEnabled===false?0:Number(state.memberCfg.pointsPerDollar ?? 1));
    let points = 0;
    items.forEach(item => {
      const srv = state.services.find(s => s.id === item.serviceId);
      const mode = srv?.pointsMode || 'price';
      if (mode === 'none') return;
      if (mode === 'fixed') points += Number(srv?.fixedPoints || 0);
      else points += Number(item.finalPrice ?? item.price ?? 0) * ppd;
    });
    return Math.round(points);
  }

  /* =========================================================
     第10项 & 第12项：收款结账（含拆分结账 + 打印收据）
  ========================================================= */
  let selectedCheckoutMethod = '银行卡';
  let checkoutTipOverride = false;
  function syncCheckoutTip(method=selectedCheckoutMethod) {
    const field = el('coTipMethod');
    if (!checkoutTipOverride && methodEnabled(method) &&
        [...field.options].some(option=>option.value===method)) field.value=method;
  }
  function overrideCheckoutTip() {
    checkoutTipOverride=true;
    updateCheckoutTotalDisplay();
  }
  window.overrideCheckoutTip=overrideCheckoutTip;
  let pendingCheckout = null;
  function clearCheckoutConfirmation() { pendingCheckout = null; document.getElementById('coConfirm').hidden = true; }
  function selectCheckoutMethod(method) { if(!methodEnabled(method))return; selectedCheckoutMethod = method; clearCheckoutConfirmation(); renderCheckoutSummary(); }
  function beginSelectedCheckout() { completeCheckout(selectedCheckoutMethod); }
  function renderCheckoutSummary() {
    const total = getCurrentCheckoutPayable();
    document.querySelectorAll('#checkoutModal .pay-btn').forEach(b=>{b.hidden=!methodEnabled(b.dataset.method);});
    document.querySelectorAll('#checkoutModal select.split-method option,#coTipMethod option').forEach(o=>{o.disabled=!methodEnabled(o.value);});
    document.querySelectorAll('#checkoutModal select.split-method,#coTipMethod').forEach(sel=>{if(!methodEnabled(sel.value))sel.value=paymentMethods.find(methodEnabled)||'';});
    if(!methodEnabled(selectedCheckoutMethod))selectedCheckoutMethod=paymentMethods.find(methodEnabled)||'';
    syncCheckoutTip();
    el('squareModeHint').textContent=squareEnabled()?'Square Terminal 自动收款 / Automatic card payment':'Square 已关闭：点击确认后直接记账 / Square off: click to record payment';
    el('squareSetupCheckout').hidden=!squareEnabled();
    const giftActive=selectedCheckoutMethod==='礼品卡';
    el('giftCheckoutPanel').hidden=!giftActive;
    if(!giftActive){el('giftLookup').value='';el('giftDebitInput').value='';el('giftLookupResult').textContent='';el('giftRemainder').value=paymentMethods.find(m=>['银行卡','现金','Venmo'].includes(m)&&methodEnabled(m))||'';}
    const debit=Number(el('giftDebitInput').value)||0;
    const remainder=selectedCheckoutMethod==='礼品卡'&&findGift()&&debit>0?Math.max(0,Math.round((total-debit)*100)/100):0;
    el('giftRemainderRow').hidden=!(remainder>0);
    const fee = combinedFee(selectedCheckoutMethod==='礼品卡'?[{method:el('giftRemainder').value,amount:remainder}]:[{method:selectedCheckoutMethod,amount:total}]);
    document.querySelectorAll('#checkoutModal .pay-btn').forEach(b=>{const active=b.dataset.method===selectedCheckoutMethod;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));});
    document.getElementById('coNext').disabled = selectedCheckoutMethod==='会员充值卡' && document.getElementById('payMemberCardBtn').disabled;
    document.getElementById('checkoutTotalInfo').innerHTML = `<div><span class="co-muted"><span data-ui-key=21>项目（折后）</span></span><strong>$${serviceSubtotal().toFixed(2)}</strong></div><div><span class="co-muted"><span data-ui-key=22>购买礼卡</span></span><strong>$${giftPurchaseTotal().toFixed(2)}</strong></div><div><span class="co-muted"><span data-ui-key=23>年会员费</span></span><strong>$${enrollmentTotal().toFixed(2)}</strong></div><div><span class="co-muted"><span data-ui-key=24>小计</span></span><strong>$${total.toFixed(2)}</strong></div><div><span class="co-muted">服务费 / Service Fee（小费 $${tipTotal().toFixed(2)}）</span><strong>$${fee.toFixed(2)}</strong></div><div class="co-total"><span><span data-ui-key=25>最终应收</span></span><span>$${(total+fee+tipTotal()).toFixed(2)}</span></div>`;
  }
  function checkoutMemberMatches(m, query) {
    const q = query.trim().toLowerCase();
    if (!q) return false;
    if ([m.name,m.phone,m.email].some(v=>String(v??'').toLowerCase().includes(q))) return true;
    const digits = q.replace(/[^0-9]/g,'');
    return !!digits && /^[0-9+()\s.\-]+$/.test(q) && String(m.phone??'').replace(/[^0-9]/g,'').includes(digits);
  }
  function searchCheckoutMembers() {
    const q=el('checkoutMemberSearch').value.trim();
    const results=el('checkoutMemberResults');
    results.replaceChildren();
    if(!q) return;
    const matches=state.members.filter(m=>checkoutMemberMatches(m,q));
    const status=document.createElement('div');status.className='co-muted';status.setAttribute('role','status');
    status.textContent=matches.length?`找到 ${matches.length} 位会员，请点击选择${matches.length>30?'（显示前30位，请缩小搜索范围）':''}`:'未找到匹配会员';results.append(status);
    matches.slice(0,30).forEach(m=>{
      const button=document.createElement('button');button.type='button';button.className='btn-outline';button.style.cssText='display:grid;text-align:left;justify-content:stretch;gap:4px;padding:10px;white-space:normal';
      const name=document.createElement('strong');name.textContent=String(m.name||'会员');
      const contact=document.createElement('span');contact.className='co-muted';contact.textContent=[maskPhone(m.phone),maskEmail(m.email)].join(' · ');
      const info=document.createElement('span');info.className='co-muted';info.textContent=`${m.tierLabel||'会员'} · 余额 $${Number(m.balance||0).toFixed(2)} · ${memberExpiry(m)&&memberExpiry(m)<todayStr()?'已过期':memberDiscountLabel(m)}`;
      button.append(name,contact,info);button.addEventListener('click',()=>selectCheckoutMember(m.id));results.append(button);
    });
  }
  function selectCheckoutMember(id) {
    const m=state.members.find(x=>x.id===id);if(!m){searchCheckoutMembers();return;}
    const sel=el('checkoutMemberSelect');sel.replaceChildren(new Option('非会员',''),new Option(m.name,m.id));sel.value=m.id;
    el('checkoutMemberSearch').value='';searchCheckoutMembers();updateCheckoutTotalDisplay();
  }
  function clearCheckoutMember() {
    el('checkoutMemberSelect').replaceChildren(new Option('非会员',''));
    el('checkoutMemberSearch').value='';searchCheckoutMembers();updateCheckoutTotalDisplay();
  }
  Object.assign(window,{searchCheckoutMembers,clearCheckoutMember});

  let purchaseGifts=[];
  const giftPurchaseTotal=(rows=purchaseGifts)=>Math.round(rows.reduce((n,g)=>n+Number(g.amount||0),0)*100)/100;
  const serviceSubtotal=(cart=checkoutCart)=>Math.round(cart.reduce((n,i)=>n+Number(i.finalPrice??i.price??0),0)*100)/100;
  function openGiftPurchase(){if(!requireMerchantPlan('business'))return;closeModal('extraModal');checkoutCart=[];showCheckoutModal();addPurchaseGift();}
  function addPurchaseGift(focusCode = false) {
    if (!requireMerchantPlan('business')) return;
    purchaseGifts.push({id:crypto.randomUUID(),giftCode:'',giftType:'paper',giftKind:'money',giftServiceId:'',
      giftFace:0,amount:0,giftEmail:'',giftBuyer:''});
    renderPurchaseGifts();
    updateCheckoutTotalDisplay();
    if (focusCode) {
      el('purchaseGiftRows').lastElementChild?.querySelector('[data-gift-code]')?.focus();
      el('checkoutAddonAnnouncement').textContent = uiText('已打开礼卡资料','Gift card details opened');
    }
  }

  function editPurchaseGift(index, key, value) {
    const gift = purchaseGifts[index];
    if (!gift) return;
    gift[key] = ['giftFace','amount'].includes(key) ? Number(value) : value;
    if (key === 'giftFace') {
      gift.amount = gift.giftFace;
      const amountInput = el('purchaseGiftRows').children[index]?.querySelector('[data-gift-amount]');
      if (amountInput) amountInput.value = gift.amount || '';
    }
    if (key === 'giftServiceId' && gift.giftKind === 'service') {
      const service = state.services.find(item => item.id === value);
      if (service) gift.amount = gift.giftFace = Number(service.price);
    }
    if (['giftType','giftKind','giftServiceId'].includes(key)) renderPurchaseGifts();
    else renderCheckoutAddons();
    updateCheckoutTotalDisplay();
  }

  function generatePurchaseGiftCode(index) {
    const code = 'GC-'+crypto.randomUUID();
    editPurchaseGift(index,'giftCode',code);
    const input = el('purchaseGiftRows').children[index]?.querySelector('[data-gift-code]');
    if (input) input.value = code;
  }
  window.generatePurchaseGiftCode = generatePurchaseGiftCode;

  function renderCheckoutAddons() {
    const gift = el('checkoutGiftAction'), member = el('checkoutMemberAction');
    if (!gift || !member) return;
    const count = purchaseGifts.length;
    const giftReady = count > 0 && validPurchases(purchaseGifts);
    gift.dataset.state = giftReady ? 'added' : count ? 'active' : 'idle';
    gift.setAttribute('aria-expanded', String(count > 0));
    el('checkoutGiftState').textContent = giftReady
      ? uiText(`${count} 张已加入 · `,`${count} added · `) + displayMoney(giftPurchaseTotal())
      : count ? uiText(`${count} 张 · 待填资料`,`${count} · Details needed`) : uiText('添加礼卡','Add a card');
    member.dataset.state = enrollmentMode ? 'active' : enrollment ? 'added' : 'idle';
    member.setAttribute('aria-expanded', String(enrollmentMode));
    el('checkoutMemberState').textContent = enrollmentMode ? uiText('正在填写','Editing details')
      : enrollment ? uiText('已加入 · ','Added · ') + displayMoney(enrollment.fee) : uiText('添加年会员','Add a membership');
  }

  function removePurchaseGift(i){purchaseGifts.splice(i,1);renderPurchaseGifts();updateCheckoutTotalDisplay();}
  function renderPurchaseGifts(){const e=escapeHTML;el('purchaseGiftRows').innerHTML=purchaseGifts.map((g,i)=>`<div class="card" style="margin:8px 0"><strong>${escapeHTML(uiText("礼卡","Gift card"))} ${i+1}</strong> <button onclick="removePurchaseGift(${i})"><span data-ui-key=26>删除</span></button><div class="inline-inputs"><select onchange="editPurchaseGift(${i},'giftType',this.value)"><option value="paper" ${g.giftType==='paper'?'selected':''}>${escapeHTML(uiText("纸质","Paper"))}</option><option value="digital" ${g.giftType==='digital'?'selected':''}>${escapeHTML(uiText("电子","Digital"))}</option></select><select onchange="editPurchaseGift(${i},'giftKind',this.value)"><option value="money" ${g.giftKind==='money'?'selected':''}>${escapeHTML(uiText("金额","Amount"))}</option><option value="service" ${g.giftKind==='service'?'selected':''}>${escapeHTML(uiText("项目","Service"))}</option></select>${g.giftKind==='service'?`<select onchange="editPurchaseGift(${i},'giftServiceId',this.value)"><option value="">${escapeHTML(uiText("选择项目","Select a service"))}</option>${state.services.map(x=>`<option value="${e(x.id)}" ${x.id===g.giftServiceId?'selected':''}>${e(x.name)}</option>`).join('')}</select>`:''}</div><label>${escapeHTML(uiText("编号","Code"))} <input data-gift-code maxlength="100" value="${e(g.giftCode)}" onchange="editPurchaseGift(${i},'giftCode',this.value)"></label><button onclick="generatePurchaseGiftCode(${i})">${escapeHTML(uiText("生成编号","Generate code"))}</button><div><label>${escapeHTML(uiText("面值 ($)","Face value ($)"))} <input type="number" min="0.01" step="0.01" value="${g.giftFace||''}" onchange="editPurchaseGift(${i},'giftFace',this.value)"></label><label>${escapeHTML(uiText("售价 ($)","Unit price ($)"))} <input type="number" min="0.01" step="0.01" data-gift-amount value="${g.amount||''}" onchange="editPurchaseGift(${i},'amount',this.value)"></label></div><label>${escapeHTML(uiText("购买人","Purchaser"))} <input value="${e(g.giftBuyer)}" onchange="editPurchaseGift(${i},'giftBuyer',this.value)"></label><label>${escapeHTML(uiText("Email","Email"))} <input type="email" value="${e(g.giftEmail)}" onchange="editPurchaseGift(${i},'giftEmail',this.value)"></label></div>`).join('');renderCheckoutAddons();}
  function giftCodeKey(value) { return String(value ?? '').trim().toLowerCase(); }

  function existingGiftCodes() {
    return new Set(state.serviceFees.map(entry => giftCodeKey(entry.giftCode)).filter(Boolean));
  }

  function validGiftAmount(amount) {
    return Number.isFinite(amount) && amount > 0 && Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
  }

  function validPurchases(rows) {
    const codes = existingGiftCodes();
    for (const gift of rows) {
      const code = giftCodeKey(gift.giftCode);
      if (!code || code.length > 100 || codes.has(code) || ![gift.amount,gift.giftFace].every(validGiftAmount)
        || (gift.giftKind === 'service' && !state.services.some(service => service.id === gift.giftServiceId))) return false;
      codes.add(code);
    }
    return true;
  }
  function allocatePurchases(payments,rows){const available=payments.filter(p=>['现金','银行卡','Venmo'].includes(p.method)).map(p=>({...p,left:Math.round(p.amount*100)}));const sales=[];for(const g of rows){let need=Math.round(g.amount*100);const parts=[];for(const p of available){const take=Math.min(need,p.left);if(take){parts.push({method:p.method,amount:take/100});p.left-=take;need-=take;}}if(need)return null;sales.push({...g,payments:parts});}const remaining=payments.map(p=>({...p,amount:Math.round(p.amount*100)}));for(const sale of sales)for(const part of sale.payments){let need=Math.round(part.amount*100);for(const p of remaining.filter(p=>p.method===part.method)){const take=Math.min(need,p.amount);p.amount-=take;need-=take;}}return {sales,servicePayments:remaining.filter(p=>p.amount>0).map(p=>({...p,amount:p.amount/100}))};}
  Object.assign(window,{openGiftPurchase,addPurchaseGift,editPurchaseGift,removePurchaseGift});
  function showCheckoutModal() {checkoutTipOverride=false;enrollment=null;renderEnrollment();el("coTipMethod").value="银行卡";purchaseGifts=[];renderPurchaseGifts();el('checkoutAddonAnnouncement').textContent='';
    selectedCheckoutMethod = '银行卡'; el('giftLookup').value='';el('giftDebitInput').value='';el('giftLookupResult').textContent=''; clearCheckoutConfirmation(); el('checkoutTips').innerHTML=[...new Map(checkoutCart.map(x=>[x.servingStaffId || x.staffId,x.servingStaffName || x.staffName]))].map(([id,name])=>`<label style="display:block;margin:6px">${escapeHTML(name)} <input class="co-tip" data-id="${escapeHTML(id)}" type="number" min="0" step="0.01" oninput="updateCheckoutTotalDisplay()"></label>`).join('');
    el('checkoutMemberSelect').replaceChildren(new Option('非会员',''));
    el('checkoutMemberSearch').value = '';
    searchCheckoutMembers();

    document.getElementById('splitRowsContainer').innerHTML = '';
    addSplitRow();
    addSplitRow();
    updateCheckoutTotalDisplay();
    document.getElementById('checkoutModal').classList.add('open');
  }

  function addSplitRow() {
    const container = document.getElementById('splitRowsContainer');
    const row = document.createElement('div');
    row.className = 'inline-inputs split-row';
    row.style.marginBottom = '6px';
    row.innerHTML = `
      <select class="split-method" onchange="updateSplitHint()">
        <option value="现金" data-ui-zh="💵 现金" data-ui-en="💵 Cash">💵 现金</option>
        <option value="银行卡" data-ui-zh="💳 银行卡" data-ui-en="💳 Card">💳 银行卡</option>
        <option value="Venmo">📱 Venmo</option>
        <option value="会员充值卡" data-ui-zh="👑 会员充值卡" data-ui-en="👑 Prepaid membership card">👑 会员充值卡</option>
        <option value="礼品卡" data-ui-zh="🎁 礼品卡" data-ui-en="🎁 Gift card">🎁 礼品卡</option>
        <option value="优惠券" data-ui-zh="🎟️ 优惠券" data-ui-en="🎟️ Coupon">🎟️ 优惠券</option>
      </select>
      <input type="number" class="split-amount" step="0.01" placeholder="金额 ($)" oninput="updateSplitHint()" style="width:120px;" />
      <button type="button" class="btn-outline btn-sm" onclick="this.parentElement.remove(); updateSplitHint();"><span data-ui-zh="删" data-ui-en="Remove">删</span></button>
      <div class="split-gift" hidden style="width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:9px">
        <label>${escapeHTML(uiText("礼卡编号","Code"))} <input class="split-gift-code" placeholder="输入或扫描编号" oninput="updateSplitHint()" onkeydown="if(event.key==='Enter'){event.preventDefault();updateSplitHint()}"></label>
        <button type="button" onclick="updateSplitHint()"><span data-ui-key=27>查询</span></button><div class="split-gift-result" aria-live="polite"></div>
      </div>
    `;
    container.appendChild(row);
    row.querySelector(".split-method").value=paymentMethods.find(methodEnabled)||"";
    updateSplitHint();
  }

  function getCurrentCheckoutPayable() {
    return serviceSubtotal()+giftPurchaseTotal()+enrollmentTotal();
  }

  function updateSplitHint() {
    clearCheckoutConfirmation();
    renderCheckoutSummary();
    document.querySelectorAll('.split-row').forEach(row=>{
      const panel=row.querySelector('.split-gift'), input=row.querySelector('.split-gift-code'), result=row.querySelector('.split-gift-result');
      panel.hidden=row.querySelector('.split-method').value!=='礼品卡';
      if(panel.hidden){input.value='';result.textContent='';return;}
      const g=giftByCode(input.value), amount=Number(row.querySelector('.split-amount').value);
      result.textContent=!input.value.trim()?'请输入礼卡编号':!g?'未找到礼卡':g.giftVoid?'已作废':giftBalance(g)<=0?'已核销':`${g.giftCode} · ${g.giftType==='paper'?'纸质':'电子'} · ${g.giftKind==='service'?'指定项目 · ':''}余额 $${giftBalance(g).toFixed(2)} · ${amount>0?(giftValid(g,amount,checkoutCart)?'扣款后 $'+(giftBalance(g)-amount).toFixed(2):'金额或项目不符'):'请输入扣款金额'}`;
    });
    const target = getCurrentCheckoutPayable();
    let entered = 0;
    document.querySelectorAll('.split-amount').forEach(inp => { entered += parseFloat(inp.value) || 0; });
    const fee = combinedFee(Array.from(document.querySelectorAll('.split-row')).map(row=>({method:row.querySelector('.split-method').value,amount:Number(row.querySelector('.split-amount').value)||0}))); 
    const diff = +(target - entered).toFixed(2);
    const hint = document.getElementById('splitRemainHint');
    if (!hint) return;
    if (Math.abs(diff) < 0.01) {
      hint.style.color = 'var(--success)';
      hint.textContent = `✓ 已分配 $${entered.toFixed(2)}，金额匹配`;
    } else {
      hint.style.color = 'var(--danger)';
      hint.textContent = `应收 $${target.toFixed(2)} · 已填 $${entered.toFixed(2)} · 差额 $${diff.toFixed(2)}`;
    }
    hint.textContent += ` · 手续费 $${fee.toFixed(2)} · 实收 $${(target + fee + tipTotal()).toFixed(2)}`;
  }

  function updateCheckoutTotalDisplay() {
    const memId = document.getElementById('checkoutMemberSelect')?.value;
    const member = enrollment?.member || state.members.find(m => m.id === memId);
    const discountValue = Math.max(0, Number(member && (!memberExpiry(member)||memberExpiry(member)>=todayStr()) ? member.discount||0 : 0));
    const fixedDiscount = member?.discountType === 'fixed';

    let rawTotal = 0;
    let finalTotal = 0;

    document.getElementById('checkoutItemsList').innerHTML = checkoutCart.map((item, idx) => {
      const raw = Number(item.customPrice ?? item.price ?? 0);
      const final = +Math.max(0, fixedDiscount ? raw - discountValue : raw * (1 - Math.min(100, discountValue) / 100)).toFixed(2);
      item.finalPrice = final;
      if (item.earlyEnded) item.commission = calcCommission(state.services.find(s => s.id === item.serviceId), raw);
      rawTotal += raw;
      finalTotal += final;
      const attribution = item.servingStaffId && item.servingStaffId!==item.staffId
        ? `<div class="co-muted">${escapeHTML(uiText('业绩归属','Performance credit'))} · ${escapeHTML(item.staffName)}</div>` : '';
      return `<div class="co-line"><div><strong>${escapeHTML(item.servingStaffName || item.staffName)} · ${escapeHTML(item.serviceName)}</strong>${attribution}<div class="co-muted">${item.earlyEnded ? '提前结束 · 实际 ' : '服务时长 · '}${Number(item.duration || 0)} 分钟</div>${item.earlyEnded ? `<label class="co-muted"><input type="checkbox" ${item.customPrice != null ? 'checked' : ''} onchange="toggleCustomCheckout(${idx},this.checked)">${escapeHTML(uiText("自定义金额","Custom amount"))}</label>${item.customPrice != null ? `<div><input type="number" min="0" step="0.01" value="${raw === 0 ? '' : raw.toFixed(2)}" onchange="setInlineCheckoutAmount(${idx},this.value)" style="width:120px" aria-label="自定义金额"></div>` : ''}` : ''}</div><div>${final < raw ? `<del class="co-muted">$${raw.toFixed(2)}</del> ` : ''}<strong>$${final.toFixed(2)}</strong></div></div>`;
    }).join('');

    const hintEl = document.getElementById('checkoutMemberHint');
    const cardBtn = document.getElementById('payMemberCardBtn');
    if (member) {
      const earnPts = calcCartEarnedPoints(checkoutCart);
      hintEl.textContent = `已关联会员【${member.name} · ${maskPhone(member.phone)}】享 ${memberDiscountLabel(member)} 优惠，卡余额 $${Number(member.balance).toFixed(2)}，预计得 +${earnPts} 积分`;
      cardBtn.disabled = Number(member.balance) < finalTotal || purchaseGifts.length>0 || !!enrollment;
    } else {
      hintEl.textContent = '选择会员可自动享受对应折扣、从充值卡扣款并累计积分';
      cardBtn.disabled = true;
    }

    renderCheckoutSummary();
    updateSplitHint();
  }

  function toggleCustomCheckout(idx, enabled) { const item=checkoutCart[idx]; if(!item?.earlyEnded)return; if(enabled)item.customPrice=Number(item.price);else delete item.customPrice;updateCheckoutTotalDisplay(); }
  function setInlineCheckoutAmount(idx,value) { const item=checkoutCart[idx]; if(!item?.earlyEnded)return; if(!/^\d+(\.\d{1,2})?$/.test(value)||!Number.isFinite(Number(value))){alert(uiText("请输入有效金额","Enter a valid amount."));updateCheckoutTotalDisplay();return;} item.customPrice=Number(value);updateCheckoutTotalDisplay(); }
  function customCheckoutAmount(idx, reset = false) {
    const item = checkoutCart[idx];
    if (!item?.earlyEnded) return;
    if (reset) delete item.customPrice;
    else {
      const input = prompt('自定义项目金额（会员折扣前，不含手续费） / Custom Amount', Number(item.customPrice ?? item.price).toFixed(2));
      if (input === null) return;
      if (!/^\d+(\.\d{1,2})?$/.test(input.trim()) || !Number.isFinite(Number(input))) return alert(uiText("请输入有效金额（最多两位小数）","Enter a valid amount (up to two decimal places)"));
      item.customPrice = Number(input);
    }
    updateCheckoutTotalDisplay();
  }

  const paymentMethods=['银行卡','现金','Venmo','会员充值卡','礼品卡','优惠券'];
  let squareSettingsSaving=false;
  function squareEnabled(){return legacyOwner() && state.paymentConfig?.squareEnabled!==false;}
  function methodEnabled(m){return state.paymentConfig?.methods?.[m]!==false;}
  function openPaymentSettings(){
    if(squareSettingsSaving)return alert(uiText("正在保存 Square 设置，请稍候","Saving Square settings"));
    if(currentUser?.uid!==ADMIN_UID||state.paymentPending||squareBusy)return alert(uiText("请先完成待处理交易","Complete pending transactions first."));
    const cfg=state.cardFeeConfig;
    showExtra(uiText("支付设置","Payment Settings"),`<div class="ps-panel"><div class="ps-head"><div><strong>${uiText("Square Terminal 自动收款","Square Terminal automatic payments")}</strong><small>Square Integration</small></div><label class="ps-switch"><input id="psSquare" type="checkbox" ${squareEnabled()?'checked':''} onchange="saveSquareToggle(this)"><span></span></label></div><small id="psModeHint"></small><p id="psSaveStatus" role="status" aria-live="polite"><span data-ui-key=28>自动收款开关即时保存</span></p>
    <section class="ps-device"><div class="ps-head"><div class="ps-terminal" aria-hidden="true"><svg viewBox="0 0 60 90" width="54" height="78"><rect x="8" y="3" width="44" height="84" rx="8" fill="#fff" stroke="#94a3b8"/><rect x="13" y="12" width="34" height="49" rx="3" fill="#172554"/><rect x="19" y="30" width="22" height="4" rx="2" fill="#93c5fd"/><rect x="21" y="71" width="18" height="4" rx="2" fill="#cbd5e1"/></svg></div><div style="flex:1"><strong>Square Terminal</strong><small><span data-ui-key=29>设备管理</span></small></div></div><div id="sqCloudInfo" class="ps-info" aria-live="polite">Firebase: Loading…</div><div id="sqDeviceInfo" class="ps-info"><span data-ui-key=30>正在读取配置</span></div><div class="ps-actions"><button onclick="sqDeviceAction('refresh')"><span data-ui-key=31>刷新</span></button><button onclick="squareDiagnostics()"><span data-ui-key=32>全面诊断</span></button><pre id="sqDiagnosticTrace" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto" aria-live="polite"></pre></div><div style="border:1px solid var(--border);border-radius:12px;padding:12px;display:grid;gap:10px"><strong><span data-ui-key=33>已配对设备</span></strong><button class="btn-primary ps-wide" onclick="sqDeviceAction('list')"><span data-ui-key=34>查询已配对设备</span></button><div id="sqDeviceList" aria-live="polite"><span data-ui-key=35>点击查询，无需手动填写 ID。</span></div><small><span data-ui-key=36>配对不代表在线。仅显示当前门店的 Terminal API 配对记录。</span></small></div><details><summary><span data-ui-key=37>手动配对与高级操作</span></summary><button class="btn-primary ps-wide" onclick="sqDeviceAction('pair')"><span data-ui-key=38>生成配对码</span></button><div id="sqPairInfo" class="ps-pair" aria-live="polite"></div><label class="ps-field">${uiText("设备配对记录 ID","Device code ID")} <input id="sqPairId" autocomplete="off"></label><div class="ps-actions"><button onclick="sqDeviceAction('status')"><span data-ui-key=39>查询配对</span></button><button class="btn-primary" onclick="sqDeviceAction('bind')"><span data-ui-key=40>绑定此设备</span></button></div><button class="ps-wide" onclick="sqDeviceAction('migrate')"><span data-ui-key=41>迁移旧版配置</span></button><small><span data-ui-key=42>迁移需要原配对记录 ID；不是 Device ID。无需重新配对。</span></small><button class="ps-wide btn-outline" style="color:#dc2626" onclick="sqDeviceAction('unbind')"><span data-ui-key=43>解除网站绑定</span></button><small>${uiText("绑定立即保存，不代表设备在线，也不会退出实体设备。","Binding is saved immediately. It does not indicate device availability or sign out the physical device.")}</small></details></section>
    <h3><span data-ui-key=44>支付方式</span></h3><div class="ps-methods">${paymentMethods.map((m,i)=>`<label><input type="checkbox" id="psM${i}" ${methodEnabled(m)?'checked':''}>${uiText(m,['Cash','Card','Venmo','Member balance','Gift card','Coupon'][i])}</label>`).join('')}</div>
    <h3><span data-ui-key=45>服务费</span></h3><div class="ps-fees"><label class="ps-field">${uiText("计算方式","Mode")}<select id="psFeeMode" onchange="psPreview()"><option value="off" ${cfg.mode==='off'?'selected':''}>${uiText("关闭","Disabled")}</option><option value="fixed" ${cfg.mode==='fixed'?'selected':''}>${uiText("固定金额","Fixed ($)")}</option><option value="percent" ${cfg.mode==='percent'?'selected':''}>${uiText("百分比","Percentage (%)")}</option></select></label><label class="ps-field" id="psFeeField">${uiText("数值","Value")}<input id="psFeeValue" type="number" min="0" step="0.01" value="${Number(cfg.value)||''}" oninput="psPreview()"></label><div class="ps-example"><span>${uiText("$100 银行卡交易示例","$100 card transaction example")}</span><strong id="psFeePreview"></strong></div><small>${uiText("每笔银行卡交易一次。启用前确认卡种及当地法规允许收费。","Once per card transaction. Before enabling, verify card type and local surcharge rules.")}</small></div><button class="btn-primary ps-wide" onclick="savePaymentSettings()"><span data-ui-key=46>保存设置</span></button></div>`);
    psPreview();
    sqDeviceAction('refresh');
  }
  function psPreview(){const mode=el('psFeeMode').value,v=Math.max(0,Number(el('psFeeValue').value)||0);el('psFeeField').hidden=mode==='off';el('psFeePreview').textContent='$'+(100+(mode==='off'?0:v)).toFixed(2);el('psModeHint').textContent=el('psSquare').checked?uiText("自动收款","Square Terminal automatic payments"):uiText("Square 已关闭：结账直接记账","Square off: checkout records directly");}
  window.psPreview=psPreview;
  async function saveSquareToggle(input){
    const previous = !input.checked;
    const enabled = !!input.checked;
    const session = sessionVersion;
    const status = el('psSaveStatus');
    const report = (msg) => { if (status?.isConnected) status.textContent = systemMessage(msg,activeLocale); };
    const withTimeout = (promise, ms, message) => Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))
    ]);

    if (squareSettingsSaving || !legacyOwner() || state.paymentPending || squareBusy ||
        !initialCloudLoaded || !cloudEnabled) {
      input.checked = previous;
      psPreview();
      return alert(uiText("当前无法修改 Square 设置","Settings unavailable"));
    }
    if (enabled && !methodEnabled('银行卡')) {
      input.checked = previous;
      psPreview();
      return alert(uiText("请先启用银行卡并保存支付方式","Enable and save card payments first"));
    }
    if (!enabled && !confirm(uiText("关闭 Square 后，银行卡结账将只做手动收款记录，不再发送到 Square Terminal。继续？","Turn off Square Terminal and record card payments manually?"))) {
      input.checked = previous;
      psPreview();
      return;
    }

    squareSettingsSaving = true;
    input.disabled = true;
    report('正在保存 Square 设置… / Saving Square settings…');
    let changed = false;
    let timedOut = false;

    try {
      // Only enabling Square needs a live Square API check. Turning it off must
      // never call Square; saveState already serializes behind any prior cloud write.
      if (enabled) {
        await withTimeout(
          squareCall('/locations'),
          20000,
          '连接 Square 超时，请检查网络后重试 / Square connection timed out'
        );
      }

      if (session !== sessionVersion || !legacyOwner() || state.paymentPending ||
          squareBusy) {
        throw new Error('会话或支付状态已变化 / Session or payment changed');
      }

      state.paymentConfig = { ...state.paymentConfig, squareEnabled: enabled };
      changed = true;
      clearCheckoutConfirmation();
      addAudit('Square 自动收款', enabled ? 'Enabled' : 'Disabled');

      const savePromise = saveState();
      const saved = await withTimeout(
        savePromise,
        30000,
        '云端保存超过30秒仍未返回。保存结果尚未确认，请刷新页面核对后再操作。 / Cloud save timed out after 30 seconds. The result is unknown; refresh and verify before retrying.'
      );

      if (!saved) throw new Error('云端未确认保存 / Cloud save not confirmed');
      if (session !== sessionVersion) return;

      report('已保存至云端 / Saved to cloud');
    } catch (e) {
      timedOut = /timed out|超过30秒|超时/i.test(String(e?.message || e));
      if (session === sessionVersion) {
        // A timeout means the Firestore request may still finish in the background.
        // Keep the selected value in memory and explicitly tell the owner to verify.
        if (!timedOut && changed) {
          state.paymentConfig = { ...state.paymentConfig, squareEnabled: previous };
          input.checked = previous;
        }
        report(timedOut
          ? '保存超时，云端结果待确认 / Save timed out; cloud result unknown'
          : '保存失败，请刷新核对 / Save failed; refresh to verify');
        alert(e?.message || '保存失败 / Save failed');
      }
    } finally {
      squareSettingsSaving = false;
      if (session === sessionVersion && input.isConnected) {
        input.disabled = false;
        if (!timedOut) input.checked = squareEnabled();
        psPreview();
      }
      if (session === sessionVersion && el('checkoutModal')?.classList.contains('open')) {
        renderCheckoutSummary();
      }
    }
  }
  window.saveSquareToggle=saveSquareToggle;
  async function savePaymentSettings(){
    if(squareSettingsSaving)return alert(uiText("正在保存 Square 设置，请稍候","Saving Square settings"));
    if(currentUser?.uid!==ADMIN_UID||state.paymentPending||squareBusy||!initialCloudLoaded)return alert(uiText("当前无法修改支付设置","Payment settings cannot be changed now."));
    const methods=Object.fromEntries(paymentMethods.map((m,i)=>[m,el('psM'+i).checked]));
    if(!Object.values(methods).some(Boolean))return alert(uiText("至少启用一种支付方式","Enable at least one payment method."));
    const enabled=squareEnabled();
    if(enabled&&!methods['银行卡'])return alert(uiText("开启 Square 需要启用银行卡","Card payments must be enabled to turn on Square"));
    if(enabled&&!squareEnabled()){try{await squareCall('/locations');}catch(e){return alert(uiText("连接失败","Connection failed")+': '+e.message);}}
    const mode=el('psFeeMode').value,value=Number(el('psFeeValue').value);if(!['off','fixed','percent'].includes(mode)||!Number.isFinite(value)||value<0||(mode==='percent'&&value>100))return alert(uiText("服务费数值无效","Invalid service fee."));if(mode!=='off'&&value>0&&!confirm(uiText("请确认收费符合当地法律及卡组织规定；借记卡和预付卡不得按信用卡附加费处理。","Ensure fees comply with local laws and card-network rules. Debit and prepaid cards must not be treated as credit-card surcharges.")))return;state.paymentConfig={squareEnabled:enabled,methods};state.cardFeeConfig={mode,value:mode==='off'?0:value};
    clearCheckoutConfirmation();addAudit('支付设置',JSON.stringify(state.paymentConfig));
    if(await saveState()){closeModal('extraModal');renderAll();}else alert(uiText("设置未确认保存，请刷新核对","Save not confirmed. Refresh and verify."));
  }
  Object.assign(window,{openPaymentSettings,savePaymentSettings});
  function configureCardFee() {
    if (state.role !== 'boss') return;
    const cfg = state.cardFeeConfig;
    const mode = prompt(uiText("手续费模式：1 = 固定金额，2 = 百分比，0 = 关闭","Fee mode: 1 = fixed amount, 2 = percentage, 0 = off"), cfg.mode === 'fixed' ? '1' : cfg.mode === 'percent' ? '2' : '0');
    if (mode === null) return;
    if (!['0','1','2'].includes(mode)) return alert(uiText("请选择 0、1 或 2","Select 0, 1 or 2."));
    const input = mode === '0' ? '0' : prompt(mode === '1' ? '每笔固定手续费 ($)' : '银行卡手续费百分比 (%)', String(cfg.value));
    if (input === null) return;
    const value = Number(input);
    if (!/^\d+(\.\d{1,2})?$/.test(input.trim()) || !Number.isFinite(value) || (mode === '2' && value > 100)) return alert(uiText("请输入有效数值","Enter a valid number."));
    state.cardFeeConfig = { mode: mode === '1' ? 'fixed' : mode === '2' ? 'percent' : 'off', value };
    addAudit('修改银行卡手续费', JSON.stringify(state.cardFeeConfig));
    saveState();
    updateSplitHint();
  }

  function confirmManualFee(method,amount){
    if(currentUser?.uid!==ADMIN_UID||!initialCloudLoaded||state.paymentPending||squareBusy||!methodEnabled(method)) {alert(uiText("当前无法收款或支付方式已关闭","Payment unavailable or method disabled."));return null;}
    const fee=cardFeeFor({method,amount});
    if(!confirm(`原金额 / Subtotal $${amount.toFixed(2)}\n服务费 / Service Fee $${fee.toFixed(2)}\n实收 / Total $${(amount+fee).toFixed(2)}\n确认已实际收款？ / Confirm payment received${method==='银行卡'?' (external terminal, no automatic charge)':''}`))return null;
    return fee;
  }
  function recordManualFee(fee,date,note){if(fee>0)state.serviceFees.push({id:'sf_card_'+crypto.randomUUID(),date,category:'银行卡手续费',payMethod:'银行卡',amount:fee,note});}
  function cardFeeFor(p) {
    if (p.method !== '银行卡' || p.amount <= 0) return 0;
    const cfg = state.cardFeeConfig;
    const value = Number(cfg.value);
    if (!Number.isFinite(value) || value < 0) return 0;
    return +(cfg.mode === 'fixed' ? value : cfg.mode === 'percent' ? p.amount * value / 100 : 0).toFixed(2);
  }

  function confirmCheckoutPayments(payments) {
    if (!checkoutTipOverride) {
      const active=payments.filter(payment=>payment.amount>0);
      const preferred=active.find(payment=>payment.method===selectedCheckoutMethod) || active[0];
      if(preferred) syncCheckoutTip(preferred.method);
    }
    if(squareSettingsSaving)return alert(uiText("正在保存 Square 设置，请稍候","Saving Square settings"));
    if (!currentUser || currentUser.uid !== ADMIN_UID || !initialCloudLoaded || !cloudEnabled) return alert(uiText("云端不可用，无法结账","Cloud unavailable; checkout cannot proceed."));
    if (!(checkoutCart.length||purchaseGifts.length||enrollment) || checkoutCart.some(it => it.timerId && !state.timers.some(t => t.id === it.timerId))) return alert(uiText("服务已变更，请重新打开结账","Service changed. Reopen checkout."));
    if(payments.some(p=>!methodEnabled(p.method))||(tipTotal()>0&&!methodEnabled(el("coTipMethod").value)))return alert(uiText("支付方式已停用","Payment method disabled."));
    if(enrollment && (payments.some(p=>p.method==='会员充值卡')||el('coTipMethod').value==='会员充值卡'&&tipTotal()>0))return alert(uiText("新会员不可使用储值余额支付","New members cannot pay using stored balance"));
    if(!validTips())return alert(uiText("小费金额无效","Invalid tip amount.")); const gifts=payments.filter(p=>p.method==='礼品卡');
    if(el('coTipMethod').value==='礼品卡'&&tipTotal()>0&&gifts.length!==1)return alert(uiText("礼卡小费须指定唯一一张礼卡；多张礼卡时请选择其他小费方式","Gift card tips require exactly one gift card; otherwise choose another tip method."));
    for(const p of gifts){p.giftDebit=+(p.amount+(el('coTipMethod').value==='礼品卡'?tipTotal():0)).toFixed(2);}
    if(!validateGiftPayments(payments,checkoutCart,el('coTipMethod').value,tipTotal()))return alert(uiText("礼卡编号重复、无效、余额不足或项目不符","Duplicate or invalid gift card, insufficient balance, or service mismatch."));

    if(!validPurchases(purchaseGifts)||!allocatePurchases(payments,[...enrollmentRows(enrollment),...purchaseGifts]))return alert(uiText("礼卡编号或金额无效，购买新礼卡须使用现金、银行卡或 Venmo","Invalid gift card number or amount. New gift cards require cash, card or Venmo."));
    const fee = combinedFee(payments);
    const total = getCurrentCheckoutPayable();
    pendingCheckout = {payments, fee, total, signature: checkoutSignature()};
    document.getElementById('coConfirmDetails').innerHTML = payments.map(p=>`<div><span>${escapeHTML(p.method+(p.giftId?' · '+(state.serviceFees.find(g=>g.id===p.giftId)?.giftCode||''):''))}</span><strong>$${(p.amount).toFixed(2)}</strong></div>`).join('')+`<div><span>${escapeHTML(uiText("项目合计","Service total"))}</span><span>$${total.toFixed(2)}</span></div><div><span>${escapeHTML(uiText("小费","Tips"))}</span><span>$${tipTotal().toFixed(2)} (${escapeHTML(el("coTipMethod").value)})</span></div><div><span><span data-ui-key=47>服务费</span></span><span>$${fee.toFixed(2)}</span></div><div class="co-total"><span>${escapeHTML(uiText("确认实收","Confirm payment"))}</span><span>$${(total+fee+tipTotal()).toFixed(2)}</span></div>`;
    const cardSelected=payments.some(p=>p.method==='银行卡')||(tipTotal()>0&&el('coTipMethod').value==='银行卡');
    el('coCommitPayment').textContent=(cardSelected&&squareEnabled())?'发送至 Square Terminal / Send to Terminal':'直接收款并记账 / Collect & Record';
    const panel=document.getElementById('coConfirm');panel.hidden=false;panel.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function checkoutSignature(){return JSON.stringify([checkoutCart,purchaseGifts,enrollment,tipEntries(),el("coTipMethod").value,state.cardFeeConfig,state.paymentConfig,state.bookingRewardRule,el('checkoutMemberSelect').value,state.members.find(m=>m.id===el('checkoutMemberSelect').value),checkoutCart.map(it=>{const t=state.timers.find(t=>t.id===it.timerId);if(!t)return null;const {status,bellPlayed,checked,...stable}=t;return stable;}),el('entryDate').value,el('giftLookup').value,el('giftDebitInput').value,el('giftRemainder').value,[...document.querySelectorAll('.split-row')].map(r=>[r.querySelector('.split-method').value,r.querySelector('.split-amount').value,r.querySelector('.split-gift-code').value]),state.serviceFees.filter(g=>g.giftCode)]);}
  function checkoutStaffMatches(item,timer) {
    return !!timer && item.staffId===timerCredit(timer).id && (item.servingStaffId || item.staffId)===timer.staffId;
  }
  async function commitCheckoutConfirmation(){
    if (confirmedStartBusy) return alert(uiText('请等待当前服务更新完成。','Wait for the service update to finish.'));
    if(squareSettingsSaving)return alert(uiText("正在保存 Square 设置，请稍候","Saving Square settings"));
    const p=pendingCheckout;if(!p)return;
    if(!currentUser || currentUser.uid!==ADMIN_UID || !initialCloudLoaded || !cloudEnabled || p.signature!==checkoutSignature()){clearCheckoutConfirmation();return alert(uiText("结账信息或云端状态已变化，请重新核对","Checkout or cloud status changed. Verify again."));}
    if (squareBusy || state.paymentPending || localStorage.getItem(squarePendingKey)) return alert(uiText("存在未核对 Square 支付，请先查状态","Reconcile pending payment"));
    if(p.payments.some(x=>!methodEnabled(x.method))||(tipTotal()>0&&!methodEnabled(el('coTipMethod').value)))return alert(uiText("支付方式已停用","Payment method disabled."));
    try{
      const ids=[...new Set(checkoutCart.map(x=>x.timerId).filter(Boolean))];
      await Promise.all(ids.map(async id=>{const rid='r_'+encodeURIComponent(id);const [live,marker]=await Promise.all([getDocFromServer(opRef('timers',rid)),getDocFromServer(doc(db,'businesses',activeStoreCode,'cancelledSessions',rid))]);if(!live.exists()||marker.exists())throw Error('服务已取消或结账 / Service already removed');
      if (!checkoutCart.filter(it=>it.timerId===id).every(it=>checkoutStaffMatches(it,live.data().record))) {
        invalidateTimerCheckout(id);
        throw Error(uiText('按摩师或业绩归属已变化，请重新打开结账。','The therapist or performance credit changed. Reopen checkout.'));
      }}));
    }catch(e){clearCheckoutConfirmation();return alert(uiText("无法确认服务状态","Cannot verify service")+': '+e.message);}
    if(pendingCheckout!==p||p.signature!==checkoutSignature())return alert(uiText("结账信息已变化","Checkout changed"));
    const hasCard=p.payments.some(x=>x.method==='银行卡')||(tipTotal()>0&&el('coTipMethod').value==='银行卡');
    if(hasCard&&squareEnabled())return squareCheckout(p);
    // Square is disabled: record the selected tender directly without showing
    // a Square Terminal action or an extra external-terminal confirmation.
    clearCheckoutConfirmation();await finalizeOrderCheckout(p.payments,p.fee);
  }

  async function finalizeOrderCheckout(payments, cardFee = 0, square = null, frozen = null) {
    const orderStart = state.orders.length;
    const cart=frozen?.cart||checkoutCart; const tips=frozen?.tips||tipEntries(); const tipMethod=frozen?.tipMethod||el('coTipMethod').value; const tipsTotal=tips.reduce((n,t)=>n+t.amount,0);
    const dateVal = frozen?.date || el('entryDate').value || todayStr();
    const memId = frozen?.memberId ?? el('checkoutMemberSelect').value;
    const enrolled=frozen?frozen.enrollment:enrollment;
    const member = enrolled?.member || state.members.find(m => m.id === memId);
    if(enrolled && state.members.some(m=>m.phone===member.phone))return alert(uiText("会员已存在，请核对交易","Member already exists. Verify the transaction."));
    const purchases=frozen?.purchases|| (frozen?[]:purchaseGifts);const totalPayable=serviceSubtotal(cart);const fullPayments=payments;const allocation=allocatePurchases(payments,[...enrollmentRows(enrolled),...purchases]);if(!validPurchases(purchases)||!allocation||Math.round(payments.reduce((n,p)=>n+p.amount,0)*100)!==Math.round((totalPayable+giftPurchaseTotal(purchases)+enrollmentTotal(enrolled))*100))return alert(uiText("礼卡或订单金额已变化","Gift card or order amount changed."));payments=allocation.servicePayments;if(!payments.length&&cart.length)payments=[{method:'现金',amount:0}];

    if(tipMethod==='礼品卡'&&tipsTotal>0&&!payments.some(p=>p.method==='礼品卡'))return alert(uiText("礼卡小费需要同时使用礼卡支付项目","Gift card tips require gift card payment for the service."));
    if(!validateGiftPayments(payments,cart,tipMethod,tipsTotal))return alert(uiText("礼卡余额或状态已变化","Gift card balance or status changed."));
    const memberCardCharge = payments.filter(p => p.method === '会员充值卡').reduce((s, p) => s + p.amount, 0)+(tipMethod==='会员充值卡'?tipsTotal:0);
    if (memberCardCharge > 0) {
      if(enrolled)return alert(uiText("新会员不可使用储值余额支付","New members cannot pay using stored balance"));
      if (!member) return alert(uiText("使用会员充值卡扣款前，请先选择关联会员！","Select the associated member before charging their prepaid balance."));
      if (Number(member.balance) < memberCardCharge) return alert(uiText("会员充值卡余额不足！","Insufficient member balance."));
      member.balance = +((Number(member.balance) - memberCardCharge).toFixed(2));
    }

    for(const giftPayment of payments.filter(p=>p.method==='礼品卡')){const g=state.serviceFees.find(x=>x.id===giftPayment.giftId);if(!g||!giftPayment.giftDebit||giftBalance(g)<giftPayment.giftDebit)return alert(uiText("礼卡核销失败，请重新核对","Gift card redemption failed. Verify again."));g.giftRedemptions??=[];g.giftRedemptions.push({id:crypto.randomUUID(),amount:giftPayment.giftDebit,date:dateVal,at:Date.now(),remaining:Math.round((giftBalance(g)-giftPayment.giftDebit)*100)/100,items:cart.map(i=>({serviceId:i.serviceId||'',serviceName:i.serviceName,staffName:i.staffName,timerId:i.timerId||''}))});}
    if(enrolled){state.members.unshift(member);const sale=allocation.sales.shift();for(const [i,part] of sale.payments.entries())state.serviceFees.push({id:'sf_mem_'+member.id+'_'+i,date:dateVal,category:'会员费',payMethod:part.method,amount:part.amount,note:member.name,...(square?{squareCheckoutId:square.id}:{})});}
    const rewardRule = frozen ? frozen.bookingRewardRule : state.bookingRewardRule;
    function checkoutReward(item) {
      const reward = bookingRequestReward(rewardRule,item);
      if (!reward) return {};
      return {bookingRequestReward:{...reward,service:state.services.find(s=>s.id===item.serviceId)?.name || uiText('服务','Service')}};
    }
    const finishedTimerIds = new Set();
    const baseTs = Date.now();
    const payLabel = payments.length === 1
      ? payments[0].method
      : `拆分(${payments.map(p => `${p.method}$${p.amount.toFixed(0)}`).join('+')})`;

    // 若为拆分支付，按各支付方式占比拆分记录到订单中，保证总营收分项(现金/卡/Venmo/礼卡/优惠券)完全精准
    if (payments.length === 1) {
      cart.forEach((item, idx) => {
        const actualPrice = Number(item.finalPrice ?? item.price ?? 0);
        state.orders.push({
          id: `ord_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          date: dateVal, dispatchKey: `${baseTs}_${idx}`,
          serviceStart: state.timers.find(t=>t.id===item.timerId)?.startTime ?? null,
          serviceEnd: item.timerId ? Math.min(state.timers.find(t=>t.id===item.timerId)?.endTime ?? baseTs, baseTs) : null,
          checkoutAt: baseTs, memberId: member?.id ?? null, memberName: member?.name ?? null,
          historyServiceName: item.serviceName, historyVersion: 1,
          groupId: item.groupId || '',
          staffId: item.staffId,
          staffName: item.staffName,
          serviceId: item.serviceId,
          serviceName: member ? `${item.serviceName} [会员:${member.name}]` : item.serviceName,
          price: actualPrice,
          commission: Number(item.commission || 0),
          duration: Number(item.duration || 0),
          ...checkoutReward(item),
          payMethod: payments[0].method
        });
        if (item.timerId) finishedTimerIds.add(item.timerId);
      });
    } else {
      cart.forEach((item, idx) => {
        const itemPrice = Number(item.finalPrice ?? item.price ?? 0);
        const ratio = totalPayable > 0 ? (itemPrice / totalPayable) : (1 / cart.length);
        payments.forEach((p, pIdx) => {
          const prior = cart.slice(0, idx).reduce((sum, it) => sum + Number(it.finalPrice ?? it.price ?? 0), 0);
          const partPrice = totalPayable > 0 ? (Math.round(p.amount * 100 * (prior + itemPrice) / totalPayable) - Math.round(p.amount * 100 * prior / totalPayable)) / 100 : 0;
          const prevPay = payments.slice(0, pIdx).reduce((sum, x) => sum + x.amount, 0);
          const comm = Number(item.commission || 0);
          const partComm = totalPayable > 0 ? (Math.round(comm * 100 * (prevPay + p.amount) / totalPayable) - Math.round(comm * 100 * prevPay / totalPayable)) / 100 : 0;
          state.orders.push({
            id: `ord_${baseTs}_${idx}_${pIdx}_${Math.random().toString(36).slice(2, 6)}`,
            date: dateVal, dispatchKey: `${baseTs}_${idx}`,
          serviceStart: state.timers.find(t=>t.id===item.timerId)?.startTime ?? null,
          serviceEnd: item.timerId ? Math.min(state.timers.find(t=>t.id===item.timerId)?.endTime ?? baseTs, baseTs) : null,
          checkoutAt: baseTs, memberId: member?.id ?? null, memberName: member?.name ?? null,
          historyServiceName: item.serviceName, historyVersion: 1,
            groupId: item.groupId || '',
            staffId: item.staffId,
            staffName: item.staffName,
            serviceId: item.serviceId,
            serviceName: `${item.serviceName} [${payLabel}]`,
            price: partPrice,
            commission: partComm,
            duration: pIdx === 0 ? Number(item.duration || 0) : 0,
            ...(pIdx===0 ? checkoutReward(item) : {}),
            payMethod: p.method
          });
        });
        if (item.timerId) finishedTimerIds.add(item.timerId);
      });
    }

    let memberSummaryText = '';
    if (member) {
      const earnedPts = calcCartEarnedPoints(cart);
      member.points = Number(member.points || 0) + earnedPts;
      memberSummaryText = `${member.name} · 剩余余额 $${member.balance.toFixed(2)} · 本次+${earnedPts}分 (总${member.points}分)`;
    }

    if (cardFee > 0) state.serviceFees.push({ id: 'sf_card_' + baseTs, date: dateVal, category: '银行卡手续费', payMethod: '银行卡', amount: +cardFee.toFixed(2), note: '结账 RC-' + baseTs.toString().slice(-6) });
    for(const t of tips.filter(t=>t.amount>0)){const emp=state.employees.find(e=>e.id===t.id);state.tips.push({id:crypto.randomUUID(),date:dateVal,staffId:t.id,staffName:emp?.name||'',type:tipMethod+'小费',amount:t.amount,note:'结账小费'});}
    for(const g of allocation.sales){state.serviceFees.push({...g,id:'sf_gift_'+g.id,category:'销售礼卡',date:dateVal,giftCode:g.giftCode.trim(),giftRedemptions:[],payMethod:g.payments.length===1?g.payments[0].method:'拆分('+g.payments.map(p=>p.method+' $'+p.amount.toFixed(2)).join('+')+')',note:'RC-'+baseTs.toString().slice(-6),...(square?{squareCheckoutId:square.id}: {})});}
    const receiptPayload = {
      receiptNo: 'RC-' + baseTs.toString().slice(-6),
      time: nowStr(),
      title: '门店服务消费收据',
      items: cart.map(it => ({ name: `${it.serviceName} (${it.servingStaffName || it.staffName})`, serviceName:it.serviceName, staffName:it.servingStaffName || it.staffName, amount: Number(it.finalPrice ?? it.price ?? 0) })),
      totalPaid: +(totalPayable + giftPurchaseTotal(purchases) + enrollmentTotal(enrolled) + cardFee + tipsTotal).toFixed(2),
      payments: [...fullPayments.map(p=>({...p})),...(tipsTotal?[{method:tipMethod+"小费",amount:tipsTotal}]:[]),...(cardFee?[{method:"银行卡手续费",amount:cardFee}]:[])],
      memberInfo: memberSummaryText
    };
    if(enrolled)receiptPayload.items.push({name:member.tierLabel,amount:enrolled.fee});
    enrollment=null;
    for(const g of purchases)receiptPayload.items.push({name:"礼卡 / Gift card "+g.giftCode,amount:g.amount});
    purchaseGifts=[];
    if(tipsTotal)receiptPayload.items.push({name:"小费",amount:tipsTotal});
    if (cardFee > 0) receiptPayload.items.push({ name: '银行卡手续费 / Service fee', amount: +cardFee.toFixed(2) });
    for(const o of state.orders.slice(orderStart)){o.paymentProvider=square?'square_terminal':o.payMethod==='银行卡'?'manual_card':'manual';}
    if(square){receiptPayload.squareCheckoutId=square.id;receiptPayload.squarePaymentIds=square.payment_ids; for(const o of state.orders.slice(orderStart)){o.squareCheckoutId=square.id;o.squarePaymentIds=square.payment_ids;}}
    state.receipts.unshift(receiptPayload);
    if (state.receipts.length > 100) state.receipts.pop();

    if (finishedTimerIds.size) {
      for(const t of state.timers.filter(t=>finishedTimerIds.has(t.id))){if(t.endTime>Date.now())t.endTime=Date.now();trackTimer(t);}
      state.timers = state.timers.filter(t => !finishedTimerIds.has(t.id));
    }

    checkoutCart = [];
    closeModal('checkoutModal');
    if(frozen)state.paymentPending=null;
    const saved=await saveState();
    renderAll();
    if(saved){showReceiptModal(receiptPayload);if(enrolled?.member.contract?.memberEmail&&MAIL_ENDPOINT&&legacyOwner())sendContractMail(member.id).catch(e=>alert(e.message));}
    return saved;
  }

  function completeCheckout(payMethod) {
    if (!(checkoutCart.length||purchaseGifts.length||enrollment)) return;
    const total = getCurrentCheckoutPayable();
    if(payMethod==='礼品卡'){const amount=Number(el('giftDebitInput').value);if(!Number.isFinite(amount)||amount<=0||amount>total||Math.abs(amount*100-Math.round(amount*100))>1e-6)return alert(uiText("请输入有效礼卡扣款金额","Enter a valid gift card redemption amount"));const rest=+(total-amount).toFixed(2);return confirmCheckoutPayments([{method:payMethod,amount,giftId:findGift()?.id||''},...(rest?[{method:el('giftRemainder').value,amount:rest}]:[])]);} confirmCheckoutPayments([{ method: payMethod, amount: +total.toFixed(2) }]);
  }

  function completeSplitCheckout() {
    if (!requireMerchantPlan('business')) return;
    if (!(checkoutCart.length||purchaseGifts.length||enrollment)) return;
    const target = getCurrentCheckoutPayable();
    const payments = [];
    for(const row of document.querySelectorAll('.split-row')) {
      const method = row.querySelector('.split-method').value;
      const amount = Number(row.querySelector('.split-amount').value);
      if(!Number.isFinite(amount)||amount<0||Math.abs(amount*100-Math.round(amount*100))>1e-6)return alert(uiText("请输入有效拆分金额","Enter a valid split payment amount"));
      if(method==='礼品卡'&&amount<=0)return alert(uiText("请输入礼卡扣款金额","Enter the gift card redemption amount."));
      if (amount > 0) payments.push({ method, amount: +amount.toFixed(2), ...(method==='礼品卡'?{giftId:giftByCode(row.querySelector('.split-gift-code').value)?.id||''}:{}) });
    }
    if (!payments.length) return alert(uiText("请填写拆分支付金额","Enter the split payment amount"));
    const sum = payments.reduce((s, p) => s + p.amount, 0);
    if (Math.round(sum * 100) !== Math.round(target * 100)) {
      return alert(`拆分金额合计 ($${sum.toFixed(2)}) 与应收总额 ($${target.toFixed(2)}) 不一致！`);
    }
    confirmCheckoutPayments(payments);
  }

  function receiptItemLabel(item,cfg) {
    if (item.serviceName==null && item.staffName==null) return item.name;
    if (cfg.serviceName===false) {
      const label = uiText('服务项目','Service');
      return cfg.staff!==false && item.staffName ? `${label} (${item.staffName})` : label;
    }
    return cfg.staff===false ? (item.serviceName || item.name) : item.name;
  }

  function showReceiptModal(rc) {
    const paper=el('receiptPrintArea'), cfg=state.receiptSettings||{}, width=Math.max(40,Math.min(216,Number(cfg.width)||80));paper.style.width=width+'mm';paper.style.maxWidth='100%';paper.style.boxSizing='border-box';paper.style.padding='3mm';
    paper.innerHTML = `
      <div style="text-align:center; border-bottom:1px dashed #64748b; padding-bottom:8px; margin-bottom:8px;">
        ${cfg.logo&&safeHttps(state.storeBrand?.logo)?`<img src="${escapeHTML(state.storeBrand.logo)}" style="max-width:90%;max-height:65px" alt="Logo">`:""}<div style="font-size:16px; font-weight:800;">${escapeHTML(cfg.name||state.businessProfile?.name||"SPA & WELLNESS")}</div>
        <div>${escapeHTML(rc.title || uiText("消费收据","Receipt"))}</div>
        <div style="font-size:11px; color:#475569;">${uiText("单号:","Receipt no:")} ${escapeHTML(rc.receiptNo)} · ${escapeHTML(rc.time)}</div>
      </div>
      <div style="border-bottom:1px dashed #64748b; padding-bottom:8px; margin-bottom:8px;">
        ${(state.receiptSettings?.items===false?[]:rc.items).map(it => `<div style="display:flex; justify-content:space-between; margin:4px 0;"><span>${escapeHTML(receiptItemLabel(it,cfg))}</span><span>${escapeHTML(displayMoney(Number(it.amount)))}</span></div>`).join('')}
      </div>
      <div style="display:flex; justify-content:space-between; font-weight:800; font-size:15px; margin-bottom:6px;">
        <span><span data-ui-key=48>${uiText("实付合计","Total paid")}</span></span>
        <span>${escapeHTML(displayMoney(Number(rc.totalPaid)))}</span>
      </div>
      <div style="font-size:12px; margin-bottom:8px;">
        ${state.receiptSettings?.payments===false?"":uiText("支付明细：","Payments: ")}${(state.receiptSettings?.payments===false?[]:rc.payments).map(p => `${escapeHTML(p.method)} ${escapeHTML(displayMoney(Number(p.amount)))}`).join(' ｜ ')}
      </div>
      ${rc.memberInfo && state.receiptSettings?.member!==false ? `<div style="background:#f8fafc; padding:6px; border:1px solid #e2e8f0; font-size:12px; margin-bottom:8px;">👑 ${uiText("会员信息：","Member information: ")}${escapeHTML(rc.memberInfo)}</div>` : ''}
      <div style="text-align:center; font-size:11px; color:#64748b; margin-top:10px;">${escapeHTML(state.receiptSettings?.footer??uiText("感谢光临","Thank you for visiting!"))}</div>
    `;
    document.getElementById('receiptModal').classList.add('open');
  }

  function printOrderReceipt(orderId) {
    const o = state.orders.find(x => x.id === orderId);
    if (!o) return;
    showReceiptModal({
      receiptNo: o.id.slice(-8).toUpperCase(),
      time: o.date,
      title: uiText("补打服务消费收据","Service receipt (reprint)"),
      items: [{ name: `${o.serviceName} (${o.staffName})`, serviceName:o.serviceName, staffName:o.staffName, amount: o.price }],
      totalPaid: o.price,
      payments: [{ method: o.payMethod, amount: o.price }],
      memberInfo: ''
    });
  }

  /* =========================================================
     第5、6、7、8项：门店总营收、项目统计、门店净利润与任意支出录入
  ========================================================= */
  function openCardCouponModal() {
    document.getElementById('cfgCountGiftCardSale').checked = !!state.revenueRules.countGiftCardSale;
    document.getElementById('cfgCountGiftCardUse').checked = !!state.revenueRules.countGiftCardUse;
    document.getElementById('cfgCountCouponSale').checked = !!state.revenueRules.countCouponSale;
    document.getElementById('cfgCountCouponUse').checked = !!state.revenueRules.countCouponUse;
    document.getElementById('cardCouponModal').classList.add('open');
  }

  function saveRevenueRuleConfig() {
    state.revenueRules.countGiftCardSale = document.getElementById('cfgCountGiftCardSale').checked;
    state.revenueRules.countGiftCardUse = document.getElementById('cfgCountGiftCardUse').checked;
    state.revenueRules.countCouponSale = document.getElementById('cfgCountCouponSale').checked;
    state.revenueRules.countCouponUse = document.getElementById('cfgCountCouponUse').checked;
    saveState();
    closeModal('cardCouponModal');
    renderAll();
  }

  function computeRevenueBreakdown(orders, fees) {
    const r = state.revenueRules;
    const cashOrders = orders.filter(o => o.payMethod === '现金').reduce((s, o) => s + Number(o.price || 0), 0);
    const cardOrders = orders.filter(o => o.payMethod === '银行卡').reduce((s, o) => s + Number(o.price || 0), 0);
    const venmoOrders = orders.filter(o => o.payMethod === 'Venmo').reduce((s, o) => s + Number(o.price || 0), 0);
    const memberCardUse = orders.filter(o => o.payMethod === '会员充值卡').reduce((s, o) => s + Number(o.price || 0), 0);
    const giftCardUse = orders.filter(o => o.payMethod === '礼品卡').reduce((s, o) => s + Number(o.price || 0), 0);
    const couponUse = orders.filter(o => o.payMethod === '优惠券').reduce((s, o) => s + Number(o.price || 0), 0);

    const serviceFeeIncome = fees.filter(f => (f.category || '服务费') === '服务费').reduce((s, f) => s + Number(f.amount || 0), 0);
    const cardFeeIncome = fees.filter(f => f.category === '银行卡手续费').reduce((s, f) => s + Number(f.amount || 0), 0);
    const memberFeeIncome = fees.filter(f => f.category === '会员费' || f.category === '会员充值').reduce((s, f) => s + Number(f.amount || 0), 0);
    const giftCardSale = fees.filter(f => f.category === '销售礼卡').reduce((s, f) => s + Number(f.amount || 0), 0);
    const couponSale = fees.filter(f => f.category === '销售优惠券').reduce((s, f) => s + Number(f.amount || 0), 0);

    const countedTotal =
      cashOrders + cardOrders + venmoOrders + memberCardUse + serviceFeeIncome + memberFeeIncome + cardFeeIncome +
      (r.countGiftCardSale ? giftCardSale : 0) +
      (r.countGiftCardUse ? giftCardUse : 0) +
      (r.countCouponSale ? couponSale : 0) +
      (r.countCouponUse ? couponUse : 0);

    return {
      cashOrders, cardOrders, venmoOrders, memberCardUse,
      memberFeeIncome, serviceFeeIncome, cardFeeIncome,
      giftCardSale, giftCardUse, couponSale, couponUse,
      countedTotal
    };
  }

  function openRevenueBreakdownModal() {
    renderGroupEntry();
    const orders = state.orders.filter(o => matchPeriod(o.date));
    const fees = state.serviceFees.filter(f => matchPeriod(f.date));
    const b = computeRevenueBreakdown(orders, fees);
    const r = state.revenueRules;
    const badge = (inc) => inc ? `<span class="tag tag-green">${uiText('已计入总营收','Included in revenue')}</span>` : `<span class="tag tag-amber">${uiText('不计入总营收','Excluded from revenue')}</span>`;

    document.getElementById('revenueBreakdownBody').innerHTML = `
      <table>
        <thead><tr><th>${uiText('收入项目','Income item')}</th><th><span data-ui-key=49>金额</span></th><th>${uiText('统计状态','Inclusion')}</th></tr></thead>
        <tbody>
          <tr><td>💵 ${uiText('现金收入（项目）','Cash service revenue')}</td><td><strong>$${b.cashOrders.toFixed(2)}</strong></td><td><span class="tag tag-green">${uiText('计入','Included')}</span></td></tr>
          <tr><td>💳 ${uiText('银行卡收入（项目）','Card service revenue')}</td><td><strong>$${b.cardOrders.toFixed(2)}</strong></td><td><span class="tag tag-green">${escapeHTML(uiText("计入","Included"))}</span></td></tr>
          <tr><td>📱 ${uiText('Venmo 收入（项目）','Venmo service revenue')}</td><td><strong>$${b.venmoOrders.toFixed(2)}</strong></td><td><span class="tag tag-green">${escapeHTML(uiText("计入","Included"))}</span></td></tr>
          <tr><td>👑 ${uiText('会员年费 / 充值入账','Membership fees / top-ups')}</td><td><strong>$${b.memberFeeIncome.toFixed(2)}</strong></td><td><span class="tag tag-green">${escapeHTML(uiText("计入","Included"))}</span></td></tr>
          <tr><td>💳 ${uiText('银行卡手续费收入','Card processing fee income')}</td><td><strong>$${b.cardFeeIncome.toFixed(2)}</strong></td><td>${uiText('计入','Included')}</td></tr>
          <tr><td>🛎️ ${uiText('服务费收入','Service fee income')}</td><td><strong>$${b.serviceFeeIncome.toFixed(2)}</strong></td><td><span class="tag tag-green">${escapeHTML(uiText("计入","Included"))}</span></td></tr>
          <tr><td>🎁 ${uiText('礼卡收入 — 销售礼卡','Gift card revenue — sales')}</td><td><strong>$${b.giftCardSale.toFixed(2)}</strong></td><td>${badge(r.countGiftCardSale)}</td></tr>
          <tr><td>🛍️ ${uiText('礼卡收入 — 使用礼卡消费','Gift card revenue — redemptions')}</td><td><strong>$${b.giftCardUse.toFixed(2)}</strong></td><td>${badge(r.countGiftCardUse)}</td></tr>
          <tr><td>🎟️ ${uiText('优惠券 — 销售优惠券','Coupons — sales')}</td><td><strong>$${b.couponSale.toFixed(2)}</strong></td><td>${badge(r.countCouponSale)}</td></tr>
          <tr><td>🏷️ ${uiText('优惠券 — 使用优惠券消费','Coupons — redemptions')}</td><td><strong>$${b.couponUse.toFixed(2)}</strong></td><td>${badge(r.countCouponUse)}</td></tr>
          <tr style="background:#eff6ff;"><td><strong>${uiText('门店总营收（按当前规则合计）','Total store revenue (current rules)')}</strong></td><td colspan="2"><strong style="font-size:1.15em; color:var(--primary);">$${b.countedTotal.toFixed(2)}</strong></td></tr>
        </tbody>
      </table>
      <div style="margin-top:10px; text-align:right;">
        <button class="btn-outline btn-sm" onclick="closeModal('revenueBreakdownModal'); openCardCouponModal();">⚙️ ${uiText('修改礼卡/优惠券计入规则','Edit gift card / coupon revenue rules')}</button>
      </div>
    `;
    document.getElementById('revenueBreakdownModal').classList.add('open');
  }

  function openProjectStatsModal() {
    const orders = state.orders.filter(o => matchPeriod(o.date));
    const map = {};
    orders.forEach(o => {
      const cleanName = o.serviceName.replace(/\s*\[(会员|拆分).*?\]$/, '');
      if (!map[cleanName]) map[cleanName] = { name: cleanName, count: 0, revenue: 0 };
      map[cleanName].count += 1;
      map[cleanName].revenue += Number(o.price || 0);
    });
    const rows = Object.values(map).sort((a, b) => b.count - a.count);
    const totalCount = rows.reduce((sum, row) => sum + row.count, 0);
    const rowHtml = rows.map((item, idx) => '<tr><td>#' + (idx + 1) + '</td><td><strong>' + escapeHTML(item.name) + '</strong></td><td><span class="tag tag-blue">' + item.count + ' ' + (activeLocale==='zh'||activeLocale==='zh-TW'?'个':'') + '</span></td><td>' + (totalCount ? ((item.count / totalCount) * 100).toFixed(1) : 0) + '%</td><td>$' + item.revenue.toFixed(2) + '</td></tr>').join('');
    const body = '<div style="margin-bottom:8px;color:var(--muted);">' + uiText('当前周期共完成','Completed in this period') + ' <strong>' + totalCount + '</strong> ' + uiText('个项目：','services:') + '</div>' +
      '<table><thead><tr><th>' + uiText('排名','Rank') + '</th><th>' + uiText('项目名称','Service name') + '</th><th>' + uiText('完成数量','Completed count') + '</th><th>' + uiText('占比','Share') + '</th><th>' + uiText('累计金额','Total amount') + '</th></tr></thead><tbody>' +
      (rowHtml || '<tr><td colspan="5">' + uiText('当前时间段暂无项目消费记录','No service purchases in this period') + '</td></tr>') + '</tbody></table>';
    document.getElementById('projectStatsBody').innerHTML = body;
    document.getElementById('projectStatsModal').classList.add('open');
  }

  function calcNetProfitStats(orders, tips, fees, expenses) {
    const rev = computeRevenueBreakdown(orders, fees).countedTotal;
    const totalBaseSalary = state.employees.reduce((s, e) => s + Number(e.base || 0), 0);
    const totalComm = orders.reduce((s, o) => s + Number(o.commission || 0), 0);
    const totalTips = tips.reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalExpenses = expenses.reduce((s, ex) => s + Number(ex.amount || 0), 0);
    const netProfit = +(rev - totalBaseSalary - totalComm - totalTips - totalExpenses).toFixed(2);
    return { rev, totalBaseSalary, totalComm, totalTips, totalExpenses, netProfit };
  }

  function openNetProfitModal() {
    const orders = state.orders.filter(o => matchPeriod(o.date));
    const tips = state.tips.filter(t => matchPeriod(t.date));
    const fees = state.serviceFees.filter(f => matchPeriod(f.date));
    const expenses = state.expenses.filter(ex => matchPeriod(ex.date));
    const np = calcNetProfitStats(orders, tips, fees, expenses);

    document.getElementById('netProfitBody').innerHTML = `
      <table>
        <thead><tr><th>${uiText('收支科目','Category')}</th><th><span data-ui-key=51>金额</span></th><th>${uiText('说明','Description')}</th></tr></thead>
        <tbody>
          <tr><td>📈 ${uiText('门店计入总营收','Store revenue counted')}</td><td style="color:var(--success); font-weight:700;">+$${np.rev.toFixed(2)}</td><td>${uiText('含项目、服务费、会员费等','Includes services, service fees and memberships')}</td></tr>
          <tr><td>👩‍⚕️ ${uiText('员工底薪支出','Employee base pay expense')}</td><td style="color:var(--danger);">-$${np.totalBaseSalary.toFixed(2)}</td><td>${uiText('在职员工固定底薪合计','Total base pay for active employees')}</td></tr>
          <tr><td>🧾 ${uiText('技师项目提成','Therapist service commissions')}</td><td style="color:var(--danger);">-$${np.totalComm.toFixed(2)}</td><td>${uiText('本周期订单提成合计','Total commissions for this period')}</td></tr>
          <tr><td>💵 ${uiText('技师小费支出','Therapist tip expense')}</td><td style="color:var(--danger);">-$${np.totalTips.toFixed(2)}</td><td>${uiText('发放给技师的小费合计','Total tips allocated to therapists')}</td></tr>
          <tr><td>💸 ${uiText('水电/购物/日常杂费支出','Utilities, shopping and miscellaneous expenses')}</td><td style="color:var(--danger);">-$${np.totalExpenses.toFixed(2)}</td><td>${uiText('共','Total')} ${expenses.length} ${uiText('笔自定义支出','custom expenses')}</td></tr>
          <tr style="background:#f0fdf4;">
            <td><strong>🏦 ${uiText('门店纯净利润','Net store profit')}</strong></td>
            <td colspan="2"><strong style="font-size:1.2em; color:${np.netProfit >= 0 ? 'var(--success)' : 'var(--danger)'};">$${np.netProfit.toFixed(2)}</strong></td>
          </tr>
        </tbody>
      </table>
      <div style="margin-top:10px; text-align:right;">
        <button class="btn-warning btn-sm" onclick="closeModal('netProfitModal'); openExpenseModal();">💸 ${uiText('添加/管理门店支出','Add / manage store expenses')}</button>
      </div>
    `;
    document.getElementById('netProfitModal').classList.add('open');
  }

  function openExpenseModal() {
    renderExpenses();
    document.getElementById('expenseModal').classList.add('open');
  }

  function addExpense() {
    const category = document.getElementById('expCategoryInput').value.trim();
    const amount = parseFloat(document.getElementById('expAmountInput').value);
    if (!category) return alert(uiText("请输入或选择支出项目名称","Enter or select an expense name."));
    if (!amount || amount <= 0) return alert(uiText("请输入有效的支出金额","Enter a valid expense amount."));
    const payMethod = document.getElementById('expPayMethod').value;
    const note = document.getElementById('expNoteInput').value.trim();

    state.expenses.unshift({
      id: 'exp_' + Date.now(),
      date,
      category,
      amount: +amount.toFixed(2),
      payMethod,
      note
    });
    document.getElementById('expCategoryInput').value = '';
    document.getElementById('expAmountInput').value = '';
    document.getElementById('expNoteInput').value = '';
    addAudit('录入门店支出', `${category} -$${amount.toFixed(2)}`);
    saveState();
    renderExpenses();
    renderAll();
  }

  async function deleteExpense(id) {
    const expense = state.expenses.find(entry => entry.id === id);
    if (!expense || !await verifyOperationPin(uiText('删除这笔门店支出？','Delete this store expense?'))) return;
    if (state.expenses.find(entry => entry.id === id) !== expense) return;
    state.expenses = state.expenses.filter(entry => entry.id !== id);
    addAudit('删除门店支出', id);
    const saved = await saveState();
    renderExpenses();
    renderAll();
    if (!saved) alert(uiText('云端保存未确认','Cloud save not confirmed.'));
  }

  function renderExpenses() {
    const tbody = document.getElementById('expenseTableBody');
    if (!tbody) return;
    tbody.innerHTML = state.expenses.map(ex => `
      <tr>
        <td>${escapeHTML(ex.date)}</td>
        <td><strong>${escapeHTML(ex.category)}</strong></td>
        <td style="color:var(--danger); font-weight:700;">-$${Number(ex.amount).toFixed(2)}</td>
        <td>${escapeHTML(ex.payMethod)}</td>
        <td>${escapeHTML([ex.note,ex.correctionNote].filter(Boolean).join(' · '))}</td>
        <td><button type="button" class="btn-outline btn-sm" data-id="${escapeHTML(ex.id)}" onclick="editLedgerEntry('expenses',this.dataset.id)">${escapeHTML(uiText('更正','Correct'))}</button>
        <button class="btn-danger btn-sm" onclick="deleteExpense('${ex.id}')">${escapeHTML(uiText('删除','Delete'))}</button></td>
      </tr>
    `).join('') || '<tr><td colspan="6">暂无支出记录</td></tr>';
  }

  /* =========================================================
     第9项：预约排班程序
  ========================================================= */
  let apDate='', apView='month', apEditing=null, apDrag=null;
  const apColors=['#bfdbfe','#bbf7d0','#fde68a','#e9d5ff','#fecdd3','#fed7aa'];
  const apMin=t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return h*60+m;};
  const apTime=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const apHours=()=>state.appointmentHours||{start:'09:00',end:'21:00',name:'门店 / Store'};
  const apDuration=a=>Math.max(15,Number(a.duration)||Number(state.services.find(s=>s.id===a.serviceId)?.duration)||60);
  const apCount=a=>Math.max(1,Number(a.clientCount)||1);
  const apActive=a=>a.status!=='已取消';
  const apDateObj=d=>new Date(d+'T12:00:00');
  const apISO=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const apColor=a=>apColors.includes(a.color)?a.color:apColors[0];
  function setHomeBoard(showAppointments) {
    el('appointmentView').hidden = !showAppointments;
    el('dispatchView').hidden = showAppointments;
    for (const [id, active] of [['dispatchViewButton', !showAppointments], ['appointmentViewButton', showAppointments]]) {
      const button = el(id);
      button.classList.toggle('btn-primary', active);
      button.classList.toggle('btn-outline', !active);
      button.setAttribute('aria-pressed', String(active));
    }
  }

  function showDispatchBoard() { setHomeBoard(false); }

  function openAppointmentModal(view) {
    if (state.role !== 'boss') return;
    if (view === 'day') {
      apDate = todayStr();
      apView = 'day';
    } else if (!apDate && phoneAppointment.matches) {
      apView = 'day';
    }
    setHomeBoard(true);
    setWidePage('appointments');
    renderAppointments();
  }

  function apGroupClass(appointment) {
    if (!appointment) return '';
    return apCount(appointment) >= 2 || (appointment.groupId && appointment.groupIndex > 0)
      ? ' ap-group-booking'
      : '';
  }
  function apMode(v){apView=v;renderAppointments();} function apToday(){apDate=todayStr();renderAppointments();}
  function apMove(n){let d=apDateObj(apDate);if(apView==='month'){d.setDate(1);d.setMonth(d.getMonth()+n);}else d.setDate(d.getDate()+n);apDate=apISO(d);renderAppointments();}
  function apSelect(d){apDate=d;apView='day';renderAppointments();}
  function appointmentHoursFields(prefix) {
    const hours = apHours();
    const e = escapeHTML;
    return `<div class="inline-inputs">
      <label>${e(uiText('店名','Business name'))} <input id="${prefix}Name" value="${e(hours.name)}"></label>
      <label>${e(uiText('开始','Start'))} <input type="time" step="900" id="${prefix}Start" value="${e(hours.start)}"></label>
      <label>${e(uiText('结束','End time'))} <input type="time" step="900" id="${prefix}End" value="${e(hours.end)}"></label>
      <button type="button" class="btn-primary">${e(uiText('保存','Save'))}</button>
      <span id="${prefix}Status" role="status"></span>
    </div>`;
  }

  function apSettings() {
    const panel = el('apSettings');
    panel.hidden = false;
    panel.className = 'ap-settings';
    panel.innerHTML = appointmentHoursFields('calendarHours');
    panel.querySelector('button').onclick = apSaveHours;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = uiText('关闭','Close');
    close.onclick = () => { panel.hidden = true; };
    panel.append(close);
  }

  async function saveAppointmentHours(prefix) {
    if (!canEditTimer()) return false;
    const start = el(prefix+'Start').value;
    const end = el(prefix+'End').value;
    if (!start || !end || apMin(start) % 15 || apMin(end) % 15 || apMin(end) <= apMin(start)) {
      alert(uiText('请选择同一天内有效的15分钟营业时段','Select a valid 15-minute slot within the same business day'));
      return false;
    }
    state.appointmentHours = {start,end,name:el(prefix+'Name').value.trim() || '门店 / Store'};
    const saved = await saveState();
    renderAppointments();
    if (!saved) alert(uiText('云端保存未确认','Cloud save not confirmed.'));
    return saved;
  }

  async function apSaveHours() {
    if (await saveAppointmentHours('calendarHours')) el('apSettings').hidden = true;
  }
  let apOffExpanded=false;
  function apRenderRoster(){const root=el('apRoster');if(!root)return;const e=escapeHTML,day=apDate||todayStr(),all=apStaffColumns(day),counts=new Map(),hoursKey=r=>r.start+'–'+r.end;for(const emp of all.filter(emp=>apStaffScheduled(emp,day))){const k=hoursKey(scheduleInfo(emp,day));counts.set(k,(counts.get(k)||0)+1);}const ranked=[...counts].sort((a,b)=>b[1]-a[1]),common=ranked.length&&(!ranked[1]||ranked[0][1]>ranked[1][1])?ranked[0][0]:null;const open=root.querySelector('details')?.open;root.innerHTML=`<details class="ap-roster" ${open?'open':''}><summary>${e(uiText('当班技师','On-duty therapists'))} · ${v4Staff(day).length}</summary> <div class="inline-inputs" style="margin-top:8px">${all.map(emp=>{const r=scheduleInfo(emp,day),on=apStaffScheduled(emp,day),label=on&&hoursKey(r)!==common?hoursKey(r):'',status=on?'上班 / Working':r.kind==='leave'?'假期 / Leave':'休息 / Off';return `<button data-staff="${e(emp.id)}" title="${e(status+(on?' · '+hoursKey(r):''))}" aria-label="${e(emp.name+' · '+status+(on?' · '+hoursKey(r):''))}" style="background:${on?'#dcfce7':r.kind==='leave'?'#dbeafe':'#ffedd5'};color:${on?'#166534':r.kind==='leave'?'#1d4ed8':'#9a3412'}" ${on?'onclick="apStaffBooking(this.dataset.staff)"':'disabled'}>${e(emp.name)}${label?` <small>${e(label)}</small>`:''}</button>`;}).join('')}</div><small>${e(phoneAppointment.matches ? uiText('点击技师可新建预约。','Tap a therapist to create an appointment.') : uiText('门店列为未分配预约，员工列为已分配预约。','The store lane shows unassigned bookings. Therapist lanes show their bookings.'))}</small></details>`;}
  window.apDateValue=()=>apDate||todayStr();
  function apStaffBooking(id){apEdit(null,apHours().start,id);}
  function apRememberOff(v){apOffExpanded=v;}
  Object.assign(window,{apStaffBooking,apRememberOff});
  function appointmentStaffLabel(appointment) {
    const names = apGenderSlots(appointment).filter(slot => slot.staffId).map(slot =>
      state.employees.find(employee => employee.id===slot.staffId)?.name || slot.staffName).filter(Boolean);
    return names.length ? uiText('指定员工','Assigned staff') + ': ' + names.join(' · ') : '';
  }

  function appointmentCountdownText(start, now, running = false) {
    const seconds = Math.ceil((start - now) / 1000);
    if (seconds <= 0) return running ? uiText('待结账','Awaiting checkout') : uiText('已到预约时间','Due now');
    const pad = value => String(value).padStart(2,'0');
    const minutes = pad(Math.floor(seconds / 60) % 60);
    const hours = Math.floor(seconds / 3600);
    const clock = (hours ? pad(hours)+':' : '') + minutes + ':' + pad(seconds % 60);
    return running ? uiText('距结束 ','Ends in ') + clock : clock;
  }

  function appointmentCountdownMarkup(appointment) {
    const scheduled = appointment.date === todayStr() && ['已预约','已到店'].includes(appointment.status)
      && /^([01]\d|2[0-3]):[0-5]\d$/.test(appointment.time);
    if (!scheduled && appointment.status !== '已开钟') return '';
    const start = scheduled ? resEpoch(appointment.date,appointment.time) : '';
    return `<span class="ap-countdown" data-ap-id="${escapeHTML(appointment.id)}" data-ap-start="${start}" hidden></span>`;
  }

  function updateAppointmentCountdowns() {
    if (el('appContainer').hidden || el('appointmentView').hidden || el('appContainer').dataset.page !== 'appointments') return;
    const badges = el('apCalendar').querySelectorAll('[data-ap-id]');
    if (!badges.length) return;
    const ends = new Map();
    for (const timer of state.timers) {
      const end = Number(timer.endTime);
      if (timer.appointmentId && end > 0 && Number.isFinite(end)) {
        const key = String(timer.appointmentId);
        ends.set(key, Math.max(ends.get(key) || 0, end));
      }
    }
    const now = Date.now();
    for (const badge of badges) {
      const serviceEnd = ends.get(badge.dataset.apId);
      const running = serviceEnd !== undefined;
      const target = serviceEnd ?? Number(badge.dataset.apStart);
      badge.hidden = !target;
      if (!target) continue;
      const value = appointmentCountdownText(target,now,running);
      const due = String(target <= now);
      const mode = running ? 'service' : 'appointment';
      const title = running ? uiText('服务预计结束：','Service ends at: ') + displayStoreTime(target) : uiText('距预约开始','Time until appointment');
      if (badge.textContent !== value) badge.textContent = value;
      if (badge.dataset.due !== due) badge.dataset.due = due;
      if (badge.dataset.mode !== mode) badge.dataset.mode = mode;
      if (badge.title !== title) badge.title = title;
    }
  }

  const phoneAppointment = matchMedia('(max-width:700px), (max-height:500px) and (hover:none) and (pointer:coarse)');
  let agendaStaffFilter = '*';
  phoneAppointment.addEventListener('change',()=>renderAppointments());

  function renderAppointmentAgenda(root,rows) {
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    const available = new Map(apStaffColumns(apDate).map(employee=>[employee.id,employee.name]));
    for (const appointment of rows) for (const slot of apGenderSlots(appointment)) {
      if (slot.staffId && !available.has(slot.staffId)) available.set(slot.staffId,slot.staffName);
    }
    if (agendaStaffFilter!=='*' && agendaStaffFilter!=='' && !available.has(agendaStaffFilter)) agendaStaffFilter = '*';
    const shown = rows.filter(appointment=>agendaStaffFilter==='*' || (agendaStaffFilter===''
      ? !appointment.staffId : apGenderSlots(appointment).some(slot=>slot.staffId===agendaStaffFilter)))
      .sort((a,b)=>a.time.localeCompare(b.time));
    root.innerHTML = `<div class="ap-agenda">
      <div class="ap-agenda-tools"><strong>${shown.length} ${label('组预约','bookings')}</strong>
        <select id="apAgendaFilter" class="ap-agenda-filter" aria-label="${label('按技师筛选','Filter by therapist')}">
          ${apOption('*',uiText('全部技师','All therapists'),agendaStaffFilter)}
          ${apOption('',uiText('门店／整组','Store / group'),agendaStaffFilter)}
          ${[...available].map(([id,name])=>apOption(id,name,agendaStaffFilter)).join('')}
        </select></div>
      ${shown.map(appointment => {
        const end = apMin(appointment.time)+apDuration(appointment);
        const staff = appointmentStaffLabel(appointment);
        return `<button type="button" class="ap-agenda-entry${apGroupClass(appointment)}" data-id="${e(appointment.id)}"
          style="--ap-tint:${e(apColor(appointment))}" onclick="apEdit(this.dataset.id)">
          <span class="ap-agenda-time"><strong>${e(appointment.time)}</strong><small>${e(apTime(end))}</small></span>
          <span class="ap-agenda-detail"><strong>${e(appointment.custName || uiText('未填姓名','Name unavailable'))}
            ${apCount(appointment)>1 ? ' · '+apCount(appointment)+label(' 人',' guests') : ''}</strong>
            <small>${e(appointment.serviceName || uiText('待定项目','Service to be decided'))}</small>
            ${staff ? `<small>${e(staff)}</small>` : ''}${appointment.bookingWaveCount>1 ? `<small>${label('批次','Wave')} ${appointment.bookingWave}/${appointment.bookingWaveCount}</small>` : ''}<small>${e(staffStatusLabel(appointment.status || '已预约'))}</small>
            ${appointmentCountdownMarkup(appointment)}</span></button>`;
      }).join('') || `<p class="ap-agenda-empty">${label('本日暂无预约','No appointments for this day')}</p>`}
    </div>`;
    el('apAgendaFilter').onchange = event=>{
      agendaStaffFilter = event.target.value;
      renderAppointments();
      el('apAgendaFilter')?.focus({preventScroll:true});
    };
  }

  function renderAppointmentMonths(root,all) {
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    const weekdays = [['日','Su'],['一','Mo'],['二','Tu'],['三','We'],['四','Th'],['五','Fr'],['六','Sa']];
    const months = [];
    const byDate = new Map();
    for (const appointment of all) {
      if (!byDate.has(appointment.date)) byDate.set(appointment.date,[]);
      byDate.get(appointment.date).push(appointment);
    }
    for (let offset=0;offset<3;offset++) {
      const day = apDateObj(apDate);
      day.setDate(1);
      day.setMonth(day.getMonth()+offset);
      const month = day.getMonth(), monthLabel = apISO(day).slice(0,7);
      day.setDate(1-day.getDay());
      let markup = `<section><h3>${monthLabel}</h3><div class="ap-month">${weekdays.map(([zh,en])=>`<div class="ap-week">${label(zh,en)}</div>`).join('')}`;
      for (let i=0;i<42;i++,day.setDate(day.getDate()+1)) {
        if (day.getMonth()!==month) {markup+='<div class="ap-out" aria-hidden="true"></div>';continue;}
        const date = apISO(day);
        const rows = (byDate.get(date)||[]).sort((a,b)=>a.time.localeCompare(b.time));
        const guests = rows.reduce((total,appointment)=>total+apCount(appointment),0);
        markup += `<button type="button" class="ap-month-day ${date===todayStr()?'ap-today':''}" onclick="apSelect('${date}')"
          aria-label="${date} · ${guests} ${label('位顾客','guests')}">
          <b>${day.getDate()}</b>${guests?`<span class="ap-month-mobile-count">${guests}</span>`:''}
          <small class="ap-month-desktop">${guests} ${label('人预约','guests')} · ${v4Staff(date).length} ${label('人上班','on duty')}</small>
          ${rows.slice(0,5).map(appointment=>`<span class="ap-chip${apGroupClass(appointment)}" style="background:${e(apColor(appointment))}">
            ${e(appointment.time)} ${e(appointment.custName)} · ${apCount(appointment)}${appointmentCountdownMarkup(appointment)}</span>`).join('')}
          ${rows.length>5?`<small class="ap-month-desktop">+${rows.length-5}</small>`:''}</button>`;
      }
      months.push(markup+'</div></section>');
    }
    root.innerHTML = months.join('');
  }

  function bookingAssistantAvailability() {
    const snapshots = new Map();
    const resourceState = resExisting();
    const zoneFormatter = new Intl.DateTimeFormat('en-GB',{timeZone:zone(),hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const now = Date.now(), today = todayStr();
    const clock = new Intl.DateTimeFormat('en-GB',{timeZone:zone(),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    const business = apHours();
    const services = new Map(state.services.map(service=>[service.id,service]));
    function forDay(date) {
      if (!snapshots.has(date)) {
        const dayStart = resEpoch(date,'00:00',clock), nextDay = resEpoch(scheduleDate(date,1),'00:00',clock);
        const active = state.timers.filter(timer=>timer.endTime>now && timer.endTime>dayStart && timer.startTime<nextDay)
          .map(timer=>{
            const startEpoch = Math.max(now,dayStart,timer.startTime);
            const endEpoch = Math.min(nextDay,timer.endTime);
            const start = Math.floor(apMin(zoneFormatter.format(startEpoch))/15)*15;
            const end = endEpoch===nextDay ? 1440 : (Math.floor(apMin(zoneFormatter.format(endEpoch-1))/15)+1)*15;
            return {id:'timer:'+timer.id,date,time:apTime(start),duration:Math.max(15,end-start),clientCount:1,
              staffId:timer.staffId,genderPreference:'',status:'已预约'};
          });
        const rows = state.appointments.filter(row=>row.date===date&&row.status==='已预约').concat(active);
        snapshots.set(date,{rows,staff:v4Staff(date)});
      }
      return snapshots.get(date);
    }
    return (candidate,prior=[])=>{
      const fail = reason=>({ok:false,reason});
      const {date,minute,arrangements} = candidate;
      const duration = Math.max(...arrangements.map(guest=>guest.duration));
      const time = apTime(minute);
      if (arrangements.some(guest=>!services.has(guest.serviceId) || !resRule(services.get(guest.serviceId)))) return fail('setup');
      if (minute%15) return fail('interval');
      if (minute<apMin(business.start)||minute+duration>apMin(business.end)) return fail('hours');
      if (date<today || (date===today && minute<apMin(zoneFormatter.format(now)))) return fail('past');
      const {rows,staff} = forDay(date);
      const commitments = rows.concat(prior.filter(wave=>wave.date===date).map(wave=>wave.booking));
      const named = commitments.flatMap(apGenderSlots).filter(slot=>slot.staffId);
      const eligibleStaff = guest=>staff.filter(employee=>(!guest.genderPreference || guest.genderPreference===employee.gender) && !apStaffLeaveAt(employee,date,time,guest.duration)
        && !named.some(slot=>slot.staffId===employee.id && apMin(slot.time)<minute+guest.duration && minute<apMin(slot.time)+apDuration(slot)));
      const candidates = new Map(arrangements.map(guest=>[guest.index,eligibleStaff(guest)]));
      const availableRequests = arrangements.filter(guest=>guest.staffId
        && candidates.get(guest.index).some(employee=>employee.id===guest.staffId)).map(guest=>guest.index);
      if (availableRequests.length!==arrangements.filter(guest=>guest.staffId).length) return {...fail('named'),availableRequests,guestIndexes:arrangements.filter(guest=>guest.staffId&&!availableRequests.includes(guest.index)).map(guest=>guest.index)};
      const booking = {id:'assistant:'+date+':'+time,date,time,serviceId:arrangements[0].serviceId,duration,
        clientCount:arrangements.length,status:'已预约'};
      const eligible = (employee,guest)=>(!guest.staffId||guest.staffId===employee.id) && candidates.get(guest.index).includes(employee);
      let chosen;
      for (let offset=0;offset<staff.length;offset++) {
        const match = apMatchSlots(arrangements,staff.slice(offset).concat(staff.slice(0,offset)),eligible);
        if (!match) break;
        const assignments = new Map([...match].map(([staffId,guest])=>[guest.index,staffId]));
        const slots = arrangements.map(guest=>{
          const staffId = assignments.get(guest.index);
          return {...guest,staffId,requestedStaffId:guest.staffId,staffName:staff.find(employee=>employee.id===staffId).name,
            serviceName:services.get(guest.serviceId).name};
        });
        const proposed = {...booking,staffId:'',guestArrangements:slots};
        if (!v4Capacity(proposed,commitments,staff)) {chosen=proposed;break;}
      }
      if (!chosen) return {...fail('staff'),availableRequests,
        guestIndexes:arrangements.filter(guest=>!candidates.get(guest.index).length).map(guest=>guest.index)};
      const start = resEpoch(date,time,clock), plan = [];
      const inheritedPlan = prior.flatMap(wave=>wave.plan);
      const allocationOrder = [...arrangements.keys()].sort((a,b)=>{
        const rule = index=>resRule(services.get(arrangements[index].serviceId));
        return Number(rule(a)==='either')-Number(rule(b)==='either');
      });
      for (const person of allocationOrder) {
        const guest = arrangements[person];
        const allocation = resAllocate({serviceId:guest.serviceId,start,end:start+guest.duration*60000,
          group:booking.id,additional:inheritedPlan.concat(plan),availability:resourceState});
        if (allocation.error) return {...fail('rooms'),guestIndexes:[guest.index]};
        plan.push(...allocation.plan.map(segment=>({...segment,person})));
      }
      const planKey = JSON.stringify([chosen.guestArrangements.map(guest=>[guest.index,guest.staffId]),
        plan.map(segment=>[segment.person,segment.resourceId,segment.start,segment.end])]);
      return {...candidate,duration,ok:true,booking:chosen,plan,planKey};
    };
  }

  function openBookingAssistant() {
    if (!requireMerchantPlan('premium')) return;
    if (state.role!=='boss' || !canEditTimer()) return;
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    const day = apDate && apDate>=todayStr() ? apDate : todayStr();
    const employees = state.employees.filter(employeeProvider);
    showExtra(uiText('智能预约助手','Booking assistant'),`
      <form id="bookingAssistantForm" class="account-panel">
        <div class="assistant-text">
          <label class="ps-field">${label('一句话查预约（选填）','Describe the booking (optional)')}
            <textarea id="assistantBookingText" rows="3" maxlength="600" placeholder="${label(
              '明天下午两点，四位客人。两位做30分钟足疗，一位点名Lily做60分钟全身，另一位做90分钟组合。最多等半小时。',
              'Tomorrow at 2 pm, four guests: two 30-minute foot massages, one 60-minute Swedish with Lily, and one 90-minute combo. Up to 30 minutes wait.')}"
            ></textarea>
          </label>
          <div class="assistant-voice-tools">
            <label class="ps-field">${label('语音语言','Voice language')}<select id="assistantVoiceLanguage">
              <option value="zh-CN">${label('普通话（简体）','Mandarin (Simplified)')}</option>
              <option value="zh-TW">${label('国语（繁体）','Mandarin (Traditional)')}</option>
              <option value="en-US">${label('英语','English')}</option>
            </select></label>
            <button type="button" id="assistantVoiceToggle" class="btn-outline" aria-pressed="false">${label('开始语音输入','Start voice input')}</button>
            <button type="button" id="assistantVoiceReadback" class="btn-outline" hidden>${label('朗读预约条件','Read booking details')}</button>
            <button type="button" id="assistantVoiceStopSpeech" class="btn-outline" hidden disabled>${label('停止朗读','Stop reading')}</button>
          </div>
          <small>${label('按下麦克风后才开始识别。浏览器可能使用线上语音服务，请把电话等个人资料留在单独字段。',
            'Voice recognition starts when you press the microphone button. The browser may use an online speech service. Enter phone numbers and personal details in the separate fields.')}</small>
          <p id="assistantVoiceStatus" role="status" class="assistant-voice-status"></p>
          <button type="button" id="assistantInterpret" class="btn-outline">${label('解析并填入表单','Fill form from text')}</button>
          <div id="assistantTextReview" role="status"></div>
        </div>
        <fieldset id="assistantConfirmation" class="assistant-guest">
          <legend>${label('核对预约需求','Review booking details')}</legend>
          <div class="payroll-fields">
          <label class="ps-field">${label('人数','Guests')}<input name="guests" type="number" min="1" max="30" value="2" required></label>
          <label class="ps-field">${label('日期','Date')}<input name="date" type="date" min="${todayStr()}" value="${day}" required></label>
          <label class="ps-field">${label('开始时间','Start time')}<input name="time" type="time" value="${e(apHours().start)}" required></label>
          <label class="ps-field">${label('分批最多等待（分钟，0 表示同时开始）','Max wait between waves (min, 0 for together)')}<input name="maxWait" type="number" min="0" max="180" value="180" required></label>
          <label class="ps-field">${label('联系人（选填）','Contact (optional)')}<input name="contact" maxlength="120"></label>
          <label class="ps-field">${label('联系电话（选填）','Phone (optional)')}<input name="phone" type="tel" maxlength="60"></label>
        </div>
        <div id="assistantGuestRows"></div>
        <button type="button" id="assistantCopyService" class="btn-outline">${label('所有顾客使用第一位的项目与时长','Use first guest’s service and duration for all')}</button>
        <small>${label('时间按门店时区。只有实际点名的顾客才需要选择技师。','Times use the store time zone. Select a therapist only for guests who requested one.')}</small>
        </fieldset>
        <button type="submit" name="search" class="btn-primary">${label('查找可做方案','Check availability')}</button>
      </form>
      <p id="assistantSaveStatus" role="status"></p>
      <section id="bookingAssistantResults" aria-live="polite"></section>`);
    const form = el('bookingAssistantForm'), list = el('assistantGuestRows');
    const textInput = el('assistantBookingText'), review = el('assistantTextReview');
    const language = el('assistantVoiceLanguage'), toggle = el('assistantVoiceToggle');
    const readback = el('assistantVoiceReadback'), stopSpeech = el('assistantVoiceStopSpeech');
    const voiceStatus = el('assistantVoiceStatus'), interpret = el('assistantInterpret');
    const statuses = {
      starting:['正在开启麦克风…','Starting microphone…'],
      listening:['正在听，请说预约需求。','Listening. Say the booking request.'],
      finishing:['正在完成转写…','Finishing transcription…'],
      transcribed:['语音已填入文字框。核对后点击「解析并填入表单」。','Voice transcription is in the text box. Review it, then fill the form.'],
      cancelled:['已停止监听。','Listening stopped.'],
      'no-speech':['没有听清，请再说一次或直接输入。','No speech was recognized. Try again or type the request.'],
      'not-allowed':['麦克风权限未开启。可在浏览器允许麦克风，或使用键盘听写。','Microphone access was denied. Allow access in your browser or use keyboard dictation.'],
      'service-not-allowed':['浏览器语音服务不可用。可使用键盘听写或打字。','The browser speech service is unavailable. Use keyboard dictation or typing.'],
      'audio-capture':['找不到可用麦克风。可使用键盘听写或打字。','No microphone is available. Use keyboard dictation or typing.'],
      network:['语音服务未连接。可稍后重试，或使用键盘听写。','The speech service could not connect. Retry or use keyboard dictation.'],
      'language-not-supported':['此浏览器不支持所选识别语言，可切换语言或使用键盘听写。','The browser cannot recognize the selected language. Choose another language or use keyboard dictation.'],
      'playback-error':['朗读未完成，请查看屏幕上的预约条件。','Readback failed. Review the appointment details on screen.'],
      unavailable:['当前无法启动语音，可使用手机键盘的听写按钮或直接打字。','Voice input is unavailable. Use your keyboard dictation button or type the request.']
    };
    language.value = bookingVoiceLanguage(activeLocale);
    bookingVoice = createBookingVoice({
      language:()=>language.value,
      onStatus:key=>{voiceStatus.textContent=uiText(...(statuses[key] || statuses.unavailable));},
      onTranscript:transcript=>{
        const prefix = textInput.value.trim();
        textInput.value = (prefix ? prefix+' '+transcript : transcript).slice(0,textInput.maxLength);
        textInput.dispatchEvent(new Event('input',{bubbles:true}));
      },
      onBusy:busy=>{
        toggle.setAttribute('aria-pressed',String(busy));
        toggle.textContent = busy ? uiText('停止语音输入','Stop voice input') : uiText('开始语音输入','Start voice input');
        language.disabled = interpret.disabled = form.elements.search.disabled = readback.disabled = busy;
      },
      onPlaying:playing=>{stopSpeech.disabled=!playing;}
    });
    const voice = bookingVoice;
    toggle.disabled = !voice.canListen;
    if (!voice.canListen) voiceStatus.textContent = uiText(...statuses.unavailable);
    readback.hidden = stopSpeech.hidden = !voice.canSpeak;
    toggle.onclick = ()=>{
      if (voice.isListening()) voice.stop();
      else if (canEditTimer()) {
        el('bookingAssistantResults').replaceChildren();
        voice.start();
      }
    };
    stopSpeech.onclick = voice.stopSpeech;
    let interpretedText = '';
    const read = ()=>[...list.querySelectorAll('[data-assistant-guest]')].map(row=>{
      const staff = row.querySelector('[data-input="staff"]').value;
      return {serviceId:row.querySelector('[data-input="service"]').value,
        duration:row.querySelector('[data-input="duration"]').value,
        staffId:staff==='*' ? '' : staff,reviewStaff:staff==='',
        genderPreference:row.querySelector('[data-input="gender"]').value || 'review'};
    });
    function renderGuests(seed) {
      const size = Number(form.elements.guests.value) || seed?.length;
      if (!Number.isInteger(size) || size<1 || size>30) return;
      const prior = seed || read();
      list.innerHTML = Array.from({length:size},(_,index)=>{
        const guest = prior[index] || {serviceId:'',duration:60,staffId:''};
        return `<fieldset data-assistant-guest class="assistant-guest">
          <legend>${label('顾客','Guest')} ${index+1}</legend>
          <div class="payroll-fields">
            <label class="ps-field">${label('项目','Service')}<select data-input="service" required>
              ${apOption('',uiText('选择项目','Select service'),guest.serviceId)}
              ${state.services.map(service=>apOption(service.id,service.name,guest.serviceId)).join('')}
            </select></label>
            <label class="ps-field">${label('分钟','Minutes')}<input data-input="duration" type="number" min="15" max="720" value="${e(guest.duration)}" required></label>
            <label class="ps-field">${label('顾客点名（选填）','Requested therapist (optional)')}<select data-input="staff" required>
              ${guest.reviewStaff ? apOption('',uiText('请核对点名技师','Confirm requested therapist'),'') : ''}
              ${apOption('*',uiText('不限技师','Any therapist'),guest.reviewStaff?'':guest.staffId || '*')}
              ${employees.map(employee=>apOption(employee.id,employee.name,guest.staffId)).join('')}
            </select></label>
            <label class="ps-field">${label('技师性别偏好','Therapist gender preference')}<select data-input="gender" required>
              ${guest.genderPreference==='review' ? apOption('',uiText('请核对性别偏好','Review gender preference'),'') : ''}
              ${apOption('*',uiText('无偏好','Any'),guest.genderPreference || '*')}
              ${apOption('male',uiText('男技师','Male therapist'),guest.genderPreference)}
              ${apOption('female',uiText('女技师','Female therapist'),guest.genderPreference)}
            </select></label>
          </div></fieldset>`;
      }).join('');
    }
    readback.onclick = ()=>{
      if (voice.isListening() || !form.reportValidity()) return;
      if (textInput.value.trim() && textInput.value.trim()!==interpretedText) {
        voiceStatus.textContent = uiText('请先解析最新文字，再朗读表单。','Fill the form from the latest text before reading it back.');
        return;
      }
      const chinese = language.value.startsWith('zh');
      const fields = form.elements, guests = read();
      const intro = chinese
        ? `预约日期 ${fields.date.value}，开始时间 ${fields.time.value}，${guests.length} 位顾客。`
        : `Booking date ${fields.date.value}, start time ${fields.time.value}, ${guests.length} guests.`;
      const details = guests.map((guest,index)=>{
        const service = state.services.find(item=>item.id===guest.serviceId)?.name || '';
        const name = employees.find(employee=>employee.id===guest.staffId)?.name;
        const preference = guest.genderPreference==='male' ? (chinese?'男技师':'male therapist')
          : guest.genderPreference==='female' ? (chinese?'女技师':'female therapist') : '';
        return chinese
          ? `第 ${index+1} 位，${service}，${guest.duration} 分钟，${name?'点名 '+name:preference||'不限技师'}。`
          : `Guest ${index+1}, ${service}, ${guest.duration} minutes, ${name?'requested therapist '+name:preference||'any available therapist'}.`;
      });
      const wait = fields.maxWait.value;
      voice.speak([intro,...details,chinese
        ? (Number(wait) ? `分批最多等 ${wait} 分钟。` : '所有顾客一起开始。')
        : (Number(wait) ? `Maximum wait between waves, ${wait} minutes.` : 'All guests start together.')]);
    };
    renderGuests();
    form.elements.guests.onchange = ()=>renderGuests();
    form.oninput = ()=>el('bookingAssistantResults').replaceChildren();
    el('assistantInterpret').onclick = ()=>{
      const text = textInput.value.trim();
      if (!text) {
        review.textContent = uiText('请输入一句预约需求。','Enter a booking request.');
        textInput.focus();
        return;
      }
      const result = parseBookingText(text,{today:todayStr(),services:state.services,employees});
      interpretedText = text;
      const needCount = result.issues.some(issue=>issue.field==='guests');
      form.elements.date.value = result.date;
      form.elements.time.value = result.time;
      form.elements.guests.value = needCount ? '' : result.guests || '';
      form.elements.maxWait.value = result.issues.some(issue=>issue.field==='maxWait') ? '' : result.maxWait ?? 180;
      renderGuests((result.arrangements.length ? result.arrangements : [{serviceId:'',duration:'',staffId:''}])
        .map((guest,index)=>({...guest,reviewStaff:result.issues.some(issue=>issue.field==='staff' && issue.index===index)})));
      const messages = {
        date:['具体预约日期','the booking date'],time:['具体开始时间（如 14:00）','the start time, such as 14:00'],
        guests:['顾客总人数','the total number of guests'],maxWait:['最多等待多少分钟（0–180）','the maximum wait in minutes (0–180)'],
        service:['项目','service'],staff:['点名技师','requested therapist'],duration:['时长','duration']
      };
      messages.gender = ['哪几位顾客有技师性别偏好','which guests have a therapist gender preference'];
      const questions = [...new Set(result.issues.map(issue=>(issue.index===undefined?'':uiText('顾客','Guest')+' '+(issue.index+1)+' · ')
        +uiText(...messages[issue.field])))];
      review.innerHTML = questions.length
        ? `<strong>${label('请在下方补全','Please complete these fields below')}</strong><ul>${questions.map(question=>`<li>${e(question)}</li>`).join('')}</ul>`
        : label('已填入表单。请核对具体日期、时间和逐位安排，再点击查找。','The form is filled in. Review the date, time, and guest details, then check availability.');
      el('bookingAssistantResults').replaceChildren();
    };
    form.onchange = event=>{
      if (event.target.dataset.input==='service') {
        const service = state.services.find(item=>item.id===event.target.value);
        if (service) event.target.closest('[data-assistant-guest]').querySelector('[data-input="duration"]').value = Math.max(15,Number(service.duration)||60);
      }
    };
    el('assistantCopyService').onclick = ()=>{
      const [first,...rest] = [...list.querySelectorAll('[data-assistant-guest]')];
      for (const row of rest) for (const field of ['service','duration']) {
        row.querySelector(`[data-input="${field}"]`).value = first.querySelector(`[data-input="${field}"]`).value;
      }
      el('bookingAssistantResults').replaceChildren();
    };
    form.onsubmit = event=>{
      event.preventDefault();
      if (!form.isConnected || !form.reportValidity() || !canEditTimer()) return;
      if (textInput.value.trim() && textInput.value.trim()!==interpretedText) {
        review.textContent = uiText('预约文字已变化，请先重新解析。','The booking text changed. Fill the form from text again.');
        textInput.focus();
        return;
      }
      const input = Object.fromEntries(new FormData(form)), arrangements = read();
      const request = normalizeBookingRequest({...input,arrangements});
      if (!request || request.arrangements.length!==Number(input.guests)) {
        el('bookingAssistantResults').textContent = uiText('请检查顾客人数、项目和预约时间。','Check guests, services, and time.');
        return;
      }
      renderBookingAssistantResults(request,{contact:input.contact.trim() || '未知 / Unknown',phone:input.phone.trim()});
    };
  }

  function renderBookingAssistantResults(request,contact,conflicts=[]) {
    const options = {check:bookingAssistantAvailability(),open:apMin(apHours().start),close:apMin(apHours().end),today:todayStr()};
    const result = suggestBookings(request,options);
    const form = el('bookingAssistantForm');
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    const reasons = {
      setup:['项目尚未设置设备规则，请先在房间与设备设置配置。','Configure equipment rules for this service first.'],
      interval:['预约以 15 分钟为单位。','Appointments start on 15-minute increments.'],
      hours:['该时段超出营业时间。','That slot falls outside business hours.'],
      past:['该开始时间已过。','That start time has passed.'],
      named:['有指定技师在该时段不可用。','A requested therapist is unavailable at that time.'],
      staff:['该时段可全程服务的技师不足。','Too few therapists are available for the full session.'],
      rooms:['现有房间或设备无法安排整组服务。','Available rooms or equipment cannot accommodate the full group.']
    };
    const kinds = {
      exact:['原时间可安排','Original time is available'],replace:['保留时间，改由其他可用技师服务','Keep the time and use available therapists'],
      sameDay:['同日改时间','Change time on the same day'],otherDay:['改到其他日期','Try another date'],split:['同日分批服务','Split into waves on the same day']
    };
    const root = el('bookingAssistantResults');
    root.innerHTML = (conflicts.length ? `<div role="status"><strong>${label('原方案已变化，请核对更新后的推荐。','The original option changed. Review the updated suggestions.')}</strong>
      <ul>${conflicts.map(({wave,index,reason})=>`<li>${e(wave.date)} · ${e(apTime(wave.minute))}
        ${index==null?'':` · ${label('顾客','Guest')} ${index+1}`} · ${label(...(reasons[reason]||['技师或房间安排已变化','Therapist or room assignment changed']))}</li>`).join('')}</ul></div>`:'')
      +(result.problem ? `<p><strong>${label(...reasons[result.problem])}</strong></p>`:'')
      +result.options.map((option,index)=>`<div class="card assistant-result">
        <strong>${label(...kinds[option.kind])}</strong>
        ${option.sessions.map((wave,part)=>`<div class="assistant-wave">
          <div><strong>${e(wave.date)} · ${e(apTime(wave.minute))}–${e(apTime(wave.minute+wave.duration))}</strong>
          ${part ? ` · ${label('等候','Wait')} ${wave.minute-option.sessions[0].minute} ${label('分钟','min')}` : ''}
          <ul>${wave.booking.guestArrangements.map(guest=>`<li>${label('顾客','Guest')} ${guest.index+1} ·
            ${e(guest.serviceName)} · ${guest.duration} ${label('分钟','min')} · ${e(guest.staffName)}</li>`).join('')}</ul></div>
        </div>`).join('')}
        <button type="button" class="btn-primary" data-plan="${index}">${option.kind==='split'
          ?label('确认并保存全部批次','Confirm and save all waves'):label('确认并保存预约','Confirm and save booking')}</button>
        ${option.sessions.length===1 ? `<button type="button" class="btn-outline" data-plan="${index}" data-edit>${label('带入编辑','Open in editor')}</button>` : ''}
        ${bookingVoice?.canSpeak ? `<button type="button" class="btn-outline" data-read-plan="${index}">${label('朗读方案','Read option')}</button>` : ''}
      </div>`).join('')
      +(result.options.length?`<small>${label('点击确认前，方案尚未占位。','A suggestion does not reserve a slot until confirmed.')}</small>`
        :result.problem==='setup'?'':`<p>${label('所查日期及接下来 7 天内没有找到符合条件的方案。可调整项目、日期或点名技师后再查。','No matching option on the requested date or within the next 7 days. Adjust services, date, or requested therapists.')}</p>`);
    for (const button of root.querySelectorAll('[data-read-plan]')) button.onclick = ()=>{
      const option = result.options[Number(button.dataset.readPlan)];
      if (!option || !bookingVoice || bookingVoice.isListening()) return;
      const chinese = el('assistantVoiceLanguage').value.startsWith('zh');
      const parts = option.sessions.flatMap((wave,index)=>{
        const wait = wave.minute-option.sessions[0].minute;
        const time = apTime(wave.minute), end = apTime(wave.minute+wave.duration);
        const when = chinese ? `第 ${index+1} 批，${wave.date}，${time} 到 ${end}。${index?`等候 ${wait} 分钟。`:''}`
          : `Wave ${index+1}, ${wave.date}, ${time} to ${end}.${index?`Wait ${wait} minutes.`:''}`;
        return [when,...wave.booking.guestArrangements.map(guest=>chinese
          ? `第 ${guest.index+1} 位，${guest.serviceName}，技师 ${guest.staffName}。`
          : `Guest ${guest.index+1}, ${guest.serviceName}, therapist ${guest.staffName}.`)];
      });
      bookingVoice.speak(parts);
    };
    async function recommendAgain(option,session) {
      form.inert = true;
      const refreshed = await refreshCloudFromServer(session);
      if (session!==sessionVersion || !root.isConnected) return;
      form.inert = false;
      if (!el('extraModal').classList.contains('open')) return;
      if (!refreshed) {
        root.innerHTML = `<p role="status">${label('暂时无法确认最新空位，预约资料已保留。','Current availability could not be verified. Your form entries are still here.')}</p>
          <button type="button" class="btn-outline">${label('重试查询','Retry availability check')}</button>`;
        root.querySelector('button').onclick = async event=>{
          event.currentTarget.disabled = true;
          await recommendAgain(option,session);
        };
        return;
      }
      const conflicts = bookingOptionChanges(option,bookingAssistantAvailability());
      const [wave] = option.sessions;
      renderBookingAssistantResults(request,contact,conflicts.length ? conflicts : [{wave}]);
    }
    for (const button of root.querySelectorAll('[data-plan]')) button.onclick = async ()=>{
      const option = result.options[Number(button.dataset.plan)];
      if (!option || bookingVoice?.isListening() || form.inert || !moduleReady() || !requireMerchantPlan('premium')) return;
      const session = sessionVersion;
      const waves = lastHydratedRevision===ledgerRevision && recheckBookingOption(option,bookingAssistantAvailability());
      if (!waves) {
        for (const control of root.querySelectorAll('button')) control.disabled = true;
        await recommendAgain(option,session);
        return;
      }
      if (button.hasAttribute('data-edit')) {
        const wave = waves[0];
        closeModal('extraModal');
        apDate = wave.date;
        apView = 'day';
        renderAppointments();
        apEdit(null,apTime(wave.minute));
        appointmentGuestDrafts = wave.booking.guestArrangements.map((guest,index)=>({
          staffId:guest.staffId,requestedStaffId:guest.requestedStaffId,serviceId:guest.serviceId,duration:guest.duration,
          gender:guest.genderPreference,room:wave.plan.find(segment=>segment.person===index)?.resourceId || ''
        }));
        el('apEditor').dataset.bookingMode = appointmentGuestDrafts.length>1 ? 'group' : 'single';
        if (contact.contact!=='未知 / Unknown') el('aeName').value = contact.contact;
        el('aePhone').value = contact.phone;
        renderAppointmentGuests();
        return;
      }
      for (const control of root.querySelectorAll('button')) control.disabled = true;
      bookingVoice?.stopSpeech();
      form.inert = true;
      const bookings = assistantBookingRows(waves,{...contact,id:()=> 'appt_'+crypto.randomUUID()});
      state.appointments = state.appointments.concat(bookings);
      const outcome = {};
      const store = activeStoreCode;
      const finish = ()=>{
        apDate = waves[0].date;
        apView = 'day';
        agendaStaffFilter = '*';
        renderAppointments();
        if (root.isConnected) showBookingAssistantReceipt(waves,root,form);
      };
      el('assistantSaveStatus').textContent = uiText('正在确认整组预约…','Confirming the entire booking…');
      const saved = await saveModule('appointment',outcome);
      if (session!==sessionVersion) return;
      if (!saved && !outcome.committed) {
        if (!root.isConnected) return;
        el('assistantSaveStatus').textContent = '';
        if (outcome.conflict) {
          await recommendAgain(option,session);
          return;
        }
        root.innerHTML = `<p role="status">${label('整组预约尚未得到保存确认。请核对云端记录后再决定是否重订。','The booking has not been confirmed. Check the server records before booking again.')}</p>
          <button type="button" class="btn-outline">${label('核对预约结果','Check booking status')}</button>`;
        root.querySelector('button').onclick = async event=>{
          const check = event.currentTarget;
          check.disabled = true;
          const receipt = await getDocFromServer(doc(db,'businesses',store,'operationReceipts',outcome.operationId))
            .then(snapshot=>snapshot.exists() ? snapshot.data() : null)
            .catch(()=>null);
          if (session!==sessionVersion || !root.isConnected || !el('extraModal').classList.contains('open')) return;
          if (receipt?.id===outcome.operationId && receipt.kind==='appointment') {
            finish();
            refreshCloudFromServer(session);
            return;
          }
          root.querySelector('p').textContent = uiText('仍无法确认这笔预约，请到预约中心核对后再重订。','This booking is still unconfirmed. Check the appointment calendar before rebooking.');
          check.disabled = false;
        };
        return;
      }
      finish();
    };
  }

  function showBookingAssistantReceipt(waves,root,form) {
    const e = escapeHTML;
    const locale = activeLocale.startsWith('zh');
    const guests = waves.reduce((total,wave)=>total+wave.arrangements.length,0);
    const receipt = [
      uiText('预约已确认','Booking confirmed'),
      `${guests} ${uiText('位顾客','guest(s)')} · ${zone()}`,
      ...waves.flatMap((wave,index)=>[
        `${waves.length>1 ? (locale?`第 ${index+1} 批 · `:`Wave ${index+1} · `):''}${wave.date} · ${apTime(wave.minute)}`,
        ...wave.booking.guestArrangements.map(guest=>`${uiText('顾客','Guest')} ${guest.index+1} · ${guest.serviceName} · ${guest.duration} ${uiText('分钟','min')}`)
      ])
    ].join('\n');
    form.hidden = true;
    el('assistantSaveStatus').textContent = '';
    root.innerHTML = `<div class="card assistant-result">
      <h3 tabindex="-1">${e(uiText('预约回执','Booking receipt'))}</h3>
      <label class="ps-field">${e(uiText('可发送给顾客的确认内容','Confirmation to share with the guest'))}
        <textarea readonly rows="8">${e(receipt)}</textarea>
      </label>
      <button type="button" class="btn-primary">${e(uiText('复制回执','Copy confirmation'))}</button>
      <p role="status"></p>
    </div>`;
    root.querySelector('h3').focus();
    root.querySelector('button').onclick = async ()=>{
      const field = root.querySelector('textarea'), status = root.querySelector('p');
      try {
        await navigator.clipboard.writeText(receipt);
        status.textContent = uiText('已复制。','Copied.');
      } catch {
        field.focus();
        field.select();
        status.textContent = uiText('已选中回执，请使用设备的复制功能。','The confirmation is selected. Use your device’s copy command.');
      }
    };
  }

  window.openBookingAssistant = openBookingAssistant;
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {
      bookingVoice?.cancel();
      bookingVoice?.stopSpeech();
    }
  });
  window.addEventListener('pagehide',closeBookingVoice);

  function renderAppointments() {
    if (el('appointmentView').hidden) return;
    apDate ||= todayStr();
    el('apDay').value = apDate;
    el('apHeading').textContent = apView==='month' ? apDate.slice(0,7) : apDate;
    for (const button of el('appointmentView').querySelectorAll('[data-ap-mode]')) {
      button.setAttribute('aria-pressed',String(button.dataset.apMode===apView));
    }
    const root = el('apCalendar'), all = state.appointments.filter(apActive);
    const previousScroll = root.querySelector('.ap-scroll');
    const key = apView+':'+apDate;
    const top = root.dataset.viewKey===key ? previousScroll?.scrollTop || 0 : 0;
    const left = root.dataset.viewKey===key ? previousScroll?.scrollLeft || 0 : 0;
    root.dataset.viewKey = key;
    apRenderRoster();
    if (apView==='resources') resCalendar();
    else if (apView==='month') renderAppointmentMonths(root,all);
    else if (phoneAppointment.matches) renderAppointmentAgenda(root,rowsForDay(all));
    else v4Calendar(root,rowsForDay(all));
    const scroll = root.querySelector('.ap-scroll');
    if (scroll) {scroll.scrollTop=top;scroll.scrollLeft=left;}
    updateAppointmentCountdowns();
  }

  function apLaneClick(ev,j){if(ev.target!==ev.currentTarget)return;const t=apMin(apHours().start)+Math.floor((ev.clientY-ev.currentTarget.getBoundingClientRect().top)/28)*15;if(j>=scheduleCapacity(apDate,t))return;apEdit(null,apTime(t),'');}
  function apDragStart(ev){apDrag={id:ev.currentTarget.dataset.id,offset:ev.clientY-ev.currentTarget.getBoundingClientRect().top};ev.dataTransfer.setData('text/plain',apDrag.id);ev.dataTransfer.effectAllowed='move';}
  async function apDrop(ev,j){if(!moduleReady())return;ev.preventDefault();const a=state.appointments.find(x=>x.id===ev.dataTransfer.getData('text/plain'));if(!a||a.status==='已开钟'||!canEditTimer())return;const time=apTime(apMin(apHours().start)+Math.max(0,Math.round((ev.clientY-ev.currentTarget.getBoundingClientRect().top-(apDrag?.offset||0))/28))*15),staffId=a.staffId||'';apDrag=null;const next={...a,date:apDate,time,staffId,staffName:state.employees.find(e=>e.id===staffId)?.name||'待分配'};const err=apValidate(next);if(err)return alert(err);Object.assign(a,next);await saveModule('appointment');renderAll();}
  function apValidate(a){const start=apMin(a.time),end=start+apDuration(a),h=apHours();if(!a.date||!a.time||start%15||start<apMin(h.start)||end>apMin(h.end))return '预约必须在营业时间内，开始时间为15分钟倍数';if(a.staffId&&apCount(a)>1)return '多人预约请先拆分，再分配员工';if(a.staffId){const emp=state.employees.find(e=>e.id===a.staffId);if(!emp)return '员工不存在';if(!apStaffScheduled(emp,a.date)||apStaffOffAllDay(emp,a.date))return '该员工当天未排班 / Employee is off duty';if((emp.leaves||[]).some(l=>l.date===a.date&&start<apMin(l.end)&&end>apMin(l.start)))return '该员工在预约期间休息';if(state.appointments.some(x=>x.id!==a.id&&apActive(x)&&x.date===a.date&&x.staffId===a.staffId&&start<apMin(x.time)+apDuration(x)&&end>apMin(x.time)))return '该员工已有重叠预约';}const capacity=v4Capacity(a);if(capacity)return capacity;if(!state.services.some(x=>x.id===a.serviceId))return '请选择服务项目';if(!apRoomPrefs(a).some(Boolean)){a.resourcePlan=[];return '';}return resAssignAppointment(a);}
  const apOption = (value, name, selected) =>
    `<option value="${escapeHTML(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escapeHTML(name)}</option>`;
  let appointmentGuestDrafts = [];
  let appointmentEditorOpener = null;
  let appointmentBackgroundInert = [];

  function syncAppointmentViewport() {
    const viewport = window.visualViewport;
    const editor = el('apEditor');
    if (!viewport || editor.hidden || viewport.scale>1.05) return;
    editor.style.setProperty('--ap-vv-top',viewport.offsetTop+'px');
    editor.style.setProperty('--ap-vv-height',viewport.height+'px');
  }
  window.visualViewport?.addEventListener('resize',syncAppointmentViewport);
  window.visualViewport?.addEventListener('scroll',syncAppointmentViewport);

  function apEdit(id=null, time=null, staffId='') {
    const a = state.appointments.find(item => item.id === id)
      || {date:apDate,time:time || apHours().start,staffId,clientCount:1,duration:60};
    apEditing = id;
    moduleAppointmentEditBase = id ? structuredClone(a) : null;
    const e = escapeHTML, label = (zh,en) => e(uiText(zh,en));
    const opt = apOption;
    const editor = el('apEditor');
    if (editor.hidden) appointmentEditorOpener = document.activeElement;
    editor.hidden = false;
    editor.className = 'ap-editor';
    editor.innerHTML = `<div class="ap-form ap-booking-form" role="dialog" aria-modal="true" aria-labelledby="apBookingTitle">
      <div class="card-title"><h2 id="apBookingTitle">${id ? label('编辑预约','Edit appointment') : label('新增预约','New appointment')}</h2>
      <button type="button" onclick="apCloseEditor()" aria-label="${label('关闭','Close')}">✕</button></div>
      <div class="ap-booking-scroll"><div class="ap-mode-switch" role="group" aria-label="${label('预约类型','Booking type')}">
        <button type="button" id="aeSingleMode" onclick="setAppointmentMode(false)">${label('单人预约','Single guest')}</button>
        <button type="button" id="aeGroupMode" onclick="setAppointmentMode(true)" ${a.groupIndex ? 'disabled' : ''}>${label('多人预约','Group booking')}</button>
      </div>
      <section><h3 id="aeCommonTitle"></h3><div class="ap-fields">
        <label>${label('日期','Date')} <input id="aeDate" type="date" value="${e(a.date)}" onchange="apRefreshStaffOptions()"></label>
        <label>${label('开始时间','Start time')} <input id="aeTime" type="time" step="900" value="${e(a.time)}" onchange="apRefreshStaffOptions()"></label>
        <label><span id="aeNameLabel"></span> <input id="aeName" value="${e(a.custName || '')}"></label>
        <label>${label('电话（选填）','Phone (optional)')} <input id="aePhone" type="tel" value="${e(a.custPhone || '')}"></label>
        <label>${label('会员（选填）','Member (optional)')} <select id="aeMember" onchange="apMemberChanged()">${opt('',uiText('非会员／未知','No member selected'),a.memberId)}${state.members.map(item=>opt(item.id,(item.name||'')+' · '+(item.phone||''),a.memberId)).join('')}</select></label>
      </div></section>
      <section><div class="ap-guest-heading"><h3 id="aeStaffTitle"></h3>
        <label id="aeGuestCountLabel" class="ap-guest-count" hidden>${label('预约人数','Number of guests')}
          <select id="aeGuestCount" onchange="setAppointmentGuestCount(this.value)">
            ${Array.from({length:29},(_,i)=>`<option value="${i+2}">${i+2}</option>`).join('')}
          </select>
        </label>
        <button type="button" class="btn-outline" id="aeAddGuest" onclick="addAppointmentGuest()">＋ ${label('添加顾客','Add guest')}</button></div>
        <p id="aeStaffHelp"></p><div id="aeStaffRows" class="ap-guest-list"></div></section>
      <details class="ap-booking-options"><summary>${label('更多安排：排除技师、颜色与备注','More: excluded staff, color and notes')}</summary><div class="ap-fields">
        <label>${label('排除技师','Exclude therapists')} <select id="aeExclude" multiple onchange="apRefreshStaffOptions()">${state.employees.map(item=>`<option value="${e(item.id)}" ${(a.excludedStaffIds||[]).includes(item.id)?'selected':''}>${e(item.name)}</option>`).join('')}</select></label>
        <label>${label('颜色','Color')} <select id="aeColor">${apColors.map((c,i)=>opt(c,['蓝色','绿色','黄色','紫色','粉色','橙色'][i],apColor(a))).join('')}</select></label>
        <label style="grid-column:1/-1">${label('备注','Notes')} <textarea id="aeNote">${e(a.note || '')}</textarea></label>
      </div></details>
      <p id="apBookingError" class="ap-booking-error" role="alert" hidden></p>
      </div><div class="ap-booking-actions inline-inputs">${a.status==='已开钟'?`<span class="ap-readonly-status">${label('已开钟，不可修改','Started; editing unavailable')}</span>`:`
        <button type="button" class="ap-footer-close" onclick="apCloseEditor()">${label('关闭','Close')}</button>
        <button class="btn-primary" id="aeSave" onclick="addAppointment()"></button><span id="aeGuestTotal" hidden></span>
        ${id && apCount(a)>1 ? `<button type="button" onclick="apSplit()">${label('拆分已有预约','Split existing appointment')}</button>` : ''}
        ${id ? `<button class="btn-danger" onclick="apCancelCurrent()">${label('取消预约','Cancel appointment')}</button>
        <button class="btn-success" onclick="apStartCurrent()">${apCount(a)>1
          ? label('整组开钟','Start group service')
          : '<span data-ui-key="55">立即开单（可提前）</span>'}</button>` : ''}`}
      </div>
    </div>`;
    appointmentGuestDrafts = apGenderSlots(a).map(slot => ({
      staffId:slot.staffId || '', serviceId:slot.serviceId || '', duration:apDuration(slot),
      room:slot.resourcePreferred, gender:slot.genderPreference, requestedStaffId:slot.requestedStaffId
    }));
    editor.dataset.bookingMode = apCount(a) > 1 ? 'group' : 'single';
    renderAppointmentGuests();
    if (!appointmentBackgroundInert.length) {
      for (let node=editor;node && node!==document.body;node=node.parentElement) {
        for (const sibling of node.parentElement.children) {
          if (sibling!==node && !sibling.inert && !sibling.classList.contains('modal-backdrop') && sibling.tagName!=='DIALOG') {
            sibling.inert = true;
            appointmentBackgroundInert.push(sibling);
          }
        }
      }
    }
    syncAppointmentViewport();
    editor.querySelector('.card-title button')?.focus({preventScroll:true});
    editor.onkeydown = event=>{
      if (event.key==='Escape') {event.preventDefault();apCloseEditor();}
    };
  }

  function readAppointmentGuests() {
    return Array.from(el('aeStaffRows').querySelectorAll('.ap-guest-card'), row => ({
      staffId:row.querySelector('[data-field=staff]').value,
      requestedStaffId:row.querySelector('[data-field=requested]').checked ? row.querySelector('[data-field=staff]').value : '',
      serviceId:row.querySelector('[data-field=service]').value,
      duration:row.querySelector('[data-field=duration]').value,
      room:row.querySelector('[data-field=room]').value,
      gender:row.querySelector('[data-field=gender]').value
    }));
  }

  function captureAppointmentGuests() {
    readAppointmentGuests().forEach((guest,index) => { appointmentGuestDrafts[index] = guest; });
  }

  function setAppointmentMode(group) {
    if (group && el('aeGroupMode').disabled) return;
    const editor = el('apEditor');
    const mode = group ? 'group' : 'single';
    if (editor.dataset.bookingMode === mode) return;
    captureAppointmentGuests();
    editor.dataset.bookingMode = mode;
    if (group && appointmentGuestDrafts.length < 2) appointmentGuestDrafts.push(blankAppointmentGuest());
    renderAppointmentGuests();
  }

  function blankAppointmentGuest() {
    return {staffId:'',serviceId:'',duration:60,room:'',gender:''};
  }

  function setAppointmentGuestCount(value) {
    const size = Number(value);
    if (el('apEditor').dataset.bookingMode !== 'group' || !Number.isInteger(size) || size < 2 || size > 30) return;
    captureAppointmentGuests();
    const removed = appointmentGuestDrafts.slice(size);
    if (removed.some(guest => guest.staffId || guest.serviceId || guest.room || guest.gender)
      && !confirm(uiText('减少人数会移除最后几位顾客的安排。继续？','Reducing the count removes the last guests and their arrangements. Continue?'))) {
      el('aeGuestCount').value = String(appointmentGuestDrafts.length);
      return;
    }
    appointmentGuestDrafts = Array.from({length:size},(_,index) => appointmentGuestDrafts[index] || blankAppointmentGuest());
    renderAppointmentGuests();
  }

  function addAppointmentGuest() {
    if (el('apEditor').dataset.bookingMode !== 'group' || appointmentGuestDrafts.length >= 30) return;
    captureAppointmentGuests();
    appointmentGuestDrafts.push(blankAppointmentGuest());
    renderAppointmentGuests();
    el('aeStaffRows').lastElementChild?.querySelector('[data-field=service]')?.focus();
  }

  function removeAppointmentGuest(index) {
    if (el('apEditor').dataset.bookingMode !== 'group' || appointmentGuestDrafts.length <= 2) return;
    captureAppointmentGuests();
    appointmentGuestDrafts.splice(index,1);
    renderAppointmentGuests();
  }

  function renderAppointmentGuests() {
    const group = el('apEditor').dataset.bookingMode === 'group';
    const e = escapeHTML, label = (zh,en) => e(uiText(zh,en));
    el('aeSingleMode').setAttribute('aria-pressed',String(!group));
    el('aeGroupMode').setAttribute('aria-pressed',String(group));
    el('aeCommonTitle').textContent = group ? uiText('共同资料','Shared details') : uiText('预约与顾客资料','Booking and customer details');
    el('aeNameLabel').textContent = group ? uiText('联系人（选填）','Contact (optional)') : uiText('顾客姓名（选填）','Customer name (optional)');
    el('aeStaffTitle').textContent = group ? uiText('逐位安排','Individual arrangements') : uiText('服务安排','Service details');
    el('aeGuestCountLabel').hidden = !group;
    el('aeGuestCount').value = group ? String(appointmentGuestDrafts.length) : '2';
    const total = el('aeGuestTotal');
    if (total) {
      total.hidden = !group;
      total.textContent = group ? uiText(`共 ${appointmentGuestDrafts.length} 位顾客`,`${appointmentGuestDrafts.length} guests`) : '';
    }
    el('aeAddGuest').hidden = !group;
    el('aeAddGuest').disabled = appointmentGuestDrafts.length >= 30;
    el('aeStaffHelp').textContent = group
      ? uiText('每位顾客可指定技师或留待分配，也可选择不同项目与时长。','Choose a therapist or leave each guest unassigned. Services and durations can differ.')
      : uiText('技师和房间可以先留空。','Therapist and room are optional.');
    if (el('aeSave')) el('aeSave').textContent = group ? uiText('保存整组预约','Save group booking') : uiText('保存预约','Save appointment');
    el('apBookingError').hidden = true;
    const rows = group ? appointmentGuestDrafts : appointmentGuestDrafts.slice(0,1);
    el('aeStaffRows').innerHTML = rows.map((guest,index) => `<div class="ap-guest-card">
      <div class="ap-guest-card-head"><strong>${group ? label('顾客','Guest')+' '+(index+1) : label('预约明细','Appointment details')}</strong>
        <span data-guest-end></span>${group && rows.length>2 ? `<button type="button" onclick="removeAppointmentGuest(${index})">${label('移除','Remove')}</button>` : ''}</div>
      <div class="ap-fields">
      <label>${label('项目','Service')} <select data-field="service" onchange="changeAppointmentGuestService(this)">${apOption('',uiText('选择项目','Select service'),guest.serviceId)}${state.services.map(item=>apOption(item.id,item.name,guest.serviceId)).join('')}</select></label>
      <label>${label('时长（分钟）','Duration (min)')} <input data-field="duration" type="number" min="15" max="720" step="1" value="${e(guest.duration)}" oninput="apRefreshStaffOptions()"></label>
      <label>${label('技师','Therapist')} <select data-field="staff" data-selected="${e(guest.staffId)}" onchange="apRefreshStaffOptions()"></select></label>
      <label><span>${label('顾客点名','Requested by guest')}</span><input type="checkbox" data-field="requested" ${guest.staffId && guest.requestedStaffId===guest.staffId?'checked':''}></label>
      <label>${label('房间（选填）','Room (optional)')} <select data-field="room">${apOption('',uiText('到店后安排','Unassigned'),guest.room)}${resources().filter(item=>item.enabled!==false||item.id===guest.room).map(item=>apOption(item.id,item.name,guest.room)).join('')}</select></label>
      <label>${label('技师性别偏好','Therapist gender preference')} <select data-field="gender" onchange="apRefreshStaffOptions()">${[['',uiText('无偏好','Any')],['male',uiText('男','Male')],['female',uiText('女','Female')]].map(([key,name])=>apOption(key,name,guest.gender)).join('')}</select></label>
      </div><p class="ap-booking-error" data-guest-error role="alert" hidden></p></div>`).join('');
    apRefreshStaffOptions();
  }

  function changeAppointmentGuestService(input) {
    const service = state.services.find(item => item.id === input.value);
    if (service) input.closest('.ap-guest-card').querySelector('[data-field=duration]').value = service.duration || 60;
    apRefreshStaffOptions();
  }

  function apRefreshStaffOptions() {
    const root = el('aeStaffRows');
    if (!root) return;
    const day = el('aeDate').value || apDate, time = el('aeTime').value || apHours().start;
    const excluded = Array.from(el('aeExclude').selectedOptions, option => option.value);
    const cards = Array.from(root.querySelectorAll('.ap-guest-card'));
    const ids = cards.map(card => {
      const select = card.querySelector('[data-field=staff]');
      return select.dataset.selected ?? select.value;
    });
    const staff = apStaffColumns(day);
    cards.forEach((card,index) => {
      const id = ids[index];
      const gender = card.querySelector('[data-field=gender]').value;
      const duration = Number(card.querySelector('[data-field=duration]').value);
      const end = apMin(time)+duration;
      card.querySelector('[data-guest-end]').textContent = duration > 0 && end < 1440
        ? uiText('预计结束 ','Ends ') + apTime(end) : '';
      const select = card.querySelector('[data-field=staff]');
      const options = staff.map(employee => {
        const unavailable = !apStaffScheduled(employee,day) || apStaffLeaveAt(employee,day,time,duration)
          || excluded.includes(employee.id) || (gender && gender !== employee.gender)
          || state.appointments.some(item => item.id !== apEditing && apActive(item) && item.date === day
            && apGenderSlots(item).some(slot => slot.staffId === employee.id
              && apMin(time) < apMin(slot.time)+apDuration(slot) && end > apMin(slot.time)));
        const taken = ids.some((staffId,guest) => guest !== index && staffId === employee.id);
        const suffix = unavailable ? uiText(' · 该时段不可用',' · Unavailable') : taken ? uiText(' · 已为同组选择',' · Assigned in this group') : '';
        const option = new Option(employee.name + suffix,employee.id,false,employee.id===id);
        option.disabled = !!(unavailable || taken) && employee.id !== id;
        return option;
      });
      if (id && !staff.some(employee => employee.id===id)) options.unshift(new Option(uiText('原分配需核对','Check previous assignment'),id,false,true));
      select.replaceChildren(new Option(uiText('待分配','Unassigned'),'',false,!id),...options);
      const requested = card.querySelector('[data-field=requested]');
      if (!id || (select.dataset.priorStaff && select.dataset.priorStaff!==id)) requested.checked = false;
      requested.disabled = !id;
      select.dataset.priorStaff = id;
      delete select.dataset.selected;
    });
  }

  Object.assign(window,{setAppointmentMode,setAppointmentGuestCount,addAppointmentGuest,removeAppointmentGuest,changeAppointmentGuestService});
  function resManualCurrent(){if(apEditing)resManual(apEditing,'appointment');else alert(uiText("请先保存预约，再指定设备","Save the appointment before assigning equipment"));} Object.assign(window,{resManualCurrent});
  function apCloseEditor() {
    const editor = el('apEditor');
    editor.hidden = true;
    editor.style.removeProperty('--ap-vv-top');
    editor.style.removeProperty('--ap-vv-height');
    for (const node of appointmentBackgroundInert) node.inert = false;
    appointmentBackgroundInert = [];
    apEditing = null;
    appointmentEditorOpener?.focus({preventScroll:true});
    appointmentEditorOpener = null;
  }
  function apMemberChanged(){const m=state.members.find(x=>x.id===el('aeMember').value);if(m){el('aeName').value=m.name||'';el('aePhone').value=m.phone||'';}}

  let moduleEmployeeEditBase=null,moduleAppointmentEditBase=null;
  function moduleReady(){if(!canEditTimer()||!navigator.onLine||cloudDirty||savePendingCount||confirmedStartBusy||squareBusy||state.paymentPending||remoteRefreshRunning||!lastSyncedState||state.employeeSchema!==1||state.operationalSchema!==1){alert(uiText("请先完成云端同步 / Finish cloud sync first","Wait for cloud sync to finish first"));return false;}return true;}
  async function saveModule(kind,outcome=null){
    const session=sessionVersion,store=activeStoreCode,target=cloudDocRef,base=lastSyncedState,rev=ledgerRevision;
    const key=kind==='employee'?'employees':'appointments';
    const before=syncClone(base[key]),after=syncClone(state[key]);
    const audit=syncClone(base.auditLogs||[]); const operationId=crypto.randomUUID();
    if(outcome) outcome.operationId=operationId;
    const validationState=kind==='appointment'?syncClone(state):null;
    state[key]=before;state.auditLogs=audit;confirmedStartBusy=true;
    try{
      if (kind==='employee') {
        const plan = currentMerchantPlan();
        if (!employeeExpansionAllowed(before,after,plan)) {
          const message=uiText(`此套餐最多 ${staffLimits[plan]} 位在职员工。`,`This plan allows up to ${staffLimits[plan]} active employees.`);
          if(plan==='premium') alert(message);
          else openPlanDialog(plan==='free'?'business':'premium',false,message);
          return false;
        }
      }
      const rows=list=>kind==='employee'?list.flatMap(e=>splitEmployee(e).map((data,i)=>({group:employeeGroups[i],id:e.id,data}))):opRows('appointments',list).map(data=>({group:'appointments',id:data.id,data}));
      const old=rows(before),next=rows(after),map=items=>new Map(items.map(x=>[x.group+'/'+x.id,x]));const a=map(old),b=map(next);
      const changes=[...new Set([...a.keys(),...b.keys()])].filter(k=>!syncEqual(a.get(k)?.data,b.get(k)?.data)).map(k=>{const x=b.get(k)||a.get(k);return {ref:doc(db,'businesses',store,x.group,x.id),before:a.get(k)?.data,after:b.get(k)?.data};});
      if(!changes.length)return true;
      const ids=kind==='employee'?after.map(e=>e.id):next.map(e=>e.id);
      await trackReceipt(kind,operationId,async()=>{
        const revision = await commitModule({run:fn=>runTransaction(db,fn),target,receipt:doc(db,'businesses',store,'operationReceipts',operationId),operationId,kind,changes,ids,expectedRevision:rev,equal:syncEqual,timestamp:serverTimestamp,lockRef:key=>doc(db,'businesses',store,'appointmentLockRevisions',key),validateAppointment:()=>{const previous=state;try{state=validationState;const changed=after.filter(a=>!syncEqual(before.find(b=>b.id===a.id),a));validateReservations({appointments:after,changed,resources:resources(),timers:state.timers,capacity:v4Capacity});}finally{state=previous;}},authorized:()=>session===sessionVersion&&store===activeStoreCode&&currentUser?.uid===ADMIN_UID});
        if(outcome) outcome.committed=true;
        return revision;
      });
      if(session!==sessionVersion)return false;
      const latest=await hydrateLedger(target);if(session!==sessionVersion)return false;mergeStateData(latest);renderAll();return true;
    }catch(e){
      if(session===sessionVersion){
        if(outcome) {
          outcome.conflict = !outcome.committed && ['Ledger changed; reload before saving','Record conflict','Staff reservation conflict','Resource reservation conflict'].includes(e.message);
        } else alert('保存未确认，请刷新核对后再试 / Save not confirmed: '+e.message);
        if (!outcome?.committed) setCloudBadge('⚠️ 保存未确认 / Not confirmed','tag-amber');
      }
      return false;
    }
    finally{
      if(session===sessionVersion){
        confirmedStartBusy=false;
        remoteRefreshRequested=true;
        if(!outcome?.conflict) refreshCloudFromServer(session);
      }
    }
  }
  function showAppointmentGuestError(message,index) {
    const error = el('aeStaffRows').querySelectorAll('[data-guest-error]')[index] || el('apBookingError');
    error.textContent = message;
    error.hidden = false;
    error.scrollIntoView({block:'nearest'});
  }

  async function addAppointment() {
    if (!moduleReady()) return;
    const old = state.appointments.find(item => item.id === apEditing);
    if (old?.status === '已开钟') return;
    if (apEditing && (!old || !syncEqual(old,moduleAppointmentEditBase))) {
      return alert(uiText('预约已变化，请重新打开','Appointment changed. Reopen it.'));
    }
    const v = id => el(id).value;
    const guests = readAppointmentGuests();
    const group = guests.length > 1;
    if (group && !requireMerchantPlan('business')) return;
    const date = v('aeDate'), time = v('aeTime');
    el('apBookingError').hidden = true;
    for (const error of el('aeStaffRows').querySelectorAll('[data-guest-error]')) error.hidden = true;
    if (!date || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      return showAppointmentGuestError(uiText('请填写日期和开始时间。','Enter the booking date and start time.'));
    }
    const seen = new Set();
    for (const [index,guest] of guests.entries()) {
      const minutes = Number(guest.duration);
      if (!state.services.some(service => service.id === guest.serviceId)) {
        return showAppointmentGuestError(uiText('请选择服务项目。','Choose a service.'),index);
      }
      if (!Number.isInteger(minutes) || minutes < 15 || minutes > 720) {
        return showAppointmentGuestError(uiText('请输入 15 到 720 分钟的整数。','Enter a whole duration from 15 to 720 minutes.'),index);
      }
      if (guest.staffId && seen.has(guest.staffId)) {
        return showAppointmentGuestError(uiText('请为这位顾客选择不同的技师。','Choose a different therapist for this guest.'),index);
      }
      if (guest.staffId) seen.add(guest.staffId);
    }
    const id = old?.id || 'appt_'+crypto.randomUUID();
    const common = {date,time,custName:v('aeName').trim() || '未知 / Unknown',custPhone:v('aePhone').trim(),
      memberId:v('aeMember'),color:v('aeColor'),note:v('aeNote'),showNoteOnBlock:true,status:'已预约',
      excludedStaffIds:[...el('aeExclude').selectedOptions].map(option => option.value)};
    const arrangements = guests.map(guest => ({
      duration:Number(guest.duration), serviceId:guest.serviceId,
      serviceName:state.services.find(service => service.id === guest.serviceId).name,
      staffId:guest.staffId, staffName:state.employees.find(employee => employee.id === guest.staffId)?.name || '待分配',
      genderPreference:guest.gender, resourcePreferred:guest.room, requestedStaffId:guest.requestedStaffId === guest.staffId ? guest.staffId : ''
    }));
    const booking = {
      ...old, ...common, ...arrangements[0], id, clientCount:guests.length,
      guestArrangements:group ? arrangements : [],
      genderPreferences:arrangements.map(guest => guest.genderPreference),
      resourcePreferences:arrangements.map(guest => guest.resourcePreferred)
    };
    if (group) {
      booking.staffId = '';
      booking.requestedStaffId = '';
      booking.staffName = '待分配';
      booking.duration = Math.max(...arrangements.map(guest => guest.duration));
      booking.serviceName = [...new Set(arrangements.map(guest => guest.serviceName))].join(' · ');
    }
    for (const [index,slot] of apGenderSlots(booking).entries()) {
      if (!slot.staffId) continue;
      const employee = state.employees.find(item => item.id === slot.staffId);
      if (!employee || !v4Eligible(employee,slot)) {
        return showAppointmentGuestError(uiText('指定技师不符合偏好或该时段不可用。','The selected therapist is unavailable or does not match preferences.'),index);
      }
    }
    const error = apValidate(booking);
    if (error) return showAppointmentGuestError(error);
    state.appointments = state.appointments.filter(item => item.id !== id).concat(booking);
    apDate = date;
    apView = 'day';
    apCloseEditor();
    await saveModule('appointment');
    renderAll();
  }

  async function apSplit() {
    if (!moduleReady()) return;
    const a = state.appointments.find(item => item.id === apEditing);
    if (!a || a.status !== '已预约' || apCount(a) < 2) return;
    if (!syncEqual(a,moduleAppointmentEditBase)) {
      return alert(uiText('预约已变化，请重新打开','Appointment changed. Reopen it.'));
    }
    if (!confirm(uiText('按已保存的预约拆分为单人预约？未保存的修改不会应用。',
      'Split this saved appointment into individual appointments? Unsaved changes will be discarded.'))) return;
    const split = apGenderSlots(a).map((slot,index) => ({
      ...slot, id:'appt_'+crypto.randomUUID(), groupId:a.groupId || a.id, groupIndex:index+1, clientCount:1,
      guestArrangements:[], genderPreferences:[slot.genderPreference],
      resourcePreferences:[slot.resourcePreferred],
      resourcePlan:Array.isArray(a.resourcePlan)
        ? a.resourcePlan.filter(p => p.person === index).map(p => ({...p,person:0})) : null
    }));
    state.appointments = state.appointments.filter(item => item.id !== a.id).concat(split);
    apCloseEditor();
    await saveModule('appointment');
    renderAll();
  }
  async function deleteAppointment(id){if(!moduleReady())return;if(!canEditTimer())return alert(uiText("请先连接云端并登录店长账号 / Connect to cloud and sign in as admin","Connect to the cloud and sign in as the owner first."));const a=state.appointments.find(x=>x.id===id);if(!a)return alert(uiText("预约不存在 / Appointment not found","Appointment not found"));if(a.status==='已开钟')return alert(uiText("已开钟的预约不可取消","Started appointments cannot be cancelled."));if(a.status==='已取消')return alert(uiText("预约已取消","Appointment cancelled."));if(!confirm(uiText("确认取消预约？ / Cancel this appointment?","Cancel this appointment?")))return;a.status='已取消';apCloseEditor();renderAppointments();const saved=await saveModule('appointment');renderAll();if(!saved)alert(uiText("取消状态尚未同步到云端，请检查连接及保存状态。 / Cancellation not synced. Check cloud status.","Cancellation has not synced to the cloud. Check connection and save status."));}
  function oldStartApptTimer(id){const a=state.appointments.find(x=>x.id===id);if(!a||a.status!=='已预约'||!canEditTimer())return;if(a.date!==todayStr()||apCount(a)!==1||!a.staffId||!a.serviceId)return alert(uiText("仅当天已分配员工及项目的单人预约可以开钟","Only today's single-guest appointments with an assigned employee and service can be started"));const before=state.timers.length;startServiceTimer(a.serviceId,a.staffId,a);if(state.timers.length===before)return;const t=state.timers.at(-1);t.appointmentId=a.id;t.durationMins=apDuration(a);t.endTime=t.startTime+t.durationMins*60000;trackTimer(t);a.status='已开钟';saveState();apCloseEditor();showDispatchBoard();renderAll();}
  Object.assign(window,{apCancelCurrent:()=>deleteAppointment(apEditing),apStartCurrent:()=>startApptTimer(apEditing),apMode,apToday,apMove,apSelect,apSettings,apSaveHours,apLaneClick,apDragStart,apDrop,apEdit,apCloseEditor,apMemberChanged,apRefreshStaffOptions,apSplit,apSetDate:v=>{apDate=v;renderAppointments();}});
  /* =========================================================
     第11项：员工管理（排班休息 + 密码保护敏感信息：地址/SSN/紧急联系人）
  ========================================================= */
  async function toggleSensitiveStaffLock() {
    if (!currentUser || currentUser.uid !== ADMIN_UID || !initialCloudLoaded) return;
    if (sensitiveUnlocked) { employeeLock(); return; }
    const id = el('editEmpId').value;
    if (!await verifyOperationPin(uiText('查看员工私人资料？','Unlock private employee information?'))
      || id !== el('editEmpId').value || el('employeeEditor').hidden) return;
    sensitiveUnlocked = true;
    el('sensitiveInputRow').style.display = 'flex';
    el('unlockSensitiveBtn').textContent = uiText('隐藏','Hide');
    const employee = state.employees.find(item => item.id === id);
    el('empAddress').value = employee?.address || '';
    el('empEmergency').value = employee?.emergency || '';
  }
  function employeeLock(){sensitiveUnlocked=false;el('sensitiveInputRow').style.display='none';el('unlockSensitiveBtn').textContent='验证身份 / Verify identity';for(const id of ['empAddress','empSSN','empEmergency'])el(id).value='';}
  function openStaffLeaveModal(empId) {
    const emp = state.employees.find(e => e.id === empId);
    if (!emp) return;
    document.getElementById('leaveEmpId').value = emp.id;
    document.getElementById('staffLeaveTitle').textContent = `🗓️ ${emp.name} — 排班休息设置`;
    renderStaffLeaves(emp);
    document.getElementById('staffLeaveModal').classList.add('open');
  }

  function addStaffLeave() {
    const empId = document.getElementById('leaveEmpId').value;
    const emp = state.employees.find(e => e.id === empId);
    if (!emp) return;
    const date = document.getElementById('leaveDate').value || todayStr();
    const start = document.getElementById('leaveStart').value || '09:00';
    const end = document.getElementById('leaveEnd').value || '21:00';
    const reason = document.getElementById('leaveReason').value.trim() || '排班休息';
    if (!Array.isArray(emp.leaves)) emp.leaves = [];
    emp.leaves.unshift({ id: 'lv_' + Date.now(), date, start, end, reason });
    document.getElementById('leaveReason').value = '';
    saveState();
    renderStaffLeaves(emp);
    renderAll();
  }

  function deleteStaffLeave(empId, leaveId) {
    const emp = state.employees.find(e => e.id === empId);
    if (!emp || !Array.isArray(emp.leaves)) return;
    emp.leaves = emp.leaves.filter(l => l.id !== leaveId);
    saveState();
    renderStaffLeaves(emp);
    renderAll();
  }

  function renderStaffLeaves(emp) {
    document.getElementById('staffLeaveTableBody').innerHTML = (emp.leaves || []).map(l => `
      <tr>
        <td>${escapeHTML(l.date)}</td>
        <td>${escapeHTML(l.start)} - ${escapeHTML(l.end)}</td>
        <td>${escapeHTML(l.reason)}</td>
        <td><button class="btn-danger btn-sm" onclick="deleteStaffLeave('${emp.id}', '${l.id}')">删</button></td>
      </tr>
    `).join('') || '<tr><td colspan="4">暂无排班休息记录</td></tr>';
  }

  let employeeSaving=false;
  function employeeActive(e){return !!e&&!e.archived;}
  function employeeProvider(e){return employeeActive(e)&&e.serviceProvider!==false;}
  function employeeClose(){if(employeeSaving)return;employeeLock();el('employeeEditor').hidden=true;el('editEmpId').value='';}
  function employeeNew(){editEmployee('');}
  function editEmployee(id){if(employeeSaving||currentUser?.uid!==ADMIN_UID||!initialCloudLoaded)return;const emp=state.employees.find(e=>e.id===id);moduleEmployeeEditBase=emp?structuredClone(emp):null;employeeLock();el('employeeEditor').hidden=false;el('employeeEditorTitle').textContent=emp?'编辑 '+emp.name:'新增员工 / New employee';el('editEmpId').value=emp?.id||'';for(const [k,v] of Object.entries({empName:emp?.name,empRole:emp?.role||'按摩师',empBase:emp?.base,empTax:emp?.tax,empPhone:emp?.phone,empGender:emp?.gender,empHire:emp?.hireDate}))el(k).value=v??'';el('empService').checked=emp?.serviceProvider!==false;el('employeeSaveStatus').textContent='';el('employeeActions').innerHTML=emp?`<button onclick="openStaffSchedule()"><span data-ui-key=56>排班</span></button><button onclick="openStaffLeaveModal('${emp.id}')"><span data-ui-key=57>临时请假</span></button><button onclick="openStaffDetailModal('${emp.id}')"><span data-ui-key=58>业绩</span></button><button onclick="inviteStaff('${emp.id}')"><span data-ui-key=59>账号</span></button><button class="btn-warning" onclick="deleteEmployee('${emp.id}')">${emp.archived?'恢复在职 / Restore':'离职归档 / Archive'}</button>`:'';el('employeeEditor').scrollIntoView({block:'nearest'});}
  async function saveEmployee(){if(!moduleReady())return;if(employeeSaving||currentUser?.uid!==ADMIN_UID||!initialCloudLoaded)return;const id=el('editEmpId').value,name=el('empName').value.trim(),gender=el('empGender').value,phone=el('empPhone').value.trim(),role=el('empRole').value.trim()||'按摩师',base=Number(el('empBase').value),tax=Number(el('empTax').value),serviceProvider=el('empService').checked,hireDate=el('empHire').value;
    if(!name||!['male','female'].includes(gender)||!Number.isFinite(base)||!Number.isFinite(tax)||base<0||tax<0)return alert(uiText("请填写姓名、性别及有效薪资 / Complete required fields","Enter a name, gender and valid pay details"));if(phone&&(!normalizePhone(phone)||state.employees.some(e=>e.id!==id&&normalizePhone(e.phone)===normalizePhone(phone))))return alert(uiText("手机号无效或重复","Phone number is invalid or already in use"));
    let emp=state.employees.find(e=>e.id===id);if(id&&(!emp||!syncEqual(emp,moduleEmployeeEditBase)))return alert('Employee changed; reopen');if(emp&&!serviceProvider&&employeeProvider(emp)&&employeeHasWork(emp.id))return alert(uiText("请先处理未完成服务及未来预约","Resolve outstanding services and appointments"));
    if(!emp){emp={id:'emp_'+crypto.randomUUID(),leaves:[],portalDisabled:true};state.employees.push(emp);el('editEmpId').value=emp.id;}Object.assign(emp,{name,gender,phone,role,base,tax,serviceProvider,hireDate});if(sensitiveUnlocked)Object.assign(emp,{address:el('empAddress').value.trim(),emergency:el('empEmergency').value.trim()});addAudit('员工资料更新',name);employeeSaving=true;el('employeeSaveButton').disabled=true;el('employeeSaveStatus').textContent='正在同步 / Syncing';try{const ok=await saveModule('employee');renderAll();el('employeeSaveStatus').textContent=ok?'已保存 / Saved':'云端保存未确认，请检查同步状态 / Not confirmed';if(ok){employeeSaving=false;employeeClose();}}finally{employeeSaving=false;el('employeeSaveButton').disabled=false;}}
  function employeeHasWork(id){return state.timers.some(t=>t.staffId===id||timerCredit(t).id===id)||state.appointments.some(a=>a.date>=todayStr()&&!['已取消','已完成','cancelled','completed'].includes(a.status)&&apGenderSlots(a).some(slot=>slot.staffId===id));}
  let managementVerificationBusy = false;

  async function verifyOperationPin(message) {
    const user = currentUser;
    const session = sessionVersion;
    if (!user || user.uid !== ADMIN_UID || !initialCloudLoaded || managementVerificationBusy) return false;
    if (!/^\d{4}$/.test(state.timerCancelPin)) {
      alert(uiText('请先在服务计时看板点击「设置／修改结束与取消密码」。',
        'Set the four-digit PIN from the Service Timers board first.'));
      return false;
    }
    const dialog = el('managementDeleteDialog');
    const input = el('managementDeletePassword');
    managementVerificationBusy = true;
    try {
      input.value = '';
      el('managementDeleteMessage').textContent = message;
      dialog.returnValue = '';
      const pin = await new Promise(resolve => {
        dialog.showModal();
        dialog.addEventListener('close', () => {
          const value = dialog.returnValue === 'verify' ? input.value : null;
          input.value = '';
          resolve(value);
        }, {once: true});
      });
      if (pin === null || session !== sessionVersion || currentUser?.uid !== user.uid
        || user.uid !== ADMIN_UID || !initialCloudLoaded) return false;
      if (!/^\d{4}$/.test(pin) || pin !== state.timerCancelPin) {
        alert(uiText('四位数密码错误，操作未执行。','Incorrect four-digit PIN. No change was made.'));
        return false;
      }
      return true;
    } finally {
      input.value = '';
      managementVerificationBusy = false;
    }
  }

  async function deleteEmployee(id) {
    if (!moduleReady() || employeeSaving || !currentUser || currentUser.uid !== ADMIN_UID || !initialCloudLoaded) return;
    const original = state.employees.find(employee => employee.id === id);
    if (!original) return;
    if (original.archived) {
      if (!confirm(uiText('恢复在职？账号需单独启用。','Restore this employee? The account must be enabled separately.'))) return;
    } else {
      if (employeeHasWork(id)) return alert(uiText('请先处理未结账服务及未来预约','Resolve unpaid services and future appointments first.'));
      const verified = await verifyOperationPin(uiText(
        `归档「${original.name}」？历史记录保留，账号将停用。`,
        `Archive ${original.name}? Their history will be kept and their account will be disabled.`
      ));
      if (!verified || employeeSaving || !moduleReady()) return;
    }

    const employee = state.employees.find(item => item.id === id);
    if (employee !== original || (!employee.archived && employeeHasWork(id))) {
      return alert(uiText('员工状态已变化，请重新检查。','Employee status has changed. Check again.'));
    }
    employee.archived = !employee.archived;
    if (employee.archived) {
      employee.portalDisabled = true;
      if (state.selectedStaffId === id) state.selectedStaffId = null;
    }
    addAudit(employee.archived ? '员工离职' : '恢复在职', employee.name);
    employeeSaving = true;
    try {
      const ok = await saveModule('employee');
      renderAll();
      if (!ok) alert(uiText('云端保存未确认','Cloud save not confirmed.'));
      else { employeeSaving = false; employeeClose(); }
    } finally {
      employeeSaving = false;
    }
  }
  function employeeRender() {
    const query = el('employeeSearch').value.trim().toLowerCase();
    const filter = el('employeeFilter').value;
    const day = todayStr();
    const e = escapeHTML;
    const active = state.employees.filter(employeeActive);
    el('employeeStats').textContent = `${uiText('在职','Active')} ${active.length} · ${uiText('今日服务排班','Scheduled today')} ${active.filter(x=>apStaffScheduled(x,day)).length} · ${uiText('离职','Archived')} ${state.employees.length-active.length}`;
    const rows = state.employees.filter(employee =>
      (filter === 'all' || (filter === 'active' ? !employee.archived : employee.archived))
      && `${employee.name} ${employee.phone || ''} ${employee.loginEmail || ''}`.toLowerCase().includes(query)
    );
    el('empTableBody').innerHTML = rows.map(employee => {
      const shift = scheduleInfo(employee, day);
      const gender = employee.gender === 'male' ? uiText('男 / M','Male')
        : employee.gender === 'female' ? uiText('女 / F','Female') : uiText('性别待完善','Gender not set');
      const provider = employee.serviceProvider === false ? ' · ' + uiText('非服务人员','Non-service staff') : '';
      const shiftLabel = employee.archived ? uiText('离职','Archived')
        : shift.kind === 'work' ? shift.start + '–' + shift.end : uiText('休息 / Off','Off');
      const account = employee.portalDisabled ? uiText('已停用','Disabled')
        : employee.loginEmail ? uiText('已授权','Authorized') : uiText('未邀请','Not invited');
      const accountActions = employee.archived ? '' : `
        <button type="button" class="btn-sm" data-employee-id="${e(employee.id)}" onclick="inviteStaff(this.dataset.employeeId)">${e(uiText('登记/修改邮箱','Set or update email'))}</button>
        <button type="button" class="btn-sm" data-employee-id="${e(employee.id)}" onclick="toggleStaffAccess(this.dataset.employeeId)">${e(employee.portalDisabled ? uiText('启用','Enable') : uiText('停用','Disable'))}</button>`;
      return `<tr>
        <td><strong>${e(employee.name)}</strong><br><small>${e(employee.role)} · ${e(gender + provider)}</small></td>
        <td>${e(shiftLabel)}</td>
        <td><span class="tag ${employee.portalDisabled ? 'tag-red' : 'tag-blue'}">${e(account)}</span><br><small>${e(employee.loginEmail || uiText('未登记邮箱','Email not registered'))}</small></td>
        <td><div class="inline-inputs"><button type="button" class="btn-sm" data-employee-id="${e(employee.id)}" onclick="editEmployee(this.dataset.employeeId)">${e(uiText('详情','Details'))}</button>${accountActions}</div></td>
      </tr>`;
    }).join('') || `<tr><td colspan="4">${e(uiText('暂无员工','No employees'))}</td></tr>`;
  }
  Object.assign(window,{employeeNew,employeeClose,employeeRender});
  /* =========================================================
     项目管理、小费、周期筛选与主渲染
  ========================================================= */
  function updateCommLabel() {
    const type = document.getElementById('srvCommType').value;
    document.getElementById('srvCommVal').placeholder = type === 'fixed' ? '固定提成 ($)' : '提成比例 (%)';
  }

  function calcCommission(srv, price) {
    if (!srv) return 0;
    const val = parseFloat(srv.commVal) || 0;
    return srv.commType === 'percent' ? +(price * (val / 100)).toFixed(2) : +val.toFixed(2);
  }

  function saveService() {
    if (state.role !== 'boss') return alert(uiText("仅店长可设置项目","Only the owner can configure services."));
    const name = document.getElementById('srvName').value.trim();
    if (!name) return alert(uiText("请输入项目名称","Enter a service name."));
    const price = parseFloat(document.getElementById('srvPrice').value) || 0;
    const commType = document.getElementById('srvCommType').value;
    const commVal = parseFloat(document.getElementById('srvCommVal').value) || 0;
    const duration = parseInt(document.getElementById('srvDuration').value, 10) || 0;
    const pointsMode = document.getElementById('srvPointsMode').value;
    const fixedPoints = parseInt(document.getElementById('srvFixedPoints').value, 10) || 0;
    const editId = document.getElementById('editSrvId').value;

    if (editId) {
      const srv = state.services.find(s => s.id === editId);
      if (srv) Object.assign(srv, { name, price, commType, commVal, duration, pointsMode, fixedPoints });
    } else {
      state.services.push({ id: 'srv_' + Date.now(), name, price, commType, commVal, duration, pointsMode, fixedPoints });
    }
    ['srvName', 'srvPrice', 'srvCommVal', 'srvDuration', 'srvFixedPoints', 'editSrvId'].forEach(id => { document.getElementById(id).value = ''; });
    saveState();
    renderAll();
  }

  function editService(id) {
    const srv = state.services.find(s => s.id === id);
    if (!srv) return;
    document.getElementById('srvName').value = srv.name;
    document.getElementById('srvPrice').value = (srv.price) || "";
    document.getElementById('srvCommType').value = srv.commType;
    updateCommLabel();
    document.getElementById('srvCommVal').value = (srv.commVal) || "";
    document.getElementById('srvDuration').value = srv.duration || '';
    document.getElementById('srvPointsMode').value = srv.pointsMode || 'price';
    document.getElementById('srvFixedPoints').value = srv.fixedPoints || '';
    document.getElementById('editSrvId').value = srv.id;
  }

  async function deleteService(id) {
    if (state.role !== 'boss') return alert(uiText('仅店长可删除项目','Only the owner can delete services.'));
    const service = state.services.find(item => item.id === id);
    if (!service || !await verifyOperationPin(uiText(
      `删除项目「${service.name}」？`, `Delete the service “${service.name}”?`
    ))) return;
    if (state.services.find(item => item.id === id) !== service) {
      return alert(uiText('项目已变化，请重新检查。','The service has changed. Check again.'));
    }
    state.services = state.services.filter(item => item.id !== id);
    await saveState();
    renderAll();
  }

  function setTipType(type) {
    state.tipType = type;
    document.querySelectorAll('.tip-type-btn').forEach(btn => {
      btn.className = btn.dataset.type === type ? 'btn-primary btn-sm tip-type-btn' : 'btn-outline btn-sm tip-type-btn';
    });
  }

  function addQuickTip() {
    const val = parseFloat(document.getElementById('newQuickTip').value);
    if (!val || val <= 0) return;
    if (!state.quickTips.includes(val)) state.quickTips.push(val);
    document.getElementById('newQuickTip').value = '';
    saveState();
    renderQuickTips();
  }

  let reportTipEmployeeId = '';

  function renderReportTipRoster() {
    const modal = el('reportTipEntryModal');
    if (!modal.classList.contains('open')) return;
    const day = todayStr();
    const roster = scheduleOrder(day).filter(employeeProvider);
    const active = roster.filter(employee=>apStaffScheduled(employee,day));
    const other = roster.filter(employee=>!apStaffScheduled(employee,day));
    if (!roster.some(employee=>employee.id===reportTipEmployeeId)) reportTipEmployeeId = '';
    const e = escapeHTML;
    const chips = employees => employees.map(employee=>`<button type="button" class="staff-pill" data-staff="${e(employee.id)}"
      aria-pressed="false" onclick="chooseReportTipEmployee(this.dataset.staff)">${e(employee.name)}</button>`).join('');
    const key = JSON.stringify([active.map(({id,name})=>[id,name]),other.map(({id,name})=>[id,name]),activeLocale]);
    if (modal.dataset.rosterKey!==key) {
      el('tipOnDutyRoster').innerHTML = chips(active) || `<span>${e(uiText('今天没有排班技师。','No therapists are scheduled today.'))}</span>`;
      el('tipOtherRoster').innerHTML = chips(other);
      el('tipOtherRosterPanel').hidden = !other.length;
      modal.dataset.rosterKey = key;
    }
    for (const chip of modal.querySelectorAll('[data-staff]')) {
      const selected = chip.dataset.staff===reportTipEmployeeId;
      chip.classList.toggle('selected',selected);
      chip.setAttribute('aria-pressed',String(selected));
    }
    const employee = roster.find(item=>item.id===reportTipEmployeeId);
    el('tipStaffBadge').textContent = employee
      ? uiText('已选技师','Selected therapist')+' · '+employee.name
      : uiText('请选择技师','Select a therapist');
  }

  function chooseReportTipEmployee(id) {
    if (!el('reportTipEntryModal').classList.contains('open') || !state.employees.some(employee=>employee.id===id && employeeProvider(employee))) return;
    reportTipEmployeeId = id;
    renderReportTipRoster();
  }

  function openReportEntry(kind) {
    if (!canEditTimer() || confirmedStartBusy) return;
    const tips = kind==='tips';
    closeModal(tips?'reportIncomeEntryModal':'reportTipEntryModal');
    const modal = el(tips?'reportTipEntryModal':'reportIncomeEntryModal');
    el(tips?'reportTipEntryDate':'reportIncomeEntryDate').value = el('entryDate').value || todayStr();
    modal.classList.add('open');
    if (tips) {
      reportTipEmployeeId = '';
      el('tipOtherRosterPanel').open = false;
      setTipType(state.tipType || '银行卡小费');
      renderReportTipRoster();
    } else setSfPay(state.sfPayMethod || '银行卡');
    modal.querySelector('.card-title button').focus();
  }
  Object.assign(window,{openReportEntry,chooseReportTipEmployee});

  function addTip(presetAmount = null) {
    if (!canEditTimer() || confirmedStartBusy || !el('reportTipEntryModal').classList.contains('open')) return;
    const emp = state.employees.find(e => e.id === reportTipEmployeeId && employeeProvider(e));
    if (!emp) return alert(uiText('请先选择小费所属的技师。','Select the therapist for this tip.'));
    const date = el('reportTipEntryDate').value;
    if (!date) return alert(uiText('请选择记账日期。','Select an entry date.'));
    const amount = presetAmount !== null ? presetAmount : parseFloat(document.getElementById('tipAmount').value);
    if (!Number.isFinite(amount) || amount <= 0) return alert(uiText("请输入有效小费金额","Enter a valid tip amount."));
    const note = document.getElementById('tipNote').value.trim();
    const method=state.tipType==='银行卡小费'?'银行卡':state.tipType.replace(/小费$/,'');const serviceFee=confirmManualFee(method,amount);if(serviceFee===null)return;recordManualFee(serviceFee,date,'独立小费');

    state.tips.push({
      id: 'tip_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      date,
      staffId: emp.id,
      staffName: emp.name,
      type: state.tipType,
      amount: +amount.toFixed(2),
      note
    });
    document.getElementById('tipAmount').value = '';
    document.getElementById('tipNote').value = '';
    saveState();
    renderAll();
  }

  function setSfPay(method) {
    state.sfPayMethod = method;
    document.querySelectorAll('.sf-pay-btn').forEach(btn => {
      btn.className = btn.dataset.pay === method ? 'btn-primary btn-sm sf-pay-btn' : 'btn-outline btn-sm sf-pay-btn';
    });
  }

  function addServiceFee() {
    if (!canEditTimer() || confirmedStartBusy || !el('reportIncomeEntryModal').classList.contains('open')) return;
    const date = el('reportIncomeEntryDate').value;
    if (!date) return alert(uiText('请选择记账日期。','Select an entry date.'));
    const category = el('sfCategory').value || '服务费';
    if (category==='销售礼卡') {
      closeModal('reportIncomeEntryModal');
      return giftStats(date);
    }
    const amount = Number(el('sfAmount').value);
    if (!Number.isFinite(amount) || amount <= 0) return alert(uiText('请输入有效金额','Enter a valid amount.'));
    const note = document.getElementById('sfNote').value.trim();
    const serviceFee=confirmManualFee(state.sfPayMethod,amount);if(serviceFee===null)return;recordManualFee(serviceFee,date,category);
    state.serviceFees.push({
      id: 'sf_' + Date.now(),
      date,
      category,
      payMethod: state.sfPayMethod,
      amount: +amount.toFixed(2),
      note
    });
    document.getElementById('sfAmount').value = '';
    document.getElementById('sfNote').value = '';
    saveState();
    renderAll();
  }

  function setPeriod(p) {
    state.period = p;
    document.querySelectorAll('.period-btn').forEach(btn => {
      btn.className = btn.dataset.p === p ? 'btn-primary btn-sm period-btn' : 'btn-outline btn-sm period-btn';
    });
    document.getElementById('statDate').style.display = p === 'range' ? 'none' : '';
    document.getElementById('statStart').style.display = p === 'range' ? '' : 'none';
    document.getElementById('statEnd').style.display = p === 'range' ? '' : 'none';
    renderAll();
  }

  function matchPeriod(dateStr) {
    if (!dateStr) return false;
    const refDate = document.getElementById('statDate').value || todayStr();
    if (state.period === 'day') return dateStr === refDate;
    if (state.period === 'month') return dateStr.slice(0, 7) === refDate.slice(0, 7);
    if (state.period === 'year') return dateStr.slice(0, 4) === refDate.slice(0, 4);
    const start = document.getElementById('statStart').value;
    const end = document.getElementById('statEnd').value;
    if (start && dateStr < start) return false;
    if (end && dateStr > end) return false;
    return true;
  }

  function clearStaffFilter() {
    setReportStaffFilter('');
  }

  function renderQuickTips() {
    document.getElementById('quickTipButtons').innerHTML = state.quickTips.map(v =>
      `<button class="btn-outline btn-sm" onclick="addTip(${v})">$${v}</button>`
    ).join('');
  }

  let timerBoardColumns = 1;

  function timerBoardColumnsKey() {
    return dashboardLayoutKey() ? `posTimerBoardColumns:${activeStoreCode}:${currentUser.uid}` : null;
  }

  function applyTimerBoardColumns(value) {
    const columns = Number(value);
    timerBoardColumns = [1, 2, 3, 4].includes(columns) ? columns : 1;
    el('timerGrid').style.setProperty('--timer-board-columns', String(timerBoardColumns));
    el('timerPanel').toggleAttribute('data-timer-multi', timerBoardColumns > 1);
  }

  let timerMarkupKey = null;
  function toggleTimerDetails(button) {
    const expanded = button.closest('.timer-box').classList.toggle('timer-details-open');
    button.setAttribute('aria-expanded', String(expanded));
    button.textContent = expanded ? uiText('收起操作','Hide actions') : uiText('更多操作','More actions');
  }
  window.toggleTimerDetails = toggleTimerDetails;

  function renderTimers() {
    const now = Date.now();
    let bellNeeded = false;
    for(const t of state.timers)if(!state.dispatchRecords?.[t.id])trackTimer(t);

    const pendingTimerIds = new Set((state.paymentPending?.cart || []).map(it => String(it.timerId)));
    const resourceNames = new Map(resources().map(resource => [resource.id, resource.name]));
    let running = 0;
    let awaiting = 0;
    const html = state.timers.map(t => {
      if(pendingTimerIds.has(String(t.id)))return `<div class="timer-box" data-timer-id="${escapeHTML(t.id)}" data-payment-pending="true"><strong>${escapeHTML(t.staffName)} · ${escapeHTML(t.serviceName)}</strong><span><span data-ui-key=62>支付处理中</span></span><button onclick="squareRecover()">${escapeHTML(uiText("查询支付","Reconcile pending payment"))}</button></div>`;
      const remMs = t.endTime - now;
      const isDone = remMs <= 0;
      if (isDone) awaiting++;
      else running++;
      const room = [...new Set(
        (Array.isArray(t.resourcePlan) ? t.resourcePlan : []).map(segment => resourceNames.get(segment.resourceId)).filter(Boolean)
      )].join(' · ');
      if (isDone && !t.bellPlayed) { t.bellPlayed = true; t.status = 'done'; bellNeeded = true; }
      const remSecs = Math.max(0, Math.floor(remMs / 1000));
      const mm = String(Math.floor(remSecs / 60)).padStart(2, '0');
      const ss = String(remSecs % 60).padStart(2, '0');
      const boxClass = ['timer-box', t.checked ? 'checked' : '', isDone ? 'done' : (remSecs <= 300 ? 'warning' : '')].filter(Boolean).join(' ');
      const extraVal = Number(t.extraCharge || 0);

      return `
        <div class="${boxClass}" data-timer-id="${escapeHTML(t.id)}">
          <div class="timer-row-heading" style="display:flex; justify-content:space-between; align-items:center;">
            <label style="font-weight:700; cursor:pointer;">
              <input type="checkbox" ${t.checked ? 'checked' : ''} onchange="toggleTimerCheck('${t.id}')" />
              ${escapeHTML(t.staffName)} · ${escapeHTML(t.serviceName)}
              ${t.creditStaffId ? `<small class="timer-credit">${escapeHTML(uiText('业绩归属','Performance credit'))} · ${escapeHTML(timerCredit(t).name)}</small>` : ''}
            </label>
            <span class="tag ${isDone ? 'tag-green' : 'tag-blue'}">${t.earlyEndedAt ? uiText('提前结束','Ended early') + ' · ' + t.durationMins + uiText('分钟',' min') : isDone ? uiText('已到点','Time complete') : uiText('计时中','Running')}</span>
          </div>
          <div class="portrait-only timer-row-room">${escapeHTML(room || "—")}</div>
          <div class="timer-row-time" style="display:flex; justify-content:space-between; align-items:baseline;">
            <div><div class="timer-clock">${mm}:${ss}</div><small>${escapeHTML(displayStoreTime(t.startTime))} → ${escapeHTML(displayStoreTime(t.endTime))}</small></div>
            <div class="timer-price" style="font-size:0.88em; font-weight:700;">
              ${uiText('合计','Total')} $${(Number(t.price) + extraVal).toFixed(2)} · ${uiText('基础','Base')} $${Number(t.price).toFixed(2)} ${extraVal !== 0 ? `<span class="tag tag-amber">+${uiText('加钱','Extra')} $${extraVal.toFixed(2)}</span>` : ''}
            </div>
          </div>
          <div class="wide-only timer-progress-wrap"><small>${escapeHTML(room)}</small><progress class="wide-timer-progress" max="100" aria-label="${escapeHTML(uiText('服务进度','Service progress'))}"></progress></div>
          ${t.extraNote ? `<div class="timer-extra-note" style="font-size:0.85em;overflow-wrap:anywhere;">${uiText('加项：','Extra item: ')}${escapeHTML(t.extraNote)}</div>` : ''}
          <div class="inline-inputs timer-actions">
            <input type="number" id="extMins_${t.id}" min="1" step="1" placeholder="${uiText('加钟(分)','Extend (min)')}" style="width:88px; padding:4px 7px;" />
            <button class="btn-outline btn-sm" onclick="extendTimerCustom('${t.id}')" ${t.earlyEndedAt ? 'disabled' : ''}>${uiText('加钟','Extend')}</button>
            <button class="btn-outline btn-sm" onclick="openChangeTimerService('${t.id}')" ${t.earlyEndedAt || isDone || pendingTimerIds.has(String(t.id)) ? 'disabled' : ''}>${uiText('更改项目','Change service')}</button>
            <button type="button" class="btn-outline btn-sm timer-transfer" data-id="${escapeHTML(t.id)}" onclick="openTimerTransfer(this.dataset.id)">${isDone ? uiText('业绩归属','Performance credit') : uiText('更换按摩师','Change therapist')}</button>
            <button class="btn-success btn-sm timer-checkout" style="margin-left:auto;" onclick="openTimerCheckout('${t.id}')">${uiText('单独结账','Checkout')}</button>
            ${t.resourceGroup ? `<button class="btn-purple btn-sm" onclick="openGroupCheckout('${escapeHTML(t.resourceGroup)}')">${uiText('同组结账','Group checkout')}</button>` : ''}
          </div>
          <button type="button" class="wide-only btn-outline btn-sm timer-details-toggle" aria-expanded="false" onclick="toggleTimerDetails(this)">${escapeHTML(uiText('更多操作','More actions'))}</button>
          <div class="inline-inputs timer-secondary">
            <input type="number" id="extraAmt_${t.id}" min="0.01" step="0.01" placeholder="${uiText('加钱($)','Extra charge ($)')}" style="width:88px; padding:4px 7px;" />
            <input type="text" id="extraNote_${t.id}" placeholder="${uiText('加项说明','Extra item note')}" style="flex:1; min-width:80px; padding:4px 7px;" />
            <button class="btn-warning btn-sm" onclick="addTimerExtraCharge('${t.id}')">+ ${uiText('加钱/加项','Add charge/item')}</button>
            <button class="btn-purple btn-sm early-end-btn" ${isDone ? 'disabled' : ''} onclick="endServiceTimerEarly('${t.id}')"><span data-ui-key=63>提前结束</span></button>
            <button class="btn-danger btn-sm" onclick="cancelServiceTimer('${t.id}')">${uiText('取消服务','Cancel service')}</button>
          </div>
        </div>
      `;
    }).join('');

    const grid = document.getElementById('timerGrid');
    const key = JSON.stringify([...resourceNames]) + activeLocale + ':' + JSON.stringify(state.timers.map(t => [t.id,t.staffName,t.creditStaffId,t.creditStaffName,t.serviceName,t.price,t.extraCharge,t.extraNote,t.durationMins,t.startTime,t.endTime,t.checked,t.earlyEndedAt,t.resourceGroup||t.groupId||'',(t.serviceChangeHistory||[]).length,(t.resourceHistory||[]).length,t.resourcePlan,pendingTimerIds.has(String(t.id))]));
    if (timerMarkupKey !== key || !grid.children.length) {
      const expanded = new Set([...grid.querySelectorAll('.timer-details-open')].map(box => box.dataset.timerId));
      const drafts = new Map([...grid.querySelectorAll('input[id]')].map(el => [el.id, el.value]));
      const focused = grid.contains(document.activeElement) ? document.activeElement.id : '';
      grid.innerHTML = html || '<div style="color:var(--muted);"><span data-ui-zh="当前没有进行中的计时" data-ui-en="No active timers">当前没有进行中的计时</span></div>';
      timerMarkupKey = key;
      for (const box of grid.querySelectorAll('.timer-box')) {
        const button = box.querySelector('.timer-details-toggle');
        if (button && expanded.has(box.dataset.timerId)) toggleTimerDetails(button);
      }
      for (const el of grid.querySelectorAll('input[id]')) if (drafts.has(el.id)) el.value = drafts.get(el.id);
      if (focused) document.getElementById(focused)?.focus();
    }
    // 每秒只更新倒计时与状态，不重建输入框。
    const timersById = new Map(state.timers.map(t => [String(t.id), t]));
    [...grid.querySelectorAll('.timer-box')].forEach(box => {
      if (box.dataset.paymentPending === 'true') return;
      const t = timersById.get(box.dataset.timerId);
      if (!t) return;
      const clock = box.querySelector('.timer-clock');
      if (!clock) return;
      const remaining = Math.max(0, Math.floor((t.endTime - now) / 1000));
      const done = t.endTime <= now;
      const transfer = box.querySelector('.timer-transfer');
      const transferLabel = done ? uiText('业绩归属','Performance credit') : uiText('更换按摩师','Change therapist');
      if (transfer && transfer.textContent!==transferLabel) transfer.textContent = transferLabel;
      clock.textContent = `${String(Math.floor(remaining / 60)).padStart(2,'0')}:${String(remaining % 60).padStart(2,'0')}`;
      const progress = box.querySelector('progress');
      if (progress) {
        const duration = Math.max(1, t.endTime - t.startTime);
        progress.value = Math.min(100, Math.max(0, (now - t.startTime) / duration * 100));
      }
      box.classList.toggle('done', done);
      box.classList.toggle('warning', !done && remaining <= 300);
      const badge = box.querySelector('label + .tag');
      if (badge) {
        badge.className = `tag ${done ? 'tag-green' : 'tag-blue'}`;
        badge.textContent = done ? uiText('待结账','Awaiting checkout') : uiText('服务中','In service');
      }
      const earlyEnd = box.querySelector('.early-end-btn');
      if (earlyEnd) earlyEnd.disabled = done;
    });
    el('wideRunning').textContent = String(running);
    el('wideAwaiting').textContent = String(awaiting);
    document.getElementById('activeTimerCount').textContent = `${state.timers.length} 进行中`;

    const checkedItems = state.timers.filter(t => t.checked);
    const checkedSum = checkedItems.reduce((s, t) => s + Number(t.price || 0) + Number(t.extraCharge || 0), 0);
    document.getElementById('mergeSummary').textContent = `已选 ${checkedItems.length} 项 · 合计 $${checkedSum.toFixed(2)}`;
    const mergeBtn = document.getElementById('mergeCheckoutBtn');
    mergeBtn.disabled = checkedItems.length === 0;
    mergeBtn.textContent = `🧾 合并结账 (已选 ${checkedItems.length} 项)`;

    if (bellNeeded) { saveState(); playBell(); }
  }

  function renderAll() {
    paymentBanner();
    renderWideOverview();
    renderAppointments();
    if(el("serviceHistoryModal")?.classList.contains("open"))renderServiceHistory();
    renderQuickTips();
    renderTimers(); renderDispatch(); renderResources();

    const today = todayStr();
    const todayAppts = state.appointments.filter(a => a.date === today && a.status !== '已开钟' && a.status !== '已取消');
    const apptBadge = document.getElementById('todayApptBadge');
    if (apptBadge) apptBadge.textContent = todayAppts.length;

    const selectedEmp = state.employees.find(e => e.id === state.selectedStaffId);
    document.getElementById('selectedStaffBadge').textContent = selectedEmp ? `${uiText('当前技师：','Therapist: ')}${selectedEmp.name}` : uiText('未选技师','No therapist selected');
    renderReportTipRoster();

    const quickStaff=scheduleOrder(todayStr()).filter(employeeProvider),offStaff=quickStaff.filter(emp=>!apStaffScheduled(emp,todayStr()));
    document.getElementById('quickStaffBar').innerHTML = quickStaff.filter(emp=>apStaffScheduled(emp,todayStr())).map(emp => {
      const off=!apStaffScheduled(emp,todayStr());
      return `<button class="staff-pill ${off?'staff-off':emp.id === state.selectedStaffId ? 'selected' : ''}" ${off?'disabled title="休息 / Off"':`onclick="quickStart('${emp.id}')"`}>${escapeHTML(emp.name)}</button>`;
    }).join('')+(offStaff.length?`<details ${offStaffOpen?'open':''} ontoggle="rememberOffStaff(this)"><summary>${uiText('今日休息','Off duty')} (${offStaff.length})</summary>${offStaff.map(emp=>`<button class="staff-pill staff-off" disabled>${escapeHTML(emp.name)}</button>`).join('')}</details>`:'') || `<span style="color:var(--muted);">${uiText('请先在下方添加技师','Add a therapist below to get started')}</span>`;

    document.getElementById('serviceGrid').innerHTML = state.services.map(srv =>
      `<div class="service-item-btn">
        <div class="service-main-click" onclick="openDirectServiceCheckout('${srv.id}')">
          <span>${escapeHTML(srv.name)}</span>
          <span>$${Number(srv.price).toFixed(2)}</span>
        </div>
        <button class="time-badge" onclick="startServiceTimer('${srv.id}')">⏱️ ${uiText('开钟','Start')} (${srv.duration || 60}${uiText('分',' min')})</button>
      </div>`
    ).join('') || `<div style="color:var(--muted);">${uiText('请先在下方添加服务项目','Add services below to get started')}</div>`;

    const orders = state.orders.filter(o => matchPeriod(o.date));
    const tips = state.tips.filter(t => matchPeriod(t.date));
    const fees = state.serviceFees.filter(f => matchPeriod(f.date));
    const expenses = state.expenses.filter(ex => matchPeriod(ex.date));

    const revBreakdown = computeRevenueBreakdown(orders, fees);
    const netProfitInfo = calcNetProfitStats(orders, tips, fees, expenses);

    document.getElementById('statSummaryGrid').innerHTML = `
      <div class="stat-box clickable" onclick="openRevenueBreakdownModal()">
        <div class="stat-label"><span>${uiText('门店总营收','Store revenue')}</span><span class="tag tag-blue">${uiText('点击查明细','View details')}</span></div>
        <div class="stat-val" style="color:var(--primary);">$${revBreakdown.countedTotal.toFixed(2)}</div>
      </div>
      <div class="stat-box clickable" onclick="openProjectStatsModal()">
        <div class="stat-label"><span>${uiText('项目统计','Services')}</span><span class="tag tag-purple">${uiText('点击看数量','View count')}</span></div>
        <div class="stat-val">${orders.length} ${(activeLocale==='zh'||activeLocale==='zh-TW'?'个':'')}</div>
      </div>
      <div class="stat-box clickable" onclick="openNetProfitModal()">
        <div class="stat-label"><span>${uiText('门店净利润','Net profit')}</span><span class="tag tag-green">${uiText('点击看核算','View breakdown')}</span></div>
        <div class="stat-val" style="color:${netProfitInfo.netProfit >= 0 ? 'var(--success)' : 'var(--danger)'};">$${netProfitInfo.netProfit.toFixed(2)}</div>
      </div>
      <div class="stat-box"><div class="stat-label">${uiText('技师总提成','Total commissions')}</div><div class="stat-val">$${netProfitInfo.totalComm.toFixed(2)}</div></div>
      <div class="stat-box"><div class="stat-label">${uiText('技师总小费','Total tips')}</div><div class="stat-val">$${netProfitInfo.totalTips.toFixed(2)}</div></div>
    `;

    const reportStaff = state.employees.filter(emp => emp.serviceProvider!==false || orders.some(row=>row.staffId===emp.id) || tips.some(row=>row.staffId===emp.id));
    if (reportStaffFilter && !reportStaff.some(emp=>emp.id===reportStaffFilter)) reportStaffFilter = '';
    document.getElementById('staffSummaryBody').innerHTML = reportStaff.filter(emp=>!reportStaffFilter || emp.id===reportStaffFilter).map(emp => {
      const eOrders = orders.filter(o => o.staffId === emp.id);
      const eTips = tips.filter(t => t.staffId === emp.id);
      const rev = eOrders.reduce((s, o) => s + Number(o.price || 0), 0);
      const mins = eOrders.reduce((s, o) => s + Number(o.duration || 0), 0);
      const comm = eOrders.reduce((s, o) => s + Number(o.commission || 0), 0);
      const cardTip = eTips.filter(t => t.type === '银行卡小费').reduce((s, t) => s + Number(t.amount || 0), 0);
      const venmoTip = eTips.filter(t => t.type === 'Venmo小费').reduce((s, t) => s + Number(t.amount || 0), 0);
      const cashTip = eTips.filter(t => t.type === '现金小费').reduce((s, t) => s + Number(t.amount || 0), 0);
      const base = Number(emp.base || 0);
      const tax = Number(emp.tax || 0);
      const netPay = base + comm + cardTip + venmoTip + cashTip - tax;

      const status=emp.archived?'离职':staffStatus(emp);
      const statusHtml=`<span class="tag ${status==='空闲'?'tag-green':status==='服务中'?'tag-blue':'tag-amber'}">${escapeHTML(uiTerm(status))}</span>`;

      return `
        <tr>
          <td><button type="button" class="btn-outline report-staff-name" data-staff="${escapeHTML(emp.id)}" onclick="openStaffDetailModal(this.dataset.staff)"><strong>${escapeHTML(emp.name)}</strong></button></td>
          <td>${escapeHTML(emp.role)}</td>
          <td>${statusHtml}</td>
          <td>${eOrders.length}</td>
          <td>${(mins / 60).toFixed(1)}h</td>
          <td>$${rev.toFixed(2)}</td>
          <td>$${base.toFixed(2)}</td>
          <td>$${comm.toFixed(2)}</td>
          <td>$${cardTip.toFixed(2)}</td>
          <td>$${venmoTip.toFixed(2)}</td>
          <td>$${cashTip.toFixed(2)}</td>
          <td>$${tax.toFixed(2)}</td>
          <td><strong>$${netPay.toFixed(2)}</strong></td>
          <td>${state.role==='boss' ? `<button type="button" class="btn-outline" data-staff="${escapeHTML(emp.id)}" onclick="openReportPayroll(this.dataset.staff)">${uiText('发工资','Run payroll')}</button>` : ''}</td>
        </tr>
      `;
    }).join('') || `<tr><td colspan="14">${uiText('暂无技师数据','No therapist data')}</td></tr>`;

    const filteredOrders = reportStaffFilter ? orders.filter(o => o.staffId === reportStaffFilter) : orders;
    const filterEmp = reportStaff.find(e => e.id === reportStaffFilter);

    document.getElementById('filterTag').textContent = filterEmp ? filterEmp.name : uiText('全部技师','All therapists');
    document.getElementById('orderCountTag').textContent = `${filteredOrders.length} ${uiText('笔','records')}`;

    document.getElementById('orderDetailBody').innerHTML = filteredOrders.map(o => `
      <tr>
        <td>${escapeHTML(o.staffName)}</td>
        <td>${escapeHTML(o.serviceName)}</td>
        <td>$${Number(o.price).toFixed(2)}</td>
        <td><span class="tag tag-blue">${escapeHTML(uiTerm(o.payMethod))}</span></td>
        <td>$${Number(o.commission).toFixed(2)}</td>
        <td>${escapeHTML(o.date)}${o.correctionNote ? ' · '+escapeHTML(o.correctionNote) : ''}</td>
        <td>
          <button type="button" class="btn-outline btn-sm" data-id="${escapeHTML(o.id)}" onclick="editLedgerEntry('orders',this.dataset.id)">${escapeHTML(uiText('更正提成','Correct commission'))}</button>
          <button class="btn-outline btn-sm" onclick="printOrderReceipt('${o.id}')" title="打印收据">🖨️</button>
          <button class="btn-danger btn-sm" onclick="deleteOrder('${o.id}')">删</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="7"><span data-ui-zh="暂无订单记录" data-ui-en="No order records">暂无订单记录</span></td></tr>';

    renderReportStaffFilter(reportStaff);
    renderReportTips(tips);

    renderReportIncome(fees, expenses);

    employeeRender();

    document.getElementById('srvTableBody').innerHTML = state.services.map(srv => {
      const pLabel = srv.pointsMode === 'none' ? '不加积分' : (srv.pointsMode === 'fixed' ? `固定+${srv.fixedPoints || 0}分` : '按消费额积分');
      return `
        <tr>
          <td>${escapeHTML(srv.name)}</td>
          <td>$${Number(srv.price).toFixed(2)}</td>
          <td>${srv.commType === 'percent' ? srv.commVal + '%' : '$' + Number(srv.commVal).toFixed(2)}</td>
          <td>${srv.duration || 0} 分钟</td>
          <td><span class="tag tag-amber">${pLabel}</span></td>
          <td>
            <button class="btn-outline btn-sm" onclick="editService('${srv.id}')"><span data-ui-key=65>编辑</span></button>
            <button class="btn-danger btn-sm" onclick="deleteService('${srv.id}')"><span data-ui-key=66>删除</span></button>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="6"><span data-ui-zh="暂无服务项目" data-ui-en="No services">暂无服务项目</span></td></tr>';
  }

  function deleteOrder(id) {
    if (state.role !== 'boss') return alert(uiText("仅店长可删除账单","Only the owner can delete bills."));
    state.orders = state.orders.filter(o => o.id !== id);
    addAudit('删除订单', id);
    saveState();
    renderAll();
  }

  const ledgerAuditFields = {date:['日期','Date'],time:['时间','Time'],staffId:['员工编号','Staff ID'],staffName:['员工','Employee'],type:['类型','Type'],amount:['金额','Amount'],note:['备注','Note'],commission:['提成','Commission']};
  let reportStaffFilter = '';
  let reportTipFilter = '';
  let reportTipDraft = null, reportTipAuthorization = null;
  const reportTipTypes = [
    ['银行卡小费','银行卡小费','Card tips'],
    ['现金小费','现金小费','Cash tips'],
    ['Venmo小费','Venmo 小费','Venmo tips']
  ];

  function renderReportStaffFilter(staff) {
    const select = el('reportStaffFilter');
    const entries = [['',uiText('全部技师','All therapists')], ...staff.map(employee => [employee.id,employee.name])];
    const key = JSON.stringify(entries);
    if (select.dataset.options !== key) {
      select.replaceChildren(...entries.map(([id,name]) => new Option(name,id)));
      select.dataset.options = key;
    }
    select.value = reportStaffFilter;
  }

  function setReportStaffFilter(id) {
    reportStaffFilter = id || '';
    renderAll();
  }

  function setReportTipFilter(type) {
    reportTipFilter = reportTipFilter === type ? '' : type;
    el('reportTipRecords').open = true;
    renderReportTips(state.tips.filter(entry=>matchPeriod(entry.date)));
  }

  function renderReportTips(tips) {
    const e = escapeHTML;
    const sum = rows => rows.reduce((total, row) => total + (Number(row.amount) || 0), 0);
    const types = [...reportTipTypes, ['', '小费总数','Total tips']];
    el('reportTipCards').innerHTML = types.map(([type,zh,en]) => {
      const amount = sum(type ? tips.filter(entry => entry.type === type) : tips);
      return `<button type="button" aria-controls="tipDetailBody" aria-pressed="${reportTipFilter === type}" data-tip-type="${e(type)}" onclick="setReportTipFilter(this.dataset.tipType)"><span>${e(uiText(zh,en))}</span><strong>${e(displayMoney(amount))}</strong></button>`;
    }).join('');
    el('tipDetailBody').innerHTML = tips.filter(entry => !reportTipFilter || entry.type === reportTipFilter)
      .sort((a,b) => `${b.date}T${b.time || ''}`.localeCompare(`${a.date}T${a.time || ''}`))
      .map(entry => `<tr>
        <td>${e(state.employees.find(employee => employee.id === entry.staffId)?.name || entry.staffName)}</td>
        <td>${e(uiTerm(entry.type))}</td><td>${e(displayMoney(Number(entry.amount)))}</td>
        <td>${e([entry.date,entry.time,entry.note,entry.correctionNote].filter(Boolean).join(' · '))}</td>
        <td><button type="button" class="btn-outline btn-sm" data-tip-id="${e(entry.id)}" onclick="editReportTip(this.dataset.tipId)">${e(uiText('编辑','Edit'))}</button>
        <button type="button" class="btn-danger btn-sm" data-tip-id="${e(entry.id)}" onclick="deleteTip(this.dataset.tipId)">${e(uiText('删除','Delete'))}</button></td>
      </tr>`).join('') || `<tr><td colspan="5">${e(uiText('当前筛选暂无小费记录','No tips match the current filters'))}</td></tr>`;
  }

  async function editReportTip(id) {
    closeReportTipEditor();
    const authorized = await authorizeFinancialEditor('tips',id);
    if (!authorized) return;
    const {base:tip,authorization} = authorized;
    reportTipDraft = tip;
    reportTipAuthorization = authorization;
    const employees = state.employees.map(employee => [employee.id,employee.name]);
    if (!employees.some(([key]) => key === tip.staffId)) employees.unshift([tip.staffId,tip.staffName || tip.staffId]);
    el('reportTipStaff').replaceChildren(...employees.map(([key,name]) => new Option(name,key)));
    const types = reportTipTypes.map(([key,zh,en]) => new Option(uiText(zh,en),key));
    if (!reportTipTypes.some(([key]) => key === tip.type)) types.push(new Option(uiTerm(tip.type),tip.type));
    el('reportTipType').replaceChildren(...types);
    for (const [field,value] of Object.entries({Date:tip.date,Time:tip.time,Staff:tip.staffId,Type:tip.type,Amount:tip.amount,Note:tip.note})) {
      el('reportTip'+field).value = value ?? '';
    }
    el('reportTipCorrectionReason').value = '';
    el('reportTipEditor').hidden = false;
    el('reportTipDate').focus();
  }

  function closeReportTipEditor() {
    reportTipDraft = null;
    reportTipAuthorization = null;
    el('reportTipEditor').hidden = true;
  }

  async function saveReportTip(event) {
    event.preventDefault();
    const base = reportTipDraft;
    const form = el('reportTipEditor');
    if (!base || form.hidden || state.role !== 'boss' || !form.reportValidity()) return;
    const staffId = el('reportTipStaff').value;
    const employee = state.employees.find(item => item.id === staffId);
    if (!employee && staffId !== base.staffId) return;
    const amount = Number(el('reportTipAmount').value);
    if (payrollCents(el('reportTipAmount').value)===null) return;
    const changes = {
      staffId, staffName:employee?.name || base.staffName,
      date:el('reportTipDate').value, time:el('reportTipTime').value,
      type:el('reportTipType').value, amount:+amount.toFixed(2), note:el('reportTipNote').value.trim()
    };
    const reason = el('reportTipCorrectionReason').value.trim();
    if (await correctLedgerEntry('tips',base,changes,reason,reportTipAuthorization,()=>reportTipDraft===base && !form.hidden)) {
      if (reportTipDraft === base) closeReportTipEditor();
    }
  }

  async function deleteTip(id) {
    if (state.role !== 'boss') return;
    const tip = state.tips.find(entry => entry.id === id);
    if (!tip) return;
    const base = structuredClone(tip);
    if (!await verifyOperationPin(uiText('删除这笔小费入账？','Delete this tip entry?'))) return;
    const current = state.tips.find(entry => entry.id === id);
    if (!current || !syncEqual(current,base)) return;
    state.tips = state.tips.filter(entry => entry.id !== id);
    if (reportTipDraft?.id === id) closeReportTipEditor();
    addAudit('删除小费',id);
    const saved = await saveState();
    renderAll();
    if (!saved) alert(uiText('云端保存未确认','Cloud save not confirmed.'));
  }
  Object.assign(window,{setReportStaffFilter,setReportTipFilter,editReportTip,saveReportTip,closeReportTipEditor});

  let reportIncomeFilter = '';

  function setReportIncomeFilter(category) {
    reportIncomeFilter = reportIncomeFilter === category ? '' : category;
    el('reportIncomeRecords').open = true;
    renderReportIncome(
      state.serviceFees.filter(entry => matchPeriod(entry.date)),
      state.expenses.filter(entry => matchPeriod(entry.date))
    );
  }

  function renderReportIncome(fees, expenses) {
    const categories = [
      ['gift',uiText('礼卡','Gift cards')],
      ['membership',uiText('会员费','Membership fees')],
      ['service',uiText('服务费','Service fees')],
      ['expense',uiText('门店支出','Store expenses')]
    ];
    const rows = [
      ...fees.map(entry => {
        const type = entry.category || '服务费';
        const category = type === '销售礼卡' ? 'gift' : type === '会员费' ? 'membership'
          : type === '服务费' ? 'service' : '';
        return {entry, type, category};
      }),
      ...expenses.map(entry => ({entry, type: entry.category || uiText('支出','Expense'), category:'expense'}))
    ].sort((a,b) => String(b.entry.date ?? '').localeCompare(String(a.entry.date ?? '')));
    const e = escapeHTML;
    el('reportIncomeCards').innerHTML = categories.map(([key, label]) => {
      const total = rows.filter(row => row.category === key).reduce((sum, row) => sum + (Number(row.entry.amount) || 0), 0);
      return `<button type="button" aria-controls="sfDetailBody" aria-pressed="${reportIncomeFilter === key}" onclick="setReportIncomeFilter('${key}')"><span>${e(label)}</span><strong>${e(displayMoney(total))}</strong></button>`;
    }).join('');
    el('reportIncomeTitle').textContent = categories.find(([key]) => key === reportIncomeFilter)?.[1]
      || uiText('全部收支记录','All income and expenses');
    el('sfDetailBody').innerHTML = rows.filter(row => !reportIncomeFilter || row.category === reportIncomeFilter).map(({entry,type,category}) => {
      const expense = category === 'expense';
      const editKey = expense ? 'expenses' : 'serviceFees';
      const edit = canCorrectLedgerEntry(editKey,entry)
        ? `<button type="button" class="btn-outline btn-sm" data-id="${e(entry.id)}" onclick="editLedgerEntry('${editKey}',this.dataset.id)">${e(uiText('更正','Correct'))}</button> ` : '';
      const action = expense ? 'deleteExpense' : 'deleteServiceFee';
      const button = entry.giftCode && !expense ? e(uiText('礼卡中心管理','Manage in gift cards'))
        : `<button type="button" class="btn-danger btn-sm" data-entry-id="${e(entry.id)}" onclick="${action}(this.dataset.entryId)">${e(uiText('删除','Delete'))}</button>`;
      return `<tr>
        <td><span class="tag ${expense ? 'tag-red' : 'tag-green'}">${e(uiTerm(type))} · ${e(uiTerm(entry.payMethod || ''))}</span></td>
        <td>${e(displayMoney((expense ? -1 : 1) * (Number(entry.amount) || 0)))}</td>
        <td>${e([entry.date,entry.note,entry.correctionNote].filter(Boolean).join(' · '))}</td>
        <td>${edit}${button}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="4">${e(uiText('当前时段暂无记录','No entries in this period'))}</td></tr>`;
  }
  Object.assign(window, {setReportIncomeFilter, editLedgerEntry});

  const ledgerCorrectionLabels = {
    orders:['项目提成','Service commission'], tips:['小费','Tip'],
    expenses:['门店支出','Store expense'], serviceFees:['手工收入','Manual income']
  };

  function canCorrectLedgerEntry(key,entry) {
    if (!entry || !Object.hasOwn(ledgerCorrectionLabels,key)) return false;
    return key!=='serviceFees' || (!entry.giftCode && !entry.squareCheckoutId && /^sf_\d+$/.test(entry.id));
  }

  async function authorizeFinancialEditor(key,id) {
    if (!canEditTimer()) return null;
    const entry = state[key].find(row=>row.id===id);
    if (!entry) return null;
    const base = structuredClone(entry);
    const authorization = {key,id,session:sessionVersion,store:activeStoreCode,pin:state.timerCancelPin};
    if (!await verifyOperationPin(uiText('输入店长操作密码以打开编辑。','Enter the owner PIN to open the editor.'))) return null;
    if (!financialEditIsAuthorized(authorization,key,id)) return null;
    if (!syncEqual(state[key].find(row=>row.id===id),base)) {
      alert(uiText('记录已变化，请重新打开编辑。','The record changed. Reopen the editor.'));
      return null;
    }
    return {base,authorization};
  }

  function financialEditIsAuthorized(authorization,key,id) {
    return !!authorization && authorization.key===key && authorization.id===id &&
      authorization.session===sessionVersion && authorization.store===activeStoreCode &&
      authorization.pin===state.timerCancelPin && /^\d{4}$/.test(authorization.pin) && canEditTimer();
  }

  async function editLedgerEntry(key,id) {
    if (!Object.hasOwn(ledgerCorrectionLabels,key)) return;
    const authorized = await authorizeFinancialEditor(key,id);
    if (!authorized || !canCorrectLedgerEntry(key,authorized.base)) return;
    const {base,authorization} = authorized;
    const commission = key==='orders';
    const amountField = commission ? 'commission' : 'amount';
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    showExtra(uiText('更正入账','Correct ledger entry'),`
      <form id="ledgerCorrectionForm" class="account-panel">
        <strong>${label(...ledgerCorrectionLabels[key])} · ${e([base.date,base.staffName,base.category || base.serviceName].filter(Boolean).join(' · '))}</strong>
        <label class="ps-field">${label(commission?'更正后提成':'更正后金额',commission?'Corrected commission':'Corrected amount')}
          <input type="number" name="amount" required min="0" max="1000000" step="0.01" value="${e(base[amountField])}">
        </label>
        ${commission?'':`<label class="ps-field">${label('入账日期','Entry date')}<input type="date" name="date" required value="${e(base.date)}"></label>
          <label class="ps-field">${label('原始账目备注','Entry note')}<input name="note" maxlength="500" value="${e(base.note || '')}"></label>`}
        <label class="ps-field">${label('更正原因（必填）','Correction reason (required)')}
          <textarea name="reason" required maxlength="500"></textarea>
        </label>
        <button class="btn-primary" type="submit">${label('保存','Save')}</button>
      </form>`);
    const form = el('ledgerCorrectionForm');
    form.onsubmit = async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const cents = payrollCents(form.elements.amount.value);
      if (cents===null) return;
      const changes = {[amountField]:cents/100};
      if (!commission) Object.assign(changes,{date:form.elements.date.value,note:form.elements.note.value.trim()});
      const isCurrent = ()=>form.isConnected && el('extraModal').classList.contains('open');
      if (await correctLedgerEntry(key,base,changes,form.elements.reason.value.trim(),authorization,isCurrent)) {
        if (form.isConnected) closeModal('extraModal');
      }
    };
  }

  function ledgerCorrectionDetail(key,before,after,reason) {
    const fields = key==='orders' ? ['commission'] : ['date','time','staffId','staffName','type','amount','note'];
    const changes = fields.filter(field=>!syncEqual(before[field],after[field])).map(field=>
      `${uiText(...ledgerAuditFields[field])}: ${String(before[field] ?? '—')} → ${String(after[field] ?? '—')}`);
    return [uiText(...ledgerCorrectionLabels[key]),before.id,...changes,uiText('原因','Reason')+': '+reason].join(' · ');
  }

  async function correctLedgerEntry(key,base,changes,reason,authorization,isCurrent) {
    if (!canCorrectLedgerEntry(key,base)) return false;
    const cleaned = String(reason || '').trim();
    if (!cleaned || cleaned.length>500) {
      alert(uiText('请填写更正原因。','Enter a correction reason.'));
      return false;
    }
    if (Object.keys(changes).every(field=>syncEqual(base[field],changes[field]))) {
      alert(uiText('金额或账目资料未变更。','No entry fields changed.'));
      return false;
    }
    const next = {...base,...changes,correctionNote:cleaned};
    const audit = {time:nowStr(),role:'店长(Boss)',action:'账目更正 / Ledger correction',
      detail:ledgerCorrectionDetail(key,base,next,cleaned)};
    return commitVerifiedFinancialEdit({key,base,next,audit,authorization,isCurrent});
  }

  async function commitVerifiedFinancialEdit({key,base,next,audit,authorization,expectedRevision=null,isCurrent=()=>true}) {
    if (!isCurrent()) return false;
    if (!financialEditIsAuthorized(authorization,key,base.id)) {
      alert(uiText('编辑验证已失效，请重新打开并输入密码。','Edit verification expired. Reopen the editor and enter the PIN.'));
      return false;
    }
    if (!lastSyncedState || cloudDirty || savePendingCount || payrollSaving || confirmedStartBusy) {
      alert(uiText('请等当前云端保存、结账或发薪操作完成后重试。','Wait for the current sync, checkout, or payroll operation before retrying.'));
      return false;
    }
    const session = sessionVersion, target = cloudDocRef;
    const verifiedPin = authorization.pin;
    const rowId = 'r_'+encodeURIComponent(base.id), ref = opRef(key,rowId);
    confirmedStartBusy = true;
    let saved = false;
    try {
      await runTransaction(db,async tx=>{
        const [root,entry] = await Promise.all([tx.get(target),tx.get(ref)]);
        const data = root.data();
        if (session!==sessionVersion || currentUser?.uid!==ADMIN_UID || !data || data.paymentPending
          || (expectedRevision!==null && Number(data.ledgerRevision || 0)!==expectedRevision)
          || data.timerCancelPin!==verifiedPin || !data.financialIds?.[key]?.includes(rowId) || !entry.exists() || !syncEqual(entry.data().record,base)) {
          throw Error('Ledger entry changed');
        }
        tx.update(ref,{record:next});
        tx.update(target,{ledgerRevision:Number(data.ledgerRevision || 0)+1,
          auditLogs:[audit,...(data.auditLogs || [])].slice(0,300),updatedAt:serverTimestamp()});
      });
      saved = true;
      if (session===sessionVersion) {
        const latest = await hydrateLedger(target);
        if (latest && session===sessionVersion) {
          mergeStateData(latest);
          renderAll();
          if (el('auditModal').classList.contains('open')) openAuditModal();
          if (el('expenseModal').classList.contains('open')) renderExpenses();
        }
      }
    } catch {
      if (session===sessionVersion) alert(saved
        ? uiText('修改已保存，正在重新同步。','Change saved. Refreshing the dashboard.')
        : uiText('修改未获确认，请刷新核对记录和审计日志。','Change not confirmed. Refresh and check the entry and audit log.'));
    } finally {
      if (session===sessionVersion) {
        confirmedStartBusy = false;
        flushHotSync();
        refreshCloudFromServer(session);
      }
    }
    return saved && session===sessionVersion;
  }

  async function deleteServiceFee(id) {
    const fee = state.serviceFees.find(entry => entry.id === id);
    if (!fee) return;
    if (fee.giftCode) return alert(uiText('请到礼卡中心管理此记录','Manage this record in the gift card center.'));
    if (!await verifyOperationPin(uiText('删除这笔入账记录？','Delete this income record?'))) return;
    if (state.serviceFees.find(entry => entry.id === id) !== fee || fee.giftCode) return;
    state.serviceFees = state.serviceFees.filter(entry => entry.id !== id);
    addAudit('删除入账记录', id);
    const saved = await saveState();
    renderAll();
    if (!saved) alert(uiText('云端保存未确认','Cloud save not confirmed.'));
  }

  function openAuditModal() {
    document.getElementById('auditTableBody').innerHTML = state.auditLogs.map(l => `
      <tr><td>${escapeHTML(l.time)}</td><td>${escapeHTML(l.role)}</td><td>${escapeHTML(l.action)}</td><td>${escapeHTML(l.detail)}</td></tr>
    `).join('') || '<tr><td colspan="4"><span data-ui-zh="暂无审计记录" data-ui-en="No audit records">暂无审计记录</span></td></tr>';
    document.getElementById('auditModal').classList.add('open');
  }

  function exportCSV() {
    const rows = [['Date', 'Staff', 'Service', 'Price', 'Commission', 'Payment']];
    state.orders.forEach(o => rows.push([o.date, o.staffName, o.serviceName, o.price, o.commission, o.payMethod]));
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pos_orders_${todayStr()}.csv`;
    a.click();
  }

  function exportJSON() {
    if (!currentUser || currentUser.uid !== ADMIN_UID) return;
    const backup = sanitizeStateData(state);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pos_backup_${todayStr()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importJSON(event) {
    if (!currentUser || currentUser.uid !== ADMIN_UID || !initialCloudLoaded) return alert('Cloud access is unavailable.');
    const file = event.target.files[0];
    if (!file) return;
    if (!confirm('Restoring this backup will replace your cloud records. Continue?')) { event.target.value = ''; return; }
    try {
      const imported = JSON.parse(await file.text());
      mergeStateData(imported);
      addAudit('导入备份', file.name);
      applyAppearance();
      applyRoleVisibility();
      renderAll();
      await saveState();
      alert(uiText("数据已恢复并同步云端","Data restored and synced to cloud."));
    } catch (error) {
      alert('Invalid JSON backup: ' + error.message);
    } finally {
      event.target.value = '';
    }
  }

  function openResetModal() { document.getElementById('resetModal').classList.add('open'); }

  async function resetData(mode) {
    if(!canEditTimer()||cloudDirty||savePendingCount||remoteRefreshRunning)return alert(uiText("请先完成云端同步及支付恢复","Finish cloud sync first"));
    if(!['timers','running','unpaid'].includes(mode))return;
    const now=Date.now(), selected=state.timers.filter(t=>mode==='timers'||(mode==='running'?t.endTime>now:t.endTime<=now));
    if(!selected.length)return alert(uiText("没有符合条件的服务","No matching sessions"));
    if(selected.some(t=>!validateTimerRecord(t)))return alert(uiText("请先修复异常记录","Repair invalid records first"));
    const ids=selected.map(t=>t.id), session=sessionVersion, store=activeStoreCode;
    if(!state.timerCancelPin)return alert(uiText("请先设置取消密码","Set cancellation PIN first"));
    if(prompt(uiText("请输入四位取消密码","Cancellation PIN"))!==state.timerCancelPin)return alert(uiText("密码错误或已取消","Incorrect PIN or cancelled"));
    if(!confirm(uiText("确认取消选中的服务？保留已付款及财务记录。数量：","Cancel selected sessions? Paid and financial records will be retained. Count:")+' '+ids.length))return;
    try{
      const backup={store,createdAt:new Date().toISOString(),state:sanitizeStateData(state)};
      const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='pos-before-reset-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      if(!confirm(uiText("请确认备份文件已保存，再继续。","Confirm backup downloaded before continuing.")))return;
      if(session!==sessionVersion||store!==activeStoreCode)return;
      const ok=await confirmedStart(()=>{
        for(const id of ids){const t=state.timers.find(x=>x.id===id);if(!t)throw Error('Session changed');trackTimer(t);state.dispatchRecords[id].cancelled=true;}
        state.timers=state.timers.filter(t=>!ids.includes(t.id));
        addAudit('安全清空未结账服务',ids.join(', '));
      },'cancel',ids);
      if(!ok||session!==sessionVersion)return;
      ids.forEach(invalidateTimerCheckout);closeModal('resetModal');renderAll();
      const checks=await Promise.all(ids.map(async id=>{const rid='r_'+encodeURIComponent(id);const [live,marker]=await Promise.all([getDocFromServer(opRef('timers',rid)),getDocFromServer(doc(db,'businesses',store,'cancelledSessions',rid))]);return !live.exists()&&marker.exists();}));
      if(session===sessionVersion)alert(checks.every(Boolean)?'云端清空已核对 / Reset verified':'事务已提交，二次核对未通过，请检查云端 / Committed; verification incomplete');
    }catch(e){alert(uiText("清空或核对未完成，请检查云端状态，勿重复操作","Reset or verification incomplete. Check cloud status before retrying.")+': '+e.message);}
  }


  const el=id=>document.getElementById(id);
  function maskPhone(v){return v?'••••'+String(v).slice(-4):'—';}
  function maskEmail(v){return v?String(v).slice(0,1)+'•••@•••':'—';}
  function dispatchIds(){return v4Staff(todayStr()).map(e=>e.id);}
  function staffStatus(e){if(state.timers.some(t=>t.staffId===e.id&&t.endTime>Date.now()))return '服务中';if(state.timers.some(t=>t.staffId===e.id))return '待结账';return dutyInfo(e,todayStr(),storeHour(),1).status;}
  function staffAvailable(e){return staffStatus(e)==='空闲';}
  function control(){state.dispatchControls??={};return state.dispatchControls[todayStr()]??={resetAt:0,override:null,skipped:[]};}
  function trackTimer(t){if(!validateTimerRecord(t))return;state.dispatchRecords??={};const old=state.dispatchRecords[t.id];state.dispatchRecords[t.id]={staffId:old?.staffId||t.staffTransferHistory?.[0]?.from?.id||t.staffId,day:old?.day||dayAt(t.startTime),start:t.startTime,end:t.endTime,cancelled:false};}
  function dispatchList(){
    const now=Date.now(), day=todayStr(), c=state.dispatchControls?.[day]||{resetAt:0,skipped:[]}, ids=dispatchIds();
    const records=Object.values(state.dispatchRecords||{}).filter(r=>r.day===day&&r.start>=(c.resetAt||0));
    const opened=records.length>0||state.timers.some(t=>dayAt(t.startTime)===day);
    const rows=state.employees.filter(employeeProvider).map(e=>{
      const own=records.filter(r=>r.staffId===e.id), valid=own.filter(r=>!r.cancelled);
      const active=state.timers.filter(t=>t.staffId===e.id&&t.endTime>now);
      const last=Math.max(0,...own.filter(r=>r.end<=now).map(r=>r.end));
      return {e,i:ids.indexOf(e.id),count:valid.length,last,status:active.length?'服务中':staffStatus(e),remaining:active.length?Math.max(...active.map(t=>t.endTime-now)):0};
    });
    const initial=x=>x.i<0?99999:x.i;
    return rows.sort((a,b)=>opened?(a.count-b.count||initial(a)-initial(b)||a.last-b.last):(initial(a)-initial(b)));
  }
  const groupStaffSelection = new Set();
  function groupStaffToggle(box){if(box.checked)groupStaffSelection.add(box.dataset.staffId);else groupStaffSelection.delete(box.dataset.staffId);groupButton();}
  function groupButton(){const b=el("groupStartBtn");if(b)b.textContent=uiText("合并开单","Group start")+(groupStaffSelection.size?(activeLocale==='zh'||activeLocale==='zh-TW'?"（":" (")+groupStaffSelection.size+uiText("人）"," guests)"):"");}
  window.groupStaffToggle=groupStaffToggle;
  let offDispatchOpen=false,offStaffOpen=false;
  window.rememberOffStaff=node=>{if(node.isConnected)offStaffOpen=node.open;};
  window.toggleOffDispatch=()=>{offDispatchOpen=!offDispatchOpen;renderDispatch();};
  function renderDispatch(){
    const c=state.dispatchControls?.[todayStr()]||{skipped:[]}, skipped=c.skipped||[], rows=dispatchList();
    for(const id of groupStaffSelection){if(!rows.some(x=>String(x.e.id)===id&&x.status==='空闲'))groupStaffSelection.delete(id);}
    groupButton();let eligible=rows.filter(x=>x.status==='空闲');
    const unskipped=eligible.filter(x=>!skipped.includes(x.e.id));if(unskipped.length)eligible=unskipped;
    eligible.sort((a,b)=>Number(b.e.id===c.override)-Number(a.e.id===c.override));
    const next=eligible[0];el('dispatchNext').textContent=next?`${uiText('下一位：','Next: ')}${next.e.name}${uiText(' · 已开 ',' · Started ')}${next.count}${uiText(' 单',' services')}`:uiText('暂无可排工员工','No available therapist');
    const rest=rows.filter(x=>!eligible.includes(x));const group=x=>x.status==='空闲'?0:x.status==='服务中'?1:x.status==='休息中'?2:3;
    rest.sort((a,b)=>group(a)-group(b)||(a.status==='服务中'?a.remaining-b.remaining:0));
    const countdown=ms=>{const sec=Math.ceil(ms/1000);return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');};
    const offRows=rest.filter(x=>!apStaffScheduled(x.e,todayStr())&&!['服务中','待结账'].includes(x.status));const visible=[...eligible,...rest.filter(x=>!offRows.includes(x)),...(offDispatchOpen?offRows:[])];const html=visible.map(x=>{const rank=eligible.indexOf(x),id=escapeHTML(x.e.id),duty=dutyInfo(x.e,todayStr(),storeHour()),status=uiTerm(x.status),source=uiTerm(duty.rule.source),reason=uiTerm(duty.reason),rankLabel=rank<0?'—':rank===0?uiText('第1位','1st'):uiText(`第${rank+1}位`,`${rank+1}th`),idle=x.status!=='空闲'?'—':x.last?`${Math.max(0,Math.floor((Date.now()-x.last)/60000))}${uiText(' 分钟',' min')}`:uiText('未开工','Not started');return `<tr class="${rank===0?'dispatch-first':x.status==='服务中'?'dispatch-busy':rank<0?'dispatch-inactive':''}"><td><input type="checkbox" class="dispatch-group-check" data-staff-id="${id}" onchange="groupStaffToggle(this)" ${groupStaffSelection.has(String(x.e.id))?'checked':''} ${x.status!=='空闲'?'disabled':''} aria-label="${escapeHTML(uiText('选择','Select'))} ${escapeHTML(x.e.name)} ${escapeHTML(uiText('合并开单','for group start'))}"></td><td><button class="dispatch-name ${rank===0?'dispatch-bold':''}" onclick="quickStart('${id}')">${escapeHTML(x.e.name)}</button></td><td>${x.count}</td><td>${rankLabel}</td><td>${x.status==='服务中'?`<span class="tag tag-blue">${escapeHTML(uiText('服务中','In service'))} · ${countdown(x.remaining)}</span>`:x.status==='待结账'?`<button class="btn-warning" onclick="dispatchCheckout('${id}')"><span>${escapeHTML(uiText('待结账','Awaiting checkout'))}</span></button>`:escapeHTML(status)}${skipped.includes(x.e.id)?` · ${escapeHTML(uiText('已跳过','Skipped'))}`:''}</td><td><small>${escapeHTML(duty.rule.start+'–'+duty.rule.end+' · '+source)}<br>${escapeHTML(reason)}</small></td><td>${escapeHTML(idle)}</td><td><button class="btn-sm" onclick="overrideDispatch('${id}')" ${x.status!=='空闲'?'disabled':''}>${escapeHTML(uiText('指定下一位','Set as next'))}</button> <button class="btn-sm" onclick="skipDispatch('${id}')" ${x.status!=='空闲'?'disabled':''}>${escapeHTML(uiText('跳过','Skip'))}</button></td></tr>`}).join('')+(offRows.length?`<tr><td colspan="8"><button onclick="toggleOffDispatch()" aria-expanded="${offDispatchOpen}">${offDispatchOpen?'▾':'▸'} ${escapeHTML(uiText('今日休息','Off duty'))} (${offRows.length})</button></td></tr>`:'');
    if(el('dispatchBoard').dataset.markup!==html){el('dispatchBoard').innerHTML=html;el('dispatchBoard').dataset.markup=html;}el('storeClock').textContent=uiText('门店 ','Store ')+displayStoreTime(Date.now())+' · '+zone();
  }
  async function updateVerifiedDispatch(reset) {
    if (!requireMerchantPlan('business')) return;
    if (!canEditTimer()) return;
    const day = todayStr();
    const message = reset
      ? uiText('重置今日排工统计？','Reset today’s dispatch statistics?')
      : uiText('清除手动推荐和跳过标记，恢复自动推荐？','Clear manual recommendations and skips to resume automatic dispatch?');
    if (!await verifyOperationPin(message) || !canEditTimer()) return;
    if (day !== todayStr()) {
      return alert(uiText('门店日期已变更，请重新操作。','The store date changed. Start the operation again.'));
    }
    const settings = control();
    settings.override = null;
    settings.skipped = [];
    if (reset) settings.resetAt = Date.now();
    const saved = await saveState();
    renderDispatch();
    if (!saved) alert(uiText('云端保存未确认','Cloud save not confirmed.'));
  }

  function resetDispatch() { return updateVerifiedDispatch(true); }
  function overrideDispatch(id){if(!requireMerchantPlan('business')||!canEditTimer())return;const c=control();c.override=id;c.skipped=c.skipped.filter(x=>x!==id);saveState();renderDispatch();}
  function skipDispatch(id){if(!requireMerchantPlan('business')||!canEditTimer())return;const c=control();if(!c.skipped.includes(id))c.skipped.push(id);if(c.override===id)c.override=null;saveState();renderDispatch();}
  function clearDispatchOverride() { return updateVerifiedDispatch(false); }
  function openStoreZone(){showExtra('门店营业设置',`<p>${uiText("时区（IANA 名称，自动适应夏令时）","Time zone (IANA name, automatic daylight saving)")}</p><input id="zoneInput" value="${escapeHTML(zone())}" list="zoneOptions"><datalist id="zoneOptions">${['America/Los_Angeles','America/New_York','America/Chicago','America/Denver','Asia/Shanghai','Asia/Tokyo','Pacific/Honolulu'].map(z=>`<option value="${z}">`).join('')}</datalist><p>${uiText("营业日期切换：当地 00:00；排工依据：门店时间。","Business day resets at local 00:00; dispatch uses store time.")}</p><button onclick="saveStoreZone()"><span data-ui-key=68>保存</span></button>`);}
  function saveStoreZone(){if(!canEditTimer())return;const z=el('zoneInput').value.trim();try{new Intl.DateTimeFormat('en-US',{timeZone:z});}catch{return alert(uiText("无效时区","Invalid time zone."));}if(!confirm(uiText("修改时区仅影响后续日期及显示，历史账目不迁移。继续？","Changing time zone affects future dates and display only; historical accounts are not migrated. Continue?")))return;state.storeZone=z;for(const id of ['entryDate','statDate','apptDate','leaveDate'])if(el(id))el(id).value=todayStr();saveState();closeModal('extraModal');renderAll();}
  Object.assign(window,{resetDispatch,overrideDispatch,skipDispatch,clearDispatchOverride,openStoreZone,saveStoreZone});
  let dispatchDraft=[],dispatchViewDay='',dispatchBase='',dispatchSession=0,dispatchSaving=false,dispatchDirty=false;
  function dispatchForDay(day){return scheduleOrder(day).filter(e=>apStaffScheduled(e,day)).map(e=>e.id);}
  function dispatchSuggested(day){const prev=scheduleDate(day,-1),today=dispatchForDay(day),old=dispatchForDay(prev),first=old[0];return [...today.filter(id=>!old.includes(id)),...old.slice(1).filter(id=>today.includes(id)),...old.slice(0,1).filter(id=>today.includes(id))];}
  function openDispatch(){
    if (!requireMerchantPlan('business')) return;if(!canEditTimer()||!initialCloudLoaded||dispatchSaving)return;dispatchSession=sessionVersion;dispatchViewDay=todayStr();dispatchBase=JSON.stringify(state.dispatchDays?.[dispatchViewDay]??null);dispatchDraft=state.dispatchDays?.[dispatchViewDay]?dispatchForDay(dispatchViewDay):dispatchSuggested(dispatchViewDay);dispatchDirty=false;dispatchRender();}
  function dispatchRender(){const today=todayStr(),prev=scheduleDate(today,-1),historical=dispatchViewDay!==today,e=escapeHTML,old=dispatchForDay(prev),rows=(ids,edit)=>ids.map((id,i)=>{const emp=state.employees.find(x=>x.id===id);return `<div class="dispatch-new-row" data-index="${i}"><strong class="dispatch-rank">${i+1}</strong><div style="flex:1"><b>${e(emp?.name||id)}</b>${edit&&!old.includes(id)?'<small><span data-ui-key=69>昨日休息</span></small>':''}</div>${edit?`<button type="button" onclick="moveDispatch(${i},-1)" ${i===0?'disabled':''}>↑</button><button type="button" onclick="moveDispatch(${i},1)" ${i===ids.length-1?'disabled':''}>↓</button>`:''}</div>`}).join('')||'<p><span data-ui-key=70>无上班员工</span></p>';showExtra(uiText("排工顺序管理","Dispatch order"),`<p><span data-ui-key=71>仅调整初始顺序；上下班由排班管理决定。</span></p><div class="dispatch-new-grid"><section><h3>昨日顺序 · ${prev} · ${old.length} 人</h3><small>${state.dispatchDays?.[prev]?'已保存顺序':'无已保存顺序，按班表推算 / Estimated'}</small>${rows(old,false)}</section>${historical?'':`<section><h3>今日顺序 · ${today} · ${dispatchDraft.length} 人</h3><button class="btn-primary" onclick="dispatchAuto()">${uiText("↻ 根据昨日自动排工","↻ Auto dispatch based on yesterday")}</button>${rows(dispatchDraft,true)}<button id="dispatchSaveBtn" class="btn-success" onclick="saveDispatch()"><span data-ui-key=72>保存至云端</span></button><p id="dispatchSaveStatus" role="status"></p></section>`}</div>`);}
  function dispatchSwitch(old){if(dispatchSaving)return;dispatchViewDay=old?scheduleDate(todayStr(),-1):todayStr();dispatchRender();}
  function dispatchAuto(){if(dispatchSaving)return;dispatchDraft=dispatchSuggested(todayStr());dispatchDirty=true;dispatchRender();}
  function moveDispatch(i,d){if(dispatchSaving||i+d<0||i+d>=dispatchDraft.length)return;[dispatchDraft[i],dispatchDraft[i+d]]=[dispatchDraft[i+d],dispatchDraft[i]];dispatchDirty=true;dispatchRender();}
  async function saveDispatch(){if(!requireMerchantPlan('business'))return;if(dispatchSaving||!canEditTimer()||dispatchSession!==sessionVersion||dispatchViewDay!==todayStr())return;const day=dispatchViewDay,ids=[...dispatchDraft],status=el('dispatchSaveStatus');if(JSON.stringify(state.dispatchDays?.[day]??null)!==dispatchBase||!syncEqual([...ids].sort(),dispatchForDay(day).sort()))return alert(uiText("排班或顺序已变化，请重新打开","Schedule changed"));dispatchSaving=true;el('dispatchSaveBtn').disabled=true;status.textContent='正在保存 / Saving…';try{state.dispatchDays??={};state.dispatchDays[day]=ids;const ok=await saveState();if(dispatchSession!==sessionVersion)return;if(!ok)throw Error(lastCloudSaveError?.message||'Cloud save failed');const ref=doc(db,'businesses',activeStoreCode,'dispatchDays','r_'+encodeURIComponent(day));const snap=await getDocFromServer(ref);if(!snap.exists()||!syncEqual(snap.data().record,ids))throw Error('Server verification differs');dispatchBase=JSON.stringify(ids);dispatchDirty=false;status.textContent='✓ 云端已保存并核对 / Verified';renderAll();}catch(err){status.textContent='保存未确认 / '+err.message;dispatchBase=JSON.stringify(state.dispatchDays?.[day]??null);}finally{dispatchSaving=false;if(el('dispatchSaveBtn'))el('dispatchSaveBtn').disabled=false;}}
  Object.assign(window,{dispatchSwitch,dispatchAuto,moveDispatch,saveDispatch});

  // Customer 360 — additive profile layer over the existing members ledger.
  // No new Firestore collection or migration: optional profile fields live on existing member records.
  function customerCenterOpen() {
    if (!currentUser || !initialCloudLoaded || !Array.isArray(state.members)) {
      alert(uiText('客户资料尚未完成云端加载，请稍后重试。','Customer data is not fully loaded yet. Please try again.'));
      return;
    }
    if (staffView) return;
    customer360SelectedId=null;
    showExtra(uiText('客户中心','Customer Center'), `<div class="customer360" id="customer360Root">
      <div class="customer360-toolbar">
        <input id="customer360Search" type="search" placeholder="${uiText('搜索姓名、手机号或邮箱','Search name, phone or email')}" aria-label="${uiText('搜索客户','Search customers')}" oninput="renderCustomerCenter()">
        <span class="tag tag-blue" id="customer360Count"></span>
      </div>
      <div class="customer360-layout">
        <section class="customer360-list" id="customer360List" aria-label="${uiText('客户列表','Customer list')}"></section>
        <section class="customer360-detail" id="customer360Detail" aria-live="polite">
          <div class="customer360-empty">${uiText('选择一位客户查看档案','Select a customer to view their profile')}</div>
        </section>
      </div>
    </div>`);
    renderCustomerCenter();
  }

  let customer360SelectedId = null;
  function customer360Records(member) {
    const phone=String(member?.phone||'').trim().toLowerCase();
    const name=String(member?.name||'').trim().toLowerCase();
    const identityKeys=new Set(['memberid','customerid','clientid','memberphone','customerphone','clientphone','phone','membername','customername','clientname','name']);
    const matches = (record) => {
      const visit=(value)=>{
        if(!value||typeof value!=='object')return false;
        for(const [key,item] of Object.entries(value)){
          const k=String(key).toLowerCase();
          if(k==='memberid'&&item===member.id)return true;
          if(identityKeys.has(k)&&typeof item==='string'){
            const candidate=item.trim().toLowerCase();
            if((phone&&candidate===phone)||(name&&candidate===name))return true;
          }
          if(item&&typeof item==='object'&&visit(item))return true;
        }
        return false;
      };
      return visit(record);
    };
    const appointments=(state.appointments||[]).filter(matches);
    const orders=(state.orders||[]).filter(matches);
    return {appointments,orders};
  }
  function renderCustomerCenter() {
    const root=el('customer360Root'); if(!root)return;
    const query=(el('customer360Search')?.value||'').trim().toLowerCase();
    const members=state.members||[];
    const filtered=members.filter(m=>!query||[m.name,m.phone,m.email].some(v=>String(v||'').toLowerCase().includes(query)));
    el('customer360Count').textContent=`${filtered.length} / ${members.length}`;
    const list=el('customer360List');
    list.innerHTML=filtered.map(m=>`<button type="button" class="customer360-person ${m.id===customer360SelectedId?'selected':''}" onclick="customer360Select('${escapeHTML(m.id)}')">
      <span class="customer360-avatar">${escapeHTML((m.name||'?').trim().slice(0,1).toUpperCase())}</span>
      <span class="customer360-person-copy"><strong>${escapeHTML(m.name||uiText('未命名客户','Unnamed client'))}</strong><small>${escapeHTML(m.phone||m.email||'—')}</small></span>
      <span class="tag ${memberExpiry(m)&&memberExpiry(m)<todayStr()?'tag-red':'tag-purple'}">${escapeHTML(m.tierLabel||uiText('客户','Client'))}</span>
    </button>`).join('')||`<div class="customer360-empty">${uiText('没有找到客户','No customers found')}</div>`;
    if(customer360SelectedId && !filtered.some(m=>m.id===customer360SelectedId)) customer360SelectedId=null;
    if(!customer360SelectedId && filtered.length) customer360SelectedId=filtered[0].id;
    if(customer360SelectedId) customer360RenderDetail(customer360SelectedId);
    else el('customer360Detail').innerHTML=`<div class="customer360-empty">${uiText('暂无客户档案','No customer profiles yet')}</div>`;
  }
  function customer360Select(id){customer360SelectedId=id;renderCustomerCenter();}
  function customer360RenderDetail(id) {
    const m=(state.members||[]).find(x=>x.id===id); if(!m)return;
    const {appointments,orders}=customer360Records(m);
    const expiry=memberExpiry(m);
    const detail=el('customer360Detail');
    detail.innerHTML=`<div class="customer360-profile-head">
      <div class="customer360-avatar large">${escapeHTML((m.name||'?').trim().slice(0,1).toUpperCase())}</div>
      <div class="customer360-profile-name"><h3>${escapeHTML(m.name||'—')}</h3><p>${escapeHTML(m.phone||'—')} · ${escapeHTML(m.email||'—')}</p></div>
      <span class="tag tag-purple">${escapeHTML(m.tierLabel||uiText('客户','Client'))}</span>
    </div>
    <div class="customer360-stats">
      <div><small>${uiText('储值余额','Stored balance')}</small><strong>$${Number(m.balance||0).toFixed(2)}</strong></div>
      <div><small>${uiText('积分','Points')}</small><strong>${Number(m.points||0).toLocaleString()}</strong></div>
      <div><small>${uiText('预约记录','Appointments')}</small><strong>${appointments.length}</strong></div>
      <div><small>${uiText('消费记录','Order records')}</small><strong>${orders.length}</strong></div>
    </div>
    <div class="customer360-section">
      <h4>${uiText('客户资料','Client details')}</h4>
      <div class="customer360-facts">
        <span>${uiText('生日','Birthday')}</span><strong>${escapeHTML(m.birthday||'—')}</strong>
        <span>${uiText('加入日期','Joined')}</span><strong>${escapeHTML(m.createdAt||'—')}</strong>
        <span>${uiText('会员到期','Membership expiry')}</span><strong>${escapeHTML(expiry||uiText('无到期日','No expiry'))}</strong>
        <span>${uiText('会员优惠','Member discount')}</span><strong>${escapeHTML(memberDiscountLabel(m))}</strong>
      </div>
    </div>
    <div class="customer360-section">
      <h4>${uiText('服务偏好','Service preferences')}</h4>
      <div class="customer360-form-grid">
        <label>${uiText('偏好技师','Preferred therapist')}<input id="c360Therapist" maxlength="100" value="${escapeHTML(m.preferredTherapist||'')}"></label>
        <label>${uiText('常用项目','Preferred service')}<input id="c360Service" maxlength="120" value="${escapeHTML(m.preferredService||'')}"></label>
        <label>${uiText('按摩力度','Pressure preference')}<select id="c360Pressure"><option value="">${uiText('未设置','Not set')}</option><option value="light">${uiText('轻柔','Light')}</option><option value="medium">${uiText('中等','Medium')}</option><option value="firm">${uiText('较重','Firm')}</option></select></label>
        <label>${uiText('客户标签','Client tags')}<input id="c360Tags" maxlength="300" value="${escapeHTML(Array.isArray(m.customerTags)?m.customerTags.join(', '):'')}"></label>
      </div>
      <label class="customer360-notes">${uiText('内部备注','Internal notes')}<textarea id="c360Notes" maxlength="2000" rows="3">${escapeHTML(m.customerNotes||'')}</textarea></label>
      <div class="customer360-consent"><strong>${uiText('营销联系授权','Marketing contact consent')}</strong>
        <label><input id="c360EmailConsent" type="checkbox" ${m.marketingConsentEmail===true?'checked':''}> ${uiText('允许接收营销邮件','Consent to marketing email')}</label>
        <label><input id="c360SmsConsent" type="checkbox" ${m.marketingConsentSms===true?'checked':''}> ${uiText('允许接收营销短信','Consent to marketing SMS')}</label>
        <small>${uiText('仅在客户明确同意后勾选。客户可随时撤回；服务通知与营销消息应分开管理。','Only check after the customer explicitly opts in. Consent can be withdrawn at any time; service notifications must be managed separately from marketing.')}</small>
      </div>
      <p class="customer360-hint">${uiText('仅保存服务偏好与一般备注。请勿在此填写敏感健康信息或支付卡资料。','Store service preferences and general notes only. Do not enter sensitive health information or payment card details.')}</p>
      <button type="button" class="btn-primary" onclick="customer360Save('${escapeHTML(m.id)}')">${uiText('保存客户档案','Save client profile')}</button>
    </div>
    <div class="customer360-section">
      <h4>${uiText('最近预约','Recent appointments')}</h4>
      ${appointments.slice().sort((a,b)=>String(b.date||b.startAt||'').localeCompare(String(a.date||a.startAt||''))).slice(0,5).map(a=>`<div class="customer360-activity"><span>${escapeHTML(a.serviceName||a.service||a.title||uiText('预约','Appointment'))}</span><small>${escapeHTML(a.date||a.startAt||'—')}</small></div>`).join('')||`<p class="customer360-hint">${uiText('没有找到可关联的预约记录','No linked appointment records found')}</p>`}
    </div>
    <div class="customer360-actions">
      <button type="button" class="btn-outline" onclick="openMemberModal()">${uiText('会员与充值管理','Membership & top-up')}</button>
      <button type="button" class="btn-outline" onclick="openAppointmentModal()">${uiText('打开预约中心','Open appointments')}</button>
    </div>`;
    const pressure=el('c360Pressure'); if(pressure)pressure.value=m.pressurePreference||'';
  }
  async function customer360Save(id) {
    const m=(state.members||[]).find(x=>x.id===id); if(!m)return;
    if(!canEditTimer())return alert(uiText('请使用已连接云端的店长账号编辑客户档案。','Sign in as the owner with an active cloud connection to edit customer profiles.'));
    const previous={preferredTherapist:m.preferredTherapist,preferredService:m.preferredService,pressurePreference:m.pressurePreference,customerTags:m.customerTags,customerNotes:m.customerNotes,marketingConsentEmail:m.marketingConsentEmail,marketingConsentSms:m.marketingConsentSms,marketingConsentUpdated:m.marketingConsentUpdated};
    const tags=(el('c360Tags').value||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,20);
    m.preferredTherapist=el('c360Therapist').value.trim();
    m.preferredService=el('c360Service').value.trim();
    m.pressurePreference=el('c360Pressure').value;
    m.customerTags=tags;
    m.customerNotes=el('c360Notes').value.trim();
    m.marketingConsentEmail=!!el('c360EmailConsent')?.checked;
    m.marketingConsentSms=!!el('c360SmsConsent')?.checked;
    m.marketingConsentUpdated=todayStr();
    addAudit('更新客户档案',`${m.name} (${m.id})`);
    const ok=await saveState();
    if(ok){customer360RenderDetail(id);alert(uiText('客户档案已保存并同步。','Customer profile saved and synced.'));}
    else {
      Object.assign(m,previous);
      customer360RenderDetail(id);
      alert(uiText('保存尚未确认，已恢复本次编辑前的资料。请检查云端同步状态后重试。','Save was not confirmed. Your edits were rolled back. Check cloud sync status before retrying.'));
    }
  }
  Object.assign(window,{openCustomerCenter:customerCenterOpen,renderCustomerCenter,customer360Select,customer360Save});


  // Marketing Automation Studio — consent-gated, owner-triggered task generation.
  // This first release never sends messages in the background; delivery is explicitly initiated by the owner.
  const marketingDefaults={
    birthday:{enabled:true,days:7,channel:'email',text:'Hi {name}, happy birthday from {store}! Enjoy a little treat on your next visit.'},
    expiry:{enabled:true,days:14,channel:'email',text:'Hi {name}, your membership expires on {date}. We would love to welcome you back.'},
    winback30:{enabled:false,days:30,channel:'email',text:'Hi {name}, it has been a while! We would love to see you again at {store}.'},
    winback60:{enabled:false,days:60,channel:'email',text:'Hi {name}, we miss seeing you at {store}. Reply or book your next visit whenever you are ready.'}
  };
  const marketingLabels={birthday:['生日关怀','Birthday'],expiry:['会员到期','Membership expiry'],winback30:['30天未到店','30-day win-back'],winback60:['60天未到店','60-day win-back']};
  function marketingConfig(){return Object.fromEntries(Object.entries(marketingDefaults).map(([k,v])=>[k,{...v,...(state.marketingConfig?.[k]||{})}]));}
  function marketingLastVisit(member){
    const {appointments,orders}=customer360Records(member),values=[member.lastVisit,member.lastVisitAt,member.lastServiceDate];
    for(const r of [...appointments,...orders])values.push(r.date,r.startAt,r.createdAt,r.paidAt,r.completedAt,r.timestamp);
    const dates=values.map(v=>{
      if(typeof v==='number'&&Number.isFinite(v)){const d=new Date(v<1e12?v*1000:v);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
      const s=String(v||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';
    }).filter(Boolean).sort();
    return dates.at(-1)||'';
  }
  function marketingCandidates(){
    const cfg=marketingConfig(),out=[],today=todayStr();
    for(const m of state.members||[]){
      const birthdayMonthDay=String(m.birthday||'').slice(-5);
      if(cfg.birthday.enabled&&/^\d{2}-\d{2}$/.test(birthdayMonthDay)){
        let year=Number(today.slice(0,4));
        const birthday=y=>{const d=`${y}-${birthdayMonthDay}`;return birthdayMonthDay==='02-29'&&new Date(d+'T12:00:00Z').getUTCMonth()!==1?`${y}-02-28`:d;};
        let due=birthday(year);if(due<today)due=birthday(year+1);
        if(due<=scheduleDate(today,Number(cfg.birthday.days)))out.push({memberId:m.id,campaign:'birthday',due,sourceId:due});
      }
      const expiry=memberExpiry(m);
      if(cfg.expiry.enabled&&/^\d{4}-\d{2}-\d{2}$/.test(expiry)&&expiry>=today&&expiry<=scheduleDate(today,Number(cfg.expiry.days)))
        out.push({memberId:m.id,campaign:'expiry',due:expiry,sourceId:expiry});
    }
    for(const member of state.members||[]){
      const last=marketingLastVisit(member);if(!last)continue;
      const elapsed=Math.floor((Date.parse(today+'T12:00:00Z')-Date.parse(last+'T12:00:00Z'))/86400000);
      if(elapsed<0)continue;
      for(const key of ['winback30','winback60']){
        const c=cfg[key],next=key==='winback30'?60:Infinity;
        if(c.enabled&&elapsed>=Number(c.days)&&elapsed<next)out.push({memberId:member.id,campaign:key,due:today,sourceId:last});
      }
    }
    return out;
  }
  function marketingOpen(){
    if(!requireMerchantPlan('premium'))return;
    if(!canEditTimer())return;
    state.marketingTasks??={};
    const cfg=marketingConfig(),tasks=Object.values(state.marketingTasks).sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
    const labels=k=>marketingLabels[k]?.[activeLocale==='en'?1:0]||k;
    showExtra(uiText('自动化营销中心','Marketing Automation'),`<div class="marketing-studio">
      <div class="marketing-intro"><div><h3>${uiText('让客户主动回来','Bring clients back')}</h3><p>${uiText('设置营销规则，生成待联系任务。所有发送都需要店长主动确认。','Configure campaigns and create outreach tasks. Every message requires owner approval.')}</p></div><span class="tag tag-purple">PREMIUM</span></div>
      <div class="marketing-metrics"><div><small>${uiText('待处理任务','Pending tasks')}</small><strong>${tasks.filter(t=>t.status==='pending').length}</strong></div><div><small>${uiText('已完成联系','Contacted')}</small><strong>${tasks.filter(t=>t.status==='sent').length}</strong></div><div><small>${uiText('可生成任务','Eligible now')}</small><strong>${marketingCandidates().length}</strong></div></div>
      <h3>${uiText('自动化规则','Automation rules')}</h3>
      <div class="marketing-rules">${Object.entries(cfg).map(([key,c])=>`<section class="marketing-rule">
        <label class="marketing-rule-toggle"><input type="checkbox" id="mk_${key}_enabled" ${c.enabled?'checked':''}><strong>${labels(key)}</strong></label>
        <div class="marketing-rule-fields">
          <label>${uiText('提前 / 天数','Days')}<input type="number" id="mk_${key}_days" min="0" max="365" value="${Number(c.days)}"></label>
          <label>${uiText('优先渠道','Preferred channel')}<select id="mk_${key}_channel"><option value="email" ${c.channel==='email'?'selected':''}>Email</option><option value="sms" ${c.channel==='sms'?'selected':''}>SMS</option></select></label>
        </div>
        <label class="marketing-template">${uiText('消息模板','Message template')}<textarea id="mk_${key}_text" maxlength="1000">${escapeHTML(c.text)}</textarea></label>
        <small>{name} · {store} · {date}</small>
      </section>`).join('')}</div>
      <div class="marketing-actions"><button class="btn-outline" type="button" onclick="marketingSaveConfig()">${uiText('保存规则','Save rules')}</button><button class="btn-primary" type="button" onclick="marketingGenerate()">${uiText('生成营销任务','Generate outreach tasks')}</button></div>
      <h3>${uiText('客户联系任务','Outreach tasks')}</h3>
      <p class="customer360-hint">${uiText('只向已明确同意相应渠道营销的客户生成任务。没有授权或缺少联系方式的客户会被跳过。','Tasks are created only for clients who explicitly consented to the selected marketing channel. Clients without consent or contact details are skipped.')}</p>
      <div class="marketing-task-list" id="marketingTaskList"></div>
    </div>`);
    marketingRenderTasks();
  }
  function marketingRenderTasks(){
    const host=el('marketingTaskList');if(!host)return;
    const rows=Object.values(state.marketingTasks||{}).sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
    host.innerHTML=rows.map(t=>{
      const m=(state.members||[]).find(x=>x.id===t.memberId);if(!m)return '';
      const consent=t.channel==='sms'?m.marketingConsentSms===true:m.marketingConsentEmail===true;
      const target=t.channel==='sms'?m.phone:m.email;
      const status=t.status==='sent'?uiText('已联系','Contacted'):t.status==='skipped'?uiText('已跳过','Skipped'):uiText('待处理','Pending');
      return `<article class="marketing-task"><div class="marketing-task-main"><strong>${escapeHTML(m.name||'—')}</strong><span>${escapeHTML(marketingLabels[t.campaign]?.[activeLocale==='en'?1:0]||t.campaign)} · ${escapeHTML(t.due||'')}</span><small>${escapeHTML(t.channel||'email')} · ${escapeHTML(status)}</small></div><div class="marketing-task-buttons">${t.status==='pending'&&consent&&target?`<button type="button" class="btn-outline btn-sm" onclick="marketingOpenMessage('${escapeHTML(t.id)}')">${uiText('打开消息','Open message')}</button><button type="button" class="btn-primary btn-sm" onclick="marketingMark('${escapeHTML(t.id)}','sent')">${uiText('标记已发送','Mark contacted')}</button>`:''}<button type="button" class="btn-outline btn-sm" onclick="marketingMark('${escapeHTML(t.id)}','skipped')">${uiText('跳过','Skip')}</button></div></article>`;
    }).join('')||`<div class="customer360-empty">${uiText('暂无营销任务。保存规则后生成任务。','No outreach tasks yet. Save rules and generate tasks.')}</div>`;
  }
  async function marketingSaveConfig(){
    if(!canEditTimer())return;
    const next={};
    for(const key of Object.keys(marketingDefaults)){
      const days=Number(el('mk_'+key+'_days')?.value);
      if(!Number.isInteger(days)||days<0||days>365)return alert(uiText('天数必须为0至365之间的整数。','Days must be a whole number from 0 to 365.'));
      next[key]={enabled:!!el('mk_'+key+'_enabled')?.checked,days,channel:el('mk_'+key+'_channel')?.value==='sms'?'sms':'email',text:el('mk_'+key+'_text')?.value||''};
    }
    const old=state.marketingConfig;state.marketingConfig=next;
    if(await saveState())marketingOpen();else{state.marketingConfig=old;alert(uiText('云端保存未确认，已恢复原规则。','Cloud save not confirmed; previous rules restored.'));}
  }
  async function marketingGenerate(){
    if(!canEditTimer())return;
    const cfg=marketingConfig(),created=[];
    state.marketingTasks??={};
    const previousTasks={...state.marketingTasks};
    for(const c of marketingCandidates()){
      const m=(state.members||[]).find(x=>x.id===c.memberId),rule=cfg[c.campaign];if(!m||!rule)continue;
      const preferred=rule.channel;
      const candidates=preferred==='sms'?['sms','email']:['email','sms'];
      const channel=candidates.find(ch=>ch==='sms'?m.marketingConsentSms===true&&!!m.phone:m.marketingConsentEmail===true&&!!m.email)||'';
      const target=channel==='sms'?m.phone:m.email;if(!channel||!target)continue;
      const id=[m.id,c.campaign,c.sourceId].join('|');
      if(state.marketingTasks[id])continue;
      state.marketingTasks[id]={id,memberId:m.id,campaign:c.campaign,due:c.due,channel,status:'pending',created:todayStr(),template:rule.text};
      created.push(id);
    }
    if(await saveState()){marketingOpen();alert(uiText(`已生成 ${created.length} 个待联系任务。` ,`Created ${created.length} outreach tasks.`));}
    else {state.marketingTasks=previousTasks;alert(uiText('云端保存未确认，已恢复任务列表。请检查同步状态。','Cloud save not confirmed; task list was restored. Check sync status.'));}
  }
  function marketingOpenMessage(id){
    const t=state.marketingTasks?.[id],m=(state.members||[]).find(x=>x.id===t?.memberId);if(!t||!m)return;
    const allowed=t.channel==='sms'?m.marketingConsentSms===true:m.marketingConsentEmail===true;
    if(!allowed)return alert(uiText('客户未授权此营销渠道，不能发送。','Client has not consented to this marketing channel.'));
    const target=t.channel==='sms'?String(m.phone||'').replace(/[^\d+]/g,''):String(m.email||'');
    if(!target)return alert(uiText('缺少有效联系方式。','Missing contact details.'));
    const body=String(t.template||'').replace(/\{(name|store|date)\}/g,(_,k)=>({name:m.name||'',store:state.businessProfile?.name||'SpaTally',date:t.due||''}[k]));
    if(!confirm(uiText('请确认客户仍同意接收营销消息，并遵守退订要求。继续打开消息应用？','Confirm the client still consents and applicable opt-out requirements are met. Open the messaging app?')))return;
    const url=t.channel==='email'?'mailto:'+encodeURIComponent(target)+'?subject='+encodeURIComponent('A message from '+(state.businessProfile?.name||'SpaTally'))+'&body='+encodeURIComponent(body):'sms:'+target+'?body='+encodeURIComponent(body);
    location.href=url;
  }
  async function marketingMark(id,status){
    if(!canEditTimer()||!state.marketingTasks?.[id])return;
    const old={...state.marketingTasks[id]};state.marketingTasks[id]={...old,status,updated:todayStr()};
    if(await saveState())marketingRenderTasks();else{state.marketingTasks[id]=old;alert(uiText('保存未确认，状态已恢复。','Save not confirmed; status reverted.'));}
  }
  Object.assign(window,{marketingOpen,marketingSaveConfig,marketingGenerate,marketingOpenMessage,marketingMark});


  // AI Manager Insights — deterministic, explainable analysis of the current merchant ledger.
  // No external AI inference or data export is implied by this local analysis.
  function aiManagerDateOffset(iso,days){
    const d=new Date(String(iso)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);
  }
  function aiManagerMoney(n){return displayMoney(Number.isFinite(Number(n))?Number(n):0);}
  function aiManagerAggregate(days){
    const today=todayStr(),start=aiManagerDateOffset(today,-(days-1)),previousStart=aiManagerDateOffset(start,-days),previousEnd=aiManagerDateOffset(start,-1);
    const orders=(state.orders||[]).filter(o=>o&&o.date>=start&&o.date<=today);
    const fees=(state.serviceFees||[]).filter(f=>f&&f.date>=start&&f.date<=today);
    const prevOrders=(state.orders||[]).filter(o=>o&&o.date>=previousStart&&o.date<=previousEnd);
    const prevFees=(state.serviceFees||[]).filter(f=>f&&f.date>=previousStart&&f.date<=previousEnd);
    const revenue=computeRevenueBreakdown(orders,fees).countedTotal;
    const previous=computeRevenueBreakdown(prevOrders,prevFees).countedTotal;
    const expenses=(state.expenses||[]).filter(x=>x&&x.date>=start&&x.date<=today).reduce((s,x)=>s+Number(x.amount||0),0);
    const tips=(state.tips||[]).filter(x=>x&&x.date>=start&&x.date<=today).reduce((s,x)=>s+Number(x.amount||0),0);
    const services={},staff={},clients={};
    for(const o of orders){
      const sn=String(o.historyServiceName||o.serviceName||uiText('未命名项目','Unspecified service')).replace(/\s*\[会员:.*$/,'');
      services[sn]=(services[sn]||0)+Number(o.price||0);
      const tn=String(o.staffName||uiText('未指定技师','Unassigned therapist'));
      staff[tn]=(staff[tn]||0)+Number(o.price||0);
      const cid=o.memberId||o.memberName;
      if(cid)clients[cid]=(clients[cid]||0)+1;
    }
    const ranked=obj=>Object.entries(obj).sort((a,b)=>b[1]-a[1]).slice(0,3);
    const appointments=(state.appointments||[]).filter(a=>a&&a.date>=start&&a.date<=today);
    const cancelled=appointments.filter(a=>/取消|cancel/i.test(String(a.status||''))).length;
    const noShow=appointments.filter(a=>/未到|爽约|no.?show/i.test(String(a.status||''))).length;
    const growth=previous>0?(revenue-previous)/previous*100:null;
    return {today,start,days,orders,fees,revenue,previous,expenses,tips,services:ranked(services),staff:ranked(staff),repeatClients:Object.values(clients).filter(n=>n>1).length,uniqueClients:Object.keys(clients).length,cancelled,noShow,appointments:appointments.length,growth};
  }
  function aiManagerInsights(a){
    const out=[];
    if(a.growth!==null){
      if(a.growth<=-10)out.push({tone:'warning',title:uiText('营收低于上一周期','Revenue below prior period'),body:uiText(`本周期营收较上一周期下降 ${Math.abs(a.growth).toFixed(1)}%。建议检查预约量、客单价和技师可用时段。`,`Revenue is down ${Math.abs(a.growth).toFixed(1)}% versus the previous period. Review booking volume, average ticket and therapist availability.`)});
      else if(a.growth>=10)out.push({tone:'good',title:uiText('营收呈上升趋势','Revenue trending up'),body:uiText(`本周期营收较上一周期增长 ${a.growth.toFixed(1)}%。可以检查带来增长的项目和时段，判断是否值得复制。`,`Revenue is up ${a.growth.toFixed(1)}% versus the previous period. Identify the services and time slots contributing to growth.`)});
      else out.push({tone:'neutral',title:uiText('营收整体稳定','Revenue broadly stable'),body:uiText('与上一周期相比变化不大，可以重点观察客单价和回头客比例。','Revenue is broadly stable; monitor average ticket and returning-client activity.')});
    }else out.push({tone:'neutral',title:uiText('需要更多历史数据','More history needed'),body:uiText('上一对比周期没有可比较的已记录营收，暂不判断增长趋势。','There is no recorded revenue in the comparison period, so trend analysis is unavailable.')});
    if(a.orders.length===0)out.push({tone:'warning',title:uiText('本周期暂无已结账订单','No completed orders in this period'),body:uiText('确认日期范围、门店时区和订单同步状态。','Check the date range, store time zone and order sync status.')});
    if(a.cancelled+a.noShow>0)out.push({tone:'warning',title:uiText('存在预约流失','Appointment loss detected'),body:uiText(`本周期记录 ${a.cancelled} 笔取消、${a.noShow} 笔未到店状态。可以考虑候补名单和预约确认流程。`,`There are ${a.cancelled} cancellations and ${a.noShow} no-show records. Consider a waitlist and booking confirmation workflow.`)});
    if(a.repeatClients===0&&a.uniqueClients>0)out.push({tone:'neutral',title:uiText('尚未识别到重复消费客户','No repeat clients identified'),body:uiText('当前订单中未识别到同一会员/客户有多笔消费。请确认订单客户关联是否完整。','No client with multiple orders was identified. Check whether customer identity is consistently linked to orders.')});
    if(a.services.length)out.push({tone:'good',title:uiText('优先关注高收入项目','Top revenue service'),body:uiText(`${a.services[0][0]} 是本周期收入最高的项目，记录收入 ${aiManagerMoney(a.services[0][1])}。`,`"${a.services[0][0]}" is the top revenue service at ${aiManagerMoney(a.services[0][1])} in this period.`)});
    return out;
  }
  function aiManagerOpen(days=7){
    if(!requireMerchantPlan('premium'))return;
    if(!canEditTimer())return;
    const n=Number(days)===30?30:7,a=aiManagerAggregate(n),insights=aiManagerInsights(a);
    const change=a.growth===null?'—':`${a.growth>=0?'+':''}${a.growth.toFixed(1)}%`;
    const ranked=(items)=>items.map(([name,value],i)=>`<div class="ai-manager-rank"><span>${i+1}. ${escapeHTML(name)}</span><strong>${aiManagerMoney(value)}</strong></div>`).join('')||`<p class="customer360-hint">${uiText('暂无数据','No data')}</p>`;
    showExtra(uiText('AI 经营助手','AI Business Assistant'),`<div class="ai-manager">
      <div class="ai-manager-head"><div><span class="tag tag-purple">SPA TALLY INSIGHTS</span><h3>${uiText('门店经营分析','Business insights')}</h3><p>${uiText('基于当前门店账本生成可解释的经营提示，不会自动修改订单或发送消息。','Explainable insights from this store ledger. No orders are changed and no messages are sent.')}</p></div>
      <div class="ai-manager-period"><button type="button" class="${n===7?'active':''}" onclick="aiManagerOpen(7)">7 ${uiText('天','days')}</button><button type="button" class="${n===30?'active':''}" onclick="aiManagerOpen(30)">30 ${uiText('天','days')}</button></div></div>
      <div class="ai-manager-range">${escapeHTML(a.start)} — ${escapeHTML(a.today)}</div>
      <div class="ai-manager-kpis">
        <div><small>${uiText('计入营收','Counted revenue')}</small><strong>${aiManagerMoney(a.revenue)}</strong><em>${uiText('对比上一周期','vs previous')} ${change}</em></div>
        <div><small>${uiText('订单数','Orders')}</small><strong>${a.orders.length}</strong><em>${uiText('已结账订单','Completed orders')}</em></div>
        <div><small>${uiText('小费','Tips')}</small><strong>${aiManagerMoney(a.tips)}</strong><em>${uiText('单独统计，不计入营收','Shown separately')}</em></div>
        <div><small>${uiText('支出记录','Recorded expenses')}</small><strong>${aiManagerMoney(a.expenses)}</strong><em>${uiText('不等同于完整净利润','Not full net profit')}</em></div>
      </div>
      <h3>${uiText('经营提示','Business signals')}</h3>
      <div class="ai-manager-insights">${insights.map(x=>`<article class="ai-manager-insight ${x.tone}"><strong>${escapeHTML(x.title)}</strong><p>${escapeHTML(x.body)}</p></article>`).join('')}</div>
      <div class="ai-manager-columns">
        <section><h3>${uiText('收入最高项目','Top services')}</h3>${ranked(a.services)}</section>
        <section><h3>${uiText('技师业绩','Therapist revenue')}</h3>${ranked(a.staff)}</section>
      </div>
      <div class="ai-manager-foot">${uiText(`客户数（按订单关联识别）：${a.uniqueClients}；重复消费客户：${a.repeatClients}；预约：${a.appointments}；取消：${a.cancelled}；未到店：${a.noShow}。`,`Identified clients: ${a.uniqueClients}; repeat clients: ${a.repeatClients}; appointments: ${a.appointments}; cancellations: ${a.cancelled}; no-shows: ${a.noShow}.`)}<br>${uiText('提示仅供经营参考。营收按现有财务规则计算；支出和小费分别展示，不代表完整利润或现金流。','For operational guidance only. Revenue follows current finance rules; expenses and tips are shown separately and do not represent full profit or cash flow.')}</div>
    </div>`);
  }
  Object.assign(window,{aiManagerOpen});


  // SpaTally Otter AI — local, read-only intent assistant with optional browser speech input.
  // Generative model calls are intentionally not simulated; a secure backend adapter is a later integration.
  let otterMessages=[];
  let otterRecognition=null;
  function otterMoney(n){return displayMoney(Number(n)||0);}
  function otterTodayData(){
    const d=todayStr(),orders=(state.orders||[]).filter(x=>x.date===d),fees=(state.serviceFees||[]).filter(x=>x.date===d);
    const r=computeRevenueBreakdown(orders,fees);
    const active=(state.timers||[]).filter(t=>t.status==='running'&&Number(t.endTime)>Date.now());
    const todayAppts=(state.appointments||[]).filter(a=>a.date===d&&!/取消|cancel/i.test(String(a.status||'')));
    const services={},staff={};
    orders.forEach(o=>{
      const sn=String(o.historyServiceName||o.serviceName||uiText('未命名项目','Unspecified service')).replace(/\s*\[会员:.*$/,'');
      services[sn]=(services[sn]||0)+Number(o.price||0);
      const tn=String(o.staffName||uiText('未指定技师','Unassigned therapist'));
      staff[tn]=(staff[tn]||0)+Number(o.price||0);
    });
    return {d,orders,fees,revenue:r.countedTotal,active,todayAppts,services,staff};
  }
  function otterRank(obj){
    return Object.entries(obj).sort((a,b)=>b[1]-a[1])[0]||null;
  }
  function isOtterStoreTimeQuestion(question){
    const q=String(question||'').trim().toLowerCase();
    return /(现在几点|现在时间|当前时间|现在是几点|门店时间|店里时间|今天几号|今天日期|what time is it|current time|store time|what is the time|today'?s date)/i.test(q);
  }
  function otterStoreTimeAnswer(){
    const date=todayStr();
    const time=storeHour();
    const tz=zone();
    return uiText(
      `现在门店当地时间是 ${date} ${time}（${tz}）。`,
      `The current store-local time is ${date} ${time} (${tz}).`
    );
  }
  function otterDateOffset(offset=0){
    const [y,m,d]=todayStr().split('-').map(Number);
    const date=new Date(Date.UTC(y,m-1,d+offset,12));
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(p=>[p.type,p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }
  function otterWeekday(date=todayStr()){
    const noon=new Date(date+'T12:00:00Z');
    return new Intl.DateTimeFormat(activeLocale==='en'?'en-US':'zh-CN',{timeZone:'UTC',weekday:'long'}).format(noon);
  }
  function otterTimeIntentAnswer(question){
    const q=String(question||'').trim().toLowerCase();
    const now=new Date(),today=todayStr(),tomorrow=otterDateOffset(1),time=storeHour(),hours=apHours();
    const nowMinutes=apMin(time),openMinutes=apMin(hours.start),closeMinutes=apMin(hours.end);
    if (/(今天是星期几|今天星期几|今天周几|星期几|周几|what day is it|what day of the week|which day)/i.test(q))
      return uiText(`今天是${otterWeekday(today)}（${today}）。`,`Today is ${otterWeekday(today)} (${today}).`);
    if (/(现在营业了吗|现在开门吗|现在开着吗|营业状态|is (the )?store open|are you open|open right now)/i.test(q)){
      const isOpen=nowMinutes>=openMinutes&&nowMinutes<closeMinutes;
      return isOpen
        ?uiText(`门店现在营业中。营业时间为 ${hours.start}–${hours.end}（${zone()}）。`,`The store is open now. Business hours: ${hours.start}–${hours.end} (${zone()}).`)
        :uiText(`门店现在未营业。今日营业时间为 ${hours.start}–${hours.end}（${zone()}）。`,`The store is currently closed. Today's business hours: ${hours.start}–${hours.end} (${zone()}).`);
    }
    if (/(距离关门还有多久|还有多久关门|几点关门|什么时候关门|how long until closing|when do you close|what time.*close)/i.test(q)){
      if(nowMinutes>=closeMinutes)return uiText(`门店今日已于 ${hours.end} 结束营业。`,`The store has already closed for today at ${hours.end}.`);
      if(nowMinutes<openMinutes)return uiText(`门店尚未开门，今天 ${hours.start} 开始营业，${hours.end} 结束营业。`,`The store has not opened yet. Today’s hours are ${hours.start}–${hours.end}.`);
      const remaining=closeMinutes-nowMinutes,hh=Math.floor(remaining/60),mm=remaining%60;
      return uiText(`距离关门还有 ${hh?hh+'小时':''}${mm}分钟，今天 ${hours.end} 关门。`,`The store closes at ${hours.end}; ${hh?hh+'h ':''}${mm} minutes remaining.`);
    }
    if (/(今天最后一个预约|最后一个预约|最后预约|last appointment today|last booking today)/i.test(q)){
      const rows=(state.appointments||[]).filter(a=>a.date===today&&apActive(a)&&a.time).sort((a,b)=>apMin(a.time)-apMin(b.time));
      if(!rows.length)return uiText('今天没有有效预约。','There are no active appointments today.');
      const last=rows[rows.length-1],end=apTime(apMin(last.time)+apDuration(last));
      return uiText(`今天最后一个预约是 ${last.time}，${last.custName||last.clientName||'未填写客户'}，${last.serviceName||'未指定项目'}，预计 ${end} 结束。`,`The last appointment today starts at ${last.time} for ${last.custName||last.clientName||'unnamed client'} (${last.serviceName||'service not specified'}), expected to end at ${end}.`);
    }
    if (/(明天.*预约|预约.*明天|tomorrow.*(appointment|booking)|(appointment|booking).*tomorrow)/i.test(q)){
      const rows=(state.appointments||[]).filter(a=>a.date===tomorrow&&apActive(a));
      return uiText(`明天（${tomorrow}）共有 ${rows.length} 个有效预约。`,`There are ${rows.length} active appointments tomorrow (${tomorrow}).`);
    }
    if (/(现在有哪些技师|哪些技师正在工作|现在谁在工作|谁在上班|当前在岗技师|who is working now|which therapists.*working)/i.test(q)){
      const active=(state.timers||[]).filter(t=>t.status==='running'&&Number(t.endTime)>now.getTime());
      const onShift=(state.employees||[]).filter(e=>employeeProvider(e)&&dutyInfo(e,today,time,1).status==='空闲');
      const activeIds=new Set(active.map(t=>t.staffId).filter(Boolean));
      const activeLines=active.map(t=>`• ${t.staffName||'技师'}：${t.serviceName||'服务中'}，预计 ${displayStoreTime(t.endTime)} 结束`);
      const idleLines=onShift.filter(e=>!activeIds.has(e.id)).map(e=>`• ${e.name}：在班，当前没有进行中的计时服务`);
      if(!activeLines.length&&!idleLines.length)return uiText('目前没有正在服务或处于排班工作时段的技师。','No therapists are currently serving clients or within their scheduled shift.');
      return uiText(`目前有 ${active.length} 位技师正在服务，${onShift.length} 位技师处于排班工作时段：\n${[...activeLines,...idleLines].join('\n')}`,`${active.length} therapist(s) are actively serving; ${onShift.length} are within their scheduled shifts:\n${[...activeLines,...idleLines].join('\n')}`);
    }
    return null;
  }
  function otterPreviousRevenue(){
    const yesterday=otterDateOffset(-1);
    const orders=(state.orders||[]).filter(o=>o.date===yesterday);
    const fees=(state.serviceFees||[]).filter(f=>f.date===yesterday);
    return {date:yesterday,orders,fees,revenue:computeRevenueBreakdown(orders,fees).countedTotal};
  }
  function otterTomorrowOffStaff(){
    const tomorrow=otterDateOffset(1);
    return {date:tomorrow,staff:(state.employees||[]).filter(e=>employeeProvider(e)&&scheduleInfo(e,tomorrow).kind!=='work')
      .map(e=>({name:e.name,reason:scheduleInfo(e,tomorrow).kind==='leave'?'请假':'排班休息',rule:scheduleInfo(e,tomorrow)}))};
  }
  function otterRoomAvailability(){
    const now=Date.now(),list=resources().filter(r=>r.enabled!==false);
    const rooms=new Map();
    for(const r of list){
      const key=String(r.room||r.id);
      if(!rooms.has(key))rooms.set(key,{name:key,resources:[]});
      rooms.get(key).resources.push(r);
    }
    const occupied=[];
    for(const a of state.appointments||[]){
      if(!apActive(a)||a.status==='已开钟'||!a.date||!a.time)continue;
      const start=resEpoch(a.date,a.time),end=start+apDuration(a)*60000;
      if(start<=now&&now<end&&Array.isArray(a.resourcePlan))
        occupied.push(...a.resourcePlan.filter(p=>p.start<=now&&p.end>now).map(p=>p.resourceId));
    }
    for(const t of state.timers||[]){
      if(!Array.isArray(t.resourcePlan)||!t.resourcePlan.length)continue;
      if(Number(t.endTime)>now){
        occupied.push(...t.resourcePlan.filter(p=>p.start<=now&&p.end>now).map(p=>p.resourceId));
      }else{
        // A completed timer still awaiting checkout may still occupy its final room/equipment.
        const lastEnd=Math.max(...t.resourcePlan.map(p=>Number(p.end)||0));
        occupied.push(...t.resourcePlan.filter(p=>Number(p.end)===lastEnd).map(p=>p.resourceId));
      }
    }
    const unknown=(resExisting().unknown||[]).some(p=>p.start<=now&&p.end>now);
    const roomStates=[...rooms.values()].map(room=>{
      const couple=room.resources.some(r=>r.room==='couple');
      const coupleLocked=couple&&room.resources.some(r=>occupied.includes(r.id));
      const freeUnits=room.resources.filter(r=>!occupied.includes(r.id)&&!coupleLocked);
      return {...room,freeUnits,coupleLocked};
    });
    const availableUnits=roomStates.reduce((n,r)=>n+r.freeUnits.length,0);
    const freeRooms=roomStates.filter(r=>r.freeUnits.length);
    const busyRooms=roomStates.filter(r=>!r.freeUnits.length);
    return {
      total:rooms.size,available:unknown?null:freeRooms.length,busy:busyRooms.length,
      totalUnits:list.length,availableUnits:unknown?null:availableUnits,
      unknown,free:freeRooms.map(r=>r.freeUnits.map(x=>x.name).join('、')),
      busyNames:busyRooms.map(r=>r.resources.map(x=>x.name).join('、'))
    };
  }
  function otterFreeSlots(question){
    const q=String(question||'').toLowerCase(),today=todayStr(),hours=apHours();
    const requestedDuration=Number(q.match(/(\d{2,3})\s*(?:分钟|min|minutes?)/i)?.[1])||0;
    const named=state.services.find(s=>s.name&&q.includes(String(s.name).toLowerCase()));
    const configured=state.services.filter(s=>resRule(s));
    const service=named||configured.sort((a,b)=>Math.abs((Number(a.duration)||60)-(requestedDuration||60))-Math.abs((Number(b.duration)||60)-(requestedDuration||60)))[0];
    if(!service||!resRule(service))return uiText('目前没有找到已配置房间/设备规则的服务项目，因此我不能可靠判断空档。请先在「房间与设备设置」为服务项目配置设备类型。','I cannot reliably calculate openings because no service has a room/equipment rule configured. Configure the service equipment rule first.');
    const duration=Number(service.duration)||60,startLimit=Math.max(apMin(hours.start),Math.ceil(apMin(storeHour())/15)*15),endLimit=apMin(hours.end)-duration;
    if(startLimit>endLimit)return uiText('今天剩余营业时间不足以安排该项目。','There is not enough business time remaining today for this service.');
    const existing=(state.appointments||[]).filter(a=>a.date===today&&apActive(a)&&a.status!=='已开钟'&&!/取消|完成|结账|cancel|complete|paid/i.test(String(a.status||'')))
      .map(a=>({...a,status:'已预约'}));
    const timerBookings=(state.timers||[]).filter(t=>Number(t.endTime)>Date.now()&&t.staffId).map(t=>{
      const start=Number(t.startTime),end=Number(t.endTime),date=dayAt(start),fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone(),hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
      return {id:'otter-timer-'+t.id,date,time:fmt.format(start),duration:Math.max(15,Math.ceil((end-start)/60000)),serviceId:t.serviceId||service.id,staffId:t.staffId,staffName:t.staffName,status:'已预约'};
    }).filter(a=>a.date===today);
    const busy=existing.concat(timerBookings),staff=v4Staff(today),slots=[];
    for(let minute=startLimit;minute<=endLimit;minute+=15){
      const time=apTime(minute),start=resEpoch(today,time),end=start+duration*60000;
      const candidate={id:'__otter_availability_probe__',date:today,time,serviceId:service.id,duration,clientCount:1,staffId:'',status:'已预约'};
      const staffError=v4Capacity(candidate,busy,staff);
      if(staffError)continue;
      const roomResult=resAllocate({serviceId:service.id,start,end,group:'__otter_otter_probe__'});
      if(roomResult.error)continue;
      slots.push(time);
      if(slots.length>=8)break;
    }
    if(!slots.length)return uiText(`今天没有找到可安排的 ${duration} 分钟「${service.name}」空档（已考虑技师排班、预约和房间设备）。`,`No ${duration}-minute openings found today for ${service.name} after checking therapist schedules, appointments, and room/equipment availability.`);
    return uiText(`今天「${service.name}」（${duration}分钟）可尝试预约的开始时间：${slots.join('、')}。已同时检查技师排班、现有预约及房间设备；实际预约仍需以提交时的实时校验为准。`,`Potential start times today for ${service.name} (${duration} min): ${slots.join(', ')}. Therapist schedules, existing appointments, and room/equipment were checked; final availability is revalidated when the booking is submitted.`);
  }
  function otterOperationsAnswer(question){
    const q=String(question||'').trim().toLowerCase();
    if(/(空闲时段|空档|有空|可预约|能预约|什么时候能约|什么时候有空|空余时间|还能接客|还能安排|再安排.*(客人|预约|一单)|塞进.*(客人|预约|一单)|有没有时间|可不可以安排|available slots|free slots|availability|when can.*book|openings today|any openings)/i.test(q))
      return otterFreeSlots(q);
    if(/(明天.*(休息|放假|不上班|休假|不用来)|哪些技师.*(休息|放假|不上班)|谁.*明天.*(休息|不上班|不用来)|明天.*谁不在|tomorrow.*(off|day off)|who.*off tomorrow|therapists.*off)/i.test(q)){
      const data=otterTomorrowOffStaff();
      return data.staff.length
        ?uiText(`明天（${data.date}）休息或请假的技师有 ${data.staff.length} 位：\\n${data.staff.map(x=>`• ${x.name}：${x.reason}`).join('\\n')}`,`${data.staff.length} therapist(s) are off or on leave tomorrow (${data.date}):\\n${data.staff.map(x=>`• ${x.name}: ${x.reason}`).join('\\n')}`)
        :uiText(`明天（${data.date}）没有查到休息或请假的在职服务技师。`,`No active service-provider staff are scheduled off or on leave tomorrow (${data.date}).`);
    }
    if(/(房间|设备).*(空|可用|剩余)|还有几个房间|几间房.*(空|可用|能用)|有没有空房|有没有空的房间|有空房吗|空床位|空的按摩床|现在.*(房间|床位).*(空|可用)|多少.*(房间|设备).*(可用|空闲)|available rooms|how many rooms|rooms.*available|equipment.*available|any room free/i.test(q)){
      const r=otterRoomAvailability();
      if(r.unknown)return uiText(`目前配置了 ${r.total} 个房间/设备区域，其中至少 ${r.busy} 个正在占用；另有未分配设备的预约或服务记录，暂时无法准确确认剩余数量。`,`There are ${r.total} configured rooms/equipment areas, at least ${r.busy} occupied; an unassigned reservation/service makes the exact available count uncertain.`);
      return uiText(`目前配置了 ${r.total} 个房间/设备区域，共 ${r.totalUnits} 个床位或设备；${r.available} 个区域有可用位置（共 ${r.availableUnits} 个设备可用），${r.busy} 个区域已满。${r.free.length?'可用设备：'+r.free.join('；'):'目前没有空闲设备。'}`,`There are ${r.total} configured rooms/equipment areas with ${r.totalUnits} beds or equipment units. ${r.available} areas have availability (${r.availableUnits} units free); ${r.busy} areas are fully occupied. ${r.free.length?'Available equipment: '+r.free.join('; '):'No equipment is currently free.'}`);
    }
    if(/(今天.*(比|对比|相比|比起).*(昨天|昨日)|昨天.*(今天|今日)|今天.*生意.*(怎么样|如何|好|差|高|低)|今天.*(多赚|少赚)|营收.*(高|低)|收入.*(高|低)|revenue.*(higher|lower|yesterday)|compare.*(today|yesterday)|today.*vs.*yesterday|how.*today.*compared.*yesterday)/i.test(q)){
      const d=otterTodayData(),y=otterPreviousRevenue(),diff=d.revenue-y.revenue;
      const direction=diff>0?'higher':diff<0?'lower':'the same';
      const pct=y.revenue>0?Math.abs(diff)/y.revenue*100:null;
      const trend=diff>0?'高':diff<0?'低':'持平';
      return uiText(`今天营收 ${otterMoney(d.revenue)}，昨天（${y.date}）营收 ${otterMoney(y.revenue)}。今天比昨天${trend} ${otterMoney(Math.abs(diff))}${pct===null?(y.revenue===0?'（昨天营收为零，无法计算百分比）':''):`（${pct.toFixed(1)}%）`}。\\n统计口径沿用门店现有财务规则。`,`Today's revenue is ${otterMoney(d.revenue)}; yesterday (${y.date}) was ${otterMoney(y.revenue)}. Today is ${direction} by ${otterMoney(Math.abs(diff))}${pct===null?' (percentage unavailable because yesterday was zero)':` (${pct.toFixed(1)}%)`}.\\nThe store's existing financial rules are used.`);
    }
    if(/(异常|提醒|有没有.*(问题|异常)|需要处理|要处理|需要我处理|有什么.*(事情|问题)|待处理|漏接|无人接待|没人接待|超时|超时计时|待结账|anything.*(wrong|needs attention)|any issues|alerts|exceptions|overdue)/i.test(q)){
      const now=Date.now(),today=todayStr(),minute=apMin(storeHour());
      const due=(state.appointments||[]).filter(a=>a.date===today&&apActive(a)&&!['已开钟','已完成','已取消','completed'].includes(a.status)&&a.time&&apMin(a.time)<minute);
      const unassignedDue=due.filter(a=>apGenderSlots(a).some(slot=>!slot.staffId));
      const overdue=(state.timers||[]).filter(t=>Number(t.endTime)<=now&&!t.earlyEndedAt);
      const awaiting=(state.timers||[]).filter(t=>Number(t.endTime)<=now||t.earlyEndedAt);
      const pending=state.paymentPending?.cart||[];
      const lines=[];
      if(due.length)lines.push(`预约已到时间但尚未开钟：${due.slice(0,6).map(a=>`${a.time} ${a.custName||a.clientName||'客户'}（${a.staffName||'未指定技师'}）`).join('；')}`);
      if(unassignedDue.length)lines.push(`已到预约时间但没有分配接待技师：${unassignedDue.slice(0,6).map(a=>`${a.time} ${a.custName||a.clientName||'客户'}`).join('；')}`);
      if(overdue.length)lines.push(`计时已超时：${overdue.slice(0,6).map(t=>`${t.staffName||'技师'} · ${t.serviceName||'服务'}，超出 ${Math.max(1,Math.floor((now-t.endTime)/60000))} 分钟`).join('；')}`);
      if(awaiting.length)lines.push(`已到结束时间/提前结束，仍在计时列表待处理：${awaiting.slice(0,6).map(t=>`${t.staffName||'技师'} · ${t.serviceName||'服务'}`).join('；')}`);
      if(pending.length)lines.push(`支付处理中：${pending.length} 项，请核对支付状态，不要重复收款。`);
      if(!lines.length)return uiText('目前没有发现已到预约时间未开钟、计时超时或待处理支付的明显异常。','No obvious overdue appointments, overtime timers, or pending payments were found.');
      return uiText(`发现 ${due.length+unassignedDue.length+overdue.length+pending.length} 项需要关注：\\n${lines.join('\\n')}\\n请核实现场情况后再操作，我不会自动修改记录。`,`Found items needing attention:\\n${lines.join('\\n')}\\nVerify the situation before taking action; I will not change records automatically.`);
    }
    return null;
  }
  function otterAnswer(question){
    const q=String(question||'').trim().toLowerCase(),d=otterTodayData();
    const operationsIntent=otterOperationsAnswer(q);if(operationsIntent)return operationsIntent;
    if(isOtterStoreTimeQuestion(q))return otterStoreTimeAnswer();
    const timeIntent=otterTimeIntentAnswer(q);if(timeIntent)return timeIntent;
    if(!q)return uiText('你可以问我今天的营收、正在服务的技师、预约数量或热门项目。','Ask about today’s revenue, active therapists, appointments or top services.');
    if(/(帮助|help|能做什么|what can you do|你会什么)/i.test(q))
      return uiText('我目前可以查询：今日营收、今日订单数、当前上钟技师、今日预约、热门项目、技师业绩，以及近7天或30天经营数据。我不会擅自修改订单或发送消息。','I can query today’s revenue, orders, active timers, appointments, top services, therapist revenue, and 7/30-day business metrics. I will not change orders or send messages.');
    if(/(正在|目前|现在).*(上钟|服务|按摩)|active timers|who.*working|currently working/i.test(q)){
      return d.active.length?uiText(`目前有 ${d.active.length} 位技师正在服务：`,'There are '+d.active.length+' active services:')+'\n'+d.active.map(t=>`• ${t.staffName||'—'} — ${t.serviceName||'—'}，${Math.max(0,Math.ceil((t.endTime-Date.now())/60000))} min`).join('\n'):uiText('目前没有正在进行中的计时服务。','There are no active service timers right now.');
    }
    if(/(预约|appointment|booking)/i.test(q)){
      const pending=d.todayAppts.filter(a=>!/已完成|完成|completed/i.test(String(a.status||'')));
      return uiText(`今天共有 ${d.todayAppts.length} 个有效预约，其中 ${pending.length} 个尚未标记完成。` ,`There are ${d.todayAppts.length} active appointments today, ${pending.length} not marked completed.`)+'\n'+d.todayAppts.slice(0,8).map(a=>`• ${a.time||'—'} ${a.custName||a.clientName||'—'} · ${a.serviceName||'—'} · ${a.staffName||'待分配'}`).join('\n');
    }
    if(/(热门项目|哪个项目|项目.*最高|top service|popular service|service.*revenue)/i.test(q)){
      const x=otterRank(d.services);return x?uiText(`今天收入最高的项目是 ${x[0]}，记录收入 ${otterMoney(x[1])}。` ,`Today’s top service is ${x[0]} with recorded revenue of ${otterMoney(x[1])}.`):uiText('今天还没有可分析的已结账项目。','No completed service orders are available today.');
    }
    if(/(技师|员工|按摩师).*(收入|业绩|最高)|top therapist|therapist.*revenue|who.*earned/i.test(q)){
      const x=otterRank(d.staff);return x?uiText(`今天订单收入最高的是 ${x[0]}，${otterMoney(x[1])}。` ,`${x[0]} has the highest recorded order revenue today: ${otterMoney(x[1])}.`):uiText('今天还没有可分析的技师订单收入。','No therapist order revenue is available today.');
    }
    if(/(本月|这个月|month|monthly)/i.test(q)){
      const month=d.d.slice(0,7),orders=state.orders.filter(o=>String(o.date||'').startsWith(month)),fees=state.serviceFees.filter(f=>String(f.date||'').startsWith(month)),rev=computeRevenueBreakdown(orders,fees).countedTotal;
      return uiText(`${month} 已记录营收 ${otterMoney(rev)}，已结账订单 ${orders.length} 笔。` ,`Recorded revenue for ${month}: ${otterMoney(rev)} across ${orders.length} completed orders.`);
    }
    if(/(7天|一周|最近一周|last 7|past 7|7 day)/i.test(q)){
      const a=aiManagerAggregate(7);return uiText(`最近7天营收 ${otterMoney(a.revenue)}，订单 ${a.orders.length} 笔，小费 ${otterMoney(a.tips)}。` ,`Last 7 days: revenue ${otterMoney(a.revenue)}, ${a.orders.length} orders, tips ${otterMoney(a.tips)}.`);
    }
    if(/(30天|最近30|last 30|past 30|30 day)/i.test(q)){
      const a=aiManagerAggregate(30);return uiText(`最近30天营收 ${otterMoney(a.revenue)}，订单 ${a.orders.length} 笔，小费 ${otterMoney(a.tips)}。` ,`Last 30 days: revenue ${otterMoney(a.revenue)}, ${a.orders.length} orders, tips ${otterMoney(a.tips)}.`);
    }
    if(/(营收|收入|营业额|revenue|sales|turnover)/i.test(q))
      return uiText(`今天（${d.d}）按门店现有财务规则计入的营收为 ${otterMoney(d.revenue)}，已结账订单 ${d.orders.length} 笔。` ,`Today (${d.d}) counted revenue under the store’s existing finance rules is ${otterMoney(d.revenue)} across ${d.orders.length} completed orders.`);
    if(/(客户|会员|customer|client|member)/i.test(q)){
      const m=state.members||[];return uiText(`目前客户/会员档案 ${m.length} 份，其中有营销邮件授权 ${m.filter(x=>x.marketingConsentEmail===true).length} 份，短信授权 ${m.filter(x=>x.marketingConsentSms===true).length} 份。` ,`There are ${m.length} customer/member profiles; ${m.filter(x=>x.marketingConsentEmail===true).length} have email marketing consent and ${m.filter(x=>x.marketingConsentSms===true).length} have SMS consent.`);
    }
    if(/(排工|dispatch|技师状态|staff status)/i.test(q))
      return uiText(`当前正在服务 ${d.active.length} 位技师。你可以打开实时排工查看完整队列和员工状态。` ,`${d.active.length} therapists currently have active timers. Open Dispatch to view the full queue and staff status.`);
    return uiText('我暂时没有识别这个问题。可以试试问“今天营收多少？”、“现在谁在上钟？”、“今天有多少预约？”或“哪个项目收入最高？”。','I could not match that question yet. Try “What is today’s revenue?”, “Who is working now?”, “How many appointments today?”, or “Which service earns the most?”');
  }


  let guardianOwnerStop=null,guardianStaffStop=null,guardianOwnerAlerts=[],guardianStaffAlerts=[];
  let guardianDeviceToken=null,guardianSelectedIncident=null,guardianSelectedIsStaff=false;
  function guardianSettingsRef(store=activeStoreCode){return doc(db,'businesses',store,'guardianSettings','config');}
  function guardianAlertCollection(store=activeStoreCode){return collection(db,'businesses',store,'guardianAlerts');}
  function guardianSortAlerts(rows){return rows.sort((a,b)=>Number(b.createdAt?.toMillis?.()||b.createdAt||0)-Number(a.createdAt?.toMillis?.()||a.createdAt||0));}
  function guardianRenderOwnerAlerts(){
    const host=el('otterGuardianAlerts');if(!host)return;
    const rows=guardianSortAlerts(guardianOwnerAlerts.filter(a=>['open','acknowledged'].includes(a.status))).slice(0,12);
    if(!rows.length){host.innerHTML=`<p class="guardian-empty">${guardianFeedReady?uiText('目前没有待处理警报。','No active alerts.'):uiText('警报连接尚未核实。','Alert feed not verified.')}</p>`;return;}
    host.innerHTML=rows.map(a=>`<article class="guardian-alert ${escapeHTML(a.severity||'info')}"><div><strong>${escapeHTML(a.title||'Otter Guardian')}</strong><p>${escapeHTML(a.body||'')}</p><small>${escapeHTML(a.type||'')} · ${escapeHTML(a.responseState||a.status||'open')}${a.assignedToName?' · '+uiText('负责人：','Assigned: ')+escapeHTML(a.assignedToName):''}</small></div><button type="button" class="btn-outline btn-sm" onclick="guardianOpenIncident('${escapeHTML(a.id)}',false)">${uiText('处理事件','Respond')}</button></article>`).join('');
  }
  function guardianStartOwnerWatch(){
    if(guardianOwnerStop){guardianOwnerStop();guardianOwnerStop=null;}
    if(!cloudEnabled||!currentUser||state.role!=='boss')return;
    const q=query(guardianAlertCollection(),where('status','in',['open','acknowledged']));
    const watchedUid=currentUser.uid,watchedStore=activeStoreCode;
    guardianOwnerStop=onSnapshot(q,{includeMetadataChanges:true},snap=>{
      if(currentUser?.uid!==watchedUid||activeStoreCode!==watchedStore)return;
      if(!currentUser||state.role!=='boss')return;
      guardianOwnerAlerts=snap.docs.map(d=>({id:d.id,...d.data()}));
      guardianRenderOwnerAlerts();
      guardianFeedReady=!snap.metadata.fromCache;guardianPaintStatus();
    },error=>{guardianFeedReady=false;guardianPaintStatus();console.warn('Guardian alert feed',error.code||error.message);});
  }
  function guardianStartStaffWatch(store,uid){
    if(guardianStaffStop){guardianStaffStop();guardianStaffStop=null;}
    if(!store||!uid)return;
    const q=query(guardianAlertCollection(store),where('recipientUids','array-contains',uid),where('status','in',['open','acknowledged']));
    guardianStaffStop=onSnapshot(q,snap=>{
      if(currentUser?.uid!==uid||staffPayrollStore!==store)return;
      guardianStaffAlerts=guardianSortAlerts(snap.docs.map(d=>({id:d.id,...d.data()})).filter(a=>['open','acknowledged'].includes(a.status)));
      guardianRenderStaffButton();
    },error=>console.warn('Staff Guardian feed',error.code||error.message));
  }
  function guardianRenderStaffButton(){
    const host=el('staffPortalContainer');if(!host||!staffView)return;
    let button=el('staffGuardianButton');
    if(!button){button=document.createElement('button');button.id='staffGuardianButton';button.type='button';button.className='guardian-staff-button';button.onclick=guardianOpenSafetyCenter;host.prepend(button);}
    const open=guardianStaffAlerts.filter(a=>a.status==='open').length;
    button.textContent=uiText(`◇ 我的安全守护 · ${open} 条提醒`,`◇ My safety · ${open} alerts`);
    let help=el('staffGuardianHelp');if(!help){help=document.createElement('button');help.id='staffGuardianHelp';help.className='guardian-staff-button';help.type='button';help.onclick=guardianStaffHelp;host.prepend(help);}help.textContent=uiText('我需要帮助','I need help');
  }
  function guardianOpenSafetyCenter(){
    showExtra(uiText('我的安全守护','My Safety Center'),`<div class="guardian-settings"><p>${uiText('即时危险请直接联系当地紧急服务，不要等待应用响应。','In immediate danger contact local emergency services directly; do not wait for the app.')}</p><div class="guardian-actions"><button class="btn-danger" onclick="guardianStaffHelp()">${uiText('我需要帮助','I need help')}</button><button class="btn-outline" onclick="guardianOpenStaffAlerts()">${uiText('收到的提醒','Incoming alerts')}</button><button class="btn-outline" onclick="guardianOpenSafetyCenter()">${uiText('刷新记录','Refresh history')}</button><button class="btn-outline" onclick="guardianSafetyDrill()">${uiText('模拟演练（不发送）','Practice (no alerts)')}</button></div><div id="guardianOwnHistory" role="status">${uiText('正在查询…','Loading…')}</div></div>`);
    guardianRefreshOwnHistory(el('guardianOwnHistory'),currentUser?.uid,staffPayrollStore,loggedInStaffId);
  }
  async function guardianRefreshOwnHistory(host,uid,store,employeeId){
    const active=()=>host?.isConnected&&el('extraModal')?.classList.contains('open')&&currentUser?.uid===uid&&staffPayrollStore===store&&loggedInStaffId===employeeId;
    while(active()){
      try{
        const {data}=await httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianHelpHistory')({storeCode:store,employeeId});
        if(!active())return;
        const rows=data.rows||[];
        const time=v=>v?new Date(v).toLocaleString():'';
        const line=(label,ok,at)=>`<li>${ok?'✓':'○'} ${label} ${escapeHTML(time(at))}</li>`;
        const render=a=>`<article class="guardian-alert"><div><strong>Level ${escapeHTML(String(a.level||'?'))} · ${escapeHTML(time(a.createdAt))}</strong><ol>${line(uiText('求助已登记','Recorded'),true,a.createdAt)}${line(uiText('推送服务接受（不代表送达）','Provider accepted (not delivery)'),a.providerAccepted)}${line(uiText('人工确认','Human acknowledgement'),a.acknowledged,a.acknowledgedAt)}${line(uiText('处理人','Responder')+(a.assignedToName?' · '+escapeHTML(a.assignedToName):''),!!a.assignedToName,a.assignedAt)}${line(uiText('标记解决','Marked resolved'),a.resolved,a.resolvedAt)}</ol></div></article>`;
        host.innerHTML=`<h3>${uiText('当前求助','Active requests')}</h3>${rows.filter(a=>!a.resolved).map(render).join('')||uiText('最近记录中没有未解决求助','No unresolved requests in recent records')}<h3>${uiText('历史记录','History')}</h3>${rows.filter(a=>a.resolved).map(render).join('')||uiText('暂无记录','No records')}${data.limited?`<p>${uiText('仅显示最近100条记录，可能存在更早的事件。','Only the latest 100 records are shown; older incidents may exist.')}</p>`:''}`;
      }catch{if(active())host.textContent=uiText('无法读取求助记录，请直接联系同事或紧急服务。','History unavailable. Contact coworkers or emergency services directly.');}
      await new Promise(r=>setTimeout(r,10000));
    }
  }
  function guardianSafetyDrill(){
    showExtra(uiText('模拟演练 · 不发送通知','Practice · no notifications'),`<div class="guardian-settings"><p>${uiText('本演练仅在本设备展示，不创建事件、不发送通知。','This local practice creates no incident and sends no notification.')}</p><ol><li>${uiText('感到不安：如安全可行，离开现场并联系同事。','Feeling unsafe: leave if safe and contact a coworker.')}</li><li>${uiText('需要协助：前往安全地点，直接寻求帮助。','Need assistance: move to safety and seek help directly.')}</li><li>${uiText('即时危险：联系当地紧急服务。','Immediate danger: contact local emergency services.')}</li></ol><button class="btn-outline" onclick="guardianOpenSafetyCenter()">${uiText('结束演练','Finish practice')}</button></div>`);
  }
  function guardianStaffHelp(){
    showExtra(uiText('我需要帮助','I need help'),`<div class="guardian-settings"><p>${uiText('如果面临即时危险，请尽可能前往安全地点并联系当地紧急服务（美国 911）。本软件不会自动报警。','If in immediate danger, move to safety if possible and contact local emergency services (911 in the US). This app does not call police.')}</p><p>${uiText('选择求助等级，将通知店主及按等级配置的安全联系人。通知送达不能保证。','Choose a level to alert the owner and configured safety contacts. Delivery is not guaranteed.')}</p>${[1,2,3].map((n)=>`<button class="${n===3?'btn-danger':'btn-outline'}" onclick="guardianSendHelp(${n},this)">${n} · ${[uiText('感到不安','Feeling unsafe'),uiText('需要立即协助','Need immediate help'),uiText('紧急危险','Immediate danger')][n-1]}</button>`).join('')}<p id="guardianHelpResult" role="status"></p></div>`);
  }
  async function guardianSendHelp(level,button){
    if(!currentUser||!staffView)return;
    const uid=currentUser.uid,store=staffPayrollStore;button.disabled=true;
    const result=el('guardianHelpResult');
    try{const response=await httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianRequestHelp')({storeCode:store,employeeId:loggedInStaffId,level});if(currentUser?.uid===uid&&staffPayrollStore===store&&result?.isConnected)result.textContent=uiText('求助已登记，尚未确认有人收到。若有危险请立即联系紧急服务。','Request recorded; receipt not confirmed. Contact emergency services if in danger.');if(currentUser?.uid===uid&&staffPayrollStore===store&&result?.isConnected)guardianTrackHelp(response.data.alertId,result,uid,store,loggedInStaffId);}
    catch{if(result?.isConnected)result.textContent=uiText('未能确认求助登记，请直接联系同事或紧急服务。','Could not confirm request. Contact coworkers or emergency services directly.');}finally{button.disabled=false;}
  }
  async function guardianTrackHelp(id,host,uid,store,employeeId){
    if(!id)return;
    const active=()=>host.isConnected&&currentUser?.uid===uid&&staffPayrollStore===store&&loggedInStaffId===employeeId;
    while(active()){
      let resolved=false;
      try{
        const {data}=await httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianHelpStatus')({storeCode:store,employeeId,alertId:id});
        if(!active())return;
        host.textContent=[uiText('求助已登记','Request recorded'),data.providerAccepted?uiText('通知服务已接受（不代表送达）','Push provider accepted (not delivery confirmation)'):uiText('尚无推送接受记录','No push acceptance recorded'),data.acknowledged?uiText('已有人工确认','Human acknowledgement recorded'):uiText('尚无人工确认','No human acknowledgement yet'),data.assignedToName?uiText('处理人：','Responder: ')+data.assignedToName:'',data.resolved?uiText('事件已被标记解决','Incident marked resolved'):'',uiText('如有即时危险，请直接联系紧急服务。','In immediate danger, contact emergency services directly.')].filter(Boolean).join(' · ');
        resolved=data.resolved;
      }catch{if(active())host.textContent=uiText('暂时无法更新求助状态，请直接联系同事或紧急服务。','Status unavailable. Contact coworkers or emergency services directly.');}
      if(resolved)return;
      await new Promise(r=>setTimeout(r,10000));
    }
  }
  function guardianOpenStaffAlerts(){
    const rows=guardianStaffAlerts;
    showExtra(uiText('门店守护提醒','Store Guardian alerts'),`<div class="guardian-settings"><div class="guardian-actions"><button type="button" class="btn-primary" onclick="guardianEnablePushForCurrentUser()">${uiText('开启本设备通知','Enable notifications on this device')}</button><button type="button" class="btn-outline" onclick="guardianDisablePushForCurrentUser()">${uiText('关闭本设备通知','Disable this device')}</button></div><div class="guardian-alert-list">${rows.length?rows.map(a=>`<article class="guardian-alert ${escapeHTML(a.severity||'info')}"><div><strong>${escapeHTML(a.title||'Otter Guardian')}</strong><p>${escapeHTML(a.body||'')}</p><small>${escapeHTML(a.type||'')} · ${escapeHTML(a.responseState||a.status||'open')}${a.assignedToName?' · '+uiText('负责人：','Assigned: ')+escapeHTML(a.assignedToName):''}</small></div><button type="button" class="btn-outline btn-sm" onclick="guardianOpenIncident('${escapeHTML(a.id)}',true)">${uiText('查看并处理','View & respond')}</button></article>`).join(''):`<p>${uiText('目前没有发给你的提醒。','No alerts assigned to you right now.')}</p>`}</div></div>`);
  }
  function guardianGetPlaybook(type){
    const guardianPlaybooks={
    staff_help:[uiText('优先确保自身安全，不要单独面对危险。','Prioritize your own safety; do not confront danger alone.'),uiText('如果安全可行，联系员工确认是否需要协助。','If safe, contact the employee to check whether help is needed.'),uiText('如有即时危险，联系当地紧急服务。','For immediate danger, contact local emergency services.')],
    appointment_overdue:[uiText('先确认顾客是否到店、是否正在等待或已经开始服务。','Confirm whether the guest arrived, is waiting, or has already started.'),uiText('联系预约技师与前台，确认谁负责下一步。','Contact the assigned therapist and reception to confirm ownership.'),uiText('未经顾客确认，不要自动修改预约时间或分配。','Do not change the booking time or assignment without confirmation.')],
    appointment_unassigned:[uiText('逐一核对多人预约中的顾客是否都有合适技师。','Check that every guest in the group has an appropriate therapist.'),uiText('联系前台/店长补齐分配，并检查房间与设备。','Ask reception/manager to complete assignments and check rooms/equipment.'),uiText('不要将同一技师安排到互相冲突的服务。','Do not assign one therapist to overlapping services.')],
    appointment_soon:[uiText('确认顾客到店情况及预约项目。','Confirm guest arrival and the booked service.'),uiText('确认技师、房间和设备已经准备好。','Confirm therapist, room and equipment readiness.'),uiText('如需调整，交由有权限的员工在预约中心处理。','Have an authorized employee make any change in the appointment center.')],
    timer_checkout_due:[uiText('向技师确认服务是否结束，以及是否有加钟或提前结束。','Confirm with the therapist whether service ended, was extended, or ended early.'),uiText('核对实际项目、时长、价格和小费。','Verify the actual service, duration, price and tip.'),uiText('由授权前台/店长结账；不要为清除提醒而重复收款。','An authorized receptionist/manager should check out; never charge again just to clear an alert.')],
    payment_pending:[uiText('先核对 Square Terminal 与 SpaTally 的交易状态。','Check the Square Terminal and SpaTally transaction status first.'),uiText('确认是否已扣款或仍在处理中。','Verify whether the payment was captured or is still processing.'),uiText('状态查清前不要重复扣款或重复记账。','Do not retry a charge or ledger entry until its status is clear.')]
    };
    return guardianPlaybooks[type]||[uiText('先确认现场实际情况。','Verify the real-world situation first.'),uiText('联系负责员工并确认下一步。','Contact the responsible employee and agree on the next step.'),uiText('完成后记录处理结果。','Record the outcome when finished.')];
  }

  function guardianResponseActions(alert,isStaff){
    const manager=!isStaff||['manager','receptionist'].includes(staffView?.accessRole||staffView?.role);
    const assigned=alert.assignedToUid===currentUser?.uid;
    const buttons=[];
    if(alert.status==='open')buttons.push(`<button class="btn-primary" onclick="guardianSubmitIncidentAction('acknowledge')">${uiText('确认收到','Acknowledge')}</button>`);
    if(!alert.assignedToUid||assigned||!isStaff||manager)buttons.push(`<button class="btn-outline" onclick="guardianSubmitIncidentAction('claim')">${assigned?uiText('继续处理','Continue handling'):(alert.assignedToUid&&manager?uiText('接手并重新分配','Take over / reassign'):uiText('由我负责','I will handle this'))}</button>`);
    buttons.push(`<button class="btn-outline" onclick="guardianSubmitIncidentAction('request_help')">${uiText('请求店长/前台协助','Request manager/reception help')}</button>`);
    buttons.push(`<button class="btn-outline" onclick="guardianSubmitIncidentAction('note')">${uiText('添加处理记录','Add handling note')}</button>`);
    if(manager&&alert.status!=='resolved')buttons.push(`<button class="btn-primary" onclick="guardianSubmitIncidentAction('resolve')">${uiText('标记已解决','Mark resolved')}</button>`);
    return buttons.join('');
  }
  async function guardianOpenIncident(alertId,isStaff=false){
    const rows=isStaff?guardianStaffAlerts:guardianOwnerAlerts;
    const store=isStaff?staffPayrollStore:activeStoreCode;
    let alertRow=rows.find(a=>a.id===alertId);
    if(!alertRow){
      // The server read is also the authorization gate for history items or newly added help recipients.
      try{const historical=await getDocFromServer(doc(db,'businesses',store,'guardianAlerts',alertId));if(historical.exists())alertRow={id:historical.id,...historical.data()};}catch(error){console.warn('Could not load incident outside the current live feed',error.code||error.message);}
    }
    if(!alertRow)return window.alert(uiText('找不到这条事件。','Incident not found.'));
    guardianSelectedIncident=alertRow;guardianSelectedIsStaff=isStaff;
    try{
      const latest=await getDocFromServer(doc(db,'businesses',store,'guardianAlerts',alertId));
      if(latest.exists()){alertRow={id:latest.id,...latest.data()};guardianSelectedIncident=alertRow;}
    }catch(error){console.warn('Could not refresh incident before opening',error.code||error.message);}
    let events=[];
    try{
      const snap=await getDocsFromServer(query(collection(db,'businesses',store,'guardianAlerts',alertId,'events'),orderBy('createdAt','asc'),limit(40)));
      events=snap.docs.map(d=>({id:d.id,...d.data()}));
    }catch(error){console.warn('Guardian event history unavailable',error.code||error.message);}
    const steps=guardianGetPlaybook(alertRow.type);
    const stamp=value=>{const date=value?.toDate?.()|| (value?new Date(value):null);return date&&!Number.isNaN(date.getTime())?date.toLocaleString(activeLocale==='en'?'en-US':'zh-CN',{timeZone:zone()}):'—';};
    showExtra(uiText('Otter 事件响应','Otter incident response'),`<div class="guardian-response"><div class="guardian-response-summary"><span class="guardian-response-severity ${escapeHTML(alertRow.severity||'info')}">${escapeHTML(alertRow.severity||'info').toUpperCase()}</span><strong>${escapeHTML(alertRow.title||'Store incident')}</strong><p>${escapeHTML(alertRow.body||'')}</p><small>${escapeHTML(alertRow.type||'')} · ${escapeHTML(alertRow.responseState||alertRow.status||'open')}</small>${alertRow.assignedToName?`<p>${uiText('当前负责人：','Current owner: ')}${escapeHTML(alertRow.assignedToName)}</p>`:''}</div><section><strong>${uiText('Otter 建议处理步骤','Otter recommended response')}</strong><ol>${steps.map(x=>`<li>${escapeHTML(x)}</li>`).join('')}</ol><p class="guardian-note">${uiText('建议仅供现场人员参考。Otter 不会自动修改预约、收款、工资或员工权限。涉及即时危险时请执行门店安全流程并联系当地紧急服务。','Suggestions are guidance for on-site staff. Otter will not automatically change bookings, payments, payroll or permissions. For immediate danger, follow store safety procedures and contact local emergency services.')}</p></section><label>${uiText('处理备注（添加记录或解决事件时填写）','Handling note (required when adding a note or resolving)')}<textarea id="guardianResponseNote" rows="3" maxlength="600" placeholder="${uiText('记录已联系谁、核对了什么，以及处理结果…','Record who was contacted, what was checked and the outcome…')}"></textarea></label><div class="guardian-response-actions">${alertRow.status==='resolved'?`<span class="guardian-empty">${uiText('事件已解决','Incident resolved')}</span>`:guardianResponseActions(alertRow,isStaff)}</div><section><strong>${uiText('处理时间线','Response timeline')}</strong><div class="guardian-event-timeline">${events.length?events.map(e=>`<article><strong>${escapeHTML(e.actorName||'Team member')} · ${escapeHTML(e.type||e.action||'update')}</strong><p>${escapeHTML(e.note||'')}</p><small>${escapeHTML(e.actorRole||'')} · ${escapeHTML(stamp(e.createdAt))}</small></article>`).join(''):`<p class="guardian-empty">${uiText('还没有处理记录。','No response history yet.')}</p>`}</div></section></div>`);
  }
  async function guardianSubmitIncidentAction(action){
    const alertRow=guardianSelectedIncident,isStaff=guardianSelectedIsStaff;
    if(!alertRow)return;
    const store=isStaff?staffPayrollStore:activeStoreCode,employeeId=isStaff?loggedInStaffId:null;
    const note=String(el('guardianResponseNote')?.value||'').trim();
    if(['note','resolve'].includes(action)&&note.length<2)return window.alert(uiText('请先填写至少两个字符的处理备注。','Enter a handling note of at least two characters.'));
    try{
      const call=httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianRespondIncident');
      const result=await call({storeCode:store,employeeId,alertId:alertRow.id,action,note});
      const rows=isStaff?guardianStaffAlerts:guardianOwnerAlerts;
      const latest=rows.find(a=>a.id===alertRow.id)||alertRow;
      guardianSelectedIncident=latest;
      if(action==='resolve'){
        showExtra(uiText('事件已解决','Incident resolved'),`<p>${uiText('处理结果已记录。你可以在事件记录中查看完整时间线。','The resolution has been recorded. You can review the full timeline in the incident log.')}</p>`);
      }else if(action==='request_help'){
        const response=result?.data||{};
        const message=response.helpPushQueued
          ?uiText('协助请求已记录，但推送暂时不可用。店长/前台仍可在门店守护提醒中查看。','The help request was saved, but push delivery is temporarily unavailable. The owner/reception can still see it in Guardian alerts.')
          :response.helpPushSent>0
            ?uiText('已向店长/前台发送协助请求。','A help request was sent to the owner/reception.')
            :uiText('协助请求已记录。当前没有已登记的店长/前台推送设备。','The help request was saved. No owner/reception push devices are currently registered.');
        window.alert(message);
        await guardianOpenIncident(alertRow.id,isStaff);
      }else{
        await guardianOpenIncident(alertRow.id,isStaff);
      }
    }catch(error){alert(uiText('事件操作失败：','Incident action failed: ')+(error.message||error.code||''));}
  }
  async function guardianAcknowledge(alertId,isStaff=false){
    const rows=isStaff?guardianStaffAlerts:guardianOwnerAlerts;
    if(!rows.some(a=>a.id===alertId))return;
    guardianSelectedIncident=rows.find(a=>a.id===alertId);guardianSelectedIsStaff=isStaff;
    try{
      const call=httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianRespondIncident');
      await call({storeCode:isStaff?staffPayrollStore:activeStoreCode,employeeId:isStaff?loggedInStaffId:null,alertId,action:'acknowledge'});
      if(isStaff)guardianOpenStaffAlerts();
    }catch(error){alert(uiText('确认提醒失败，请稍后重试。','Could not acknowledge this alert. Please retry.')+` ${error.message||''}`);}
  }
  async function otterGuardianHistory(){
    if(!currentUser||state.role!=='boss'||!requireMerchantPlan('premium'))return;
    try{
      const snap=await getDocsFromServer(query(guardianAlertCollection(),orderBy('createdAt','desc'),limit(50)));
      const rows=guardianSortAlerts(snap.docs.map(d=>({id:d.id,...d.data()}))).slice(0,50);
      const time=value=>{
        const date=value?.toDate?.()||new Date(Number(value)||0);
        return Number.isNaN(date.getTime())?'—':date.toLocaleString(activeLocale==='en'?'en-US':'zh-CN',{timeZone:zone()});
      };
      showExtra(uiText('Otter Guardian 事件记录','Otter Guardian incident log'),`<div class="guardian-alert-list">${rows.length?rows.map(a=>`<article class="guardian-alert ${escapeHTML(a.severity||'info')}"><div><strong>${escapeHTML(a.title||'Guardian event')}</strong><p>${escapeHTML(a.body||'')}</p><small>${escapeHTML(a.type||'')} · ${escapeHTML(a.status||'')} · ${escapeHTML(time(a.createdAt))}</small></div><button type="button" class="btn-outline btn-sm" onclick="guardianOpenIncident('${escapeHTML(a.id)}',false)">${uiText('详情','Details')}</button></article>`).join(''):`<p>${uiText('还没有事件记录。','No incidents have been recorded yet.')}</p>`}</div>`);
    }catch(error){alert(uiText('无法读取事件记录：','Could not load incident history: ')+error.message);}
  }
  let guardianConfig=null,guardianHealth=null,guardianFeedReady=false;
  function guardianPaintStatus(){
    const status=el('otterGuardianStatus'), global=el('guardianGlobal');
    const urgent=guardianOwnerAlerts.filter(a=>a.severity==='urgent'&&a.status==='open').length;
    const fresh=guardianHealth?.lastScanMs>0 && Date.now()-guardianHealth.lastScanMs<12*60000;
    const label=!guardianConfig?uiText('状态未核实','Status unverified'):!guardianConfig.enabled?uiText('未开启 / 已暂停','Off / paused'):!fresh?uiText('已配置 · 后台尚未核实','Configured · scan unverified'):!guardianFeedReady||!guardianHealth.deviceCount?uiText('巡检正常 · 通知或连接待核实','Scan healthy · alerts or devices unverified'):uiText('巡检正常 · 已登记通知设备','Scan healthy · devices registered');
    if(status)status.textContent=label;
    if(global){global.textContent='◇ '+(urgent?uiText(`${urgent} 项紧急提醒`,`${urgent} urgent alerts`):label);global.dataset.urgent=String(urgent>0);}
    const metrics=el('guardianMetrics');if(metrics)metrics.textContent=uiText(`紧急 ${urgent} · 待处理 ${guardianOwnerAlerts.length} · 登记设备 ${guardianHealth?.deviceCount??'—'}`,`Urgent ${urgent} · Active ${guardianOwnerAlerts.length} · Registered devices ${guardianHealth?.deviceCount??'—'}`);
    const stamp=el('guardianScan');if(stamp)stamp.textContent=guardianHealth?.lastScanMs?new Date(guardianHealth.lastScanMs).toLocaleString(activeLocale==='en'?'en-US':'zh-CN',{timeZone:zone()}):uiText('尚无已核实巡检','No verified scan yet');
  }
  setInterval(()=>{if(currentUser&&state.role==='boss'&&cloudEnabled)void otterGuardianRefresh();},60000);
  function guardianOpenCenter(){
    const host=el('guardianPage');if(!host||state.role!=='boss')return;
    host.innerHTML=`<div class="gc-hero"><h2>Otter Guardian · 24/7</h2><h3 id="otterGuardianStatus" role="status"></h3><p id="guardianMetrics"></p><p>${uiText('最近成功巡检：','Last successful scan: ')}<span id="guardianScan"></span></p><button class="btn-outline" onclick="guardianSafetyContacts()">${uiText('安全联系人','Safety contacts')}</button><button class="btn-outline" onclick="otterGuardianSettings()">${uiText('守护配置向导','Guardian setup wizard')}</button></div><div class="gc-grid"><section><h3>${uiText('通知与设备','Notifications & devices')}</h3><p>${uiText('登记不等于送达，请实际测试通知。','Registration does not prove delivery. Test notifications separately.')}</p><button onclick="guardianEnablePushForCurrentUser()">${uiText('登记本设备','Register this device')}</button><button class="btn-outline" onclick="guardianTestPush()">${uiText('发送测试通知','Send test notification')}</button><button class="btn-outline" onclick="guardianDisablePushForCurrentUser()">${uiText('移除本设备','Remove this device')}</button></section><section><h3>${uiText('守护范围','Monitoring coverage')}</h3><p>${uiText('预约即将开始、未分配、迟到；服务结束待结账；待核对支付。','Upcoming, unassigned and overdue appointments; checkout due; pending payment.')}</p><p>${uiText('其他监控及自动报警尚未启用。','Other monitoring and automatic emergency calls are not enabled.')}</p></section></div><section class="gc-events"><h3>${uiText('待处理事件','Active incidents')}</h3><button class="btn-outline" onclick="otterGuardianRefresh()">${uiText('刷新状态','Refresh')}</button><button class="btn-outline" onclick="otterGuardianHistory()">${uiText('事件历史','Incident log')}</button><div id="otterGuardianAlerts"></div></section>`;
    guardianPaintStatus();guardianRenderOwnerAlerts();void otterGuardianRefresh();
  }
  async function otterGuardianRefresh(){
    if(!currentUser||state.role!=='boss')return;
    const uid=currentUser.uid,store=activeStoreCode;
    try{
      const snap=await getDocFromServer(guardianSettingsRef(store));
      if(currentUser?.uid!==uid||activeStoreCode!==store)return;
      guardianConfig=snap.exists()?snap.data():{};guardianHealth=null;
      guardianPaintStatus();
      const result=await httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianHealth')({storeCode:store});
      if(currentUser?.uid!==uid||activeStoreCode!==store)return;
      guardianHealth=result.data;guardianPaintStatus();guardianRenderOwnerAlerts();
    }catch(error){if(currentUser?.uid===uid&&activeStoreCode===store){guardianHealth=null;guardianPaintStatus();}}
  }
  async function guardianSafetyContacts(){
    const uid=currentUser?.uid,store=activeStoreCode;
    if(!uid||state.role!=='boss')return;
    const call=httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianSafetyContacts');
    try{
      const {data}=await call({storeCode:store,action:'get'});
      if(currentUser?.uid!==uid||activeStoreCode!==store)return;
      showExtra(uiText('安全联系人','Safety contacts'),`<div id="gcContacts"><p>${uiText('一级通知指定联系人及店主；未指定时通知经理和前台。二、三级同时通知经理和前台。','Level 1 alerts selected contacts and owner; falls back to managers/reception. Levels 2–3 also alert managers/reception.')}</p>${data.contacts.map(p=>`<label><input type="checkbox" value="${escapeHTML(p.id)}" ${data.selectedIds.includes(p.id)?'checked':''}> ${escapeHTML(p.name)} · ${escapeHTML(p.role)}</label>`).join('')}<button id="gcContactsSave">${uiText('保存','Save')}</button></div>`);
      el('gcContactsSave').onclick=async()=>{if(currentUser?.uid!==uid||activeStoreCode!==store)return;try{await call({storeCode:store,action:'save',employeeIds:[...el('gcContacts').querySelectorAll('input:checked')].map(x=>x.value)});if(currentUser?.uid===uid&&activeStoreCode===store)closeModal('extraModal');}catch(e){alert(e.code||'Save failed');}};
    }catch(e){alert(e.code||'Unable to load contacts');}
  }
  window.guardianSafetyContacts=guardianSafetyContacts;
  function otterGuardianSettings(){
    if(!requireMerchantPlan('premium')||!canEditTimer()||state.role!=='boss')return;
    const uid=currentUser?.uid,store=activeStoreCode;
    getDocFromServer(guardianSettingsRef(store)).then(snap=>{
      if(currentUser?.uid!==uid||activeStoreCode!==store)return;
      const c=snap.exists()?snap.data():{};
      showExtra(uiText('Otter 24/7 门店守护设置','Otter 24/7 Store Guardian settings'),`<div class="guardian-settings" id="gcWizard" data-step="0"><p id="gcStepLabel" role="status"></p><section data-gc-step="0"><h3>${uiText('1. 守护范围','1. Monitoring coverage')}</h3><p>${uiText('现有监控：预约、待结账、待核对支付及员工求助。','Current coverage: appointments, checkout, pending payments and staff help.')}</p><label><input id="ogEnabled" type="checkbox" ${c.enabled===true?'checked':''}> ${uiText('启用后台全天候监控','Enable 24/7 background monitoring')}</label>
        <label>${uiText('预约提前提醒（分钟）','Appointment lead alert (minutes)')}<input id="ogLead" type="number" min="5" max="120" value="${Math.max(5,Math.min(120,Number(c.appointmentLeadMinutes)||15))}"></label>
        <label>${uiText('预约迟到宽限（分钟）','Appointment late grace (minutes)')}<input id="ogGrace" type="number" min="2" max="60" value="${Math.max(2,Math.min(60,Number(c.lateGraceMinutes)||10))}"></label>
        <label>${uiText('紧急提醒未确认后升级（分钟）','Escalate unacknowledged urgent alerts after (minutes)')}<input id="ogEscalation" type="number" min="5" max="60" value="${Math.max(5,Math.min(60,Number(c.escalationMinutes)||10))}"></label>
        </section><section data-gc-step="1" hidden><h3>${uiText('2. 通知接收角色','2. Recipient roles')}</h3><p>${uiText('店主始终接收提醒。员工求助另行通知有效经理和前台。','Owner always receives alerts. Staff help also alerts active managers and receptionists.')}</p><label><input id="ogTherapists" type="checkbox" ${c.notifyTherapists!==false?'checked':''}> ${uiText('向相关技师发送提醒','Notify relevant therapists')}</label>
        <label><input id="ogReceptionists" type="checkbox" ${c.notifyReceptionists!==false?'checked':''}> ${uiText('向前台及店长发送提醒','Notify reception and managers')}</label>
        </section><section data-gc-step="2" hidden><h3>${uiText('3. 通知连接','3. Notification connection')}</h3><label>${uiText('Firebase Web Push 公钥（VAPID）','Firebase Web Push public key (VAPID)')}<input id="ogVapid" type="text" maxlength="512" autocomplete="off" value="${escapeHTML(c.vapidKey||'')}" placeholder="${uiText('从 Firebase Console → Project Settings → Cloud Messaging 获取','Get this from Firebase Console → Project Settings → Cloud Messaging')}"></label>
        <p class="guardian-note">${uiText('VAPID 只需要公开公钥，不要填写服务账号私钥或 Firebase Admin 密钥。保存设置后，分别在店长及员工设备点击“开启设备通知”。','Only the public VAPID key is required. Never enter a service-account private key or Firebase Admin secret. After saving, each owner/staff device must opt in to notifications.')}</p>
        </section><section data-gc-step="3" hidden><h3>${uiText('4. 确认设置','4. Review settings')}</h3><p id="gcReview"></p><p>${uiText('保存后登记设备并发送测试通知。后台巡检和实际送达仍需验证。','After saving, register the device and send a test. Scan and delivery still require verification.')}</p></section><div class="guardian-actions"><button id="gcBack" type="button" onclick="guardianWizardStep(-1)">${uiText('上一步','Back')}</button><button id="gcNext" type="button" onclick="guardianWizardStep(1)">${uiText('继续','Next')}</button><button id="gcSave" hidden type="button" class="btn-primary" onclick="otterGuardianSaveSettings()">${uiText('保存守护设置','Save Guardian settings')}</button></div>
      </div>`);el('gcWizard').dataset.uid=uid;el('gcWizard').dataset.store=store;guardianWizardStep(0);
    }).catch(error=>alert(uiText('无法读取守护设置：','Could not load Guardian settings: ')+error.message));
  }
  function guardianWizardStep(delta){
    const host=el('gcWizard');if(!host)return;
    const step=Math.max(0,Math.min(3,Number(host.dataset.step||0)+delta));host.dataset.step=String(step);
    host.querySelectorAll('[data-gc-step]').forEach(x=>x.hidden=Number(x.dataset.gcStep)!==step);
    el('gcStepLabel').textContent=`${step+1} / 4`;el('gcBack').hidden=step===0;el('gcNext').hidden=step===3;el('gcSave').hidden=step!==3;
    el('gcReview').textContent=uiText('后台守护：','Background monitoring: ')+(el('ogEnabled').checked?uiText('开启','Enabled'):uiText('暂停','Paused'))+' · '+uiText('相关技师：','Relevant therapists: ')+(el('ogTherapists').checked?'✓':'—')+' · '+uiText('经理与前台：','Managers & reception: ')+(el('ogReceptionists').checked?'✓':'—');
  }
  async function guardianTestPush(){
    if(!currentUser||state.role!=='boss'||!guardianDeviceToken)return alert(uiText('请先在本次登录中登记本设备。','Register this device during this session first.'));
    try{await httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianTestPush')({storeCode:activeStoreCode,token:guardianDeviceToken});alert(uiText('FCM 已接受测试通知。请确认设备实际收到；若页面在前台，请切到后台后重试。','FCM accepted the test. Verify actual receipt; if foregrounded, retry with the page in background.'));}catch(e){alert(uiText('测试通知失败：','Test notification failed: ')+(e.code||'unknown'));}
  }
  async function otterGuardianSaveSettings(){
    if(!requireMerchantPlan('premium')||!canEditTimer()||state.role!=='boss')return;
    if(el('gcWizard')?.dataset.uid!==currentUser?.uid||el('gcWizard')?.dataset.store!==activeStoreCode)return;
    const lead=Number(el('ogLead')?.value),grace=Number(el('ogGrace')?.value),escalation=Number(el('ogEscalation')?.value),vapid=String(el('ogVapid')?.value||'').trim();
    if(!Number.isInteger(lead)||lead<5||lead>120||!Number.isInteger(grace)||grace<2||grace>60||!Number.isInteger(escalation)||escalation<5||escalation>60)return alert(uiText('请检查提醒分钟数。','Check the alert minute values.'));
    if(vapid&&(!/^[A-Za-z0-9_-]{80,512}$/.test(vapid)))return alert(uiText('VAPID 公钥格式不正确。','The VAPID public key format is invalid.'));
    try{
      await setDoc(guardianSettingsRef(),{
        enabled:!!el('ogEnabled')?.checked,appointmentLeadMinutes:lead,lateGraceMinutes:grace,escalationMinutes:escalation,
        notifyTherapists:!!el('ogTherapists')?.checked,notifyReceptionists:!!el('ogReceptionists')?.checked,
        vapidKey:vapid,updatedAt:serverTimestamp()
      },{merge:true});
      closeModal('extraModal');await otterGuardianRefresh();
      alert(uiText('守护设置已保存。后台会在下一轮定时检查时生效。','Guardian settings saved. The next scheduled scan will apply them.'));
    }catch(error){alert(uiText('保存失败：','Save failed: ')+error.message);}
  }
  async function guardianEnablePushForCurrentUser(){
    const isStaff=state.role!=='boss';
    const store=isStaff?staffPayrollStore:activeStoreCode;
    const employeeId=isStaff?loggedInStaffId:null;
    if(!currentUser||!store)return alert(uiText('请先登录门店账号。','Sign in to the store first.'));
    try{
      const cfgSnap=await getDocFromServer(guardianSettingsRef(store));
      const cfg=cfgSnap.exists()?cfgSnap.data():{};
      if(!cfg.enabled||!cfg.vapidKey)throw Error(uiText('请店长先启用 Otter Guardian 并保存 VAPID 公钥。','Ask the owner to enable Guardian and save the VAPID public key first.'));
      if(!('Notification' in window)||!('serviceWorker' in navigator))throw Error(uiText('当前浏览器不支持网页推送通知。','This browser does not support web push notifications.'));
      const permission=await Notification.requestPermission();
      if(permission!=='granted')throw Error(uiText('你没有允许浏览器发送通知。','Browser notification permission was not granted.'));
      const messagingModule=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js');
      if(!await messagingModule.isSupported())throw Error(uiText('当前浏览器或设备不支持 Firebase Web Push。','Firebase Web Push is not supported on this browser/device.'));
      const registration=await navigator.serviceWorker.register('./firebase-messaging-sw.js');
      const messaging=messagingModule.getMessaging();
      const token=await messagingModule.getToken(messaging,{vapidKey:cfg.vapidKey,serviceWorkerRegistration:registration});
      if(!token)throw Error('FCM token unavailable');
      const call=httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianRegisterDevice');
      await call({storeCode:store,employeeId,token,platform:/iPhone|iPad|iPod/.test(navigator.userAgent)?'ios-web':'web'});
      guardianDeviceToken=token;
      alert(uiText('本设备已成功登记 Otter 守护通知。','This device is now registered for Otter Guardian notifications.'));
    }catch(error){alert(uiText('开启通知失败：','Could not enable notifications: ')+(error.message||error.code||''));}
  }
  async function guardianDisablePushForCurrentUser(){
    const isStaff=state.role!=='boss',store=isStaff?staffPayrollStore:activeStoreCode,employeeId=isStaff?loggedInStaffId:null;
    if(!currentUser||!store)return;
    try{
      const cfgSnap=await getDocFromServer(guardianSettingsRef(store)),cfg=cfgSnap.exists()?cfgSnap.data():{};
      const messagingModule=await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging.js');
      const messaging=messagingModule.getMessaging();
      if(!('serviceWorker' in navigator))throw Error(uiText('当前浏览器不支持 Service Worker。','This browser does not support Service Workers.'));
      const registration=await navigator.serviceWorker.getRegistration(new URL('./',location.href).href)||await navigator.serviceWorker.register('./firebase-messaging-sw.js');
      const token=guardianDeviceToken||await messagingModule.getToken(messaging,{vapidKey:cfg.vapidKey,serviceWorkerRegistration:registration});
      if(token){
        const call=httpsCallable(getFunctions(undefined,'us-central1'),'otterGuardianRemoveDevice');
        await call({storeCode:store,employeeId,token});
        await messagingModule.deleteToken(messaging);
      }
      guardianDeviceToken=null;
      alert(uiText('本设备已停止接收 Otter 守护通知。','This device has been unsubscribed from Otter Guardian notifications.'));
    }catch(error){alert(uiText('关闭通知失败：','Could not disable notifications: ')+(error.message||error.code||''));}
  }
  function guardianStopAll(){
    guardianOwnerStop?.();guardianOwnerStop=null;
    guardianStaffStop?.();guardianStaffStop=null;
    guardianOwnerAlerts=[];guardianStaffAlerts=[];guardianSelectedIncident=null;guardianSelectedIsStaff=false;
    guardianConfig=null;guardianHealth=null;guardianFeedReady=false;guardianDeviceToken=null;
    el('staffGuardianButton')?.remove();el('staffGuardianHelp')?.remove();
    if(el('guardianPage'))el('guardianPage').innerHTML='';guardianPaintStatus();
  }
  Object.assign(window,{guardianOpenSafetyCenter,guardianSafetyDrill,guardianWizardStep,guardianTestPush,guardianSendHelp,guardianStaffHelp,otterGuardianSettings,otterGuardianSaveSettings,otterGuardianRefresh,otterGuardianHistory,guardianEnablePushForCurrentUser,guardianDisablePushForCurrentUser,guardianAcknowledge,guardianOpenStaffAlerts,guardianOpenIncident,guardianSubmitIncidentAction});

  function otterTimerAppointments(date){
    const nextDateObj=new Date(date+'T12:00:00Z');nextDateObj.setUTCDate(nextDateObj.getUTCDate()+1);
    const nextDate=`${nextDateObj.getUTCFullYear()}-${String(nextDateObj.getUTCMonth()+1).padStart(2,'0')}-${String(nextDateObj.getUTCDate()).padStart(2,'0')}`;
    const dayStart=resEpoch(date,'00:00'),dayEnd=resEpoch(nextDate,'00:00');
    const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone(),hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    return (state.timers||[]).filter(t=>Number(t.startTime)<dayEnd&&Number(t.endTime)>dayStart).map(t=>{
      const start=Math.max(Number(t.startTime),dayStart),end=Math.min(Number(t.endTime),dayEnd);
      return {id:'otter-live-'+t.id,date,time:fmt.format(start),
        duration:Math.max(15,Math.ceil((end-start)/60000)),serviceId:t.serviceId||'',
        staffId:t.staffId||'',staffName:t.staffName||'',status:'已预约',clientCount:1};
    });
  }
  function otterFindGroupSlots({date,count=1,service,duration,from,to,limit=6}){
    const selected=service||state.services.filter(s=>resRule(s)).sort((a,b)=>Math.abs((Number(a.duration)||60)-(duration||60))-Math.abs((Number(b.duration)||60)-(duration||60)))[0];
    if(!selected||!resRule(selected))return {error:uiText('没有找到已配置房间/设备规则的服务项目，暂时无法判断多人预约可行性。','No service with a configured room/equipment rule was found, so group availability cannot be verified.')};
    const mins=Math.max(15,Number(duration)||Number(selected.duration)||60),hours=apHours();
    const first=Math.max(apMin(hours.start),Number(from??apMin(hours.start)));
    const last=Math.min(apMin(hours.end)-mins,Number(to??apMin(hours.end))-mins);
    if(first>last)return {service:selected,duration:mins,slots:[]};
    const appointments=(state.appointments||[]).filter(a=>a.date===date&&apActive(a)&&!['已开钟','已完成','已取消','completed','cancelled'].includes(a.status));
    const busy=appointments.map(a=>({...a,status:'已预约'})).concat(otterTimerAppointments(date)),staff=v4Staff(date),slots=[],occupancy=resExisting();
    for(let minute=Math.ceil(first/15)*15;minute<=last;minute+=15){
      const time=apTime(minute),start=resEpoch(date,time),end=start+mins*60000;
      const candidate={id:'__otter_group_probe__',date,time,serviceId:selected.id,duration:mins,clientCount:count,status:'已预约',staffId:''};
      if(v4Capacity(candidate,busy,staff))continue;
      const resource=resAllocate({serviceId:selected.id,start,end,count,group:'__otter_group_probe__'});
      if(resource.error||(occupancy.unknown||[]).some(x=>resOverlap(x,{start,end})))continue;
      slots.push(time);if(slots.length>=limit)break;
    }
    return {service:selected,duration:mins,slots};
  }
  function otterGroupBookingAnswer(question){
    const q=String(question||'').trim().toLowerCase();
    const asks=/(安排|预约|预订|订位|接待|能不能接|可不可以接|能否接|能做|做得了|排得开|容纳|book|booking|schedule|fit in|fit .*people|can you fit|accommodate)/i.test(q);
    const countMatch=q.match(/(\d{1,2})\s*(?:个?(?:人|客人|客户)|位|名|guests?|people|persons?|clients?)/i)||q.match(/(?:四|三|二|两|五|六|七|八|九|十)(?:个人|位|人|名|个客人|个客户|客人|客户)/)||q.match(/\b(two|three|four|five|six|seven|eight|nine|ten)\s+(?:people|guests|persons|clients)\b/i);
    if(!asks||!countMatch)return null;
    const chinese={'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
    const raw=countMatch[1]||countMatch[0].match(/^[二两三四五六七八九十]/)?.[0]||countMatch[0].split(/\s+/)[0].toLowerCase(),count=Number(raw)||chinese[raw]||0;
    if(count<2||count>30)return null;
    const date=/(明天|tomorrow)/i.test(q)?otterDateOffset(1):todayStr();
    let from=apMin(apHours().start),to=apMin(apHours().end);
    if(/下午|afternoon/i.test(q)){from=Math.max(from,13*60);to=Math.min(to,17*60);}
    else if(/上午|早上|morning/i.test(q)){from=Math.max(from,9*60);to=Math.min(to,12*60);}
    else if(/晚上|傍晚|evening/i.test(q)){from=Math.max(from,17*60);to=apMin(apHours().end);}
    const duration=Number(q.match(/(\d{2,3})\s*(?:分钟|min|minutes?)/i)?.[1])||0;
    const service=state.services.find(s=>s.name&&q.includes(String(s.name).toLowerCase()));
    const result=otterFindGroupSlots({date,count,service,duration,from,to,limit:6});
    if(result.error)return {text:result.error};
    if(!result.slots.length)return {text:uiText(`${date} ${count}人预约「${result.service.name}」（${result.duration}分钟）没有找到可行时段。我已检查技师排班、现有预约、正在进行的服务和房间设备。可以尝试改时间、减少人数或选择其他项目。`,`No feasible simultaneous opening was found for ${count} guests booking ${result.service.name} (${result.duration} min) on ${date}. Therapist shifts, existing bookings, active services and room/equipment were checked. Try another time, fewer guests, or a different service.`)};
    return {text:uiText(`${date} ${count}人预约「${result.service.name}」（每位${result.duration}分钟）有可行时间：${result.slots.join('、')}。首选 ${result.slots[0]}。我可以打开一份预填多人预约草稿；不会直接保存，提交时仍会重新检查冲突。`,`I found openings on ${date} for ${count} guests booking ${result.service.name} (${result.duration} min each): ${result.slots.join(', ')}. Preferred time: ${result.slots[0]}. I can open a prefilled group-booking draft. Nothing is saved automatically; conflicts are checked again on submission.`),action:{type:'booking-draft',date,count,time:result.slots[0],serviceId:result.service.id,duration:result.duration}};
  }
  function otterDailyBriefing(){
    const now=Date.now(),today=todayStr(),minute=apMin(storeHour()),tomorrow=otterDateOffset(1);
    const rows=(state.appointments||[]).filter(a=>a.date===today&&apActive(a)&&!['已取消','已完成','cancelled','completed'].includes(a.status));
    const due=rows.filter(a=>a.time&&apMin(a.time)<minute&&a.status!=='已开钟');
    const unassigned=rows.filter(a=>a.time&&apMin(a.time)>=minute&&a.status!=='已开钟'&&apGenderSlots(a).some(slot=>!slot.staffId));
    const overdue=(state.timers||[]).filter(t=>Number(t.endTime)<=now&&!t.earlyEndedAt);
    const checkoutDue=(state.timers||[]).filter(t=>Number(t.endTime)<=now||t.earlyEndedAt);
    const pending=(state.paymentPending?.cart||[]).length,tomorrowOff=otterTomorrowOffStaff().staff,rooms=otterRoomAvailability();
    const todayData=otterTodayData(),yesterday=otterPreviousRevenue(),diff=todayData.revenue-yesterday.revenue;
    const alerts=[],recommendations=[];
    if(due.length)alerts.push({level:'urgent',title:uiText(`${due.length}个预约已过开始时间但尚未开钟`,`${due.length} booking(s) are past start time and not started`),detail:due.slice(0,3).map(a=>`${a.time} ${a.custName||a.clientName||'客户'}`).join('、'),action:'appointments'});
    if(checkoutDue.length)alerts.push({level:'urgent',title:uiText(`${checkoutDue.length}项服务已结束或到点，待结账`,`${checkoutDue.length} completed or expired service(s) are awaiting checkout`),detail:checkoutDue.slice(0,3).map(t=>`${t.staffName||'技师'} · ${t.serviceName||'服务'}${Number(t.endTime)<=now&&!t.earlyEndedAt?' · '+Math.max(1,Math.floor((now-t.endTime)/60000))+'分钟超时':''}`).join('、'),action:'dispatch'});
    if(pending)alerts.push({level:'urgent',title:uiText(`${pending}笔支付仍在处理中`,`${pending} payment(s) are pending`),detail:uiText('请核对支付状态，避免重复收款。','Reconcile payment status before retrying to avoid duplicate charges.'),action:'dispatch'});
    if(unassigned.length)alerts.push({level:'warning',title:uiText(`${unassigned.length}个未来预约仍有顾客未分配技师`,`${unassigned.length} upcoming booking(s) have guests without assigned therapists`),detail:unassigned.slice(0,3).map(a=>`${a.time} ${a.custName||a.clientName||'客户'}`).join('、'),action:'appointments'});
    if(tomorrowOff.length)recommendations.push({level:'info',title:uiText(`明天有 ${tomorrowOff.length} 位技师休息或请假`,` ${tomorrowOff.length} therapist(s) are off tomorrow`),detail:tomorrowOff.slice(0,4).map(x=>x.name).join('、'),action:'appointments'});
    if(rooms.availableUnits>0&&rows.length<Math.max(1,v4Staff(today).length*2))recommendations.push({level:'info',title:uiText(`目前有 ${rooms.availableUnits} 个设备位置可用`,` ${rooms.availableUnits} equipment unit(s) currently available`),detail:uiText('可以查看今天的空档，评估是否还能接待预约。','Review today’s openings to see whether the store can accept more bookings.'),action:'availability'});
    if(yesterday.revenue>0&&diff<0)recommendations.push({level:'warning',title:uiText('今日记录营收低于昨天','Recorded revenue is below yesterday'),detail:uiText(`目前相差 ${otterMoney(Math.abs(diff))}。可检查剩余预约和空闲时段。`,`Currently behind by ${otterMoney(Math.abs(diff))}. Review remaining bookings and open slots.`),action:'revenue'});
    if(!alerts.length&&!recommendations.length)recommendations.push({level:'success',title:uiText('目前没有发现需要立即处理的明显异常','No immediate operational issues detected'),detail:uiText('继续关注预约到店、服务结束和结账状态。','Continue monitoring arrivals, service completion and checkout.'),action:'appointments'});
    return {date:today,alerts,recommendations,counts:{bookings:rows.length,overdue:overdue.length,checkoutDue:checkoutDue.length,pending,unassigned:unassigned.length,offTomorrow:tomorrowOff.length},revenue:{today:todayData.revenue,yesterday:yesterday.revenue,diff},rooms};
  }
  function otterRenderBriefing(){
    const host=el('otterBriefing');if(!host)return;
    const b=otterDailyBriefing(),e=escapeHTML;
    const renderItem=x=>`<div class="otter-brief-item ${e(x.level)}"><div><strong>${e(x.title)}</strong><small>${e(x.detail||'')}</small></div><button type="button" class="btn-outline btn-sm" onclick="otterRunSuggestion('${e(x.action)}')">${e(x.action==='appointments'?uiText('查看预约','View bookings'):x.action==='dispatch'?uiText('查看排工','View dispatch'):x.action==='revenue'?uiText('查看经营数据','View insights'):uiText('查看空档','Check openings'))}</button></div>`;
    host.innerHTML=`<div class="otter-brief-head"><div><strong>${e(uiText('今日经营简报','Today’s operations briefing'))}</strong><small>${e(b.date)} · ${e(uiText(`预约 ${b.counts.bookings} · 异常 ${b.alerts.length}`,`${b.counts.bookings} bookings · ${b.alerts.length} alerts`))}</small></div><button type="button" class="btn-outline btn-sm" onclick="otterRenderBriefing()">↻ ${e(uiText('刷新','Refresh'))}</button></div>${b.alerts.length?`<div class="otter-brief-section"><strong>${e(uiText('需要关注','Needs attention'))}</strong>${b.alerts.map(renderItem).join('')}</div>`:''}<div class="otter-brief-section"><strong>${e(uiText('经营建议','Recommendations'))}</strong>${b.recommendations.map(renderItem).join('')}</div><div class="otter-brief-foot">${e(uiText(`今日营收 ${otterMoney(b.revenue.today)} · 昨日 ${otterMoney(b.revenue.yesterday)} · 可用设备 ${b.rooms.availableUnits??'待核对'}`,`Revenue today ${otterMoney(b.revenue.today)} · Yesterday ${otterMoney(b.revenue.yesterday)} · Available equipment ${b.rooms.availableUnits??'check needed'}`))}</div>`;
  }
  function otterRunSuggestion(action){
    if(action==='availability'){otterAsk('今天还有哪些空闲时段？');return;}
    closeModal('extraModal');
    if(action==='appointments'){openAppointmentModal('day');return;}
    if(action==='dispatch'){showDispatchBoard();return;}
    if(action==='revenue'){aiManagerOpen(7);return;}
  }
  function otterConfirmBookingDraft(index){
    const message=otterMessages[index],draft=message?.action;
    if(!draft||draft.type!=='booking-draft')return;
    const latest=otterFindGroupSlots({date:draft.date,count:draft.count,service:state.services.find(s=>s.id===draft.serviceId),duration:draft.duration,from:apMin(draft.time),to:apMin(draft.time),limit:1});
    if(latest.error||!latest.slots.includes(draft.time)){
      alert(uiText('这个时间可能刚刚被其他预约占用。请重新询问 Otter 获取最新空档。','That slot may have just been taken. Ask Otter to check availability again.'));
      message.action=null;otterRender();return;
    }
    if(!confirm(uiText(`确认打开 ${draft.date} ${draft.time} 的 ${draft.count} 人预约草稿？不会自动保存。`,`Open a ${draft.count}-guest booking draft for ${draft.date} at ${draft.time}? It will not be saved automatically.`)))return;
    closeModal('extraModal');openAppointmentModal('day');apDate=draft.date;apView='day';renderAppointments();apEdit(null,draft.time,'');
    el('aeDate').value=draft.date;el('aeTime').value=draft.time;
    setAppointmentMode(true);setAppointmentGuestCount(draft.count);
    for(const card of el('aeStaffRows').querySelectorAll('.ap-guest-card')){
      const select=card.querySelector('[data-field=service]');select.value=draft.serviceId;changeAppointmentGuestService(select);
    }
    apRefreshStaffOptions();message.action=null;
    message.text+='\n'+uiText('已打开预约草稿。请检查每位顾客的服务、技师和房间安排，再手动点击保存。','Booking draft opened. Review each guest’s service, therapist and room, then save manually.');
    otterRender();
  }
  Object.assign(window,{otterRunSuggestion,otterConfirmBookingDraft});

  function otterRender(){
    const host=el('otterMessages');if(!host)return;
    host.innerHTML=otterMessages.map((m,index)=>`<div class="otter-message ${m.role}"><span>${m.role==='assistant'?'🦦':'You'}</span><p>${escapeHTML(m.text).replace(/\n/g,'<br>')}</p>${m.action?.type==='booking-draft'?`<button type="button" class="btn-primary btn-sm" onclick="otterConfirmBookingDraft(${index})">${escapeHTML(uiText('确认并打开预约草稿','Confirm & open booking draft'))}</button>`:''}</div>`).join('');
    host.scrollTop=host.scrollHeight;
  }
  function otterBuildContext(){
    const d=otterTodayData(),topService=otterRank(d.services),topTherapist=otterRank(d.staff),roomData=otterRoomAvailability();
    const month=d.d.slice(0,7),monthOrders=(state.orders||[]).filter(o=>String(o.date||'').startsWith(month));
    const monthFees=(state.serviceFees||[]).filter(f=>String(f.date||'').startsWith(month));
    const a7=aiManagerAggregate(7),a30=aiManagerAggregate(30);
    return {
      date:d.d,revenue:d.revenue,orders:d.orders.length,activeTimers:d.active.length,appointments:d.todayAppts.length,
      topService:topService?.[0]||'',topServiceRevenue:topService?.[1]||0,
      topTherapist:topTherapist?.[0]||'',topTherapistRevenue:topTherapist?.[1]||0,
      monthRevenue:computeRevenueBreakdown(monthOrders,monthFees).countedTotal,monthOrders:monthOrders.length,
      last7Revenue:a7.revenue,last7Orders:a7.orders.length,last30Revenue:a30.revenue,last30Orders:a30.orders.length,last30Tips:a30.tips,
      customerProfiles:(state.members||[]).length,
      storeTimeZone:zone(),
      tomorrowOffStaff:otterTomorrowOffStaff().staff.length,
      configuredRooms:otterRoomAvailability().total,
      availableRooms:roomData.available??0,
      availableResourceUnits:roomData.availableUnits??0,
      roomsAvailabilityKnown:roomData.available===null?0:1,
      overdueTimers:(state.timers||[]).filter(t=>Number(t.endTime)<=Date.now()&&!t.earlyEndedAt).length,
      pendingCheckoutTimers:(state.timers||[]).filter(t=>Number(t.endTime)<=Date.now()||t.earlyEndedAt).length,
      unassignedDueAppointments:(state.appointments||[]).filter(a=>a.date===todayStr()&&apActive(a)&&a.status!=='已开钟'&&a.time&&apMin(a.time)<apMin(storeHour())&&apGenderSlots(a).some(slot=>!slot.staffId)).length,
      yesterdayRevenue:otterPreviousRevenue().revenue
    };
  }
  async function otterAsk(value){
    const input=el('otterQuestion'),q=String(value??input?.value??'').trim();if(!q)return;
    if(q.length>500)return alert(uiText('问题最多500个字符。','Questions are limited to 500 characters.'));
    if(!currentUser?.uid||currentUser.uid!==ADMIN_UID)return;
    const session=sessionVersion, messages=otterMessages;
    const stillCurrent=()=>session===sessionVersion&&messages===otterMessages;
    otterMessages.push({role:'user',text:q});
    const answerIndex=otterMessages.push({role:'assistant',text:uiText('小水獭正在思考…','Otter is thinking…')})-1;
    if(input)input.value='';
    otterRender();
    try{
      if(!currentUser?.uid||currentUser.uid!==ADMIN_UID)throw new Error('owner-auth-required');
      // A clock query is deterministic and must work even if the generative AI provider is unavailable.
      // Use the store timezone already resolved by zone(), never the device timezone.
      const groupBookingAnswer=otterGroupBookingAnswer(q);
      if(groupBookingAnswer){
        otterMessages[answerIndex]={role:'assistant',text:groupBookingAnswer.text,action:groupBookingAnswer.action||null};
        otterRender();
        return;
      }
      const operationsAnswer=otterOperationsAnswer(q);
      if(operationsAnswer){
        otterMessages[answerIndex]={role:'assistant',text:operationsAnswer};
        otterRender();
        return;
      }
      const storeTimeAnswer=otterTimeIntentAnswer(q);
      if(storeTimeAnswer){
        otterMessages[answerIndex]={role:'assistant',text:storeTimeAnswer};
        otterRender();
        return;
      }
      if(isOtterStoreTimeQuestion(q)){
        otterMessages[answerIndex]={role:'assistant',text:otterStoreTimeAnswer()};
        otterRender();
        return;
      }
      const ask=httpsCallable(getFunctions(undefined,'us-central1'),'otterChat');
      const result=await ask({question:q,context:otterBuildContext()});
      if(!stillCurrent())return;
      otterMessages[answerIndex]={role:'assistant',text:String(result.data?.answer||otterAnswer(q))};
    }catch(error){
      if(!stillCurrent())return;
      const local=otterAnswer(q);
      const code=String(error?.code||error?.message||'');
      const setup=/not-found|unavailable|failed-precondition|otterChat|owner-auth-required/i.test(code);
      otterMessages[answerIndex]={role:'assistant',text:setup
        ?local+'\n\n'+uiText('当前安全 AI 后端尚未完成配置或部署，以上为本地基础查询结果。','The secure AI backend is not configured or deployed yet. The answer above is from local basic query rules.')
        :local+'\n\n'+uiText('暂时无法连接生成式 AI，已切换为本地基础查询。','Could not reach generative AI; switched to local basic lookup.')};
    }
    otterRender();
  }
  function otterOpen(){
    if(!requireMerchantPlan('premium'))return;
    if(!canEditTimer())return;
    showExtra(uiText('Otter AI 智能助手','Otter AI Assistant'),`<div class="otter-shell">
      <div class="otter-welcome"><div class="otter-mascot"><img src="./assets/otter-mascot.png" alt="SpaTally Otter AI"/></div><div><h3>${uiText('你好，我是 SpaTally 小水獭','Hi, I’m SpaTally Otter')}</h3><p>${uiText('我可以帮你查询门店数据和找到常用功能。','I can help you query store data and open common tools.')}</p></div></div>
      <div class="otter-mode">${uiText('主动经营助手 · 操作前需要店长确认','Proactive operations assistant · Owner confirmation required for actions')}</div>
      <div id="otterBriefing" class="otter-briefing"></div>
      <div class="otter-messages" id="otterMessages" aria-live="polite"></div>
      <div class="otter-suggestions">
        <button type="button" onclick="otterAsk('今天营收多少？')">${uiText('今天营收？','Today’s revenue?')}</button>
        <button type="button" onclick="otterAsk('现在谁在上钟？')">${uiText('谁在上钟？','Who is working?')}</button>
        <button type="button" onclick="otterAsk('今天有多少预约？')">${uiText('今日预约','Today’s bookings')}</button>
        <button type="button" onclick="otterAsk('哪个项目收入最高？')">${uiText('热门项目','Top service')}</button>
        <button type="button" onclick="otterAsk('帮我看看明天下午能不能安排四个人？')">${uiText('多人预约分析','Group booking check')}</button>
      </div>
      <div class="otter-composer"><input id="otterQuestion" type="text" maxlength="300" placeholder="${uiText('问问你的门店……','Ask about your store…')}" onkeydown="if(event.key==='Enter')otterAsk()"><button type="button" onclick="otterAsk()" class="btn-primary">${uiText('发送','Send')}</button><button type="button" onclick="otterStartVoice()" class="btn-outline" title="${uiText('语音输入','Voice input')}">🎙️</button></div>
      <div class="otter-shortcuts"><button type="button" onclick="openAppointmentModal()">${uiText('打开预约','Appointments')}</button><button type="button" onclick="showDispatchBoard()">${uiText('实时排工','Dispatch')}</button><button type="button" onclick="openCustomerCenter()">${uiText('客户中心','Customers')}</button><button type="button" onclick="aiManagerOpen(7)">${uiText('经营分析','Insights')}</button></div>
      <p class="otter-disclaimer">${uiText('Otter 会根据当前已同步的门店数据主动提醒并提出建议。预约草稿需店长确认后打开，最终保存仍由店长手动完成；不会自动收款、取消或修改记录。','Otter reviews the currently synced store data and surfaces alerts and recommendations. Booking drafts require owner confirmation to open and must still be saved manually. Otter never charges, cancels or edits records automatically.')}</p>
    </div>`);
    if(!otterMessages.length)otterMessages=[{role:'assistant',text:uiText('你好！我已经检查了当前门店状态。先看看上方的经营简报，也可以直接用日常语言问我。','Hello! I’ve checked the current store snapshot. Review the operations briefing above, or ask me anything in everyday language.')}];
    otterRender();
    otterRenderBriefing();
  }
  function otterStartVoice(){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR)return alert(uiText('当前浏览器不支持语音识别，请使用 Chrome 或支持语音输入的浏览器。','Speech recognition is not supported in this browser. Try Chrome or another supported browser.'));
    try{
      otterRecognition=new SR();otterRecognition.lang=activeLocale==='en'?'en-US':'zh-CN';otterRecognition.interimResults=false;otterRecognition.maxAlternatives=1;
      otterRecognition.onresult=e=>{const text=e.results?.[0]?.[0]?.transcript||'';const input=el('otterQuestion');if(input){input.value=text;otterAsk(text);}};
      otterRecognition.onerror=()=>alert(uiText('语音识别未完成，请检查麦克风权限后重试。','Voice recognition failed. Check microphone permissions and try again.'));
      otterRecognition.start();
    }catch(e){alert(uiText('无法启动语音输入。','Could not start voice input.'));}
  }
  Object.assign(window,{otterOpen,otterAsk,otterStartVoice});

  function initOtterFloatingLauncher(){
    const button=document.getElementById('otterFloatingLauncher');if(!button||button.dataset.ready==='1')return;
    button.dataset.ready='1';
    let startX=0,startY=0,startLeft=0,startTop=0,moved=false,suppressClick=false;
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    try{
      const saved=JSON.parse(localStorage.getItem('spatally_otter_launcher_position')||'null');
      if(saved&&Number.isFinite(saved.left)&&Number.isFinite(saved.top)){
        button.style.left=clamp(saved.left,8,Math.max(8,innerWidth-button.offsetWidth-8))+'px';
        button.style.top=clamp(saved.top,8,Math.max(8,innerHeight-button.offsetHeight-8))+'px';
        button.style.right='auto';button.style.bottom='auto';
      }
    }catch(_){}
    button.addEventListener('pointerdown',e=>{
      if(e.button!==undefined&&e.button!==0)return;
      moved=false;suppressClick=false;
      const r=button.getBoundingClientRect();startX=e.clientX;startY=e.clientY;startLeft=r.left;startTop=r.top;
      button.classList.add('dragging');
      try{button.setPointerCapture(e.pointerId);}catch(_){}
    });
    button.addEventListener('pointermove',e=>{
      if(!button.classList.contains('dragging'))return;
      const dx=e.clientX-startX,dy=e.clientY-startY;
      if(Math.abs(dx)>4||Math.abs(dy)>4)moved=true;
      if(!moved)return;
      const left=clamp(startLeft+dx,8,Math.max(8,innerWidth-button.offsetWidth-8));
      const top=clamp(startTop+dy,8,Math.max(8,innerHeight-button.offsetHeight-8));
      button.style.left=left+'px';button.style.top=top+'px';button.style.right='auto';button.style.bottom='auto';
    });
    const finish=()=>{
      if(!button.classList.contains('dragging'))return;
      button.classList.remove('dragging');
      if(moved){
        suppressClick=true;
        try{localStorage.setItem('spatally_otter_launcher_position',JSON.stringify({left:button.getBoundingClientRect().left,top:button.getBoundingClientRect().top}));}catch(_){}
      }
    };
    button.addEventListener('pointerup',finish);
    button.addEventListener('pointercancel',finish);
    button.addEventListener('click',e=>{
      if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false;return;}
      otterOpen();
    });
    window.addEventListener('resize',()=>{
      const r=button.getBoundingClientRect();
      if(button.style.left){
        button.style.left=clamp(r.left,8,Math.max(8,innerWidth-r.width-8))+'px';
        button.style.top=clamp(r.top,8,Math.max(8,innerHeight-r.height-8))+'px';
      }
    });
  }


  function showExtra(title,html){closeBookingVoice();if(el('extraBody').contains(el('employeePanel')))parkManagementPanels();el('extraTitle').textContent=title;el('extraBody').innerHTML=html;el('extraModal').classList.add('open');}
  function quickStart(id){
    if(v4Arrival){v4Group(id);return;}
    if(!state.employees.some(e=>e.id===id))return;
    returnToOverviewAfterStart = el('appContainer').dataset.page === 'overview';
    groupDraft=null;pendingGroupStart=null;renderGroupEntry();pendingResourceStart=null;state.selectedStaffId=id;state.filterStaffId=id;renderAll();goWorkflowPanel('orderEntryPanel');
  }
  function dispatchCheckout(id){const due=state.timers.filter(t=>t.staffId===id&&t.endTime<=Date.now());if(due.length){checkoutCart=due.map(buildCartItemFromTimer);showCheckoutModal();}}
  window.dispatchCheckout=dispatchCheckout;
  async function quickStartService(sid,id){const n=state.timers.length;await startServiceTimer(sid,id);if(state.timers.length>n||pendingResourceStart?.serviceId===sid&&pendingResourceStart?.staffId===id)closeModal('extraModal');}

  function refreshMemberExtras(){el('pointsEnabled').checked=state.memberCfg.pointsEnabled!==false;el('pointsRate').value=state.memberCfg.pointsRate||100;const select=el('memTier'),old=select.value;select.querySelectorAll('[data-custom]').forEach(x=>x.remove());for(const t of state.memberCfg.extraTiers||[]){const o=new Option(t.name,t.id);o.dataset.custom='1';select.add(o);}if([...select.options].some(o=>o.value===old))select.value=old;const t=state.contractTemplate;el('contractSign').innerHTML=t?`<details><summary>${uiText("会员合同与签名（选填）","Membership agreement and signature (optional)")} · ${escapeHTML(t.name)}</summary><pre style="white-space:pre-wrap;max-height:240px;overflow:auto">${t.format==='pdf'?'':escapeHTML(t.text)}</pre>${t.format==='pdf'?`<button id="contractPreview" onclick="previewContract()"><span data-ui-key=73>打开 PDF</span></button><div id="pdfPreviewArea"></div>`:''}<label><input id="contractAgree" type="checkbox">${uiText("我已阅读并同意合同，接受电子签名","I have read and agree to the contract and consent to electronic signing")}</label><input id="contractSignature" placeholder="会员本人输入完整姓名"><p>${uiText("如需保存签署版，请完成合同预览（PDF）、勾选同意，并填写姓名及手写签名。","To save a signed copy, open the PDF if applicable, confirm consent, enter your name, and sign below.")}</p><canvas id="signaturePad" width="420" height="140"></canvas><button onclick="clearSignature()">${uiText("清除重签","Clear signature")}</button></details>`:'本店尚未设置合同';setupSignature();}
  function editTier(){const list=state.memberCfg.extraTiers??=[];const key=prompt(uiText("输入新增等级名称，或输入现有等级名称进行修改：","Enter a new tier name or an existing tier name to edit:")+'\n'+list.map(t=>t.name).join(' / '));if(!key?.trim())return;const old=list.find(t=>t.name===key.trim());const f=prompt('年费 ($)',old?.fee??99),d=prompt('优惠百分比 (0–100)',old?.discount??10);if(f===null||d===null||!validMemberDiscount(d,'percent')||!validMemberDiscount(f,'fixed'))return alert(uiText("金额无效","Invalid amount."));const t={id:old?.id||crypto.randomUUID(),name:key.trim(),fee:Number(f),discount:Number(d),type:'percent'};if(old)Object.assign(old,t);else list.push(t);saveState();refreshMemberExtras();}
  function openContracts(){
    if (!requireMerchantPlan('premium')) return;showExtra(uiText("会员合同管理","Membership contracts"),`<p>${uiText("上传 PDF (10 MiB) 或 UTF-8 TXT (20 KB) 合同；保留历史版本。可生成签署版 PDF、下载或打开邮件草稿。支持自动邮件发送、状态查询及失败重试。","Upload PDF (10 MiB) or UTF-8 TXT (20 KB) contracts. Previous versions are retained. Generate signed PDFs, download or open email drafts. Automatic email, status checks and retries are supported.")}</p><input type="file" accept=".pdf,application/pdf,.txt,text/plain" onchange="uploadContract(this)"><button onclick="removeContract()">${uiText("停用新合同","Disable new contracts")}</button><p>${uiText("当前：","Current: ")}${escapeHTML(state.contractTemplate?.name||uiText("未设置","Not configured"))}</p>`+state.members.filter(m=>m.contract).map(m=>`<div class="staff-line">${escapeHTML(m.name)} · ${escapeHTML(maskEmail(m.email))} · ${escapeHTML(displayStoreTime(Date.parse(m.contract.signedAt)))} <button onclick="downloadContract('${m.id}')">${uiText("查看/下载/发送签署合同","View / download / send signed contract")}</button> <button onclick="showMailStatus('${m.id}')">${uiText("邮件状态","Email status")}</button> <button onclick="sendContractMail('${m.id}')">${uiText("发送/重试","Send / retry")}</button></div>`).join(''));}
  const pdfCache=new Map();
  const templateRef=id=>doc(db,...FIRESTORE_DOC_PATH,'contractTemplates',id);
  async function readContractPDF(t){
    if(currentUser?.uid!==ADMIN_UID)throw Error('Unauthorized');
    if(pdfCache.has(t.version))return pdfCache.get(t.version);
    const ref=templateRef(t.version), meta=(await getDocFromServer(ref)).data();
    if(!meta||meta.chunkCount<1||meta.chunkCount>21)throw Error('Invalid template');
    const out=new Uint8Array(meta.fileSize);let offset=0;
    for(let i=0;i<meta.chunkCount;i++){const snap=await getDocFromServer(doc(ref,'chunks',String(i)));const part=snap.data()?.data.toUint8Array();if(!part)throw Error('Missing chunk');out.set(part,offset);offset+=part.length;}
    if(offset!==out.length)throw Error('Incomplete PDF');
    pdfCache.set(t.version,out);return out;
  }
  let previewURL;
  async function previewContract(){const t=state.contractTemplate,btn=el('contractPreview');if(!t||!btn)return;btn.disabled=true;try{const bytes=await readContractPDF(t);if(btn!==el('contractPreview')||state.contractTemplate?.version!==t.version)return;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const frame=document.createElement('iframe');frame.src=previewURL;frame.title='PDF contract';frame.style='width:100%;height:480px;border:1px solid #ddd';const link=document.createElement('a');link.href=previewURL;link.target='_blank';link.rel='noopener';link.textContent='在新窗口打开 / Open in new tab';el('pdfPreviewArea').replaceChildren(frame,link);btn.dataset.ready=t.version;}catch(e){alert(e.message);}finally{btn.disabled=false;}}
  window.previewContract=previewContract;
  async function uploadContract(input){if(!requireMerchantPlan('premium'))return;const f=input.files[0];if(!f)return;input.disabled=true;try{if(currentUser?.uid!==ADMIN_UID)throw Error('Unauthorized');const version=crypto.randomUUID();let t;if(/\.pdf$/i.test(f.name)){if(!f.size||f.size>10*1024*1024)throw Error('PDF limit: 10 MiB');const bytes=new Uint8Array(await f.arrayBuffer());await PDFLib.PDFDocument.load(bytes);const ref=templateRef(version),batch=writeBatch(db),chunkCount=Math.ceil(bytes.length/512000);batch.set(ref,{name:f.name,version,format:'pdf',fileSize:bytes.length,chunkCount,uploadedAt:serverTimestamp()});for(let i=0;i<chunkCount;i++)batch.set(doc(ref,'chunks',String(i)),{data:Bytes.fromUint8Array(bytes.slice(i*512000,(i+1)*512000))});await batch.commit();t={name:f.name,version,format:'pdf'};pdfCache.set(version,bytes);}else{if(!/\.txt$/i.test(f.name)||f.size>20000)throw Error('TXT limit: 20 KB');const text=await f.text();if(!text.trim())throw Error('Empty contract');t={name:f.name,version,text,format:'txt'};}const previous=state.contractTemplate;state.contractTemplate=t;if(!await saveState()){state.contractTemplate=previous;throw Error('Template activation failed');}openContracts();}catch(e){alert('Upload failed: '+e.message);}finally{input.disabled=false;input.value='';}}
  function removeContract(){if(confirm(uiText("停用新注册合同？历史签署记录保留。","Disable contracts for new registrations? Previously signed records are retained."))){state.contractTemplate=null;saveState();openContracts();}}
  let signedContractURL;
  const MAIL_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyf6WFolxfSIfutLvcrLmYRQi8YmVsTVVdIasKUA1bnhIVvDF6k6n75R2NIIjxN5HwOYw/exec'; // Paste deployed Apps Script /exec URL here
  const mailRef=id=>doc(db,...FIRESTORE_DOC_PATH,'contractMail',id);
  const mailBusy=new Set();
  async function buildSignedContract(m){const c=m.contract;
      const lib=window.PDFLib || await import('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm');
      const pdf=c.format==='pdf'?await lib.PDFDocument.load(await readContractPDF(c)):await lib.PDFDocument.create();
      const lines=[...(c.format==='pdf'?[]:String(c.text||'').split(/\r?\n/)), '', 'Electronic signature / 电子签名','Signer: '+(c.signature||m.name),'Signed at: '+c.signedAt,'Version: '+c.version,'Member email: '+(c.memberEmail||m.email||''),'Store email: '+(c.ownerEmail||''),'Consent: agreed to contract and electronic signature'];
      let canvas,ctx,y;
      function start(){canvas=document.createElement('canvas');canvas.width=1200;canvas.height=1500;ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1200,1500);ctx.fillStyle='black';ctx.font='32px sans-serif';y=80;}
      async function flush(){const page=pdf.addPage([600,750]);page.drawImage(await pdf.embedPng(canvas.toDataURL('image/png')),{x:0,y:0,width:600,height:750});}
      start();for(const line of lines){let row='';for(const ch of line){if(ctx.measureText(row+ch).width>1080){if(y>1400){await flush();start();}ctx.fillText(row,60,y);y+=48;row='';}row+=ch;}if(y>1400){await flush();start();}ctx.fillText(row,60,y);y+=48;}
      if(c.signatureImage){if(y>1100){await flush();start();}const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Signature image cannot be loaded'));img.src=c.signatureImage;});ctx.drawImage(img,60,y,840,280);}await flush();
      return new Blob([await pdf.save()],{type:'application/pdf'});
  }
  async function sendContractMail(id){
    if(!legacyOwner())throw Error('Contract email delivery is not configured for this business');if(!MAIL_ENDPOINT)throw Error('请先配置 Google Apps Script URL');
    if(currentUser?.uid!==ADMIN_UID || mailBusy.has(id))return;
    const m=state.members.find(x=>x.id===id);if(!m?.contract)throw Error('合同不存在');
    mailBusy.add(id);
    try{
      const prior=(await getDocFromServer(mailRef(id))).data();
      if(prior?.member==='sent' && prior?.store==='sent'){alert(uiText("双方邮件已发送","Emails sent to both parties."));return;}
      if(prior?.member==='sending'||prior?.store==='sending')throw Error('上次发送结果不确定，请先核对 Gmail 已发送邮件，避免重复发送');
      const blob=await buildSignedContract(m);if(blob.size>15*1024*1024)throw Error('签署 PDF 超过 15 MiB，请手动发送');
      const base64=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(blob);});
      const token=await currentUser.getIdToken();const attempt=crypto.randomUUID();
      await fetch(MAIL_ENDPOINT,{method:'POST',mode:'no-cors',credentials:'omit',headers:{'Content-Type':'text/plain'},body:JSON.stringify({token,id,attempt,pdf:base64})});
      for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,2000));const result=(await getDocFromServer(mailRef(id))).data();if(result?.attempt===attempt && result.finished){alert(uiText("会员：","Member:")+result.member+'；'+uiText("门店：","Store:")+result.store+(result.error?'；'+result.error:''));return;}}
      throw Error('暂未收到发送确认，请在合同管理中查询状态，不要立即重复发送');
    }finally{mailBusy.delete(id);}
  }
  async function showMailStatus(id){try{const r=(await getDocFromServer(mailRef(id))).data();alert(r?'会员：'+r.member+'；门店：'+r.store+(r.error?'；'+r.error:''):'尚未发送');}catch(e){alert(e.message);}}
  window.sendContractMail=id=>sendContractMail(id).catch(e=>alert(e.message));window.showMailStatus=showMailStatus;
  async function downloadContract(id){
    const m=state.members.find(x=>x.id===id),c=m?.contract;if(!c)return;
    showExtra('签署合同 / Signed agreement','<p>'+escapeHTML(uiText("正在生成 PDF…","Generating PDF…"))+'</p>');
    const target=el('extraBody');
    try{
      const blob=await buildSignedContract(m),filename='signed-'+id+'.pdf';
      if(signedContractURL)URL.revokeObjectURL(signedContractURL);signedContractURL=URL.createObjectURL(blob);
      target.replaceChildren();const info=document.createElement('p');info.textContent='会员 / Member: '+m.name;target.append(info);
      const member=document.createElement('input');member.type='email';member.value=c.memberEmail||m.email||'';member.placeholder='Member email';const store=document.createElement('input');store.type='email';store.value=c.ownerEmail||currentUser?.email||'';store.placeholder='Store email';target.append('会员邮箱 ',member,document.createElement('br'),'门店邮箱 ',store,document.createElement('br'));
      const link=document.createElement('a');link.href=signedContractURL;link.download=filename;link.textContent='⬇ 下载签署 PDF';link.className='btn-primary';link.style='display:inline-block;padding:12px;margin:8px;border-radius:8px';target.append(link);
      const view=document.createElement('a');view.href=signedContractURL;view.target='_blank';view.rel='noopener';view.textContent='打开 PDF / Preview';target.append(view);
      const mail=document.createElement('button');mail.textContent='打开 Gmail 邮件草稿';mail.onclick=()=>{if(!member.value||!store.value||!member.checkValidity()||!store.checkValidity())return alert(uiText("请输入双方有效邮箱","Enter valid email addresses for both parties."));const q=new URLSearchParams({view:'cm',fs:'1',to:member.value,bcc:store.value,su:'Signed membership agreement',body:'Thank you for joining. Please find your signed membership agreement attached.'});window.open('https://mail.google.com/mail/?'+q.toString(),'_blank','noopener');};target.append(mail);const auto=document.createElement('button');auto.textContent='自动发送 / 重试';auto.onclick=()=>window.sendContractMail(id);target.append(auto);
      const file=new File([blob],filename,{type:'application/pdf'});if(navigator.canShare?.({files:[file]})){const share=document.createElement('button');share.textContent='分享 PDF 附件';share.onclick=async()=>{try{await navigator.share({files:[file],title:'Signed membership agreement'});}catch(e){if(e.name!=='AbortError')alert(e.message);}};target.append(share);}
      const note=document.createElement('p');note.textContent='请先下载 PDF，再在 Gmail 草稿中添加附件并发送。门店邮箱为密送。打开草稿不代表邮件已发送。';target.append(note);
      const back=document.createElement('button');back.textContent='返回合同列表';back.onclick=openContracts;target.append(back);
    }catch(e){target.textContent='PDF 生成失败 / PDF generation failed: '+e.message;const back=document.createElement('button');back.textContent='返回合同列表';back.onclick=openContracts;target.append(back);}
  }
  function redeemPoints(id){if(state.memberCfg.pointsEnabled===false)return alert(uiText("积分已关闭","Points are disabled."));const m=state.members.find(x=>x.id===id);if(!m)return;const rate=state.memberCfg.pointsRate||100;const raw=prompt(`余额 ${m.points||0} 分，每 ${rate} 分兑换 $1。输入兑换美元金额`,'5');if(raw===null)return;const dollars=Number(raw),cost=Math.ceil(dollars*rate);if(!Number.isFinite(dollars)||dollars<=0||cost>m.points)return alert(uiText("积分不足或金额无效","Insufficient points or invalid amount."));const type=prompt('输入 1 礼卡 / 2 优惠券','2');if(!['1','2'].includes(type))return;const code=crypto.randomUUID();m.points-=cost;state.rewardCodes??=[];state.rewardCodes.push({code,memberId:id,type:type==='1'?'礼品卡':'优惠券',amount:dollars,used:false});addAudit('积分兑换',`${cost}分 → $${dollars}`);saveState();renderMembers();alert('兑换码：'+code+'（目前需人工核销）');}
  function annualExpiry(d){if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return '';const [y,m,day]=d.split('-').map(Number);return `${y+1}-${String(m).padStart(2,'0')}-${String(Math.min(day,new Date(Date.UTC(y+1,m,0)).getUTCDate())).padStart(2,'0')}`;}
  function memberExpiry(m){return m.tier==='prepaid'?'':m.expiresAt||annualExpiry(m.createdAt);}
  const memberProfileLabels = {
    name:['姓名','Name'],phone:['手机号／卡号','Phone or card number'],email:['邮箱','Email'],
    birthday:['生日','Birthday'],tier:['会员等级','Membership tier'],expiresAt:['到期日','Expiry date']
  };

  async function editMemberProfile(id) {
    if (!canEditTimer()) return alert(uiText('请使用店长账号并确认云端已连接。','Sign in as the owner and check the cloud connection.'));
    const authorized = await authorizeFinancialEditor('members',id);
    if (!authorized) return;
    const {base,authorization} = authorized;
    const tiers = [
      {id:'single',name:uiText('单人年费会员','Single annual membership')},
      {id:'double',name:uiText('双人年费会员','Couple annual membership')},
      {id:'prepaid',name:uiText('储值卡','Prepaid card')},
      ...(state.memberCfg.extraTiers || [])
    ];
    if (base.tier && !tiers.some(tier=>tier.id===base.tier)) tiers.push({id:base.tier,name:base.tierLabel || base.tier});
    const e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    const field = (name,type,value,attributes='')=>`<label class="ps-field">${label(...memberProfileLabels[name])}
      <input name="${name}" type="${type}" value="${e(value ?? '')}" ${attributes}></label>`;
    showExtra(uiText('编辑会员','Edit member'),`
      <form id="memberProfileForm" class="account-panel">
        ${field('name','text',base.name,'required')}
        ${field('phone','text',base.phone,'required')}
        ${field('email','email',base.email)}
        ${field('birthday','date',base.birthday,`max="${e(todayStr())}"`)}
        <label class="ps-field">${label(...memberProfileLabels.tier)}<select name="tier">
          ${tiers.map(tier=>`<option value="${e(tier.id)}" ${(base.tier || 'single')===tier.id ? 'selected' : ''}>${e(tier.name)}</option>`).join('')}
        </select></label>
        ${field('expiresAt','date',memberExpiry(base))}
        <small>${label('修改会员等级只更新资料。会费、余额、积分、优惠和已签合同按原记录保留。',
          'Tier edits update the profile. Fees, balances, points, discounts, and signed contracts retain their existing records.')}</small>
        <button type="submit" class="btn-primary" name="saveProfile">${label('保存','Save')}</button>
      </form>`);
    const form = el('memberProfileForm');
    const expiry = form.elements.expiresAt;
    function updateExpiry() {
      expiry.disabled = form.elements.tier.value==='prepaid';
      expiry.required = !expiry.disabled;
    }
    form.elements.tier.onchange = updateExpiry;
    updateExpiry();
    form.onsubmit = event=>{
      event.preventDefault();
      saveMemberProfile(form,base,tiers,authorization);
    };
  }

  async function saveMemberProfile(form,base,tiers,authorization) {
    if (!form.isConnected || form.elements.saveProfile.disabled || !form.reportValidity()) return;
    const value = name=>form.elements[name].value.trim();
    const tier = tiers.find(item=>item.id===value('tier'));
    const phone = value('phone'), name = value('name'), birthday = value('birthday');
    if (!name || !phone || !tier || birthday>todayStr() || (tier.id!=='prepaid' && !value('expiresAt'))) {
      return alert(uiText('请检查会员资料及到期日。','Check the member information and expiry date.'));
    }
    const phoneChanged = phone!==String(base.phone || '').trim();
    if (phoneChanged && state.members.some(item=>item.id!==base.id && String(item.phone || '').trim()===phone)) {
      return alert(uiText('该手机号或卡号已被其他会员使用。','Another member already uses this phone or card number.'));
    }
    const expiry = tier.id==='prepaid' ? '' : value('expiresAt');
    const values = {name,phone,email:value('email'),birthday,tier:tier.id,expiresAt:expiry};
    const previous = {...base,expiresAt:memberExpiry(base)};
    const changed = Object.keys(values).filter(key=>values[key]!==String(previous[key] ?? ''));
    if (!changed.length) return alert(uiText('会员资料未变更。','No member details changed.'));
    const next = {...base,...Object.fromEntries(changed.map(key=>[key,values[key]]))};
    if (changed.includes('tier')) next.tierLabel = tier.name;
    if (changed.includes('tier') && tier.id==='prepaid') next.expiresAt = '';
    const fields = changed.map(key=>uiText(...memberProfileLabels[key])).join(' / ');
    const audit = {time:nowStr(),role:'店长(Boss)',action:'修改会员资料 / Member profile updated',detail:`${base.id} · ${fields}`};
    form.elements.saveProfile.disabled = true;
    try {
      const saved = await commitVerifiedFinancialEdit({
        key:'members',base,next,audit,expectedRevision:phoneChanged ? lastHydratedRevision : null,
        isCurrent:()=>form.isConnected && el('extraModal').classList.contains('open'),authorization
      });
      if (saved && form.isConnected) {
        renderMembers();
        closeModal('extraModal');
      }
    } finally { form.elements.saveProfile.disabled = false; }
  }
  let signatureInk=false;function clearSignature(){const c=el('signaturePad');if(c)c.getContext('2d').clearRect(0,0,c.width,c.height);signatureInk=false;}
  function setupSignature(){signatureInk=false;const c=el('signaturePad');if(!c)return;const ctx=c.getContext('2d');ctx.lineWidth=2;ctx.lineCap='round';let down=false;const point=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};c.onpointerdown=e=>{down=true;c.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...point(e));};c.onpointermove=e=>{if(down){ctx.lineTo(...point(e));ctx.stroke();signatureInk=true;}};c.onpointerup=c.onpointercancel=()=>down=false;}
  function tipEntries(){return [...document.querySelectorAll('.co-tip')].map(x=>({id:x.dataset.id,amount:Number(x.value||0)}));}function validTips(){return tipEntries().every(x=>Number.isFinite(x.amount)&&x.amount>=0&&Math.abs(x.amount*100-Math.round(x.amount*100))<0.00001);}function tipTotal(){return tipEntries().reduce((n,x)=>n+(Number.isFinite(x.amount)?x.amount:0),0);}function combinedFee(p){return cardFeeFor({method:'银行卡',amount:p.filter(x=>x.method==='银行卡').reduce((n,x)=>n+x.amount,0)+(el('coTipMethod').value==='银行卡'?tipTotal():0)});}
  function receiptSettings(){const c=state.receiptSettings||{};showExtra(uiText("小票打印设置","Receipt settings"),`<p>${uiText('店名','Business name')} <input id="rcName" value="${escapeHTML(c.name||state.businessProfile?.name||'SPA & WELLNESS')}"></p><p>${uiText('页脚','Footer')} <input id="rcFooter" value="${escapeHTML(c.footer??'感谢光临')}"></p><p>${uiText('纸宽 (mm)','Paper width (mm)')} <input id="rcWidth" type="number" min="40" max="216" value="${Number(c.width)||80}"> <small>${uiText('58 / 80 / 110 / 216 mm；与打印机驱动匹配','58 / 80 / 110 / 216 mm; match printer driver')}</small></p>${[['items',uiText("项目明细","Items")],['serviceName',uiText("显示项目名称","Show service names")],['payments',uiText("支付方式","Payments")],['member',uiText("会员信息","Member information")],['staff',uiText("按摩师姓名","Therapist name")],['logo',uiText("门店 Logo","Business logo")]].map(([k,n])=>`<p><label><input type="checkbox" id="rc_${k}" ${k==='logo'?(c.logo?'checked':''):(c[k]!==false?'checked':'')}>${n}</label></p>`).join('')}<button onclick="saveReceiptSettings()"><span data-ui-key=75>保存</span></button> <button onclick="brandOpen()">${uiText("Logo 设置","Logo settings")}</button>`);}async function saveReceiptSettings(){if(!canEditTimer())return;const width=Number(el('rcWidth').value);if(!Number.isFinite(width)||width<40||width>216)return alert('40–216 mm');state.receiptSettings={...state.receiptSettings,name:el('rcName').value,footer:el('rcFooter').value,width,...Object.fromEntries(['items','serviceName','payments','member','staff','logo'].map(k=>[k,el('rc_'+k).checked]))};if(await saveState())closeModal('extraModal');else alert(uiText("云端保存未确认","Save not confirmed"));}

  function giftByCode(value){const code=value.trim().toLowerCase();return code?state.serviceFees.find(x=>x.giftCode?.trim().toLowerCase()===code):null;}
  function findGift(){return giftByCode(el('giftLookup').value);}
  function validateGiftPayments(payments,cart,tipMethod,tipsTotal){const gifts=payments.filter(p=>p.method==='礼品卡');if(tipMethod==='礼品卡'&&tipsTotal>0&&gifts.length!==1)return false;const ids=new Set();for(const p of gifts){const g=state.serviceFees.find(x=>x.id===p.giftId);const debit=+(p.amount+(tipMethod==='礼品卡'?tipsTotal:0)).toFixed(2);if(ids.has(p.giftId)||p.giftDebit!==debit||!giftValid(g,debit,cart))return false;ids.add(p.giftId);}return true;}
  function giftValid(g,amount,cart){return !!g&&!g.giftVoid&&Number.isFinite(Number(g.giftFace))&&amount>0&&giftBalance(g)>=amount&&(g.giftKind!=='service'||(cart.length===1&&cart[0].serviceId===g.giftServiceId&&amount===giftBalance(g)&&amount===Number(cart[0].finalPrice??cart[0].price)));}
  function giftLookupChanged(){clearCheckoutConfirmation();const g=findGift();el('giftLookupResult').textContent=g?`${g.giftCode} · ${g.giftType==='paper'?'纸质':'电子'} · ${g.giftVoid?'已作废':giftBalance(g)>0?'余额 $'+giftBalance(g).toFixed(2):'已核销'}${g.giftKind==='service'?' · 指定项目':''}`:'未找到礼卡';el('giftDebitInput').value=g&&!g.giftVoid?Math.min(giftBalance(g),serviceSubtotal()).toFixed(2):'';renderCheckoutSummary();}
  window.giftLookupChanged=giftLookupChanged;
  function giftBalance(g){return Math.max(0,Math.round((Number(g.giftFace)-(g.giftRedemptions||[]).reduce((n,x)=>n+Number(x.amount),0))*100)/100);}
  let giftBatch = [];

  function giftBatchMarkup() {
    const e = escapeHTML;
    return `<details class="card" id="giftBatchPanel">
      <summary><strong>${e(uiText('批量售卡','Batch gift card sale'))}</strong></summary>
      <form class="inline-inputs" style="margin:12px 0" onsubmit="addGiftBatchRow(event)">
        <label>${e(uiText('默认面值 ($)','Default face value ($)'))} <input id="giftBatchDefault" type="number" min="0.01" step="0.01" required></label>
        <label>${e(uiText('扫描或输入卡号，按 Enter 添加','Scan or type a code, then press Enter'))}
          <input id="giftBatchCode" type="text" maxlength="100" autocomplete="off" required>
        </label>
        <button type="submit" class="btn-outline">${e(uiText('加入清单','Add to batch'))}</button>
      </form>
      <p id="giftBatchInputError" role="status"></p>
      <div style="overflow:auto"><table>
        <thead><tr><th>${e(uiText('礼卡编号','Gift card code'))}</th><th>${e(uiText('面值与售价 ($)','Face value and price ($)'))}</th><th>${e(uiText('操作','Actions'))}</th></tr></thead>
        <tbody id="giftBatchRows"></tbody>
      </table></div>
      <div class="inline-inputs" style="margin-top:10px">
        <strong id="giftBatchTotal"></strong>
        <button type="button" class="btn-primary" id="giftBatchCheckout" onclick="checkoutGiftBatch()" disabled>${e(uiText('整批去结账','Check out batch'))}</button>
      </div>
    </details>`;
  }

  function updateGiftBatch() {
    const knownCodes = existingGiftCodes();
    const counts = new Map();
    for (const row of giftBatch) {
      const code = giftCodeKey(row.giftCode);
      counts.set(code, (counts.get(code) || 0) + 1);
    }
    giftBatch.forEach((row, index) => {
      const code = giftCodeKey(row.giftCode);
      const message = !code ? uiText('请输入编号','Enter a code')
        : knownCodes.has(code) ? uiText('此编号已登记','This code is already registered')
        : counts.get(code) > 1 ? uiText('批次内编号重复','Duplicate code in this batch')
        : !validGiftAmount(row.amount) ? uiText('请输入有效金额','Enter a valid amount') : '';
      const codeInput = el('giftBatchRowCode'+index);
      codeInput.setAttribute('aria-invalid', String(!code || knownCodes.has(code) || counts.get(code) > 1));
      el('giftBatchRowAmount'+index).setAttribute('aria-invalid', String(!validGiftAmount(row.amount)));
      el('giftBatchRowError'+index).textContent = message;
    });
    const total = giftPurchaseTotal(giftBatch);
    el('giftBatchTotal').textContent = uiText(`共 ${giftBatch.length} 张 · `,`${giftBatch.length} card(s) · `) + displayMoney(total);
    el('giftBatchCheckout').disabled = !giftBatch.length || !validPurchases(giftBatch);
  }

  function renderGiftBatch() {
    const e = escapeHTML;
    el('giftBatchRows').innerHTML = giftBatch.map((row,index) => `<tr>
      <td><input id="giftBatchRowCode${index}" aria-label="${e(uiText('礼卡编号','Gift card code'))}" maxlength="100" value="${e(row.giftCode)}" oninput="editGiftBatchRow(${index},'giftCode',this.value)">
      <small id="giftBatchRowError${index}" class="gift-batch-error"></small></td>
      <td><input id="giftBatchRowAmount${index}" aria-label="${e(uiText('礼卡金额','Gift card amount'))}" type="number" min="0.01" step="0.01" value="${row.amount || ''}" oninput="editGiftBatchRow(${index},'amount',this.value)"></td>
      <td><button type="button" class="btn-outline btn-sm" onclick="removeGiftBatchRow(${index})">${e(uiText('移除','Remove'))}</button></td>
    </tr>`).join('');
    updateGiftBatch();
  }

  function addGiftBatchRow(event) {
    event.preventDefault();
    const input = el('giftBatchCode');
    const code = input.value.trim();
    const key = giftCodeKey(code);
    const amount = Number(el('giftBatchDefault').value);
    if (!key || code.length > 100 || !validGiftAmount(amount)) {
      el('giftBatchInputError').textContent = uiText('请填写有效编号和默认面值。','Enter a valid code and default amount.');
      return;
    }
    if (existingGiftCodes().has(key) || giftBatch.some(row => giftCodeKey(row.giftCode) === key)) {
      el('giftBatchInputError').textContent = uiText('编号已登记或已在清单中。','This code is already registered or in the batch.');
      input.select();
      return;
    }
    giftBatch.push({
      id:crypto.randomUUID(), giftCode:code, giftType:'paper', giftKind:'money', giftServiceId:'',
      giftFace:amount, amount, giftEmail:'', giftBuyer:''
    });
    input.value = '';
    el('giftBatchInputError').textContent = '';
    renderGiftBatch();
    input.focus();
  }

  function editGiftBatchRow(index, field, value) {
    const row = giftBatch[index];
    if (!row) return;
    if (field === 'giftCode') row.giftCode = value;
    else if (field === 'amount') row.amount = row.giftFace = Number(value);
    updateGiftBatch();
  }

  function removeGiftBatchRow(index) {
    giftBatch.splice(index,1);
    renderGiftBatch();
  }

  function checkoutGiftBatch() {
    if (!currentUser || !canEditTimer() || el('checkoutModal').classList.contains('open')) {
      return alert(uiText('请确认云端已连接，并完成当前结账。','Check cloud connectivity and complete the current checkout first.'));
    }
    if (!giftBatch.length || !validPurchases(giftBatch)) {
      updateGiftBatch();
      return;
    }
    const batch = giftBatch.map(row => ({...row, giftCode:row.giftCode.trim()}));
    closeModal('extraModal');
    checkoutCart = [];
    showCheckoutModal();
    purchaseGifts = batch;
    giftBatch = [];
    renderPurchaseGifts();
    updateCheckoutTotalDisplay();
  }

  Object.assign(window,{addGiftBatchRow,editGiftBatchRow,removeGiftBatchRow,checkoutGiftBatch});

  function giftStats(entryDate=el('entryDate').value || todayStr()){
    const rows=state.serviceFees.filter(x=>x.category==='销售礼卡'||x.giftCode);
    const sum=r=>r.reduce((n,x)=>n+Number(x.amount||0),0).toFixed(2);
    const period=rows.filter(x=>matchPeriod(x.date));
    const e=escapeHTML;
    showExtra('🎁 礼卡销售与管理中心',`<div class="stat-grid">${[['当前周期',period],['纸质礼卡',period.filter(x=>x.giftType==='paper')],['电子礼卡',period.filter(x=>x.giftType==='digital')],['历史未分类',period.filter(x=>!x.giftType)],['全部历史',rows]].map(([n,r])=>`<div class="stat-box"><div class="stat-label">${n} · ${r.length}笔</div><div class="stat-val">$${sum(r)}</div></div>`).join('')}</div>
    <button class="btn-success" onclick="openGiftPurchase()"><span data-ui-key=76>＋购买礼卡</span></button>${giftBatchMarkup()}<div class="card"><strong>${uiText("＋ 登记已收款礼卡","Register paid gift card")}</strong><form onsubmit="recordGiftSale(event)" style="display:grid;gap:9px;margin-top:10px"><label><input type="checkbox" id="gsHistorical" onchange="el('gsAmount').required=!this.checked;el('gsAmount').disabled=this.checked;el('gsRemaining').hidden=!this.checked"> ${uiText("历史礼卡补录（不计收入）","Record historical gift card (no revenue)")}</label><label id="gsRemaining" hidden>${uiText("已核实剩余余额","Verified remaining balance")} <input id="gsBalance" type="number" min="0" step="0.01"></label><label>${uiText("用途","Purpose")} <select id="gsKind"><option value="money">${uiText("金额卡","Value card")}</option><option value="service">${uiText("指定项目卡","Service-specific card")}</option></select></label><label>${uiText("指定项目","Specified service")} <select id="gsService"><option value="">${uiText("请选择","Select a service")}</option>${state.services.map(x=>`<option value="${e(x.id)}">${e(x.name)}</option>`).join('')}</select></label><label>${uiText("购买人","Purchaser")} <input id="gsBuyer"></label><label>${uiText("电话","Phone")} <input id="gsPhone"></label><label>Email <input id="gsEmail" type="email"></label><label>${uiText("类型","Type")} <select id="gsType"><option value="paper">${uiText("纸质礼卡","Paper gift card")}</option><option value="digital">${uiText("电子礼卡（已在外部平台付款）","Digital gift card (paid externally)")}</option></select></label><label>${uiText("销售日期","Sale date")} <input id="gsDate" type="date" required value="${e(entryDate)}"></label><label>${uiText("面值 ($)","Face value ($)")} <input id="gsFace" type="number" min="0.01" step="0.01" required></label><label>${uiText("实收 ($)","Amount received ($)")} <input id="gsAmount" type="number" min="0.01" step="0.01" required></label><label>${uiText("礼卡编号 / 外部订单号","Gift card code / external order ID")} <input id="gsCode" required maxlength="100"></label><label>${uiText("支付方式","Payment method")} <select id="gsPay"><option value="现金">${uiText("现金","Cash")}</option><option value="银行卡">${uiText("银行卡","Card")}</option><option>Venmo</option></select></label><label>${uiText("备注","Notes")} <input id="gsNote" maxlength="200"></label><div id="gsReview" style="background:#f8fafc;border-radius:12px;padding:12px"></div><button class="btn-success" type="submit"><span data-ui-key=77>核对销售金额</span></button></form></div>
    <div class="card"><strong>${uiText("电子礼卡在线购买","Buy digital gift cards online")}</strong><p>${uiText("使用支付平台提供的公开礼卡购买页面；付款后在上方登记。外部付款需人工确认；本站登记的礼卡可在本站结账核销，外部平台余额不会自动同步。","Use the public gift card purchase page provided by your payment platform. Register the card above after payment. Verify external payments manually. Cards registered here can be redeemed at checkout; external balances do not sync automatically.")}</p><input id="giftURL" type="url" placeholder="https://..." value="${e(state.giftURL||'')}"><button onclick="saveGiftURL()">${uiText("保存链接","Save link")}</button>${/^https:\/\//i.test(state.giftURL||'')?`<p><a href="${e(state.giftURL)}" target="_blank" rel="noopener">${uiText("打开电子礼卡购买页面","Open digital gift card purchase page")}</a></p>`:''}</div>
    <strong><span data-ui-key=78>全部礼卡</span></strong><div class="inline-inputs"><input placeholder="搜索编号" oninput="filterGiftRows()" id="gsSearch"><select id="gsFilter" onchange="filterGiftRows()"><option value="">${uiText("全部类型","All types")}</option><option value="paper">${uiText("纸质","Paper")}</option><option value="digital">${uiText("电子","Digital")}</option></select></div><div style="overflow:auto"><table><thead><tr><th><span data-ui-key=79>日期</span></th><th><span data-ui-key=80>类型</span></th><th>${uiText("编号","Code")}</th><th>${uiText("面值","Face value")}</th><th>${uiText("余额 / 状态","Balance / status")}</th><th><span data-ui-key=81>实收</span></th><th>${uiText("支付","Payment")}</th><th><span data-ui-key=82>备注</span></th></tr></thead><tbody>${rows.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<tr class="gift-record" data-code="${e(x.giftCode||'')}" data-type="${e(x.giftType||'')}"><td>${e(x.date)}</td><td>${x.giftType==='paper'?'纸质':x.giftType==='digital'?'电子':'未分类'}</td><td>${e(x.giftCode||'—')}</td><td>${x.giftFace==null?'—':'$'+Number(x.giftFace).toFixed(2)}</td><td>${x.giftFace==null?'未核实':giftBalance(x)>0?'$'+giftBalance(x).toFixed(2):'已核销'}</td><td>$${Number(x.amount).toFixed(2)}</td><td>${e(x.payMethod)}</td><td>${e(x.note||'')} ${x.giftCode?`<button onclick="giftHistory('${e(x.id)}')">${uiText("核销记录","Redemption history")}</button>`:''}</td></tr>`).join('')||'<tr><td colspan="7">暂无记录</td></tr>'}</tbody></table></div>`);
    el('giftBatchPanel').open = giftBatch.length > 0;
    renderGiftBatch();
    el('gsFace').addEventListener('input',()=>{el('gsAmount').value=el('gsFace').value;});
  }
  async function recordGiftSale(event){event.preventDefault();if(!requireMerchantPlan('business'))return;if(currentUser?.uid!==ADMIN_UID||!initialCloudLoaded)return alert(uiText("请先确认管理员登录及云端同步状态","Verify owner login and cloud sync first."));const historical=el('gsHistorical').checked,kind=el('gsKind').value,service=el('gsService').value,remaining=Number(el('gsBalance').value);const code=el('gsCode').value.trim(),face=Number(el('gsFace').value),amount=historical?0:Number(el('gsAmount').value),date=el('gsDate').value;if(kind==='service'&&!service)return alert(uiText("请选择项目","Select a service."));if(historical&&(!el('gsBalance').value||remaining<0||remaining>face))return alert(uiText("请核实历史余额","Verify the historical balance."));if(!code||!date||!Number.isFinite(face)||!Number.isFinite(amount)||face<=0||(!historical&&amount<=0))return alert(uiText("请输入有效信息","Enter valid information."));if(state.serviceFees.some(x=>x.giftCode&&x.giftCode.toLowerCase()===code.toLowerCase()))return alert(uiText("编号已存在，请勿重复登记","Number already exists. Do not register twice."));const method=el('gsPay').value;if(!methodEnabled(method)||state.paymentPending||squareBusy)return alert(uiText("当前无法收款","Payment unavailable."));const serviceFee=cardFeeFor({method,amount});const signature=JSON.stringify([code,face,amount,date,method,serviceFee,el('gsType').value,el('gsNote').value,historical,remaining,kind,service,el('gsBuyer').value,el('gsPhone').value,el('gsEmail').value]);const form=event.target;if(form.dataset.confirm!==signature){form.dataset.confirm=signature;el('gsReview').innerHTML=`<div class="co-summary"><div><span>${escapeHTML(uiText("礼卡面值","Gift card face value"))}</span><b>$${face.toFixed(2)}</b></div><div><span>${escapeHTML(uiText("销售金额","Sales amount"))}</span><b>$${amount.toFixed(2)}</b></div><div><span><span data-ui-key=83>服务费</span></span><b>$${serviceFee.toFixed(2)}</b></div><div class="co-total"><span><span data-ui-key=84>实收</span></span><span>$${(amount+serviceFee).toFixed(2)}</span></div></div><p>${uiText("请确认已实际收款；银行卡为独立终端收款，不会自动扣款。","Confirm payment was received; card payments use a separate terminal and are not charged automatically.")}</p>`;form.querySelector('button').textContent='确认已收款并发行礼卡';return;}if(!historical)recordManualFee(serviceFee,date,'礼卡 '+code);const btn=event.target.querySelector('button');btn.disabled=true;state.serviceFees.push({id:'sf_gift_'+crypto.randomUUID(),category:historical?'历史礼卡补录':'销售礼卡',date,payMethod:historical?'历史补录':el('gsPay').value,giftKind:kind,giftServiceId:service,giftBuyer:el('gsBuyer').value,giftPhone:el('gsPhone').value,giftEmail:el('gsEmail').value,giftRedemptions:historical&&remaining<face?[{amount:+(face-remaining).toFixed(2),date,note:'历史已使用金额'}]:[],amount:+amount.toFixed(2),giftFace:+face.toFixed(2),giftType:el('gsType').value,giftCode:code,note:el('gsNote').value.trim()});addAudit('登记礼卡销售',code);const ok=await saveState();renderAll();giftStats();if(!ok)alert(uiText("云端保存未确认，请检查同步状态，勿重复登记","Cloud save not confirmed. Check sync; do not register again."));}
  function saveGiftURL(){const v=el('giftURL').value.trim();if(v&&!/^https:\/\//i.test(v))return alert(uiText("请输入 HTTPS 链接","Enter an HTTPS link."));state.giftURL=v;saveState();giftStats();}
  window.filterGiftRows=()=>{const q=el('gsSearch').value.toLowerCase(),t=el('gsFilter').value;document.querySelectorAll('.gift-record').forEach(r=>r.hidden=!r.dataset.code.toLowerCase().includes(q)||(!!t&&r.dataset.type!==t));};
  window.giftHistory=id=>{const g=state.serviceFees.find(x=>x.id===id);if(!g)return;showExtra(uiText("礼卡核销记录","Gift card redemption history"),`<p>${escapeHTML(g.giftCode)} · $${giftBalance(g).toFixed(2)}</p>${(g.giftRedemptions||[]).map(r=>`<p>${escapeHTML(r.date||'')} · $${Number(r.amount).toFixed(2)} · ${escapeHTML((r.items||[]).map(i=>i.serviceName+' / '+i.staffName).join(', ')||r.note||'')}</p>`).join('')||'暂无核销'}<button onclick="giftStats()"><span data-ui-key=85>返回</span></button>`);};
  window.recordGiftSale=recordGiftSale;
  Object.assign(window,{editMemberProfile,clearSignature,receiptSettings,saveReceiptSettings,giftStats,saveGiftURL});
  Object.assign(window,{openDispatch,moveDispatch,saveDispatch,quickStart,quickStartService,editTier,openContracts,uploadContract,removeContract,downloadContract,redeemPoints});

  Object.assign(window, {
    switchLoginTab, staffAuth, staffReset, inviteStaff, logoutStaffPortal, syncStaffAccounts, toggleStaffAccess,
    logout, toggleLang, closeModal, toggleSound, playBell, toggleTouch, changeScale, toggleTheme,
    exportCSV, exportJSON, importJSON, openAuditModal, openResetModal,
    toggleSelectAllTimers, openMergedCheckout, openGroupCheckout, setTipType, addTip, addQuickTip,
    setSfPay, addServiceFee, setPeriod, clearStaffFilter, saveEmployee, editEmployee, deleteEmployee,
    updateCommLabel, saveService, editService, deleteService, completeCheckout, completeSplitCheckout,
    selectCheckoutMethod, beginSelectedCheckout, clearCheckoutConfirmation, commitCheckoutConfirmation, toggleCustomCheckout, setInlineCheckoutAmount, addSplitRow, updateSplitHint, resetData, configureCardFee, customCheckoutAmount,
    startServiceTimer, openChangeTimerService, previewTimerServiceChange, applyTimerServiceChange, openTimerTransfer,
    extendTimerCustom, addTimerExtraCharge, toggleTimerCheck, changeTimerCancelPin, cancelServiceTimer, endServiceTimerEarly,
    openDirectServiceCheckout, openTimerCheckout, deleteOrder, deleteTip, deleteServiceFee,
    selectAndFocusStaff, openStaffDetailModal, openMemberModal, saveMemberConfig,
    createMember, topupMember, chargeMemberTip, editMemberDiscount, renderMembers,
    updateCheckoutTotalDisplay, openRevenueBreakdownModal, openCardCouponModal,
    saveRevenueRuleConfig, openProjectStatsModal, openNetProfitModal, openExpenseModal,
    addExpense, deleteExpense, showDispatchBoard, openAppointmentModal, addAppointment, startApptTimer, deleteAppointment,
    toggleSensitiveStaffLock, openStaffLeaveModal, addStaffLeave, deleteStaffLeave,
    printOrderReceipt
  });

  setInterval(() => {
    if (currentUser && currentUser.uid === ADMIN_UID && initialCloudLoaded && cloudEnabled) {
      const d=todayStr();if(window.lastStoreDay&&window.lastStoreDay!==d){for(const id of ["entryDate","statDate"])if(el(id).value===window.lastStoreDay)el(id).value=d;renderAll();}window.lastStoreDay=d;
      renderTimers(); renderDispatch(); renderResources(true);
    }
    updateAppointmentCountdowns();
  }, 1000);


  function openServiceHistory(){if(state.role!=='boss')return;el('histStaff').value='';el('histPay').value='';historyToday();el('serviceHistoryModal').classList.add('open');}
  function historyToday(){el('histFrom').value=el('histTo').value=todayStr();renderServiceHistory();}
  function historyAll(){el('histFrom').value=el('histTo').value='';renderServiceHistory();}
  function historyRows(){const groups=new Map();for(const o of state.orders){const key=o.dispatchKey||o.id;let g=groups.get(key);if(!g){const oldMember=String(o.serviceName||'').match(/\[会员:(.*?)\]/);const ts=Number(String(o.id||'').match(/^ord_(\d{13})_/)?.[1])||null;g={date:o.date,staff:o.staffName||'',staffKey:o.staffId!=null&&o.staffId!==''?'id:'+o.staffId:'name:'+(o.staffName||''),service:o.historyServiceName||String(o.serviceName||'').replace(/\s*\[会员:.*?\]/,'').replace(/\s*\[拆分\(.*?\)\]/,''),start:o.serviceStart??null,end:o.historyVersion?o.serviceEnd:null,paid:o.checkoutAt??ts,member:o.memberName??oldMember?.[1]??'',duration:0,amount:0,methods:new Map()};groups.set(key,g);}g.duration+=Number(o.duration||0);g.amount+=Number(o.price||0);g.methods.set(o.payMethod||'—',(g.methods.get(o.payMethod||'—')||0)+Number(o.price||0));}return [...groups.values()];}
  function renderServiceHistory(){if(state.role!=='boss')return;const from=el('histFrom').value,to=el('histTo').value,pay=el('histPay').value;const all=historyRows(),select=el('histStaff'),previous=select.value,staffOptions=new Map();for(const emp of state.employees)staffOptions.set('id:'+emp.id,emp.name);for(const r of all)if(!staffOptions.has(r.staffKey))staffOptions.set(r.staffKey,r.staff||'未知技师 / Unknown staff');select.replaceChildren(new Option('全部技师 / All staff',''));for(const [key,name] of staffOptions)select.add(new Option(name,key));select.value=staffOptions.has(previous)?previous:'';const staff=select.value;const rows=all.filter(r=>(!from||r.date>=from)&&(!to||r.date<=to)&&(!pay||r.methods.has(pay))&&(!staff||r.staffKey===staff)).sort((a,b)=>(b.paid||0)-(a.paid||0)||String(b.date).localeCompare(String(a.date)));const fmt=t=>t&&Number.isFinite(Number(t))?escapeHTML(displayStoreTime(Number(t))):'—';const e=escapeHTML;el('histSummary').innerHTML=`<div class="stat-box"><div class="stat-label"><span data-ui-key=86>服务单数</span></div><div class="stat-val">${rows.length}</div></div><div class="stat-box"><div class="stat-label"><span data-ui-key=87>项目金额</span></div><div class="stat-val">$${rows.reduce((n,r)=>n+r.amount,0).toFixed(2)}</div></div>`;el('histRows').innerHTML=rows.map(r=>`<tr><td>${e(r.date)}</td><td><strong>${e(r.staff)}</strong></td><td style="white-space:normal;min-width:140px">${e(r.service)}</td><td>${fmt(r.start)}</td><td>${fmt(r.end)}</td><td>${fmt(r.paid)}</td><td>${r.duration}</td><td>${[...r.methods].map(([m,a])=>e(m)+(r.methods.size>1?' $'+a.toFixed(2):'')).join('<br>')}</td><td>${e(r.member||'—')}</td><td><strong>$${r.amount.toFixed(2)}</strong></td></tr>`).join('')||'<tr><td colspan="10" style="text-align:center;padding:24px"><span data-ui-key=88>没有匹配记录</span></td></tr>';}
  Object.assign(window,{openServiceHistory,historyToday,historyAll,renderServiceHistory});


  const resDefaults=()=>[...Array.from({length:4},(_,i)=>({id:'F0'+(i+1),name:'足疗沙发 '+(i+1),type:'chair',room:'foot',enabled:true})),{id:'CA',name:'双人房 A床',type:'bed',room:'couple',enabled:true},{id:'CB',name:'双人房 B床',type:'bed',room:'couple',enabled:true},...Array.from({length:2},(_,i)=>({id:'R0'+(i+1),name:'单人房 '+(i+1),type:'bed',room:'private'+i,enabled:true}))];
  const resources=()=>state.resources||resDefaults();
  function resRule(s){if(s&&Object.hasOwn(s,'resourceRule'))return s.resourceRule;const n=s?.name||'';if((/combo|组合/i.test(n)||(/foot|足疗|脚/i.test(n)&&/body|身体|全身/i.test(n)))&&Number(s.duration)===90)return 'combo';if(/foot|reflexology|足疗|足底/i.test(n))return 'chair';if(/body|swedish|deep tissue|全身|按摩床|couple|双人/i.test(n))return 'bed';return '';}
  function resEpoch(date,time,clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone(),year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})) {
    const target = Date.parse(date+'T'+time+':00Z');
    let resolved = target;
    for (let i=0;i<4;i++) {
      const p = Object.fromEntries(clock.formatToParts(resolved).map(part=>[part.type,part.value]));
      resolved += target-Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
    }
    return resolved;
  }
  const resOverlap=(a,b)=>a.start<b.end&&b.start<a.end;
  function resExisting(exclude=[]){const rows=[],unknown=[];for(const a of state.appointments){if(a.status==='已取消'||a.status==='已开钟'||exclude.includes(a.id))continue;const start=resEpoch(a.date,a.time),end=start+apDuration(a)*60000;if(Array.isArray(a.resourcePlan))rows.push(...a.resourcePlan.map(p=>({...p,label:a.custName,owner:a.id})));else unknown.push({start,end,label:a.custName});}for(const t of state.timers){if(exclude.includes(t.id)||t.endTime<=Date.now())continue;if(Array.isArray(t.resourcePlan))rows.push(...t.resourcePlan.map(p=>({...p,end:Math.min(p.end,t.endTime),label:t.staffName,owner:t.id})).filter(p=>p.end>p.start));else unknown.push({start:t.startTime,end:t.endTime,label:t.staffName});}return {rows,unknown};}
  const resFirst=s=>Math.max(1,Number(s?.resourceFirstMins)||45);
  function resAllocate({serviceId,start,end,count=1,group,exclude=[],preferred='',ruleOverride='',comboMode='',preferredBed='',additional=[],availability=null}){const srv=state.services.find(s=>s.id===serviceId),first=resFirst(srv);const rule=ruleOverride||resRule(srv);if(!rule)return {error:'请先在房间设备设置中为该项目配置设备类型；待定预约需先选项目。'};if(rule==='none')return {plan:[]};const occupied=availability || resExisting(exclude),rows=occupied.rows.concat(additional);if(occupied.unknown.some(p=>resOverlap(p,{start,end})))return {error:'该时段有旧预约或服务尚未分配设备，请先补充设备安排。'};const plan=[];const list=resources();const find=(type,a,b,person,preferredId='')=>{let choices=list.filter(r=>r.enabled!==false&&(type==='either'?['chair','bed'].includes(r.type):r.type===type)&&(!preferredId||r.id===preferredId));choices.sort((x,y)=>Number(x.room==='couple')-Number(y.room==='couple'));for(const r of choices){const p={resourceId:r.id,start:a,end:b,group,person};if(![...rows,...plan].some(q=>resOverlap(p,q)&&(q.resourceId===r.id||(r.room==='couple'&&list.find(z=>z.id===q.resourceId)?.room==='couple'&&q.group!==group))))return p;}return null;};for(let i=0;i<count;i++){let p;if(rule==='combo'&&!['chair','bed'].includes(comboMode)&&end-start>first*60000){const mid=start+first*60000;p=find(comboMode==='reverse'?'bed':'chair',start,mid,i,comboMode==='reverse'?preferredBed:preferred);if(p){plan.push(p);const bed=find(comboMode==='reverse'?'chair':'bed',mid,end,i,comboMode==='reverse'?preferred:preferredBed);if(bed){plan.push(bed);continue;}plan.pop();}if(['split','reverse'].includes(comboMode))return {error:'所选沙发或按摩床在对应时段不可用'};p=find('chair',start,end,i,preferred);}else p=find(rule==='combo'?(comboMode==='bed'?'bed':'chair'):rule,start,end,i,preferred);if(!p)return {error:'设备不足或双人房隐私冲突：'+storeTime(start)+' – '+storeTime(end)};plan.push(p);}return {plan};}
  function apRoomPrefs(a){return Array.from({length:apCount(a)},(_,i)=>Array.isArray(a.resourcePreferences)?(a.resourcePreferences[i]||''):(a.resourcePlan||[]).find(p=>p.person===i)?.resourceId||(i===0?a.resourcePreferred||'':''));}
  function resAssignAppointment(a) {
    const start = resEpoch(a.date,a.time), plan = [];
    for (const [index,slot] of apGenderSlots(a).entries()) {
      const preferred = slot.resourcePreferred;
      if (!preferred) continue;
      const resource = resources().find(r => r.id === preferred);
      const service = state.services.find(s => s.id === slot.serviceId);
      if (!resource || resource.enabled === false || resRule(service) === 'none') return '所选设备不可用或项目无需设备';
      const bed = resRule(service) === 'combo' && resource.type === 'bed';
      const mins = apDuration(slot);
      const result = resAllocate({serviceId:slot.serviceId,start,end:start+mins*60000,
        group:a.groupId || a.id,exclude:[a.id],preferred:bed?'':preferred,preferredBed:bed?preferred:'',
        comboMode:bed?(mins>resFirst(service)?'split':'bed'):'',additional:plan});
      if (result.error) return result.error;
      plan.push(...result.plan.map(p => ({...p,person:index})));
    }
    a.resourcePlan = plan;
    return '';
  }

  function resSettings(){
    if (!requireMerchantPlan('business')) return;if(!canEditTimer())return;const e=escapeHTML;showExtra('房间与设备设置 / Resources',`<p>${uiText('双人房仅同组客人可共用 · Combo 自动换床 · 清洁缓冲 0 分钟','Couple rooms may only be shared by the same booking group · Combo switches equipment automatically · Cleaning buffer: 0 min')}</p><table><tr><th><span data-ui-key=90>设备</span></th><th><span data-ui-key=91>类型</span></th><th><span data-ui-key=92>房间编号</span></th><th><span data-ui-key=93>启用</span></th></tr>${resources().map(r=>`<tr data-rid="${e(r.id)}"><td><input class="resName" value="${e(r.name)}"></td><td>${e(r.type)}</td><td><input class="resRoom" maxlength="80" value="${e(r.room)}"></td><td><input class="resEnabled" type="checkbox" ${r.enabled!==false?'checked':''}></td></tr>`).join('')}</table><h4>${escapeHTML(uiText("项目设备规则","Service equipment rules"))}</h4><div id="resRules">${state.services.map(x=>`<label style="display:flex;justify-content:space-between;margin:8px 0" data-sid="${e(x.id)}">${e(x.name)}<select onchange="this.parentElement.querySelector('.resFirstWrap').style.display=this.value==='combo'?'':'none'">${[['','未配置'],['chair','足疗沙发'],['bed','按摩床'],['either','足疗沙发或按摩床 / Either'],['combo','分阶段沙发 + 按摩床'],['none','无需设备']].map(([v,n])=>`<option value="${v}" ${resRule(x)===v?'selected':''}>${n}</option>`).join('')}</select><span class="resFirstWrap" style="display:${resRule(x)==='combo'?'':'none'}">${escapeHTML(uiText("首阶段分钟","First stage minutes"))} <input class="resFirst" type="number" min="1" max="720" value="${resFirst(x)}" style="width:75px"></span></label>`).join('')}</div><button onclick="resSave()" class="btn-primary"><span data-ui-key=94>保存设置</span></button> <button onclick="resAdd()">${escapeHTML(uiText("新增设备","Add equipment"))}</button>`);}
  function resSave(){if(!requireMerchantPlan('business')||!canEditTimer())return;const next=resources().map(r=>{const row=[...el('extraBody').querySelectorAll('[data-rid]')].find(x=>x.dataset.rid===r.id);return {...r,name:row.querySelector('.resName').value.trim()||r.name,room:row.querySelector('.resRoom').value.trim()||r.room,enabled:row.querySelector('.resEnabled').checked};});const busy=resExisting().rows; if(next.some(r=>(!r.enabled||r.room!==resources().find(x=>x.id===r.id)?.room)&&busy.some(p=>p.resourceId===r.id&&p.end>Date.now())))return alert(uiText("设备仍有预留或服务，不能停用","Equipment has reservations or services and cannot be disabled."));state.resources=next;for(const row of el('resRules').children){const x=state.services.find(s=>s.id===row.dataset.sid);if(x){x.resourceRule=row.querySelector('select').value;if(x.resourceRule==='combo')x.resourceFirstMins=Math.max(1,Math.min(720,Number(row.querySelector('.resFirst')?.value)||45));}}saveState();closeModal('extraModal');renderResources();}
  function resAdd(){if(!canEditTimer())return;const name=prompt(uiText("设备名称","Equipment name"));if(!name?.trim())return;const type=prompt('设备类型：chair 或 bed','bed');if(!['chair','bed'].includes(type))return;state.resources=[...resources(),{id:crypto.randomUUID(),name:name.trim(),type,room:crypto.randomUUID(),enabled:true}];saveState();resSettings();}
  function resManual(id,kind){if(!canEditTimer())return;const a=(kind==='timer'?state.timers:state.appointments).find(x=>x.id===id);if(!a)return;const choices=resources().filter(r=>r.enabled!==false);const v=prompt(uiText("输入首阶段设备编号（留空自动）","Enter first-stage equipment ID (blank for automatic)")+'\n'+choices.map(r=>r.id+' : '+r.name).join('\n'),a.resourcePreferred||'');if(v===null)return;if(v&&!choices.some(r=>r.id===v))return alert(uiText("设备编号无效","Invalid equipment ID."));if(kind==='timer')return alert(uiText("进行中服务暂不支持重新分配，请在开钟前选择。","Reassignment during service is not supported. Select equipment before starting."));if(apCount(a)>1){apEdit(a.id);return;}const next={...a,resourcePreferred:v,resourcePreferences:[v]};const err=v?resAssignAppointment(next):'';if(!v)next.resourcePlan=[];if(err)return alert(err);Object.assign(a,next);saveState();renderAll();}
  let resourceBoardMarkup = '';
  let resourcePointerId = null;

  function displayResourcePickTime(time) {
    return regionalClock(time, zone(), displayRegion(), activeLocale === 'en');
  }

  // Leave the pressed control in place until its pointer gesture has finished.
  el('resourceBoard').addEventListener('pointerdown', event => {
    if (event.target.closest('button, [role="button"]')) resourcePointerId = event.pointerId;
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, event => {
      if (event.pointerId === resourcePointerId) resourcePointerId = null;
    });
  }
  window.addEventListener('blur', () => { resourcePointerId = null; });

  function renderResources(passive = false){const root=el('resourceBoard');if(!root || (passive && resourcePointerId !== null))return;const now=Date.now(),{rows,unknown}=resExisting(),e=escapeHTML;const gp=pendingGroupStart, p=pendingResourceStart, srv=p&&state.services.find(x=>x.id===p.serviceId), emp=p&&state.employees.find(x=>x.id===p.staffId), ap=p?.appointmentId&&state.appointments.find(x=>x.id===p.appointmentId), mins=ap?apDuration(ap):(srv?.duration>0?srv.duration:60); const combo=p&&isComboPick(p),mode=p?.mode||'split',first=resFirst(srv),mid=now+first*60000,end=now+mins*60000; const selection=p?`<div style="padding:14px;background:#eff6ff;border:2px solid #2563eb;border-radius:10px;margin-bottom:12px"><strong><span data-ui-key=95>请选择设备</span></strong><p>${e(emp?.name||'')} · ${e(srv?.name||'')} · ${mins} ${uiText('分钟','min')}</p>${combo?`<p><button class="${mode==='split'?'btn-primary':''}" onclick="comboMode('split')">${first}${uiText('分钟沙发',' min sofa')} + ${mins-first}${uiText('分钟床',' min bed')}</button> <button class="${mode==='chair'?'btn-primary':''}" onclick="comboMode('chair')">${uiText('全程沙发','Sofa for full session')}</button> <button class="${mode==='bed'?'btn-primary':''}" onclick="comboMode('bed')">${uiText('全程床','Bed for full session')}</button> <button class="${mode==='reverse'?'btn-primary':''}" onclick="comboMode('reverse')">${first}${uiText('分钟床',' min bed')} + ${mins-first}${uiText('分钟沙发',' min sofa')}</button></p><p ${mode==='bed'?'hidden':''}>${uiText('沙发：','Sofa: ')}${e(resources().find(r=>r.id===p.chair)?.name||uiText('未选择','Not selected'))} · ${e(displayResourcePickTime(mode==='reverse'?mid:now))} – ${e(displayResourcePickTime(['chair','reverse'].includes(mode)?end:mid))}</p>${mode!=='chair'?`<p>${uiText('按摩床：','Massage bed: ')}${e(resources().find(r=>r.id===p.bed)?.name||uiText('未选择','Not selected'))} · ${e(displayResourcePickTime(mode==='split'?mid:now))} – ${e(displayResourcePickTime(mode==='reverse'?mid:end))}</p>`:''}<button class="btn-success" onclick="comboConfirm()" ${(mode==='bed'||p.chair)&&(mode==='chair'||p.bed)?'':'disabled'}>${uiText('确认设备并开钟','Confirm equipment & start')}</button> <button onclick="comboConfirm(true)">${uiText('自动分配并开钟','Auto-assign & start')}</button>`:`<p>${uiText('点击可用设备立即开钟。','Select an available resource to start the timer.')}</p>`}<button onclick="cancelResourceStart()"><span data-ui-key=96>取消选择</span></button></div>`:'';const groupSelection=gp?groupResourceMarkup(gp):'';const allocationErrors=new Set();let hasSelectable=false;const markup=groupSelection+selection+(unknown.some(p=>p.end>now)?`<p style="color:#b45309">${uiText('存在未分配设备的旧记录，请先处理。','An older session has no assigned equipment. Please resolve it first.')}</p>`:'')+'<div class="res-grid">'+resources().map(r=>{const active=rows.find(p=>p.resourceId===r.id&&p.start<=now&&p.end>now),future=rows.filter(p=>p.resourceId===r.id&&p.start>now).sort((a,b)=>a.start-b.start)[0];const locked=r.room==='couple'&&rows.some(p=>p.start<=now&&p.end>now&&resources().find(z=>z.id===p.resourceId)?.room==='couple');const check=p?resAllocate({serviceId:p.serviceId,start:now,end:now+mins*60000,group:p.group,exclude:ap?[ap.id]:[],preferred:combo?(mode==='bed'? (r.type==='bed'?r.id:p.bed||'') : r.type==='chair'?r.id:(p.chair||'')):r.id,preferredBed:combo?(r.type==='bed'?r.id:(p.bed||'')):'',comboMode:combo?mode:''}):null;const unavailableReason=check?.error?.split("：")[0]||"";if(unavailableReason)allocationErrors.add(unavailableReason);const groupSelectable=gp&&groupTileCheck(gp,r), assigned=gp?gp.items.filter(i=>i.chair===r.id||i.bed===r.id).map(i=>state.employees.find(x=>x.id===i.staffId)?.name||i.staffId):[];const selectable=check&&!check.error&&check.plan.some(q=>q.resourceId===r.id)&&emp&&staffAvailable(emp)&&canEditTimer();if(selectable)hasSelectable=true;return `<div ${groupSelectable?`role="button" tabindex="0" data-rid="${e(r.id)}" onclick="groupTilePick(this.dataset.rid)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();groupTilePick(this.dataset.rid)}" style="cursor:pointer;outline:2px solid #16a34a"`:assigned.length?'style="outline:2px solid #2563eb"':''} class="res-tile ${active?'busy':locked?'locked':''}"><strong>${e(r.name)}</strong><div>${r.enabled===false?uiText('停用','Disabled'):active?e(active.label||uiText('已预留','Reserved'))+' · '+Math.ceil((active.end-now)/60000)+uiText(' 分钟',' min'):locked?uiText('双人房隐私预留','Couple-room privacy hold'):uiText('空闲','Available')}</div><small>${future?uiText('已预留：','Reserved: ')+e(displayStoreTime(future.start))+' · '+e(future.label||''):uiText('无后续预留','No upcoming reservation')}</small>${gp?`<div style="margin-top:8px">${assigned.length?'✓ '+e(assigned.join('、')):''} ${groupSelectable?' · '+uiText('点击分配','Click to assign'):' · '+uiText('当前不可选','Unavailable')}</div>`:''}${p?`<button style="width:100%;margin-top:10px" class="${selectable?'btn-success':'btn-outline'}" title="${e(unavailableReason)}" ${selectable?'':'disabled'} data-rid="${e(r.id)}" onclick="chooseResourceStart(this.dataset.rid)">${selectable?(combo?(p.chair===r.id||p.bed===r.id?'✓ 已选择':r.type==='bed'?uiText('选择按摩床','Select massage bed'):uiText('选择沙发','Select sofa')):uiText('选择并开钟','Select & start')):uiText('不可选','Unavailable')}</button>`:''}</div>`;}).join('')+'</div>';
    const reason = p && !hasSelectable && allocationErrors.size === 1
      ? `<p role="status">${e([...allocationErrors][0])}</p>` : '';
    const nextMarkup = reason + markup;
    if (resourceBoardMarkup !== nextMarkup) {
      root.innerHTML = nextMarkup;
      resourceBoardMarkup = nextMarkup;
    }
  }
  function resCalendar(){const bookings=new Map(state.appointments.map(a=>[a.id,a]));const day=apDate||todayStr(),lo=resEpoch(day,apHours().start),hi=resEpoch(day,apHours().end),{rows}=resExisting();const e=escapeHTML;el('apCalendar').innerHTML='<div style="overflow:auto"><table><thead><tr><th><span data-ui-key=97>设备</span></th><th>'+escapeHTML(uiText("预约 / 服务时间","Appointment / service time"))+'</th></tr></thead><tbody>'+resources().map(r=>`<tr><th>${e(r.name)}</th><td>${rows.filter(p=>p.resourceId===r.id&&p.start<hi&&p.end>lo).sort((a,b)=>a.start-b.start).map(p=>`<div class="tag tag-blue${apGroupClass(bookings.get(p.owner))}" style="margin:4px">${e(displayStoreTime(p.start))} – ${e(displayStoreTime(p.end))} · ${e(p.label||'')}</div>`).join('')||'空闲'}</td></tr>`).join('')+'</tbody></table></div>';}
  Object.assign(window,{resSettings,resSave,resAdd,resManual});


  const SQUARE_API = 'https://spa-pos-square-api.comfootmassage.workers.dev'; // Cloudflare Worker URL, no trailing slash
  const squarePendingKey='spa-square-pending-v1'; // Legacy-only payment recovery; pilot tenants cannot use Square.
  let squareBusy=false;
  async function squareCall(path,body){
    if(!legacyOwner()||!currentUser)throw Error('Square merchant connection unavailable');
    const token=await currentUser.getIdToken();
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),20000);
    sqTrace('Request '+path);
    try{const r=await fetch(SQUARE_API+path,{signal:controller.signal,method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-POS-Tenant':activeStoreCode},...(body===undefined?{}:{body:JSON.stringify(body)})});const j=await r.json();sqTrace(path+' HTTP '+r.status);if(!r.ok)throw Error(j.error||'Square error');return j;}
    catch(e){const msg=e.name==='AbortError'?'Worker timeout / 请求超时':e.message;sqTrace(path+' failed: '+msg);throw Error(msg);}finally{clearTimeout(timer);}
  }
  async function sqCloudBinding(){
    if(!legacyOwner()||!db)throw Error('Owner login required');
    let timer;try{const snap=await Promise.race([getDocFromServer(doc(db,'pos_systems','default_store','squareSettings','device_production')),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Firebase read timeout')),12000);})]);return snap.exists()?snap.data():null;}finally{clearTimeout(timer);}
  }
  async function sqShowCloud(node){
    try{const d=await sqCloudBinding();if(node)node.textContent='Firebase Production: '+(d?(d.deviceId?'已保存 / Saved\nDevice ID: '+d.deviceId+'\nLocation ID: '+d.locationId:'已解除绑定 / Unbound'):'无云端记录 / No cloud record')+'\n读取时间 / Read: '+new Date().toLocaleString();return {ok:true,data:d};}catch(e){if(node)node.textContent='Firebase: 无法验证 / Unavailable: '+e.message;return {ok:false};}
  }

  const sqEvents=[];
  function sqTrace(m){sqEvents.push(new Date().toLocaleTimeString()+' '+m);if(sqEvents.length>60)sqEvents.shift();for(const id of ['sqCheckoutTrace','sqGlobalTrace','sqDiagnosticTrace']){const node=el(id);if(node)node.textContent=sqEvents.join('\n');}}
  const sqMsg=m=>{el('squareStatus').textContent=m;sqTrace('Square status: '+m);};
  async function squareDiagnostics(){
    sqTrace('--- Diagnostics / 连接诊断 ---');
    sqTrace('Owner: '+legacyOwner()+' | Automatic: '+squareEnabled()+' | Cloud ready: '+(initialCloudLoaded&&cloudEnabled));
    try{const d=(await getDocFromServer(cloudDocRef)).data();sqTrace('Firestore read OK; revision '+d.ledgerRevision+'; pending '+Boolean(d.paymentPending)+'; schema '+d.operationalSchema+'/'+d.financialSchema);}catch(e){sqTrace('Firestore read failed: '+e.message);}
    const cloud=await sqShowCloud(el('sqCloudInfo'));sqTrace('Production cloud binding: '+(cloud.ok?(cloud.data?.deviceId||'No bound device'):'Unavailable'));
    try{const d=await squareCall('/device');sqTrace('Environment '+d.environment+'; device '+(d.deviceId||'UNBOUND')+'; source '+d.source+'; location match '+d.locationMatches);const l=await squareCall('/locations');sqTrace('Merchant location exists: '+Boolean(l.locations?.some(x=>x.id===d.locationId)));if(d.environment!=='production'||!d.deviceId||!d.locationMatches)throw Error('Production device configuration required');if(squareBusy||state.paymentPending)throw Error('Pending checkout: recover first; ping skipped');const j=await squareCall('/ping',{});const id=j.action?.id;if(!id)throw Error('No ping action ID');for(let i=0;i<12;i++){const r=await squareCall('/ping-status',{id});const status=r.action?.status;sqTrace('Terminal PING: '+status);if(status==='COMPLETED'||status==='CANCELED'||status==='FAILED')return;await new Promise(r=>setTimeout(r,2000));}sqTrace('PING not acknowledged within test window; connectivity unconfirmed');}catch(e){sqTrace('Diagnostic stopped: '+e.message);}
  }
  Object.assign(window,{squareDiagnostics});
  const sqRead=()=>JSON.parse(localStorage.getItem(squarePendingKey)||'null');
  const sqWrite=x=>localStorage.setItem(squarePendingKey,JSON.stringify(x));
  let finalizingKey=null, finalizingRecord=null;
  function paymentBanner(){const a=state.paymentPending;el('paymentNotice').hidden=!a;el('paymentNoticeText').textContent=a?uiText('订单','Order')+' '+a.key+' · $'+(a.cents/100).toFixed(2)+' · '+uiText('待核对','Pending reconciliation'):'';}
  async function squareCheckout(p){
    if(squareBusy||state.paymentPending)return;
    const cardCents=Math.round((p.payments.filter(x=>x.method==='银行卡').reduce((n,x)=>n+x.amount,0)+(el('coTipMethod').value==='银行卡'?tipTotal():0)+p.fee)*100);
    if(p.payments.some(x=>x.method!=='银行卡')||(tipTotal()>0&&el('coTipMethod').value!=='银行卡')){if(!confirm(uiText("请确认其他支付部分已收取或可核销；Square 仅收银行卡部分。","Confirm other tenders are received or redeemable.")))return;}
    if(!confirm(uiText("发送至 Square Terminal","Send to Square Terminal")+' $'+(cardCents/100).toFixed(2)+'?'))return;
    sqTrace('Checkout confirmed / 已确认银行卡金额 $'+(cardCents/100).toFixed(2));
    try{const d=await squareCall('/device');if(d.environment!=='production'||!d.deviceId||!d.locationMatches)throw Error('Production and matching bound device required / 请检查生产环境及设备绑定');}catch(e){return alert(e.message);}
    if(squareBusy||state.paymentPending||confirmedStartBusy||pendingCheckout!==p||p.signature!==checkoutSignature())return;
    const a={key:crypto.randomUUID(),cents:cardCents,bookingRewardRule:structuredClone(state.bookingRewardRule || {enabled:false}),cart:structuredClone(checkoutCart),purchases:structuredClone(purchaseGifts),enrollment:structuredClone(enrollment),tips:tipEntries(),tipMethod:el('coTipMethod').value,memberId:el('checkoutMemberSelect').value,date:el('entryDate').value||todayStr(),payments:p.payments,cardFee:p.fee,createdAt:Date.now()};
    if(a.cents<1||a.cents>100000)return alert(uiText("金额范围 $0.01–$1000","Amount must be $0.01–$1000."));
    squareBusy=true;
    try{sqTrace('Waiting for cloud saves / 等待云端同步');await saveQueue; if(cloudDirty)throw Error('Cloud changes are still queued for synchronization');sqTrace('Creating Firebase payment lock / 创建支付锁');
      await runTransaction(db,async tx=>{const snap=await tx.get(cloudDocRef);const d=snap.data();if(d.paymentConfig?.squareEnabled===false)throw Error('Square 已关闭');if(d.paymentPending||Number(d.ledgerRevision||0)!==ledgerRevision)throw Error('存在其他交易或账本已更新，请刷新');
        for(const it of a.cart.filter(x=>x.timerId)){if(d.operationalSchema===1){const rid='r_'+encodeURIComponent(it.timerId);if(!d.operationalIds?.timers?.includes(rid))throw Error('服务已不存在');const t=await tx.get(opRef('timers',rid));if(!t.exists()||t.data().record?.id!==it.timerId||!checkoutStaffMatches(it,t.data().record))throw Error(uiText('服务或业绩归属已变化，请重新打开结账。','The service or performance credit changed. Reopen checkout.'));}else if(!d.timers.some(t=>t.id===it.timerId))throw Error('服务已不存在');}
        tx.update(cloudDocRef,{paymentPending:a,ledgerRevision:ledgerRevision+1});});
      ledgerRevision++;state.paymentPending=a;sqTrace('Firebase payment lock committed / 支付锁成功');paymentBanner();closeModal('checkoutModal');await squareResume(a);
    }catch(e){sqTrace('Checkout stopped / 支付停止: '+e.message);alert(uiText('请核对交易，勿重复收费：','Reconcile the transaction; do not charge again: ')+e.message);}finally{squareBusy=false;paymentBanner();}
  }
  async function squareResume(a){
    if(!a.id){const j=await squareCall('/checkout',{key:a.key,cents:a.cents});a={...a,id:j.checkout.id};
      await runTransaction(db,async tx=>{const snap=await tx.get(cloudDocRef);if(snap.data().paymentPending?.key!==a.key)throw Error('Payment lock changed');tx.update(cloudDocRef,{paymentPending:a});});state.paymentPending=a;}
    for(let i=0;i<75;i++){const j=await squareCall('/status',{id:a.id,key:a.key});sqMsg(j.checkout.status);el('paymentNoticeText').textContent='Square: '+j.checkout.status;
      if(j.checkout.status==='CANCELED'){await squareRelease(a);return;}
      if(j.checkout.status==='COMPLETED'){if(!j.verified||j.checkout.amount_money.amount!==a.cents)throw Error('支付金额需人工核对');await squareRecord(a,j.checkout);return;}
      await new Promise(r=>setTimeout(r,4000));}throw Error('等待超时，请查询原交易');
  }
  async function squareRelease(a){await runTransaction(db,async tx=>{const snap=await tx.get(cloudDocRef);if(snap.data().paymentPending?.key!==a.key)throw Error('Payment lock changed');tx.update(cloudDocRef,{paymentPending:null,ledgerRevision:Number(snap.data().ledgerRevision||0)+1});tx.set(doc(cloudDocRef,'checkoutOrders',a.key),{...a,status:'canceled',recordedAt:serverTimestamp()});});const snap=await getDocFromServer(cloudDocRef);const hydrated=await hydrateLedger(cloudDocRef);mergeStateData(hydrated);ledgerRevision=hydrated.ledgerRevision;renderAll();}
  async function squareRecord(a,c){const snap=await getDocFromServer(cloudDocRef);const d=await hydrateLedger(cloudDocRef);if(d.paymentPending?.key!==a.key){if(d.orders.some(o=>o.squareCheckoutId===c.id)){mergeStateData(d);ledgerRevision=d.ledgerRevision;renderAll();return;}throw Error('Payment lock changed');}
    mergeStateData(d);ledgerRevision=d.ledgerRevision;finalizingKey=a.key;finalizingRecord={...a,status:'recorded',squareCheckoutId:c.id,squarePaymentIds:c.payment_ids};
    try{const ok=await finalizeOrderCheckout(a.payments,a.cardFee||0,c,a);if(!ok)throw Error('已收款，入账未确认；刷新后核对');}finally{finalizingKey=null;finalizingRecord=null;}
  }
  async function squareRecover(){if(squareBusy)return alert(uiText("正在查询","Searching"));if(localStorage.getItem(squarePendingKey))return alert(uiText("旧版浏览器有待核对交易，请先在 Square Dashboard 人工核对，不要重新收费","Legacy browser has pending transactions. Reconcile manually in Square Dashboard; do not charge again."));squareBusy=true;try{const snap=await getDocFromServer(cloudDocRef);const hydrated=await hydrateLedger(cloudDocRef);mergeStateData(hydrated);ledgerRevision=Number(hydrated.ledgerRevision||0);if(!state.paymentPending)return alert(uiText("没有待核对交易","No payment pending reconciliation."));await squareResume(state.paymentPending);}catch(e){alert(e.message);}finally{squareBusy=false;paymentBanner();}}
  async function squareCancel(){if(squareBusy)return alert(uiText("正在查询，请等待或刷新后取消","Query in progress. Wait or refresh before cancelling."));const a=state.paymentPending;if(!a?.id)return alert(uiText("请先查询原交易","Check the original transaction first."));squareBusy=true;try{const j=await squareCall('/cancel',{id:a.id,key:a.key});if(j.checkout.status==='CANCELED')await squareRelease(a);else alert(uiText("取消未确认，请继续查询","Cancellation not confirmed. Continue checking."));}catch(e){alert(e.message);}finally{squareBusy=false;paymentBanner();}}
  async function squareTransactions(){try{const docs=await getDocsFromServer(collection(cloudDocRef,'checkoutOrders'));alert(docs.docs.map(x=>{const a=x.data();return x.id+' | $'+(a.cents/100).toFixed(2)+' | '+systemStatus(a.status,activeLocale);}).join('\n')||'暂无交易');}catch(e){alert(e.message);}}
  function sqRenderDeviceList(result,node,input){
    if(!node)return;
    node.replaceChildren();
    const add=(parent,tag,text)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
    if(result.partial)add(node,'p','部分结果 / Partial results: page limit reached');
    if(!result.devices?.length)add(node,'p','未找到当前门店的已配对记录。请检查 Square 商家、门店及配对状态。 / No paired records found for this location.');
    for(const d of result.devices||[]){
      const card=add(node,'div','');card.style.cssText='border:1px solid var(--border);border-radius:10px;padding:12px;margin:8px 0;display:grid;gap:6px;overflow-wrap:anywhere';
      add(card,'strong',d.name);
      add(card,'small','PAIRED · '+d.locationId);
      add(card,'div','Device ID: '+d.deviceId);
      add(card,'div','Device Code ID: '+d.id);
      if(result.current?.deviceId===d.deviceId)add(card,'strong',result.current.source==='saved'?'当前云端绑定 / Current cloud binding':'当前旧版配置 / Current legacy configuration');
      for(const [label,value] of [['复制 Device ID / Copy',d.deviceId],['复制配对记录 ID / Copy code ID',d.id]]){
        const b=add(card,'button',label);b.type='button';b.onclick=async()=>{try{await navigator.clipboard.writeText(value);b.textContent='已复制 / Copied';}catch(e){alert(value);}};
      }
      const b=add(card,'button','选择并保存至 Firebase / Select & save');b.type='button';b.className='btn-primary';
      b.onclick=()=>{if(sqDeviceBusy||squareBusy||state.paymentPending||!legacyOwner())return;input.value=d.id;sqDeviceAction('bind');};
    }
  }
  let sqDeviceBusy=false;
  async function sqDeviceAction(action){
    if(sqDeviceBusy||squareBusy||state.paymentPending||!legacyOwner())return;
    const info=el('sqDeviceInfo'),pair=el('sqPairInfo'),input=el('sqPairId');if(!info||!pair||!input)return;
    sqDeviceBusy=true;const buttons=Array.from(info.closest('section').querySelectorAll('button'));buttons.forEach(b=>b.disabled=true);
    const cloudNode=el('sqCloudInfo');
    try{
      const cloudTask=sqShowCloud(cloudNode);
      if(action==='refresh')await cloudTask;
      else await cloudTask;
      if(action==='list'){const node=el('sqDeviceList');if(node)node.textContent='正在查询 / Loading…';try{const result=await squareCall('/device-list');sqRenderDeviceList(result,node,input);pair.textContent='';}catch(e){if(node)node.textContent='查询失败 / Discovery failed: '+e.message;throw e;}}
      if(action==='migrate'){if(!input.value.trim())throw Error('请输入原配对记录 ID / Enter original device code ID');if(!confirm(uiText("迁移已配对设备至 Firebase？","Migrate existing device?")))return;const j=await squareCall('/device-migrate',{id:input.value.trim()});const v=await sqShowCloud(cloudNode);if(!v.ok||v.data?.deviceId!==j.deviceId)throw Error('Cloud verification unavailable; refresh before retry');pair.textContent='迁移并验证成功 / Migration verified';}
      if(action==='test'){const j=await squareCall('/locations');pair.textContent='Locations API OK: '+(j.locations||[]).map(x=>x.name).join(', ');}
      if(action==='pair'){const j=await squareCall('/pair',{});const c=j.device_code;input.value=c.id;pair.textContent='配对码 / Code: '+c.code+'\n状态 / Status: '+c.status+'\n在实体 Terminal 选择 Device Code 登录。';}
      if(action==='status'){if(!input.value.trim())throw Error('请输入配对记录 ID / Enter device code ID');const j=await squareCall('/pair-status',{id:input.value.trim()});pair.textContent='状态 / Status: '+j.device_code.status+'\nDevice ID: '+(j.device_code.device_id||'—');}
      if(action==='bind'){if(!input.value.trim())throw Error('请选择设备或输入配对记录 ID / Select a device or enter its code ID');if(!confirm(uiText("将此已配对设备设为收款设备？","Use this terminal?")))return;const j=await squareCall('/device-bind',{id:input.value.trim()});const v=await sqShowCloud(cloudNode);if(!v.ok||v.data?.deviceId!==j.deviceId)throw Error('Binding not independently verified; refresh before retry');pair.textContent='云端绑定已验证 / Binding verified';const node=el('sqDeviceList');if(node)node.textContent='绑定已保存。再次查询可刷新设备列表。 / Saved. Find devices again to refresh the list.';}
      if(action==='unbind'){if(!confirm(uiText("解除网站绑定？不会退出实体设备。","Unbind from POS?")))return;await squareCall('/device-unbind',{});const v=await sqShowCloud(cloudNode);if(!v.ok||!v.data||v.data.deviceId)throw Error('Unbind not independently verified');pair.textContent='已解除网站绑定 / Unbound';}
      const d=await squareCall('/device');info.textContent='环境 / Environment: '+d.environment+'\nLocation ID: '+d.locationId+'\n设备 / Device: '+(d.deviceId||'未绑定 / Unbound')+'\n来源 / Source: '+d.source+(d.locationMatches?'':'\n门店不匹配 / Location mismatch');
    }catch(e){pair.textContent='错误 / Error: '+e.message;if(action==='refresh'||action==='list')info.textContent='Worker 状态未确认 / Worker status unverified: '+e.message+'\nFirebase binding is shown separately.';await sqShowCloud(cloudNode);}finally{sqDeviceBusy=false;buttons.forEach(b=>b.disabled=false);}
  }
  function squareSetup(){openPaymentSettings();}
  Object.assign(window,{sqDeviceAction});

  Object.assign(window,{squareRecover,squareCancel,squareSetup,squareTransactions});

  document.addEventListener('click',e=>{if(!state.paymentPending&&!squareBusy)return;const b=e.target.closest('button,input,select,textarea,[onclick]');if(!b||!b.closest('#appContainer,.modal-backdrop'))return;const action=b.getAttribute('onclick')||'';if(/^(squareRecover|squareCancel|squareTransactions|logout|closeModal)\(/.test(action))return;e.preventDefault();e.stopImmediatePropagation();},true);
  document.getElementById('loginLocale').onchange=e=>{setLoginLocale(e.target.value);};
  loginEl('staffStore').value=localStorage.getItem('posStaffStore')||'';
  let v4Arrival=null;
  function scheduleInfo(emp,day){
    const h=apHours(), cfg=emp.schedule||{}, dow=new Date(day+'T12:00:00Z').getUTCDay();
    const special=(cfg.ranges||[]).filter(r=>r.from<=day&&day<=r.to).at(-1), rule=special||cfg.days?.[day]||cfg.week?.[dow]||{kind:'work',start:h.start,end:h.end};
    const start=rule.start||h.start,end=rule.end||h.end;
    const full=(emp.leaves||[]).some(l=>l.date===day&&apMin(l.start)<=apMin(start)&&apMin(l.end)>=apMin(end));
    return {...rule,start,end,kind:full?'leave':rule.kind,source:full?'全天请假':special?'指定日期':cfg.days?.[day]?'单日班表':cfg.week?.[dow]?'每周固定':'默认营业时间'};
  }
  function scheduleOrder(day){const ids=state.dispatchDays?.[day]||state.employees.map(e=>e.id);return [...ids,...state.employees.map(e=>e.id).filter(id=>!ids.includes(id))].map(id=>state.employees.find(e=>e.id===id)).filter(Boolean);}
  function apStaffScheduled(emp,day){return employeeProvider(emp)&&scheduleInfo(emp,day).kind==='work';}
  function apStaffOffAllDay(emp,day){return !apStaffScheduled(emp,day);}
  function apStaffColumns(day){return scheduleOrder(day).filter(e=>apStaffScheduled(e,day));}
  function dutyInfo(emp,day,time,duration=1){if(!employeeProvider(emp))return {status:'休息日',reason:'离职或非服务人员',rule:scheduleInfo(emp,day)};const r=scheduleInfo(emp,day),start=apMin(time),end=start+duration;let status='空闲';if(r.kind==='leave')status='休假';else if(r.kind!=='work')status='休息日';else if(start<apMin(r.start))status='未到班';else if(end>apMin(r.end))status='已下班';else if((emp.leaves||[]).some(l=>l.date===day&&apMin(l.start)<end&&apMin(l.end)>start)||(emp.schedule?.partial||[]).some(l=>l.from<=day&&day<=l.to&&apMin(l.start)<end&&apMin(l.end)>start))status='休息中';return {status,rule:r,reason:({'空闲':'工作时段内','休假':'全天请假','休息日':'班表设为休息','未排工':'今日排工名单未勾选','未到班':'尚未上班','已下班':'超出工作时段','休息中':'部分时间请假'})[status]};}
  function apStaffLeaveAt(emp,day,time,duration){return dutyInfo(emp,day,time,duration).status!=='空闲';}
  function v4Staff(day){return apStaffColumns(day).filter(e=>apStaffScheduled(e,day));}
  function apBlockDetails(a){
    const lines=[], genders=apGenderSlots(a), rooms=apRoomPrefs(a), names=new Map(resources().map(r=>[r.id,r.name]));
    if (a.bookingWaveCount>1) lines.push(uiText('批次','Wave')+' '+a.bookingWave+'/'+a.bookingWaveCount);
    for(let i=0;i<apCount(a);i++){
      const g=genders[i]?.genderPreference, room=rooms[i], parts=[];
      if(g==='male'||g==='female')parts.push(g==='male'?uiText('男技师','Male'):uiText('女技师','Female'));
      if(room)parts.push(uiText('房间','Room')+': '+(names.get(room)||room));
      if(parts.length)lines.push((apCount(a)>1?uiText('顾客','Guest')+' '+(i+1)+': ':'')+parts.join(' · '));
    }
    if(String(a.note||'').trim())lines.push(uiText('备注','Note')+': '+a.note);
    return lines;
  }
  function apGenderSlots(a) {
    const rooms = apRoomPrefs(a);
    return Array.from({length:apCount(a)},(_,index) => ({
      ...a,
      staffId:index ? '' : a.staffId || '',
      staffName:index ? '待分配' : a.staffName || '待分配',
      genderPreference:Array.isArray(a.genderPreferences) ? a.genderPreferences[index] || '' : a.genderPreference || '',
      resourcePreferred:rooms[index],
      ...a.guestArrangements?.[index]
    }));
  }
  function apMatchSlots(slots,staff,eligible=v4Eligible) {
    const used = new Map();
    function match(slot,seen) {
      for (const employee of staff) {
        if (seen.has(employee.id) || !eligible(employee,slot)) continue;
        seen.add(employee.id);
        if (!used.has(employee.id) || match(used.get(employee.id),seen)) {
          used.set(employee.id,slot);
          return true;
        }
      }
      return false;
    }
    return slots.every(slot => match(slot,new Set())) ? used : null;
  }
  function v4Eligible(e,a){return (!a.staffId||a.staffId===e.id)&&(!a.genderPreference||a.genderPreference===e.gender)&&!(a.excludedStaffIds||[]).includes(e.id)&&!apStaffLeaveAt(e,a.date,a.time,apDuration(a));}
  function scheduleCapacity(day,t){return v4Staff(day).filter(e=>!apStaffLeaveAt(e,day,apTime(t),15)).length;}
  let scheduleDay='', scMulti=false, scSelected=new Set(), scDraft=new Map();
  const scKey=(id,day)=>JSON.stringify([id,day]);
  function scKind(emp,day){return scDraft.get(scKey(emp.id,day))||(scheduleInfo(emp,day).kind==='leave'?'leave':apStaffScheduled(emp,day)?'work':'off');}
  function scKeys(){return scheduleOrder(scheduleDay).flatMap(e=>Array.from({length:7},(_,i)=>scKey(e.id,scheduleDate(scheduleDay,i))));}
  function scToggle(keys){if(keys.every(k=>scSelected.has(k)))keys.forEach(k=>scSelected.delete(k));else keys.forEach(k=>scSelected.add(k));scRender();}
  function scClick(id,day){const k=scKey(id,day);if(scMulti){scToggle([k]);return;}const emp=state.employees.find(e=>e.id===id), kinds=['work','off','leave'];scDraft.set(k,kinds[(kinds.indexOf(scKind(emp,day))+1)%3]);scRender();}
  function scApply(kind){if(!scSelected.size)return;for(const k of scSelected)scDraft.set(k,kind);scSelected.clear();scRender();}
  function scSave(){if(!canEditTimer()||!scDraft.size)return Promise.resolve(false);const changes=[...scDraft].map(([k,kind])=>[...JSON.parse(k),kind]);const ids=[...new Set(changes.map(x=>x[0]))];return scheduleCommit(ids,emp=>{for(const [id,day,kind] of changes.filter(x=>x[0]===emp.id)){const r=scheduleInfo(emp,day),h=apHours();(emp.schedule.ranges??=[]).push({from:day,to:day,kind,start:kind==='work'&&r.kind==='work'?r.start:h.start,end:kind==='work'&&r.kind==='work'?r.end:h.end});}},'批量排班 '+changes.length+' 格');}
  function scRender(){shiftRender();}
  let scNavBusy=false,scNavUnsynced=false,scSaving=false;
  function scStatus(msg){const n=el('scSaveStatus');if(n)n.textContent=systemMessage(msg,activeLocale);}
  function scLoadAdvanced(){const ids=[...el('scEmployees').selectedOptions].map(o=>o.value),day=el('scFrom').value;if(!ids.length||!day)return;const rows=ids.map(id=>scheduleInfo(state.employees.find(e=>e.id===id),day));const r=rows[0];if(rows.every(x=>x.kind===r.kind&&x.start===r.start&&x.end===r.end)){el('scKind').value=r.kind;el('scStart').value=r.start;el('scEnd').value=r.end;scStatus('当前有效班表 / Effective schedule');}else scStatus('所选员工班表不同 / Mixed schedules');}
  window.scLoadAdvanced=scLoadAdvanced;
  function scNavigationPrompt(day){const old=el('scWeekDate');if(old)old.value=scheduleDay;const dlg=document.createElement('dialog');dlg.style.cssText='border:1px solid #dbe3ec;border-radius:16px;padding:24px;max-width:min(440px,90vw);color:var(--text);background:var(--card,#fff)';dlg.innerHTML=`<h3 style="margin-top:0"><span data-ui-key=99>排班尚未保存</span></h3><p>${uiText("是否保存当前排班后切换日期？","Save the current schedule before changing dates?")}</p><div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn-primary" data-action="save"><span data-ui-key=100>保存并切换</span></button><button data-action="discard">${uiText("不保存，直接切换","Discard and switch")}</button><button data-action="cancel"><span data-ui-key=101>取消</span></button></div><p data-message style="font-size:13px"></p>`;document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove());dlg.addEventListener('cancel',ev=>{if(scNavBusy)ev.preventDefault();});dlg.querySelector('[data-action=cancel]').onclick=()=>dlg.close();dlg.querySelector('[data-action=discard]').onclick=()=>{scDraft.clear();scSelected.clear();scNavUnsynced=false;dlg.close();openStaffSchedule(day);};dlg.querySelector('[data-action=save]').onclick=async()=>{if(scNavBusy)return;scNavBusy=true;dlg.querySelectorAll('button').forEach(b=>b.disabled=true);try{const ok=await (scDraft.size?scSave():saveState());if(ok){scNavUnsynced=false;dlg.close();openStaffSchedule(day);}else{scNavUnsynced=!scDraft.size;dlg.querySelector('[data-message]').textContent=scDraft.size?uiText("保存未完成，请确认预约冲突后重试。","Save incomplete. Check appointment conflicts and retry."):uiText("云端尚未确认保存，请重试。","Cloud save not confirmed. Please retry.");}}catch(err){scNavUnsynced=!scDraft.size;dlg.querySelector('[data-message]').textContent=uiText("保存未完成，请重试。","Save incomplete. Please retry.");}finally{scNavBusy=false;dlg.querySelectorAll('button').forEach(b=>b.disabled=false);}};dlg.showModal();}
  function openStaffSchedule(day){shiftOpen(day);}
  function scheduleDate(day,n){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
  function scheduleMove(n){openStaffSchedule(scheduleDate(scheduleDay,n));}
  function scheduleCell(id,day){openStaffSchedule(day);if(!el('scEmployees'))return;el('scEmployees').closest('details').open=true;for(const o of el('scEmployees').options)o.selected=o.value===id;const r=scheduleInfo(state.employees.find(e=>e.id===id),day);el('scKind').value=r.kind;el('scStart').value=r.start;el('scEnd').value=r.end;}
  async function scheduleCommit(ids,apply,detail){
    if(scSaving||!canEditTimer())return false;
    if(!navigator.onLine||!cloudEnabled||!initialCloudLoaded||cloudDirty||savePendingCount||confirmedStartBusy||squareBusy||state.paymentPending||remoteRefreshRunning){alert(uiText("请先完成云端同步再保存排班","Sync pending changes first"));return false;}
    const session=sessionVersion,target=cloudDocRef,store=activeStoreCode;
    const before=structuredClone(state.employees),beforeDispatch=structuredClone(state.dispatchDays||{});
    let expected,dispatch;
    try{
      for(const emp of state.employees.filter(e=>ids.includes(e.id))){emp.schedule??={};apply(emp);}
      const conflicts=state.appointments.filter(a=>a.status==='已预约'&&a.date>=todayStr()&&v4Capacity(a));
      if(conflicts.length&&!confirm(uiText("现有预约可能受影响，不会自动取消。仍保存？数量：","Existing appointments may be affected but will not be automatically canceled. Save anyway? Count:")+' '+conflicts.length))return false;
      expected=new Map(state.employees.filter(e=>ids.includes(e.id)).map(e=>[e.id,structuredClone(e.schedule)]));dispatch=structuredClone(state.dispatchDays||{});
    }finally{state.employees=before;state.dispatchDays=beforeDispatch;}
    const days=Object.keys(dispatch).filter(day=>!syncEqual(dispatch[day],beforeDispatch[day]));
    scSaving=true;confirmedStartBusy=true;const btn=el('scAdvancedSave');if(btn)btn.disabled=true;scStatus('正在独立保存排班 / Saving schedule…');
    try{
      const refs=ids.map(id=>doc(db,'businesses',store,'employees',id));
      const dayRefs=days.map(day=>doc(db,'businesses',store,'dispatchDays','r_'+encodeURIComponent(day)));
      const operationId=crypto.randomUUID();
      const receipt=doc(db,'businesses',store,'operationReceipts',operationId);
      const rev=await trackReceipt('schedule',operationId,()=>commitSchedule({run:fn=>runTransaction(db,fn),target,receipt,operationId,refs,dayRefs,ids,days,before,beforeDispatch,expected,dispatch,detail,equal:syncEqual,timestamp:serverTimestamp,authorized:()=>session===sessionVersion&&store===activeStoreCode&&currentUser?.uid===ADMIN_UID}));
      if(session!==sessionVersion)return false;
      const docs=await Promise.all([...refs,...dayRefs].map(ref=>getDocFromServer(ref)));
      if(session!==sessionVersion)return false;
      if(docs.some((row,i)=>!row.exists()||!syncEqual(i<ids.length?row.data().schedule:row.data().record,i<ids.length?expected.get(ids[i]):dispatch[days[i-ids.length]])))throw Error('云端班表已变化 / Server verification differs');
      for(const data of [state,lastSyncedState])if(data){for(const e of data.employees||[])if(expected.has(e.id))e.schedule=structuredClone(expected.get(e.id));for(const day of days)(data.dispatchDays??={})[day]=structuredClone(dispatch[day]);}
      ledgerRevision=Math.max(ledgerRevision,rev);scDraft.clear();scSelected.clear();scNavUnsynced=false;renderAll();scRender();scStatus('✓ 云端已保存并核对 / Saved and verified · '+new Date().toLocaleString('en-US',{timeZone:state.storeZone||'America/Los_Angeles'}));return true;
    }catch(err){if(session===sessionVersion){scNavUnsynced=true;scStatus('⚠ '+err.message);alert(uiText("排班未确认，请刷新核对后再试","Schedule not verified. Refresh and check before retrying.")+': '+err.message);}return false;}
    finally{scSaving=false;if(btn)btn.disabled=false;if(session===sessionVersion){confirmedStartBusy=false;remoteRefreshRequested=true;refreshCloudFromServer(session);}}
  }
  function scheduleSave(){if(!canEditTimer()||scSaving)return;const ids=[...el('scEmployees').selectedOptions].map(o=>o.value),from=el('scFrom').value,to=el('scTo').value,kind=el('scKind').value,start=el('scStart').value,end=el('scEnd').value,weekly=el('scWeekly').checked,note=el('scNote').value;if(!ids.length||!from||!to||from>to||!start||!end||start>=end)return alert(uiText("请选择员工及有效日期时间","Select an employee and valid dates and times."));if(weekly&&kind==='partial')return alert(uiText("部分请假请使用日期范围","Use a date range for partial leave."));scheduleCommit(ids,emp=>{const c=emp.schedule,r={kind,start,end,note};if(weekly){c.week??={};c.week[new Date(from+'T12:00:00Z').getUTCDay()]=r;}else if(kind==='partial'){(c.partial??=[]).push({...r,from,to});}else{(c.ranges??=[]).push({...r,from,to});}},from+' – '+to+' '+kind);}
  function scheduleClearDay(partial){const ids=[...el('scEmployees').selectedOptions].map(o=>o.value),day=el('scFrom').value;if(!ids.length||!day||!confirm(day+"\n"+(partial?uiText("仅清除所选员工在指定日期的高级部分请假？其他日期不变。","Clear only advanced partial leave for selected employees on the specified date? Other dates remain unchanged."):uiText("仅清除所选员工在指定日期的特殊班表？其他日期不变。","Clear only special schedules for selected employees on the specified date? Other dates remain unchanged."))))return;scheduleCommit(ids,emp=>{const key=partial?'partial':'ranges';emp.schedule[key]=(emp.schedule[key]||[]).flatMap(r=>{if(!(r.from<=day&&day<=r.to))return [r];const out=[];if(r.from<day)out.push({...r,to:scheduleDate(day,-1)});if(day<r.to)out.push({...r,from:scheduleDate(day,1)});return out;});if(!partial&&emp.schedule.days)delete emp.schedule.days[day];},'清除排班规则 '+day);}
  window.scheduleClearDay=scheduleClearDay;
  function scheduleCopy(){const ids=[...el('scEmployees').selectedOptions].map(o=>o.value);if(!ids.length)return alert(uiText("请选择员工","Select an employee."));scheduleCommit(ids,emp=>{const c=emp.schedule;const rules=Array.from({length:7},(_,i)=>(()=>{const {source,...rule}=scheduleInfo(emp,scheduleDate(scheduleDay,i-7));return {...rule,from:scheduleDate(scheduleDay,i),to:scheduleDate(scheduleDay,i)};})());(c.ranges??=[]).push(...rules);},'复制上周班表 '+scheduleDay);}
  function scSetMulti(){scMulti=!scMulti;scSelected.clear();scRender();}
  function scClearSelection(){scSelected.clear();scRender();}
  function scSetAllWork(){scKeys().forEach(k=>scDraft.set(k,'work'));scRender();}
  function scUndo(){scDraft.clear();scSelected.clear();scRender();}
  Object.assign(window,{openStaffSchedule,scheduleMove,scheduleCell,scheduleSave,scheduleCopy,scClick,scToggle,scKeys,scApply,scSave,scRender,scheduleOrder,scheduleDate,scKey,scSetMulti,scClearSelection,scSetAllWork,scUndo});
  function v4Capacity(a,appointments=state.appointments,staff=v4Staff(a.date)) {
    const rows = appointments.filter(x => x.id!==a.id && x.date===a.date && x.status==='已预约').concat(a);
    const slots = rows.flatMap(apGenderSlots);
    for (let t=apMin(a.time); t<apMin(a.time)+apDuration(a); t+=15) {
      const concurrent = slots.filter(x => apMin(x.time)<=t && apMin(x.time)+apDuration(x)>t);
      if (!apMatchSlots(concurrent,staff)) {
        const missingGender = concurrent.some(x => x.genderPreference) && staff.some(e => !e.gender);
        return '该时段符合偏好的技师不足 / Insufficient eligible staff: '+apTime(t)
          +(missingGender?'。部分技师未设置性别，请在技师详情中设置 / Some staff have no gender configured.':'');
      }
    }
    return '';
  }
  function rowsForDay(all){return all.filter(a=>a.date===apDate);}
  function v4Calendar(root,rows){
    const e=escapeHTML,h=apHours(),lo=apMin(h.start),hi=apMin(h.end),height=(hi-lo)/15*28;
    const cols=[{id:'',name:h.name||'门店 / Store'},...apStaffColumns(apDate)], outside=[];
    const widths = [];
    let html=`<div class="ap-head"><span data-ui-key=102>时间</span></div>`;
    for(const c of cols){const off=c.id&&!apStaffScheduled(c,apDate),r=c.id?scheduleInfo(c,apDate):null;html+=`<div class="ap-head ${off?'ap-staff-off':''}">${e(c.name)}<br><small>${!c.id?'未分配 / Unassigned':off?'休息 / Off':e(r.start+'–'+r.end)}</small></div>`;}
    html+='<div class="ap-rail">';for(let t=lo;t<hi;t+=15)html+=`<div class="ap-time">${apTime(t)}</div>`;html+='</div>';
    for(const c of cols){const off=c.id&&!apStaffScheduled(c,apDate), tracks=[];
      const list=rows.filter(a=>(a.staffId||'')===c.id).sort((a,b)=>apMin(a.time)-apMin(b.time));
      for(const a of list){if(apMin(a.time)<lo||apMin(a.time)+apDuration(a)>hi){outside.push(a);continue;}let track=tracks.find(l=>l.every(x=>apMin(x.time)+apDuration(x)<=apMin(a.time)));if(!track){track=[];tracks.push(track);}track.push(a);}
      widths.push(tracks.length>1 ? `minmax(max(var(--ap-col),${tracks.length*115}px),1fr)` : 'minmax(var(--ap-col),1fr)');
      html+=`<div class="ap-lane ${off?'ap-lane-off':''}" data-staff="${e(c.id)}" style="height:${height}px" ${off?'aria-disabled="true"':'onclick="apNamedClick(event)" ondragover="event.preventDefault()" ondrop="apNamedDrop(event)"'}>`;
      if(c.id&&!off)for(let t=lo;t<hi;t+=15)if(apStaffLeaveAt(c,apDate,apTime(t),15))html+=`<div style="position:absolute;top:${(t-lo)/15*28}px;height:28px;width:100%;background:#e2e8f0;pointer-events:none"></div>`;
      tracks.forEach((track,j)=>track.forEach(a=>{const w=100/Math.max(1,tracks.length),staffLabel=appointmentStaffLabel(a),countdown=appointmentCountdownMarkup(a);html+=`<div class="ap-block${apGroupClass(a)}${staffLabel&&apDuration(a)===15?' ap-short-assignment':''}" title="${e([a.custName,staffLabel,a.custPhone,a.time,a.serviceName,...apBlockDetails(a)].filter(Boolean).join('\n'))}" draggable="${!off&&a.status!=='已开钟'}" data-id="${e(a.id)}" ${off?'':`tabindex="0" role="button" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();apEdit(this.dataset.id)}" ondragstart="apDragStart(event)" onclick="event.stopPropagation();apEdit(this.dataset.id)"`} style="top:${(apMin(a.time)-lo)/15*28}px;height:${Math.max(26,apDuration(a)/15*28-2)}px;left:${j*w}%;width:calc(${w}% - 3px);background:${apColor(a)};${off?'opacity:.65;cursor:not-allowed':''}"><div class="ap-block-heading"><b>${e(a.custName||'未知')} · ${apCount(a)}人</b>${countdown}</div>${staffLabel?'<span class="ap-assigned-staff">'+e(staffLabel)+'</span>':''}${a.custPhone?e(a.custPhone)+'<br>':''}${e(a.time)} · ${e(a.serviceName||'待定')}<br>${e(a.status)}${a.groupId?' · #'+e(a.groupIndex||''):''}${apBlockDetails(a).map(line=>'<br><span style="white-space:pre-wrap;overflow-wrap:anywhere">'+e(line)+'</span>').join('')}</div>`; }));html+='</div>';
    }
    outside.push(...rows.filter(a=>a.staffId&&!cols.some(c=>c.id===a.staffId)));root.innerHTML=`<div class="ap-scroll" tabindex="0" role="region" aria-label="${e(uiText('预约时间表','Appointment timetable'))}">
      <div class="ap-grid" style="grid-template-columns:var(--ap-rail) ${widths.join(' ')}">${html}</div></div>`
      + (outside.length ? '<div class="ap-review-list">'+outside.map(a=>`<button data-id="${e(a.id)}" onclick="apEdit(this.dataset.id)">${e(uiText('需核对','Review'))} · ${e(a.time)} ${e(a.custName)} ${appointmentCountdownMarkup(a)}</button>`).join('')+'</div>' : '');
  }
  function apNamedClick(ev){if(ev.target!==ev.currentTarget||!canEditTimer())return;const id=ev.currentTarget.dataset.staff,t=apMin(apHours().start)+Math.floor((ev.clientY-ev.currentTarget.getBoundingClientRect().top)/28)*15;if(t<apMin(apHours().start)||t>=apMin(apHours().end))return;const emp=state.employees.find(x=>x.id===id);if(id&&(!emp||!apStaffScheduled(emp,apDate)||apStaffLeaveAt(emp,apDate,apTime(t),15)))return; if(!id&&!scheduleCapacity(apDate,t))return;apEdit(null,apTime(t),id);}
  async function apNamedDrop(ev){if(!moduleReady())return;ev.preventDefault();if(!canEditTimer())return;const a=state.appointments.find(x=>x.id===ev.dataTransfer.getData('text/plain'));if(!a||a.status==='已开钟')return;const staffId=ev.currentTarget.dataset.staff,emp=state.employees.find(x=>x.id===staffId),time=apTime(apMin(apHours().start)+Math.max(0,Math.round((ev.clientY-ev.currentTarget.getBoundingClientRect().top-(apDrag?.offset||0))/28))*15);apDrag=null;const next={...a,date:apDate,time,staffId,staffName:emp?.name||'待分配',requestedStaffId:a.requestedStaffId===staffId?staffId:''};if(staffId&&(!emp||!v4Eligible(emp,next)))return alert(uiText("员工不符合预约要求或该时段未上班","Staff unavailable or ineligible"));const err=apValidate(next);if(err)return alert(err);Object.assign(a,next);renderAppointments();const saved=await saveModule('appointment');renderAll();if(!saved)alert(uiText("预约尚未确认云端保存","Cloud save not confirmed"));}
  Object.assign(window,{apNamedClick,apNamedDrop});

  function startApptTimer(id){const a=state.appointments.find(x=>x.id===id);if(!canEditTimer()||!a||a.status!=='已预约'||a.date!==todayStr())return alert(uiText("仅当天预约可开钟","Only today’s appointments can be started."));returnToOverviewAfterStart=false;v4Arrival=null;groupStaffSelection.clear();groupDraft=null;pendingGroupStart=null;pendingResourceStart=null;renderGroupEntry();if(apCount(a)===1&&a.staffId&&a.serviceId){const emp=state.employees.find(e=>e.id===a.staffId);if(!emp||!v4Eligible(emp,{...a,time:storeHour()})||!staffAvailable(emp))return alert(uiText("指定技师当前不可用","Assigned therapist unavailable"));startServiceTimer(a.serviceId,a.staffId,a);return;}v4Arrival=id;
    for (const slot of apGenderSlots({...a,time:storeHour()})) {
      const employee = state.employees.find(e => e.id===slot.staffId);
      if (employee && staffAvailable(employee) && v4Eligible(employee,slot)) groupStaffSelection.add(String(employee.id));
    }
    renderDispatch();apCloseEditor();showDispatchBoard();goWorkflowPanel('dispatchPanel');
    if (groupStaffSelection.size===apCount(a)) v4Group();
  }
  let pendingGroupStart=null, groupDraft=null, groupStarting=false;
  function v4Group(first){
    if (!requireMerchantPlan('business')) return;
    if(!canEditTimer()||groupStarting)return;
    const a=state.appointments.find(x=>x.id===v4Arrival);
    if(first)groupStaffSelection.add(String(first));
    const ids=dispatchList().filter(x=>groupStaffSelection.has(String(x.e.id))&&staffAvailable(x.e)&&(!a||apGenderSlots(a).some(g=>v4Eligible(x.e,{...g,time:storeHour()})))).map(x=>x.e.id);
    if(!ids.length){if(a){goWorkflowPanel('dispatchPanel');return;}return alert(uiText("请先勾选空闲技师","Select available therapists first."));}
    const slots = a ? apGenderSlots({...a,time:storeHour()}) : [];
    const assigned = a && ids.length === slots.length ? apMatchSlots(slots,state.employees.filter(e=>ids.includes(e.id))) : null;
    if (a && !assigned) {
      goWorkflowPanel('dispatchPanel');
      return alert(uiText('请选择符合预约要求的技师','Select eligible therapists for the booking')+' ('+slots.length+')');
    }
    returnToOverviewAfterStart = el('appContainer').dataset.page === 'overview';
    pendingResourceStart=null;pendingGroupStart=null;
    const items = ids.map(staffId => {
      const slot = assigned?.get(staffId);
      const guestIndex = slots.indexOf(slot);
      const planned = (a?.resourcePlan || []).filter(p => p.person === guestIndex);
      const device = type => planned.find(p => resources().some(r => r.id===p.resourceId && r.type===type))?.resourceId || '';
      const serviceId = slot?.serviceId || '';
      const rule = resRule(state.services.find(s => s.id===serviceId));
      return {staffId,serviceId,guestIndex,bookedServiceId:serviceId,bookedDuration:slot?.duration,
        chair:device('chair') || (rule==='either' ? device('bed') : ''),bed:device('bed')};
    });
    groupDraft={appointmentId:a?.id||null,appointmentBase:a ? structuredClone(a) : null,
      mode:new Set(items.map(i=>i.serviceId)).size>1 ? 'individual' : 'same',items};
    renderGroupEntry();renderResources();goWorkflowPanel('orderEntryPanel');
  }
  function renderGroupEntry(){const root=el('groupOrderEntry'),grid=el('serviceGrid');if(!root||!grid)return;root.hidden=!groupDraft;grid.hidden=!!groupDraft;grid.style.display=groupDraft?'none':'';if(!groupDraft){root.innerHTML='';return;}const d=groupDraft,e=escapeHTML;
    const cards=(index)=>`<div class="service-grid">${state.services.map((srv,j)=>`<button type="button" class="${d.items[index].serviceId===srv.id?'btn-primary':'btn-outline'}" style="min-height:55px;display:block" onclick="groupPick(${index},${j})">${e(srv.name)} · ${Number(srv.duration)||60}分 · $${Number(srv.price||0).toFixed(2)}</button>`).join('')}</div>`;
    root.innerHTML=`<div style="padding:14px;border:1px solid var(--border);border-radius:12px"><strong>合并开单 · ${d.items.length}人</strong><p>${d.items.map(i=>e(state.employees.find(x=>x.id===i.staffId)?.name||i.staffId)).join('、')}</p><div class="inline-inputs"><button class="${d.mode==='same'?'btn-primary':''}" onclick="groupMode('same')">${uiText("统一项目","Same service")}</button><button class="${d.mode==='individual'?'btn-primary':''}" onclick="groupMode('individual')">${uiText("分别选择项目","Choose services individually")}</button></div>${d.mode==='same'?cards(0):d.items.map((i,n)=>`<p><b>${e(state.employees.find(x=>x.id===i.staffId)?.name||i.staffId)}</b></p>${cards(n)}`).join('')}<p>已选 ${d.items.filter(i=>i.serviceId).length}/${d.items.length} 人</p><button class="btn-success" onclick="v4GroupPrepare()" ${d.items.every(i=>i.serviceId)?'':'disabled'}>${uiText("下一步：选择房间与设备","Next: select rooms and equipment")}</button> <button onclick="v4ArrivalCancel()"><span data-ui-key=103>取消</span></button></div>`;
  }
  function groupMode(mode){if(!groupDraft)return;groupDraft.mode=mode;if(mode==='same')groupDraft.items.forEach(i=>setGroupItemService(i,groupDraft.items[0].serviceId));renderGroupEntry();}
  function groupPick(i,j){if(!groupDraft||!state.services[j])return;const id=state.services[j].id;for(const x of groupDraft.mode==='same'?groupDraft.items:[groupDraft.items[i]])setGroupItemService(x,id);renderGroupEntry();}
  function setGroupItemService(item,id){if(item.serviceId!==id){item.serviceId=id;item.chair='';item.bed='';}}
  function v4GroupPrepare(){
    if (!requireMerchantPlan('business')) return;if(!groupDraft)return;if(!canEditTimer())return alert(uiText("当前无法开钟，请检查登录及云端连接","Check login and cloud connection"));if(groupDraft.items.some(i=>!state.services.some(s=>s.id===i.serviceId)))return alert(uiText("请为每位技师选择项目","Select a service for each therapist."));pendingResourceStart=null;pendingGroupStart=groupDraft;el('resourcePanel').querySelector('details').open=true;renderResources();goWorkflowPanel('resourcePanel');}
  function groupDuration(item,service) {
    return Number(item.serviceId===item.bookedServiceId ? item.bookedDuration : service?.duration) || Number(service?.duration) || 60;
  }
  function groupSlots(i){const srv=state.services.find(s=>s.id===i.serviceId),rule=resRule(srv),mins=groupDuration(i,srv);return rule==='combo'&&mins>resFirst(srv)?[['chair','chair'],['bed','bed']]:rule==='combo'||rule==='chair'?[['chair','chair']]:rule==='bed'?[['bed','bed']]:rule==='either'?[['chair','either']]:[];}
  function groupTarget(d){const slots=d.items.flatMap((i,n)=>groupSlots(i).map(([k,type])=>({n,k,type})));return slots.find(x=>x.n===d.focus?.n&&x.k===d.focus?.k)||slots.find(x=>!d.items[x.n][x.k])||slots[0];}
  function groupResourceMarkup(d){const e=escapeHTML,t=groupTarget(d);return `<div style="padding:14px;border:2px solid #c4b5fd;border-radius:12px;margin-bottom:12px"><strong>合并开单 · ${d.items.length}人 · 点击下方设备色块</strong><p>${uiText("选择技师及阶段，再点击设备；未指定的设备自动分配。","Select a therapist and stage, then select equipment. Unspecified equipment is assigned automatically.")}</p>${d.items.map((i,n)=>{const srv=state.services.find(s=>s.id===i.serviceId);return `<div style="margin:8px 0"><b>${e(state.employees.find(x=>x.id===i.staffId)?.name||'')}</b> · ${e(srv?.name||'')} · ${Number(srv?.duration)||60}分 ${groupSlots(i).map(([k,type])=>`<button class="${t?.n===n&&t.k===k?'btn-primary':'btn-outline'}" onclick="groupFocus(${n},'${k}')">${type==='either'?'沙发或床':type==='chair'?'沙发':'床'}：${e(resources().find(r=>r.id===i[k])?.name||'待分配')}</button> ${i[k]?`<button onclick="groupResourcePick(${n},'${k}','')">${uiText("清除","Clear")}</button>`:''}`).join('')||' · 无需设备'}</div>`;}).join('')}<button class="btn-success" onclick="v4GroupCommit(true)" ${groupStarting?'disabled':''}>${uiText("自由分配并开钟","Auto-assign and start")}</button> <button class="btn-primary" onclick="v4GroupCommit(false)" ${groupStarting?'disabled':''}>${uiText("确认并开钟","Confirm and start")}</button> <button onclick="v4GroupCancelPending()">${uiText("返回修改项目","Back to edit services")}</button><p id="groupResourceError" style="color:var(--danger)"></p></div>`;}
  function groupFocus(n,k){if(pendingGroupStart){pendingGroupStart.focus={n,k};renderResources();}}
  function groupTileCheck(d,r){const t=groupTarget(d);if(!t||groupStarting||r.enabled===false||(t.type!=='either'&&r.type!==t.type)||!canEditTimer())return false;const now=Date.now(),group='group-preview',additional=[];for(let n=0;n<d.items.length;n++){const i=d.items[n],srv=state.services.find(s=>s.id===i.serviceId),mins=groupDuration(i,srv),slots=groupSlots(i);for(const [k,type] of slots){const rid=n===t.n&&k===t.k?r.id:i[k];if(!rid)continue;const split=slots.length===2,start=split&&k==='bed'?now+resFirst(srv)*60000:now,end=split&&k==='chair'?now+resFirst(srv)*60000:now+mins*60000;const check=resAllocate({serviceId:i.serviceId,start,end,group,exclude:d.appointmentId?[d.appointmentId]:[],preferred:rid,ruleOverride:type,additional});if(check.error)return false;additional.push(...check.plan);}}return true;}
  function groupTilePick(rid){const d=pendingGroupStart,r=resources().find(x=>x.id===rid),t=d&&groupTarget(d);if(!d||!r||!t||!groupTileCheck(d,r))return;d.items[t.n][t.k]=rid;d.focus=null;renderResources();}
  function groupResourcePick(n,k,v){if(pendingGroupStart){pendingGroupStart.items[n][k]=v;pendingGroupStart.focus={n,k};renderResources();}}
  Object.assign(window,{groupFocus,groupTilePick});
  async function v4GroupCommit(auto=false){
    if (!requireMerchantPlan('business')) return;if(!canEditTimer()||!pendingGroupStart||groupStarting)return;const d=pendingGroupStart,a=state.appointments.find(x=>x.id===d.appointmentId),now=Date.now(),group=crypto.randomUUID(),plans=[];if(d.appointmentId&&(!a||a.status!=='已预约'||a.date!==todayStr()||apCount(a)!==d.items.length))return alert(uiText("预约状态已变化","Appointment status has changed."));
    if (a && !syncEqual(a,d.appointmentBase)) return alert(uiText('预约已变化，请重新打开','Appointment changed. Reopen it.'));
    const slots = a ? apGenderSlots({...a,time:storeHour()}) : [];
    try{for(const i of [...d.items].sort((x,y)=>Number(!auto&&!!(y.chair||y.bed))-Number(!auto&&!!(x.chair||x.bed))||Number(resRule(state.services.find(s=>s.id===x.serviceId))==='either')-Number(resRule(state.services.find(s=>s.id===y.serviceId))==='either'))){const emp=state.employees.find(x=>x.id===i.staffId),srv=state.services.find(x=>x.id===i.serviceId);if(!emp||!srv||!staffAvailable(emp)||(a&&!v4Eligible(emp,{...slots[i.guestIndex],duration:groupDuration(i,srv)})))throw Error('技师或项目状态已变化，请重新选择');const mins=groupDuration(i,srv),rule=resRule(srv),allocation=resAllocate({serviceId:srv.id,start:now,end:now+mins*60000,group,exclude:a?[a.id]:[],additional:plans.flatMap(x=>x.plan),preferred:auto?'':rule==='bed'?i.bed:i.chair,preferredBed:auto?'':i.bed,comboMode:rule==='combo'&&mins>resFirst(srv)?'split':''});if(allocation.error)throw Error(emp.name+'：'+allocation.error);plans.push({emp,srv,mins,plan:allocation.plan,requestedStaffId:slots[i.guestIndex]?.requestedStaffId || ''});}}catch(err){return alert(err.message);}
    groupStarting=true;renderResources();try{const ok=await confirmedStart(()=>{const a=state.appointments.find(x=>x.id===d.appointmentId);if(a){a.status='已开钟';a.arrivedAt??=now;a.actualStartAt=now;}for(const {emp,srv,mins,plan,requestedStaffId} of plans){const t={id:'tm_'+crypto.randomUUID(),staffId:emp.id,staffName:emp.name,serviceId:srv.id,serviceName:srv.name,price:Number(srv.price||0),extraCharge:0,extraNote:'',durationMins:mins,startTime:now,endTime:now+mins*60000,status:'running',resourcePlan:plan,resourceGroup:group,appointmentId:a?.id||null,requestedStaffId,bellPlayed:false,checked:false};state.timers.push(t);trackTimer(t);}const c=control();c.override=null;c.skipped=[];addAudit('合并开单',group);});if(!ok)return;pendingGroupStart=null;groupDraft=null;v4Arrival=null;groupStaffSelection.clear();renderGroupEntry();renderAll();finishDispatchStart();}finally{groupStarting=false;renderResources();}}
  function v4GroupCancelPending(){pendingGroupStart=null;renderResources();renderGroupEntry();goWorkflowPanel('orderEntryPanel');}
  function v4ArrivalCancel(){groupStaffSelection.clear();v4Arrival=null;pendingGroupStart=null;groupDraft=null;renderGroupEntry();renderDispatch();renderResources();finishDispatchStart();}
  function v4GroupCount(){} function v4GroupSelectAll(){}
  Object.assign(window,{groupMode,groupPick,groupResourcePick,v4GroupPrepare,v4GroupCommit,v4GroupCancelPending});
  function v4Detail(emp){const e=escapeHTML,id=e(emp.id),a=(state.attendance||[]).filter(x=>x.staffId===emp.id&&v41Match(x.date));return `<h4><span data-ui-key=104>打卡</span></h4>${a.map(x=>`<p>${e(displayStoreTime(x.inAt))} – ${x.outAt?e(displayStoreTime(x.outAt)):'在岗'}</p>`).join('')}<button data-id="${id}" onclick="v4Punch(this.dataset.id)">${uiText("上工 / 下工","Clock in / out")}</button><p>性别 / Gender: ${emp.gender==='male'?'男':emp.gender==='female'?'女':'待完善'}（在员工管理修改）</p><h4><span data-ui-key=105>待结账</span></h4>${state.timers.filter(t=>t.staffId===emp.id&&v41Match(dayAt(t.startTime))).map(t=>`<p>${e(t.serviceName)} · ${e(displayStoreTime(t.startTime))} – ${e(displayStoreTime(t.endTime))} <button data-id="${e(t.id)}" onclick="v4DeleteUnpaid(this.dataset.id)">${t.endTime<=Date.now()?'删除未付款项目':'取消服务'}</button></p>`).join('')}<p>${uiText("已付款项目保留，避免破坏支付记录。","Paid services are retained to protect payment records.")}</p>`;}
  async function v4Punch(id){if(!canEditTimer())return;state.attendance??=[];const a=state.attendance.find(x=>x.staffId===id&&!x.outAt);if(a)a.outAt=Date.now();else state.attendance.push({id:crypto.randomUUID(),staffId:id,date:todayStr(),inAt:Date.now(),outAt:null});if(await saveState())openStaffDetailModal(id);}
  async function v4Gender(id,value){if(!canEditTimer())return;const e=state.employees.find(x=>x.id===id);if(e&&['','male','female'].includes(value)){e.gender=value;addAudit('修改技师性别',e.name);if(await saveState()){renderAll();openStaffDetailModal(id);}}}
  async function v4DeleteUnpaid(id){if(!canEditTimer()||!confirm(uiText("删除未付款项目？","Delete unpaid item?")))return;const t=state.timers.find(x=>x.id===id);if(!t)return;if(t.endTime>Date.now())return alert(uiText("进行中的服务请使用原取消服务功能","Use timer cancellation"));state.timers=state.timers.filter(x=>x.id!==id);if(state.dispatchRecords?.[id])state.dispatchRecords[id].cancelled=true;addAudit('删除未付款项目',id);if(await saveState()){renderAll();openStaffDetailModal(t.staffId);}}
  const payrollLabels = [
    ['base','底薪','Base pay'], ['commission','项目提成','Commission'], ['bonus','奖金','Bonus'],
    ['cashTip','现金小费','Cash tips'], ['cardTip','银行卡小费','Card tips'], ['otherTip','其他小费','Other tips'],
    ['tax','税费','Tax'], ['room','房费','Room fee']
  ];
  let payrollRoster = [], payrollSelected = null, payrollLoad = 0, payrollSaving = false, payrollStaffIds = null;
  let staffPayrollStore = '', staffPayrollStop = null, staffPayrollRows = [];
  let payrollSign = null, payrollInk = false, payrollSigning = false;

  function payrollCollection(store, employee) {
    return collection(db,'businesses',store,'payrollStatements',employee,'items');
  }

  function clearPayrollSession() {
    ++payrollLoad;
    payrollRoster = [];
    payrollSelected = null;
    payrollStaffIds = null;
    payrollSaving = false;
    staffPayrollStore = '';
    closeStaffPayslips();
    el('payrollSignatureDialog').close();
    payrollSign = null;
    payrollSigning = false;
    el('payrollRoster').replaceChildren();
    el('payrollDetail').replaceChildren();
    el('payrollFrom').value = '';
    el('payrollTo').value = '';
    el('payrollStatus').textContent = '';
  }

  function payrollStatusLabel(status) {
    return ({
      draft:uiText('待核对','Draft'), awaiting:uiText('待签字','Awaiting signature'),
      signed:uiText('已签字','Signed'), paid:uiText('已发放','Paid'), superseded:uiText('已更正','Superseded')
    })[status] || uiText('待核对','Draft');
  }

  function payrollBadge(status) {
    return `<span class="payroll-status" data-status="${escapeHTML(status)}">${escapeHTML(payrollStatusLabel(status))}</span>`;
  }

  function payrollSummary(statement) {
    const e = escapeHTML, money = n => e(displayMoney(Number(n || 0) / 100));
    const rewards = statement.requestRewards || [];
    const rewardTotal = bookingRequestRewardTotal(rewards);
    const rewardDetail = rewardTotal ? `<div><span>${e(uiText('点客奖励合计','Requested therapist reward total'))}</span><strong>${money(rewardTotal)}</strong></div>` : '';
    return `<p><strong>${e(statement.staffName)}</strong> · ${e(statement.from)} – ${e(statement.to)} · ${payrollBadge(statement.status)}</p>
      <div class="payroll-amounts">${payrollLabels.map(([key,zh,en]) => `<div><span>${e(uiText(zh,en))}</span><strong>${money(key==='bonus' ? statement.amounts.bonus-rewardTotal : ['tax','room'].includes(key) ? -statement.amounts[key] : statement.amounts[key])}</strong></div>`).join('')}
      ${rewardDetail}<div class="payroll-net"><span>${e(uiText('实发金额','Net pay'))}</span><strong class="payroll-net-value">${money(statement.netCents)}</strong></div></div>
      ${rewards.length ? `<table><thead><tr><th>${e(uiText('日期','Date'))}</th><th>${e(uiText('项目','Service'))}</th><th>${e(uiText('点客奖励','Requested therapist reward'))}</th></tr></thead>
        <tbody>${rewards.map(row=>`<tr><td>${e(row.date)}</td><td>${e(row.service)}</td><td>${money(row.cents)}</td></tr>`).join('')}</tbody></table>` : ''}
      ${statement.status === 'paid' ? `<p>${e(uiText('发放日期','Paid on'))} · ${e(statement.legacyPaidDate || (statement.paidAt?.toMillis ? dayAt(statement.paidAt.toMillis()) : ''))}</p>` : ''}`;
  }

  function openReportPayroll(staffId='',range=null) {
    if (!requireMerchantPlan('business')) return;
    if (!canEditTimer() || payrollSaving) return;
    const employees = state.employees.filter(employee=>staffId ? employee.id===staffId : employee.serviceProvider!==false);
    if (!employees.length) return alert(uiText('没有可选择的技师。','No therapists are available to select.'));
    const date = todayStr(), e = escapeHTML, label = (...pair)=>e(uiText(...pair));
    const onPayrollPage = el('appContainer').dataset.page==='payroll';
    const reportRange = reportDateRange(state.period,el('statDate').value || date,el('statStart').value,el('statEnd').value);
    const [from,to] = range || (onPayrollPage && el('payrollFrom').value && el('payrollTo').value
      ? [el('payrollFrom').value,el('payrollTo').value] : reportRange || [date,date]);
    const session = sessionVersion;
    showExtra(uiText('发工资','Run payroll'),`
      <form id="reportPayrollForm" class="report-payroll-picker">
        <fieldset><legend>${label('选择技师','Choose therapists')}</legend>
          ${employees.map(employee=>`<label><input type="checkbox" name="staff" value="${e(employee.id)}" ${staffId || (onPayrollPage && payrollStaffIds?.has(employee.id))?'checked':''}>
            ${e(employee.name)}${employee.archived?' · '+label('离职','Archived'):''}</label>`).join('')}
        </fieldset>
        <div class="inline-inputs">
          <label>${label('开始日期','From')} <input type="date" name="from" value="${e(from)}" required></label>
          <label>${label('结束日期','To')} <input type="date" name="to" value="${e(to)}" required></label>
          <button class="btn-primary" type="submit">${label('计算工资','Calculate payroll')}</button>
        </div>
        <p role="status"></p>
      </form>`);
    const form = el('reportPayrollForm');
    form.onsubmit = event=>{
      event.preventDefault();
      if (session!==sessionVersion || !canEditTimer() || payrollSaving) return;
      const values = new FormData(form);
      const ids = values.getAll('staff').filter(id=>state.employees.some(employee=>employee.id===id));
      const period = reportDateRange('range','',values.get('from'),values.get('to'));
      const status = form.querySelector('[role=status]');
      if (!ids.length) {
        status.textContent = uiText('请至少选择一位技师。','Select at least one therapist.');
        return;
      }
      if (!period) {
        status.textContent = uiText('请填写有效的开始和结束日期。','Enter a valid start and end date.');
        return;
      }
      closeModal('extraModal');
      closeModal('staffDetailModal');
      payrollStaffIds = new Set(ids);
      payrollSelected = ids[0];
      el('payrollFrom').value = period[0];
      el('payrollTo').value = period[1];
      goWorkflowPanel('payrollPage');
      void loadPayrollPeriod();
    };
  }

  function v4Payroll() {
    openReportPayroll();
  }
  window.openReportPayroll = openReportPayroll;

  function payrollDefaults(employee, from, to) {
    const inPeriod = entry => entry.staffId === employee.id && entry.date >= from && entry.date <= to;
    const sum = (rows,key) => rows.reduce((total,item) => total + Math.round(Number(item[key] || 0) * 100),0);
    const tips = state.tips.filter(inPeriod);
    const rewards = bookingRequestRewardRows(state.orders,employee.id,from,to);
    return {
      base:Math.round(Number(employee.base || 0)*100), commission:sum(state.orders.filter(inPeriod),'commission'),
      bonus:bookingRequestRewardTotal(rewards), cashTip:0, cardTip:sum(tips.filter(tip => tip.type === '银行卡小费'),'amount'),
      otherTip:sum(tips.filter(tip => !['银行卡小费','现金小费'].includes(tip.type)),'amount'), tax:0, room:0
    };
  }

  async function loadPayrollPeriod() {
    if (!requireMerchantPlan('business')) return;
    if (!canEditTimer() || payrollSaving) return;
    const from = el('payrollFrom').value, to = el('payrollTo').value;
    if (!from || !to || from > to) return alert(uiText('请检查工资周期','Check the payroll period.'));
    const request = ++payrollLoad, session = sessionVersion, store = activeStoreCode;
    const staff = state.employees.filter(employee=>!payrollStaffIds || payrollStaffIds.has(employee.id));
    el('payrollStatus').textContent = uiText('正在读取工资单…','Loading payslips…');
    payrollRoster = [];
    el('payrollRoster').replaceChildren();
    el('payrollDetail').replaceChildren();
    try {
      const results = await Promise.all(staff.map(async employee => {
        const snap = await getDocsFromServer(payrollCollection(store,employee.id));
        const records = snap.docs.map(row => ({...row.data(),id:row.id}));
        const record = records.find(row => row.from === from && row.to === to && row.status !== 'superseded');
        return {employee,from,to,records,record};
      }));
      if (session !== sessionVersion || request !== payrollLoad) return;
      if (from !== el('payrollFrom').value || to !== el('payrollTo').value) {
        el('payrollStatus').textContent = uiText('日期已变更，请重新计算。','Dates changed. Calculate again.');
        return;
      }
      payrollRoster = results;
      el('payrollStatus').textContent = results.length
        ? uiText(`已选 ${results.length} 位技师 · ${from} 至 ${to}`,`${results.length} selected · ${from} to ${to}`)
        : uiText('没有可计算的技师。','No selected therapists are available.');
      renderPayrollRoster();
      const selected = results.find(row => row.employee.id === payrollSelected) || results[0];
      if (selected) selectPayrollEmployee(selected.employee.id);
    } catch {
      if (session === sessionVersion && request === payrollLoad) el('payrollStatus').textContent = uiText('工资单读取失败，请检查部署的 Firestore Rules 后重试。','Could not load payslips. Check deployed Firestore Rules and retry.');
    }
  }

  function renderPayrollRoster() {
    const e = escapeHTML;
    el('payrollRoster').innerHTML = `<table><thead><tr><th>${e(uiText('员工','Employee'))}</th><th>${e(uiText('实发金额','Net pay'))}</th><th>${e(uiText('状态','Status'))}</th></tr></thead><tbody>${payrollRoster.map(row => {
      const net = row.record?.netCents ?? payrollNet(payrollDefaults(row.employee,row.from,row.to));
      return `<tr class="${row.employee.id === payrollSelected ? 'payroll-selected' : ''}"><td><button type="button" data-id="${e(row.employee.id)}" onclick="selectPayrollEmployee(this.dataset.id)">${e(row.employee.name)}</button></td><td>${e(displayMoney(net/100))}</td><td>${payrollBadge(row.record?.status || 'draft')}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  function selectPayrollEmployee(id) {
    const row = payrollRoster.find(item => item.employee.id === id);
    if (!row || payrollSaving) return;
    payrollSelected = id;
    renderPayrollRoster();
    const e = escapeHTML;
    const record = row.record;
    const rewards = bookingRequestRewardRows(state.orders,id,row.from,row.to);
    const rewardTotal = bookingRequestRewardTotal(rewards);
    const previousReward = bookingRequestRewardTotal(record?.requestRewards);
    const draft = record && record.status!=='draft' ? record : {
      ...record,from:row.from,to:row.to,staffName:row.employee.name,status:'draft',requestRewards:rewards,
      amounts:record ? {...record.amounts,bonus:record.amounts.bonus-previousReward+rewardTotal} : payrollDefaults(row.employee,row.from,row.to)
    };
    const fields = payrollLabels.map(([key,zh,en]) => `<label>${e(uiText(zh,en))}<input name="${key}" type="number" min="0" max="1000000" step=".01" required value="${((draft.amounts[key]-(key==='bonus' ? rewardTotal : 0))/100).toFixed(2)}"></label>`).join('');
    const cashTips = state.tips.filter(tip => tip.staffId === id && tip.type === '现金小费' && tip.date >= row.from && tip.date <= row.to)
      .reduce((sum,tip) => sum + Number(tip.amount || 0),0);
    const current = payrollDefaults(row.employee,row.from,row.to);
    const ledgerComparison = `<p>${e(uiText('本期账本','Current ledger for this period'))} ·
      ${e(uiText('提成','Commission'))} ${e(displayMoney(current.commission/100))} ·
      ${e(uiText('银行卡小费','Card tips'))} ${e(displayMoney(current.cardTip/100))} ·
      ${e(uiText('现金小费','Cash tips'))} ${e(displayMoney(cashTips))} ·
      ${e(uiText('其他小费','Other tips'))} ${e(displayMoney(current.otherTip/100))}</p>`;
    const notice = cashTips ? `<small>${e(uiText('本期已记录现金小费，可按需计入。','Recorded cash tips for this period, optional to include.'))} ${e(displayMoney(cashTips))}</small>` : '';
    const edit = draft.status === 'draft';
    const awaiting = draft.status === 'awaiting';
    const signed = draft.status === 'signed';
    el('payrollDetail').innerHTML = `<h3>${e(uiText('员工工资详情','Employee payroll details'))}</h3>
      ${payrollSummary({...draft,netCents:payrollNet(draft.amounts)})}
      ${ledgerComparison}
      ${edit ? `<form id="payrollEditForm"><div class="payroll-fields">${fields}</div>${notice}<button type="button" id="applyPayrollLedger">${e(uiText('带入最新提成与非现金小费','Use latest commission and non-cash tips'))}</button>
        <div class="inline-inputs" style="margin-top:10px"><button type="button" onclick="savePayrollStatement('draft')">${e(uiText('保存草稿','Save draft'))}</button>
        <button type="button" class="btn-primary" onclick="savePayrollStatement('awaiting')">${e(uiText('发给员工签字','Send to employee for signature'))}</button></div></form>` : ''}
      ${awaiting ? `<button type="button" class="btn-primary" onclick="openSelectedPayrollSignature()">${e(uiText('在本机签字','Sign on this device'))}</button>` : ''}
      ${awaiting || signed ? `<button type="button" onclick="revisePayrollStatement()">${e(uiText('更正并生成新版','Create corrected revision'))}</button>` : ''}
      ${signed ? `<form id="payrollPaymentForm"><div class="payroll-fields">
        <label>${e(uiText('现金发放','Cash payout'))}<input name="cash" type="number" min="0" step=".01" value="${(record.netCents/100).toFixed(2)}" required></label>
        <label>${e(uiText('支票发放','Check payout'))}<input name="check" type="number" min="0" step=".01" value="0" required></label>
        <label>${e(uiText('支票号','Check number'))}<input name="checkNo" maxlength="80"></label></div>
        <button type="button" class="btn-primary" onclick="markPayrollPaid()">${e(uiText('确认实际已发放','Record actual payout'))}</button></form>` : ''}
      ${record ? payrollSignatureDetails(record) : ''}
      ${signed || draft.status === 'paid' ? `<button type="button" onclick="printPayrollStatement()">${e(uiText('打印工资单','Print payslip'))}</button>` : ''}
      ${row.records.filter(item => item !== record).length ? `<details><summary>${e(uiText('历史与更正版本','History and superseded versions'))}</summary>${row.records.filter(item => item !== record).sort((a,b) => b.to.localeCompare(a.to)).map(item => `<details><summary>${e(item.from)} – ${e(item.to)} · ${e(payrollStatusLabel(item.status))}</summary>${payrollSummary(item)}${payrollSignatureDetails(item)}</details>`).join('')}</details>` : ''}`;
    const editor = el('payrollEditForm');
    if (editor) editor.dataset.requestRewards = JSON.stringify(rewards);
    if (editor) el('applyPayrollLedger').onclick = () => {
      const latest = payrollDefaults(row.employee,row.from,row.to);
      for (const field of ['commission','cardTip','otherTip']) editor.elements[field].value = (latest[field]/100).toFixed(2);
      editor.dispatchEvent(new Event('input'));
    };
    if (editor) editor.oninput = () => {
      const amounts = Object.fromEntries(payrollFields.map(key => [key,payrollCents(editor.elements[key].value)]));
      const output = el('payrollDetail').querySelector('.payroll-net-value');
      output.textContent = Object.values(amounts).includes(null) ? '—' : displayMoney((payrollNet(amounts)+rewardTotal)/100);
    };
  }

  function payrollSignatureDetails(row) {
    const e = escapeHTML;
    if (row.legacyAcknowledgment) {
      return `<p>${e(uiText('历史工资单确认姓名','Legacy acknowledgment name'))} · ${e(row.legacyAcknowledgment)}</p>`;
    }
    if (!validPayrollSignature(row.signature)) return '';
    const stamp = row.signedAt?.toMillis?.();
    return `<p>${e(uiText('已签字','Signed'))}${stamp ? ' · '+e(displayStoreTime(stamp)) : ''}</p><img class="payroll-signed-image" alt="${e(uiText('工资单签名','Payslip signature'))}" src="${e(row.signature)}">`;
  }

  async function withPayrollWrite(work) {
    if (!canEditTimer() || payrollSaving) return;
    const session = sessionVersion;
    payrollSaving = true;
    try {
      await work();
      if (session === sessionVersion) {
        payrollSaving = false;
        await loadPayrollPeriod();
      }
    } catch(error) {
      if (session === sessionVersion) alert(uiText('工资单未保存：','Payslip was not saved: ') + error.message);
    } finally {
      if (session === sessionVersion) payrollSaving = false;
    }
  }

  function currentPayrollRow() {
    const row = payrollRoster.find(item => item.employee.id === payrollSelected);
    return row && row.from === el('payrollFrom').value && row.to === el('payrollTo').value ? row : null;
  }

  async function savePayrollStatement(status) {
    if (!requireMerchantPlan(status==='awaiting'?'premium':'business')) return;
    const row = currentPayrollRow(), form = el('payrollEditForm');
    if (!row || !form?.reportValidity() || (row.record && row.record.status !== 'draft')) return;
    const amounts = Object.fromEntries(payrollFields.map(key => [key,payrollCents(form.elements[key].value)]));
    if (cloudDirty || savePendingCount || !lastSyncedState) {
      return alert(uiText('等待结账同步后再保存工资单。','Wait for checkout to sync before saving this payslip.'));
    }
    const requestRewards = bookingRequestRewardRows(state.orders,row.employee.id,row.from,row.to);
    if (form.dataset.requestRewards!==JSON.stringify(requestRewards)) {
      return alert(uiText('本期点客奖励已变化，请重新计算并核对工资单。','Rewards changed. Calculate again and review the payslip.'));
    }
    const sourceRevision = lastHydratedRevision;
    amounts.bonus = amounts.bonus===null ? null : amounts.bonus + bookingRequestRewardTotal(requestRewards);
    const netCents = payrollNet(amounts);
    if (Object.values(amounts).includes(null) || netCents < 0 || netCents > 100000000) return alert(uiText('请检查工资金额','Check payroll amounts.'));
    if (status === 'awaiting' && !confirm(uiText('确认发布给员工签字？','Send this statement to the employee for signature?'))) return;
    await withPayrollWrite(async () => {
      const store = activeStoreCode, session = sessionVersion;
      const lock = doc(db,'businesses',store,'payrollStatements',row.employee.id);
      const clock = (await getDocFromServer(lock)).data()?.revision || 0;
      const collectionRef = payrollCollection(store,row.employee.id);
      const existing = (await getDocsFromServer(collectionRef)).docs.map(item => ({...item.data(),id:item.id}));
      if (existing.some(item => item.id !== row.record?.id && payrollOverlaps(item,row.from,row.to))
        || (state.payrollRecords || []).some(item => item.staffId === row.employee.id && payrollOverlaps(item,row.from,row.to))) {
        throw Error(uiText('已有重叠工资周期','An overlapping payroll period exists.'));
      }
      const target = doc(collectionRef,row.record?.id || crypto.randomUUID());
      await runTransaction(db,async tx => {
        const [latestLock,latest,ledger] = await Promise.all([tx.get(lock),tx.get(target),tx.get(cloudDocRef)]);
        if (Number(ledger.data()?.ledgerRevision || 0)!==sourceRevision || ledger.data()?.paymentPending) {
          refreshCloudFromServer(session);
          throw Error(uiText('账目已变化，请同步后重新核对工资。','Ledger changed. Sync and review payroll again.'));
        }
        if (session !== sessionVersion || store !== activeStoreCode || (latestLock.data()?.revision || 0) !== clock
          || (row.record ? latest.data()?.status !== 'draft' || latest.data()?.revision !== row.record.revision : latest.exists())) {
          throw Error(uiText('工资单已变化，请重新计算','Payroll changed. Calculate again.'));
        }
        tx.set(target,{staffName:row.employee.name,from:row.from,to:row.to,amounts,netCents,status,
          ...(requestRewards.length ? {requestRewards} : {}),
          revision:(row.record?.revision || 0)+1,updatedAt:serverTimestamp()});
        tx.set(lock,{revision:clock+1});
      });
    });
  }

  async function revisePayrollStatement() {
    const row = currentPayrollRow(), record = row?.record;
    if (!record || !['awaiting','signed'].includes(record.status)
      || !confirm(uiText('生成新版并保留旧版签字记录？','Create a new draft and retain this version?'))) return;
    await withPayrollWrite(async () => {
      const session = sessionVersion, store = activeStoreCode;
      const collectionRef = payrollCollection(store,row.employee.id);
      const old = doc(collectionRef,record.id), fresh = doc(collectionRef,crypto.randomUUID());
      const lock = doc(db,'businesses',store,'payrollStatements',row.employee.id);
      await runTransaction(db,async tx => {
        const latest = (await tx.get(old)).data();
        const clock = (await tx.get(lock)).data()?.revision || 0;
        if (session !== sessionVersion || latest?.revision !== record.revision || latest.status !== record.status) throw Error('Payslip changed');
        const {staffName,from,to,amounts,netCents,requestRewards} = latest;
        tx.update(old,{status:'superseded',updatedAt:serverTimestamp()});
        tx.set(fresh,{staffName,from,to,amounts,netCents,...(requestRewards?.length ? {requestRewards} : {}),status:'draft',revision:1,updatedAt:serverTimestamp()});
        tx.set(lock,{revision:clock+1});
      });
    });
  }

  async function markPayrollPaid() {
    const row = currentPayrollRow(), record = row?.record, form = el('payrollPaymentForm');
    if (record?.status !== 'signed' || !form?.reportValidity()) return;
    const cashCents = payrollCents(form.elements.cash.value), checkCents = payrollCents(form.elements.check.value);
    const checkNo = form.elements.checkNo.value.trim();
    if ([cashCents,checkCents].includes(null) || cashCents+checkCents !== record.netCents || (checkCents > 0 && !checkNo)) {
      return alert(uiText('请核对发放金额和支票号','Check the payout amounts and check number.'));
    }
    if (!confirm(uiText('确认已经实际支付工资？','Confirm wages have actually been paid?'))) return;
    await withPayrollWrite(async () => {
      const session = sessionVersion, store = activeStoreCode;
      const target = doc(payrollCollection(store,row.employee.id),record.id);
      await runTransaction(db,async tx => {
        const latest = (await tx.get(target)).data();
        if (session !== sessionVersion || latest?.revision !== record.revision || latest.status !== 'signed') throw Error('Payslip changed');
        tx.update(target,{status:'paid',paidAt:serverTimestamp(),cashCents,checkCents,checkNo,updatedAt:serverTimestamp()});
      });
    });
  }

  function openSelectedPayrollSignature() {
    if (!requireMerchantPlan('premium')) return;
    const row = currentPayrollRow();
    if (row?.record?.status === 'awaiting') openPayrollSignature(activeStoreCode,row.employee.id,row.record,'inPerson');
  }

  let personalLedger = null;

  function closePersonalLedger() {
    personalLedger?.stop?.();
    personalLedger = null;
    el('staffPersonalLedger').hidden = true;
    el('staffPersonalLedger').replaceChildren();
    el('staffPortalBody').hidden = !el('staffPayslips').hidden;
  }

  function openPersonalLedgerForPayslip(id) {
    const statement = staffPayrollRows.find(row=>row.id===id);
    if (statement) openPersonalLedger(statement.from,statement.to,statement);
  }

  function openPersonalLedger(from=todayStr().slice(0,7)+'-01',to=todayStr(),statement=null) {
    const email = staffEmailKey(currentUser?.email);
    if (!staffView || !loggedInStaffId || !staffPayrollStore || !email || !currentUser?.uid) return;
    const returningToPayslips = !!statement && !el('staffPayslips').hidden;
    if (!returningToPayslips) closeStaffPayslips();
    closePersonalLedger();
    const context = {
      collection:collection(db,'store_codes',staffPayrollStore,'email_portals',email,'personalLedgers',
        loggedInStaffId,'accounts',currentUser.uid,'entries'),
      rows:[],editing:null,stop:null,read:0,ready:false,busy:false,statement
    };
    personalLedger = context;
    const root = el('staffPersonalLedger'), e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    root.hidden = false;
    el('staffPortalBody').hidden = true;
    el('staffPayslips').hidden = true;
    root.innerHTML = `<div class="card-title"><h2>${label('个人收支','Personal ledger')}</h2>
      <button type="button" id="personalLedgerBack">${label('返回','Back')}</button></div>
      <div class="payroll-fields">
        <label>${label('开始日期','From')}<input type="date" id="personalLedgerFrom" value="${e(from)}"></label>
        <label>${label('结束日期','To')}<input type="date" id="personalLedgerTo" value="${e(to)}"></label>
      </div>
      ${statement?`<div class="payroll-statement">${payrollSummary(statement)}</div>`:''}
      <p>${label('个人收支用于对账，可记录提成、小费和个人支出。','Record commission, tips, and personal expenses for reconciliation.')}</p>
      <form id="personalLedgerForm" class="account-panel">
        <strong id="personalLedgerFormTitle"></strong>
        <div class="payroll-fields">
          <label>${label('日期','Date')}<input name="date" type="date" required></label>
          <label>${label('类型','Type')}<select name="kind">
            <option value="income">${label('收入','Income')}</option>
            <option value="expense">${label('支出','Expense')}</option>
          </select></label>
          <label>${label('金额','Amount')}<input name="amount" type="number" min=".01" max="1000000" step=".01" required></label>
          <label>${label('说明','Description')}<input name="note" maxlength="500" required></label>
        </div>
        <label class="ps-field" id="personalLedgerReason" hidden>${label('更正原因','Correction reason')}<input name="reason" maxlength="500"></label>
        <div class="inline-inputs"><button class="btn-primary" name="save" type="submit">${label('保存','Save')}</button>
          <button type="button" id="personalLedgerCancel" hidden>${label('取消编辑','Cancel edit')}</button></div>
      </form>
      <p id="personalLedgerStatus" role="status"></p>
      <div id="personalLedgerRows"></div>`;
    el('personalLedgerBack').onclick = () => {
      closePersonalLedger();
      if (returningToPayslips) {
        el('staffPayslips').hidden = false;
        el('staffPortalBody').hidden = true;
        renderStaffPayslips();
      }
    };
    el('personalLedgerForm').onsubmit = savePersonalLedgerEntry;
    el('personalLedgerCancel').onclick = ()=>editPersonalLedgerEntry('');
    el('personalLedgerFrom').onchange = el('personalLedgerTo').onchange = subscribePersonalLedger;
    editPersonalLedgerEntry('');
    subscribePersonalLedger();
  }

  function subscribePersonalLedger() {
    const context = personalLedger;
    if (!context) return;
    context.stop?.();
    const read = ++context.read;
    const from = el('personalLedgerFrom').value, to = el('personalLedgerTo').value;
    const status = el('personalLedgerStatus'), form = el('personalLedgerForm');
    context.ready = false;
    context.rows = [];
    form.elements.save.disabled = true;
    el('personalLedgerRows').replaceChildren();
    if (!from || !to || from>to) {
      status.textContent = uiText('请检查对账日期范围。','Check the reconciliation date range.');
      return;
    }
    status.textContent = uiText('正在读取个人收支…','Loading personal entries…');
    context.stop = onSnapshot(query(context.collection,where('date','>=',from),where('date','<=',to)),
      {includeMetadataChanges:true},snap=>{
        if (personalLedger!==context || read!==context.read || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        context.ready = true;
        context.rows = snap.docs.map(row=>({...row.data(),id:row.id})).sort((a,b)=>b.date.localeCompare(a.date));
        status.textContent = '';
        form.elements.save.disabled = context.busy;
        renderPersonalLedgerRows();
      },()=>{
        if (personalLedger!==context || read!==context.read) return;
        context.ready = false;
        context.rows = [];
        form.elements.save.disabled = true;
        el('personalLedgerRows').replaceChildren();
        status.textContent = uiText('个人账本暂不可用，请确认门店已配置访问权限。','Personal ledger unavailable. Ask your manager to check access.');
      });
  }

  function renderPersonalLedgerRows() {
    const rows = personalLedger?.rows || [], e = escapeHTML, label = (zh,en)=>e(uiText(zh,en));
    const sum = kind => rows.filter(row=>row.kind===kind).reduce((n,row)=>n+row.cents,0);
    const income = sum('income'), expense = sum('expense');
    el('personalLedgerRows').innerHTML = `<div class="stat-grid">${[
      ['收入','Income',income],['支出','Expenses',expense],['结余','Net',income-expense]
    ].map(([zh,en,cents])=>`<div class="stat-box"><div class="stat-label">${label(zh,en)}</div><div class="stat-val">${e(displayMoney(cents/100))}</div></div>`).join('')}</div>
    ${rows.map(row=>`<div class="staff-line"><strong>${e(row.date)} · ${row.kind==='expense'?'−':'+'}${e(displayMoney(row.cents/100))}</strong>
      <div>${e(row.note)}</div>${row.reason?`<small>${label('上次更正','Last correction')} · ${e(row.reason)}</small>`:''}
      <button type="button" class="btn-outline btn-sm" data-id="${e(row.id)}" onclick="editPersonalLedgerEntry(this.dataset.id)">${label('编辑','Edit')}</button></div>`).join('')
      || `<p>${label('本期暂无个人收支','No personal entries for this period')}</p>`}`;
  }

  function editPersonalLedgerEntry(id) {
    const context = personalLedger;
    if (!context || context.busy) return;
    const row = context.rows.find(item=>item.id===id);
    if (id && !row) return;
    context.editing = row || null;
    const form = el('personalLedgerForm');
    form.elements.date.value = row?.date || todayStr();
    form.elements.kind.value = row?.kind || 'income';
    form.elements.amount.value = row ? (row.cents/100).toFixed(2) : '';
    form.elements.note.value = row?.note || '';
    form.elements.reason.value = '';
    form.elements.reason.required = !!row;
    el('personalLedgerReason').hidden = !row;
    el('personalLedgerCancel').hidden = !row;
    el('personalLedgerFormTitle').textContent = row ? uiText('更正个人记录','Correct personal entry') : uiText('新增个人记录','Add personal entry');
    if (row) form.elements.amount.focus();
  }

  async function savePersonalLedgerEntry(event) {
    event.preventDefault();
    const context = personalLedger, form = event.currentTarget;
    if (!context?.ready || context.busy || !navigator.onLine || !form.reportValidity()) return;
    const base = context.editing;
    const cents = payrollCents(form.elements.amount.value);
    const note = form.elements.note.value.trim(), reason = form.elements.reason.value.trim();
    if (!cents || !note || (base && !reason)) {
      el('personalLedgerStatus').textContent = uiText('请填写金额和说明，编辑时须填写更正原因。','Enter an amount and description, and a reason when editing.');
      return;
    }
    const next = {date:form.elements.date.value,kind:form.elements.kind.value,cents,note,
      reason:base ? reason : '',revision:(base?.revision || 0)+1,updatedAt:serverTimestamp()};
    const target = doc(context.collection,base?.id || crypto.randomUUID());
    context.busy = true;
    form.elements.save.disabled = true;
    let saved = false;
    try {
      await runTransaction(db,async tx=>{
        const snap = await tx.get(target);
        if (personalLedger!==context || (base ? snap.data()?.revision!==base.revision : snap.exists())) throw Error('Entry changed');
        tx.set(target,next);
      });
      saved = true;
    } catch {
      if (personalLedger===context) el('personalLedgerStatus').textContent = uiText('个人记录未确认保存，请重新核对。','Personal entry was not confirmed. Check the latest entry.');
    } finally {
      if (personalLedger===context) {
        context.busy = false;
        form.elements.save.disabled = !context.ready;
        if (saved) {
          editPersonalLedgerEntry('');
          const outside = next.date<el('personalLedgerFrom').value || next.date>el('personalLedgerTo').value;
          el('personalLedgerStatus').textContent = outside
            ? uiText('已保存。调整日期范围可查看该记录。','Saved. Adjust the date range to see this entry.')
            : uiText('个人记录已保存','Personal entry saved');
        }
      }
    }
  }

  Object.assign(window,{openPersonalLedger,openPersonalLedgerForPayslip,editPersonalLedgerEntry});

  function closeStaffPayslips() {
    staffPayrollStop?.();
    staffPayrollStop = null;
    staffPayrollRows = [];
    staffPayNotice = '';
    el('staffPayslips').hidden = true;
    el('staffPayslips').replaceChildren();
    el('staffPortalBody').hidden = false;
    if (!el('staffPersonalLedger').hidden) el('staffPortalBody').hidden = true;
    if (payrollSign?.source === 'employee') el('payrollSignatureDialog').close();
  }

  function subscribeStaffPayslips() {
    if (staffPayrollStop || !staffView || !staffPayrollStore || !currentUser || !loggedInStaffId) return;
    const store=staffPayrollStore, employee=loggedInStaffId, session=sessionVersion;
    staffPayNotice=uiText('正在读取我的工资单…','Loading my payslips…');
    const ownStatements=query(payrollCollection(store,employee),where('status','in',['awaiting','signed','paid','superseded']));
    staffPayrollStop=onSnapshot(ownStatements,{includeMetadataChanges:true},snap=>{
      if(session!==sessionVersion || !staffView || loggedInStaffId!==employee || staffPage!=='payroll')return;
      staffPayrollRows=snap.metadata.fromCache ? [] : snap.docs.map(row=>({...row.data(),id:row.id})).sort((a,b)=>b.to.localeCompare(a.to));
      staffPayNotice=snap.metadata.fromCache?uiText('正在验证工资单访问权限…','Verifying payslip access…'):'';
      renderStaffPortal();
    },()=>{
      if(session!==sessionVersion || staffPage!=='payroll')return;
      staffPayrollRows=[];
      staffPayNotice=uiText('工资单暂不可用，请联系店长。','Payslips are unavailable. Contact your manager.');
      renderStaffPortal();
    });
  }

  function toggleStaffPayslips(){subscribeStaffPayslips();}

  function renderStaffPayslips(){renderStaffPortal();}

  function signOwnPayroll(id) {
    const statement = staffPayrollRows.find(row => row.id === id);
    if (staffView && statement?.status === 'awaiting') openPayrollSignature(staffPayrollStore,loggedInStaffId,statement,'employee');
  }

  function openPayrollSignature(store,employee,statement,source) {
    const dialog = el('payrollSignatureDialog'), canvas = el('payrollSignatureCanvas');
    if (dialog.open || !store || !employee || !currentUser) return;
    payrollSign = {store,employee,statement,source,session:sessionVersion,uid:currentUser.uid};
    payrollInk = false;
    el('payrollSignatureForm').reset();
    el('payrollSignatureHeading').textContent = uiText('核对并签署工资单','Review and sign payslip');
    el('payrollSignatureSummary').innerHTML = payrollSummary(statement);
    el('payrollSignatureStatus').textContent = '';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let pointer = null;
    const point = event => {
      const bounds = canvas.getBoundingClientRect();
      return [(event.clientX-bounds.left)*canvas.width/bounds.width,(event.clientY-bounds.top)*canvas.height/bounds.height];
    };
    canvas.onpointerdown = event => {
      if (pointer !== null) return;
      pointer = event.pointerId;
      canvas.setPointerCapture(pointer);
      ctx.beginPath();
      ctx.moveTo(...point(event));
    };
    canvas.onpointermove = event => {
      if (pointer !== event.pointerId) return;
      ctx.lineTo(...point(event));
      ctx.stroke();
      payrollInk = true;
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => { pointer = null; };
    el('payrollClearSignature').onclick = () => {
      if (!payrollSigning) { ctx.clearRect(0,0,canvas.width,canvas.height); payrollInk = false; }
    };
    el('payrollCancelSignature').onclick = () => { if (!payrollSigning) dialog.close(); };
    dialog.oncancel = event => { if (payrollSigning) event.preventDefault(); };
    dialog.onclose = () => {
      payrollSign = null;
      ctx.clearRect(0,0,canvas.width,canvas.height);
      el('payrollSignatureSummary').replaceChildren();
    };
    el('payrollSignatureForm').onsubmit = savePayrollSignature;
    dialog.showModal();
  }

  async function savePayrollSignature(event) {
    event.preventDefault();
    const scope = payrollSign;
    if (!scope || payrollSigning || scope.session !== sessionVersion || scope.uid !== currentUser?.uid
      || !el('payrollSignatureConsent').checked) return;
    const image = payrollInk && el('payrollSignatureCanvas').toDataURL('image/png');
    const status = el('payrollSignatureStatus');
    if (!validPayrollSignature(image)) {
      status.textContent = uiText('请先手写签名。','Please add a handwritten signature.');
      return;
    }
    const submit = el('payrollSignatureForm').querySelector('[type=submit]');
    payrollSigning = true;
    submit.disabled = true;
    try {
      const target = doc(payrollCollection(scope.store,scope.employee),scope.statement.id);
      await runTransaction(db,async tx => {
        const latest = (await tx.get(target)).data();
        if (scope.session !== sessionVersion || currentUser?.uid !== scope.uid || latest?.status !== 'awaiting'
          || latest.revision !== scope.statement.revision) throw Error('Payslip changed');
        tx.update(target,{status:'signed',signature:image,signedBy:scope.uid,signatureSource:scope.source,
          signedAt:serverTimestamp(),updatedAt:serverTimestamp()});
      });
      if (scope.session !== sessionVersion) return;
      el('payrollSignatureDialog').close();
      if (scope.source === 'inPerson') await loadPayrollPeriod();
    } catch {
      if (scope.session === sessionVersion) status.textContent = uiText('签名未保存，请刷新工资单再试。','Signature was not saved. Refresh the payslip and retry.');
    } finally {
      if (scope.session === sessionVersion) payrollSigning = false;
      submit.disabled = false;
    }
  }

  function printPayrollStatement() {
    const statement = currentPayrollRow()?.record;
    if (!statement || !['signed','paid'].includes(statement.status)) return;
    const view = window.open('','_blank');
    if (!view) return alert(uiText('请允许打印窗口','Allow the print window.'));
    view.opener = null;
    view.document.write(`<!doctype html><meta charset="utf-8"><title>${escapeHTML(uiText('工资单','Payslip'))}</title>
      <style>body{font:16px system-ui;padding:28px}.payroll-amounts div{display:flex;justify-content:space-between;padding:7px;border-bottom:1px solid #ccc}.payroll-signed-image{max-width:300px;max-height:100px}</style>
      <h1>${escapeHTML(uiText('工资单','Payslip'))}</h1>${payrollSummary(statement)}${payrollSignatureDetails(statement)}`);
    view.document.close();
    if (view.document.readyState === 'complete') view.print();
    else view.addEventListener('load',() => view.print(),{once:true});
  }

  Object.assign(window,{loadPayrollPeriod,selectPayrollEmployee,savePayrollStatement,revisePayrollStatement,
    markPayrollPaid,openSelectedPayrollSignature,toggleStaffPayslips,signOwnPayroll,printPayrollStatement});
  function openLegacyBatchPayroll(){
    if (!requireMerchantPlan('premium')) return;if(!canEditTimer())return;showExtra(uiText('批量核算与小费平分','Batch payroll and tip pooling'),`<label>${uiText('开始日期','From')} <input type="date" id="v4From" value="${todayStr()}"></label><label>${uiText('结束日期','To')} <input type="date" id="v4To" value="${todayStr()}"></label><button onclick="v4PayrollRows()"><span data-ui-key=106>计算</span></button><div id="v4PayRows"></div><button onclick="v4PayrollHistory()"><span data-ui-key=107>历史</span></button>`);v4PayrollRows();}
  function v4PayrollRows(){const from=el('v4From').value,to=el('v4To').value;if(!from||!to||from>to)return alert(uiText("日期无效","Invalid date."));const e=escapeHTML;el('v4PayRows').innerHTML=`<p>${uiText('基本工资按本周期手工输入；小费可选择是否计入。房费与税费分开。','Enter base pay for this period. Choose which tips to include. Room fees and taxes are separate.')}</p><label><input type="checkbox" id="v4Pool" onchange="v4PayCalc()">${uiText('集体平分','Pool selected tips')}</label>${state.employees.map(x=>{const orders=state.orders.filter(o=>o.staffId===x.id&&o.date>=from&&o.date<=to),tips=state.tips.filter(t=>t.staffId===x.id&&t.date>=from&&t.date<=to),sum=(arr,k)=>arr.reduce((n,o)=>n+Number(o[k]||0),0);return `<fieldset data-id="${e(x.id)}" onchange="v4PayCalc()"><legend>${e(x.name)}</legend><label><input class="include" type="checkbox" checked>${uiText('参与发放','Include in payout')}</label><div class="ap-fields">${[['base','基本工资',x.base||0],['commission','提成',sum(orders,'commission')],['bonus','奖励',0],['cashTip','现金小费',sum(tips.filter(t=>t.type==='现金小费'),'amount')],['cardTip','银行卡小费',sum(tips.filter(t=>t.type==='银行卡小费'),'amount')],['otherTip','其他小费',sum(tips.filter(t=>!['现金小费','银行卡小费'].includes(t.type)),'amount')],['tax','税费',0],['room','房费',0],['cash','现金发放',0],['check','支票发放',0]].map(([k,n,v])=>`<label>${uiText(n,n==='基本工资'?'Base pay':n==='提成'?'Commission':n==='奖励'?'Bonus':n==='现金小费'?'Cash tips':n==='银行卡小费'?'Card tips':n==='其他小费'?'Other tips':n==='税费'?'Tax':n==='房费'?'Room fee':n==='现金发放'?'Cash payout':'Check payout')}<input class="${k}" type="number" min="0" step=".01" value="${Number(v).toFixed(2)}"></label>`).join('')}</div><label><input class="useCash" type="checkbox">${uiText('计入现金小费','Include cash tips')}</label><label><input class="useCard" type="checkbox" checked>${uiText('计入卡小费','Include card tips')}</label><label><input class="useOther" type="checkbox" checked>${uiText('计入其他小费','Include other tips')}</label><p>${uiText('点客奖励合计','Requested therapist reward total')} · <b class="request-reward"></b></p><p>${uiText('应发 / Net','Net pay')}: <b class="net"></b></p><label>${uiText('签字 / Typed acknowledgment','Signature / Typed acknowledgment')} <input class="signature"></label><label>${uiText('支票号','Check number')} <input class="checkNo"></label></fieldset>`;}).join('')}<p>${uiText("核算后请在新工资工作台登记发放。","Record payouts in the new payroll workspace after calculating.")}</p>`;v4PayCalc();}
  function v4PayData(){const rows=[...el('v4PayRows').querySelectorAll('fieldset')].filter(r=>r.querySelector('.include').checked),data=rows.map(r=>{const n=k=>Number(r.querySelector('.'+k).value),c=k=>r.querySelector('.'+k).checked;const d={staffId:r.dataset.id,staffName:state.employees.find(x=>x.id===r.dataset.id)?.name||'',from:el('v4From').value,to:el('v4To').value,base:n('base'),commission:n('commission'),bonus:n('bonus'),cashTip:c('useCash')?n('cashTip'):0,cardTip:c('useCard')?n('cardTip'):0,otherTip:c('useOther')?n('otherTip'):0,tax:n('tax'),room:n('room'),cash:n('cash'),check:n('check'),signature:r.querySelector('.signature').value.trim(),checkNo:r.querySelector('.checkNo').value.trim()};return d;});const pool=el('v4Pool').checked,total=Math.round(data.reduce((n,d)=>n+d.cashTip+d.cardTip+d.otherTip,0)*100);data.forEach((d,i)=>{d.tip=pool?(Math.floor(total/data.length)+(i<total%data.length?1:0))/100:d.cashTip+d.cardTip+d.otherTip;d.pool=pool;const reward=bookingRequestRewardTotal(bookingRequestRewardRows(state.orders,d.staffId,d.from,d.to))/100;rows[i].querySelector('.request-reward').textContent=displayMoney(reward);d.net=Math.round((d.base+d.commission+d.bonus+d.tip+reward-d.tax-d.room)*100)/100;rows[i].querySelector('.net').textContent='$'+d.net.toFixed(2);});return data;}
  function v4PayCalc(){v4PayData();}
  Object.assign(window,{openLegacyBatchPayroll,v4PayrollRows,v4PayCalc});
  let staffDetailPeriod = null;
  function reportDateRange(mode,date,from,to) {
    const valid = value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
    if (mode==='range') return valid(from) && valid(to) && from<=to ? [from,to] : null;
    if (!valid(date)) return null;
    if (mode==='day') return [date,date];
    if (mode==='year') return [date.slice(0,4)+'-01-01',date.slice(0,4)+'-12-31'];
    if (mode!=='month') return null;
    const first = date.slice(0,7)+'-01';
    const next = new Date(first+'T12:00:00Z');
    next.setUTCMonth(next.getUTCMonth()+1,0);
    return [first,next.toISOString().slice(0,10)];
  }
  function v41Match(date) {
    if (!staffDetailPeriod || !date) return false;
    const {mode,date:reference,from,to} = staffDetailPeriod;
    const period = reportDateRange(mode,reference,from,to);
    return !!period && date>=period[0] && date<=period[1];
  }
  function v41Filter() {
    const e = escapeHTML, l=(...pair)=>e(uiText(...pair));
    const {staffId,mode,date,from,to} = staffDetailPeriod;
    const periods = [['day','按日','Daily'],['month','按月','Monthly'],['year','按年','Yearly'],['range','任意时间段','Custom range']];
    return `<form id="staffReportPeriodForm" class="inline-inputs" data-staff="${e(staffId)}" onsubmit="v41DetailApply(event)">
      <label>${l('周期','Period')} <select name="mode" onchange="toggleStaffReportDates(this.form)">${periods.map(([key,zh,en])=>`<option value="${key}" ${mode===key?'selected':''}>${l(zh,en)}</option>`).join('')}</select></label>
      <label data-reference ${mode==='range'?'hidden':''}>${l('参考日期','Reference date')} <input name="reference" type="date" value="${e(date)}"></label>
      <label data-range ${mode!=='range'?'hidden':''}>${l('开始日期','From')} <input name="from" type="date" value="${e(from)}"></label>
      <label data-range ${mode!=='range'?'hidden':''}>${l('结束日期','To')} <input name="to" type="date" value="${e(to)}"></label>
      <button type="submit">${l('查看','Apply')}</button>
      <button type="submit" class="btn-primary boss-only" name="payroll" value="1">${l('发工资','Run payroll')}</button>
      <span role="status"></span>
    </form>`;
  }
  function toggleStaffReportDates(form) {
    const custom = form.elements.mode.value==='range';
    form.querySelector('[data-reference]').hidden = custom;
    for (const field of form.querySelectorAll('[data-range]')) field.hidden = !custom;
  }
  function v41DetailApply(event) {
    event.preventDefault();
    const form=event.currentTarget, fields=form.elements;
    const staffId=form.dataset.staff, mode=fields.mode.value, date=fields.reference.value, from=fields.from.value, to=fields.to.value;
    const period=reportDateRange(mode,date,from,to);
    if (!period) {
      form.querySelector('[role=status]').textContent=uiText('请检查日期范围。','Check the date range.');
      return;
    }
    staffDetailPeriod={staffId,mode,date,from,to};
    if (event.submitter?.name==='payroll') {
      closeModal('staffDetailModal');
      openReportPayroll(staffId,period);
    } else openStaffDetailModal(staffId);
  }
  window.toggleStaffReportDates=toggleStaffReportDates;
  function v4PayrollHistory(){const e=escapeHTML;showExtra(uiText('工资历史','Payroll history'),`<button type="button" onclick="openLegacyBatchPayroll()">${e(uiText("批量核算与小费平分","Batch payroll and tip pooling"))}</button><div class="inline-inputs"><label>From <input type="date" id="v41PayFrom"></label><label>To <input type="date" id="v41PayTo"></label><button onclick="v41PayList()"><span data-ui-key=110>筛选</span></button></div><label><input type="checkbox" onchange="document.querySelectorAll('#v41PayList input').forEach(x=>x.checked=this.checked)">${uiText("全选","Select all")}</label><div id="v41PayList"></div><button onclick="v41PrintSelected()"><span data-ui-key=111>合并打印</span></button>`);v41PayList();}
  function v41PayList(){const f=el('v41PayFrom').value,t=el('v41PayTo').value,e=escapeHTML;if(f&&t&&f>t)return alert(uiText("日期无效","Invalid date."));el('v41PayList').innerHTML=(state.payrollRecords||[]).filter(d=>(!f||d.from>=f)&&(!t||d.to<=t)).map(d=>`<p><label><input type="checkbox" value="${e(d.id)}">${e(d.staffName)} ${e(d.from)} – ${e(d.to)} · $${Number(d.net).toFixed(2)}</label> <button data-id="${e(d.id)}" onclick="v4Print(this.dataset.id)"><span data-ui-key=112>单独打印</span></button> <button type="button" data-id="${e(d.id)}" onclick="publishLegacyPayslip(this.dataset.id)">${e(uiText("发布到员工账号","Publish to employee portal"))}</button></p>`).join('')||'暂无记录 / No records';}
  async function publishLegacyPayslip(id) {
    const entry = (state.payrollRecords || []).find(row => row.id === id);
    if (!canEditTimer() || payrollSaving || !entry || !entry.signature || !entry.staffId) return;
    if (!confirm(uiText('将这份历史工资单发布到该员工账号？','Publish this historical payslip to the employee portal?'))) return;
    const amounts = Object.fromEntries(payrollFields.map(key => [key,payrollCents(entry[key] || 0)]));
    // Historical records may use pooled tips. Preserve the amount actually used for net pay.
    amounts.cashTip = 0;
    amounts.cardTip = 0;
    amounts.otherTip = payrollCents(entry.tip ?? 0);
    const netCents = payrollCents(entry.net);
    const cashCents = payrollCents(entry.cash || 0), checkCents = payrollCents(entry.check || 0);
    if (Object.values(amounts).includes(null) || netCents === null || payrollNet(amounts) !== netCents
      || cashCents === null || checkCents === null || cashCents+checkCents !== netCents) {
      return alert(uiText('历史工资记录金额无法核对。','The historical payroll amounts could not be reconciled.'));
    }
    const session = sessionVersion, store = activeStoreCode;
    const lock = doc(db,'businesses',store,'payrollStatements',entry.staffId);
    const collectionRef = payrollCollection(store,entry.staffId);
    const target = doc(collectionRef,'legacy_'+id);
    payrollSaving = true;
    try {
      const clock = (await getDocFromServer(lock)).data()?.revision || 0;
      const rows = await getDocsFromServer(collectionRef);
      if (rows.docs.some(item => item.id !== target.id && payrollOverlaps(item.data(),entry.from,entry.to))) {
        throw Error(uiText('已有重叠工资周期','An overlapping payroll period exists.'));
      }
      await runTransaction(db,async tx => {
        const clockNow = (await tx.get(lock)).data()?.revision || 0;
        const previous = await tx.get(target);
        if (session !== sessionVersion || store !== activeStoreCode || clockNow !== clock) throw Error('Payroll changed');
        if (previous.exists()) return;
        tx.set(target,{
          staffName:entry.staffName,from:entry.from,to:entry.to,amounts,netCents,status:'paid',revision:1,
          legacyAcknowledgment:String(entry.signature).slice(0,200), legacyPaidDate:dayAt(entry.paidAt),
          cashCents,checkCents,checkNo:String(entry.checkNo || '').slice(0,80), updatedAt:serverTimestamp()
        });
        tx.set(lock,{revision:clock+1});
      });
      if (session === sessionVersion) alert(uiText('历史工资单已发布','Historical payslip published.'));
    } catch(error) {
      if (session === sessionVersion) alert(uiText('历史工资单未发布：','Historical payslip was not published: ')+error.message);
    } finally {
      if (session === sessionVersion) payrollSaving = false;
    }
  }
  window.publishLegacyPayslip = publishLegacyPayslip;

  function v41PrintSelected(){const ids=[...el('v41PayList').querySelectorAll('input:checked')].map(x=>x.value);if(!ids.length)return alert(uiText("请选择工资条","Select a payslip."));v4Print(ids);}
  Object.assign(window,{v41DetailApply,v41PayList,v41PrintSelected});
  function v4Print(id){const w=window.open('','_blank');if(!w)return alert(uiText("请允许弹出窗口","Allow popups"));const e=escapeHTML;w.document.write('<html><head><title>'+uiText("工资发放单","Pay statement")+'</title><style>body{font:16px Arial}section{break-after:page;padding:30px}section:last-child{break-after:auto}</style></head><body>'+(state.payrollRecords||[]).filter(d=>Array.isArray(id)?id.includes(d.id):!id||d.id===id).map(d=>`<section><h1>${uiText("工资发放单","Pay statement")}</h1><h2>${e(d.staffName)}</h2><p>${e(d.from)} – ${e(d.to)}</p><p>${uiText("发放日期：","Paid: ")}${e(dayAt(d.paidAt))}</p>${[[uiText("底薪","Base"),d.base],[uiText("提成","Commission"),d.commission],[uiText("奖金","Bonus"),d.bonus],[uiText("现金小费","Cash tips"),d.cashTip],[uiText("银行卡小费","Card tips"),d.cardTip],[uiText("其他小费","Other tips"),d.otherTip],[uiText("分配小费","Allocated tips"),d.tip],[uiText("税款","Tax"),d.tax],[uiText("房费","Room fee"),d.room],[uiText("实发工资","Net pay"),d.net],[uiText("现金","Cash"),d.cash],[uiText("支票","Check"),d.check]].map(([k,v])=>`<p>${k}: $${Number(v).toFixed(2)}</p>`).join('')}<p>${uiText("支票编号：","Check no: ")}${e(d.checkNo)}</p><p>${uiText("员工确认：","Employee acknowledgment: ")}${e(d.signature)}</p><p>${uiText("雇主签名：","Employer signature: ")}__________________</p></section>`).join('')+'</body></html>');w.document.close();w.print();}
  Object.assign(window,{v4Group,v4GroupCommit,v4ArrivalCancel,v4Punch,v4Gender,v4DeleteUnpaid,v4Payroll,v4PayrollHistory,v4Print});


  // Independent tenant catalog: never merged into the POS ledger.
  let productStop=null, productRows=[], productReady=false, productBusy=false, productEdit=null;
  function resetProductCatalog() {
    productStop?.();
    productStop = null;
    productRows = [];
    productReady = false;
    productBusy = false;
    productEdit = null;
    el('productList').replaceChildren();
    el('productForm').reset();
    el('productSearch').value = '';
    el('productStatus').textContent = '';
    el('productCount').textContent = '';
    el('productSaveButton').disabled = true;
  }

  function productOpen() {
    if (!requireMerchantPlan('business')) return;
    if (!currentUser || currentUser.uid !== ADMIN_UID || !initialCloudLoaded || state.role !== 'boss') {
      return alert(uiText('请先登录店长账号并等待云端加载','Sign in as owner and wait for cloud sync'));
    }
    dashboardNavigate('products');
    if (productStop) return;
    el('productStatus').textContent = uiText('正在连接云端…','Connecting to cloud…');
    const session = sessionVersion;
    productStop=onSnapshot(collection(db,'businesses',activeStoreCode,'products'),{includeMetadataChanges:true},snap=>{if(session!==sessionVersion)return;productReady=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;productRows=snap.docs.map(d=>({id:d.id,...d.data()}));if(!productBusy)el('productStatus').textContent=productReady?'☁ 云端已同步 / Cloud synced':'等待服务器确认 / Awaiting server';productRender();},err=>{if(session!==sessionVersion)return;productStop=null;productReady=false;el('productStatus').textContent='云端错误 / Cloud error: '+err.message;productRender();});}
  function productDiscountBps(value) {
    const amount = Number(value);
    const bps = Math.round(amount * 100);
    return Number.isFinite(amount) && bps >= 0 && bps <= 10000 && Math.abs(amount * 100 - bps) < 1e-6
      ? bps : null;
  }

  function productPricingMarkup(product) {
    const price = product.priceCents;
    const discount = product.discountBps || 0;
    const memberDiscount = product.memberDiscountBps || 0;
    const discounted = bps => Math.round(price * (10000 - bps) / 10000);
    const money = cents => escapeHTML(displayMoney(cents / 100));
    const label = (zh,en) => escapeHTML(uiText(zh,en));
    if (!discount && !memberDiscount) return `<strong>${money(price)}</strong>`;
    return `<div class="product-pricing">
      ${discount ? `<del>${money(price)}</del>` : ''}
      <strong>${discount ? label('折后价','Sale price') + ' ' : ''}${money(discounted(discount))}</strong>
      ${memberDiscount ? `<span class="product-member-price">${label('会员价','Member price')} ${money(discounted(Math.max(discount,memberDiscount)))}</span>` : ''}
    </div>`;
  }

  function productRender(){const e=escapeHTML,q=el('productSearch').value.trim().toLowerCase();const rows=productRows.filter(p=>[p.name,p.category,p.sku].some(v=>String(v||'').toLowerCase().includes(q)));el('productSaveButton').disabled=!productReady||productBusy;el('productCount').textContent=`${productRows.length} 商品 / Products · ${productRows.filter(p=>p.active).length} 上架 / Active`;el('productList').innerHTML=rows.map(p=>`<article class="product-tile">${/^https:\/\//i.test(p.image)?`<img loading="lazy" referrerpolicy="no-referrer" src="${e(p.image)}" alt="">`:'<div class="product-placeholder">📦</div>'}<div class="product-content"><span class="tag ${p.active?'tag-green':'tag-amber'}">${p.active?'上架 / Active':'下架 / Hidden'}</span><h3>${e(p.name)}</h3><small>${e(p.category)} · ${e(p.sku)}</small>${productPricingMarkup(p)}<div>库存 / Stock: ${p.stock} ${p.stock<=5?' · ⚠ Low':''}</div><p>${e(p.description)}</p><button data-id="${e(p.id)}" onclick="productSelect(this.dataset.id)"><span data-ui-key=114>编辑</span></button></div></article>`).join('')||'<p><span data-ui-key=115>暂无商品</span></p>';}
  function productSelect(id){if(productBusy)return;const p=productRows.find(x=>x.id===id);if(!p)return;productEdit={id,revision:p.revision};for(const k of ['name','sku','category','image','description','stock'])el('productForm').elements[k].value=p[k]??'';el('productForm').elements.price.value=(p.priceCents/100).toFixed(2);el('productForm').elements.discount.value=p.discountBps?p.discountBps/100:'';el('productForm').elements.memberDiscount.value=p.memberDiscountBps?p.memberDiscountBps/100:'';el('productForm').elements.active.checked=p.active;el('productForm').scrollIntoView({block:'nearest'});}
  function productNew(){if(productBusy)return;productEdit=null;el('productForm').reset();}
  function currentProductQueue(){return productQueue(FIREBASE_CONFIG.projectId+':'+activeStoreCode+':'+currentUser.uid);}
  async function replayProductOperation(op,q){
    const session=sessionVersion,store=activeStoreCode,uid=currentUser.uid;
    const authorized=()=>session===sessionVersion&&currentUser?.uid===uid&&ADMIN_UID===uid&&activeStoreCode===store;
    if(op.uid!==uid||op.store!==store||!authorized())throw Error('Operation scope mismatch');
    productBusy=true;productRender();
    try{
      await trackReceipt('product',op.id,()=>commitProduct({run:fn=>runTransaction(db,fn),productRef:doc(db,'businesses',store,'products',op.productId),receiptRef:doc(db,'businesses',store,'productOperationReceipts',op.id),timestamp:serverTimestamp,operation:op,authorized}));
      q.clear(op.id);
      if(authorized()){productEdit=null;el('productForm').reset();el('productStatus').textContent='事务已确认 / Transaction confirmed';}
    }catch(err){if(authorized()){el('productStatus').textContent='待处理 / Pending: '+err.message;alert(uiText("操作已保留，请核对后重试","Operation retained. Check before retrying.")+': '+err.message);}}
    finally{if(authorized()){productBusy=false;productRender();}}
  }
  async function recoverProductOperation(){if(productBusy||!productReady||!currentUser||currentUser.uid!==ADMIN_UID)return;try{const q=currentProductQueue(),op=q.read();if(!op)return alert(uiText("没有待处理商品操作","No pending product operation"));await replayProductOperation(op,q);}catch(e){alert(e.message);}}
  function discardProductOperation(){if(productBusy||!currentUser||currentUser.uid!==ADMIN_UID)return;try{const q=currentProductQueue(),op=q.read();if(op&&confirm(uiText("先核对云端商品是否已保存。仅移除本地待处理操作，不撤销云端交易。","Verify cloud product first. Remove local pending operation only?")))q.clear(op.id);}catch(e){alert(e.message);}}
  async function persistProductToCloud(event){
    event.preventDefault();if (!requireMerchantPlan('business')) return;event.preventDefault();if(!productReady||productBusy||!currentUser||!ADMIN_UID)return;const f=event.currentTarget.elements,price=Number(f.price.value),stock=Number(f.stock.value),image=f.image.value.trim();if(!f.name.value.trim()||!Number.isFinite(price)||price<0||price>1000000||!Number.isInteger(stock)||stock<0||stock>1000000||(image&&!/^https:\/\//i.test(image)))return alert(uiText("请检查商品信息","Invalid product information"));const discountBps=productDiscountBps(f.discount.value),memberDiscountBps=productDiscountBps(f.memberDiscount.value);if(discountBps===null||memberDiscountBps===null)return alert(uiText('折扣须为 0 到 100，最多两位小数。','Enter a discount from 0 to 100 with up to two decimal places.'));const edit=productEdit;const data={discountBps,memberDiscountBps,name:f.name.value.trim(),sku:f.sku.value.trim(),category:f.category.value.trim(),image,description:f.description.value.trim(),priceCents:Math.round(price*100),stock,active:f.active.checked};try{const q=currentProductQueue();if(q.read())return alert(uiText("请先处理待同步商品操作","Resolve pending product operation first"));const op={id:crypto.randomUUID(),productId:edit?.id||crypto.randomUUID(),base:edit?.revision||0,uid:currentUser.uid,store:activeStoreCode,data};q.put(op);await replayProductOperation(op,q);}catch(e){alert(e.message);}}
  Object.assign(window,{recoverProductOperation,discardProductOperation});

  Object.assign(window,{productOpen,productRender,productSelect,productNew});
  el('productForm').addEventListener('submit',persistProductToCloud);
  {const controls=document.createElement('div');controls.innerHTML='<button type="button" onclick="recoverProductOperation()"><span data-ui-key=116>恢复待同步商品</span></button> <button type="button" onclick="recoverReceipts()"><span data-ui-key=117>核对待处理事务</span></button> <button type="button" onclick="discardProductOperation()"><span data-ui-key=118>移除本地待处理</span></button>';el('productForm').after(controls);}



  let shiftRows=[],shiftEditing=false,shiftChoice='',shiftBase=null,shiftSession=-1,shiftLoading=false;
  function shiftMonday(d){return scheduleDate(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));}
  function shiftDays(){return Array.from({length:7},(_,i)=>scheduleDate(scheduleDay,i));}
  function shiftSnapshot(){return JSON.stringify(state.employees.map(e=>[e.id,e.schedule||{},e.leaves||[]]));}
  async function shiftOpen(day){
    if (!requireMerchantPlan('business')) return;if(!canEditTimer()||state.role!=='boss'||!initialCloudLoaded||scSaving||shiftLoading)return;day=shiftMonday(day||todayStr());if(shiftEditing&&!confirm(uiText("放弃未保存排班？","Discard unsaved schedule?")))return;shiftEditing=false;scDraft.clear();scheduleDay=day;shiftChoice='';shiftRows=[];shiftSession=sessionVersion;shiftLoading=true;showExtra('员工排班管理 / Staff Schedule',`<div class="sc-toolbar"><button onclick="scheduleMove(-7)"><span data-ui-key=119>‹ 上周</span></button><input type="date" value="${day}" onchange="openStaffSchedule(this.value)"><button onclick="scheduleMove(7)"><span data-ui-key=120>下周</span></button><strong>${day} — ${scheduleDate(day,6)}</strong><small>${escapeHTML(zone())}</small></div><div id="scSaveStatus" role="status"><span data-ui-key=121>正在读取云端班次</span></div><div id="scGrid"></div>`);shiftRender();try{const snap=await getDocsFromServer(collection(db,'businesses',activeStoreCode,'shiftTemplates'));if(shiftSession!==sessionVersion)return;shiftRows=snap.docs.map(d=>({id:d.id,...d.data()}));scStatus('云端班次已加载 / Cloud shifts loaded');}catch(e){scStatus('班次加载失败 / '+e.message);}finally{shiftLoading=false;shiftRender();}}
  async function shiftAdd(){if(shiftLoading||scSaving||shiftSession!==sessionVersion||state.role!=='boss')return;const name=el('shiftName').value.trim(),start=el('shiftStart').value,end=el('shiftEnd').value;if(!name||name.length>80||!start||!end||start>=end)return alert(uiText("请输入名称及有效的同日上下班时间","Invalid shift"));shiftLoading=true;const ref=doc(collection(db,'businesses',activeStoreCode,'shiftTemplates'),crypto.randomUUID());try{await runTransaction(db,async tx=>{tx.set(ref,{name,start,end,createdAt:serverTimestamp()});});const snap=await getDocFromServer(ref);if(!snap.exists()||snap.data().name!==name||snap.data().start!==start||snap.data().end!==end)throw Error('Server verification failed');if(shiftSession===sessionVersion){shiftRows.push({id:ref.id,...snap.data()});shiftChoice=ref.id;scStatus('班次已保存并核对 / Shift verified');}}catch(e){scStatus('保存失败 / '+e.message);}finally{shiftLoading=false;shiftRender();}}
  function shiftRule(emp,d){return scDraft.get(scKey(emp.id,d))||scheduleInfo(emp,d);}
  function shiftLabel(r){return r.kind==='work'?(r.shiftName||shiftRows.find(x=>x.start===r.start&&x.end===r.end)?.name||'上班 / Work'):'';}
  function shiftRender(){const root=el('scGrid');if(!root||shiftSession!==sessionVersion)return;const e=escapeHTML,days=shiftDays(),emps=state.employees.filter(employeeActive);root.innerHTML=`<div class="shift-layout"><aside><h3><span data-ui-key=122>班次模板</span></h3><label>${escapeHTML(uiText("班次名称","Name"))}<input id="shiftName" maxlength="80"></label><label>${escapeHTML(uiText("上班","Start"))}<input id="shiftStart" type="time" value="${e(apHours().start)}"></label><label>${escapeHTML(uiText("下班 / End","Shift end"))}<input id="shiftEnd" type="time" value="${e(apHours().end)}"></label><button class="btn-primary" onclick="shiftAdd()" ${shiftLoading||scSaving?'disabled':''}><span data-ui-key=123>保存班次</span></button><hr>${shiftRows.map(r=>`<button class="${shiftChoice===r.id?'btn-primary':''}" data-id="${e(r.id)}" onclick="shiftPick(this.dataset.id)">${e(r.name)} · ${e(r.start)}–${e(r.end)}</button>`).join('')}<button class="${shiftChoice==='off'?'btn-primary':''}" onclick="shiftPick('off')"><span data-ui-key=124>清空格子</span></button></aside><section><div class="sc-toolbar" style="justify-content:flex-end">${shiftEditing?'<button onclick="shiftCancel()"><span data-ui-key=125>取消</span></button><button class="btn-success" onclick="shiftSave()"><span data-ui-key=126>保存排班</span></button>':'<button class="btn-primary" onclick="shiftEdit()"><span data-ui-key=127>编辑</span></button>'}</div><small><span data-ui-key=128>空白 = 休息；选择班次后点击格子。已有班表保留，点击相同班次可清空。</span></small><div style="overflow:auto"><table class="sc-table"><tr><th><span data-ui-key=129>员工</span></th>${days.map((d,i)=>`<th>${['周一','周二','周三','周四','周五','周六','周日'][i]}<br>${d.slice(5)}</th>`).join('')}</tr>${emps.map(emp=>`<tr><th>${e(emp.name)}</th>${days.map(d=>{const r=shiftRule(emp,d);return `<td><button style="min-height:55px;min-width:90px;white-space:normal" class="sc-status ${r.kind==='work'?'sc-work':''}" data-id="${e(emp.id)}" data-day="${d}" onclick="shiftCell(this.dataset.id,this.dataset.day)" ${!shiftEditing||scSaving?'disabled':''}>${r.kind==='work'?e(shiftLabel(r))+'<br><small>'+e(r.start+'–'+r.end)+'</small>':r.kind==='leave'?'请假 / Leave':'&nbsp;'}</button></td>`;}).join('')}</tr>`).join('')}<tr><th>${escapeHTML(uiText("上班人数","Staff on duty"))}</th>${days.map(d=>`<td>${emps.filter(emp=>shiftRule(emp,d).kind==='work').length}</td>`).join('')}</tr></table></div><hr><h3><span data-ui-key=130>复用本周</span></h3><div class="inline-inputs"><label>${escapeHTML(uiText("开始日期","From"))}<input id="shiftRepeatFrom" type="date" value="${scheduleDate(scheduleDay,7)}"></label><label>${escapeHTML(uiText("结束日期","End date"))}<input id="shiftRepeatTo" type="date" value="${scheduleDate(scheduleDay,34)}"></label><button onclick="shiftRepeat()" ${shiftEditing||scSaving?'disabled':''}><span data-ui-key=131>复用并保存</span></button></div><small>${uiText("按星期对应复制，包含休息日；覆盖目标日期原有班次，保留独立请假记录。最多366天。","Copy by weekday, including days off. Overwrite existing shifts on target dates and retain separate leave records. Maximum 366 days.")}</small></section></div>`;}
  function shiftPick(id){shiftChoice=id;shiftRender();}
  function shiftEdit(){if(scSaving||shiftLoading)return;shiftEditing=true;shiftBase=shiftSnapshot();scDraft.clear();shiftRender();}
  function shiftCancel(){if(scSaving)return;shiftEditing=false;scDraft.clear();shiftRender();}
  function shiftCell(id,d){if(!shiftEditing||scSaving)return;const emp=state.employees.find(x=>x.id===id),r=shiftRows.find(x=>x.id===shiftChoice),old=shiftRule(emp,d);if(!r&&shiftChoice!=='off')return alert(uiText("请先选择班次","Select a shift"));scDraft.set(scKey(id,d),!r||(old.kind==='work'&&old.shiftId===r.id)?{kind:'off',start:apHours().start,end:apHours().end}:{kind:'work',start:r.start,end:r.end,shiftId:r.id,shiftName:r.name});shiftRender();}
  function shiftApply(emp,d,r){const c=emp.schedule; c.ranges=(c.ranges||[]).flatMap(x=>{if(!(x.from<=d&&d<=x.to))return [x];return [...(x.from<d?[{...x,to:scheduleDate(d,-1)}]:[]),...(d<x.to?[{...x,from:scheduleDate(d,1)}]:[])];});c.ranges.push({...r,from:d,to:d});}
  async function shiftSave(){
    if (!requireMerchantPlan('business')) return;if(!shiftEditing||scSaving||shiftSession!==sessionVersion)return;if(shiftBase!==shiftSnapshot())return alert(uiText("班表已变化，请取消编辑后重新打开","Schedule changed"));const changes=[...scDraft].map(([k,r])=>[...JSON.parse(k),r]);if(!changes.length){shiftCancel();return;}const ok=await scheduleCommit([...new Set(changes.map(x=>x[0]))],emp=>{for(const [id,d,r] of changes)if(id===emp.id)shiftApply(emp,d,r);},'班次排班 '+changes.length);if(ok){shiftEditing=false;shiftRender();}}
  async function shiftRepeat(){if(shiftEditing||scSaving||shiftSession!==sessionVersion)return;const from=el('shiftRepeatFrom').value,to=el('shiftRepeatTo').value;if(!from||!to||from>to||to>scheduleDate(from,365)||from<=scheduleDate(scheduleDay,6))return alert(uiText("请选择本周之后、最多366天的日期范围","Select a date range after this week, up to 366 days."));if(!confirm(uiText("覆盖目标日期的班次？","Replace shifts in the target date range?")+' '+from+' – '+to))return;const source=new Map(state.employees.filter(employeeActive).map(emp=>[emp.id,shiftDays().map(d=>{const r=scheduleInfo(emp,d);return {kind:r.kind==='work'?'work':'off',start:r.start,end:r.end,...(r.shiftId?{shiftId:r.shiftId,shiftName:r.shiftName||''}:{})};})]));await scheduleCommit(state.employees.filter(employeeActive).map(e=>e.id),emp=>{for(let d=from;d<=to;d=scheduleDate(d,1))shiftApply(emp,d,source.get(emp.id)[(new Date(d+'T12:00:00Z').getUTCDay()+6)%7]);},'复用班表 '+from+' – '+to);}
  Object.assign(window,{shiftAdd,shiftPick,shiftEdit,shiftCancel,shiftCell,shiftSave,shiftRepeat});


  function safeHttps(v){try{return new URL(v).protocol==='https:';}catch{return false;}}
  const brandFields=[['logo','门店 Logo'],['image','门店默认图片 / Cover'],['website','商业网站 / Website'],['shop','线上商城 / Shop'],['facebook','Facebook'],['youtube','YouTube'],['instagram','Instagram'],['tiktok','TikTok'],['xiaohongshu','小红书'],['google','Google'],['yelp','Yelp']];
  function brandOpen(){if(!canEditTimer())return;const b=state.storeBrand||{};showExtra('门店品牌与资料 / Store profile',`<div class="account-panel"><p><span data-ui-key=132>图片使用 HTTPS 图片地址</span></p>${['logo','image'].filter(k=>safeHttps(b[k])).map(k=>`<img src="${escapeHTML(b[k])}" style="max-width:150px;max-height:100px" alt="${k}">`).join('')}${brandFields.map(([k,n])=>`<label class="ps-field">${n}<input id="brand_${k}" type="url" maxlength="1000" value="${escapeHTML(b[k]||'')}"></label>`).join('')}<label class="ps-field">${escapeHTML(uiText("门店介绍 / About","About the store"))}<textarea id="brand_about" maxlength="3000">${escapeHTML(b.about||'')}</textarea></label><button class="btn-primary" onclick="brandSave()"><span data-ui-key=133>保存</span></button> <button onclick="resSettings()"><span data-ui-key=134>房间与设备</span></button> <button onclick="openBusinessSettings()"><span data-ui-key=135>基本资料</span></button></div>`);}
  async function brandSave(){if(!canEditTimer())return;const b=Object.fromEntries(brandFields.map(([k])=>[k,el('brand_'+k).value.trim()]));if(Object.values(b).some(v=>v&&!safeHttps(v)))return alert(uiText("请输入有效 HTTPS 链接","HTTPS links required"));b.about=el('brand_about').value.trim();state.storeBrand=b;if(await saveState()){renderWideOverview();brandOpen();}else alert(uiText("云端保存未确认","Save not confirmed"));}
  const careDefaults={birthday:7,expiry:14,birthdayText:'Hi {name}, happy birthday from {store}! Wishing you a wonderful day.',expiryText:'Hi {name}, your membership at {store} expires on {date}. Please contact us for renewal options.'};
  function careCandidates(){const cfg={...careDefaults,...state.careConfig},today=todayStr(),out=[];for(const m of state.members||[]){const md=String(m.birthday||'').slice(-5);if(/^\d{2}-\d{2}$/.test(md)){let year=Number(today.slice(0,4));const birthday=y=>{const d=y+'-'+md;return md==='02-29'&&new Date(d+'T12:00:00Z').getUTCMonth()!==1?y+'-02-28':d;};let due=birthday(year);if(due<today)due=birthday(year+1);if(due<=scheduleDate(today,cfg.birthday))out.push({id:m.id+'|birthday|'+due,memberId:m.id,kind:'birthday',due});}const due=memberExpiry(m);if(/^\d{4}-\d{2}-\d{2}$/.test(due)&&due>=today&&due<=scheduleDate(today,cfg.expiry))out.push({id:m.id+'|expiry|'+due,memberId:m.id,kind:'expiry',due});}return out;}
  function careOpen(){
    if (!requireMerchantPlan('premium')) return;if(!canEditTimer())return;const c={...careDefaults,...state.careConfig},rows=Object.values(state.careTasks||{}).sort((a,b)=>a.due.localeCompare(b.due)),e=escapeHTML;showExtra(uiText("客户关怀","Customer care"),`<div class="account-panel"><h3><span data-ui-key=136>提醒设置</span></h3><label class="ps-field">${uiText("生日提前天数","Birthday reminder days")}<input id="careBD" type="number" min="0" max="365" value="${c.birthday}"></label><label class="ps-field">${uiText("会员到期提前天数","Expiry reminder days")}<input id="careED" type="number" min="0" max="365" value="${c.expiry}"></label><label class="ps-field">${uiText("生日模板","Birthday message")}<textarea id="careBT" maxlength="1000">${e(c.birthdayText)}</textarea></label><label class="ps-field">${uiText("到期模板","Expiry message")}<textarea id="careET" maxlength="1000">${e(c.expiryText)}</textarea></label><small>{name} · {store} · {date}</small><p><button onclick="careSave()"><span data-ui-key=137>保存设置</span></button> <button onclick="careGenerate()">${uiText("生成任务","Generate tasks")} (${careCandidates().filter(t=>!state.careTasks?.[t.id]).length})</button></p></div><h3><span data-ui-key=138>客勤任务</span></h3><p><span data-ui-key=139>邮件或短信由员工确认发送；系统不自动群发。</span></p><div id="careRows"></div>`);const root=el('careRows');for(const t of rows){const m=state.members.find(x=>x.id===t.memberId);if(!m)continue;const row=document.createElement('div');row.className='account-panel';const label=document.createElement('p');label.textContent=m.name+' · '+(t.kind==='birthday'?uiText('生日','Birthday'):uiText('会员到期','Expiry'))+' · '+t.due+' · '+systemStatus(t.status||'pending',activeLocale);row.append(label);for(const [n,fn] of [['邮件 / Email',()=>careMessage(t,m,'email')],['短信 / SMS',()=>careMessage(t,m,'sms')],['已联系 / Contacted',()=>careStatus(t.id,'contacted')],['完成 / Done',()=>careStatus(t.id,'done')],['失败 / Failed',()=>careStatus(t.id,'failed')]]){const b=document.createElement('button');b.textContent=systemMessage(n,activeLocale);b.onclick=fn;row.append(b);}root.append(row);}}
  async function careSave(){
    if (!requireMerchantPlan('premium')) return;if(!canEditTimer())return;const birthday=Number(el('careBD').value),expiry=Number(el('careED').value);if(![birthday,expiry].every(n=>Number.isInteger(n)&&n>=0&&n<=365))return alert(uiText("请输入0–365天","Enter 0–365 days"));state.careConfig={birthday,expiry,birthdayText:el('careBT').value,expiryText:el('careET').value};if(await saveState())careOpen();else alert(uiText("云端保存未确认","Cloud save not confirmed."));}
  async function careGenerate(){
    if (!requireMerchantPlan('premium')) return;if(!canEditTimer())return;state.careTasks??={};for(const t of careCandidates())if(!state.careTasks[t.id])state.careTasks[t.id]={...t,status:'pending',created:todayStr()};if(await saveState())careOpen();else alert(uiText("云端保存未确认","Cloud save not confirmed."));}
  async function careStatus(id,status){if(!canEditTimer()||!state.careTasks?.[id])return;state.careTasks[id]={...state.careTasks[id],status,updated:todayStr()};if(await saveState())careOpen();else alert(uiText("云端保存未确认","Cloud save not confirmed."));}
  function careMessage(t,m,channel){const c={...careDefaults,...state.careConfig},body=(t.kind==='birthday'?c.birthdayText:c.expiryText).replace(/\{(name|store|date)\}/g,(_,k)=>({name:m.name,store:state.businessProfile?.name||'SPA & WELLNESS',date:t.due}[k]));if(!confirm(uiText("确认客户允许接收此类消息？","Confirm customer consent?")))return;const target=channel==='email'?String(m.email||''):String(m.phone||'').replace(/[^+\d]/g,'');if(!target||(channel==='email'&&!/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(target)))return alert(uiText("缺少有效联系方式","Missing contact"));location.href=channel==='email'?'mailto:'+encodeURIComponent(target)+'?subject='+encodeURIComponent(t.kind==='birthday'?'Birthday wishes':'Membership reminder')+'&body='+encodeURIComponent(body):'sms:'+target+'?body='+encodeURIComponent(body);}
  Object.assign(window,{brandOpen,brandSave,careOpen,careSave,careGenerate});


  function recoveryScope(){return JSON.stringify([FIREBASE_CONFIG.projectId,activeStoreCode,currentUser.uid]);}
  async function trackReceipt(kind,id,execute){
    const scope=recoveryScope(),q=openQueue(scope);
    try{return await locked(scope,async()=>{const existing=(await q.list()).find(r=>r.id===id);if(existing&&existing.kind!==kind)throw Error("Operation kind mismatch");if(!existing)await q.add(kind,id,{});const result=await execute();await q.remove(id);return result;});}finally{await q.close();}
  }
  let recoveryRunning=false;
  async function recoverReceipts(manual=false){
    if(recoveryRunning||!currentUser||currentUser.uid!==ADMIN_UID||!initialCloudLoaded||!cloudEnabled||!navigator.onLine||confirmedStartBusy||squareBusy||cloudDirty||savePendingCount)return;
    const scope=recoveryScope(),session=sessionVersion,store=activeStoreCode,uid=currentUser.uid;
    const authorized=()=>session===sessionVersion&&currentUser?.uid===uid&&activeStoreCode===store;
    recoveryRunning=true;let q;
    try{q=openQueue(scope);await locked(scope,async()=>{
      const rows=await q.list();const result=await recoverRows(rows,async row=>{
        const snap=await getDocFromServer(doc(db,'businesses',store,row.kind==='product'?'productOperationReceipts':'operationReceipts',row.id));
        if(!authorized())throw Error('Session changed');
        if(!snap.exists())throw Error('No server receipt; review original operation before retry');
        const data=snap.data();if(row.kind==='product'?data.uid!==uid:data.id!==row.id||data.kind!==row.kind)throw Error('Receipt mismatch');
      },id=>q.remove(id),authorized);
      if(!authorized())return;
      if(result.some(r=>r.status==='confirmed')){remoteRefreshRequested=true;await refreshCloudFromServer(session);}
      if(manual)alert(result.length?result.map(r=>r.status+' '+r.id+(r.error?' : '+r.error:'')).join('\n'):'没有待核对事务 / No pending receipts');
      else if(result.some(r=>r.status!=='confirmed'))setCloudBadge('⚠️ 待核对事务 / Pending receipt review','tag-amber');
    });}catch(e){if(manual&&authorized())alert(e.message);else console.warn('Receipt recovery',e);}finally{if(q)await q.close().catch(()=>{});recoveryRunning=false;}
  }
  window.recoverReceipts=()=>recoverReceipts(true);


  function uiText(zh,en){return explicitText(zh,en,activeLocale); }
  const UI_TERM_EN = {
    '空闲':'Available','服务中':'In service','休息中':'On break','休息日':'Day off','休假':'On leave','未到班':'Before shift','已下班':'Off shift','未排工':'Not scheduled','待结账':'Awaiting checkout','已预约':'Booked','已取消':'Cancelled','已开钟':'Started','已完成':'Completed','未开工':'Not started','离职':'Archived','停用':'Disabled','已登记':'Registered','未开通':'Not activated','性别待完善':'Gender not set','非服务人员':'Non-service staff',
    '全天请假':'Full-day leave','指定日期':'Date-specific schedule','单日班表':'Daily schedule','每周固定':'Weekly schedule','默认营业时间':'Default business hours','离职或非服务人员':'Inactive or non-service staff','工作时段内':'Within scheduled shift','班表设为休息':'Scheduled day off','今日排工名单未勾选':"Not included in today's dispatch order",'尚未上班':'Before shift starts','超出工作时段':'After shift ends','部分时间请假':'Partial-day leave',
    '已跳过':'Skipped','已预留':'Reserved','双人房隐私预留':'Couple-room privacy hold','未选择':'Not selected','无后续预留':'No upcoming reservation','存在未分配设备的旧记录，请先处理。':'An older session has no assigned equipment. Please resolve it first.','点击可用设备立即开钟。':'Select an available resource to start the timer.','设备不足或双人房隐私冲突':'Insufficient equipment or couple-room privacy conflict',
    '门店总营收':'Store revenue','点击查明细':'View details','项目统计':'Service statistics','点击看数量':'View count','门店净利润':'Net profit','点击看核算':'View breakdown','技师总提成':'Total therapist commissions','技师总小费':'Total therapist tips','暂无技师数据':'No therapist data','完成单数':'Completed services','营业额':'Revenue','小费合计':'Total tips','预计实发':'Estimated net pay','本周期服务项目明细':'Service details for this period','本周期小费明细':'Tip details for this period','暂无项目记录':'No service records','暂无小费记录':'No tip records','全部技师':'All therapists','笔':'records','分钟':'minutes','未开工':'Not started',
    '收支科目':'Category','说明':'Description','门店计入总营收':'Store revenue counted','含项目、服务费、会员费等':'Includes services, service fees and membership fees','员工底薪支出':'Employee base pay expense','在职员工固定底薪合计':'Total base pay for active employees','技师项目提成':'Therapist service commissions','本周期订单提成合计':'Total commissions for orders in this period','技师小费支出':'Therapist tip expense','发放给技师的小费合计':'Total tips allocated to therapists','水电/购物/日常杂费支出':'Utilities, shopping and miscellaneous expenses','门店纯净利润':'Net store profit','添加/管理门店支出':'Add / manage store expenses','当前周期共完成':'Completed in this period','排名':'Rank','完成数量':'Completed count','占比':'Share','累计金额':'Total amount','当前时间段暂无项目消费记录':'No service purchases in this period',
    '编辑会员':'Edit member','兑换积分':'Redeem points','充值':'Top up','扣小费':'Charge tip','调优惠':'Edit discount','长期有效':'No expiry','已过期':'Expired','会员':'Member','暂无会员记录':'No member records','暂无员工':'No employees','员工':'Employee','技师':'Therapist','账号':'Account','详情':'Details','性别待完善':'Gender not set','休息 / Off':'Off',
    '基本工资':'Base pay','提成':'Commission','奖励':'Bonus','现金小费':'Cash tips','银行卡小费':'Card tips','其他小费':'Other tips','税费':'Tax','房费':'Room fee','现金发放':'Cash payout','支票发放':'Check payout','参与发放':'Include in payout','计入现金小费':'Include cash tips','计入卡小费':'Include card tips','计入其他小费':'Include other tips','应发 / Net':'Net pay','签字 / Typed acknowledgment':'Signature / Typed acknowledgment','支票号':'Check number','集体平分 / Pool selected tips':'Pool selected tips','工资发放单':'Payroll statement','工资发放':'Payroll payout','工资历史':'Payroll history','银行卡':'Card','现金':'Cash','礼品卡':'Gift card','会员充值卡':'Prepaid membership card','优惠券':'Coupon','银行卡小费':'Card tips','现金小费':'Cash tips','Venmo小费':'Venmo tips','服务费':'Service fee','会员费':'Membership fee','会员充值':'Membership top-up','销售礼卡':'Gift card sale','销售优惠券':'Coupon sale',
    '资源':'Resources','设备':'Equipment','停用':'Disabled','空闲':'Available','正在服务':'In service','正在计时':'Timer running','选择按摩床':'Select massage bed','选择沙发':'Select sofa','选择并开钟':'Select & start','不可选':'Unavailable','确认设备并开钟':'Confirm equipment & start','自动分配并开钟':'Auto-assign & start','全程沙发':'Sofa for full session','全程床':'Bed for full session','分阶段沙发 + 按摩床':'Sofa + bed by phase','沙发':'Sofa','按摩床':'Massage bed','首阶段分钟':'First phase (min)','设备仍有预留或服务，不能停用':'This resource has reservations or an active service and cannot be disabled','计入':'Included','未登记邮箱':'Email not registered','已授权（待员工验证）':'Authorized (awaiting staff verification)','未邀请':'Not invited','请先在下方添加技师':'Add a therapist below to get started','请先在下方添加服务项目':'Add services below to get started','服务':'Service','计入':'Included','预约 / 服务时间':'Appointment / Service time','休息 / Off':'Off','暂无可排工员工':'No available therapist','暂无订单记录':'No order records','暂无入账或支出记录':'No income or expense records','全部技师':'All therapists','当前技师':'Current therapist','项目名称':'Service name','项目营业额':'Service revenue','服务费收入':'Service fee income','会员费':'Membership fee','会员充值':'Membership top-up','销售礼卡':'Gift card sale','销售优惠券':'Coupon sale'
  };
  function uiTerm(value){const raw=String(value??'');return Object.hasOwn(UI_TERM_EN,raw)?displayPair(raw,UI_TERM_EN[raw],activeLocale):raw;}
  const UI_PAIRS = [[
"商家资料", "Profile"], ["保存", "Save"], ["团队与邀请", "Team & invitations"], ["权限管理中心", "Permissions Center"], ["数据库迁移预览", "Database migration preview"], ["保存权限", "Save permissions"], ["恢复默认", "Reset"], ["返回", "Back"], ["退出登录", "Sign out"], ["项目提成", "Commission"], ["日期", "Date"], ["项目", "Service"], ["实收", "Amount received"], ["提成", "Commission"], ["日期", "Date"], ["类型", "Type"], ["金额", "Amount"], ["备注", "Notes"], ["当前服务", "CURRENT SERVICE"], ["取消", "Cancel"], ["移除", "Remove"], ["项目（折后）", "Services"], ["购买礼卡", "Gift cards"], ["年会员费", "Membership"], ["小计", "Subtotal"], ["最终应收", "Total"], ["删除", "Remove"], ["查询", "Lookup"], ["自动收款开关即时保存", "Auto-save switch"], ["设备管理", "Device Management"], ["正在读取配置", "Loading…"], ["刷新", "Refresh"], ["全面诊断", "Full diagnostics"], ["已配对设备", "Paired terminals"], ["查询已配对设备", "Find paired devices"], ["点击查询，无需手动填写 ID。", "Find devices without entering IDs."], ["配对不代表在线。仅显示当前门店的 Terminal API 配对记录。", "Pairing is not proof of online status."], ["手动配对与高级操作", "Manual pairing & advanced"], ["生成配对码", "Pair or replace device"], ["查询配对", "Check pairing"], ["绑定此设备", "Use device"], ["迁移旧版配置", "Migrate legacy binding"], ["迁移需要原配对记录 ID；不是 Device ID。无需重新配对。", "Original paired code ID required."], ["解除网站绑定", "Unbind"], ["支付方式", "Payment Methods"], ["服务费", "Service Fee"], ["保存设置", "Save settings"], ["服务费", "Service Fee"], ["实付合计", "TOTAL"], ["金额", "Amount"], ["项目名称", "Service name"], ["金额", "Amount"], ["保存", "Save"], ["关闭", "Close"], ["门店列为未分配预约；员工列为已分配预约。灰色时段不可预约。", "Store lane: unassigned; staff lanes: assigned."], ["立即开单（可提前）", "Start now"], ["排班", "Schedule"], ["临时请假", "Leave"], ["业绩", "History"], ["账号", "Account"], ["详情", "Edit"], ["暂无员工", "No employees"], ["支付处理中", "Payment pending"], ["提前结束", "End early"], ["登记/修改邮箱", "Register/edit email"], ["编辑", "Edit"], ["删除", "Delete"], ["待结账", "Checkout"], ["保存", "Save"], ["昨日休息", "Returning"], ["无上班员工", "No staff"], ["仅调整初始顺序；上下班由排班管理决定。", "Initial order only."], ["保存至云端", "Save"], ["打开 PDF", "Open PDF"], ["保存", "Save"], ["保存", "Save"], ["＋购买礼卡", "Purchase Gift Cards"], ["核对销售金额", "Review"], ["全部礼卡", "All cards"], ["日期", "Date"], ["类型", "Type"], ["实收", "Amount received"], ["备注", "Notes"], ["服务费", "Service fee"], ["实收", "Amount received"], ["返回", "Back"], ["服务单数", "Services"], ["项目金额", "Service total"], ["没有匹配记录", "No records"], ["每位顾客预留房间", "Room per guest"], ["设备", "Equipment"], ["类型", "Type"], ["房间编号", "Room"], ["启用", "Enable"], ["保存设置", "Save settings"], ["请选择设备", "Select equipment"], ["取消选择", "Cancel"], ["设备", "Equipment"], ["每位顾客的技师性别偏好", "Gender preference per guest"], ["排班尚未保存", "Unsaved schedule"], ["保存并切换", "Save & switch"], ["取消", "Cancel"], ["时间", "Time"], ["取消", "Cancel"], ["打卡", "Attendance"], ["待结账", "Unpaid"], ["计算", "Calculate"], ["历史", "History"], ["确认已发放", "Record payment"], ["查询", "Filter"], ["筛选", "Filter"], ["合并打印", "Print selected"], ["单独打印", "Print"], ["工资发放单", "Pay statement"], ["编辑", "Edit"], ["暂无商品", "No products"], ["恢复待同步商品", "Retry pending product"], ["核对待处理事务", "Verify pending operations"], ["移除本地待处理", "Discard local pending"], ["‹ 上周", "Previous"], ["下周", "Next ›"], ["正在读取云端班次", "Loading shifts…"], ["班次模板", "Shifts"], ["保存班次", "Save shift"], ["清空格子", "Off"], ["取消", "Cancel"], ["保存排班", "Save"], ["编辑", "Edit"], ["空白 = 休息；选择班次后点击格子。已有班表保留，点击相同班次可清空。", "Blank = off."], ["员工", "Employee"], ["复用本周", "Repeat week"], ["复用并保存", "Repeat & save"], ["图片使用 HTTPS 图片地址", "HTTPS image URLs"], ["保存", "Save"], ["房间与设备", "Resources"], ["基本资料", "Business details"], ["提醒设置", "Reminders"], ["保存设置", "Save"], ["客勤任务", "Tasks"], ["邮件或短信由员工确认发送；系统不自动群发。", "Confirm delivery manually."]];

  const AUTO_UI_PAIRS = [["专业门店经营与员工管理平台", "Business & Workforce Management"], ["商家登录", "Business"], ["员工登录", "Staff"], ["注册商家", "Register"], ["商家管理中心", "Business Dashboard"], ["电子邮箱", "Email address"], ["密码", "Password"], ["记住此设备（仅限私人电脑）", "Remember this device (private computers only)"], ["安全登录", "Sign in securely"], ["忘记密码？", "Forgot password?"], ["欢迎回来", "Welcome back"], ["登录您的员工个人工作台", "Sign in to your employee workspace"], ["门店代码", "Store code"], ["请向店长获取门店代码", "Ask your manager for the store code"], ["显示/隐藏", "Show/Hide"], ["👑 店长 (Boss)", "👑 Owner"], ["记账日期与当前技师快捷切换", "Business date & therapist selector"], ["📅 记账日期：", "📅 Business date:"], ["👤 当前技师：", "👤 Current therapist:"], ["录入订单", "Order Entry"], ["📋 录入订单（点项目结账 / 点时间开钟）", "📋 Order Entry (select a service to check out or a time to start)"], ["服务计时看板", "Service Timer Board"], ["⏱️ 服务计时看板（支持任意分钟加钟 & 任意加钱 & 多选合并结账）", "⏱️ Service Timers (custom extensions, extra charges & combined checkout)"], ["小费与服务费/礼卡录入", "Tips, Service Fees & Gift Card Sales"], ["💵 小费录入（卡 / Venmo / 现金）", "💵 Tip Entry (Card / Venmo / Cash)"], ["🛎️ 每日收入 - 服务费 / 礼卡 / 优惠券销售", "🛎️ Daily Income - Service Fees / Gift Cards / Coupons"], ["营收、项目统计与门店净利润统计看板 (第5、6、7项)", "Revenue, Service & Net Profit Dashboard"], ["技师业绩与实发汇总", "Therapist Performance & Net Pay Summary"], ["明细区域", "Details"], ["员工与项目管理（仅店长可见）", "Employee & Service Management (Owner only)"], ["1. 技师详情弹窗", "1. Therapist Details Modal"], ["4. 年费会员 & 充值卡 & 积分模态框", "4. Annual Membership, Prepaid Cards & Points"], ["5. 门店总营收分项明细弹窗", "5. Revenue Breakdown Modal"], ["5. 礼卡与优惠券收入计入设置弹窗", "5. Gift Card & Coupon Revenue Settings"], ["6. 项目统计明细弹窗", "6. Service Statistics Details"], ["7. 门店净利润明细弹窗", "7. Net Profit Details"], ["8. 任意支出录入弹窗", "8. Expense Entry Modal"], ["9. 预约排班弹窗", "9. Appointment Calendar Modal"], ["11. 员工排班休息设置弹窗", "11. Staff Schedule & Time Off Modal"], ["10. 结账模态框（含合并结账、会员卡扣款、拆分结账、打印收据）", "10. Checkout (Combined, Membership, Split Payment & Receipt)"], ["第10项：拆分结账", "10. Split Checkout"], ["12. 通用打印收据模态框", "12. Receipt Printing Modal"], ["审计日志模态框", "Audit Log Modal"], ["清空确认模态框", "Reset Confirmation Modal"], ["0 进行中", "0 Active"], ["已选 0 项 · 合计 $0.00", "Selected 0 · Total $0.00"], ["🧾 合并结账 (已选 0 项)", "🧾 Combined Checkout (0 selected)"], ["0 笔", "0 records"], ["卡$0 | V$0 | 现$0", "Card $0 | Venmo $0 | Cash $0"], ["日期", "Date"], ["开始时间", "Start time"], ["姓名", "Name"], ["电话", "Phone"], ["人数", "Guests"], ["时长（分钟）", "Duration (minutes)"], ["员工", "Employee"], ["门店 / 未分配", "Store / Unassigned"], ["排除技师 / Exclude", "Exclude therapists"], ["项目", "Service"], ["待定", "To be determined"], ["会员（可选）", "Member (optional)"], ["非会员 / 未知", "Non-member / Unknown"], ["颜色", "Color"], ["备注", "Notes"], ["保存预约", "Save appointment"], ["新增预约", "New appointment"], ["编辑预约", "Edit appointment"], ["取消预约", "Cancel appointment"], ["拆分预约", "Split appointment"], ["已开钟，不可修改", "Service started - cannot edit"], ["原分配需核对 / Previous assignment needs review", "Previous assignment needs review"], ["休息 / 未排班", "Off / Not scheduled"], ["该时段休息", "Off during this time"], ["上班", "Working"], ["门店列为未分配预约；员工列为已分配预约。灰色时段不可预约。", "Store lane shows unassigned appointments; employee lanes show assigned appointments. Gray slots are unavailable."], ["预约必须在营业时间内，开始时间为15分钟倍数", "Appointments must be within business hours and start on a 15-minute increment."], ["多人预约请先拆分，再分配员工", "Split group appointments before assigning employees."], ["员工不存在", "Employee not found"], ["该员工当天未排班 / Employee is off duty", "Employee is not scheduled that day"], ["该员工在预约期间休息", "Employee is off during the appointment"], ["该员工已有重叠预约", "Employee has an overlapping appointment"], ["请选择服务项目", "Select a service"], ["请先保存预约，再指定设备", "Save the appointment before assigning equipment"], ["请先完成云端同步 / Finish cloud sync first", "Wait for cloud sync to finish first"], ["保存未确认，请刷新核对后再试 / Save not confirmed: ", "Save not confirmed. Refresh and verify before retrying: "], ["⚠️ 保存未确认 / Not confirmed", "⚠️ Save not confirmed"], ["预约已变化，请重新打开 / Reopen changed appointment", "Appointment changed. Reopen it."], ["请填写姓名、有效人数和时长", "Enter a name, valid guest count and duration"], ["未知 / Unknown", "Unknown"], ["按已保存的预约拆分为单人预约？未保存的修改不会应用。", "Split this saved appointment into individual appointments? Unsaved changes will be discarded."], ["请先连接云端并登录店长账号 / Connect to cloud and sign in as admin", "Connect to the cloud and sign in as the owner first."], ["预约不存在 / Appointment not found", "Appointment not found"], ["已开钟的预约不可取消", "Appointments with started services cannot be cancelled"], ["预约已取消", "Appointment cancelled"], ["确认取消预约？ / Cancel this appointment?", "Cancel this appointment?"], ["取消状态尚未同步到云端，请检查连接及保存状态。 / Cancellation not synced. Check cloud status.", "Cancellation has not synced to the cloud. Check connection and save status."], ["仅当天已分配员工及项目的单人预约可以开钟", "Only today's single-guest appointments with an assigned employee and service can be started"], ["请重新输入管理员密码 / Re-enter administrator password", "Re-enter the administrator password"], ["隐藏 / Hide", "Hide"], ["身份验证失败 / Verification failed: ", "Identity verification failed: "], ["排班休息", "Schedule & Time Off"], ["暂无排班休息记录", "No schedule or time-off records"], ["新增员工 / New employee", "New employee"], ["请填写姓名、性别及有效薪资 / Complete required fields", "Enter a name, gender and valid pay details"], ["手机号无效或重复", "Phone number is invalid or already in use"], ["员工资料更新", "Employee profile updated"], ["正在同步 / Syncing", "Syncing"], ["已保存 / Saved", "Saved"], ["云端保存未确认，请检查同步状态 / Not confirmed", "Cloud save not confirmed. Check sync status."], ["服务中", "In service"], ["空闲", "Available"], ["休息中", "Off duty"], ["待分配", "Unassigned"], ["待结账", "Awaiting payment"], ["已预约", "Booked"], ["已取消", "Cancelled"], ["已开钟", "Started"], ["已完成", "Completed"], ["银行卡", "Card"], ["现金", "Cash"], ["礼品卡", "Gift card"], ["银行卡小费", "Card tips"], ["现金小费", "Cash tips"], ["Venmo小费", "Venmo tips"], ["销售礼卡", "Gift card sale"], ["会员充值卡", "Prepaid membership card"], ["会员费", "Membership fee"], ["会员充值", "Membership top-up"], ["非会员", "Non-member"], ["优惠券", "Coupon"], ["服务费", "Service fee"], ["银行卡手续费", "Card processing fee"], ["足疗沙发", "Foot massage sofa"], ["按摩床", "Massage bed"], ["无需设备", "No equipment required"], ["取消服务", "Cancel service"], ["单人年费会员", "Single annual membership"], ["双人年费会员", "Couple annual membership"], ["会员充值卡余额不足！", "Insufficient prepaid membership balance!"], ["未找到礼卡", "Gift card not found"], ["已核销", "Redeemed"], ["支付方式已停用", "Payment method is disabled"], ["新会员不可使用储值余额支付", "New members cannot pay using stored balance"], ["请先选择「当前技师」", "Select the current therapist first"], ["请先选择技师", "Select a therapist first"], ["请先选择完整设备", "Select all required equipment"], ["服务已不存在", "Service no longer exists"], ["日期无效", "Invalid date"], ["全天请假", "Full-day leave"], ["休假", "On leave"], ["未到班", "Not on shift"], ["已下班", "Off shift"], ["删除未付款项目", "Remove unpaid item"], ["提成", "Commission"], ["返回", "Back"], ["删除", "Delete"], ["查询", "Search"], ["设备", "Equipment"], ["启用", "Enable"], ["请选择设备", "Select equipment"], ["取消选择", "Clear selection"], ["每位顾客预留房间", "Room reservation per guest"], ["每位顾客的技师性别偏好", "Therapist gender preference per guest"], ["排班尚未保存", "Schedule not saved"], ["保存并切换", "Save and switch"], ["打卡", "Clock in"], ["计算", "Calculate"], ["历史", "History"], ["确认已发放", "Confirm payout"], ["筛选", "Filter"], ["合并打印", "Print selected"], ["单独打印", "Print individually"], ["工资发放单", "Payroll statement"], ["暂无商品", "No products"], ["恢复待同步商品", "Retry pending products"], ["核对待处理事务", "Verify pending operations"], ["移除本地待处理", "Remove local pending item"], ["‹ 上周", "‹ Previous week"], ["下周", "Next week ›"], ["正在读取云端班次", "Loading cloud shifts"], ["班次模板", "Shift templates"], ["保存班次", "Save shift"], ["清空格子", "Clear slot"], ["保存排班", "Save schedule"], ["空白 = 休息；选择班次后点击格子。已有班表保留，点击相同班次可清空。", "Blank = off. Select a shift, then click a cell. Existing schedules are preserved; click the same shift again to clear it."], ["复用本周", "Reuse this week"], ["复用并保存", "Reuse and save"], ["图片使用 HTTPS 图片地址", "Use an HTTPS image URL"], ["基本资料", "Business details"], ["提醒设置", "Reminder settings"], ["客勤任务", "Customer follow-up tasks"], ["邮件或短信由员工确认发送；系统不自动群发。", "Staff must confirm email or SMS delivery; the system does not send bulk messages automatically."], ["请先连接云端并登录店长账号", "Connect to the cloud and sign in as the owner first"], ["请先在项目设置中添加服务项目", "Add services in Service Settings first"], ["更改服务项目", "Change service"], ["服务已提前结束，请结账", "Service ended early. Please check out"], ["请输入有效的加钟分钟数", "Enter valid extension minutes"], ["加钟将与后续设备预约冲突", "The extension conflicts with a later equipment reservation"], ["服务加钟", "Extend service"], ["服务加钱/加项", "Add charge or item"], ["请输入有效的加钱金额", "Enter a valid additional charge"], ["提前结束服务", "End service early"], ["设置取消服务密码", "Set cancellation PIN"], ["取消密码已保存", "Cancellation PIN saved"], ["密码错误，服务未取消", "Incorrect PIN. Service was not cancelled"], ["服务已结束，请直接结账", "Service has ended. Proceed to checkout"], ["请先设置结束与取消密码", "Set the end/cancel PIN first"], ["服务已到点，请直接结账", "Service time is up. Proceed to checkout"], ["请先勾选需要合并结账的计时订单", "Select the timer orders to combine at checkout"], ["会员与积分规则已保存", "Membership and points rules saved"], ["加入本次结账 / Add to checkout", "Add to this checkout"], ["请输入会员姓名和手机号/卡号", "Enter the member name and phone/card number"], ["请输入有效邮箱和生日", "Enter a valid email and birthday"], ["该手机号/卡号已注册", "This phone/card number is already registered"], ["请先打开 PDF 合同 / Open PDF first", "Open the PDF contract first"], ["请阅读合同并签字确认", "Read and sign the contract to confirm"], ["储值卡会员", "Prepaid member"], ["金额不能为负", "Amount cannot be negative"], ["合并购买仅支持年会员，不含充值 / Annual membership only", "Combined purchase supports annual memberships only, not top-ups"], ["会员办卡", "Membership registration"], ["会员充值卡充值金额", "Prepaid membership top-up amount"], ["使用默认优惠", "Use default discount"], ["开通会员/充值卡", "Create membership / prepaid card"], ["会员办卡与充值收据", "Membership registration and top-up receipt"], ["下载 / 发送签署合同", "Download / Send signed contract"], ["合同邮件：", "Contract email:"], ["请输入有效充值金额", "Enter a valid top-up amount"], ["请输入收款方式（银行卡 / 现金 / Venmo）：", "Enter a payment method (Card / Cash / Venmo):"], ["会员充值卡续充收据", "Prepaid membership renewal receipt"], ["请输入 1 或 2", "Enter 1 or 2"], ["每个服务项目减免金额 ($)", "Discount per service ($)"], ["优惠百分比 (%)", "Discount percentage (%)"], ["优惠数值无效", "Invalid discount value"], ["Square Terminal 自动收款", "Square Terminal automatic payments"], ["Square 已关闭：点击确认后直接记账", "Square is off: confirm to record payment directly"], ["未找到匹配会员", "No matching member found"], ["选择会员可自动享受对应折扣、从充值卡扣款并累计积分", "Select a member to apply discounts, use prepaid balance and earn points"], ["自定义项目金额（会员折扣前，不含手续费） / Custom Amount", "Custom service amount (before member discount and fees)"], ["请输入有效金额（最多两位小数）", "Enter a valid amount (up to two decimal places)"], ["请先完成待处理交易", "Complete pending transactions first"], ["自动收款 / Square Terminal", "Automatic payments / Square Terminal"], ["Square 已关闭：结账直接记账", "Square is off: checkout records directly"], ["当前无法修改 Square 设置", "Square settings cannot be changed right now"], ["请先启用银行卡并保存支付方式", "Enable and save Card as a payment method first"], ["正在保存 Square 设置…", "Saving Square settings…"], ["连接 Square 超时，请检查网络后重试", "Square connection timed out. Check your network and retry"], ["会话或支付状态已变化", "Session or payment status has changed"], ["云端未确认保存", "Cloud save not confirmed"], ["已保存至云端", "Saved to cloud"], ["保存超时，云端结果待确认", "Save timed out; cloud result needs verification"], ["保存失败，请刷新核对", "Save failed. Refresh and verify"], ["至少启用一种支付方式", "Enable at least one payment method"], ["开启 Square 需要启用银行卡", "Card payments must be enabled to turn on Square"], ["服务费数值无效", "Invalid service fee value"], ["请确认收费符合当地法律及卡组织规定；借记卡和预付卡不得按信用卡附加费处理。", "Ensure fees comply with local laws and card-network rules. Debit and prepaid cards must not be treated as credit-card surcharges."], ["请输入有效礼卡扣款金额", "Enter a valid gift card redemption amount"], ["请输入有效拆分金额", "Enter a valid split payment amount"], ["请填写拆分支付金额", "Enter the split payment amount"], ["补打服务消费收据", "Reprint service receipt"], ["销售优惠券", "Coupon sale"], ["已计入总营收", "Included in total revenue"], ["不计入总营收", "Not included in total revenue"], ["请输入或选择支出项目名称", "Enter or select an expense category"], ["请输入有效的支出金额", "Enter a valid expense amount"], ["录入门店支出", "Record store expense"], ["删除门店支出", "Delete store expense"], ["暂无支出记录", "No expense records"], ["请选择同一天内有效的15分钟营业时段", "Select a valid 15-minute slot within the same business day"], ["多位客人", "Guests"], ["未知", "Unknown"], ["保存设置", "Save settings"], ["保存", "Save"], ["关闭", "Close"], ["查询失败", "Search failed"], ["正在查询", "Searching"], ["正在加载", "Loading"], ["正在保存", "Saving"], ["云端保存未确认", "Cloud save not confirmed"], ["云端已同步", "Cloud synced"], ["正在同步", "Syncing"], ["离线，等待自动同步", "Offline - waiting to sync"], ["连接失败", "Connection failed"], ["错误", "Error"], ["请稍后重试", "Please try again later"], ["无匹配记录", "No matching records"], ["暂无记录", "No records yet"], ["暂无员工", "No employees"], ["暂无会员记录", "No member records"], ["暂无小费记录", "No tip records"], ["全部", "All"], ["今天", "Today"], ["按日", "Daily"], ["按月", "Monthly"], ["按年", "Yearly"], ["已完成", "Completed"], ["进行中", "In progress"], ["已付款", "Paid"], ["未付款", "Unpaid"], ["待处理", "Pending"], ["已保存", "Saved"], ["未保存", "Unsaved"], ["已启用", "Enabled"], ["已停用", "Disabled"], ["男技师", "Male therapist"], ["女技师", "Female therapist"], ["无偏好", "No preference"], ["房间偏好", "Room preference"], ["性别偏好", "Gender preference"], ["备注（可选）", "Notes (optional)"],
    ["资源", "Resources"], ["房间与设备", "Rooms & equipment"], ["营业额", "Revenue"], ["净利润", "Net profit"], ["项目统计", "Service statistics"], ["门店总营收", "Store revenue"], ["门店净利润", "Net profit"], ["技师总提成", "Total therapist commissions"], ["技师总小费", "Total therapist tips"], ["技师业绩与实发汇总", "Therapist performance & net pay"], ["项目提成明细", "Commission details"], ["会员中心", "Memberships"], ["会员管理", "Membership management"], ["员工管理", "Employee management"], ["员工", "Employee"], ["已开", "Started"], ["单", "services"], ["排工顺位", "Queue position"], ["有效班次", "Effective shift"], ["生效班表 / 原因", "Effective shift / Reason"], ["空闲时间", "Idle time"], ["今日休息", "Off duty today"], ["云端已同步", "Cloud synced"], ["已开钟", "Started"], ["服务中", "In service"], ["休息中", "On break"], ["休息日", "Day off"], ["休假", "On leave"], ["未到班", "Before shift"], ["已下班", "Off shift"], ["未排工", "Not scheduled"], ["全天请假", "Full-day leave"], ["指定日期", "Date-specific schedule"], ["单日班表", "Daily schedule"], ["每周固定", "Weekly schedule"], ["默认营业时间", "Default business hours"], ["工作时段内", "Within scheduled shift"], ["班表设为休息", "Scheduled day off"], ["尚未上班", "Before shift starts"], ["超出工作时段", "After shift ends"], ["部分时间请假", "Partial-day leave"], ["已跳过", "Skipped"], ["未开工", "Not started"], ["完成单数", "Completed services"], ["小费合计", "Total tips"], ["预计实发", "Estimated net pay"], ["收支科目", "Category"], ["说明", "Description"], ["排名", "Rank"], ["完成数量", "Completed count"], ["占比", "Share"], ["累计金额", "Total amount"], ["长期有效", "No expiry"], ["已过期", "Expired"], ["编辑会员", "Edit member"], ["兑换积分", "Redeem points"], ["充值", "Top up"], ["扣小费", "Charge tip"], ["调优惠", "Edit discount"], ["基本工资", "Base pay"], ["奖励", "Bonus"], ["其他小费", "Other tips"], ["税费", "Tax"], ["房费", "Room fee"], ["现金发放", "Cash payout"], ["支票发放", "Check payout"], ["参与发放", "Include in payout"], ["计入现金小费", "Include cash tips"], ["计入卡小费", "Include card tips"], ["计入其他小费", "Include other tips"], ["支票号", "Check number"], ["服务时间 / 结账时间", "Service time / Checkout time"], ["本周期服务项目明细", "Service details for this period"], ["本周期小费明细", "Tip details for this period"], ["暂无项目记录", "No service records"], ["暂无小费记录", "No tip records"], ["门店纯净利润", "Net store profit"], ["门店计入总营收", "Store revenue counted"], ["员工底薪支出", "Employee base pay expense"], ["技师项目提成", "Therapist service commissions"], ["技师小费支出", "Therapist tip expense"], ["水电/购物/日常杂费支出", "Utilities, shopping and miscellaneous expenses"], ["添加/管理门店支出", "Add / manage store expenses"], ["已预留", "Reserved"], ["双人房隐私预留", "Couple-room privacy hold"], ["无后续预留", "No upcoming reservation"], ["选择按摩床", "Select massage bed"], ["选择沙发", "Select sofa"], ["确认设备并开钟", "Confirm equipment & start"], ["自动分配并开钟", "Auto-assign & start"], ["选择并开钟", "Select & start"], ["不可选", "Unavailable"], ["加钟(分)", "Extend (min)"], ["加钱($)", "Extra charge ($)"], ["加项说明", "Extra item note"], ["单独结账", "Checkout"], ["同组结账", "Group checkout"], ["更改项目", "Change service"], ["提前结束", "End early"], ["取消服务", "Cancel service"], ["已到点", "Time complete"], ["计时中", "Running"], ["合计", "Total"], ["基础", "Base"], ["加钱", "Extra charge"], ["加项：", "Extra item: "]];

  function autoUiPair(raw){
    const text=String(raw??'').replace(/\s+/g,' ').trim();
    const exact=catalogPair(text)||AUTO_UI_MAP.get(text); if(exact)return exact;
    let m=text.match(/^(\d+)\s*进行中$/); if(m)return [text,`${m[1]} active`];
    m=text.match(/^已选\s*(\d+)\s*项\s*[·•]\s*合计\s*\$([\d,.]+)$/); if(m)return [text,`Selected ${m[1]} · Total $${m[2]}`];
    m=text.match(/^(\d+)\s*笔$/); if(m)return [text,`${m[1]} records`];
    m=text.match(/^卡\$([\d,.]+)\s*\|\s*V\$([\d,.]+)\s*\|\s*现\$([\d,.]+)$/); if(m)return [text,`Card $${m[1]} | Venmo $${m[2]} | Cash $${m[3]}`];
    return null;
  }
  const AUTO_UI_MAP = new Map([...Object.entries({"🔔 铃声:开": "🔔 Sound: On", "全部技师": "All therapists", "会员": "Member", "🖨️ 工资条": "Payroll statement", "🗑️ 清空": "Clear", "取消全选": "Clear selection", "💳 银行卡小费": "Card tips", "📱 Venmo小费": "Venmo tips", "💵 现金小费": "Cash tips", "🛎️ 服务费": "Service fee", "🎁 销售礼卡": "Gift card sale", "🎟️ 销售优惠券": "Coupon sale", "技师姓名": "Therapist name", "底薪": "Base pay", "实发总计": "Net pay", "🧾 项目提成明细": "Commission details", "收款方式": "Payment method", "👥 员工管理": "Employee management", "在职 / Active": "Active", "离职 / Archived": "Archived", "全部 / All": "All", "门店代码：": "Store code", "请选择 / Select": "Select", "女 / Female": "Female", "男 / Male": "Male", "手机": "Phone", "名称": "Name", "分类": "Category", "描述": "Description", "百分比 (%)": "Percentage (%)", "普通充值储值卡": "Prepaid membership card", "到期日期": "Expiry", "💾 保存设置": "Save settings", "至": "To", "开始": "Start", "今日": "Today", "全部技师 / All staff": "All therapists", "结账": "Checkout", "付款方式": "Payment method", "👑 关联会员（可选）": "Member (optional)", "核对未完成 Square 支付": "Reconcile pending payment", "🖨️ 立即打印收据": "Print receipt", "操作角色": "Role", "操作类型": "Type", "详细内容": "Details", "📋 查看该技师详情": "View details", "⏱️ 服务计时看板（支持任意分钟加钟 & 任意加钱 & 多选合并结账）": "⏱️ Service Timers (custom extensions, extra charges & combined checkout)", "💸 录入支出项": "Record store expense", "📈 营收、项目与门店净利润看板（点击卡片查看分项明细）": "Revenue, Service & Net Profit Dashboard", "👩‍⚕️ 技师业绩与实发汇总（点击技师姓名打开详情并筛选明细）": "Therapist performance & net pay", "当前技师": "Therapist", "💰 小费、入账与支出明细": "Tip details for this period", "员工账号管理": "Staff account", "员工资料": "Profile", "薪资设置": "Payroll", "比例提成 (%)": "Commission rate (%)", "积分:固定分值": "Fixed points", "单价": "Unit price ($)", "时长": "Duration (min)", "👩‍⚕️ 技师业绩与明细详情": "Performance details", "💾 保存规则": "Save settings", "百分比优惠 (%)": "Discount percentage (%)", "优惠幅度": "Discount rate", "计入门店总营收": "Store revenue counted", "📊 项目统计明细（各项目成交数量与营收）": "Service statistics", "+ 记录支出": "Record store expense", "🗓️ 员工排班休息设置": "Schedule & Time Off", "分钟": "min", "Square 设置": "Payment Settings", "连接诊断": "Square connection diagnostics", "🧾 消费与充值收据预览": "Receipt", "仅进行中": "Active sessions", "仅待结账": "Awaiting checkout"}),...Object.entries({"📱 员工个人工作台": "📱 Staff workspace", "员工账号": "Staff account", "🔄 刷新状态": "🔄 Refresh status", "🚪 退出账号": "🚪 Sign out", "个人语言": "Personal language", "正在安全加载门店数据…": "Securely loading store data…", "💆 门店收银与技师提成系统": "💆 POS & therapist commissions", "商家设置": "Business settings", "⚙️ 门店营业设置": "⚙️ Business settings", "🚪 退出登录": "🚪 Sign out", "房间与设备设置": "Room & equipment settings", "会员合同": "Membership contracts", "📋 服务历史": "📋 Service history", "📅 员工排班": "📅 Staff scheduling", "📅 预约中心": "📅 Appointments", "🛍 商品橱窗": "🛍 Products", "💸 门店支出": "💸 Store expenses", "小票设置": "Receipt settings", "客户关怀": "Customer care", "门店品牌": "Business branding", "🎁 礼卡销售与管理": "🎁 Gift card sales & management", "💳 支付设置": "💳 Payment settings", "设置今日排工": "Set today’s dispatch order", "工资发放": "Payroll payout", "实时排工看板": "Live dispatch board", "合并开单": "Group service start", "重置今日排工": "Reset today’s dispatch order", "恢复自动推荐": "Restore automatic recommendations", "选择": "Select", "技师": "Therapist", "今日单数": "Today’s service count", "当前状态": "Current status", "操作": "Actions", "未选技师": "No therapist selected", "实时房间与设备看板": "Live room & equipment board", "交易记录": "Transactions", "Square 连接诊断": "Square connection diagnostics", "查询并恢复": "Check & recover", "取消支付": "Cancel payment", "收款结账": "Checkout", "选择支付方式": "Select payment method", "礼卡查询": "Gift card lookup", "礼卡扣款金额": "Gift card charge amount", "差额支付": "Remaining balance payment", "下一步：确认收款": "Next: confirm payment", "确认收款": "Confirm payment", "返回修改": "Back to edit", "确认收款并入账": "Confirm & record payment", "预约中心": "Appointments", "返回收银": "Back to POS", "设备日历": "Equipment calendar", "设备设置": "Equipment settings", "营业时间": "Business hours"}),...UI_PAIRS,...AUTO_UI_PAIRS].map(([zh,en])=>[String(zh).replace(/\s+/g,' ').trim(),[zh,en]]));
  function localizeUI(markStatic=false){
    const lang=activeLocale==='zh'?'zh':'en';
    const roots=['appContainer','staffPortalContainer'].map(id=>document.getElementById(id)).filter(root=>root&&!root.hidden);
    
    if(roots.length){document.getElementById("staffLanguage").value=activeLocale;}
    if(roots.length)document.documentElement.lang=activeLocale==='zh'?'zh-CN':activeLocale;
    const applyMarked=()=>document.querySelectorAll('[data-ui-zh],[data-ui-key]').forEach(node=>{
      if(node.closest('#loginScreen'))return;
      const pair=node.hasAttribute('data-ui-key')?UI_PAIRS[Number(node.dataset.uiKey)]:[node.dataset.uiZh,node.dataset.uiEn];
      const text=lang==='en'&&pair?previewText(pair[1],activeLocale):pair?.[0]; if(text!=null&&node.textContent!==text)node.textContent=text;
    });
    applyMarked();
    // Translate only exact, allow-listed UI phrases. User-entered names, notes,
    // service names, room names and field values are deliberately not translated.
    for(const root of markStatic?['appContainer','staffPortalContainer'].map(id=>document.getElementById(id)).filter(Boolean):[]){
      const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      const candidates=[]; let node;
      while((node=walker.nextNode())){
        const parent=node.parentElement; if(!parent)continue;
        if(parent.closest('script,style,textarea,input,[contenteditable="true"],[data-user-content],.customer-name,.employee-name,.service-name,.user-data,[data-ui-zh],[data-ui-key]'))continue;
        const raw=node.nodeValue||''; if(!raw.trim())continue;
        const pair=autoUiPair(raw); if(pair)candidates.push({node,pair});
      }
      for(const item of candidates){
        const {node,pair}=item; if(!node.parentNode)continue;
        const parent=node.parentElement;
        if(parent.tagName==='OPTION'){
          // Preserve the original implicit option value before translating its label.
          if(!parent.hasAttribute('value'))parent.setAttribute('value',parent.value);
          parent.dataset.uiZh=pair[0]; parent.dataset.uiEn=pair[1];
        }else{
          const span=document.createElement('span'); span.dataset.uiZh=pair[0]; span.dataset.uiEn=pair[1];
          span.textContent=pair[0]; node.parentNode.replaceChild(span,node);
        }
      }
    }
    applyMarked();
    // Translate known UI placeholders and accessibility labels without touching user values.
    const attrPairs={'placeholder':'dataUiPlaceholder','title':'dataUiTitle','aria-label':'dataUiAria'};
    for(const [attr,prefix] of Object.entries(attrPairs)){
      document.querySelectorAll(`[${attr}]`).forEach(node=>{
        if(!markStatic&&!node.dataset[prefix+'Zh'])return;
        if(node.closest('[data-user-content],.user-data,[contenteditable]'))return;
        const key=prefix+'Zh',enKey=prefix+'En';
        if(!node.dataset[key] || ![node.dataset[key],node.dataset[enKey],node.dataset[prefix+'Last']].includes(node.getAttribute(attr))){ delete node.dataset[key]; delete node.dataset[enKey]; if(!markStatic)return;
          const p=catalogPair(node.getAttribute(attr))||placeholderPair(node.getAttribute(attr))||autoUiPair(node.getAttribute(attr)); if(p){node.dataset[key]=p[0];node.dataset[enKey]=p[1];}
        }
        if(node.dataset[key]){const next=displayPair(node.dataset[key],node.dataset[enKey],node.closest('#loginScreen')?loginLang:activeLocale);node.dataset[prefix+'Last']=next;if(node.getAttribute(attr)!==next)node.setAttribute(attr,next);}
      });
    }
  }


  let uiPending=false;
  const uiObserver=new MutationObserver(()=>{if(!uiPending){uiPending=true;queueMicrotask(()=>{uiPending=false;localizeUI();});}});
  uiObserver.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','placeholder','title','aria-label']});

  document.getElementById("staffLanguage").innerHTML=localeOptions(activeLocale);
  document.getElementById("loginLocale").innerHTML=localeOptions(loginLang);
  document.getElementById("staffLanguage").onchange=e=>setInterfaceLanguage(e.target.value);
  paintLogin();
  localizeUI(true);
  Promise.all([loadCatalog(),loadRuntimeCatalog(),loadPreview(activeLocale)]).then(()=>{paintLogin();applyAppearance();localizeUI();});
  initOtterFloatingLauncher();
  initFirebaseSync();
