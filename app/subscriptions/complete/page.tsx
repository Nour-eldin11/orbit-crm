import Link from 'next/link';
import {Orbit} from 'lucide-react';
export default function PaymentComplete(){return <main className="orbit-pricing" dir="rtl"><div className="pricing-shell pricing-complete">
  <Link href="/" className="brand"><Orbit size={30}/>orbit<span>CRM</span></Link>
  <section className="pricing-card"><h1>شكرًا لك</h1><p>بنراجع تأكيد الدفع من Paymob. لو العملية تمت بنجاح، هتوصلك رسالة على البريد اللي سجلت بيه عشان تفعّل حسابك وتحدد كلمة السر.</p><p>لو ما وصلتكش الرسالة، راجع مجلد الرسائل غير المرغوب فيها أو تواصل مع الدعم مع رقم العملية.</p><Link className="pricing-choose" href="/login/">تسجيل الدخول</Link></section>
</div></main>}
