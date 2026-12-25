'use strict';
/* 套件自己的詢問視窗（取代瀏覽器內建的 prompt／confirm：那種灰色小框不好看、手機上很難按，也擋住整個畫面）。
   rabyAsk(標題,預設文字,{hint,ok}) → Promise<文字或 null>
   rabyConfirm(訊息,{ok,danger}) → Promise<true/false>
   rabyChoose(標題,[[值,文字,說明],...],{hint,check:[勾選框文字,預設]}) → Promise<值或 null>（有 check 時回傳 {value,checked}） */
(function(){
  function base(title){const d=document.createElement('dialog');d.className='rabyDlg';d.style.cssText='min-width:320px;max-width:min(460px,92vw)';
    const h=document.createElement('h3');h.textContent=title;h.style.margin='0 0 12px';d.append(h);document.body.append(d);return d;}
  function foot(d,okText,danger){const f=document.createElement('div');f.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:16px';
    const c=document.createElement('button');c.textContent='取消';const o=document.createElement('button');o.className='pri';o.textContent=okText||'確定';
    if(danger)o.style.cssText='background:#e5484d;border-color:#e5484d';f.append(c,o);d.append(f);return[c,o];}
  function done(d,res,v){d.close();d.remove();res(v);}
  window.rabyAsk=(title,def,o)=>new Promise(res=>{o=o||{};const d=base(title);
    if(o.hint){const p=document.createElement('p');p.textContent=o.hint;p.style.cssText='margin:0 0 10px;color:var(--mut,#999);font-size:13px';d.append(p);}
    const i=document.createElement(o.multi?'textarea':'input');i.value=def==null?'':def;if(o.pw){i.type='password';i.autocomplete='new-password';}i.style.cssText='width:100%;padding:8px 10px;user-select:text'+(o.multi?';min-height:110px;resize:vertical;font:inherit':'');d.append(i);if(o.multi){const p=document.createElement('p');p.textContent='Enter 換行，Ctrl+Enter 完成';p.style.cssText='margin:6px 0 0;color:var(--mut,#999);font-size:12px';d.append(p);}
    const[c,ok]=foot(d,o.ok);c.onclick=()=>done(d,res,null);ok.onclick=()=>done(d,res,i.value);
    i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&!e.isComposing&&(!o.multi||e.ctrlKey||e.metaKey)){e.preventDefault();done(d,res,i.value);}if(e.key==='Escape'){e.preventDefault();done(d,res,null);}});
    d.addEventListener('cancel',e=>{e.preventDefault();done(d,res,null);});d.showModal();i.focus();i.select();});
  window.rabyConfirm=(msg,o)=>new Promise(res=>{o=o||{};const d=base(o.title||'確認一下');const p=document.createElement('p');p.textContent=msg;p.style.cssText='margin:0;line-height:1.6';d.append(p);
    const[c,ok]=foot(d,o.ok||'確定',o.danger);c.onclick=()=>done(d,res,false);ok.onclick=()=>done(d,res,true);d.addEventListener('cancel',e=>{e.preventDefault();done(d,res,false);});d.showModal();ok.focus();});
  window.rabyChoose=(title,items,o)=>new Promise(res=>{o=o||{};const d=base(title);
    if(o.hint){const p=document.createElement('p');p.textContent=o.hint;p.style.cssText='margin:0 0 10px;color:var(--mut,#999);font-size:13px';d.append(p);}
    const g=document.createElement('div');g.style.cssText='display:grid;gap:8px';items.forEach(([v,t,sub],i)=>{const b=document.createElement('button');b.style.cssText='text-align:left;padding:10px 14px;display:block;width:100%';
      b.innerHTML='';const bt=document.createElement('b');bt.textContent=t;b.append(bt);if(sub){const s=document.createElement('div');s.textContent=sub;s.style.cssText='font-size:12px;opacity:.7;margin-top:2px';b.append(s);}
      if(i===(o.def||0))b.classList.add('pri');b.onclick=()=>done(d,res,ck?{value:v,checked:ck.checked}:v);g.append(b);});d.append(g);let ck=null;
    if(o.check){const l=document.createElement('label');l.style.cssText='display:flex;gap:8px;align-items:center;margin-top:12px;cursor:pointer';ck=document.createElement('input');ck.type='checkbox';ck.checked=!!o.check[1];l.append(ck,document.createTextNode(o.check[0]));d.append(l);}
    const f=document.createElement('div');f.style.cssText='display:flex;justify-content:flex-end;margin-top:14px';const c=document.createElement('button');c.textContent='取消';c.onclick=()=>done(d,res,null);f.append(c);d.append(f);
    d.addEventListener('cancel',e=>{e.preventDefault();done(d,res,null);});d.showModal();});

  /* 原地改名（圖層名稱等；span 加 data-rid，面板在點擊時重畫也找得到新的那個）：點兩下名字直接改，Enter 確定、Esc 取消、點別處也算確定 */
  window.rabyRename=(span,cur,done)=>{if(!span.isConnected&&span.dataset.rid){const n=document.querySelector('[data-rid="'+span.dataset.rid+'"]');if(n)span=n;}if(span.isContentEditable)return;const row=span.closest('[draggable]'),dr=row&&row.draggable;if(row)row.draggable=false;
    const old=span.textContent;span.textContent=cur;span.contentEditable='plaintext-only';span.classList.add('renaming');span.style.cssText+=';outline:1px solid var(--acc,#4c8dff);border-radius:4px;padding:0 4px;background:var(--field,#0f0f12);cursor:text;user-select:text';
    let fin=false;const end=ok=>{if(fin)return;fin=true;const v=span.textContent.replace(/\s+/g,' ').trim();span.contentEditable='false';span.classList.remove('renaming');span.style.outline=span.style.background=span.style.padding='';span.style.cursor=span.style.userSelect='';if(row)row.draggable=dr;
      if(ok&&v&&v!==cur)done(v);else span.textContent=old;};
    span.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'&&!e.isComposing){e.preventDefault();end(true);}else if(e.key==='Escape'){e.preventDefault();end(false);}};span.onkeyup=e=>e.stopPropagation();
    span.onblur=()=>end(true);span.onclick=e=>e.stopPropagation();span.focus();const r=document.createRange();r.selectNodeContents(span);const sel=getSelection();sel.removeAllRanges();sel.addRange(r);};
})();
