'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {Orbit,Bell,Building2,Mail,Phone,CalendarDays,ArrowUpRight,LogOut,ShieldCheck,Handshake} from 'lucide-react';
import type {Customer} from '@/lib/customers';
import {initialDeals} from '@/lib/data';

type Language='en'|'ar';
const copy={
  en:{preview:'CUSTOMER PREVIEW',hello:'Welcome back',sub:'Here is your relationship with the team, in one place.',sample:'Sample account · no real data',profile:'Your profile',id:'Permanent customer ID',email:'Email address',phone:'Phone number',company:'Company',industry:'Industry',since:'Customer since',deals:'Your deals',emptyDeals:'No deals to show yet.',closes:'Closing date',notifications:'Notifications',example:'Example notification',changed:'Alex Sullivan changed your phone number',previous:'Previous number',current:'Current number',date:'Date',previewNotice:'This notification is an example. Real change alerts will appear here after the customer database is connected.',activity:'Recent activity',signout:'Switch customer',note:'Your profile is read-only in this preview. An admin can update your email or phone and the real system will record the change.'},
  ar:{preview:'معاينة العميل',hello:'أهلًا بعودتك',sub:'كل ما يخص علاقتك بفريق العمل في مكان واحد.',sample:'حساب تجريبي · بدون بيانات حقيقية',profile:'ملفك الشخصي',id:'رقم العميل الثابت',email:'البريد الإلكتروني',phone:'رقم الهاتف',company:'الشركة',industry:'المجال',since:'عميل منذ',deals:'صفقاتك',emptyDeals:'لا توجد صفقات للعرض حاليًا.',closes:'تاريخ الإغلاق',notifications:'الإشعارات',example:'إشعار نموذجي',changed:'غيّر Alex Sullivan رقم هاتفك',previous:'الرقم السابق',current:'الرقم الحالي',date:'التاريخ',previewNotice:'الإشعار ده مثال للمعاينة. الإشعارات الفعلية هتظهر هنا بعد ربط قاعدة بيانات العملاء.',activity:'أحدث الأنشطة',signout:'تغيير العميل',note:'ملفك للعرض فقط في النسخة التجريبية. المسؤول يقدر يغير البريد أو الهاتف، والنظام الفعلي هيسجل التغيير.'},
} as const;
const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);

export default function DemoCustomerView({customer}:{customer:Customer}){
  const router=useRouter();const [language,setLanguage]=useState<Language>('en');const t=copy[language];
  useEffect(()=>{try{if(JSON.parse(localStorage.getItem('orbit-preferences')||'{}').language==='ar')setLanguage('ar')}catch{}},[]);
  function switchLanguage(){const next=language==='en'?'ar':'en';setLanguage(next);try{const saved=JSON.parse(localStorage.getItem('orbit-preferences')||'{}');localStorage.setItem('orbit-preferences',JSON.stringify({...saved,language:next}))}catch{}}
  async function signOut(){await fetch('/api/demo-customer/logout/',{method:'POST'});router.replace('/demo/login/');router.refresh()}
  const deals=initialDeals.filter(deal=>deal.contact===customer.name&&deal.company===customer.company);
  const oldPhone=customer.phone.replace(/\d{4}$/,match=>String(Math.max(0,Number(match)-1)).padStart(4,'0'));
  return <main className="demo-customer-page" dir={language==='ar'?'rtl':'ltr'}><div className="demo-customer-shell">
    <header className="demo-customer-topbar"><Link href="/" className="brand"><Orbit size={30}/>orbit<span>CRM</span></Link><div><span className="demo-pill"><ShieldCheck size={15}/>{t.sample}</span><button className="secondary" onClick={switchLanguage}>{language==='en'?'العربية':'English'}</button><button className="secondary" onClick={signOut}><LogOut size={15}/>{t.signout}</button></div></header>
    <div className="demo-customer-content"><div className="demo-welcome"><span className="eyebrow">{t.preview}</span><h1>{t.hello}, {customer.name.split(' ')[0]}<span className="heading-dot">.</span></h1><p>{t.sub}</p></div>
      <div className="demo-customer-grid"><section className="panel demo-profile"><div className="demo-section-heading"><span className={'avatar '+customer.color}>{customer.name.split(' ').map(n=>n[0]).join('')}</span><div><h2>{customer.name}</h2><p>{customer.role} · {customer.company}</p></div></div><h3>{t.profile}</h3><dl><dt>{t.id}</dt><dd><code className="customer-id">{customer.customerId}</code></dd><dt><Mail size={15}/>{t.email}</dt><dd dir="ltr">{customer.email}</dd><dt><Phone size={15}/>{t.phone}</dt><dd dir="ltr">{customer.phone}</dd><dt><Building2 size={15}/>{t.company}</dt><dd>{customer.company}</dd><dt>{t.industry}</dt><dd>{customer.industry}</dd><dt>{t.since}</dt><dd>{customer.joined}</dd></dl><p className="demo-readonly-note">{t.note}</p></section>
        <div className="demo-customer-side"><section className="panel demo-notifications"><h2><Bell size={19}/>{t.notifications}</h2><article><span className="demo-tag">{t.example}</span><strong>{t.changed}</strong><dl><dt>{t.previous}</dt><dd dir="ltr">{oldPhone}</dd><dt>{t.current}</dt><dd dir="ltr">{customer.phone}</dd><dt>{t.date}</dt><dd><time dateTime="2026-11-30T10:00:00Z">Nov 30, 2026 · 10:00 AM</time></dd></dl></article><p>{t.previewNotice}</p></section>
          <section className="panel demo-deals"><h2><Handshake size={19}/>{t.deals}</h2>{deals.length?deals.map(deal=><div className="demo-deal" key={deal.id}><div><strong>{deal.name}</strong><span>{deal.stage} · {t.closes}: {deal.date}</span></div><b>{money(deal.value)}</b></div>):<p>{t.emptyDeals}</p>}</section>
          <section className="panel demo-activity"><h2><CalendarDays size={19}/>{t.activity}</h2>{customer.activities.map(activity=><div key={activity.title}><i/><div><strong>{activity.title}</strong><p>{activity.detail}</p><time>{activity.date}</time></div></div>)}</section></div>
      </div>
    </div>
  </div></main>;
}
