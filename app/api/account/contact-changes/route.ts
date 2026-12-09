import {NextResponse} from 'next/server';
import {customerToken,saasConfig,supabaseRequest} from '@/lib/saas';
import {contactConfig,contactRequest,getChanges,ContactRecord} from '@/lib/contact-audit';
import {customers} from '@/lib/customers';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){
  if(process.env.ORBIT_LIVE_MODE==='true')return NextResponse.json({error:'This endpoint is no longer available.'},{status:410,headers});
  if(!saasConfig()||!contactConfig())return NextResponse.json({error:'Customer notifications are not configured.'},{status:503,headers});
  try{
    const token=await customerToken();
    if(!token)return NextResponse.json({error:'Customer sign-in required.'},{status:401,headers});
    const auth=await supabaseRequest('/auth/v1/user',{},token);
    if(!auth.ok)return NextResponse.json({error:'Customer sign-in required.'},{status:401,headers});
    const user=await auth.json() as {id:string;email?:string;email_confirmed_at?:string};
    if(!user.email||!user.email_confirmed_at)return NextResponse.json({error:'Confirm your email before viewing notifications.'},{status:403,headers});
    const byId=await contactRequest(`customer_contact_records?account_user_id=eq.${encodeURIComponent(user.id)}&select=id,email,phone,account_user_id`);
    if(!byId.ok)throw new Error('Contact lookup failed');
    let records=await byId.json() as ContactRecord[];
    if(!records.length){
      const byEmail=await contactRequest(`customer_contact_records?email=eq.${encodeURIComponent(user.email.toLowerCase())}&account_user_id=is.null&select=id,email,phone,account_user_id`);
      if(!byEmail.ok)throw new Error('Contact lookup failed');
      let available=await byEmail.json() as ContactRecord[];
      if(!available.length){
        // An email may have changed before the customer first opened this page.
        const previous=await contactRequest(`customer_contact_changes?field=eq.email&old_value=eq.${encodeURIComponent(user.email.toLowerCase())}&select=customer_id`);
        if(previous.ok){
          const ids=[...new Set((await previous.json() as {customer_id:string}[]).map(row=>row.customer_id))];
          if(ids.length===1){const record=await contactRequest(`customer_contact_records?id=eq.${encodeURIComponent(ids[0])}&account_user_id=is.null&select=id,email,phone,account_user_id`);if(record.ok)available=await record.json() as ContactRecord[]}
        }
      }
      if(available.length===1){
        const claim=await contactRequest(`customer_contact_records?id=eq.${encodeURIComponent(available[0].id)}&account_user_id=is.null`,{
          method:'PATCH',headers:{'Content-Type':'application/json',Prefer:'return=representation'},
          body:JSON.stringify({account_user_id:user.id}),
        });
        if(claim.ok)records=await claim.json() as ContactRecord[];
      }
    }
    const changes=(await Promise.all(records.map(async record=>(await getChanges(record.id)).map(change=>({
      ...change,customer_name:customers.find(customer=>customer.id===record.id)?.name||'Customer',
    }))))).flat().sort((a,b)=>b.changed_at.localeCompare(a.changed_at));
    return NextResponse.json({changes},{headers});
  }catch{return NextResponse.json({error:'Could not load contact notifications.'},{status:502,headers})}
}
