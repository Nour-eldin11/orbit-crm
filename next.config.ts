import type { NextConfig } from 'next';
const securityHeaders = [
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'X-Frame-Options',value:'DENY'},
  {key:'Referrer-Policy',value:'same-origin'},
  {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  {key:'Strict-Transport-Security',value:'max-age=31536000'},
  // Allow the app's existing scripts and third-party checkout while blocking
  // framing, injected base tags and browser plug-ins.
  {key:'Content-Security-Policy',value:"frame-ancestors 'none'; base-uri 'self'; object-src 'none'"},
];
const config: NextConfig = {
  trailingSlash:true,
  images:{unoptimized:true},
  async headers(){return [{source:'/:path*',headers:securityHeaders}]},
};
export default config;
