import {cp,lstat,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../..',import.meta.url));
const out=join(root,'.netlify-public');
const pages=['about.html','admin.html','agents.html','app.html','index.html','privacy.html','recover.html','usage.html'];
const paths=[...pages,'app.js','style.css','assets','css','js'];
const conf=JSON.parse(await readFile(join(root,'config.json'),'utf8'));
delete conf.coupons;
for(const p of conf.products||[])for(const v of p.variants||[])delete v.costUsd;
const privateField=/^(password|pin(hash)?|.*secret.*|.*token|.*appPassword|recoveryKey|githubKey|adminKey|accessKey|receiptPath|stockAudit)$/i;
function inspect(x){if(x&&typeof x==='object')for(const [name,value] of Object.entries(x)){if(privateField.test(name))throw new Error('Unexpected private configuration field; do not publish');inspect(value);}}
inspect(conf);
for(const path of paths){const item=await lstat(join(root,path));if(item.isSymbolicLink())throw new Error('Unexpected asset symlink');}
await rm(out,{force:true,recursive:true});await mkdir(out);
for(const path of paths)await cp(join(root,path),join(out,path),{recursive:true,dereference:false,filter:async item=>!(await lstat(item)).isSymbolicLink()});
await writeFile(join(out,'config.json'),JSON.stringify(conf,null,2)+'\n');
