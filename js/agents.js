(function(){
  const el=id=>document.getElementById(id),root=el('agentsDir'),search=el('agentSearch'),count=el('agentsCount'),t=(ar,en)=>window.souqIsEnglish?en:ar;
  const icon=()=>{const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('fill','none');n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.7');n.setAttribute('stroke-linecap','round');n.setAttribute('stroke-linejoin','round');n.setAttribute('aria-hidden','true');const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m-7 8v-1a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v1');n.append(p);return n;};
  function node(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text)x.textContent=text;return x;}
  function notice(title,body){const n=node('div','agent-notice');n.append(icon(),node('strong','',title),node('p','',body));return n;}
  const comparable=s=>s.toLowerCase().normalize('NFKC').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[\u064B-\u065F\u0640]/g,'').replace(/[أإآ]/g,'ا').trim();
  el('agentsKicker').textContent=t('دليل المتجر','Store directory');el('agentsTitle').textContent=t('وكلاءنا','Our agents');el('agentsIntro').textContent=t('اعثر على الوكيل ووسيلة التواصل في مكان واحد.','Find an agent and their contact information.');el('agentsListTitle').textContent=t('قائمة الوكلاء','Agent directory');el('agentsSearchLabel').textContent=t('ابحث باسم الوكيل أو رقم الهاتف','Search by name or phone');root.textContent=t('جارٍ تحميل الوكلاء…','Loading agents…');
  let rows=[];
  function render(){
    const q=comparable(search.value), phoneQuery=q.replace(/[+\s().-]/g,'');
    const list=rows.filter(row=>comparable(row.name).includes(q)||(phoneQuery&&row.phone.includes(phoneQuery)));root.replaceChildren();count.hidden=!rows.length;count.textContent=t(`${list.length} من ${rows.length} وكلاء`,`${list.length} of ${rows.length} agents`);
    if(!list.length){root.append(rows.length?notice(t('لا توجد نتائج','No results'),t('جرّب اسمًا أو رقم هاتف آخر.','Try another name or phone number.')):notice(t('لا توجد أسماء منشورة بعد','No agents listed yet'),t('ستظهر بيانات التواصل هنا عند نشرها.','Contact information will appear here when it is published.')));return;}
    for(const row of list){const card=node('article','agent-card'),avatar=node('span','agent-avatar'),info=node('div','agent-info');avatar.append(icon());info.append(node('h3','',row.name));card.append(avatar,info);
      if(row.phone){const bdi=node('bdi','agent-number',row.phone);bdi.dir='ltr';info.append(bdi);const chat=window.souqContacts.whatsapp(row.phone),action=chat?t('واتساب','WhatsApp'):t('اتصال','Call'),a=node('a','agent-call',action);a.href=chat||'tel:'+row.phone;if(chat){a.target='_blank';a.rel='noopener noreferrer';}a.setAttribute('aria-label',action+' · '+row.name);card.append(a);}
      else info.append(node('p','agent-number',t('لا يوجد رقم منشور','No number listed')));
      root.append(card);
    }
  }
  search.addEventListener('input',render);
  fetch('/api/wallet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'agents_public'})}).then(async response=>{
    if(response.status===404){location.replace('index.html');return;}
    if(!response.ok)throw Error();const result=await response.json();if(!result.ok||!Array.isArray(result.agents))throw Error();
    rows=result.agents.filter(row=>typeof row?.name==='string'&&row.name.trim()).map(row=>({name:row.name.trim(),phone:window.souqContacts.phone(row.phone)}));search.disabled=!rows.length;render();
  }).catch(()=>{root.replaceChildren(notice(t('تعذّر تحميل الوكلاء','Could not load agents'),t('حدّث الصفحة وحاول مرة أخرى.','Refresh the page to try again.')));}).finally(()=>root.setAttribute('aria-busy','false'));
})();
