'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Orbit,Bell,ArrowLeft} from 'lucide-react';
import type {ContactChange} from '@/lib/contact-audit';

type AccountChange=ContactChange&{customer_name:string};
export default function CustomerChanges(){
  const [changes,setChanges]=useState<AccountChange[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [signIn,setSignIn]=useState(false);
  const [mode,setMode]=useState<'login'|'signup'>('login');
  const [email,setEmail]=useState('');const [password,setPassword]=useState('');
  const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  async function load(){setLoading(true);setError('');await fetch('/api/account/contact-changes',{cache:'no-store'}).then(async response=>{
    const data=await response.json();
    if(response.status===401){setSignIn(true);return}
    if(!response.ok)throw new Error(data.error||'Could not load notifications.');
    setSignIn(false);setChanges(data.changes);
  }).catch(e=>setError(e.message)).finally(()=>setLoading(false))}
  useEffect(()=>{void load()},[]);
  async function submit(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setMessage('');setError('');try{
    const response=await fetch('/api/customer-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,action:mode})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Could not sign in.');
    if(result.confirmationRequired){setMessage('Check your inbox to confirm your email, then sign in here.');setMode('login');return}
    setPassword('');await load();
  }catch(e){setError(e instanceof Error?e.message:'Could not sign in.')}finally{setBusy(false)}}
  return <main className="subscription-public-page" dir="ltr"><div className="subscription-public-shell account-changes-page">
    <header className="subscription-public-header"><Link href="/" className="brand"><Orbit size={30}/>orbit<span>CRM</span></Link><Link href="/login/"><ArrowLeft size={15}/>Admin sign in</Link></header>
    <section className="panel account-changes-card"><h1><Bell size={22}/>Contact change notifications</h1><p>Updates to your email address and phone number, including who changed them and when.</p>
      {loading?<p role="status">Loading notifications…</p>:signIn?<form className="account-changes-auth" onSubmit={submit}><p>Sign in with your confirmed customer email to view your notifications.</p><div className="auth-switch"><button type="button" aria-pressed={mode==='login'} onClick={()=>setMode('login')}>Sign in</button><button type="button" aria-pressed={mode==='signup'} onClick={()=>setMode('signup')}>Create account</button></div><label>Email address<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required minLength={12} autoComplete={mode==='signup'?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary" type="submit" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':'Create account'}</button>{message&&<p role="status">{message}</p>}{error&&<p className="subscription-error" role="alert">{error}</p>}</form>:error?<p className="subscription-error" role="alert">{error}</p>:!changes.length?<p>No contact changes yet. Sign in using the email linked to your customer record to view notifications.</p>:<ol className="account-change-list">{changes.map(change=><li key={change.id}><strong>{change.field==='email'?'Email address':'Phone number'} changed for {change.customer_name}</strong><dl><dt>Previous value</dt><dd>{change.old_value}</dd><dt>New value</dt><dd>{change.new_value}</dd><dt>Changed by</dt><dd>{change.changed_by}</dd><dt>Date</dt><dd><time dateTime={change.changed_at}>{new Date(change.changed_at).toLocaleString()}</time></dd></dl></li>)}</ol>}
    </section>
  </div></main>;
}
