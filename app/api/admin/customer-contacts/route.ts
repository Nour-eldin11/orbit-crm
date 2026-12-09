import {NextRequest,NextResponse} from 'next/server';
import {validSession,sessionCookie} from '@/lib/admin-session';
import {contactConfig,contactRequest,ensureContact} from '@/lib/contact-audit';
import {customers} from '@/lib/customers';

export const runtime='nodejs';
export async function GET(request:NextRequest){
  if(process.env.ORBIT_LIVE_MODE==='true')return NextResponse.json({error:'This endpoint is no longer available.'},{status:410,headers:{'Cache-Control':'no-store'}});
  if(!await validSession(request.cookies.get(sessionCookie)?.value,process.env.ORBIT_SESSION_SECRET))return NextResponse.json({error:'Admin sign-in required.'},{status:401});
  if(!contactConfig())return NextResponse.json({configured:false,contacts:[]},{headers:{'Cache-Control':'no-store'}});
  try{
    await Promise.all(customers.map(customer=>ensureContact(customer.id)));
    const response=await contactRequest('customer_contact_records?select=id,email,phone');
    if(!response.ok)throw new Error('Storage unavailable');
    return NextResponse.json({configured:true,contacts:await response.json()},{headers:{'Cache-Control':'no-store'}});
  }catch{return NextResponse.json({error:'Could not load customer contacts.'},{status:502})}
}
