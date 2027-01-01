'use strict';
/* v427 Mac 鍵盤：⌘＝Ctrl、⌥＝Alt。各工具的快捷鍵都照 Ctrl／Alt 寫，這裡在最前面把 Mac 的按鍵換好，工具不用各寫一套：
   1. 按著 ⌘ 時讓 e.ctrlKey 也是 true（滑鼠、滾輪、鍵盤都是），單獨按 ⌘ 的 e.key 變成 'Control'（暫時換成移動工具這類）。
   2. ⌥＋字母在 Mac 會變成特殊符號（⌥L＝¬），按 ⌥ 時 e.key 換回原本的字母或數字（只給快捷鍵看，在輸入框裡打字不受影響）。
   3. 按著 ⌘ 時 Mac 不會送出其他鍵的「放開」，放開 ⌘ 時補送，免得像空白鍵這種卡住。
   4. 畫面上的 Ctrl+Alt+Shift 寫成 ⌘⌥⇧（rabyKeyText）。
   測試時設 window.RABY_MAC=true 可以在別的電腦模擬。這個檔要在工具自己的 js 前面載入。 */
(function(){
  const mac=window.RABY_MAC!=null?!!window.RABY_MAC:/Mac|iPhone|iPad/.test(navigator.platform||'')||/Mac OS X/.test(navigator.userAgent);window.rabyIsMac=mac;
  window.rabyKeyText=mac?t=>String(t).replace(/Ctrl\s?[+＋]\s?/g,'⌘').replace(/Alt\s?[+＋]\s?/g,'⌥').replace(/Shift\s?[+＋]\s?/g,'⇧').replace(/\bCtrl\b/g,'⌘').replace(/\bAlt\b/g,'⌥').replace(/\bShift\b/g,'⇧'):t=>t;
  if(!mac)return;
  const set=(e,k,v)=>{try{Object.defineProperty(e,k,{value:v,configurable:true});}catch(x){}};
  const typing=e=>{const t=e.target;return t&&(t.isContentEditable||t.tagName==='TEXTAREA'||t.tagName==='INPUT'&&!/^(range|checkbox|radio|button|color)$/.test(t.type));};
  for(const t of['pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup','click','dblclick','wheel','dragover','drop'])addEventListener(t,e=>{if(e.metaKey&&!e.ctrlKey)set(e,'ctrlKey',true);},{capture:true,passive:true});
  const held=new Map();
  const fix=e=>{if(!e.isTrusted)return;if(e.metaKey&&!e.ctrlKey)set(e,'ctrlKey',true);if(e.key==='Meta')set(e,'key','Control');
    if(e.altKey&&!typing(e)){const c=e.code||'';let m=/^Key([A-Z])$/.exec(c);if(m)set(e,'key',e.shiftKey?m[1]:m[1].toLowerCase());else if((m=/^Digit(\d)$/.exec(c))&&!e.shiftKey)set(e,'key',m[1]);else{const q={BracketLeft:'[',BracketRight:']',Minus:'-',Equal:'=',Comma:',',Period:'.',Slash:'/',Backslash:'\\',Semicolon:';',Quote:"'"}[c];if(q&&!e.shiftKey)set(e,'key',q);}}};
  addEventListener('keydown',e=>{fix(e);if(e.metaKey&&e.code&&!/^Meta/.test(e.code))held.set(e.code,e.key);},true);
  addEventListener('keyup',e=>{fix(e);held.delete(e.code);if(/^Meta/.test(e.code)&&held.size){const L=[...held];held.clear();const t=e.target;setTimeout(()=>L.forEach(([code,key])=>(t&&t.isConnected?t:document.body).dispatchEvent(new KeyboardEvent('keyup',{code,key,bubbles:true}))),0);}},true);
  addEventListener('blur',()=>held.clear());
})();
/* v639 中文輸入法開著時：不在輸入框裡按字母鍵，瀏覽器給的 e.key 是 "Process"，很多工具的快捷鍵（例如向量的 R、O、S，剪輯的 Q、W）就失效。
   這裡在所有工具的程式之前，把 e.key 換回實體按鍵的字母（照 Shift 分大小寫），後面的程式都不用改。在輸入框裡打字不受影響。 */
