(() => {
  const $=id=>document.getElementById(id),params=new URLSearchParams(location.hash.slice(1)),verify=params.has('verify'),token=params.get(verify?'verify':'reset'),form=$('recoveryAction'),msg=$('recoveryResult'),box=$('recoveryNewPassword'),pass=$('recoveryPassword'),repeat=$('recoveryRepeat'),button=$('recoverySubmit');
  history.replaceState(null,'',location.pathname);
  const invalid='الرابط غير صالح، استُعمل من قبل أو انتهت مدته. اطلب رابطاً جديداً.';
  if(!token||!/^[A-Za-z0-9_-]{43}$/.test(token)){msg.textContent=invalid;return;}
  $('recoveryHeading').textContent=verify?'تأكيد بريد الاسترداد':'تعيين كلمة مرور جديدة';
  button.textContent=verify?'تأكيد البريد':'حفظ كلمة المرور';box.hidden=verify;pass.required=repeat.required=!verify;form.hidden=false;
  const valid=p=>p===p.trim()&&Array.from(p).length>=8&&Array.from(p).length<=40&&/\p{L}/u.test(p)&&/\p{Nd}/u.test(p)&&!/[\p{Cc}\p{Cf}]/u.test(p);
  const rule='٨ إلى ٤٠ خانة، بينها حرف ورقم على الأقل.';
  pass.addEventListener('input',()=>{const p=pass.value,score=!p?0:!valid(p)?1:Array.from(p).length>=12&&new Set(Array.from(p.toLowerCase())).size>=7?3:2,label=['','ضعيفة','متوسطة','قوية'][score];$('resetMeter').dataset.score=score;$('recoveryStrength').textContent=label?label+' · '+rule:rule;});
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(button.disabled)return;
    if(!verify&&!valid(pass.value)){msg.textContent=rule;pass.focus();return;}
    if(!verify&&pass.value!==repeat.value){msg.textContent='كلمتا المرور غير متطابقتين.';repeat.focus();return;}
    button.disabled=true;
    try{
      const r=await fetch('/api/wallet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:verify?'recovery_verify_confirm':'recovery_reset_confirm',token,...(verify?{}:{newPassword:pass.value})})}),out=await r.json();
      if(!out.ok){msg.textContent=out.error==='password_rules'?rule:out.error==='link'?invalid:'تعذّر إكمال الطلب. حاول مرة أخرى.';return;}
      pass.value=repeat.value='';form.hidden=true;
      msg.textContent=verify?'تم تأكيد بريد الاسترداد.':'تم حفظ كلمة المرور الجديدة. سجل الدخول بها.';
    }catch{msg.textContent='تعذّر الاتصال. حاول مرة أخرى.';}finally{button.disabled=false;}
  });
})();
