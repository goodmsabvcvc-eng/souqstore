import {currentNetlifyContext} from '../deploy/netlify/bridge.mjs';
export async function waitUntil(promise){
  const context=currentNetlifyContext();
  if(context)return context.waitUntil(promise);
  const vercel=await import('@vercel/functions');
  return vercel.waitUntil(promise);
}
