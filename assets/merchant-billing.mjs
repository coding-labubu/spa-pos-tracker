import {mountPlanPicker} from './plan-picker.mjs?v=20261207-onboarding';
export function renderMerchantBilling(panel,{text,call,isCurrent,navigate,verifyOwner,continueFree}) {
  const element = (tag,value,className)=>{
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  const status = element('p');
  status.setAttribute('role','status');
  const actions = element('div',null,'account-row');
  status.className = 'plan-status';
  const picker = element('div',null,'plan-picker');
  panel.append(picker,status,actions);
  let data = null;
  const paint = mountPlanPicker(picker,{
    text,continueFree,manage:()=>go('portal'),
    subscribe:(plan,interval)=>go('checkout',plan,interval)
  });
  let busy = false;
  const current = ()=>panel.isConnected && isCurrent();
  const button = (label,handler,primary=false)=>{
    const node = element('button',label,primary?'btn-primary':'btn-outline');
    node.type = 'button';
    node.onclick = handler;
    actions.append(node);
    return node;
  };
  const planLabel = plan=>({free:text('免费版','Free'),business:'Business',premium:'Premium',
    other:text('其他订阅','Other subscription')})[plan] || text('未知','Unknown');

  const states = {
    free:text('未订阅','No paid subscription'),active:text('有效','Active'),
    trialing:text('试用中','Trialing'),past_due:text('付款逾期','Past due'),
    unpaid:text('未付款','Unpaid'),paused:text('已暂停','Paused'),
    incomplete:text('等待完成付款','Payment incomplete')
  };
  const errors = {
    'verified-owner-required':text('请验证店主邮箱后重新登录。','The current billing service requires owner email verification.'),
    'store-required':text('请先完成门店初始化。','Finish setting up the store first.'),
    'checkout-pending':text('已有付款页面，请返回并继续原来的付款。','A checkout is already open. Resume the original checkout.'),
    'subscription-exists':text('已有订阅，请在账单中心管理。','A subscription already exists. Manage it from the billing portal.'),
    'checkout-closed':text('这次付款页面已关闭或正在确认。请刷新状态，稍后重试。','This checkout is closed or being confirmed. Refresh the status and try again later.'),
    'retry-billing':text('另一项订阅操作正在处理，请稍后重试。','Another billing action is in progress. Try again shortly.')
  };
  const failure = error=>errors[error.message] || text('暂时无法连接订阅服务，请稍后重试。','Billing is unavailable. Try again later.');
  const disable = value=>{
    busy = value;
    paint(data,value);
    for (const control of actions.querySelectorAll('button')) control.disabled = value;
  };

  async function go(action,plan,interval) {
    if (busy || !current()) return;
    disable(true);
    status.textContent = text('正在打开 Stripe…','Opening Stripe…');
    try {
      const payload = {action,plan:plan || null};
      if (action==='checkout' && data?.checkoutIntervals===true && !data?.pendingPlan) payload.interval=interval;
      const result = await call(payload);
      if (!current()) return;
      const url = new URL(result.url);
      const domain = action==='portal'?'billing.stripe.com':'checkout.stripe.com';
      if (url.protocol!=='https:' || url.host!==domain) throw new Error('invalid-billing-url');
      navigate(url.href);
    } catch (error) {
      if (!current()) return;
      status.textContent = failure(error);
      disable(false);
    }
  }

  async function verifyEmail() {
    if (busy || !current()) return;
    disable(true);
    status.textContent = text('正在检查店主邮箱…','Checking the owner email…');
    try {
      const result = await verifyOwner();
      if (!current()) return;
      if (result==='verified') {
        disable(false);
        await load();
        return;
      }
      status.textContent = text('验证邮件已发送。打开邮件中的链接，然后回到这里再次检查邮箱。',
        'Verification email sent. Open the link, return here, and check your email status again.');
    } catch (error) {
      if (!current()) return;
      status.textContent = error.code==='auth/too-many-requests'
        ? text('发送次数过多，请稍后重试。','Too many requests. Try again later.')
        : text('暂时无法发送验证邮件。请确认店主账号有邮箱，并在重新登录后重试。',
          'Could not send the verification email. Confirm the owner account has an email, then sign in again and retry.');
    } finally {
      if (current()) disable(false);
    }
  }

  async function load() {
    if (busy || !current()) return;
    actions.replaceChildren();
    disable(true);
    status.textContent = text('正在向 Stripe 核对订阅…','Checking your subscription with Stripe…');
    try {
      data = await call({action:'status'});
      if (!current()) return;
      const mode = data.testMode ? text('测试模式 · ','Test mode · ') : '';
      const ending = data.cancelAtPeriodEnd || data.cancelAt ? text(' · 已安排取消',' · Cancellation scheduled') : '';
      status.textContent = mode+planLabel(data.plan)+' · '+(states[data.status] || text('请查看账单','See billing portal'))+ending;
      if (data.checkoutIntervals!==true) status.textContent += text(
        ' · 年付暂不可用',' · Yearly checkout is unavailable');
      if (data.canManage) button(text('管理订阅与账单','Manage subscription and invoices'),()=>go('portal'));
    } catch (error) {
      data = null;
      if (current()) {
        status.textContent = failure(error);
        if (error.message==='verified-owner-required' && verifyOwner) {
          button(text('发送邮件或检查验证状态','Send email or check verification'),verifyEmail,true);
        }
      }
    } finally {
      if (current()) {
        button(text('刷新状态','Refresh status'),load);
        disable(false);
      }
    }
  }
  return load;
}
