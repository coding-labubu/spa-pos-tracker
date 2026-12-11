const {escalationDelay}=require("./safety-response");
"use strict";
const crypto = require("node:crypto");

function clean(value, max = 180) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function hashId(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 40);
}
function localClock(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  }).formatToParts(now).map(p => [p.type,p.value]));
  return {date:`${parts.year}-${parts.month}-${parts.day}`, minute:Number(parts.hour)*60+Number(parts.minute)};
}
function parseMinute(value) {
  const s=String(value||"").trim();
  let m=s.match(/^(\d{1,2}):(\d{2})(?:\s*([ap]m))?$/i);
  if(!m)return null;
  let h=Number(m[1]),min=Number(m[2]);
  if(min>59||h>23)return null;
  if(m[3]){if(h<1||h>12)return null;h=h%12+(m[3].toLowerCase()==="pm"?12:0);}
  return h*60+min;
}
function activeAppointment(a) {
  const s=String(a.status||"").toLowerCase();
  return !["已取消","已完成","已开钟","已开始","进行中","服务中","已结束","取消","完成","cancelled","completed","started","ended","in_progress"].includes(s);
}
function guestStaffIds(a) {
  const rawCount=Number(a.clientCount||a.guestCount||a.personCount||a.count||1);
  const count=Math.max(1,Math.min(30,Number.isFinite(rawCount)?Math.floor(rawCount):1));
  const rows=Array.isArray(a.guestArrangements)?a.guestArrangements:[];
  const normalize=id=>["待分配","未分配","none","null","undefined"].includes(String(id||"").trim().toLowerCase())?"":clean(id||"");
  if(rows.length||Array.isArray(a.staffIds))return Array.from({length:count},(_,i)=>normalize(rows[i]?.staffId||a.staffIds?.[i]||""));
  return Array.from({length:count},(_,i)=>i===0?normalize(a.staffId||""):"");
}
function evaluateStore({storeCode,ownerUid,root,appointments=[],timers=[],employees=[],settings={},now=Date.now()}) {
  if(settings.enabled!==true)return [];
  const timeZone=clean(root.storeZone||"America/Los_Angeles",80);
  let clock;
  try{clock=localClock(now,timeZone);}catch{clock=localClock(now,"America/Los_Angeles");}
  const lead=Math.max(5,Math.min(120,Number(settings.appointmentLeadMinutes)||15));
  const grace=Math.max(2,Math.min(60,Number(settings.lateGraceMinutes)||10));
  const staffById=new Map(employees.map(e=>[String(e.id),e]));
  const alerts=[];
  const push=(type,severity,refId,title,body,extra={})=>{
    const dedupeKey=`${type}:${refId}:${clock.date}`;
    const recipients=new Set([ownerUid]);
    for(const id of extra.staffIds||[]){
      const emp=staffById.get(String(id));
      if(emp?.portalUid)recipients.add(emp.portalUid);
    }
    alerts.push({
      id:"ga_"+hashId(dedupeKey),dedupeKey,type,severity,storeCode,
      refId:clean(refId,180),refType:extra.refType||"operation",
      title:clean(title,140),body:clean(body,320),
      recipientUids:[...recipients].filter(Boolean),
      notifyRoles:extra.notifyRoles||["manager","receptionist"],
      status:"open",createdAt:new Date(now),updatedAt:new Date(now)
    });
  };
  for(const a of appointments){
    if(!a||!activeAppointment(a)||String(a.date||"")!==clock.date)continue;
    const minute=parseMinute(a.time);
    if(minute===null)continue;
    const delta=minute-clock.minute;
    const assigned=guestStaffIds(a);
    const missing=assigned.some(id=>!id);
    const ref=String(a.id||a.key||"unknown");
    if(missing&&delta>=-grace&&delta<=Math.max(lead,30)){
      push("appointment_unassigned","warning",ref,"预约仍有顾客未分配技师 / Guest(s) still need therapist assignment",`${a.time||""} · 请检查技师与房间安排 / Check therapist and room assignments.`,{refType:"appointment",notifyRoles:["manager","receptionist"],staffIds:assigned.filter(Boolean)});
    }
    if(delta>0&&delta<=lead){
      push("appointment_soon","info",ref,"预约即将开始 / Appointment starting soon",`${a.time||""} · 请确认顾客到店及接待准备 / Confirm arrival and readiness.`,{refType:"appointment",staffIds:assigned.filter(Boolean)});
    }else if(delta<=-grace){
      push("appointment_overdue","urgent",ref,"预约已过开始时间 / Booking is overdue",`${a.time||""} · 请核对顾客到店和服务状态 / Check arrival and service status.`,{refType:"appointment",staffIds:assigned.filter(Boolean)});
    }
  }
  for(const t of timers){
    if(!t||t.cancelled===true||["cancelled","已取消","取消"].includes(String(t.status||"").toLowerCase()))continue;
    const end=Number(t.endTime);
    if(!Number.isFinite(end))continue;
    if(end<=now||t.earlyEndedAt){
      const ref=String(t.id||t.key||"unknown");
      push("timer_checkout_due","urgent",ref,"服务已结束，等待结账 / Service awaiting checkout",`${clean(t.staffName||"技师",60)} · ${clean(t.serviceName||"服务",80)} · 请核对结账状态 / Reconcile checkout.`,{refType:"timer",staffIds:[t.staffId].filter(Boolean)});
    }
  }
  if(root.paymentPending&&typeof root.paymentPending==="object"){
    push("payment_pending","urgent",clean(root.paymentPending.key||"pending",100),"存在待核对支付 / Payment needs review", "请先核对 Square / 收款状态，避免重复扣款 / Reconcile payment status before retrying.",{refType:"payment"});
  }
  return alerts;
}


