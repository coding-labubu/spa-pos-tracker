export const placeholders = {
  "休息原因（如轮休/请假）": "Reason for absence (e.g. day off or leave)",
  "会员姓名": "Member name",
  "会员本人输入完整姓名": "Member: enter your full name",
  "使用默认优惠": "Use default discount",
  "例如：客人到店后更换项目": "Example: customer changed service after arrival",
  "初始充值($)": "Initial balance ($)",
  "单价 ($)": "Unit price ($)",
  "固定积分": "Fixed points",
  "备注": "Notes",
  "备注说明": "Notes",
  "备注（可选）": "Notes (optional)",
  "手机号/卡号": "Phone / card number",
  "提成值": "Commission value",
  "搜索会员姓名或手机号...": "Search member name or phone…",
  "搜索名称、分类、SKU / Search": "Search name, category or SKU",
  "搜索姓名或电话 / Search": "Search name or phone",
  "搜索手机号、姓名、Email 或卡号": "Search phone, name, email or card number",
  "搜索编号": "Search code",
  "支出金额 ($)": "Expense amount ($)",
  "支出项目名称（可自定义）": "Expense name (customizable)",
  "时长(分)": "Duration (min)",
  "未知 / Unknown": "Unknown",
  "输入或扫描礼卡编号": "Enter or scan gift card code",
  "输入或扫描编号": "Enter or scan code",
  "邮箱": "Email",
  "金额 ($)": "Amount ($)",
  "项目名称 / Service name": "Service name",
  "预设$": "Preset amount ($)",
  "固定提成 ($)": "Fixed commission ($)",
  "提成比例 (%)": "Commission rate (%)",
  "Search city or time zone / 搜索城市或时区": "Search city or time zone",
  "Search customers / 搜索客户": "Search customers"
};
export function placeholderPair(raw){return Object.hasOwn(placeholders,raw)?[raw,placeholders[raw]]:null;}
export function languageChoice(value){return value==='en'?'en':'zh';}

// Only approved system phrases, never live customer data.
let catalog = Object.create(null);
export async function loadCatalog(){
  try {
    const response=await fetch(new URL('./locales/en.json?v=20261202-global-05b33e',import.meta.url));
    if(!response.ok)throw Error(`HTTP ${response.status}`);
    const data=await response.json();
    if(!data||Array.isArray(data)||typeof data!=='object')throw Error('Invalid catalog');
    for(const [k,v] of Object.entries(data))if(typeof v==='string'&&v.trim()&&!/[\u3400-\u9fff]/.test(v))catalog[k]=v;
  }catch(err){console.warn('Localization catalog unavailable; built-in translations retained',err);}
}
export function catalogPair(raw){const key=String(raw??'').replace(/\s+/g,' ').trim();return Object.hasOwn(catalog,key)?[key,catalog[key]]:null;}

export const previewLocales = ["es", "vi", "ja", "ko", "th", "zh-TW"];
export function previewChoice(v){return previewLocales.includes(v)?v:languageChoice(v);}
let previewCatalog=Object.create(null), previewActive='en', requestId=0;
export async function loadPreview(locale){const id=++requestId;previewCatalog=Object.create(null);previewActive='en';if(!previewLocales.includes(locale))return;try{const r=await fetch(new URL('./locales/'+locale+'.json?v=20261202-global-05b33e',import.meta.url));if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(id!==requestId)return;previewCatalog=Object.fromEntries(Object.entries(data).filter(([k,v])=>typeof v==='string'&&v.trim()));previewActive=locale;}catch(e){console.warn('Preview language unavailable',e);}}
export function previewText(en,locale){return locale===previewActive&&Object.hasOwn(previewCatalog,en)?previewCatalog[en]:en;}

