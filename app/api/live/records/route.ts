import {NextRequest,NextResponse} from 'next/server';
import {liveWorkspace,serviceClient} from '@/lib/live';
import {sendContactNotice} from '@/lib/live-mail';
import type {LiveChange} from '@/lib/live-types';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers});
const tables={customer:'crm_customers',deal:'crm_deals',task:'crm_tasks',activity:'crm_activities',note:'crm_notes'} as const;
type Kind=keyof typeof tables;
const isKind=(kind:unknown):kind is Kind=>typeof kind==='string'&&kind in tables;
const validText=(value:unknown,max:number,min=2)=>typeof value==='string'&&value.trim().length>=min&&value.trim().length<=max;
const validDate=(value:unknown)=>value===null||typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value));
const sameOrigin=(request:NextRequest)=>request.headers.get('origin')===request.nextUrl.origin;

export async function POST(request:NextRequest){
  if(!sameOrigin(request))return reply({error:'Invalid request origin.'},403);
  try{
    const session=await liveWorkspace();if(!session)return reply({error:'Sign in required.'},401);
    if(!session.membership)return reply({error:'Create a workspace first.'},409);
    const input=await request.json() as Record<string,unknown>;
    if(!isKind(input.kind))return reply({error:'Invalid record type.'},400);
    const workspace_id=session.membership.workspace_id;
    const kind=input.kind;
    let record:Record<string,unknown>={workspace_id};
    if(kind==='customer'){
      if(!validText(input.name,120)||!validText(input.company,120)||!validText(input.email,254,5)||!/^\S+@\S+\.\S+$/.test(String(input.email)))return reply({error:'Enter a valid name, company and email.'},400);
      record={...record,name:String(input.name).trim(),company:String(input.company).trim(),email:String(input.email).trim().toLowerCase(),phone:typeof input.phone==='string'?input.phone.trim().slice(0,30):'',industry:typeof input.industry==='string'?input.industry.trim().slice(0,100):''};
    }else if(kind==='deal'){
      if(!validText(input.name,120)||typeof input.customer_id!=='string'||typeof input.value!=='number'||!Number.isFinite(input.value)||input.value<0||!validDate(input.close_date)||!['Lead','Contacted','Proposal','Negotiation','Won','Lost'].includes(String(input.stage)))return reply({error:'Enter valid deal details.'},400);
      record={...record,name:String(input.name).trim(),customer_id:input.customer_id,value:input.value,stage:input.stage,close_date:input.close_date};
    }else if(kind==='task'){
      if(!validText(input.title,160)||!['Low','Medium','High'].includes(String(input.priority))||!['To do','In progress','Completed'].includes(String(input.status))||!validDate(input.due_date))return reply({error:'Enter valid task details.'},400);
      record={...record,title:String(input.title).trim(),priority:input.priority,status:input.status,due_date:input.due_date,customer_id:typeof input.customer_id==='string'&&input.customer_id?input.customer_id:null};
    }else if(kind==='activity'){
      if(!validText(input.title,160)||typeof input.customer_id!=='string')return reply({error:'Enter valid activity details.'},400);
      record={...record,title:String(input.title).trim(),customer_id:input.customer_id,detail:typeof input.detail==='string'?input.detail.trim().slice(0,2000):''};
    }else{
      if(!validText(input.body,5000)||typeof input.customer_id!=='string')return reply({error:'Enter a note and customer.'},400);
      record={...record,body:String(input.body).trim(),customer_id:input.customer_id};
    }
    const {data,error}=await session.client.from(tables[kind]).insert(record).select().single();
    if(error)return reply({error:'Could not save record. Check the customer and workspace.'},400);
    return reply({record:data},201);
  }catch{return reply({error:'Could not save record.'},502)}
}

