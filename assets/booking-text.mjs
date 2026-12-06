const digits = '零一二三四五六七八九';
const words = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const numeral = '[0-9]{1,3}|[零〇一二两三四五六七八九十]{1,4}|'+words.join('|');
const number = input => {
  const value = String(input || '').toLowerCase().replace(/[两〇]/g,ch=>ch==='两'?'二':'零');
  if (/^\d+$/.test(value)) return Number(value);
  if (words.includes(value)) return words.indexOf(value);
  if (value.length===1 && digits.includes(value)) return digits.indexOf(value);
  const tens = /^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/.exec(value);
  return tens ? (tens[1] ? digits.indexOf(tens[1]) : 1)*10+(tens[2]?digits.indexOf(tens[2]):0) : null;
};

function addDays(day,days) {
  const date = new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}

function validDate(year,month,day) {
  const candidate = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  return Number.isFinite(Date.parse(candidate)) && new Date(candidate).toISOString().slice(0,10)===candidate ? candidate : '';
}

function dateFrom(text,today) {
  const exact = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b|(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})[日号]/g) || [];
  if (exact.length===1) return validDate(...exact[0].match(/\d+/g).map(Number));
  if (exact.length>1) return '';
  const days = [];
  if (/大后天|\bthree days from (?:now|today)\b/.test(text)) days.push(3);
  else if (/后天|\bday after tomorrow\b/.test(text)) days.push(2);
  else if (/明天|\btomorrow\b/.test(text)) days.push(1);
  if (/今天|\btoday\b(?!\s*\))/g.test(text) && !/\bthree days from today\b/.test(text)) days.push(0);
  const chinese = /([本下])(?:周|星期)([一二三四五六日天])/.exec(text);
  const english = /\b(this|next)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.exec(text);
  if (chinese || english) {
    const weekday = chinese ? '一二三四五六日'.indexOf(chinese[2].replace('天','日')) : 
      ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].indexOf(english[2]);
    const current = (new Date(today+'T12:00:00Z').getUTCDay()+6)%7;
    days.push(weekday-current+((chinese?.[1]==='下'||english?.[1]==='next')?7:0));
  }
  return days.length===1 ? addDays(today,days[0]) : '';
}

function timeFrom(text) {
  const all = [];
  const chinese = new RegExp(`(凌晨|早上|上午|中午|下午|傍晚|晚上)?\\s*([${digits}两十0-9]{1,3})\\s*[点時时](?:\\s*(半|一刻|三刻|[0-9]{1,2}分|[0-9]{2}(?![0-9个人人位])))?`,'g');
  for (const match of text.matchAll(chinese)) {
    if (/^\s*(?:个)?小时/.test(text.slice(match.index+match[0].length)) || /小$/.test(text.slice(0,match.index))) continue;
    if (!match[1] && Number(number(match[2]))<=12) {all.push(null);continue;}
    const hour = number(match[2]), period = match[1];
    const minute = ({半:30,一刻:15,三刻:45})[match[3]] ?? Number((match[3] || '0').replace('分',''));
    const resolved = /^(中午|下午|傍晚|晚上)$/.test(period) && hour<12 ? hour+12 : period==='凌晨'&&hour===12 ? 0 : hour;
    all.push([resolved,minute]);
  }
  for (const match of text.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b/g)) {
    const hour = Number(match[1]);
    all.push(hour>=1 && hour<=12?[hour%12+(match[3]==='p'?12:0),Number(match[2] || 0)]:null);
  }
  for (const match of text.matchAll(/\b(\d{1,2}):(\d{2})\b(?!\s*[ap]\.?m\b)/g)) {
    all.push([Number(match[1]),Number(match[2])]);
  }
  const wordTime = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+([ap])\.?m\.?\b/g;
  for (const match of text.matchAll(wordTime)) all.push([number(match[1])%12+(match[2]==='p'?12:0),0]);
  if (/\b(?:at\s+)?noon\b/.test(text)) all.push([12,0]);
  if (all.length!==1 || !all[0]) return '';
  const [hour,minute] = all[0];
  return hour>=0 && hour<24 && minute>=0 && minute<60 ? [hour,minute].map(value=>String(value).padStart(2,'0')).join(':') : '';
}

