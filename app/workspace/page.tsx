import LiveWorkspace from '@/components/live-workspace';
import {liveConfigured} from '@/lib/live';
import {redirect} from 'next/navigation';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{view?:string}>}){
  if(!liveConfigured())redirect('/dashboard/');
  const {view}=await searchParams;
  return <LiveWorkspace initialView={view||'Overview'}/>;
}
