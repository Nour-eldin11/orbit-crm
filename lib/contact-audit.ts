import {customers} from './customers';

export type ContactChange={id:string;customer_id:string;field:'email'|'phone';old_value:string;new_value:string;changed_by:string;changed_at:string;email_status?:'pending'|'sent'|'failed'};
export type ContactRecord={id:string;email:string;phone:string;account_user_id?:string|null};
export const sampleCustomer=(id:string)=>customers.find(customer=>customer.id===id);

export function contactConfig(){
  const base=process.env.SUPABASE_URL?.replace(/\/$/,'');
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  return base?.startsWith('https://')&&key?{base,key}:null;
}

export async function contactRequest(path:string,options:RequestInit={}){
  const config=contactConfig();
  if(!config)throw new Error('Customer contact storage is not configured.');
  return fetch(config.base+'/rest/v1/'+path,{
    ...options,cache:'no-store',headers:{apikey:config.key,...(config.key.startsWith('eyJ')?{Authorization:`Bearer ${config.key}`}:{}),...options.headers},
  });
}

export async function ensureContact(id:string){
  const sample=sampleCustomer(id);
  if(!sample)return null;
  const response=await contactRequest('customer_contact_records?on_conflict=id',{
    method:'POST',headers:{'Content-Type':'application/json',Prefer:'resolution=ignore-duplicates'},
    body:JSON.stringify({id:sample.id,email:sample.email,phone:sample.phone}),
  });
  if(!response.ok)throw new Error('Contact storage migration is missing.');
  return sample;
}

export async function getContact(id:string){
  const response=await contactRequest(`customer_contact_records?id=eq.${encodeURIComponent(id)}&select=id,email,phone,account_user_id`);
  if(!response.ok)throw new Error('Could not load customer contact.');
  const rows=await response.json() as ContactRecord[];
  return rows[0]||null;
}

export async function getChanges(id:string){
  const response=await contactRequest(`customer_contact_changes?customer_id=eq.${encodeURIComponent(id)}&select=id,customer_id,field,old_value,new_value,changed_by,changed_at,email_status&order=changed_at.desc&limit=50`);
  if(!response.ok)throw new Error('Could not load contact history.');
  return await response.json() as ContactChange[];
}

export function validEmail(value:string){return value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)}
export function validPhone(value:string){return value.length>=7&&value.length<=30&&/^\+?[0-9 ()-]+$/.test(value)}

export async function emailChangeNotice(to:string,customerName:string,changes:ContactChange[]){
  const key=process.env.RESEND_API_KEY;
  const from=process.env.ORBIT_NOTIFICATION_FROM;
  if(!key||!from||to.endsWith('.example'))return false;
  const lines=changes.map(change=>`${change.field==='email'?'Email':'Phone'}: ${change.old_value} → ${change.new_value}`).join('\n');
  const text=`Hello ${customerName},\n\nYour Orbit CRM contact information was changed.\n\n${lines}\n\nChanged by: ${changes[0].changed_by}\nDate: ${new Date(changes[0].changed_at).toUTCString()}\n\nIf you did not expect this change, contact your workspace administrator.`;
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`contact-change/${changes.map(change=>change.id).join('-')}`},
    body:JSON.stringify({from,to:[to],subject:'Your Orbit CRM contact details changed',text}),
  });
  return response.ok;
}
