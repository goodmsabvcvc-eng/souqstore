(function(){
  const labels=Object.freeze({home:'الرئيسية',account:'حسابي',about:'عن المتجر',usage:'طريقة استخدام الموقع',agents:'وكلاءنا',app:'تحميل التطبيق',games:'ألعابنا'});
  const defaults=Object.keys(labels);
  const unique=items=>Array.isArray(items)?[...new Set(items.filter(x=>typeof x==='string'&&Object.hasOwn(labels,x)))]:[];
  function normalize(settings){
    const listed=unique(settings?.order);
    return {order:[...listed,...defaults.filter(x=>!listed.includes(x))],hidden:unique(settings?.hidden)};
  }
  function apply(list,settings,hideDirectory=false){
    if(!list)return;
    const {order,hidden}=normalize(settings);
    for(const key of order){
      const item=list.querySelector('[data-menu-item="'+key+'"]'),sub=list.querySelector('[data-menu-sub="'+key+'"]');
      if(!item)continue;
      item.hidden=hidden.includes(key)||(hideDirectory&&key==='agents');list.append(item);
      if(sub){
        if(item.hidden){sub.hidden=true;item.classList.remove('open');item.setAttribute('aria-expanded','false');}
        list.append(sub);
      }
    }
  }
  window.souqSideMenu=Object.assign(apply,{labels,normalize});
})();
