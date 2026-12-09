import {NextRequest,NextResponse} from 'next/server';
import {billingConfigured} from '@/lib/billing';
import {serviceClient} from '@/lib/live';
import {verifyTransaction} from '@/lib/paymob';

export const runtime='nodejs';
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});

export async function POST(request:NextRequest){
  if(!billingConfigured())return reply({error:'Not configured.'},503);
  let payload:Record<string,unknown>;
  try{payload=await request.json()}catch{return reply({error:'Invalid payload.'},400)}
  const obj=payload.obj as Record<string,unknown>|undefined;
  const hmac=request.nextUrl.searchParams.get('hmac')||'';
  if(!obj||!verifyTransaction(obj,hmac,process.env.PAYMOB_HMAC_SECRET!))return reply({error:'Invalid signature.'},401);
  const providerOrder=(obj.order as {id?:unknown}|undefined)?.id;
  const transactionId=String(obj.id||'');
  if((obj.is_refunded===true||obj.is_voided===true)&&providerOrder&&transactionId){
    const {error}=await serviceClient().rpc('orbit_reverse_payment',{provider_order:String(providerOrder),transaction_id:transactionId});
    return error?reply({error:'Refund needs reconciliation.'},503):reply({received:true});
  }
  if(obj.success!==true||obj.pending!==false)return reply({received:true});
  const amount=Number(obj.amount_cents);
  const integration=Number(process.env.PAYMOB_INTEGRATION_ID);
  if(!providerOrder||!transactionId||!Number.isSafeInteger(amount)||Number(obj.integration_id)!==integration||obj.currency!=='EGP')
    return reply({error:'Payment details do not match.'},400);
  const admin=serviceClient();
  const {data:order,error:lookupError}=await admin.from('orbit_checkout_orders')
    .select('id,email,status,amount_cents,paymob_transaction_id,renewal_workspace_id')
    .eq('paymob_order_id',String(providerOrder)).maybeSingle();
  if(lookupError||!order)return reply({error:'Order is not available for reconciliation.'},503);
  if(order.amount_cents!==amount)return reply({error:'Payment amount mismatch.'},400);
  const {error:recordError}=await admin.rpc('orbit_record_payment',{
    order_uuid:order.id,provider_order:String(providerOrder),transaction_id:transactionId,
    settled_cents:amount,settled_currency:'EGP'
  });
  if(recordError)return reply({error:'Payment could not be recorded.'},503);
  if(order.status==='active')return reply({received:true});
  if(order.renewal_workspace_id){
    const {data:accountId,error:lookupError}=await admin.rpc('orbit_account_for_email',{target_email:order.email});
    if(lookupError||!accountId)return reply({error:'Renewal account is unavailable.'},503);
    const {error:renewalError}=await admin.rpc('orbit_activate_purchase',{order_uuid:order.id,account_uuid:accountId});
    return renewalError?reply({error:'Renewal activation failed; retry required.'},503):reply({received:true});
  }

  // A password is never generated or emailed. Supabase sends a one-time invitation
  // to the exact email used at checkout; only then can the customer set a password.
  try{
    const site=process.env.ORBIT_SITE_URL||'https://orbit-crm-two-omega.vercel.app';
    const redirectTo=new URL('/auth/finish/?next=workspace',site).href;
    const {data:invitation,error:inviteError}=await admin.auth.admin.inviteUserByEmail(order.email,{redirectTo});
    let user=invitation.user;
    if(inviteError||!user){
      const {data:accountId,error:lookupError}=await admin.rpc('orbit_account_for_email',{target_email:order.email});
      if(lookupError||!accountId)return reply({error:'Account invitation failed; retry required.'},503);
      user={id:accountId} as NonNullable<typeof user>;
    }
    if(inviteError){
      // Existing account: send a password recovery link so the buyer can access it.
      const {error:mailError}=await admin.auth.resetPasswordForEmail(order.email,{redirectTo});
      if(mailError)return reply({error:'Account email delivery failed; retry required.'},503);
    }
    const {error:activationError}=await admin.rpc('orbit_activate_purchase',{order_uuid:order.id,account_uuid:user.id});
    if(activationError)return reply({error:'Account activation failed; retry required.'},503);
    return reply({received:true});
  }catch{return reply({error:'Account activation is pending; retry required.'},503)}
}
