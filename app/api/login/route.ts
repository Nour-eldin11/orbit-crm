import {createHash,timingSafeEqual} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {makeSession,sessionCookie} from '@/lib/admin-session';

export const runtime='nodejs';

function adminAccounts(){
  if(process.env.ORBIT_ADMIN_ACCOUNTS){
    try{
      const parsed:unknown=JSON.parse(process.env.ORBIT_ADMIN_ACCOUNTS);
      if(!Array.isArray(parsed)||!parsed.length||!parsed.every(item=>item&&typeof item.email==='string'&&typeof item.password==='string'))return [];
      return parsed.map(item=>({email:String(item.email).trim().toLowerCase(),password:String(item.password)}));
    }catch{return []}
  }
  const email=process.env.ORBIT_ADMIN_EMAIL?.trim().toLowerCase();
  const password=process.env.ORBIT_ADMIN_PASSWORD;
  return email&&password?[{email,password}]:[];
}

export async function POST(request:NextRequest){
  if(process.env.ORBIT_LIVE_MODE==='true')return NextResponse.json({error:'This sign-in method is no longer available.'},{status:410,headers:{'Cache-Control':'no-store'}});
  const accounts=adminAccounts();
  const secret=process.env.ORBIT_SESSION_SECRET;
  const headers={'Cache-Control':'no-store'};
  if(!accounts.length||!secret||secret.length<32)return NextResponse.json({error:'Admin access is not configured.'},{status:503,headers});
  const origin=request.headers.get('origin');
  if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:'Invalid request.'},{status:403,headers});
  let body:unknown;
  try {body=await request.json()}catch{return NextResponse.json({error:'Invalid request.'},{status:400,headers})}
  if(!body||typeof body!=='object')return NextResponse.json({error:'Invalid request.'},{status:400,headers});
  const {email,password}=body as Record<string,unknown>;
  if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>1024)return NextResponse.json({error:'Invalid request.'},{status:400,headers});
  const digest=(value:string)=>createHash('sha256').update(value).digest();
  const actor=accounts.find(account=>timingSafeEqual(digest(email.trim().toLowerCase()),digest(account.email))&&timingSafeEqual(digest(password),digest(account.password)));
  if(!actor)return NextResponse.json({error:'Invalid credentials.'},{status:401,headers});
  const response=NextResponse.json({ok:true},{headers});
  response.cookies.set(sessionCookie,await makeSession(secret,actor.email),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*8});
  return response;
}
