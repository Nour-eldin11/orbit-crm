import {NextResponse} from 'next/server';
import {liveConfigured} from '@/lib/live';
export function GET(){return NextResponse.json({live:liveConfigured(),billingEnabled:process.env.ORBIT_BILLING_ENABLED==='true',url:liveConfigured()?process.env.SUPABASE_URL:null,publishableKey:liveConfigured()?process.env.SUPABASE_PUBLISHABLE_KEY:null},{headers:{'Cache-Control':'no-store'}})}
