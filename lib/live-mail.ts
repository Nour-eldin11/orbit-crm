import type {LiveChange} from './live-types';

export async function sendContactNotice(address:string,customerName:string,changes:LiveChange[]){
  const key=process.env.RESEND_API_KEY;
  const from=process.env.ORBIT_NOTIFICATION_FROM;
  if(!key||!from||!changes.length||address.endsWith('.example'))return false;
  const date=new Date(changes[0].changed_at).toISOString();
  const text=[`Hello ${customerName},`,'','Your Orbit CRM contact details changed.',
    ...changes.map(item=>`${item.field}: ${item.old_value} → ${item.new_value}`),
    '',`Changed by: ${changes[0].changed_by_email}`,`Date: ${date}`,
    'If you did not expect this update, contact your workspace administrator.'].join('\n');
  const response=await fetch('https://api.resend.com/emails',{
    method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`orbit-contact-${changes.map(item=>item.id).join('-')}`},
    body:JSON.stringify({from,to:[address],subject:'Your Orbit CRM contact details changed',text}),
  });
  return response.ok;
}
