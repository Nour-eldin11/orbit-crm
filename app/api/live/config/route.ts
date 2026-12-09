import {NextResponse} from 'next/server';
import {liveConfigured} from '@/lib/live';
import {billingConfigured} from '@/lib/billing';
export function GET(){return NextResponse.json({live:process.env.ORBIT_LIVE_MODE==='true',billingEnabled:billingConfigured(),url:liveConfigured()?process.env.SUPABASE_URL:null,publishableKey:liveConfigured()?process.env.SUPABASE_PUBLISHABLE_KEY:null},{headers:{'Cache-Control':'no-store'}})}
