import {NextRequest,NextResponse} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import type {EmailOtpType} from '@supabase/supabase-js';
import {liveConfigured} from '@/lib/live';

export async function GET(request:NextRequest){
  if(!liveConfigured())return NextResponse.redirect(new URL('/login/',request.url));
  const code=request.nextUrl.searchParams.get('code');
  const tokenHash=request.nextUrl.searchParams.get('token_hash');
  const type=request.nextUrl.searchParams.get('type');
  const next=request.nextUrl.searchParams.get('next')==='portal'?'/portal/':'/workspace/';
  if(!code&&!tokenHash)return NextResponse.redirect(new URL('/login/?error=missing-code',request.url));
  const response=NextResponse.redirect(new URL(next,request.url));
  const client=createServerClient(process.env.SUPABASE_URL!,process.env.SUPABASE_PUBLISHABLE_KEY!,{cookies:{
    getAll:()=>request.cookies.getAll(),
    setAll(items){items.forEach(({name,value,options})=>response.cookies.set(name,value,options))},
  }});
  const {error}=tokenHash&&['email','invite'].includes(type||'')
    ?await client.auth.verifyOtp({token_hash:tokenHash,type:type as EmailOtpType})
    :code?await client.auth.exchangeCodeForSession(code):{error:new Error('Invalid confirmation type')};
  if(error)return NextResponse.redirect(new URL('/login/?error=confirmation-failed',request.url));
  response.headers.set('Cache-Control','private, no-store');
  return response;
}
