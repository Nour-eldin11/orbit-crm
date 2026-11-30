import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {customers} from './customers';

export const demoCookie='orbit_demo_customer';
export const demoPasswordHashes=[
  '91746103f38a09a2689577cb273d684aa36c2df7e3a5399d825b5ef0347c1105',
  '446b202cf6f9f9b6145bf76ba47226762d44b30ff6dc52500dbacd46c8f1783d',
  '5adeb78ae6f939af275393b2891af6f2011621ebb209ed9e137308d98b9709ad',
  '4ff5bfdf4f093bcbfc4ac05d56ac91d302cdbf6cb5c78e7c6958b874cd40a5c9',
  'a569f72a24b40ad16c618e8e70df7d2c6c26c775ac7cbc4d34aa9a9491f59002',
  'eb3e4eea2d599f95f0ae90177262aa8ca5a796814ae8a17ffb164d445e247b87',
  '364b955dd82288df5c05b8668c1d2b3ec385adf130d1cf32123e1758ad498472',
  'fe5b69c2d621aadbe9dfdd376c35db50c6722b66fca4bee7969eb1f0ff526042',
  '52602ac9acbf0ec2b102a55a63176f41e76f4880892e0d33fb5fa8566060f0ca',
  '97fbef0a548b97f0d1c7dff7ba5b0063d10b5d1e442f08308412af9c9c912302',
  '4b7c49f0b2a3af565cba1d3fb849436c136b27cad7ad30e60eab91aa270a69a5',
  '23289cc6431a065bb84f8709255db47cceb80708e5eb3900a7d51d73bb449383',
] as const;

export function verifyDemoCredentials(email:string,password:string){
  const index=customers.findIndex(customer=>customer.email.toLowerCase()===email.trim().toLowerCase());
  if(index<0||password.length>256)return null;
  const submitted=createHash('sha256').update(password).digest('hex');
  const expected=demoPasswordHashes[index];
  return timingSafeEqual(Buffer.from(submitted,'hex'),Buffer.from(expected,'hex'))?customers[index]:null;
}

function signature(payload:string,secret:string){return createHmac('sha256',secret).update('demo-customer:'+payload).digest('hex')}
export function createDemoSession(id:string,secret:string){
  const payload=`${id}.${Math.floor(Date.now()/1000)+60*60*8}`;
  return `${payload}.${signature(payload,secret)}`;
}
export function demoCustomerFromSession(value:string|undefined,secret:string|undefined){
  if(!value||!secret||secret.length<32)return null;
  const parts=value.split('.');
  if(parts.length!==3||!/^[a-f0-9]{64}$/.test(parts[2]))return null;
  const expires=Number(parts[1]);
  if(!Number.isSafeInteger(expires)||expires<Date.now()/1000)return null;
  const expected=signature(`${parts[0]}.${parts[1]}`,secret);
  if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(parts[2],'hex')))return null;
  return customers.find(customer=>customer.id===parts[0])??null;
}