export const localeNames={zh:'简体中文',en:'English','zh-TW':'繁體中文 (Preview)',es:'Español (Preview)',vi:'Tiếng Việt (Preview)',ja:'日本語 (Preview)',ko:'한국어 (Preview)',th:'ภาษาไทย (Preview)'};
export function localeOptions(selected){return Object.entries(localeNames).map(([code,name])=>`<option value="${code}" ${code===selected?'selected':''}>${name}</option>`).join('');}
export function resolveLocale(personal,store,legacy='zh'){return previewChoice(personal||store||legacy);}
export function displayPair(zh,en,locale){return locale==='zh'?zh:previewText(en,locale);}

// Explicit system-only labels; unknown codes remain intact.
const statusPairs = {
 '已预约':['已预约','Booked'], '已取消':['已取消','Cancelled'], '已完成':['已完成','Completed'], '已开钟':['已开钟','Started'], '已到店':['已到店','Arrived'], '等待服务':['等待服务','Waiting'], '服务中':['服务中','In service'], '待结账':['待结账','Awaiting checkout'],
 pending:['待处理','Pending'], contacted:['已联系','Contacted'], done:['完成','Done'], failed:['失败','Failed'], COMPLETED:['已完成','Completed'], CANCELED:['已取消','Cancelled'], PENDING:['待处理','Pending'], IN_PROGRESS:['处理中','In progress'], CANCEL_REQUESTED:['已请求取消','Cancellation requested']
};
export function systemStatus(value,locale){const pair=Object.hasOwn(statusPairs,value)?statusPairs[value]:null;return pair?displayPair(...pair,locale):value;}
export function systemMessage(value,locale){const raw=String(value??'');const m=raw.match(/^(☁️ |⚠️ )?([^/]+) \/ (.+)$/u);return m?(m[1]||'')+displayPair(m[2],m[3],locale):raw;}

export function accountLocaleKey(role,store,uid){return role&&store&&uid?'posLocale:v2:'+JSON.stringify([role,store,uid]):null;}
export function readAccountLocale(storage,key){try{const v=key&&storage.getItem(key);return Object.hasOwn(localeNames,v)?v:null;}catch{return null;}}
export function writeAccountLocale(storage,key,locale){if(!key||!Object.hasOwn(localeNames,locale))return false;try{storage.setItem(key,locale);return true;}catch{return false;}}

// Explicit system phrase lookup; never used to broaden DOM matching.
let runtimeEntries=new Map(), runtimePairs=new Map();
export function installRuntimeCatalog(data){
 if(data?.schemaVersion!==1||!data.entries||Array.isArray(data.entries)||typeof data.entries!=='object')throw Error('Invalid runtime catalog');
 const ids=new Map(), pairs=new Map();
 for(const [id,pair] of Object.entries(data.entries)){
  if(!/^ui\.[a-f0-9]{24}$/.test(id)||!Array.isArray(pair)||pair.length!==2||pair.some(v=>typeof v!=='string')||!pair[1].trim())throw Error('Invalid runtime entry');
  const key=JSON.stringify(pair);if(pairs.has(key))throw Error('Duplicate runtime pair');ids.set(id,pair.slice());pairs.set(key,id);
 }
 runtimeEntries=ids;runtimePairs=pairs;
}
export async function loadRuntimeCatalog(){try{const r=await fetch(new URL('./locales/runtime-catalog.json?v=20261202-global-05b33e',import.meta.url));if(!r.ok)throw Error('HTTP '+r.status);installRuntimeCatalog(await r.json());return true;}catch(e){console.warn('Runtime catalog unavailable; explicit fallback retained',e);return false;}}
export function runtimeId(zh,en){return runtimePairs.get(JSON.stringify([zh,en]))||null;}
export function runtimeText(id,locale,fallback=''){const pair=runtimeEntries.get(id);return pair?displayPair(pair[0],pair[1],locale):fallback;}
export function explicitText(zh,en,locale){const id=runtimeId(zh,en);return id?runtimeText(id,locale):displayPair(zh,en,locale);}
