'use client';
import {FormEvent,useState} from 'react';
export default function SetPassword({arabic=false}:{arabic?:boolean}){
  const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setMessage('');const form=event.currentTarget;const password=new FormData(form).get('password');try{
    const response=await fetch('/api/live/auth/',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not update password.');form.reset();setMessage(arabic?'تم حفظ كلمة المرور.':'Password saved.');
  }catch(e){setMessage(e instanceof Error?e.message:'Could not update password.')}finally{setBusy(false)}}
  return <form className="live-form live-password-form" onSubmit={submit}><h3>{arabic?'تعيين كلمة مرور':'Set account password'}</h3><p>{arabic?'استخدم كلمة مرور لا تقل عن ٨ أحرف أو أرقام.':'Use at least 8 characters or numbers. Invited users can set their password here.'}</p><label>{arabic?'كلمة المرور الجديدة':'New password'}<input name="password" type="password" minLength={8} required autoComplete="new-password"/></label><button className="primary" disabled={busy}>{arabic?'حفظ كلمة المرور':'Save password'}</button>{message&&<p role="status">{message}</p>}</form>;
}
