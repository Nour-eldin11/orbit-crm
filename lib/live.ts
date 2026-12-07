import {cookies} from 'next/headers';
import {createServerClient} from '@supabase/ssr';
import {createClient as createAdminClient} from '@supabase/supabase-js';

export const liveConfigured=()=>process.env.ORBIT_LIVE_MODE==='true'&&Boolean(process.env.SUPABASE_URL&&process.env.SUPABASE_PUBLISHABLE_KEY);

function settings(){
  const url=process.env.SUPABASE_URL;
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)throw new Error('Live database is not configured');
  return {url,key};
}

export async function liveClient(){
  const {url,key}=settings();
  const jar=await cookies();
  return createServerClient(url,key,{cookies:{
    getAll:()=>jar.getAll(),
    setAll(items){try{items.forEach(item=>jar.set(item.name,item.value,item.options))}catch{/* Server Components cannot set cookies; middleware refreshes sessions. */}},
  }});
}

export function serviceClient(){
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key)throw new Error('Server-only database key missing');
  return createAdminClient(settings().url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}

export async function liveIdentity(){
  const client=await liveClient();
  const {data:{user},error}=await client.auth.getUser();
  return error||!user?null:{client,user};
}

export async function liveWorkspace(){
  const identity=await liveIdentity();
  if(!identity)return null;
  const {data,error}=await identity.client.from('workspace_memberships')
    .select('workspace_id,role,workspaces(name)').eq('user_id',identity.user.id)
    .order('created_at',{ascending:true}).limit(1).maybeSingle();
  if(error)throw error;
  return {...identity,membership:data};
}
