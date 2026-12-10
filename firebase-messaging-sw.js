/* SpaTally Firebase Cloud Messaging service worker.
   This file only displays server-originated Guardian notifications. */
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js");
firebase.initializeApp({
  apiKey: "AIzaSyCwcwtECiFjZYiny6RruwV0qt7D6kGPcjU",
  authDomain: "spa-pos-tracker-af386.firebaseapp.com",
  projectId: "spa-pos-tracker-af386",
  storageBucket: "spa-pos-tracker-af386.firebasestorage.app",
  messagingSenderId: "799158416407",
  appId: "1:799158416407:web:9a0de7a73583e7ddd45852"
});
const messaging=firebase.messaging();
messaging.onBackgroundMessage(payload=>{
  const title=payload.data?.title||"SpaTally Otter Guardian";
  const options={
    body:payload.data?.body||"A store event needs your attention.",
    icon:"./assets/otter-mascot.png",
    badge:"./assets/otter-mascot.png",
    tag:payload.data?.escalation==="true"?`${payload.data?.alertId}-escalation`:payload.data?.alertId||"spatally-guardian",
    renotify:payload.data?.escalation==="true",
    data:{url:"./",...(payload.data||{})},
    renotify:false
  };
  self.registration.showNotification(title,options);
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL("./",self.location.href).href;
  event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>{
    for(const client of list){if(client.url.startsWith(target)){client.focus();return;}}
    return clients.openWindow(target);
  }));
});
