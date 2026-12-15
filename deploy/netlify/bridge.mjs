import {AsyncLocalStorage} from 'node:async_hooks';
import {isIP} from 'node:net';
const execution=new AsyncLocalStorage();
export const currentNetlifyContext=()=>execution.getStore();
export const waitUntil=promise=>execution.getStore().waitUntil(promise);
export function netlifyBridge(handler, {required=[]}={}){
  return (request,context)=>execution.run(context,async()=>{
    if(required.some(name=>!process.env[name]))return Response.json({ok:false,error:'service_not_configured'},{status:503,headers:{'Cache-Control':'no-store'}});
    const headers=Object.fromEntries(request.headers);
    headers['x-vercel-forwarded-for']=isIP(context.ip||'')?context.ip:'unknown';
    const body=request.body?await request.text():undefined;
    const out=new Headers({'Cache-Control':'no-store, must-revalidate'});
    let status=200,payload;
    const res={
      setHeader(name,value){out.set(name,value);return this;},
      status(code){status=code;return this;},
      json(data){out.set('Content-Type','application/json; charset=utf-8');payload=JSON.stringify(data);return this;},
      send(data){payload=data;return this;},
    };
    await handler({method:request.method,headers,body,query:Object.fromEntries(new URL(request.url).searchParams)},res);
    return new Response(payload,{status,headers:out});
  });
}
