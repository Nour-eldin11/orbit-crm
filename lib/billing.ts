export const plans={
  Starter:{name:'Starter',amountCents:500000},
  Pro:{name:'Pro',amountCents:800000},
  Business:{name:'Business',amountCents:1000000},
} as const;

export type PlanName=keyof typeof plans;
export const isPlan=(value:unknown):value is PlanName=>typeof value==='string'&&Object.hasOwn(plans,value);

export function billingConfigured(){
  return process.env.ORBIT_BILLING_ENABLED==='true'&&
    Boolean(process.env.PAYMOB_SECRET_KEY&&process.env.PAYMOB_PUBLIC_KEY&&process.env.PAYMOB_HMAC_SECRET&&process.env.PAYMOB_INTEGRATION_ID&&process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function checkoutUrl(clientSecret:string){
  const url=new URL('https://eg.checkout.paymob.com/');
  url.searchParams.set('publicKey',process.env.PAYMOB_PUBLIC_KEY!);
  url.searchParams.set('clientSecret',clientSecret);
  return url.toString();
}
