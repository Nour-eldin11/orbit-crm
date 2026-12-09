import {NextRequest,NextResponse} from 'next/server';
import {sessionCookie} from '@/lib/admin-session';

export async function POST(request:NextRequest){
  if(process.env.ORBIT_LIVE_MODE==='true')return NextResponse.json({error:'This endpoint is no longer available.'},{status:410,headers:{'Cache-Control':'no-store'}});
  const origin=request.headers.get('origin');
  if(origin&&origin!==request.nextUrl.origin)return NextResponse.json({error:'Invalid request.'},{status:403});
  const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  response.cookies.delete(sessionCookie);
  return response;
}
