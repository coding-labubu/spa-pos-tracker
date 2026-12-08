const css = `
:host{display:block;--bg:#f5f3ed;--ink:#173a33;--muted:#526960;--line:#deded4;--paper:#fffef9;--green:#1d5041;--mint:#deede2;--gold:#f5e9cf}*{box-sizing:border-box}:host{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,sans-serif}button{font:inherit;color:inherit;cursor:pointer}button:focus-visible{outline:3px solid #ac7740;outline-offset:3px}.shell{max-width:1140px;margin:auto;padding:0 28px 60px}header{height:74px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:12px}.brand{display:flex;align-items:center;gap:12px;font-weight:750;font-size:24px;letter-spacing:-.055em}.mark{background:var(--green);color:white;width:35px;height:35px;display:grid;place-items:center;border-radius:11px;font:24px Georgia}.profile{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:13px}.avatar{background:var(--mint);border-radius:50%;width:32px;height:32px;display:grid;place-items:center;color:var(--ink);font-weight:750}.chip{display:inline-block;border-radius:24px;padding:4px 10px;background:var(--mint);color:#24513d;font-size:12px;font-weight:650}.chip.gold{background:var(--gold);color:#674a20}nav{display:flex;gap:8px;margin:22px 0 30px}nav button,.button{border:1px solid var(--line);padding:8px 14px;border-radius:9px;background:var(--paper)}nav button[aria-current="page"],.button.primary{background:var(--green);color:white;border-color:var(--green)}h1,h2,h3,p{margin:0}h1{font:500 clamp(30px,5vw,46px)/1.18 Georgia,serif;letter-spacing:-.04em}h2{font-size:19px;margin:0 0 12px}h3{font-size:15px}.subtitle,.muted{color:var(--muted)}.subtitle{margin:7px 0 22px}.grid{display:grid;grid-template-columns:1.2fr 1fr;gap:18px}.panel{background:var(--paper);border:1px solid var(--line);border-radius:17px;padding:20px;margin-bottom:18px}.timer{padding:22px;background:var(--green);color:#fff;border-color:var(--green);background-image:radial-gradient(ellipse at 94% 5%,#447963 0%,transparent 63%)}.timer p{color:#d5e7dd}.clock{font-size:clamp(44px,8vw,78px);line-height:1.1;letter-spacing:-.06em;font-variant-numeric:tabular-nums;margin:14px 0}.row{display:flex;align-items:center;justify-content:space-between;gap:10px}.bar{background:#ffffff35;height:7px;border-radius:20px;overflow:hidden;margin:14px 0}.bar i{display:block;background:#d7bb82;height:100%}.entry{padding:12px 0;border-top:1px solid var(--line);display:flex;gap:14px;justify-content:space-between;align-items:center}.entry small{display:block;color:var(--muted)}.entry strong,.amount{font-variant-numeric:tabular-nums}.entry .time{font-weight:750;white-space:nowrap}.entry>div:nth-child(2){flex:1}.table-wrap{overflow:auto}.calendar{display:grid;grid-template-columns:65px repeat(3,minmax(120px,1fr));min-width:470px}.calendar>*{border-right:1px solid var(--line);border-bottom:1px solid var(--line);min-height:58px;padding:8px}.calendar .head{font-weight:700;background:#faf9f3;min-height:38px}.slot{display:block;padding:6px 8px;background:var(--mint);border:0;border-radius:8px;text-align:left;width:100%}.slot.busy{background:#eeeee8;color:var(--muted);font-size:13px}.date-row{margin-bottom:14px}.paytotal{font:42px Georgia,serif;padding:4px 0 8px}.paid{color:var(--green);font-weight:700}.statement{border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:12px}.statement summary{cursor:pointer;font-weight:650}.notice{font-size:13px;margin-top:12px;color:var(--muted)}dialog{border:1px solid var(--line);border-radius:16px;padding:22px;color:var(--ink);background:var(--paper);width:min(430px,92vw)}dialog::backdrop{background:#102c24a0}dialog p{margin:10px 0}.footer-note{border-top:1px solid var(--line);padding-top:12px;font-size:12px;color:var(--muted)}@media(max-width:690px){.shell{padding-inline:14px}header{height:60px}.grid{grid-template-columns:1fr;gap:0}nav{margin:16px 0 22px}nav button{flex:1}.panel{padding:15px}.profile{font-size:12px}.entry{gap:8px}.calendar{min-width:440px}}

.staff-timer-item+.staff-timer-item{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
#selfBooking label{display:inline-grid;gap:4px;margin:0 8px 8px 0}#selfBooking :is(input,select){padding:6px;max-width:100%}
#selfStart{flex-wrap:wrap;margin-top:14px}#selfStart select{flex:1;min-height:42px;max-width:100%;min-width:120px}

/* Warm paper theme inside the employee workspace shadow root. */
:host{--bg:var(--w-paper,#f6f3ea);--paper:var(--w-card,#fffdf7);--ink:var(--w-ink,#292e25);--muted:var(--w-muted,#565e50);--line:var(--w-edge,#e2dacb);--green:var(--w-moss,#275448);--mint:var(--w-mint,#e7ede1);--gold:var(--w-amber-bg,#fff0d9);font-family:var(--w-sans,system-ui,sans-serif)}
.brand,h1,h2{font-family:var(--w-serif,"Songti SC",Georgia,serif);letter-spacing:-.018em}
.panel,dialog{border-radius:12px;box-shadow:none}
.timer{background:var(--paper);border-color:var(--line);border-inline-start:3px solid var(--green);color:var(--ink)}
.timer p{color:var(--muted)}.timer .clock{color:var(--green);font-weight:700}.bar{background:var(--mint)}.bar i{background:var(--green)}
.entry:hover,.calendar .head{background:var(--mint)}
.slot.busy{background:var(--w-soft,#eee9dd)}button:focus-visible{outline-color:var(--green)}
`;
const addDays=(day,delta)=>{
  const date=new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
};
const minutes=time=>{
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return NaN;
  const [h,m]=time.split(':').map(Number);
  return h*60+m;
};

