export const catalog = [
  {id:'free', name:'Free', fit:['适合个人经营','For solo practitioners'], month:0, year:0, features:[
    ['1 位在职员工 · 1 个进行中的计时','1 active employee · 1 running timer'],
    ['预约与服务计时','Appointments and service timers'],
    ['结账、小费、小票及报表','Checkout, tips, receipts and reports']]},
  {id:'business', name:'Business', fit:['适合协作经营的门店','For spas with a front desk and a team'], month:49, year:499, features:[
    ['最多 8 位在职员工','Up to 8 active employees'],
    ['实时排工、设备管理和高级排班','Live dispatch, equipment and advanced scheduling'],
    ['多人预约、合并及拆分结账','Group bookings, combined and split checkout'],
    ['员工邀请、会员、礼卡、商品和工资核算','Staff invites, memberships, gift cards, products and payroll']]},
  {id:'premium', name:'Premium', fit:['适合需要自动化的门店','For spas ready to automate'], month:99, year:999, features:[
    ['最多 25 位在职员工','Up to 25 active employees'],
    ['智能文字及语音预约','Text and voice booking assistant'],
    ['客户关怀、会员合同与细分权限','CRM, membership contracts and granular permissions'],
    ['工资单签署和批量小费平分','Payslip signatures and batch tip pooling']]}
];

export function mountPlanPicker(root,{text,subscribe,continueFree,manage}) {
  let interval='month', data=null, busy=false;
  const el=(tag,value,cls)=>{
    const node=document.createElement(tag);
    node.textContent=value || '';
    if(cls)node.className=cls;
    return node;
  };
  const toggle=el('div',null,'plan-period');
  const cards=el('div',null,'plan-cards');
  root.append(toggle,cards);
  function button(label,action,css) {
    const node=el('button',label,css);
    node.type='button';
    node.onclick=action;
    return node;
  }
  function render() {
    toggle.replaceChildren();
    for(const [key,label] of [['month',text('按月','Monthly')],['year',text('按年','Yearly')]]) {
      const control=button(label,()=>{interval=key;render();},'plan-period-option');
      control.setAttribute('aria-pressed',String(interval===key));
      control.disabled=busy;
      toggle.append(control);
    }
    cards.replaceChildren();
    for(const plan of catalog) {
      const card=el('article',null,'plan-card plan-'+plan.id);
      const current=(data?.plan || 'free')===plan.id;
      card.append(el('h3',plan.name),el('p',text(...plan.fit),'plan-fit'));
      const price=el('p',null,'plan-price');
      price.append(el('strong',new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(plan[interval])),
        el('span',plan.id==='free'?text('永久免费','always free'):interval==='year'?text('美元 / 年','USD / year'):text('美元 / 月','USD / month')));
      card.append(price,el('p',plan.id==='free'?text('无需银行卡','No card required'):
        interval==='year'?text(`每年扣款 · 省 $${plan.month*12-plan.year}`,`Billed yearly · Save $${plan.month*12-plan.year}/year`):
        text('每月扣款','Billed monthly'),'plan-charge'));
      const list=el('ul');
      if(plan.id!=='free')list.append(el('li',plan.id==='business'?text('包含 Free 的所有功能','Everything in Free'):text('包含 Business 的所有功能','Everything in Business')));
      for(const feature of plan.features)list.append(el('li',text(...feature)));
      card.append(list);
      const paid=data && data.plan!=='free';
      const pending=data?.pendingPlan;
      const label=plan.id==='free'?(continueFree?text('免费开始','Start Free'):current?text('当前套餐','Current plan'):text('免费版','Free plan')):
        current?text('当前套餐','Current plan'):pending===plan.id?text('继续付款','Resume checkout'):paid?text('管理套餐','Manage plan'):
        text('选择 '+plan.name,'Choose '+plan.name);
      const action=plan.id==='free'?continueFree:paid?manage:()=>subscribe(plan.id,interval);
      const control=button(label,action,'plan-cta');
      control.disabled=plan.id==='free'?(!continueFree || busy):(!data || busy || current || (paid&&!data.canManage) ||
        (!paid && pending && pending!==plan.id) || (!paid && !pending && interval==='year' && data.checkoutIntervals!==true));
      card.append(control);
      cards.append(card);
    }
  }
  render();
  return (next,pending=false)=>{data=next;busy=pending;render();};
}