(function(){const set=(e,k,v)=>{try{Object.defineProperty(e,k,{value:v,configurable:true});}catch(x){}};
  const typing=e=>{const t=e.target;return t&&(t.isContentEditable||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.tagName==='INPUT'&&!/^(range|checkbox|radio|button|color)$/.test(t.type));};
  const P={BracketLeft:'[{',BracketRight:']}',Minus:'-_',Equal:'=+',Comma:',<',Period:'.>',Slash:'/?',Backslash:'\\|',Semicolon:';:',Quote:"'\"",Backquote:'`~',Space:'  '};
  const fix=e=>{if(!e.isTrusted||e.key!=='Process'&&e.key!=='Unidentified'||typing(e))return;const c=e.code||'';let m=/^Key([A-Z])$/.exec(c),v=null;
    if(m)v=e.shiftKey?m[1]:m[1].toLowerCase();else if(m=/^Digit(\d)$/.exec(c))v=e.shiftKey?')!@#$%^&*('[+m[1]]:m[1];else if(P[c])v=P[c][e.shiftKey?1:0];if(v!=null)set(e,'key',v);};
  addEventListener('keydown',fix,true);addEventListener('keyup',fix,true);})();
/* 共用選色面板（可打色碼、品牌色票）：所有載入 nav.js 的工具都會帶上 */
(function(){const s=document.currentScript;if(!s)return;for(const f of['color.js','backup.js','dialogs.js','history.js','rulers.js','topfit.js','svg2pdf.js','zip.js','lut.js','heic.js','vecfile.js','emf.js','imgin.js','tiffsave.js','touch.js','brand.js','fontpick.js']){const c=document.createElement('script');const u=new URL(f,s.src);u.search=new URL(s.src).search;c.src=u.href;document.head.append(c);}})();
/* 所有工具共用的切換選單：新增工具時只要在 APPS 加一行 */
(function(){
  const APPS=[['ps.html','PS','修圖'],['lr.html','LR','調色'],['ai.html','AI','向量'],['pr.html','PR','剪輯'],['ae.html','AE','動態'],['pdf.html','','PDF 編輯'],['word.html','Word','文件'],['excel.html','Excel','試算表'],['ppt.html','PowerPoint','簡報'],['line.html','','LINE 貼圖精靈']];
  window.RABY_APPS=APPS;
  const b=document.querySelector('.brand');if(!b)return;
  let here=location.pathname.split('/').pop()||'index.html';if(!here.includes('.'))here+='.html';
  const wrap=document.createElement('span');wrap.style.cssText='position:relative;display:inline-flex;align-items:center;margin-right:10px;flex:none';
  b.parentNode.insertBefore(wrap,b);wrap.append(b);b.style.marginRight='0';
  const btn=document.createElement('button');btn.id='navBtn';btn.textContent='全部工具 ▾';btn.title='切換到其他工具';btn.style.cssText='margin-left:8px;padding:3px 8px;white-space:nowrap';wrap.append(btn);
  const menu=document.createElement('div');menu.id='navMenu';menu.style.cssText='position:fixed;left:0;top:0;background:#232327;border:1px solid #ffffff22;border-radius:14px;padding:6px;display:none;z-index:10000;min-width:190px;box-shadow:0 10px 30px rgba(0,0,0,.6)';
  /* 圖示檔在 shared/icons/，跟首頁、分頁小圖示同一個 */
  const row=(href,tag,name)=>{const a=document.createElement('a');a.href=href;const on=href===here;a.style.cssText='display:flex;gap:10px;align-items:center;padding:7px 10px;border-radius:7px;text-decoration:none;color:#e6e7ea;white-space:nowrap'+(on?';background:#ffffff14':'');
    const i=document.createElement(href[0]==='#'?'span':'img');if(i.src!=null){i.src='shared/icons/'+(href==='index.html'?'suite':href.replace('.html',''))+'.svg?v=461';i.alt='';}i.style.cssText='width:22px;height:22px;flex:none';
    const n=document.createElement('span');n.textContent=name;a.append(i,n);if(tag&&tag!==name){const t=document.createElement('small');t.textContent=tag;t.style.cssText='margin-left:auto;padding-left:18px;color:#7d7d88';a.append(t);}a.onmouseenter=()=>a.style.background='#ffffff14';a.onmouseleave=()=>a.style.background=on?'#ffffff14':'';return a;};
  APPS.forEach(a=>menu.append(row(...a)));const hr=document.createElement('div');hr.style.cssText='height:1px;background:#ffffff14;margin:6px 4px';const bk=row('#backup','','備份與搬家');bk.onclick=e=>{e.preventDefault();menu.style.display='none';if(window.rabyBackup)window.rabyBackup.openUI();};const br=row('#brand','','品牌設定');br.onclick=e=>{e.preventDefault();menu.style.display='none';if(window.rabyBrand)rabyBrand.openUI();};menu.append(hr,row('index.html','','首頁'),br,bk);document.body.append(menu);/* 放在 body 最外層、固定位置：不會被工具列、面板蓋住 */
  btn.onclick=e=>{e.stopPropagation();if(window.__sendMenu)window.__sendMenu.style.display='none';if(menu.style.display!=='none'){menu.style.display='none';return;}const r=btn.getBoundingClientRect();menu.style.left=Math.max(6,r.left-40)+'px';menu.style.top=(r.bottom+6)+'px';menu.style.display='block';};
  document.addEventListener('click',()=>{menu.style.display='none';});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.style.display='none';if(window.__sendMenu)window.__sendMenu.style.display='none';}});
  /* ---- 工具之間互傳檔案：來源工具定義 RABY_EXPORT，目的工具定義 RABY_IMPORT ---- */
  const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('raby-handoff',1);r.onupgradeneeded=()=>r.result.createObjectStore('box');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const put=async v=>{const d=await idb();return new Promise((res,rej)=>{const t=d.transaction('box','readwrite');t.objectStore('box').put(v,'item');t.oncomplete=res;t.onerror=()=>rej(t.error);});};
  const take=async()=>{const d=await idb();return new Promise(res=>{const t=d.transaction('box','readwrite'),st=t.objectStore('box'),g=st.get('item');g.onsuccess=()=>{const v=g.result;if(v&&v.target===here&&Date.now()-v.ts<600000){st.delete('item');res(v);}else res(null);};g.onerror=()=>res(null);});};
  /* v411：直接把檔案（加上說明 meta）送到另一個工具的新分頁，給「在 AI 中編輯」這種來回編輯用 */
  window.rabyHandoff={send:async(href,blob,name,meta)=>{const w=window.open('about:blank','_blank');try{await put({target:href,blob:await blob,name,meta:meta||null,ts:Date.now()});if(w)w.location.href=href;else location.href=href;return true;}catch(e){if(w)w.close();throw e;}}};
  const ACCEPT={'ps.html':['image'],'lr.html':['image'],'ai.html':['image','pdf'],'ae.html':['image'],'pr.html':['image','video','audio'],'pdf.html':['image','pdf','office'],'word.html':['image'],'excel.html':[],'ppt.html':['image'],'line.html':['image']};const OFF=t=>/officedocument/.test(t);
  const say=m=>{if(typeof window.toast==='function')window.toast(m);};
  window.addEventListener('load',async()=>{
    if(typeof window.RABY_EXPORT==='function'){
      const sb=document.createElement('button');sb.id='sendBtn';sb.textContent='送到 ▾';sb.title='把目前的成品直接送到另一個工具繼續做';sb.style.cssText='margin-left:6px;padding:3px 8px;white-space:nowrap';wrap.append(sb);
      const sm=document.createElement('div');sm.id='sendMenu';sm.style.cssText=menu.style.cssText+';left:auto;right:0';window.__sendMenu=sm;
      APPS.filter(a=>a[0]!==here&&ACCEPT[a[0]].length).forEach(([href,tag,name])=>{const a=row(href,tag,name);a.onclick=async e=>{e.preventDefault();sm.style.display='none';const w=window.open('about:blank','_blank');
          try{const r=await window.RABY_EXPORT(href);if(!r||!r.blob){if(w)w.close();return;}const kind=r.blob.type==='application/pdf'?'pdf':OFF(r.blob.type)?'office':r.blob.type.split('/')[0];
            if(!ACCEPT[href].includes(kind)){if(w)w.close();return say('「'+name+'」收不了這種檔案');}
            await put({target:href,blob:r.blob,name:r.name,meta:r.meta||null,ts:Date.now()});if(w)w.location.href=href;else location.href=href;}
          catch(err){if(w)w.close();say('沒有送成功：'+err.message);}};sm.append(a);});
      document.body.append(sm);sb.onclick=e=>{e.stopPropagation();menu.style.display='none';if(sm.style.display!=='none'){sm.style.display='none';return;}const r=sb.getBoundingClientRect();sm.style.right='auto';sm.style.left=Math.max(6,r.left)+'px';sm.style.top=(r.bottom+6)+'px';sm.style.display='block';};document.addEventListener('click',()=>{sm.style.display='none';});}
    try{const it=await take();if(it&&typeof window.RABY_IMPORT==='function'){await window.RABY_IMPORT(new File([it.blob],it.name||'檔案',{type:it.blob.type}),it.meta||null);say('已收到從其他工具送來的檔案');}}catch(e){}
  });
})();

