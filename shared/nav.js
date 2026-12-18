'use strict';
/* 所有工具共用的切換選單：新增工具時只要在 APPS 加一行 */
(function(){
  const APPS=[['ps.html','PS','修圖與廣告圖','#ff4d8d'],['lr.html','LR','照片調色','#31a8ff'],['ai.html','AI','向量圖示與 Logo','#ff9a3d'],['pr.html','PR','影片剪輯','#9b6bff'],['ae.html','AE','動態圖像','#d291ff'],['pdf.html','PDF','PDF 整理','#2fbf8f']];
  window.RABY_APPS=APPS;
  const b=document.querySelector('.brand');if(!b)return;
  const here=location.pathname.split('/').pop()||'index.html';
  const wrap=document.createElement('span');wrap.style.cssText='position:relative;display:inline-flex;align-items:center;margin-right:10px;flex:none';
  b.parentNode.insertBefore(wrap,b);wrap.append(b);b.style.marginRight='0';
  const btn=document.createElement('button');btn.id='navBtn';btn.textContent='全部工具 ▾';btn.title='切換到其他工具';btn.style.cssText='margin-left:8px;padding:3px 8px;white-space:nowrap';wrap.append(btn);
  const menu=document.createElement('div');menu.id='navMenu';menu.style.cssText='position:absolute;left:0;top:calc(100% + 8px);background:#26272d;border:1px solid #3b3d47;border-radius:10px;padding:6px;display:none;z-index:300;min-width:230px;box-shadow:0 10px 30px rgba(0,0,0,.6)';
  const row=(href,tag,name,c)=>{const a=document.createElement('a');a.href=href;const on=href===here;a.style.cssText='display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:7px;text-decoration:none;color:#e6e7ea;white-space:nowrap'+(on?';background:#2f3038':'');
    const t=document.createElement('b');t.textContent=tag;t.style.cssText='width:36px;color:'+c;const n=document.createElement('span');n.textContent=name+(on?'（目前）':'');a.append(t,n);a.onmouseenter=()=>a.style.background='#2f3038';a.onmouseleave=()=>a.style.background=on?'#2f3038':'';return a;};
  APPS.forEach(a=>menu.append(row(...a)));const hr=document.createElement('div');hr.style.cssText='height:1px;background:#3b3d47;margin:6px 4px';menu.append(hr,row('index.html','首頁','回到套件首頁','#9a9ca6'));wrap.append(menu);
  btn.onclick=e=>{e.stopPropagation();menu.style.display=menu.style.display==='none'?'block':'none';};
  document.addEventListener('click',()=>{menu.style.display='none';});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.style.display='none';if(window.__sendMenu)window.__sendMenu.style.display='none';}});
  /* ---- 工具之間互傳檔案：來源工具定義 RABY_EXPORT，目的工具定義 RABY_IMPORT ---- */
  const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('raby-handoff',1);r.onupgradeneeded=()=>r.result.createObjectStore('box');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const put=async v=>{const d=await idb();return new Promise((res,rej)=>{const t=d.transaction('box','readwrite');t.objectStore('box').put(v,'item');t.oncomplete=res;t.onerror=()=>rej(t.error);});};
  const take=async()=>{const d=await idb();return new Promise(res=>{const t=d.transaction('box','readwrite'),st=t.objectStore('box'),g=st.get('item');g.onsuccess=()=>{const v=g.result;if(v&&v.target===here&&Date.now()-v.ts<600000){st.delete('item');res(v);}else res(null);};g.onerror=()=>res(null);});};
  const ACCEPT={'ps.html':['image'],'lr.html':['image'],'ai.html':['image'],'ae.html':['image'],'pr.html':['image','video','audio'],'pdf.html':['image','pdf']};
  const say=m=>{if(typeof window.toast==='function')window.toast(m);};
  window.addEventListener('load',async()=>{
    if(typeof window.RABY_EXPORT==='function'){
      const sb=document.createElement('button');sb.id='sendBtn';sb.textContent='送到 ▾';sb.title='把目前的成品直接送到另一個工具繼續做';sb.style.cssText='margin-left:6px;padding:3px 8px;white-space:nowrap';wrap.append(sb);
      const sm=document.createElement('div');sm.id='sendMenu';sm.style.cssText=menu.style.cssText+';left:auto;right:0';window.__sendMenu=sm;
      APPS.filter(a=>a[0]!==here).forEach(([href,tag,name,c])=>{const a=row(href,tag,'送到「'+name+'」',c);a.onclick=async e=>{e.preventDefault();sm.style.display='none';const w=window.open('about:blank','_blank');
          try{const r=await window.RABY_EXPORT();if(!r||!r.blob){if(w)w.close();return;}const kind=r.blob.type==='application/pdf'?'pdf':r.blob.type.split('/')[0];
            if(!ACCEPT[href].includes(kind)){if(w)w.close();return say('「'+name+'」收不了這種檔案');}
            await put({target:href,blob:r.blob,name:r.name,ts:Date.now()});if(w)w.location.href=href;else location.href=href;}
          catch(err){if(w)w.close();say('沒有送成功：'+err.message);}};sm.append(a);});
      wrap.append(sm);sb.onclick=e=>{e.stopPropagation();menu.style.display='none';sm.style.display=sm.style.display==='none'?'block':'none';};document.addEventListener('click',()=>{sm.style.display='none';});}
    try{const it=await take();if(it&&typeof window.RABY_IMPORT==='function'){await window.RABY_IMPORT(new File([it.blob],it.name||'檔案',{type:it.blob.type}));say('已收到從其他工具送來的檔案');}}catch(e){}
  });
})();
