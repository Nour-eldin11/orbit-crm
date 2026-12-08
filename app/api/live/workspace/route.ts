import {NextRequest,NextResponse} from 'next/server';
import {liveConfigured,liveWorkspace,serviceClient} from '@/lib/live';
import type {LiveSnapshot} from '@/lib/live-types';

export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers});
const originOK=(request:NextRequest)=>request.headers.get('origin')===request.nextUrl.origin;

export async function GET(){
  if(!liveConfigured())return reply({error:'Live workspace is not configured.'},503);
  try{
    const identity=await liveWorkspace();
    if(!identity)return reply({error:'Sign in required.'},401);
    if(!identity.membership)return reply({needsWorkspace:true},409);
    const id=identity.membership.workspace_id;
    if(process.env.ORBIT_BILLING_ENABLED==='true'){
      const {data:entitlement,error:billingError}=await serviceClient().from('crm_subscriptions')
        .select('status,paid_until').eq('workspace_id',id).single();
      if(billingError)throw billingError;
      if(entitlement.status!=='active'||(entitlement.paid_until&&new Date(entitlement.paid_until).getTime()<=Date.now()))
        return reply({error:'Your subscription has expired. Renew from the plans page.',renewalRequired:true},402);
    }
    const client=identity.client;
    const [workspace,customers,deals,tasks,activities,notes,changes,subscription]=await Promise.all([
      client.from('workspaces').select('id,name').eq('id',id).single(),
      client.from('crm_customers').select('*').eq('workspace_id',id).order('created_at',{ascending:false}),
      client.from('crm_deals').select('*').eq('workspace_id',id).order('created_at',{ascending:false}),
      client.from('crm_tasks').select('*').eq('workspace_id',id).order('due_date',{ascending:true}),
      client.from('crm_activities').select('*').eq('workspace_id',id).order('created_at',{ascending:false}).limit(100),
      client.from('crm_notes').select('*').eq('workspace_id',id).order('created_at',{ascending:false}),
      client.from('crm_contact_changes').select('*').eq('workspace_id',id).order('changed_at',{ascending:false}).limit(100),
      client.from('crm_subscriptions').select('plan,status').eq('workspace_id',id).single(),
    ]);
    const error=[workspace,customers,deals,tasks,activities,notes,changes,subscription].find(result=>result.error)?.error;
    if(error||!workspace.data)throw error||new Error('Workspace not found');
    const result:LiveSnapshot={workspace:{id,name:workspace.data.name,role:identity.membership.role},customers:customers.data||[],deals:deals.data||[],tasks:tasks.data||[],activities:activities.data||[],notes:notes.data||[],changes:changes.data||[],subscription:subscription.data};
    return reply(result);
  }catch{return reply({error:'Could not load workspace. Check database migration.'},502)}
}

export async function POST(request:NextRequest){
  if(!originOK(request))return reply({error:'Invalid request origin.'},403);
  if(!liveConfigured())return reply({error:'Live workspace is not configured.'},503);
  if(process.env.ORBIT_BILLING_ENABLED==='true')return reply({error:'A confirmed subscription is required to create a workspace.'},403);
  try{
    const identity=await liveWorkspace();
    if(!identity)return reply({error:'Sign in required.'},401);
    if(identity.membership)return reply({error:'Workspace already exists.'},409);
    const body=await request.json() as {name?:unknown};
    if(typeof body.name!=='string'||body.name.trim().length<2||body.name.length>100)return reply({error:'Enter a workspace name (2–100 characters).'},400);
    const {data,error}=await identity.client.rpc('create_orbit_workspace',{workspace_name:body.name.trim()});
    if(error)throw error;
    return reply({id:data},201);
  }catch{return reply({error:'Could not create workspace. Check database migration.'},502)}
}

export async function PATCH(request:NextRequest){
  if(!originOK(request))return reply({error:'Invalid request origin.'},403);
  if(process.env.ORBIT_BILLING_ENABLED==='true')return reply({error:'Plan changes require a new confirmed payment.'},403);
  try{
    const identity=await liveWorkspace();
    if(!identity)return reply({error:'Sign in required.'},401);
    if(!identity.membership||identity.membership.role!=='owner')return reply({error:'Workspace owner required.'},403);
    const body=await request.json() as {plan?:unknown};
    if(!['Starter','Pro','Business'].includes(String(body.plan)))return reply({error:'Invalid plan.'},400);
    const {data,error}=await identity.client.from('crm_subscriptions').update({plan:body.plan,updated_at:new Date().toISOString()}).eq('workspace_id',identity.membership.workspace_id).select('plan,status').single();
    if(error)throw error;
    return reply({subscription:data});
  }catch{return reply({error:'Could not update plan.'},502)}
}
