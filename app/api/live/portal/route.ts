import {NextRequest,NextResponse} from 'next/server';
import {liveIdentity} from '@/lib/live';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
export async function GET(){
  try{
    const identity=await liveIdentity();if(!identity)return reply({error:'Sign in required.'},401);
    const {data:customer,error}=await identity.client.from('crm_customers').select('*').eq('account_user_id',identity.user.id).maybeSingle();
    if(error)throw error;
    if(!customer)return reply({error:'Your account has not been linked to a customer yet.'},404);
    const [deals,activities,notifications,changes]=await Promise.all([
      identity.client.from('crm_deals').select('*').eq('customer_id',customer.id).order('close_date',{ascending:false}),
      identity.client.from('crm_activities').select('*').eq('customer_id',customer.id).order('created_at',{ascending:false}),
      identity.client.from('crm_notifications').select('*').eq('customer_id',customer.id).order('created_at',{ascending:false}),
      identity.client.from('crm_contact_changes').select('*').eq('customer_id',customer.id).order('changed_at',{ascending:false}),
    ]);
    if([deals,activities,notifications,changes].some(result=>result.error))throw new Error('Could not load portal');
    return reply({customer,deals:deals.data||[],activities:activities.data||[],notifications:notifications.data||[],changes:changes.data||[]});
  }catch{return reply({error:'Could not load customer account.'},502)}
}

export async function PATCH(request:NextRequest){
  if(request.headers.get('origin')!==request.nextUrl.origin)return reply({error:'Invalid request origin.'},403);
  try{
    const identity=await liveIdentity();if(!identity)return reply({error:'Sign in required.'},401);
    const body=await request.json() as {id?:string};
    if(typeof body.id!=='string')return reply({error:'Invalid notification.'},400);
    const {data:customer}=await identity.client.from('crm_customers').select('id').eq('account_user_id',identity.user.id).single();
    if(!customer)return reply({error:'Customer account not linked.'},403);
    const {error}=await identity.client.rpc('mark_orbit_notification_read',{notification_id:body.id});
    if(error)return reply({error:'Could not mark notification read.'},400);
    return reply({ok:true});
  }catch{return reply({error:'Could not update notification.'},502)}
}