function durationFrom(text) {
  if (/半\s*(?:个)?小时|\bhalf (?:an? )?hour\b/.test(text)) return 30;
  if (/一个半\s*小时|\bone and a half hours?\b/.test(text)) return 90;
  const match = new RegExp(`(${numeral})\\s*(?:[-–]\\s*)?(分钟|分(?:钟)?(?!批)|mins?\\b|minutes?\\b|(?:个)?小时|hours?\\b)`,'i').exec(text);
  if (!match) return /\ban hour\b/.test(text) ? 60 : null;
  const value = number(match[1]);
  return value===null ? null : value*(/小时|^hour/.test(match[2]) ? 60 : 1);
}

function waitFrom(text) {
  const marked = text.match(/(?:最多(?:可以|能)?等|最久(?:可以|能)?等|等待上限|最多等待)\s*([^。；，,;]+)/)
    || text.match(/(?:max(?:imum)?\s*(?:wait(?:ing)?\s*(?:time)?)?|can wait(?: up to)?|up to)\s*([^.!;,]+)/);
  if (!marked) {
    if (/不(?:能|要|用)等|全部同时|一起开始|\bno wait(?:ing)?\b|\ball (?:start )?together\b/.test(text)) return {value:0};
    return {value:null};
  }
  const value = durationFrom(marked[1]);
  return {value:value!==null && value>=0 && value<=180 ? value : null,unclear:value===null || value<0 || value>180};
}

const serviceFamilies = [
  [/足疗|足底|脚底|足部|reflexology|\bfoot(?: massage)?\b/,/足疗|足底|脚底|足部|reflexology|\bfoot\b/],
  [/全身|身体按摩|\bfull[ -]body\b/,/全身|身体按摩|\b(?:full[ -])?body\b|瑞典|swedish|深层|deep tissue/],
  [/组合|套餐|\bcombo\b|\bcombination\b/,/组合|套餐|\bcombo\b|\bcombination\b/],
  [/瑞典|swedish/,/瑞典|swedish/],
  [/深层|deep tissue/,/深层|deep tissue/]
];
const traditionalBookingTerms = {
  '點':'点','鐘':'钟','後':'后','週':'周','禮':'礼','號':'号','顧':'顾','時':'时','個':'个','兩':'两','體':'体',
  '組':'组','層':'层','療':'疗','腳':'脚','師':'师','稱':'称','預':'预','約':'约','長':'长','暫':'暂',
  '換':'换','無':'无','還':'还','總':'总','這':'这','為':'为','處':'处'
};
const canonical = input=>String(input || '').normalize('NFKC').toLowerCase()
  .replace(/[點鐘後週禮號顧時個兩體組層療腳師稱預約長暫換無還總這為處]/g,ch=>traditionalBookingTerms[ch])
  .replace(/\s+/g,' ').trim();
const escapePattern = input=>input.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

function serviceFrom(clause,services,duration) {
  const exact = services.filter(service=>{
    const name = canonical(service.name);
    return name && (/[a-z]/.test(name) ? new RegExp(`\\b${escapePattern(name)}(?:s)?\\b`).test(clause) : clause.includes(name));
  });
  const families = serviceFamilies.filter(([phrase])=>phrase.test(clause));
  const familyMatches = services.filter(service=>families.some(([,pattern])=>pattern.test(canonical(service.name))));
  const candidates = exact.length ? exact.filter(service=>!exact.some(other=>other!==service
    && canonical(other.name)!==canonical(service.name) && canonical(other.name).includes(canonical(service.name)))) : familyMatches;
  if (candidates.length===1) return {service:candidates[0]};
  if (duration) {
    const matches = candidates.filter(service=>Number(service.duration)===duration);
    if (matches.length===1) return {service:matches[0]};
  }
  return {ambiguous:candidates.length>1};
}

function staffFrom(clause,employees) {
  if (/不指定|不限技师|\bany therapist\b|\bno preference\b/.test(clause)) return {};
  const marker = /点名|指定|\b(?:with|request(?:s|ed)?|prefer(?:s)?)\s+/.exec(clause);
  if (!marker) return {};
  const following = clause.slice(marker.index+marker[0].length).trim();
  const hits = employees.filter(employee=>{
    const name = canonical(employee.name);
    return name && (/[a-z]/.test(name)
      ? new RegExp(`^${escapePattern(name)}(?:\\b|$)`).test(following)
      : following.startsWith(name));
  }).sort((a,b)=>b.name.length-a.name.length);
  if (!hits.length || (hits[1] && canonical(hits[1].name)===canonical(hits[0].name))) return {unclear:true};
  return {staffId:hits[0].id};
}