export async function PATCH(request:NextRequest){
  if(!sameOrigin(request))return reply({error:'Invalid request origin.'},403);
  try{
    const session=await liveWorkspace();if(!session)return reply({error:'Sign in required.'},401);
    if(!session.membership)return reply({error:'Workspace required.'},409);
    const input=await request.json() as Record<string,unknown>;
    if(!isKind(input.kind)||typeof input.id!=='string')return reply({error:'Invalid record.'},400);
    const kind=input.kind;
    if(kind==='customer'){
      if(!['owner','admin'].includes(session.membership.role))return reply({error:'Administrator access required.'},403);
      if(typeof input.email!=='string'||!/^\S+@\S+\.\S+$/.test(input.email)||input.email.length>254||typeof input.phone!=='string'||input.phone.length>30)return reply({error:'Enter a valid email and phone.'},400);
      const {data:existing}=await session.client.from('crm_customers').select('name,email,account_user_id').eq('id',input.id).eq('workspace_id',session.membership.workspace_id).single();
      if(!existing)return reply({error:'Customer not found.'},404);
      const newEmail=input.email.trim().toLowerCase();
      const changingLogin=Boolean(existing.account_user_id&&newEmail!==existing.email);
      if(changingLogin){
        const {error:authError}=await serviceClient().auth.admin.updateUserById(existing.account_user_id!,{email:newEmail,email_confirm:true});
        if(authError)return reply({error:'Could not change the customer login email.'},400);
      }
      const {data,error}=await session.client.rpc('edit_orbit_customer_contact',{target_customer:input.id,next_email:input.email,next_phone:input.phone});
      if(error){
        if(changingLogin)await serviceClient().auth.admin.updateUserById(existing.account_user_id!,{email:existing.email,email_confirm:true});
        return reply({error:'Could not update contact.'},400);
      }
      const changes=(data?.changes||[]) as LiveChange[];
      let emailSent=false;
      if(changes.length){
        try{emailSent=await sendContactNotice(data.old_email,existing.name,changes)}catch{}
        try{await serviceClient().from('crm_contact_changes').update({email_status:emailSent?'sent':'failed'}).in('id',changes.map(change=>change.id))}catch{}
      }
      return reply({ok:true,changes,emailSent});
    }
    if(kind!=='deal'&&kind!=='task')return reply({error:'Record cannot be edited.'},400);
    let updates:Record<string,unknown>;
    if(kind==='deal'){
      if(!validText(input.name,120)||typeof input.value!=='number'||!Number.isFinite(input.value)||input.value<0||!validDate(input.close_date)||!['Lead','Contacted','Proposal','Negotiation','Won','Lost'].includes(String(input.stage)))return reply({error:'Invalid deal details.'},400);
      updates={name:String(input.name).trim(),value:input.value,stage:input.stage,close_date:input.close_date,updated_at:new Date().toISOString()};
    }else{
      if(!validText(input.title,160)||!['Low','Medium','High'].includes(String(input.priority))||!['To do','In progress','Completed'].includes(String(input.status))||!validDate(input.due_date))return reply({error:'Invalid task details.'},400);
      updates={title:String(input.title).trim(),priority:input.priority,status:input.status,due_date:input.due_date};
    }
    const {data,error}=await session.client.from(tables[kind]).update(updates).eq('id',input.id).eq('workspace_id',session.membership.workspace_id).select().maybeSingle();
    if(error)return reply({error:'Could not update record.'},400);
    if(!data)return reply({error:'Record not found.'},404);
    return reply({record:data});
  }catch{return reply({error:'Could not update record.'},502)}
}

export async function DELETE(request:NextRequest){
  if(!sameOrigin(request))return reply({error:'Invalid request origin.'},403);
  try{
    const session=await liveWorkspace();if(!session)return reply({error:'Sign in required.'},401);
    if(!session.membership)return reply({error:'Workspace required.'},409);
    const input=await request.json() as Record<string,unknown>;
    if(!['deal','task','note'].includes(String(input.kind))||typeof input.id!=='string')return reply({error:'Invalid record.'},400);
    const table=tables[input.kind as 'deal'|'task'|'note'];
    const {error,count}=await session.client.from(table).delete({count:'exact'}).eq('id',input.id).eq('workspace_id',session.membership.workspace_id);
    if(error)return reply({error:'Could not delete record.'},400);
    return reply({ok:true,deleted:count||0});
  }catch{return reply({error:'Could not delete record.'},502)}
}
