'use client';
import {FormEvent,useState} from 'react';
import {ArrowRight,Check,Orbit,ShieldCheck,Sparkles} from 'lucide-react';
import type {PlanName} from '@/lib/billing';

const plans:{name:PlanName;price:string;subtitle:{en:string;ar:string}}[]=[
  {name:'Starter',price:'5,000',subtitle:{en:'For a focused start',ar:'لبداية منظّمة'}},
  {name:'Pro',price:'8,000',subtitle:{en:'For a growing team',ar:'لفريق بيتوسع'}},
  {name:'Business',price:'10,000',subtitle:{en:'For larger workspaces',ar:'لمساحات العمل الأكبر'}}
];
const features={en:['Customers and deal pipeline','Tasks, activities and reports','Customer portal and team access','Arabic and English interface'],
  ar:['العملاء ومسار الصفقات','المهام والأنشطة والتقارير','بوابة العميل والوصول للفريق','واجهة بالعربية والإنجليزية']};

export default function Subscriptions({checkoutAvailable}:{checkoutAvailable:boolean}){
  const [language,setLanguage]=useState<'ar'|'en'>('ar');
  const [selected,setSelected]=useState<PlanName|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const ar=language==='ar';
  async function checkout(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!selected||!checkoutAvailable)return;
    setBusy(true);setError('');
    const fields=new FormData(event.currentTarget);
    try{
      const response=await fetch('/api/billing/checkout/',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({plan:selected,fullName:fields.get('fullName'),company:fields.get('company'),email:fields.get('email'),phone:fields.get('phone')})});
      const data=await response.json() as {checkoutUrl?:string;error?:string};
      if(!response.ok||!data.checkoutUrl)throw new Error(data.error||'Checkout is unavailable.');
      const destination=new URL(data.checkoutUrl);
      if(destination.protocol!=='https:'||destination.hostname!=='eg.checkout.paymob.com')throw new Error('Invalid payment destination.');
      window.location.assign(destination.href);
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not start payment.');setBusy(false)}
  }
  return <main className="orbit-pricing" dir={ar?'rtl':'ltr'}>
    <div className="pricing-orb pricing-orb-one"/><div className="pricing-orb pricing-orb-two"/>
    <div className="pricing-shell">
      <header className="pricing-header"><a href="/" className="brand"><Orbit size={30}/>orbit<span>CRM</span></a><div>
        <button type="button" onClick={()=>setLanguage(ar?'en':'ar')}>{ar?'English':'العربية'}</button>
        <a href="/login/">{ar?'تسجيل الدخول':'Sign in'} <ArrowRight size={15}/></a>
      </div></header>
      <section className="pricing-intro"><span><Sparkles size={16}/>{ar?'خطط أوربت':'ORBIT PLANS'}</span>
        <h1>{ar?'خطة تناسب طريقة شغلك.':'A plan that fits how you work.'}</h1>
        <p>{ar?'نظّم عملاءك وصفقاتك وفريقك في مكان واحد. الأسعار بالجنيه المصري لمدة ٣٠ يومًا.':'Bring your customers, deals and team together. Prices are in EGP for 30 days of access.'}</p>
      </section>
      <section className="pricing-grid" aria-label={ar?'خطط الاشتراك':'Subscription plans'}>
        {plans.map((plan,index)=><article className={'pricing-card '+(index===1?'featured':'')} key={plan.name}>
          {index===1&&<span className="pricing-popular">{ar?'الأكثر اختيارًا':'Popular'}</span>}
          <div className="pricing-card-heading"><span className="pricing-plan-icon"><Orbit size={22}/></span><h2>{plan.name}</h2><p>{plan.subtitle[language]}</p></div>
          <div className="pricing-price"><strong>{plan.price}</strong><span>{ar?'جنيه / ٣٠ يومًا':'EGP / 30 days'}</span></div>
          <button className="pricing-choose" type="button" disabled={!checkoutAvailable} onClick={()=>{setSelected(plan.name);setError('')}}>
            {checkoutAvailable?(ar?'اختار الخطة':'Choose plan'):(ar?'الدفع الإلكتروني غير متاح حاليًا':'Checkout unavailable')}<ArrowRight size={18}/>
          </button>
          <div className="pricing-features"><p>{ar?'كل الخطط تشمل:':'Every plan includes:'}</p>{features[language].map(item=><span key={item}><Check size={17}/>{item}</span>)}</div>
        </article>)}
      </section>
      <div className="pricing-trust"><ShieldCheck size={19}/>{ar?'الدفع يتم على صفحة Paymob الآمنة. حسابك يتفعّل بعد تأكيد عملية الدفع، وتوصلك رسالة لتعيين كلمة السر.':'Pay securely through Paymob. Your account is activated after payment confirmation, and you receive an email to set your password.'}</div>
      {!checkoutAvailable&&<p className="pricing-unavailable" role="status">{ar?'التسجيل المدفوع هيتاح بعد تفعيل بوابة الدفع. تقدر تسجل دخولك لو عندك حساب بالفعل.':'Paid signup will open when the payment gateway is connected. Existing accounts can still sign in.'}</p>}
    </div>
    {selected&&<div className="pricing-overlay" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setSelected(null)}}>
      <form className="pricing-dialog" role="dialog" aria-modal="true" aria-label={ar?'بيانات الاشتراك':'Subscription details'} onSubmit={checkout}>
        <button className="pricing-close" type="button" aria-label={ar?'إغلاق':'Close'} onClick={()=>setSelected(null)}>×</button>
        <span className="pricing-step">{ar?'الاشتراك في':'Subscribe to'} {selected}</span>
        <h2>{ar?'بيانات حسابك':'Your account details'}</h2>
        <p>{ar?'بعد الدفع هنبعت لك رابط آمن على الإيميل عشان تعيّن كلمة السر بنفسك.':'After payment, we will email you a secure link to set your own password.'}</p>
        <label>{ar?'الاسم بالكامل':'Full name'}<input name="fullName" required minLength={2} maxLength={120} autoComplete="name"/></label>
        <label>{ar?'اسم الشركة أو مساحة العمل':'Company or workspace name'}<input name="company" required minLength={2} maxLength={100} autoComplete="organization"/></label>
        <label>{ar?'البريد الإلكتروني':'Email address'}<input name="email" dir="ltr" required type="email" maxLength={254} autoComplete="email"/></label>
        <label>{ar?'رقم الهاتف':'Phone number'}<input name="phone" dir="ltr" required type="tel" minLength={8} maxLength={24} autoComplete="tel"/></label>
        {error&&<p className="pricing-error" role="alert">{error}</p>}
        <button className="pricing-pay" type="submit" disabled={busy}>{busy?(ar?'جارٍ التحويل…':'Opening payment…'):(ar?'المتابعة إلى الدفع':'Continue to payment')}<ArrowRight size={17}/></button>
      </form>
    </div>}
  </main>;
}
