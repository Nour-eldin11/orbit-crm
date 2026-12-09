import {NextRequest,NextResponse} from 'next/server';
import {billingConfigured,checkoutUrl,isPlan,plans} from '@/lib/billing';
import {liveConfigured,liveWorkspace,serviceClient} from '@/lib/live';

export const runtime='nodejs';
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});

export async function POST(request:NextRequest){
  if(request.headers.get('origin')!==request.nextUrl.origin)return reply({error:'Invalid request origin.'},403);
  if(!liveConfigured()||!billingConfigured())return reply({error:'Online checkout is not available yet.'},503);
  let body:Record<string,unknown>;
  try{body=await request.json()}catch{return reply({error:'Invalid request.'},400)}
  const {plan,email,fullName,company,phone}=body;
  if(!isPlan(plan)||typeof email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())||email.length>254||
    typeof fullName!=='string'||fullName.trim().length<2||fullName.length>120||
    typeof company!=='string'||company.trim().length<2||company.length>100||
    typeof phone!=='string'||!/^\+?[\d\s()-]{8,24}$/.test(phone.trim()))return reply({error:'Check your contact details and select a plan.'},400);

  const admin=serviceClient();
  const normalizedEmail=email.trim().toLowerCase();
  const {data:account,error:accountError}=await admin.rpc('orbit_account_for_email',{target_email:normalizedEmail});
  if(accountError)return reply({error:'Checkout is temporarily unavailable.'},503);
  let renewalWorkspaceId:string|undefined;
  if(account){
    const {data:memberships,error:memberError}=await admin.from('workspace_memberships')
      .select('workspace_id,role').eq('user_id',account).limit(2);
    if(memberError)return reply({error:'Checkout is temporarily unavailable.'},503);
    if(memberships?.length){
      const session=await liveWorkspace();
      if(!session||session.user.id!==account||!session.membership||session.membership.role!=='owner'||
        !memberships.some(member=>member.workspace_id===session.membership?.workspace_id))
        return reply({error:'Sign in as the workspace owner to renew or change a plan.'},403);
      renewalWorkspaceId=session.membership.workspace_id;
    }
  }
  const {count}=await admin.from('orbit_checkout_orders').select('id',{count:'exact',head:true})
    .eq('email',normalizedEmail).gte('created_at',new Date(Date.now()-60*60*1000).toISOString());
  if(count!==null&&count>=5)return reply({error:'Too many checkout attempts. Try again later.'},429);
  const amount=plans[plan].amountCents;
  const {data:order,error:insertError}=await admin.from('orbit_checkout_orders')
    .insert({plan,email:normalizedEmail,full_name:fullName.trim(),company:company.trim(),phone:phone.trim(),amount_cents:amount,currency:'EGP',renewal_workspace_id:renewalWorkspaceId||null})
    .select('id').single();
  if(insertError||!order)return reply({error:'Checkout is temporarily unavailable.'},503);
  const names=fullName.trim().split(/\s+/);
  // Provider callbacks must always target our configured site, not a request Host header.
  const origin=process.env.ORBIT_SITE_URL||'https://orbit-crm-two-omega.vercel.app';
  if(!/^https:\/\/[^/]+$/.test(origin))return reply({error:'Checkout site URL is not configured.'},503);
  try{
    const response=await fetch('https://accept.paymob.com/v1/intention/',{
      method:'POST',signal:AbortSignal.timeout(12000),headers:{Authorization:`Token ${process.env.PAYMOB_SECRET_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({amount,currency:'EGP',payment_methods:[Number(process.env.PAYMOB_INTEGRATION_ID)],
        special_reference:order.id,items:[{name:`Orbit CRM ${plan} — 30 days`,amount,quantity:1}],
        billing_data:{first_name:names[0],last_name:names.slice(1).join(' ')||names[0],email:normalizedEmail,phone_number:phone.trim(),
          apartment:'NA',floor:'NA',street:'NA',building:'NA',city:'NA',state:'NA',country:'EG',postal_code:'NA'},
        notification_url:`${origin}/api/billing/paymob/webhook/`,redirection_url:`${origin}/subscriptions/complete/?order=${order.id}`}),
      cache:'no-store'
    });
    if(!response.ok)throw new Error('Paymob rejected the intention');
    const intention=await response.json() as {client_secret?:string;intention_order_id?:number|string};
    if(!intention.client_secret||!intention.intention_order_id)throw new Error('Incomplete Paymob response');
    const {error:updateError}=await admin.from('orbit_checkout_orders').update({paymob_order_id:String(intention.intention_order_id)})
      .eq('id',order.id).eq('status','pending');
    if(updateError)throw updateError;
    return reply({checkoutUrl:checkoutUrl(intention.client_secret)});
  }catch{
    // An intention may have been created; keep its order for reconciliation.
    return reply({error:'Could not start payment. No account has been activated. Please try again.'},503);
  }
}
