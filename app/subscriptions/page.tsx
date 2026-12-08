import type {Metadata} from 'next';
import Subscriptions from './subscriptions';
import {billingConfigured} from '@/lib/billing';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Plans & subscriptions | Orbit CRM',description:'Choose the right Orbit CRM plan for your team.'};

export default function Page(){return <Subscriptions checkoutAvailable={billingConfigured()}/>}