/* ---- 快捷鍵共用：開著中文輸入法時 e.key 會變成 Process，字母鍵就失效；改用實體按鍵代碼補回來 ---- */
window.rabyKey=function(e){const k=e.key;if(k&&k.length===1&&/[\x21-\x7e]/.test(k))return k.toLowerCase();const c=e.code||'';let m=/^Key([A-Z])$/.exec(c);if(m)return m[1].toLowerCase();m=/^Digit(\d)$/.exec(c);if(m)return m[1];return({BracketLeft:'[',BracketRight:']',Backslash:'\\',Minus:'-',Equal:'=',Comma:',',Period:'.',Slash:'/',NumpadAdd:'+',NumpadSubtract:'-'})[c]||(k||'').toLowerCase();};
/* 用滑鼠點完按鈕後把焦點放掉，不然接著按空白鍵會變成又按一次那顆按鈕 */
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('button');if(b&&e.detail>0)setTimeout(()=>{try{b.blur();}catch(x){}},0);},true);
/* 每個工具可以定義 window.RABY_KEYS=[[按鍵,說明],...]，按 ? 或 F1 或右上角「快捷鍵」就會顯示 */
(function(){try{if(localStorage.getItem('raby-showkeys')==='1')document.documentElement.classList.add('showKeysPending');}catch(e){}addEventListener('DOMContentLoaded',()=>{if(document.documentElement.classList.contains('showKeysPending'))document.body.classList.add('showKeys');});function show(){const L=window.RABY_KEYS;if(!L||!L.length)return;let d=document.getElementById('rabyKeysDlg');if(!d){d=document.createElement('dialog');d.id='rabyKeysDlg';d.style.cssText='max-width:560px;width:92vw;max-height:86vh;overflow:auto';d.addEventListener('click',ev=>{if(ev.target===d)d.close();});document.body.append(d);}
  d.textContent='';const h=document.createElement('h3');h.textContent='快捷鍵';h.style.margin='0 0 10px';const g=document.createElement('div');g.style.cssText='display:grid;grid-template-columns:auto 1fr;gap:6px 14px;line-height:1.5';L.forEach(([k,t])=>{const a=document.createElement('b');a.textContent=rabyKeyText(k);a.style.cssText='color:var(--acc,#ffd36b);white-space:nowrap';const b=document.createElement('span');b.textContent=rabyKeyText(t);g.append(a,b);});
  const n=document.createElement('p');n.textContent='開著中文輸入法也可以用。在輸入框裡打字時，快捷鍵不會動作。';n.style.cssText='color:#9a9ca8;font-size:12px;margin:10px 0 0';const f=document.createElement('button');f.textContent='知道了';f.style.cssText='margin-top:12px;padding:6px 16px';f.onclick=()=>d.close();const lb=document.createElement('label');lb.style.cssText='display:flex;gap:8px;align-items:center;margin-top:12px;color:#c8c8d0;cursor:pointer';const cb=document.createElement('input');cb.type='checkbox';cb.checked=document.body.classList.contains('showKeys');cb.onchange=()=>{document.body.classList.toggle('showKeys',cb.checked);try{localStorage.setItem('raby-showkeys',cb.checked?'1':'0');}catch(e){}};lb.append(cb,'在按鈕上顯示快捷鍵（學快捷鍵時打開，熟了關掉比較清爽）');d.append(h,g,n,lb,f);if(!d.open)d.showModal();}
  window.rabyShowKeys=show;
  document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||''))return;if(e.key==='F1'||(e.key==='?')||(e.code==='Slash'&&e.shiftKey)){if(window.RABY_KEYS){e.preventDefault();show();}}});
  addEventListener('load',()=>{if(!window.RABY_KEYS||document.getElementById('rabyKeysBtn')||document.getElementById('bHelp'))return;const nb=document.getElementById('navBtn');if(!nb)return;const b=document.createElement('button');b.id='rabyKeysBtn';b.textContent='快捷鍵';b.title='看這個工具有哪些快捷鍵（也可以按 ?）';b.style.cssText='margin-left:6px;padding:3px 8px;white-space:nowrap';b.onclick=show;nb.after(b);});
})();

