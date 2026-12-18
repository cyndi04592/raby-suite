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
  document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.style.display='none';});
})();
