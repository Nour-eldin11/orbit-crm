import {NextRequest,NextResponse} from 'next/server';
import {sessionCookie,validSession} from './lib/admin-session';
import {createServerClient} from '@supabase/ssr';

export async function middleware(request:NextRequest){
  if(process.env.ORBIT_LIVE_MODE==='true'){
    if(!process.env.SUPABASE_URL||!process.env.SUPABASE_PUBLISHABLE_KEY)
      return NextResponse.json({error:'Authentication is temporarily unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});
    let response=NextResponse.next({request});
    const client=createServerClient(process.env.SUPABASE_URL,process.env.SUPABASE_PUBLISHABLE_KEY,{cookies:{
      getAll:()=>request.cookies.getAll(),
      setAll(items){items.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});items.forEach(({name,value,options})=>response.cookies.set(name,value,options))},
    }});
    const {data:{user}}=await client.auth.getUser();
    if(!user)return NextResponse.redirect(new URL('/login/',request.url));
    const section=request.nextUrl.pathname.split('/')[1];
    if(section!=='workspace'&&section!=='portal'){
      const tab:Record<string,string>={dashboard:'Overview',customers:'Customers',deals:'Deals',tasks:'Tasks',reports:'Reports',calendar:'Calendar',settings:'Settings'};
      const destination=new URL('/workspace/',request.url);
      destination.searchParams.set('view',tab[section]||'Overview');
      const redirect=NextResponse.redirect(destination);
      response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));
      return redirect;
    }
    response.headers.set('Cache-Control','private, no-store');
    return response;
  }
  const authenticated=await validSession(request.cookies.get(sessionCookie)?.value,process.env.ORBIT_SESSION_SECRET);
  if(!authenticated){
    const url=new URL('/login/',request.url);
    return NextResponse.redirect(url);
  }
  const response=NextResponse.next();
  response.headers.set('Cache-Control','private, no-store');
  return response;
}

export const config={matcher:['/dashboard/:path*','/customers/:path*','/deals/:path*','/tasks/:path*','/settings/:path*','/reports/:path*','/calendar/:path*','/workspace/:path*','/portal/:path*']};
