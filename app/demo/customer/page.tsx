import {cookies} from 'next/headers';
import {redirect} from 'next/navigation';
import {demoCookie,demoCustomerFromSession} from '@/lib/demo-customer-session';
import DemoCustomerView from './view';
import {initialDeals} from '@/lib/data';

export const dynamic='force-dynamic';
export default async function DemoCustomerPage(){
  const jar=await cookies();
  const customer=demoCustomerFromSession(jar.get(demoCookie)?.value,process.env.ORBIT_SESSION_SECRET);
  if(!customer)redirect('/demo/login/');
  const deals=initialDeals.filter(deal=>deal.contact===customer.name&&deal.company===customer.company);
  return <DemoCustomerView customer={customer} deals={deals}/>;
}
