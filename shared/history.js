/* 步驟記錄面板（v41）：學專業軟體的做法，列出做過的每一步，點一下就回到那一步。
   工具要定義 window.RABY_HIST = { list:()=>[{label}], cur:()=>目前第幾步, go:i=>回到第 i 步, max:最多幾步 }，
   每次 commit／restore 後呼叫 rabyHist.refresh()。F9 開關。
   步驟名稱：rabyHist.diff(舊清單, 新清單, 取id, 取名字, 比對欄位) 會猜「新增／刪除／移動／改字…」。 */
(function(){
  let box=null,list=null,pos=null;
  try{pos=JSON.parse(localStorage.getItem('raby-hist-pos')||'null');}catch(e){}
  const css=`#rabyHist{position:fixed;z-index:9000;width:240px;max-height:60vh;display:flex;flex-direction:column;background:var(--panel,#24252b);color:var(--tx,#e8e8ee);border:1px solid var(--line,#3a3b44);border-radius:14px;box-shadow:0 18px 50px #0008;font:13px system-ui,sans-serif;overflow:hidden}
#rabyHist .hh{display:flex;align-items:center;gap:6px;padding:8px 10px;cursor:move;background:var(--panel2,#2b2c33);font-weight:600;user-select:none}
#rabyHist .hh span{flex:1}#rabyHist .hh button{background:none;border:0;color:var(--mut,#9a9ca6);font-size:15px;cursor:pointer;padding:0 4px}
#rabyHist .hl{overflow:auto;padding:4px 0}#rabyHist .hr{padding:5px 12px;cursor:pointer;display:flex;gap:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rabyHist .hr:hover{background:#ffffff10}#rabyHist .hr.cur{background:var(--acc,#4da3ff);color:var(--onacc,#fff);border-radius:8px;margin:0 6px;padding:5px 6px}
#rabyHist .hr.fut{opacity:.4}#rabyHist .hr b{color:var(--mut,#9a9ca6);font-weight:400;min-width:20px;text-align:right}#rabyHist .hr.cur b{color:#fff}
#rabyHist .hf{padding:6px 10px;color:var(--mut,#9a9ca6);font-size:11px;border-top:1px solid var(--line,#3a3b44)}`;
  function ensure(){if(box)return box;const st=document.createElement('style');st.textContent=css;document.head.append(st);
    box=document.createElement('div');box.id='rabyHist';box.style.display='none';
    box.innerHTML='<div class="hh"><span>步驟記錄</span><button title="關閉（F9）">✕</button></div><div class="hl"></div><div class="hf"></div>';
    document.body.append(box);list=box.querySelector('.hl');box.querySelector('.hh button').onclick=()=>toggle(false);
    const p=pos||{x:innerWidth-560,y:110};place(p.x,p.y);
    const hh=box.querySelector('.hh');hh.onpointerdown=e=>{if(e.target.tagName==='BUTTON')return;const r=box.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;hh.setPointerCapture(e.pointerId);
      hh.onpointermove=m=>place(m.clientX-dx,m.clientY-dy);hh.onpointerup=()=>{hh.onpointermove=null;const r=box.getBoundingClientRect();pos={x:r.left,y:r.top};try{localStorage.setItem('raby-hist-pos',JSON.stringify(pos));}catch(e){}};};
    return box;}
  function place(x,y){box.style.left=Math.max(0,Math.min(innerWidth-120,x))+'px';box.style.top=Math.max(0,Math.min(innerHeight-60,y))+'px';}
  function refresh(){const H=window.RABY_HIST;if(!box||box.style.display==='none'||!H)return;const items=H.list(),cur=H.cur();list.textContent='';
    items.forEach((it,i)=>{const r=document.createElement('div');r.className='hr'+(i===cur?' cur':i>cur?' fut':'');const n=document.createElement('b');n.textContent=i+1;const t=document.createElement('span');t.textContent=it.label||'編輯';r.title=(it.label||'')+'（點一下回到這一步）';r.append(n,t);r.onclick=()=>{H.go(i);refresh();};list.append(r);});
    box.querySelector('.hf').textContent='點一下回到那一步；回去後再做新動作，後面的步驟會被取代。最多記 '+(H.max||40)+' 步。';
    const c=list.querySelector('.cur');if(c)c.scrollIntoView({block:'nearest'});}
  function toggle(on){ensure();if(on==null)on=box.style.display==='none';box.style.display=on?'flex':'none';const b=document.getElementById('bHist');if(b)b.classList.toggle('on',on);if(on)refresh();return on;}
  /* 猜步驟名稱：比較前後兩份清單 */
  function diff(a,b,id,name,keys){a=a||[];if(!b)return'編輯';const A=new Map(a.map(x=>[id(x),x])),B=new Map(b.map(x=>[id(x),x]));
    const add=b.filter(x=>!A.has(id(x))),del=a.filter(x=>!B.has(id(x)));
    const nm=x=>'「'+String(name(x)||'').slice(0,14)+'」';
    if(add.length&&!del.length)return add.length>1?'新增 '+add.length+' 個':'新增'+nm(add[0]);
    if(del.length&&!add.length)return del.length>1?'刪除 '+del.length+' 個':'刪除'+nm(del[0]);
    if(add.length&&del.length)return add.length===1&&del.length===1?'變成'+nm(add[0]):'合併／轉換';
    const ch=[];for(const x of b){const y=A.get(id(x));for(const [k,lab] of keys){if(!same(k(x),k(y))){ch.push([x,lab]);break;}}}
    if(!ch.length){const oa=a.map(id).join(','),ob=b.map(id).join(',');return oa!==ob?'調整順序':null;}
    const labs=[...new Set(ch.map(c=>c[1]))];
    return(ch.length>1?ch.length+' 個':nm(ch[0][0]))+' '+(labs.length>1?'修改':labs[0]);}
  function same(p,q){if(p===q)return true;const plain=v=>v&&typeof v==='object'&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype);if(plain(p)&&plain(q)){try{return JSON.stringify(p)===JSON.stringify(q);}catch(e){return false;}}return false;}
  window.rabyHist={toggle,refresh,diff};
  addEventListener('keydown',e=>{if(e.key==='F9'&&!e.ctrlKey&&!e.metaKey){if(!window.RABY_HIST)return;e.preventDefault();toggle();}});
  /* 在「復原」旁邊放一顆按鈕 */
  function addBtn(){const u=document.getElementById('bUndo');if(!u||document.getElementById('bHist')||!window.RABY_HIST)return;const b=document.createElement('button');b.id='bHist';b.textContent='步驟';b.title='步驟記錄（F9）：點一下回到之前任何一步';b.onclick=()=>toggle();(document.getElementById('bRedo')||u).after(b);}
  if(document.readyState==='complete')setTimeout(addBtn,0);else addEventListener('load',()=>setTimeout(addBtn,0));
})();