function incidentActionPolicy({role="therapist",isOwner=false,isRecipient=false,action,assignedToUid=null,uid=null,status="open"}) {
  if(!isOwner&&!isRecipient)return {allowed:false,reason:"not_recipient"};
  if(status==="resolved"&&action!=="note")return {allowed:false,reason:"already_resolved"};
  const manager=isOwner||["manager","receptionist"].includes(role);
  if(action==="resolve"&&!manager)return {allowed:false,reason:"manager_required"};
  if(action==="claim"&&assignedToUid&&assignedToUid!==uid&&!manager)return {allowed:false,reason:"assigned_to_other"};
  return {allowed:true,reason:null};
}

function responsePlaybook(type, severity="warning") {
  const common = [
    "确认现场实际情况，不要只依据自动提醒判断。",
    "联系相关员工或前台，确认由谁负责下一步。",
    "处理完成后记录结果，保留必要的审计记录。"
  ];
  const playbooks = {
    appointment_overdue: [
      "先确认顾客是否已经到店、是否正在等待或已经开始服务。",
      "联系预约技师与前台；如果技师无法接待，由店长确认是否调整人员或时间。",
      "未经顾客确认，不要自动改动预约时间或分配。"
    ],
    appointment_unassigned: [
      "核对多人预约中的每位顾客是否都有合适的技师。",
      "联系前台或店长补齐缺少的分配，并检查房间/设备安排。",
      "不要自动将同一位技师分配给互相冲突的服务。"
    ],
    appointment_soon: [
      "确认顾客到店情况及预约项目。",
      "确认技师、房间和设备已经准备好。",
      "若安排有变化，交由有权限的员工在预约中心更新。"
    ],
    timer_checkout_due: [
      "先向技师确认服务是否已经结束，以及是否有加钟或提前结束记录。",
      "核对实际服务项目、时长、价格和小费。",
      "由授权前台/店长完成结账；不要为了清除提醒而重复收款。"
    ],
    payment_pending: [
      "先核对 Square Terminal 与 SpaTally 的交易状态。",
      "确认是否已扣款、是否仍在处理中，再决定下一步。",
      "在状态查清前不要重复提交扣款或重复记账。"
    ]
  };
  return [...(playbooks[type] || common), ...(severity === "urgent" ? ["如果涉及人员安全或即时危险，立即执行门店安全流程并联系当地紧急服务；不要等待 Otter 的下一轮检查。"] : [])];
}

