(function(){
  const text=(ar,en)=>window.souqIsEnglish?en:ar;
  function phone(raw){
    const compact=String(raw??'').replace(/[٠-٩]/g,x=>String(x.charCodeAt(0)-1632)).replace(/[۰-۹]/g,x=>String(x.charCodeAt(0)-1776)).replace(/[\s().-]/g,'');
    return /^\+?[0-9]{7,15}$/.test(compact)?compact:'';
  }
  function store(s){return [...(s.support?[{label:text('الدعم الفني','Technical support'),phone:s.support}]:[]),...(Array.isArray(s.contacts)?s.contacts:[])];}
  function render(root,rows){
    if(!root)return;
    root.replaceChildren();
    const valid=(Array.isArray(rows)?rows:[]).map(row=>({label:row?.label,phone:phone(row?.phone)})).filter(row=>row.label&&row.phone);
    root.hidden=!valid.length;if(!valid.length)return;
    const title=document.createElement('h2');title.textContent=text('تواصل معنا','Contact us');root.append(title);
    for(const row of valid){const link=document.createElement('a'),label=document.createElement('span'),number=document.createElement('bdi');link.href='tel:'+row.phone;label.textContent=row.label;number.textContent=row.phone;number.dir='ltr';link.append(label,number);root.append(link);}
  }
  window.souqContacts={phone,store,render};
})();
