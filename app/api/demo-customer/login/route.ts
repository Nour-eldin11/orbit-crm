import {NextRequest,NextResponse} from 'next/server';
import {createDemoSession,demoCookie,verifyDemoCredentials} from '@/lib/demo-customer-session';

export const runtime='nodejs';
export async function POST(request:NextRequest){
  const headers={'Cache-Control':'no-store'};
  if(request.headers.get('origin')!==request.nextUrl.origin)return NextResponse.json({error:'Invalid request.'},{status:403,headers});
  const secret=process.env.ORBIT_SESSION_SECRET;
  if(!secret||secret.length<32)return NextResponse.json({error:'Demo access is not configured.'},{status:503,headers});
  let body:unknown;
  try{body=await request.json()}catch{return NextResponse.json({error:'Invalid request.'},{status:400,headers})}
  if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid request.'},{status:400,headers});
  const {email,password}=body as Record<string,unknown>;
  if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>256)return NextResponse.json({error:'Invalid request.'},{status:400,headers});
  const customer=verifyDemoCredentials(email,password);
  if(!customer)return NextResponse.json({error:'Demo email or password is incorrect.'},{status:401,headers});
  const response=NextResponse.json({ok:true},{headers});
  response.cookies.set(demoCookie,createDemoSession(customer.id,secret),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/demo/customer/',maxAge:60*60*8});
  return response;
}