/* ---- 按鈕上直接寫出快捷鍵，並讓還沒有快捷鍵的按鈕也能用鍵盤按 ----
   各工具定義 window.RABY_BTNKEYS=[[按鈕選擇器,'顯示的按鍵',可選的組合鍵],...]
   有第三個參數的會由這裡負責按下按鈕；沒有的只是把工具自己已經支援的快捷鍵標出來 */
(function(){
  const st=document.createElement('style');st.textContent='.kk{font-size:10px;line-height:1;opacity:.72;margin-left:6px;padding:2px 4px;border:1px solid currentColor;border-radius:4px;font-weight:400;font-style:normal;white-space:nowrap;vertical-align:middle}';document.head.append(st);
  const vis=e=>e&&e.offsetParent!==null&&!e.disabled;
  function annotate(){(window.RABY_BTNKEYS||[]).forEach(([sel,label])=>{document.querySelectorAll(sel).forEach(b=>{if(b.dataset.kk)return;b.dataset.kk='1';const t=(b.textContent||'').trim(),orig=b.title||'';
    if(b.tagName==='BUTTON'&&t){const k=document.createElement('span');k.className='kk';k.textContent=rabyKeyText(label);b.append(k);}
    const pure=/^[A-Za-z0-9+\-\\\[\]\/ ,.]+$/.test(orig);b.title=(orig&&!pure?orig+'（'+label+'）':((t||orig)+'（'+label+'）'));});});}
  addEventListener('load',()=>setTimeout(annotate,0));
  window.rabyAnnotateKeys=annotate;
  document.addEventListener('keydown',e=>{
    const ae=document.activeElement,typing=ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox';if(typing||e.repeat||e.isComposing)return;
    if(document.querySelector('dialog[open]'))return;const L=window.RABY_BTNKEYS;if(!L)return;
    const k=rabyKey(e),mod=e.ctrlKey||e.metaKey,combo=(mod?'ctrl+':'')+(e.altKey?'alt+':'')+(e.shiftKey&&k.length&&!(k==='?')?'shift+':'')+k;
    if(!mod&&!e.altKey&&k==='/'&&!e.shiftKey){const i=document.getElementById('aiCmd');if(i&&vis(i)){e.preventDefault();i.focus();i.select&&i.select();return;}}
    for(const [sel,label,cb] of L){if(!cb||cb!==combo)continue;const b=document.querySelector(sel);if(vis(b)||(b&&!b.disabled&&window.RABY_KEYHID)){e.preventDefault();b.click();return;}}
  });
})();

