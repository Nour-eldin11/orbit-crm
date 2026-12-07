import LivePortal from '@/components/live-portal';
import {liveConfigured} from '@/lib/live';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default function Page(){if(!liveConfigured())redirect('/demo/login/');return <LivePortal/>}