async function readManifest(db,storeCode,root,key,group,max=500) {
  const ids=root?.operationalIds?.[key];
  if(!Array.isArray(ids)||ids.length>max||new Set(ids).size!==ids.length)throw new Error(`Guardian manifest invalid or exceeds scan limit: ${key}`);
  const rows=await Promise.all(ids.map(id=>db.doc(`businesses/${storeCode}/${group}/${id}`).get()));
  if(rows.some(s=>!s.exists))throw new Error(`Guardian manifest references missing ${key} record`);
  return rows.map(s=>s.data()).filter(r=>r&&r.id&&r.record&&r.id==="r_"+encodeURIComponent(r.key)).map(r=>r.record);
}
async function readEmployees(db,storeCode,root,max=300) {
  const ids=root?.employeeIds;
  if(!Array.isArray(ids)||ids.length>max||new Set(ids).size!==ids.length)throw new Error("Guardian employee manifest invalid or exceeds scan limit");
  const rows=await Promise.all(ids.map(id=>db.doc(`businesses/${storeCode}/employees/${id}`).get()));
  if(rows.some(s=>!s.exists))throw new Error("Guardian employee manifest references missing record");
  return rows.map(s=>s.data()).filter(e=>e&&e.id);
}
async function deliverAlerts({db,messaging,storeCode,alerts,devices}) {
  const sent=[];
  if(!messaging||!alerts.length||!devices.length)return sent;
  for(const alert of alerts){
    const deliveryField=alert.deliveryField||"pushSentDeviceIds";
    const already=new Set(Array.isArray(alert[deliveryField])?alert[deliveryField]:[]);
    const tokens=devices.filter(d=>alert.recipientUids.includes(d.uid)&&d.token&&!already.has(d.id)).map(d=>({token:d.token,id:d.id}));
    for(let i=0;i<tokens.length;i+=500){
      const batch=tokens.slice(i,i+500);
      const result=await messaging.sendEachForMulticast({
        tokens:batch.map(x=>x.token),
        data:{storeCode,alertId:alert.id,type:alert.type,refId:alert.refId,
          title:alert.title,body:alert.body,escalation:alert.escalation?"true":"false"},
        webpush:{headers:{Urgency:"high"},fcmOptions:{link:require("./environment").notificationLink()}}
      });
      result.responses.forEach((r,index)=>{
        if(r.success)sent.push({alertId:alert.id,deviceId:batch[index].id,field:deliveryField});
        else if(["messaging/registration-token-not-registered","messaging/invalid-registration-token"].includes(r.error?.code)){
          void db.doc(`businesses/${storeCode}/guardianDevices/${batch[index].id}`).delete().catch(()=>{});
        }
      });
    }
  }
  return sent;
}
async function scanMerchant({db,messaging,storeCode,ownerUid,root,now=Date.now()}) {
  const settingsSnap=await db.doc(`businesses/${storeCode}/guardianSettings/config`).get();
  const settings=settingsSnap.exists?settingsSnap.data():{};
  if(settings.enabled!==true)return {skipped:"disabled",created:0,resolved:0,sent:0};
  const [appointments,timers,employees,deviceSnap,existingSnap]=await Promise.all([
    readManifest(db,storeCode,root,"appointments","appointments"),
    readManifest(db,storeCode,root,"timers","activeSessions"),
    readEmployees(db,storeCode,root),
    db.collection(`businesses/${storeCode}/guardianDevices`).get(),
    db.collection(`businesses/${storeCode}/guardianAlerts`).where("status","in",["open","acknowledged"]).get()
  ]);
  const portals=await db.collection(`store_codes/${storeCode}/email_portals`).get();
  const portalByEmployee=new Map();
  for(const p of portals.docs){const v=p.data()||{};if(v.employeeId&&v.uid&&!v.portalDisabled)portalByEmployee.set(String(v.employeeId),{uid:v.uid,role:v.accessRole||"therapist"});}
  for(const e of employees){const portal=portalByEmployee.get(String(e.id));if(portal)e.portalUid=portal.uid;}
  const roleRecipients=new Map();
  for(const p of portals.docs){const v=p.data()||{};if(v.uid&&!v.portalDisabled){const role=v.accessRole||"therapist";if(!roleRecipients.has(role))roleRecipients.set(role,[]);roleRecipients.get(role).push(v.uid);}}
  const candidates=evaluateStore({storeCode,ownerUid,root,appointments,timers,employees,settings,now});
  for(const alert of candidates){
    const allowedRoles=[];
    if(settings.notifyReceptionists!==false)allowedRoles.push("manager","receptionist");
    for(const role of allowedRoles)for(const uid of roleRecipients.get(role)||[])if(!alert.recipientUids.includes(uid))alert.recipientUids.push(uid);
    if(settings.notifyTherapists===false){
      const therapistUids=new Set((portals.docs||[]).filter(p=>(p.data()?.accessRole||"therapist")==="therapist").map(p=>p.data()?.uid).filter(Boolean));
      alert.recipientUids=alert.recipientUids.filter(uid=>uid===ownerUid||!therapistUids.has(uid));
    }
  }
  const activeKeys=new Set(candidates.map(a=>a.dedupeKey));
  const existing=new Map(existingSnap.docs.map(s=>[s.id,s]));
  let created=0,resolved=0;
  const newAlerts=[];
  for(const alert of candidates){
    const ref=db.doc(`businesses/${storeCode}/guardianAlerts/${alert.id}`);
    const prior=existing.get(alert.id);
    if(prior){
      if(prior.data()?.status==="open")continue;
      continue;
    }
    let createdNow=false;
    await db.runTransaction(async tx=>{
      createdNow=false;
      const snap=await tx.get(ref);
      if(snap.exists)return;
      tx.create(ref,{...alert,pushSentDeviceIds:[],createdAt:now,updatedAt:now});
      createdNow=true;
    });
    if(createdNow){newAlerts.push(alert);created++;}
  }
  for(const snap of existingSnap.docs){
    const data=snap.data()||{};
    if(data.type!=="staff_help"&&["open","acknowledged"].includes(data.status)&&!activeKeys.has(data.dedupeKey)){
      await snap.ref.set({status:"resolved",resolvedAt:now,updatedAt:now},{merge:true});
      resolved++;
    }
  }
  const activeUids=new Set([ownerUid,...Array.from(roleRecipients.values()).flat()]);
  const devices=deviceSnap.docs.map(s=>({id:s.id,...s.data()})).filter(d=>activeUids.has(d.uid));
  const activeOpen=existingSnap.docs.map(s=>({id:s.id,...s.data()})).filter(a=>a.status==="open");
  const pendingAlerts=[...newAlerts,...activeOpen];
  const escalationMinutes=Math.max(5,Math.min(60,Number(settings.escalationMinutes)||10));
  const escalationRecipients=new Set([ownerUid]);
  if(settings.notifyReceptionists!==false){
    for(const role of ["manager","receptionist"])for(const uid of roleRecipients.get(role)||[])escalationRecipients.add(uid);
  }
  const escalations=activeOpen.filter(a=>{
    if(a.severity!=="urgent"&&a.type!=="staff_help")return false;
    const created=Number(a.createdAt?.toMillis?.()||a.createdAt||0);
    return created>0&&now-created>=escalationDelay(a,escalationMinutes)*60000;
  }).map(a=>({
    ...a,escalation:true,deliveryField:"escalationSentDeviceIds",
    pushSentDeviceIds:a.escalationSentDeviceIds||[],
    recipientUids:[...escalationRecipients],
    title:"緊急提醒尚未確認 / Escalation: urgent alert unacknowledged",
    body:`${a.title} · ${a.body} · 请尽快安排人员处理 / Please assign someone to respond.`
  }));
  const sentRows=await deliverAlerts({db,messaging,storeCode,alerts:[...pendingAlerts,...escalations],devices});
  const sentByAlert=new Map();
  for(const row of sentRows){const key=`${row.alertId}:${row.field}`;if(!sentByAlert.has(key))sentByAlert.set(key,{field:row.field,ids:[]});sentByAlert.get(key).ids.push(row.deviceId);}
  for(const [key,batch] of sentByAlert){
    const alertId=key.slice(0,key.lastIndexOf(":"));
    const current=[...newAlerts,...existingSnap.docs.map(s=>({id:s.id,...s.data()}))].find(a=>a.id===alertId);
    const already=new Set(current?.[batch.field]||[]);
    for(const id of batch.ids)already.add(id);
    await db.doc(`businesses/${storeCode}/guardianAlerts/${alertId}`).set({
      [batch.field]:[...already],pushLastAttemptAt:now,updatedAt:now
    },{merge:true});
  }
  return {created,resolved,sent:sentRows.length,escalated:escalations.length,scanned:{appointments:appointments.length,timers:timers.length,employees:employees.length}};
}
module.exports={clean,hashId,localClock,parseMinute,evaluateStore,responsePlaybook,incidentActionPolicy,readManifest,readEmployees,deliverAlerts,scanMerchant};
