'use client';
import {useEffect,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';

export default function FinishInvitation(){
  const [error,setError]=useState('');
  useEffect(()=>{(async()=>{
    try{
      const next=new URLSearchParams(location.search).get('next')==='portal'?'/portal/':'/workspace/';
      const query=new URLSearchParams(location.search);
      const code=query.get('code');
      if(code){location.replace('/auth/callback/?code='+encodeURIComponent(code)+'&next='+encodeURIComponent(next.slice(1,-1)));return}
      const fragment=new URLSearchParams(location.hash.slice(1));
      const access_token=fragment.get('access_token');
      const refresh_token=fragment.get('refresh_token');
      if(!access_token||!refresh_token)throw new Error(fragment.get('error_description')||'The invitation link is invalid or expired.');
      // Remove credentials from the address bar before contacting Auth.
      history.replaceState(null,'',location.pathname+location.search);
      const response=await fetch('/api/live/config/',{cache:'no-store'});
      const config=await response.json();
      if(!config.live||!config.url||!config.publishableKey)throw new Error('Live accounts are not configured.');
      const client=createBrowserClient(config.url,config.publishableKey);
      const {error:sessionError}=await client.auth.setSession({access_token,refresh_token});
      if(sessionError)throw sessionError;
      location.replace(next);
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not finish sign in.')}
  })()},[]);
  return <main className="login-page"><section className="login-form-area"><h1>Orbit CRM</h1>{error?<p role="alert">{error} <a href="/login/">Back to sign in</a></p>:<p>Finishing your invitation…</p>}</section></main>;
}
