'use client';
import {FormEvent,useState} from 'react';
export default function TeamInvite(){
  const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setMessage('');const form=event.currentTarget;const fields=new FormData(form);try{
    const response=await fetch('/api/live/invite/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'member',email:fields.get('email'),role:fields.get('role')})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not invite.');setMessage(result.invited?'Invitation sent.':'Existing account linked.');form.reset();
  }catch(e){setMessage(e instanceof Error?e.message:'Could not invite.')}finally{setBusy(false)}}
  return <form className="live-form live-password-form" onSubmit={submit}><h3>Invite a team member</h3><label>Email<input name="email" type="email" required/></label><label>Role<select name="role"><option value="member">Member</option><option value="admin">Administrator</option></select></label><button className="primary" disabled={busy}>Send invitation</button>{message&&<p role="status">{message}</p>}</form>;
}
