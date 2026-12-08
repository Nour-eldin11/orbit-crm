import CustomerRoute from './customer-page';
import {liveConfigured} from '@/lib/live';
import {redirect} from 'next/navigation';

export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{id:string}>}){
  if(liveConfigured())redirect('/workspace/?view=Customers');
  const {id}=await params;
  return <CustomerRoute id={id}/>;
}
