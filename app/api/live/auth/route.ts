import {NextRequest,NextResponse} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import type {CookieOptions} from '@supabase/ssr';
import {liveConfigured} from '@/lib/live';

export const runtime='nodejs';
const headers={'Cache-Control':'no-store'};
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers});
function originOK(request:NextRequest){return request.headers.get('origin')===request.nextUrl.origin}

export async function POST(request:NextRequest){
  if(!liveConfigured())return fail('Live accounts are not configured.',503);
  if(!originOK(request))return fail('Invalid request origin.',403);
  let body:Record<string,unknown>;
  try{body=await request.json()}catch{return fail('Invalid request.',400)}
  const {email,password,action}=body;
  if(action==='signup')return fail('Choose a plan and complete checkout to create an account.',403);
  if(typeof email!=='string'||typeof password!=='string'||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||password.length<12||password.length>1024||!['login','signup'].includes(String(action)))return fail('Enter a valid email and a password of at least 12 characters.',400);
  const outputCookies:{name:string;value:string;options:CookieOptions}[]=[];
  const client=createServerClient(process.env.SUPABASE_URL!,process.env.SUPABASE_PUBLISHABLE_KEY!,{cookies:{
    getAll:()=>request.cookies.getAll(),setAll(items){outputCookies.push(...items)},
  }});
  const result=action==='signup'
    ?await client.auth.signUp({email:email.trim().toLowerCase(),password,options:{emailRedirectTo:new URL('/auth/finish/?next=workspace',request.nextUrl.origin).href}})
    :await client.auth.signInWithPassword({email:email.trim().toLowerCase(),password});
  if(result.error)return fail(result.error.message,result.error.status===429?429:400);
  let destination='/workspace/';
  if(result.data.session&&result.data.user){
    const {data:membership}=await client.from('workspace_memberships').select('workspace_id').eq('user_id',result.data.user.id).limit(1).maybeSingle();
    if(!membership){const {data:customer}=await client.from('crm_customers').select('id').eq('account_user_id',result.data.user.id).limit(1).maybeSingle();if(customer)destination='/portal/'}
  }
  const response=NextResponse.json({ok:true,confirmationRequired:!result.data.session,destination},{headers});
  outputCookies.forEach(({name,value,options})=>response.cookies.set(name,value,options));
  return response;
}

export async function DELETE(request:NextRequest){
  if(!originOK(request))return fail('Invalid request origin.',403);
  if(!liveConfigured())return fail('Live accounts are not configured.',503);
  const outputCookies:{name:string;value:string;options:CookieOptions}[]=[];
  const client=createServerClient(process.env.SUPABASE_URL!,process.env.SUPABASE_PUBLISHABLE_KEY!,{cookies:{getAll:()=>request.cookies.getAll(),setAll(items){outputCookies.push(...items)}}});
  await client.auth.signOut();
  const response=NextResponse.json({ok:true},{headers});
  outputCookies.forEach(({name,value,options})=>response.cookies.set(name,value,options));
  return response;
}

export async function PATCH(request:NextRequest){
  if(!originOK(request))return fail('Invalid request origin.',403);
  if(!liveConfigured())return fail('Live accounts are not configured.',503);
  let body:{password?:unknown};
  try{body=await request.json()}catch{return fail('Invalid request.',400)}
  if(typeof body.password!=='string'||body.password.length<12||body.password.length>1024)return fail('Use a password of at least 12 characters.',400);
  const outputCookies:{name:string;value:string;options:CookieOptions}[]=[];
  const client=createServerClient(process.env.SUPABASE_URL!,process.env.SUPABASE_PUBLISHABLE_KEY!,{cookies:{getAll:()=>request.cookies.getAll(),setAll(items){outputCookies.push(...items)}}});
  const {data:{user}}=await client.auth.getUser();
  if(!user)return fail('Sign in required.',401);
  const {error}=await client.auth.updateUser({password:body.password});
  if(error)return fail(error.message,400);
  const response=NextResponse.json({ok:true},{headers});
  outputCookies.forEach(({name,value,options})=>response.cookies.set(name,value,options));
  return response;
}
