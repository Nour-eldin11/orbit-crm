'use client';
import {FormEvent,useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,Eye,EyeOff,Orbit,UserRound} from 'lucide-react';
import {customers} from '@/lib/customers';

type Language='en'|'ar';
const copy={
  en:{eyebrow:'CUSTOMER PREVIEW',title:'See Orbit from your customer’s side.',intro:'Choose one of the 12 sample customers. The sample password will be filled in for you.',email:'Demo customer email',password:'Temporary password',choose:'Choose a customer',submit:'Open customer view',loading:'Signing in…',show:'Show password',hide:'Hide password',back:'Admin sign in',help:'These are fictional accounts for preview only. No real customer information or email is used.',invalid:'Enter a demo email and password.',failed:'The demo email or password is incorrect.',unavailable:'The demo login is not configured yet.',connection:'Could not sign in. Try again.'},
  ar:{eyebrow:'معاينة العميل',title:'شاهد Orbit من منظور العميل.',intro:'اختر واحدًا من ١٢ عميلًا تجريبيًا. كلمة مرور التجربة هتتملي تلقائيًا.',email:'بريد العميل التجريبي',password:'كلمة المرور المؤقتة',choose:'اختر العميل',submit:'فتح صفحة العميل',loading:'جارٍ تسجيل الدخول…',show:'إظهار كلمة المرور',hide:'إخفاء كلمة المرور',back:'دخول المسؤول',help:'الحسابات دي خيالية للمعاينة فقط. لا تُستخدم بيانات أو رسائل بريد لعملاء حقيقيين.',invalid:'اختر بريدًا تجريبيًا وأدخل كلمة المرور.',failed:'البريد أو كلمة المرور التجريبية غير صحيحة.',unavailable:'دخول التجربة غير مُعدّ حاليًا.',connection:'تعذّر الدخول. حاول مرة أخرى.'},
} as const;

export default function DemoCustomerLogin(){
  const [language,setLanguage]=useState<Language>('en');const t=copy[language];
  const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [show,setShow]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{try{if(JSON.parse(localStorage.getItem('orbit-preferences')||'{}').language==='ar')setLanguage('ar')}catch{}},[]);
  function switchLanguage(){const next=language==='en'?'ar':'en';setLanguage(next);try{const saved=JSON.parse(localStorage.getItem('orbit-preferences')||'{}');localStorage.setItem('orbit-preferences',JSON.stringify({...saved,language:next}))}catch{}}
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setError('');if(!email||!password){setError(t.invalid);return}setBusy(true);
    try{const response=await fetch('/api/demo-customer/login/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
      if(!response.ok){setError(response.status===503?t.unavailable:response.status===401?t.failed:t.connection);return}
      window.location.assign('/demo/customer/');
    }catch{setError(t.connection)}finally{setBusy(false)}
  }
  return <main className="demo-customer-entry" dir={language==='ar'?'rtl':'ltr'}><div className="demo-entry-shell">
    <header className="demo-entry-header"><Link href="/" className="brand"><Orbit size={31}/>orbit<span>CRM</span></Link><div><button type="button" className="secondary" onClick={switchLanguage}>{language==='en'?'العربية':'English'}</button><Link href="/login/" className="secondary">{t.back}</Link></div></header>
    <section className="demo-login-card panel"><div className="demo-login-icon"><UserRound size={27}/></div><span className="eyebrow">{t.eyebrow}</span><h1>{t.title}</h1><p>{t.intro}</p>
      <form onSubmit={submit}><label htmlFor="demo-email">{t.email}</label><select id="demo-email" dir="ltr" value={email} required onChange={e=>{const selected=e.target.value;const index=customers.findIndex(customer=>customer.email===selected);setEmail(selected);setPassword(index<0?'':`OrbitDemo!${String(index+1).padStart(4,'0')}`);setError('')}}><option value="">{t.choose}</option>{customers.map(customer=><option value={customer.email} key={customer.id}>{customer.name} — {customer.email}</option>)}</select>
        <label htmlFor="demo-password">{t.password}</label><div className="demo-password"><input id="demo-password" type={show?'text':'password'} dir="ltr" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /><button type="button" aria-label={show?t.hide:t.show} onClick={()=>setShow(!show)}>{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
        {error&&<p className="form-error" role="alert">{error}</p>}<button type="submit" className="primary demo-submit" disabled={busy}>{busy?t.loading:t.submit}<ArrowRight size={17}/></button>
      </form><small>{t.help}</small></section>
  </div></main>;
}
