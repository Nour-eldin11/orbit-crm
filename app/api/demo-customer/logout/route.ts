import {NextRequest,NextResponse} from 'next/server';
import {demoCookie} from '@/lib/demo-customer-session';
export async function POST(request:NextRequest){
  if(request.headers.get('origin')!==request.nextUrl.origin)return NextResponse.json({error:'Invalid request.'},{status:403});
  const response=NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
  response.cookies.set(demoCookie,'',{path:'/demo/customer/',maxAge:0});
  return response;
}