export function createStaffWorkspace(host,actions) {
  const root=host.attachShadow({mode:'open'});
  const escape=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const l=(...pair)=>escape(actions.text(...pair));
  let model=null, page='home', day='', mode='day', period='today', selected=[];
  const currentDay=()=>actions.today();
  const money=amount=>escape(actions.money(amount));
  const stateLabel=status=>escape(actions.appointmentStatus(status));
  const dateLabel=value=>new Intl.DateTimeFormat(actions.locale()==='en'?'en-US':'zh-CN',{
    timeZone:'UTC',month:'long',day:'numeric',weekday:'long'
  }).format(new Date(value+'T12:00:00Z'));
  const own=()=>model.appointments||[];
  const empty=pair=>`<p class="muted">${l(...pair)}</p>`;
  const openAppointment=item=>{
    const dialog=root.querySelector('#detail');
    root.querySelector('#detail-body').textContent=[item.date,item.time,item.serviceName,item.room,actions.appointmentStatus(item.status)].filter(Boolean).join(' · ');
    dialog.showModal();
  };
  function appointmentAction(item,text,css='button'){
    return `<button class="${css}" data-appointment="${selected.push(item)-1}">${text}</button>`;
  }
  function recordRows(rows){
    return rows.map(row=>`<div class="entry"><span class="time">${escape(row.checkoutAt?actions.clock(row.checkoutAt):row.date)}</span><div><strong>${escape(row.serviceName || actions.text('服务项目','Service'))}</strong><small>${l('已结账','Paid')}</small></div><strong class="amount">${l('提成','Commission')} ${money(row.commission)}</strong></div>`).join('')
      || empty(['暂无服务记录','No service records']);
  }
  function home(){
    const today=currentDay();
    const rows=own().filter(row=>row.date===today&&!['已开钟','started'].includes(row.status)).sort((a,b)=>a.time.localeCompare(b.time));
    const timers=visibleTimers();
    const board=model.teamBoard;
    const mode=model.timerMode||'own-read';
    const roster=board?.employees || [{id:model.employeeId,name:model.name}];
    const permission=({
      'own-read':l('仅看自己 · 只读','Own timers · view only'),
      'all-read':l('查看所有 · 只读','All timers · view only'),
      'all-self-start':l('查看所有 · 仅自己可开单','All timers · start own service only')
    })[mode];
    const timerMarkup=roster.map(person=>{
      const mine=person.id===model.employeeId;
      const indexed=timers.map((timer,index)=>({timer,index})).filter(({timer})=>(timer.staffId||model.employeeId)===person.id);
      const serviceOptions=(board?.services||[]).map(service=>`<option value="${escape(service.id)}">${escape(service.name)}</option>`).join('');
      const canStart=mine&&mode==='all-self-start'&&!indexed.length&&serviceOptions&&!model.timerPending&&navigator.onLine;
      const cards=indexed.map(({timer,index})=>`<div class="staff-timer-item"><div class="row"><strong>${escape(timer.serviceName||'')}</strong><span class="chip" data-timer-state="${index}"></span></div>
        <div class="clock" data-timer-clock="${index}"></div><div class="bar" aria-hidden="true"><i data-progress="${index}"></i></div>
        <div class="row"><p>${escape(actions.clock(timer.startTime))} ${l('开始','Start')}</p><p>${escape(actions.clock(timer.endTime))} ${l('结束','End')}</p></div></div>`).join('');
      return `<section class="panel timer"><div class="row"><h2>${escape(person.name)}${mine?' · '+l('我','Me'):''}</h2>${!cards?`<span class="chip idle">${l('空闲','Idle')}</span>`:''}</div>${cards||
        `<p class="muted">${l('暂无进行中的服务','No active services')}</p>`}
        ${canStart?`<form id="selfStart" class="row"><select name="service" aria-label="${l('服务项目','Service')}" required><option value="">${l('选择项目','Choose service')}</option>${serviceOptions}</select><button type="submit" class="button primary">${l('为自己开单','Start my service')}</button></form>`:''}</section>`;
    }).join('');
    return `<h1>${l('员工计时工作台','Staff timers')}</h1><p class="subtitle">${dateLabel(today)} · ${permission}</p>
      ${model.timerNotice?`<p class="notice" role="status">${escape(model.timerNotice)}</p>`:''}
      ${mode!=='own-read'&&!board?`<p class="notice" role="status">${l('正在等待门店计时看板同步。','Waiting for the store timer board to sync.')}</p>`:''}
      <div class="grid"><div>${timerMarkup}</div>
      <section class="panel"><div class="row"><h2>${l('我的今日预约','My appointments today')}</h2><span class="chip">${rows.length} ${l('笔','booked')}</span></div>
      ${rows.map(item=>`<div class="entry"><span class="time">${escape(item.time)}</span><div><strong>${escape(item.serviceName)}</strong><small>${escape(item.room||'')}${item.room?' · ':''}${stateLabel(item.status)}</small></div>${appointmentAction(item,l('查看','View'))}</div>`).join('')||empty(['今日暂无预约','No appointments today'])}</section></div>
      <section class="panel"><div class="row"><h2>${l('我的今日服务记录','My service records today')}</h2><button class="button" data-go="records">${l('查看全部','View all')}</button></div>${recordRows((model.orders||[]).filter(row=>row.date===today).slice(0,6))}</section>`;
  }
  function calendar(){
    const columns=[...(model.bookingMode==='own-read'?[]:model.bookingBoard?.columns||[])];
    if(!columns.some(col=>col.id===model.employeeId))columns.unshift({id:model.employeeId,name:model.name});
    const mine=own();
    const available=model.bookingMode==='own-read'||!model.bookingBoard
      ? mine
      : [...mine,...model.bookingBoard.appointments.filter(row=>row.staffId!==model.employeeId||
        !mine.some(item=>item.date===row.date&&item.time===row.time))];
    if(available.some(row=>!columns.some(col=>col.id===row.staffId)))columns.push({id:'',name:actions.text('待分配','Unassigned')});
    const visible=available.filter(row=>!['已取消','cancelled','已完成','completed'].includes(row.status));
    const [y,m]=day.split('-').map(Number);
    const days=new Date(Date.UTC(y,m,0)).getUTCDate();
    const blanks=new Date(Date.UTC(y,m-1,1)).getUTCDay();
    const monthCells=mode==='month'?' <span aria-hidden="true"></span>'.repeat(blanks)+Array.from({length:days},(_,i)=>{
      const date=day.slice(0,7)+'-'+String(i+1).padStart(2,'0');
      const count=visible.filter(row=>row.date===date).length;
      return `<button class="button" data-select-day="${date}">${i+1}${count?` <small>· ${count}</small>`:''}</button>`;
    }).join(''):'';
    const rows=visible.filter(row=>row.date===day).map(row=>({
      ...row,staffId:columns.some(col=>col.id===row.staffId)?row.staffId:'',minute:minutes(row.time)
    })).filter(row=>Number.isFinite(row.minute));
    const start=Math.max(0,Math.floor(Math.min(minutes(model.hours?.start)||540,...rows.map(row=>row.minute))/15)*15);
    const end=Math.min(1440,Math.ceil(Math.max(minutes(model.hours?.end)||1260,...rows.map(row=>row.minute+row.minutes))/15)*15);
    const times=Array.from({length:Math.max(1,(end-start)/15)},(_,i)=>start+15*i);
    const format=minute=>String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
    const daily=`<div class="table-wrap"><div class="calendar" style="grid-template-columns:65px repeat(${columns.length},minmax(120px,1fr));min-width:${65+columns.length*120}px">
      <div class="head">${l('时间','Time')}</div>${columns.map(col=>`<div class="head">${escape(col.name)}${col.id===model.employeeId?' · '+l('我','Me'):''}</div>`).join('')}
      ${times.map(time=>`<div>${format(time)}</div>${columns.map(col=>{
        const items=rows.filter(row=>row.staffId===col.id && Math.floor(row.minute/15)*15===time);
        const continuing=rows.some(row=>row.staffId===col.id&&Math.floor(row.minute/15)*15<time&&row.minute+row.minutes>time);
        return `<div>${items.map(item=>col.id===model.employeeId
          ? (item.serviceName?appointmentAction(item,escape(item.time+' · '+item.serviceName),'slot'):`<span class="slot busy">${l('已占用','Busy')}</span>`)
          : `<span class="slot busy">${l('已占用','Busy')}</span>`).join('')|| (continuing?`<span class="slot busy">${l('已占用','Busy')}</span>`:'')}</div>`;
      }).join('')}`).join('')}</div></div>`;
    const request=model.bookingRequest, pending=request?.status==='pending' && request.createdAt?.toMillis()>Date.now()-90000;
    const bookingNotice=pending?l('已提交，等待在线店长端确认。','Submitted. Waiting for the online manager dashboard.'):
      request?.status==='done'?l('预约已添加并同步。','Appointment added and synced.'):
      request?.status==='rejected'?l('预约未通过，请核对排班与时段。','Appointment declined. Check the schedule and time.'):
      request?.status==='pending'?l('请求已超时，请重新提交。','Request expired. Submit again.'):'';
    const services=model.bookingBoard?.services || [];
    const canBook=model.bookingMode==='all-self-book'&&services.length>0;
    const form=canBook?`<form id="selfBooking" class="panel"><h2>${l('为自己新增预约','Add my appointment')}</h2>
      <label>${l('日期','Date')} <input name="date" type="date" value="${escape(day)}" min="${escape(currentDay())}" required></label>
      <label>${l('开始时间','Start time')} <input name="time" type="time" step="900" required></label>
      <label>${l('服务项目','Service')} <select name="service" required><option value="">${l('选择项目','Choose service')}</option>${services.map(item=>`<option value="${escape(item.id)}">${escape(item.name)}</option>`).join('')}</select></label>
      <label>${l('客户姓名（可选）','Customer name (optional)')} <input name="name" maxlength="80"></label>
      <button class="button primary" type="submit" ${pending?'disabled':''}>${l('提交预约','Request appointment')}</button>
      <p class="notice" data-booking-notice role="status">${bookingNotice}</p></form>`:'';
    return `<h1>${model.bookingMode==='own-read'?l('我的预约','My appointments'):l('门店预约','Store appointments')}</h1>
      <p class="subtitle">${canBook?l('可为自己新增预约','You can add your own appointments'):l('只读','View only')}</p>${form}<section class="panel"><div class="row date-row"><strong>${mode==='month'?escape(day.slice(0,7)):dateLabel(day)}</strong><div><button class="button" data-day="-1" aria-label="${l('上一页','Previous')}">‹</button> <button class="button" data-day="0">${l('今天','Today')}</button> <button class="button" data-day="1" aria-label="${l('下一页','Next')}">›</button> <button class="button" data-mode>${mode==='day'?l('月历','Month'):l('日历','Day')}</button></div></div>
      ${mode==='day'?daily:`<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px">${monthCells}</div>`}
      <p class="notice">${model.bookingMode==='own-read'?l('点击预约可查看详情。','Select an appointment to see details.'):l('我的预约可查看详情，其他技师显示占用时段。团队日历覆盖过去三个月和未来六个月。','Open your appointment details or view other therapists’ busy times. The team calendar covers the last three and next six months.')}</p></section>`;
  }
  function serviceRecords(){
    const today=currentDay();
    const from=period==='week'?addDays(today,-6):period==='month'?today.slice(0,7)+'-01':today;
    const records=(model.orders||[]).filter(row=>row.date>=from&&row.date<=today);
    return `<h1>${l('我的服务记录','My service records')}</h1><p class="subtitle">${l('只显示归属你的服务及提成','Shows your services and commissions')}</p><section class="panel"><div class="row"><h2>${l('服务明细','Service details')}</h2><label>${l('周期','Period')} <select id="record-filter">
      ${[['today','今天','Today'],['week','近 7 天','Last 7 days'],['month','本月','This month']].map(([key,zh,en])=>`<option value="${key}" ${key===period?'selected':''}>${l(zh,en)}</option>`).join('')}</select></label></div>${recordRows(records)}</section>`;
  }
  function payroll(){
    const statements=model.payslips||[];
    const pending=statements.filter(row=>row.status==='awaiting');
    const past=statements.filter(row=>row.status!=='awaiting' && (row.status!=='superseded'||row.signature));
    const amounts=[['base','底薪','Base pay'],['commission','服务提成','Commission'],['cashTip','现金小费','Cash tips'],['cardTip','银行卡小费','Card tips'],['otherTip','其他小费','Other tips'],['bonus','奖励','Bonus'],['tax','税费','Tax'],['room','房费','Room fee']];
    const breakdown=row=>amounts.map(([key,zh,en])=>`<div class="entry"><span>${l(zh,en)}</span><strong>${money((row.amounts?.[key]||0)*(['tax','room'].includes(key)?-1:1)/100)}</strong></div>`).join('');
    return `<h1>${l('我的工资单','My payslips')}</h1><p class="subtitle">${l('只显示发给','Only payslips for ')}${escape(model.name)}${l(' 的工资单','')}</p>
      ${model.payNotice?`<p role="status">${escape(model.payNotice)}</p>`:''}
      ${pending.map(row=>`<section class="panel"><div class="row"><h2>${escape(row.from+' – '+row.to)}</h2><span class="chip gold">${l('待签字','Awaiting signature')}</span></div><p class="muted">${l('实发金额','Net pay')}</p><p class="paytotal">${money((row.netCents||0)/100)}</p><details class="statement"><summary>${l('工资组成','Pay breakdown')}</summary>${breakdown(row)}</details><p class="notice"><button class="button primary" data-sign="${escape(row.id)}">${l('核对并签字','Review and sign')}</button></p></section>`).join('')}
      <section class="panel"><h2>${l('历史工资单','Payslip history')}</h2>${past.map(row=>`<details class="statement"><summary>${escape(row.from+' – '+row.to)} · ${money((row.netCents||0)/100)} · ${escape(actions.payrollStatus(row.status))}</summary>${breakdown(row)}</details>`).join('')||empty(['暂无历史工资单','No past payslips'])}</section>`;
  }
  const visibleTimers=()=>model.teamBoard?.timers || model.timers || [];
  function tick(){
    if(!model||page!=='home')return;
    for(const [index,timer] of visibleTimers().entries()){
      const clock=root.querySelector(`[data-timer-clock="${index}"]`);
      if(!clock)continue;
      const remaining=Math.max(0,Math.ceil((timer.endTime-Date.now())/1000));
      const done=!remaining||!!timer.earlyEndedAt||timer.ended===true;
      clock.textContent=done?actions.text('已结束','Ended'):[Math.floor(remaining/60),remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
      const status=root.querySelector(`[data-timer-state="${index}"]`);
      status.textContent=done?actions.text('待结账','Awaiting checkout'):actions.text('服务中','In service');
      status.classList.toggle('gold',done);
      root.querySelector(`[data-progress="${index}"]`).style.width=(done?100:Math.max(0,Math.min(100,(Date.now()-timer.startTime)/Math.max(1,timer.endTime-timer.startTime)*100)))+'%';
    }
  }
  function render(){
    if(!model){root.innerHTML=`<style>${css}</style><div class="shell"><p class="notice">${l('正在验证员工账号…','Verifying staff account…')}</p></div>`;return;}
    day ||= currentDay();
    selected=[];
    const tabs=[['home','首页','Home'],['calendar','预约','Appointments'],['records','服务记录','Service records'],['payroll','工资单','Payslips']];
    root.innerHTML=`<style>${css}.staff-menu{position:relative}.staff-menu summary{cursor:pointer;list-style:none}.staff-menu div{position:absolute;right:0;z-index:2;min-width:126px;background:var(--paper);padding:8px;border:1px solid var(--line);border-radius:9px;display:grid;gap:5px}</style><div class="shell">
      <header><div class="brand"><span class="mark" aria-hidden="true">S</span>SpaTally</div><div class="profile"><span>${escape(model.storeName||'SpaTally')} · ${l('员工端','Staff portal')}</span><details class="staff-menu"><summary class="avatar" aria-label="${l('个人账户','My account')}">${escape((model.name||'?').slice(0,1))}</summary><div><button class="button" data-lang>${actions.locale()==='en'?'简体中文':'English'}</button><button class="button" data-ledger>${l('个人收支','Personal ledger')}</button><button class="button" data-logout>${l('退出登录','Sign out')}</button></div></details></div></header>
      <nav aria-label="${l('员工导航','Staff navigation')}">${tabs.map(([key,zh,en])=>`<button data-go="${key}" ${key===page?'aria-current="page"':''}>${l(zh,en)}</button>`).join('')}</nav>
      <main>${({home,calendar,records:serviceRecords,payroll})[page]()}</main><p class="footer-note">${l('员工工作台 · 门店时区','Staff workspace · Store time zone')} ${escape(model.storeZone||'America/Los_Angeles')}</p></div>
      <dialog id="detail" aria-labelledby="detail-title"><div class="row"><h2 id="detail-title">${l('预约详情','Appointment details')}</h2><form method="dialog"><button class="button">${l('关闭','Close')}</button></form></div><p id="detail-body"></p></dialog>`;
    for(const button of root.querySelectorAll('[data-go]'))button.onclick=()=>{
      if(page===button.dataset.go)return;
      page=button.dataset.go;;
      render();
      actions.navigate(page);
    };
    for(const button of root.querySelectorAll('[data-appointment]'))button.onclick=()=>openAppointment(selected[Number(button.dataset.appointment)]);
    for(const button of root.querySelectorAll('[data-day]'))button.onclick=()=>{
      const delta=Number(button.dataset.day);
      if(!delta)day=currentDay();
      else if(mode==='day')day=addDays(day,delta);
      else {
        const date=new Date(day.slice(0,7)+'-01T12:00:00Z');
        date.setUTCMonth(date.getUTCMonth()+delta);
        day=date.toISOString().slice(0,10);
      }
      render();
    };
    for(const button of root.querySelectorAll('[data-select-day]'))button.onclick=()=>{day=button.dataset.selectDay;mode='day';render();};
    for(const button of root.querySelectorAll('[data-sign]'))button.onclick=()=>actions.sign(button.dataset.sign);
    const toggle=root.querySelector('[data-mode]');
    if(toggle)toggle.onclick=()=>{mode=mode==='day'?'month':'day';render();};
    const bookingForm=root.querySelector('#selfBooking');
    if(bookingForm)bookingForm.onsubmit=async event=>{
      event.preventDefault();
      const fields=bookingForm.elements, submit=bookingForm.querySelector('button');
      submit.disabled=true;
      try{
        await actions.addOwnBooking({serviceId:fields.service.value,date:fields.date.value,time:fields.time.value,name:fields.name.value});
      }catch{
        bookingForm.querySelector('[data-booking-notice]').textContent=actions.text('提交失败，请核对权限或上一笔请求。','Could not submit. Check access or the previous request.');
        submit.disabled=false;
      }
    };
    const form=root.querySelector('#selfStart');
    if(form)form.onsubmit=async event=>{
      event.preventDefault();
      const serviceId=form.elements.service.value;
      if(!serviceId)return;
      const submit=form.querySelector('button');
      submit.disabled=true;
      try{await actions.startOwnTimer(serviceId);}
      finally{submit.disabled=false;}
    };
    const filter=root.querySelector('#record-filter');
    if(filter)filter.onchange=()=>{period=filter.value;render();};
    root.querySelector('[data-lang]').onclick=actions.language;
    root.querySelector('[data-ledger]').onclick=actions.ledger;
    root.querySelector('[data-logout]').onclick=actions.logout;
    tick();
  }
  return {
    update(next){model=next;render();},
    reset(){model=null;page='home';day='';mode='day';period='today';;render();},
    tick
  };
}
