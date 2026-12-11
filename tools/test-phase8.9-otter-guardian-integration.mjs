import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const functions=fs.readFileSync(new URL("../functions/index.js",import.meta.url),"utf8");
const rules=fs.readFileSync(new URL("../firestore.rules",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../assets/app.mjs",import.meta.url),"utf8");
const sw=fs.readFileSync(new URL("../firebase-messaging-sw.js",import.meta.url),"utf8");
test("Guardian scheduled sweep runs every five minutes in UTC",()=>{
  assert.match(functions,/schedule:"every 5 minutes"/);
  assert.match(functions,/timeZone:"Etc\/UTC"/);
  assert.match(functions,/exports\.otterGuardianSweep\s*=\s*onSchedule/);
});
test("Guardian scans only owner-derived tenant paths and checks Premium entitlement",()=>{
  assert.match(functions,/rootDoc\.id\.startsWith\("tenant_"\)/);
  assert.match(functions,/guardianPremium\(ownerUid,storeCode\)/);
  assert.match(functions,/rootDoc\.id==="default_store"/);
});
test("Device registration requires authenticated verified identity and validates employee portal mapping",()=>{
  assert.match(functions,/request\.auth\.token\.email_verified!==true/);
  assert.match(functions,/guardianAuthorizedDeviceUser/);
  assert.match(functions,/portalDisabled!==true/);
  assert.match(functions,/hashId\(token\)/);
});
test("Alert acknowledgement is limited to owner or alert recipient",()=>{
  assert.match(functions,/alert\.recipientUids\.includes\(uid\)/);
  assert.match(functions,/patch\.status="acknowledged"/);
});
test("Firestore rules keep device tokens and entitlement cache server-only",()=>{
  assert.match(rules,/guardianDevices[\s\S]*?allow read, write: if false/);
  assert.match(rules,/guardianMeta[\s\S]*?allow read, write: if false/);
  assert.match(rules,/request\.auth\.uid in resource\.data\.recipientUids/);
  assert.match(rules,/guardianSettings[\s\S]*?guardianOwner\(\)/);
});
test("Owner settings validate thresholds and allow only public VAPID key",()=>{
  assert.match(rules,/appointmentLeadMinutes >= 5/);
  assert.match(rules,/lateGraceMinutes <= 60/);
  assert.match(rules,/vapidKey\.size\(\) <= 512/);
});
test("Owner and staff clients register FCM tokens through the callable, never write token docs directly",()=>{
  assert.match(app,/firebase-messaging\.js/);
  assert.match(app,/otterGuardianRegisterDevice/);
  assert.doesNotMatch(app,/setDoc\([^)]*guardianDevices/);
});
test("Staff alert feed queries only alerts addressed to the authenticated staff UID",()=>{
  assert.match(app,/where\('recipientUids','array-contains',uid\)/);
});
test("Messaging worker handles background notifications and click-through",()=>{
  assert.match(sw,/onBackgroundMessage/);
  assert.match(sw,/notificationclick/);
});

test("Guardian notification routing respects store-level therapist and reception preferences",()=>{
  const guardian=fs.readFileSync(new URL("../functions/guardian.js",import.meta.url),"utf8");
  assert.match(guardian,/settings\.notifyReceptionists!==false/);
  assert.match(guardian,/settings\.notifyTherapists===false/);
  assert.match(guardian,/portalByEmployee/);
});
test("Acknowledged incidents are resolved when their condition clears",()=>{
  const guardian=fs.readFileSync(new URL("../functions/guardian.js",import.meta.url),"utf8");
  assert.ok(guardian.includes('["open","acknowledged"].includes(data.status)'));
});

test("Device token removal remains available after a Premium subscription expires",()=>{
  const start=functions.indexOf("exports.otterGuardianRemoveDevice");
  const end=functions.indexOf("exports.otterGuardianAcknowledgeAlert",start);
  assert.ok(start>=0&&end>start);
  assert.doesNotMatch(functions.slice(start,end),/guardianPremium/);
});
test("Owner can disable this device's web push subscription",()=>{
  assert.match(app,/guardianDisablePushForCurrentUser/);
  assert.match(app,/deleteToken\(messaging\)/);
});

test("Staff alert center offers per-device push enrollment and removal",()=>{
  assert.match(app,/guardianOpenStaffAlerts/);
  assert.match(app,/guardianEnablePushForCurrentUser\(\)/);
  assert.match(app,/guardianDisablePushForCurrentUser\(\)/);
});

test("FCM outbox retries failed or newly enrolled devices without repeating successful deliveries",()=>{
  const guardian=fs.readFileSync(new URL("../functions/guardian.js",import.meta.url),"utf8");
  assert.match(guardian,/pushSentDeviceIds/);
  assert.match(guardian,/pendingAlerts/);
  assert.match(guardian,/already\.has\(d\.id\)/);
  assert.match(guardian,/pushLastAttemptAt/);
});

test("Urgent escalation threshold is owner-configurable and validated",()=>{
  assert.match(app,/ogEscalation/);
  assert.match(app,/escalationMinutes:escalation/);
  assert.match(rules,/escalationMinutes >= 5/);
  assert.match(rules,/escalationMinutes <= 60/);
});
test("Escalation uses a separate delivery ledger and only targets unacknowledged urgent alerts",()=>{
  const guardian=fs.readFileSync(new URL("../functions/guardian.js",import.meta.url),"utf8");
  assert.match(guardian,/a\.severity!=="urgent"/);
  assert.match(guardian,/escalationSentDeviceIds/);
  assert.match(guardian,/deliveryField:"escalationSentDeviceIds"/);
  assert.match(guardian,/now-created>=escalationDelay\(a,escalationMinutes\)\*60000/);
});

test("Staff live alert feed filters to open/acknowledged records and has a composite Firestore index",()=>{
  assert.match(app,/where\('status','in',\['open','acknowledged'\]\)/);
  const indexes=JSON.parse(fs.readFileSync(new URL("../firestore.indexes.json",import.meta.url),"utf8"));
  const index=indexes.indexes.find(x=>x.collectionGroup==="guardianAlerts");
  assert.ok(index);
  assert.ok(index.fields.some(x=>x.fieldPath==="recipientUids"&&x.arrayConfig==="CONTAINS"));
  assert.ok(index.fields.some(x=>x.fieldPath==="status"));
});

test("Owner can review persisted Guardian incident history",()=>{
  assert.match(app,/otterGuardianHistory/);
  assert.match(app,/getDocsFromServer\(query\(guardianAlertCollection\(\),orderBy\('createdAt','desc'\),limit\(50\)\)\)/);
  assert.match(app,/Incident log/);
});

test("FCM uses data-only web push so the service worker controls one notification display",()=>{
  const guardian=fs.readFileSync(new URL("../functions/guardian.js",import.meta.url),"utf8");
  assert.match(guardian,/title:alert\.title,body:alert\.body/);
  assert.doesNotMatch(guardian,/notification:\{title:alert\.title/);
  assert.match(sw,/payload\.data\?\.title/);
  assert.match(sw,/payload\.data\?\.body/);
});
