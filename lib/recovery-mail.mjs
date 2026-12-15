import nodemailer from 'nodemailer';
import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {currentNetlifyContext} from '../deploy/netlify/bridge.mjs';
const origin=()=>{
  if(!currentNetlifyContext())return 'https://souqstore.vercel.app';
  try{
    const value=new URL(process.env.STORE_CANONICAL_ORIGIN);
    return value.protocol==='https:'&&!value.username&&!value.password&&value.pathname==='/'&&!value.search&&!value.hash?value.origin:'';
  }catch{return '';}
};
export const emailAddress=s=>typeof s==='string'&&s.length<=120&&/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(s)?s.toLowerCase():'';
export const newOpaque=()=>randomBytes(32).toString('base64url');
export const secretHash=value=>createHash('sha256').update(value).digest('hex');
const secretKey=()=>{const s=process.env.RECOVERY_MAIL_KEY;if(!s||!/^[a-f0-9]{64}$/i.test(s))throw new Error('mail unavailable');return Buffer.from(s,'hex');};
export const mailAvailable=()=>{try{secretKey();return Boolean(origin());}catch{return false;}};
export const secretIndex=value=>createHmac('sha256',secretKey()).update(value).digest('hex');
export function seal(value,sender){const iv=randomBytes(12),enc=createCipheriv('aes-256-gcm',secretKey(),iv);enc.setAAD(Buffer.from(sender));return [iv,enc.update(value,'utf8'),enc.final(),enc.getAuthTag()].filter(x=>x.length).map(x=>x.toString('base64url')).join('.');}
function unseal(value,sender){const [iv,box,tag]=value.split('.').map(x=>Buffer.from(x,'base64url'));const dec=createDecipheriv('aes-256-gcm',secretKey(),iv);dec.setAAD(Buffer.from(sender));dec.setAuthTag(tag);return Buffer.concat([dec.update(box),dec.final()]).toString('utf8');}
export function equalHash(a,b){return typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
export function mailRate(data,key,windowMs,limit,now=Date.now()){
  const list=(data.recoveryRate||[]).filter(x=>x.until>now),tag=secretIndex(key);let row=list.find(x=>x.tag===tag);
  if(row?.count>=limit)return false;
  if(!row){if(list.length>=4000)return false;list.push(row={tag,count:0,until:now+windowMs});}
  row.count++;data.recoveryRate=list;return true;
}
const subjects={activate:'تأكيد بريد المتجر',verify:'تأكيد بريد الاسترداد',reset:'إعادة تعيين كلمة المرور'};
export async function sendRecovery(mail,to,kind,ticket){
  const transport=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:mail.sender,pass:unseal(mail.key,mail.sender)},connectionTimeout:5000,greetingTimeout:5000,socketTimeout:7500,disableFileAccess:true,disableUrlAccess:true});
  const subject=subjects[kind];
  const message=kind==='activate'?'رمز تفعيل البريد في لوحة المتجر: '+ticket+'\nصالح لمدة ١٠ دقائق.':subject+' لمتجر أولاد فوزي استور.\n'+origin()+'/recover.html#'+kind+'='+ticket+'\nالرابط صالح لمدة ٢٠ دقيقة ولمرة واحدة. إذا لم تطلبه، تجاهل هذه الرسالة.';
  await transport.sendMail({from:{name:mail.name,address:mail.sender},to,subject,text:message});
}
