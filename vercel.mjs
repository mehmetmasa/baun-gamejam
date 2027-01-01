// The public site and /api share a browser origin. Only the API host runs Node,
// SQLite, scheduled tasks and ClamAV. No database or credentials in dist/.
const target = new URL(process.env.JAM_API_ORIGIN || 'about:blank')
if (target.protocol !== 'https:' || target.username || target.password ||
    target.pathname !== '/' || target.search || target.hash ||
    [process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL].includes(target.host)) {
  throw new Error('JAM_API_ORIGIN için ayrı bir HTTPS API adresi girin. Örnek: https://api.example.org')
}
const documentHeaders=[
  {key:'Content-Security-Policy',value:"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"},
  {key:'Referrer-Policy',value:'no-referrer'},
  {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'Strict-Transport-Security',value:'max-age=31536000'}
]
export const config={
  framework:null,
  buildCommand:'npm run build',
  outputDirectory:'dist',
  rewrites:[{source:'/api/:path*',destination:target.origin+'/api/:path*'}],
  headers:['/','/index.html'].map(source=>({source,headers:documentHeaders}))
}
