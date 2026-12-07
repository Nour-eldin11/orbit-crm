import {NextResponse} from 'next/server';
import {liveConfigured} from '@/lib/live';
export function GET(){return NextResponse.json({live:liveConfigured()},{headers:{'Cache-Control':'no-store'}})}