/* v39：面板裡的數字欄改完（Enter 或離開）就把焦點還給畫面，不然接著按 T、V 這些快捷鍵會打進欄位裡（看起來像快捷鍵壞掉） */
(function(){let ak=0;/* 用 ↑↓ 一格一格調的時候不能放掉焦點，不然第二下就變成移動圖層（v588） */
  document.addEventListener('change',e=>{const t=e.target;if(t&&t.tagName==='INPUT'&&(t.type==='number'||t.type==='range')&&performance.now()-ak>120)setTimeout(()=>{if(document.activeElement===t)t.blur();},0);},true);
  document.addEventListener('keydown',e=>{const t=e.target;if(!t||t.tagName!=='INPUT'||t.type!=='number'&&t.type!=='range')return;if(/^(Arrow|Page)(Up|Down|Left|Right)$/.test(e.key))ak=performance.now();
    if(e.key!=='Enter'||e.isComposing||t.type!=='number')return;t.blur();/* 對話框裡打完數字按 Enter＝按那顆主要按鈕（v588） */const d=t.closest('dialog[open]');if(!d||e.ctrlKey||e.metaKey||e.altKey)return;setTimeout(()=>{if(e.defaultPrevented||!d.open)return;const L=[...d.querySelectorAll('button.pri')].filter(b=>b.offsetParent&&!b.disabled);if(L.length===1&&t.checkValidity())L[0].click();else if(!t.checkValidity()){t.focus();t.select();t.reportValidity();}},0);},true);
  /* 面板會在改完數字後重畫，欄位換成新的：↑↓ 和 Tab 之後把焦點放回同一格（或下一格） */
  document.addEventListener('keydown',e=>{const t=e.target;if(!t||t.tagName!=='INPUT'||t.type!=='number'||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;const up=/^Arrow(Up|Down)$/.test(e.key);if(!up&&e.key!=='Tab')return;
    let r=t.parentElement;while(r&&!r.id)r=r.parentElement;if(!r)return;const id=r.id,L=()=>{const q=document.getElementById(id);return q?[...q.querySelectorAll('input[type=number]')].filter(x=>x.offsetParent&&!x.disabled):[];},A=L(),i=A.indexOf(t),n=A.length;if(i<0)return;const j=up?i:i+(e.shiftKey?-1:1);
    const back=()=>{const ae=document.activeElement;if(t.isConnected||ae&&ae!==document.body)return;const B=L();if(B.length!==n||!B[j])return;B[j].focus();B[j].select();};setTimeout(back,0);setTimeout(back,40);},true);
  /* 點一下數字欄＝整個選起來，直接打新的（v588）；已經在裡面再點＝放游標 */let nf=null;
  document.addEventListener('pointerdown',e=>{const t=e.target;nf=t&&t.tagName==='INPUT'&&t.type==='number'&&document.activeElement!==t?[t,e.clientX]:null;},true);
  document.addEventListener('click',e=>{if(nf&&nf[0]===e.target&&Math.abs(nf[1]-e.clientX)<4&&document.activeElement===nf[0])nf[0].select();nf=null;},true);})();

/* 開場畫面：按 Esc 就關掉；直接按工具的快捷鍵（L、P、T…）也先關掉，不然工具換了卻被開場畫面擋住，畫不到東西 */
document.addEventListener('keydown',e=>{const w=document.getElementById('welcome'),x=document.getElementById('wClose')||document.getElementById('wBlank');if(!w||!x||w.style.display==='none'||!w.offsetParent||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return;
  if(/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||'')&&!(e.key==='Escape'&&w.contains(document.activeElement)))return;if(e.key==='Escape'||/^[a-z]$/i.test(e.key)){x.click();if(e.key==='Escape')e.stopPropagation();}},true);

/* v588：展開右邊面板的一段，內容掉在看不到的地方時自動捲上來 */
document.addEventListener('click',e=>{const h=e.target&&e.target.closest&&e.target.closest('h4');if(!h)return;let b=h.parentElement;while(b&&b!==document.body&&!(/auto|scroll/.test(getComputedStyle(b).overflowY)&&b.clientHeight>60))b=b.parentElement;if(!b||b===document.body)return;
  const t=h.textContent,H0=b.scrollHeight;setTimeout(()=>{if(!b.isConnected||b.scrollHeight<=H0+4)return;/* 收起來的不捲 */const L=[...b.querySelectorAll('h4')].filter(x=>x.offsetParent).sort((p,q)=>p.getBoundingClientRect().top-q.getBoundingClientRect().top),i=h.isConnected?L.indexOf(h):L.findIndex(x=>x.textContent===t);if(i<0)return;const r=b.getBoundingClientRect(),top=L[i].getBoundingClientRect().top-r.top,end=L[i+1]&&!L[i].classList.contains('cmpMore')?L[i+1].getBoundingClientRect().top-r.top:b.scrollHeight-b.scrollTop,d=Math.min(end-b.clientHeight,top-4);if(d>4)b.scrollTop+=d;},30);},true);