export function parseBookingText(input,{today,services=[],employees=[]}) {
  const text = canonical(input).slice(0,600).replace(/\b([ap])\.m\.(?=\s|$)/g,'$1m');
  const date = dateFrom(text,today), time = timeFrom(text), wait = waitFrom(text);
  const issues = [];
  if (!date) issues.push({field:'date'});
  if (!time) issues.push({field:'time'});
  if (wait.unclear) issues.push({field:'maxWait'});
  const total = new RegExp(`(${numeral})\\s*(?:个(?:人|客人|顾客)|人|位(?:顾客|客人)|guests?\\b|people\\b|persons?\\b)`,'i').exec(text);
  const statedGuests = total ? number(total[1]) : null;
  const clauses = text.split(/\.(?!\d)|[，,；;。!！:：\n]+(?!(?:\d{2})\b)|\s+(?:and\s+(?=(?:another|one|two|three|four|five|\d)\b)|另外(?=[一二两三四五六七八九\d]))/)
    .map(clause=>clause.trim()).filter(Boolean);
  const arrangements = [];
  let previousQuantity = 0;
  for (const clause of clauses) {
    if (/最多(?:可以|能)?等|最久(?:可以|能)?等|最多等待|等待上限|\b(?:max(?:imum)?\s+wait|can wait|up to)\b/.test(clause)) continue;
    const explicitDuration = durationFrom(clause);
    const {service,ambiguous} = serviceFrom(clause,services,explicitDuration);
    const count = new RegExp(`^(?:and\\s+)?(?:另(?:外)?\\s*)?(${numeral})(?:\\s*[位个](?!小)|\\s+(?!(?:minutes?|hours?|mins?)\\b))`,'i').exec(clause);
    const embedded = new RegExp(`(${numeral})\\s*位\\s*(?=做|点名|指定|要做)`,'i').exec(clause);
    const another = /^(?:another\b|the other\b|另一位|剩下一位)/.test(clause);
    const {staffId,unclear} = staffFrom(clause,employees);
    const headingOnly = /^(?:(?:\d+|[一二两三四五六七八九十]+)\s*(?:个人|位客人|位顾客|人)|(?:\d+|one|two|three|four|five|six)\s+(?:people|guests?))[。.]?$/.test(clause);
    if (!service && !ambiguous && !count && !embedded && !another && (unclear || staffId) && previousQuantity) {
      const first = arrangements.length-previousQuantity;
      if (previousQuantity===1 && !unclear && !arrangements[first].staffId) {
        arrangements[first].staffId = staffId;
      } else {
        for (let index=first;index<arrangements.length;index++) issues.push({field:'staff',index});
      }
      continue;
    }
    const hasArrangement = service || ambiguous || unclear || staffId || ((count || embedded) && !headingOnly);
    if (!hasArrangement) continue;
    const quantity = another ? 1 : count || embedded ? number((count || embedded)[1]) : statedGuests && clauses.length===1 ? statedGuests : 1;
    if (!quantity || quantity>30 || arrangements.length+quantity>30) {
      issues.push({field:'guests'});break;
    }
    previousQuantity = quantity;
    const duration = explicitDuration ?? Number(service?.duration || 0);
    for (let i=0;i<quantity;i++) {
      const index = arrangements.length;
      if (!service) issues.push({field:'service',index,ambiguous:!!ambiguous});
      if (unclear) issues.push({field:'staff',index});
      if (!(duration>=15 && duration<=720) && (service || explicitDuration!==null)) issues.push({field:'duration',index});
      arrangements.push({serviceId:service?.id || '',duration:duration>=15 && duration<=720 ? duration : '',staffId:staffId || ''});
    }
  }
  const guests = statedGuests ?? (arrangements.length || null);
  if (!Number.isInteger(guests) || guests<1 || guests>30 || arrangements.length>guests) issues.push({field:'guests'});
  if (guests>=1 && guests<=30) while (arrangements.length<guests) {
    issues.push({field:'service',index:arrangements.length});
    arrangements.push({serviceId:'',duration:'',staffId:''});
  }
  // Require manual assignment when gender preferences appear in speech or notes.
  if (/[男女](?:技师|按摩师|师傅)|\b(?:female|male|woman|man)\s+(?:therapists?|masseuses?|masseurs?)\b/.test(text)) {
    issues.push({field:'gender'});
    for (const guest of arrangements) guest.genderPreference = 'review';
  }
  return {date,time,guests,arrangements,maxWait:wait.value,issues};
}
