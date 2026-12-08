import {NextRequest,NextResponse} from 'next/server';
import {liveWorkspace,serviceClient} from '@/lib/live';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers});

export async function POST(request:NextRequest){
  if(request.headers.get('origin')!==request.nextUrl.origin)return reply({error:'Invalid request origin.'},403);
  try{
    const session=await liveWorkspace();if(!session)return reply({error:'Sign in required.'},401);
    if(!session.membership||!['owner','admin'].includes(session.membership.role))return reply({error:'Administrator access required.'},403);
    if(process.env.ORBIT_BILLING_ENABLED==='true'){
      const {data:subscription}=await serviceClient().from('crm_subscriptions').select('status,paid_until').eq('workspace_id',session.membership.workspace_id).single();
      if(!subscription||subscription.status!=='active'||(subscription.paid_until&&new Date(subscription.paid_until).getTime()<=Date.now()))
        return reply({error:'Renew the workspace subscription before sending invitations.'},402);
    }
    const body=await request.json() as {kind?:string;customerId?:string;email?:string;role?:string};
    const admin=serviceClient();
    let email:string;
    if(body.kind==='customer'){
      if(!body.customerId)return reply({error:'Choose a customer.'},400);
      const {data:customer}=await session.client.from('crm_customers').select('id,email,account_user_id').eq('id',body.customerId).eq('workspace_id',session.membership.workspace_id).single();
      if(!customer)return reply({error:'Customer not found.'},404);
      if(customer.account_user_id)return reply({error:'Customer already has an account.'},409);
      email=customer.email;
    }else if(body.kind==='member'){
      if(session.membership.role!=='owner')return reply({error:'Only the owner can invite team members.'},403);
      if(!body.email||!/^\S+@\S+\.\S+$/.test(body.email)||!['admin','member'].includes(String(body.role)))return reply({error:'Enter a valid member email and role.'},400);
      email=body.email.trim().toLowerCase();
    }else return reply({error:'Invalid invitation.'},400);
    const redirectTo=new URL(body.kind==='customer'?'/auth/finish/?next=portal':'/auth/finish/?next=workspace',request.nextUrl.origin).href;
    let {data:invitation,error}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo});
    let user=invitation.user;
    if(error){
      // An existing confirmed account can be linked without issuing a second invitation.
      const found=await admin.auth.admin.listUsers({page:1,perPage:1000});
      user=found.data?.users.find(candidate=>candidate.email?.toLowerCase()===email&&candidate.email_confirmed_at)||null;
      if(!user)return reply({error:'Could not invite this email. Check Auth email delivery.'},400);
    }
    if(!user)return reply({error:'Invitation did not create an account.'},502);
    if(body.kind==='customer'){
      const {error:linkError}=await session.client.rpc('link_orbit_customer',{target_customer:body.customerId,target_user:user.id});
      if(linkError)return reply({error:'Invitation sent, but linking the customer failed. Check the database migration.'},502);
    }else{
      const {error:memberError}=await admin.from('workspace_memberships').insert({workspace_id:session.membership.workspace_id,user_id:user.id,role:body.role});
      if(memberError)return reply({error:'Invitation sent, but team membership could not be saved.'},502);
    }
    return reply({ok:true,email,invited:!error});
  }catch{return reply({error:'Invitation service is not configured.'},502)}
}
