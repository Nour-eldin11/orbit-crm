import {NextRequest,NextResponse} from 'next/server';
import {validSession,sessionCookie,sessionEmail} from '@/lib/admin-session';
import {contactConfig,contactRequest,ensureContact,emailChangeNotice,getChanges,getContact,sampleCustomer,validEmail,validPhone,ContactChange} from '@/lib/contact-audit';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
async function authorized(request:NextRequest){return validSession(request.cookies.get(sessionCookie)?.value,process.env.ORBIT_SESSION_SECRET)}

export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){
  if(process.env.ORBIT_LIVE_MODE==='true')return reply({error:'This endpoint is no longer available.'},410);
  if(!await authorized(request))return reply({error:'Admin sign-in required.'},401);
  if(!contactConfig())return reply({error:'Shared customer storage is not configured.'},503);
  const {id}=await params;
  if(!sampleCustomer(id))return reply({error:'Customer not found.'},404);
  try{
    await ensureContact(id);
    return reply({contact:await getContact(id),changes:await getChanges(id)});
  }catch{return reply({error:'Could not load customer contact history.'},502)}
}

export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
  if(process.env.ORBIT_LIVE_MODE==='true')return reply({error:'This endpoint is no longer available.'},410);
  if(!await authorized(request))return reply({error:'Admin sign-in required.'},401);
  if(request.headers.get('origin')!==request.nextUrl.origin)return reply({error:'Invalid request origin.'},403);
  if(!contactConfig())return reply({error:'Shared customer storage is not configured.'},503);
  const {id}=await params;
  const sample=sampleCustomer(id);
  if(!sample)return reply({error:'Customer not found.'},404);
  let body:unknown;
  try{body=await request.json()}catch{return reply({error:'Invalid request.'},400)}
  if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'Invalid request.'},400);
  const keys=Object.keys(body);
  if(keys.length!==2||!keys.includes('email')||!keys.includes('phone'))return reply({error:'Only email and phone can be changed.'},400);
  const {email,phone}=body as Record<string,unknown>;
  if(typeof email!=='string'||typeof phone!=='string'||!validEmail(email.trim())||!validPhone(phone.trim()))return reply({error:'Enter a valid email and phone number.'},400);
  const actor=await sessionEmail(request.cookies.get(sessionCookie)?.value,process.env.ORBIT_SESSION_SECRET);
  if(!actor)return reply({error:'Admin identity is not configured.'},503);
  try{
    await ensureContact(id);
    const update=await contactRequest('rpc/change_customer_contact',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({target_id:id,next_email:email.trim(),next_phone:phone.trim(),actor_email:actor}),
    });
    if(!update.ok)return reply({error:'Could not save customer contact. Check the database migration.'},502);
    const result=await update.json() as {email:string;phone:string;previous_email:string;changes:ContactChange[]};
    let emailSent=true;
    if(result.changes.length){
      try{emailSent=await emailChangeNotice(result.previous_email,sample.name,result.changes)}catch{emailSent=false}
      const ids=result.changes.map(change=>change.id).join(',');
      try{await contactRequest(`customer_contact_changes?id=in.(${ids})`,{
        method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email_status:emailSent?'sent':'failed'}),
      })}catch{/* The contact edit and audit trail already committed. */}
    }
    return reply({contact:{id,email:result.email,phone:result.phone},changes:await getChanges(id),emailSent});
  }catch{return reply({error:'Could not save customer contact.'},502)}
}
