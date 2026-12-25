/* PDF 編輯畫面：一路往下捲、選字複製（v570，在 pdf.js 後面載入，window.pdfView）
   ===== 一路往下捲 =====
   可以編輯的那一頁還是 #edPage（E.i），其他頁是「陪襯頁」.gp：#edUp 裝前面的、#edDn 裝後面的，只畫看得到的，畫的是跟匯出一樣的樣子。
   捲動停下來，畫面中間那一頁就換成可以編輯的；滑鼠停在別頁上、或直接點下去也會換，點的那一下會照樣送到新的那一頁。
   換頁前先把那一頁算好（prep），drawEditor 用 take() 拿，所以換的瞬間不會閃。每一頁的大小用跟 drawEditor 同樣的算法（sizeOf），換頁時位置不會跳。
   ===== 選字 =====
   選取工具（V）在字上拖＝選字，點兩下選一個詞、點三下選一行、Ctrl+A 選整頁，Ctrl+C 複製；旁邊的小列可以直接畫螢光筆、底線、刪除線。
   同一段裡自動換行的地方複製出來會接起來，不會一行一行斷開。手機、平板的選取工具是用一根手指捲動。 */
(function(){
  const sc=$('#edScroll'),pg=$('#edPage'),up=el('div','gpBox'),dn=el('div','gpBox');up.id='edUp';dn.id='edDn';pg.before(up);pg.after(dn);
  const css=document.createElement('style');css.textContent=`#edScroll{overflow-anchor:none;touch-action:none}#edPage{z-index:1}.gpBox{position:relative}.gp{position:absolute;background:#fff;box-shadow:0 4px 24px #000a;overflow:hidden;cursor:default}.gp>canvas,.gp>img{position:absolute;inset:0;width:100%;height:100%;display:block}
  #edSel{position:absolute;inset:0;pointer-events:none}#edSel i{position:absolute;background:#3b82f6;opacity:.32;mix-blend-mode:multiply}
  #selBar{position:fixed;z-index:60;display:flex;gap:2px;padding:4px;background:var(--panel2);border:1px solid var(--line);border-radius:var(--r3,10px);box-shadow:var(--sh2,0 6px 20px #0008)}#selBar button{border:0;background:none;padding:6px 10px;border-radius:var(--r2,8px);color:var(--tx);white-space:nowrap}#selBar button:hover{background:var(--panel3)}`;document.head.append(css);
  const GAP=16,PAD=()=>parseFloat(getComputedStyle(sc).paddingTop)||0,dpr=()=>devicePixelRatio||1,phone=()=>document.body.classList.contains('ph');
  /* ---------- 每一頁多大 ---------- */
  let cw=0,ch=0;const box=it=>{const p=it.src.type==='pdf'?it.src.page:it._vp&&it._vp.key===A.img&&it._vp.src===it.src?it._vp.pg:null;if(p)try{const b=pageBase(p,1,it.rot);return[b.W,b.H];}catch(e){}const v=viewSize(it);return[v.w,v.h];};
  function sizeOf(it){const[w,h]=box(it),wW=Math.max(200,cw-48),wH=Math.max(200,ch-48),s=clamp(Math.min(wW/w,E.zoomFitH?wH/h:9)*E.zoom,.15,8);return{s,w:w*s,h:h*s};}
  let L=[],last=null;/* L[i]={top,w,h,s}：從第一頁頂端算起 */
  function layout(){cw=sc.clientWidth;ch=sc.clientHeight;let y=0;L=A.items.map(it=>{const z=sizeOf(it),o={...z,top:y};y+=z.h+GAP;return o;});return y;}
  /* 捲動位置記成「第幾頁的幾分之幾在畫面的哪個高度」，縮放、改視窗大小之後照原來的地方停 */
  let wheelY=null;
  function anchor(){if(!L.length)return null;const y=(wheelY==null?ch/2:wheelY),p=sc.scrollTop+y-PAD();let i=L.findIndex(q=>p<q.top+q.h+GAP);if(i<0)i=L.length-1;return{it:A.items[i],id:(A.items[i]||{}).id,f:(p-L[i].top)/L[i].h,y,x:sc.scrollWidth>sc.clientWidth?(sc.scrollLeft+cw/2)/sc.scrollWidth:.5};}
  let cur=null,jump=false,mk0=null;const mark0=()=>{mk0=last?anchor():null;};
  /* drawEditor 畫好那一頁之後叫這個：把前後的頁擺好 */
  function place(){const it=A.items[E.i];if(!it)return;const key=A.items.length+'|'+A.items.map(q=>q.id+':'+q.rot).join()+'|'+E.zoom+'|'+sc.clientWidth+'|'+(E.zoomFitH?sc.clientHeight:''),same=last&&last.key===key,a=!same&&last?mk0||anchor():null,moved=cur!==it.id;
    layout();const me=L[E.i],n=L.length-1;up.style.height=me.top+'px';dn.style.height=Math.max(0,L[n].top+L[n].h-(me.top+me.h))+'px';
    if(moved&&!jump||!last)sc.scrollTop=E.i?me.top+PAD()-12:0;else if(a){const j=A.items.findIndex(q=>q.id===a.id);if(j>=0){sc.scrollTop=L[j].top+a.f*L[j].h+PAD()-a.y;if(sc.scrollWidth>cw)sc.scrollLeft=a.x*sc.scrollWidth-cw/2;}}
    if(moved)clearSel();cur=it.id;last={key};jump=false;fill();if(!same)missing();if(E.mode==='text')setTimeout(()=>E.on&&E.mode==='text'&&blanks(A.items[E.i]),200);}
  /* 圖片頁的大小要等它算好 */
  async function missing(){const m=A.items.filter(it=>it.src.type!=='pdf'&&!(it._vp&&it._vp.key===A.img&&it._vp.src===it.src));if(!m.length)return;for(const it of m)try{await itemPage(it);}catch(e){}if(E.on){last={key:''};place();}}
  /* ---------- 陪襯頁 ---------- */
  const G=new Map(),C=new Map();/* G：畫面上的；C：畫好的圖（最多 8 張） */
  const kOf=(it,s)=>it.id+'|'+thumbKey(it)+'|'+s.toFixed(4)+'|'+dpr()+'|'+(it.clear?1:0)+'|'+fillKey(it);
  function fillKey(it){if(it.src.type!=='pdf')return'';const o=A.fills.get(it.src.page.doc);return o?JSON.stringify(o):'';}
  function range(m){const t=sc.scrollTop-PAD()-m,b=t+ch+m*2;const r=[];for(let i=0;i<L.length;i++)if(L[i].top+L[i].h>t&&L[i].top<b)r.push(i);return r;}
  let ft=0;
  function fill(){if(!E.on||!L.length)return;const want=new Set(range(ch*.6).filter(i=>i!==E.i).map(i=>A.items[i].id));
    for(const[id,g]of G)if(!want.has(id)){g.remove();G.delete(id);}
    const W=Math.max(cw-parseFloat(getComputedStyle(sc).paddingLeft)*2,0),off=L[E.i].top+L[E.i].h;
    for(const id of want){const i=A.items.findIndex(q=>q.id===id),it=A.items[i],q=L[i];let g=G.get(id);if(!g){g=el('div','gp');g.dataset.id=id;G.set(id,g);}g.dataset.i=i;const pa=i<E.i?up:dn;if(g.parentNode!==pa)pa.append(g);
      g.style.cssText=`left:${Math.max(0,(W-q.w)/2)}px;top:${i<E.i?q.top:q.top-off}px;width:${q.w}px;height:${q.h}px`;const k=kOf(it,q.s);
      if(g._k!==k){const c=C.get(k);if(c){g.textContent='';g.append(c);g._k=k;}else if(!g.firstChild){const src=it.src.type==='pdf'?it.src.page:it.src,u=src._th&&src._th.get(thumbKey(it));if(u){const im=el('img');im.src=u;im.draggable=false;g.append(im);}}}}
    clearTimeout(ft);ft=setTimeout(paint,90);}
  /* 表單填的字（還沒匯出，畫面上是輸入框）在陪襯頁用畫的 */
  function drawFills(x,B,it){for(const[f,w]of pageFields(it)){const o=A.fills.get(it.src.page.doc);if(!o||!Object.prototype.hasOwnProperty.call(o,f.name))continue;const v=o[f.name],r=w.rect,p=mapp(B,r[0],r[3]),q=mapp(B,r[2],r[1]),X=Math.min(p[0],q[0]),Y=Math.min(p[1],q[1]),W=Math.abs(p[0]-q[0]),H=Math.abs(p[1]-q[1]);x.save();x.setTransform(1,0,0,1,0,0);x.beginPath();x.rect(X,Y,W,H);x.clip();x.fillStyle='#fff';if(f.kind!=='sig')x.fillRect(X+1,Y+1,W-2,H-2);x.fillStyle='#111';
      if(f.kind==='check'||f.kind==='radio'){if(f.kind==='check'?v:v===w.on){x.font=H*.95+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(f.kind==='check'?'✓':'●',X+W/2,Y+H/2);}}
      else if(f.kind!=='sig'){const k=Math.hypot(B[0],B[1]),fs=f.multi?12*k:Math.min(H*.62,22*k);x.font=fs+'px sans-serif';x.textBaseline=f.multi?'top':'middle';const s=(f.kind==='combo'||f.kind==='list')?((f.opt.find(z=>z[0]===v)||[])[1]||v):String(v||'');String(s).split('\n').forEach((t,i)=>x.fillText(t,X+3*k,f.multi?Y+3*k+i*fs*1.2:Y+H/2));}x.restore();}}
  async function crisp(it,q){const k=kOf(it,q.s);let c=C.get(k);if(c){C.delete(k);C.set(k,c);return[c,k];}
    const lim=Math.sqrt(12e6/Math.max(1,q.w*q.h)),s=q.s*Math.min(dpr(),lim);await Promise.all((it.marks||[]).filter(m=>m.k==='img').map(m=>{const im=assetImg(m.asset);return im&&!im.complete?new Promise(r=>{im.onload=im.onerror=r;}):0;}));
    const r=await renderItem(it,s,true);c=r.canvas;try{drawFills(c.getContext('2d'),r.base,it);}catch(e){}C.set(k,c);while(C.size>8)C.delete(C.keys().next().value);return[c,k];}
  let busy=false,again=false;
  async function paint(){if(busy){again=true;return;}busy=true;try{do{again=false;const mid=sc.scrollTop+ch/2-PAD();const l=range(ch*.3).filter(i=>i!==E.i).sort((a,b)=>Math.abs(L[a].top+L[a].h/2-mid)-Math.abs(L[b].top+L[b].h/2-mid));
        for(const i of l){const it=A.items[i],q=L[i],g=it&&G.get(it.id);if(!g||g._k===kOf(it,q.s))continue;const[c,k]=await crisp(it,q);if(G.get(it.id)===g){g.textContent='';g.append(c);g._k=k;}await new Promise(r=>setTimeout(r));if(again||!E.on)break;}}while(again&&E.on);}catch(e){}busy=false;}
  /* ---------- 換到另一頁 ---------- */
  let P=null,going=null;
  const sigOf=it=>it.rot+'|'+JSON.stringify((it.marks||[]).filter(m=>m.k==='edit'||m.k==='imgx').map(m=>m.k==='imgx'?[m.oi,m.del,m.T]:[m.key,m.text,m.align,m.color,m.x,m.y,m.jw]));
  async function prep(it,s){const p=await itemPage(it),sig=sigOf(it);const r=await renderPage(p,s*dpr(),{rot:it.rot,skip:editSkip(it),imgx:imgxOf(it),after:async(R,ctx)=>{await drawTextMarks(R,ctx,R.base,it,p,['edit']);}});P={pg:p,s,sig,r};}
  function take(p,s,sig){if(P&&P.pg===p&&Math.abs(P.s-s)<1e-9&&P.sig===sig){const r=P.r;P=null;return r;}return null;}
  function to(i){if(!E.on||i===E.i||!A.items[i]||!L[i])return Promise.resolve(false);if(going)return going.then(()=>to(i));
    return going=(async()=>{try{const it=A.items[i],old=A.items[E.i],oi=E.i;await prep(it,L[i].s);if(!E.on||A.items[i]!==it||E.i!==oi)return false;if(range(0).includes(oi)&&L[oi])await crisp(old,L[oi]);if(!E.on||A.items[i]!==it||E.i!==oi||E.pop||typeof drag!=='undefined'&&drag)return false;
        const f=document.activeElement;if(f&&pg.contains(f))f.blur();E.i=i;E.sel=-1;jump=true;await drawEditor(true);return true;}catch(e){return false;}finally{going=null;}})();}
  const idle=()=>E.on&&!E.pop&&!(typeof drag!=='undefined'&&drag)&&!sel&&!E.msrDraft&&!document.querySelector('dialog[open]')&&!pg.contains(document.activeElement);
  let st=0;sc.addEventListener('scroll',()=>{if(!E.on||!L.length)return;fill();bar();clearTimeout(st);st=setTimeout(()=>{if(!idle())return;const m=sc.scrollTop+ch/2-PAD(),i=L.findIndex(q=>m<q.top+q.h+GAP/2);if(i>=0&&i!==E.i)to(i);},110);},{passive:true});
  sc.addEventListener('wheel',e=>{if(e.ctrlKey||e.altKey){wheelY=e.clientY-sc.getBoundingClientRect().top;clearTimeout(sc._wy);sc._wy=setTimeout(()=>wheelY=null,600);}},{passive:true,capture:true});
  /* 滑鼠停在陪襯頁上一下下：先換過去，移到字上才會有反應 */
  let hv=0;sc.addEventListener('pointermove',e=>{clearTimeout(hv);if(e.buttons||e.pointerType==='touch')return;const g=e.target.closest&&e.target.closest('.gp');if(g)hv=setTimeout(()=>{if(idle())to(A.items.findIndex(q=>q.id===String(q.id)===g.dataset.id));},130);});sc.addEventListener('pointerleave',()=>clearTimeout(hv));
  /* 直接點陪襯頁：換過去以後把這一下送給它 */
  const cl=(e,t)=>new PointerEvent(t||e.type,{bubbles:true,cancelable:true,composed:true,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary,clientX:e.clientX,clientY:e.clientY,button:e.button,buttons:e.buttons,pressure:e.pressure,detail:e.detail,shiftKey:e.shiftKey,ctrlKey:e.ctrlKey,altKey:e.altKey,metaKey:e.metaKey});
  window.addEventListener('pointerdown',async e=>{const g=e.target.closest&&e.target.closest('.gp');if(!g||!E.on||e.button!==0)return;clearTimeout(hv);e.preventDefault();e.stopImmediatePropagation();if(e.pointerType==='touch'&&E.mode==='move'){pan(e);return;}
    let mv=null,upE=null;const m=x=>{if(x.pointerId===e.pointerId)mv=x;},u=x=>{if(x.pointerId===e.pointerId)upE=x;};addEventListener('pointermove',m,true);addEventListener('pointerup',u,true);
    if(E.pop){try{finishPop();}catch(x){}await new Promise(r=>setTimeout(r,60));for(let n=0;n<40&&E.pop;n++)await new Promise(r=>setTimeout(r,50));}clearSel();const id=g.dataset.id,ok=await to(A.items.findIndex(q=>String(q.id)===id));removeEventListener('pointermove',m,true);removeEventListener('pointerup',u,true);
    if(!ok&&String((A.items[E.i]||{}).id)!==id)return;const t=document.elementFromPoint(e.clientX,e.clientY);if(!t||!pg.contains(t))return;const spc=pg.setPointerCapture;if(upE)pg.setPointerCapture=()=>{};try{t.dispatchEvent(cl(e));if(mv)t.dispatchEvent(cl(mv));if(upE)t.dispatchEvent(cl(upE));}finally{if(upE)delete pg.setPointerCapture;}},true);
  /* ---------- 手指捲動（選取工具） ---------- */
  function pan(e){let y=e.clientY,x=e.clientX,t=performance.now(),v=0,mvd=0;const id=e.pointerId,m=q=>{if(q.pointerId!==id)return;const dy=y-q.clientY,dx=x-q.clientX,n=performance.now();mvd+=Math.abs(dx)+Math.abs(dy);sc.scrollTop+=dy;sc.scrollLeft+=dx;v=.7*(dy/Math.max(1,n-t))+.3*v;y=q.clientY;x=q.clientX;t=n;},end=q=>{if(q.pointerId!==id)return;removeEventListener('pointermove',m,true);removeEventListener('pointerup',end,true);removeEventListener('pointercancel',end,true);if(performance.now()-t>80)v=0;let l=performance.now();const go=n=>{const d=Math.min(40,n-l);l=n;const s0=sc.scrollTop;sc.scrollTop+=v*d;v*=Math.pow(.996,d);if(Math.abs(v)>.03&&sc.scrollTop!==s0&&token===my)requestAnimationFrame(go);};const my=++token;requestAnimationFrame(go);};token++;addEventListener('pointermove',m,true);addEventListener('pointerup',end,true);addEventListener('pointercancel',end,true);}
  let token=0;
  /* ---------- 選字 ---------- */
  let sel=null,lay=null,barEl=null;
  function clearSel(){sel=null;if(lay)lay.textContent='';if(barEl){barEl.remove();barEl=null;}}
  function show(){if(!lay||!lay.isConnected){lay=el('div');lay.id='edSel';pg.append(lay);}lay.textContent='';if(!sel)return;const s=E.scale;for(const r of sel.rs){const v=toView(r.cx,r.cy),i=el('i');i.style.cssText=`left:${v[0]}px;top:${v[1]}px;width:${r.w*s}px;height:${r.h*s}px;transform:translate(-50%,-50%) rotate(${((r.a||0)+(E.rot||0))%360}deg)`;lay.append(i);}}
  /* 同一段自動換行的地方接起來：這一行寫到快滿、下一行左邊差不多齊、字一樣大 */
  function textOf(a,b){let s0=a,s1=b;if(b.li<a.li||b.li===a.li&&b.gi<a.gi){s0=b;s1=a;}const M=Math.max(...E.lines.map(l=>(l.fl||l).x+(l.fl||l).len));let out='';for(let li=s0.li;li<=s1.li;li++){const l=E.lines[li].fl||E.lines[li],g=lineGlyphs(l),t=g.slice(li===s0.li?s0.gi:0,li===s1.li?s1.gi:g.length).map(q=>q.u).join('');out+=t;if(li<s1.li){const n=E.lines[li+1].fl||E.lines[li+1],full=l.x+l.len>M-l.size*2.2,near=Math.abs(l.y-n.y)<l.size*2.4&&Math.abs(l.y-n.y)>l.size*.5,sm=Math.abs(l.size-n.size)<.6&&n.x<=l.x+.5&&n.x>l.x-l.size*2.6;out+=full&&near&&sm&&!/[。：:；;]\s*$/.test(t)?(/[A-Za-z0-9,.]\s*$/.test(t)&&/^[A-Za-z0-9]/.test(lineGlyphs(n).map(q=>q.u).join('').trim())?' ':''):'\n';}}return out;}
  function set(a,b){const p=(li,gi)=>{const l=E.lines[li].fl||E.lines[li],g=lineGlyphs(l),u=gi<g.length?g[gi].p:l.len+1;return[l.x+l.cos*u-l.sin*l.size*.3,l.y+l.sin*u+l.cos*l.size*.3];};const r=selRects(p(a.li,a.gi),p(b.li,b.gi));if(!r.rs.length){clearSel();return;}sel={rs:r.rs,text:textOf(a,b),a,b};show();}
  function word(c){const l=E.lines[c.li].fl||E.lines[c.li],T=lineGlyphs(l).map(g=>g.u),i=Math.min(c.gi,T.length-1);let a=i,b=i+1;const s=T.join('');try{const map=[];T.forEach((t,k)=>{for(let j=0;j<t.length;j++)map.push(k);});let pos=0;for(let k=0;k<i;k++)pos+=T[k].length;for(const w of new Intl.Segmenter('zh-Hant',{granularity:'word'}).segment(s))if(pos>=w.index&&pos<w.index+w.segment.length){a=map[w.index];b=map[w.index+w.segment.length-1]+1;break;}}catch(e){}return[a,b];}
  function bar(){if(!sel||!E.on){if(barEl){barEl.remove();barEl=null;}return;}const R=pg.getBoundingClientRect(),S=sc.getBoundingClientRect(),r=sel.rs[sel.rs.length-1],v=toView(r.cx,r.cy);if(!barEl){barEl=el('div');barEl.id='selBar';const B=(t,k,f)=>{const b=el('button','',t);b.title=k;b.onpointerdown=e=>e.preventDefault();b.onclick=f;barEl.append(b);};B('複製','Ctrl+C',copy);B('改字','',edit);B('螢光筆','',()=>mark('hl'));B('底線','',()=>mark('ul'));B('刪除線','',()=>mark('so'));document.body.append(barEl);}
    const y=R.top+v[1]+r.h*E.scale/2+8,w=barEl.offsetWidth,h=barEl.offsetHeight;barEl.style.left=clamp(R.left+v[0]-w/2,S.left+6,S.right-w-6)+'px';barEl.style.top=clamp(y>S.bottom-h-6?R.top+v[1]-r.h*E.scale/2-h-8:y,S.top+6,S.bottom-h-6)+'px';}
  async function copy(){if(!sel)return;const t=sel.text;try{await navigator.clipboard.writeText(t);}catch(e){const a=el('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.append(a);a.select();document.execCommand('copy');a.remove();}toast('已複製 '+[...t.replace(/\s/g,'')].length+' 個字');}
  function edit(){const r=sel.rs[0],ln=E.lines[Math.min(sel.a.li,sel.b.li)];setMode('edit');const p=[r.cx,r.cy];E.clickPt=p;if(!pdfPara.click(p,ln)&&ln)openEditLine(ln);}
  function mark(type){const it=A.items[E.i],k=E.hlType;E.hlType=type;const m={k:'hl',type,color:hlColor(),rs:sel.rs,text:sel.text};E.hlType=k;setMarks([...(it.marks||[]),m]);A._lbl=type==='hl'?'螢光筆':type==='ul'?'底線':'刪除線';clearSel();commit();renderMarksDom();}
  let clicks=0,ct=0,cx=0,cy=0;
  pg.addEventListener('pointerdown',e=>{if(E.mode!=='move'||e.button!==0||!E.cssBase||E.pop)return;const mk=e.target.closest('.mk');if(e.pointerType==='touch'){if(!mk&&!e.target.closest('input,select,textarea,button,a'))pan(e);return;}if(mk||e.target.closest('button,input,select,textarea')){clearSel();return;}
    const p=toPage(e),h=caretAt(p,false),n=performance.now();clicks=n-ct<450&&Math.hypot(e.clientX-cx,e.clientY-cy)<6?clicks+1:1;ct=n;cx=e.clientX;cy=e.clientY;if(!h){clearSel();return;}e.preventDefault();if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();
    if(e.shiftKey&&sel){set(sel.a,h);bar();return;}if(clicks===2){const[a,b]=word(h);set({li:h.li,gi:a},{li:h.li,gi:b});bar();return;}if(clicks>=3){set({li:h.li,gi:0},{li:h.li,gi:lineGlyphs(E.lines[h.li].fl||E.lines[h.li]).length});bar();return;}
    clearSel();const id=e.pointerId;let R=0,le=e;const step=()=>{const q=caretAt(toPage(le),true);if(q)set(h,q);},m=x=>{if(x.pointerId!==id)return;le=x;if(Math.hypot(x.clientX-cx,x.clientY-cy)<3&&!sel)return;step();const S=sc.getBoundingClientRect(),d=x.clientY>S.bottom-24?12:x.clientY<S.top+24?-12:0;clearInterval(R);if(d)R=setInterval(()=>{sc.scrollTop+=d;step();},30);},u=x=>{if(x.pointerId!==id)return;clearInterval(R);removeEventListener('pointermove',m,true);removeEventListener('pointerup',u,true);removeEventListener('pointercancel',u,true);bar();};
    addEventListener('pointermove',m,true);addEventListener('pointerup',u,true);addEventListener('pointercancel',u,true);});
  pg.addEventListener('pointermove',e=>{if(E.mode!=='move'||e.buttons||!E.cssBase||e.pointerType==='touch')return;const mk=e.target.closest('.mk');pg.style.cursor=mk?'':caretAt(toPage(e),false)?'text':'default';});
  addEventListener('keydown',e=>{if(!E.on||document.querySelector('dialog[open]'))return;const a=document.activeElement;if(a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&!/^(range|checkbox|radio|color)$/.test(a.type)))return;const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase(),stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(mod&&!e.shiftKey&&!e.altKey&&k==='c'&&sel){stop();copy();}else if(mod&&!e.shiftKey&&!e.altKey&&k==='a'&&E.lines&&E.lines.length&&!E.pop){stop();if(E.mode!=='move')setMode('move');const n=E.lines.length-1;set({li:0,gi:0},{li:n,gi:lineGlyphs(E.lines[n].fl||E.lines[n]).length});bar();}
    else if(!mod&&e.key==='Escape'&&sel){stop();clearSel();}else if(!mod&&e.key==='Escape'&&!E.pop&&E.sel<0&&E.mode!=='move'&&!E.msrDraft){stop();setMode('move');}
    else if(!mod&&!e.altKey&&/^(Home|End)$/.test(e.key)){stop();sc.scrollTop=e.key==='Home'?0:sc.scrollHeight;}
    else if(!mod&&!e.altKey&&(e.key==='ArrowDown'||e.key==='ArrowUp')&&E.sel<0){stop();sc.scrollTop+=e.key==='ArrowDown'?60:-60;}},true);
  const _sm=setMode;setMode=function(){clearSel();return _sm.apply(this,arguments);};
  const _ce=closeEditor;closeEditor=function(){clearSel();for(const g of G.values())g.remove();G.clear();C.clear();last=null;cur=null;return _ce.apply(this,arguments);};
  const _oe=openEditor;openEditor=function(){if(!E.on){last=null;cur=null;}return _oe.apply(this,arguments);};
  /* ---------- 填沒有欄位的表格 ----------
     加文字工具：Tab 跳到下一條空白底線或空格子（Shift+Tab 往回），點小方框直接打勾、再點一次拿掉。空白的位置是 pdf.js 的 pdfBlanks()（看頁面的線條找的），掃描檔也可以。 */
  const BK=new WeakMap();
  function blanks(it){const key=it.src.type==='pdf'?it.src.page:it.src,k=it.rot+'|'+sigOf(it);let c=BK.get(key);if(c&&c.k===k)return c.p;const p=(async()=>{const g=await itemPage(it),B=pageBase(g,1,it.rot).base,iv=minv(B),{fields}=await pdfBlanks({...it,marks:(it.marks||[]).filter(m=>m.k==='edit'||m.k==='imgx')});
      const L=fields.map(f=>{const a=mapp(iv,f.x,f.y+f.h),b=mapp(iv,f.x+f.w,f.y);return{...f,p:a,c:[(a[0]+b[0])/2,(a[1]+b[1])/2]};});
      /* 打成字的方框（□ 貼文 □ 影片）線條太小，照字的位置找 */if(it.src.type==='pdf')try{const r=await renderPage(g,.3,{rot:it.rot,skip:editSkip(it)});for(const l0 of textLines(r.runs,true)){const l=l0.fl||l0;for(const q of lineGlyphs(l))if(/[□☐▢]/.test(q.u)){const z=l.size,u=q.p+(q.w||z)/2,v=z*.34,c=[l.x+l.cos*u-l.sin*v,l.y+l.sin*u+l.cos*v],d=mapp(B,c[0],c[1]);if(!L.some(o=>o.ft==='check'&&Math.hypot(o.c[0]-c[0],o.c[1]-c[1])<z*.6)){const w=Math.min(q.w||z,z)*.92;L.push({ft:'check',x:d[0]-w/2,y:d[1]-w/2,w,h:w,c,p:c});}}}}catch(e){}L.sort((a,b)=>Math.abs(a.y+a.h-b.y-b.h)<6?a.x-b.x:a.y+a.h-b.y-b.h);return L;})().catch(()=>[]);BK.set(key,{k,p});p.then(v=>{const q=BK.get(key);if(q&&q.p===p)q.v=v;});return p;}
  const now=it=>{const c=BK.get(it.src.type==='pdf'?it.src.page:it.src);return c&&c.v&&c.k===it.rot+'|'+sigOf(it)?c.v:null;};
  /* 這一格已經有字了嗎（跳格時跳過） */
  const filled=(it,f)=>{const B=pageBase(it.src.type==='pdf'?it.src.page:it._vp.pg,1,it.rot).base;return(it.marks||[]).some(m=>{if(m.k!=='text')return false;const q=mapp(B,m.x,m.y);return q[0]>f.x-8&&q[0]<f.x+f.w&&q[1]>f.y-6&&q[1]<f.y+f.h+8;});};
  let nexting=false;
  async function next(dir){if(nexting)return;nexting=true;try{const p0=E.pop,i0=E.i,m0=p0&&p0.idx>=0?A.items[i0].marks[p0.idx]:null,it0=A.items[i0],b0=pageBase(E.pg,1,it0.rot).base,at=m0?mapp(b0,m0.x,m0.y):null;const empty=p0&&p0.isNew&&(p0.inp.value==='在這裡打字'||!p0.inp.value.trim());if(p0){if(empty){closePop(true);compose();renderMarksDom();}else finishPop();}
      for(let n=0,i=i0;n<A.items.length;n++,i+=dir){const it=A.items[i];if(!it)break;let l=(await blanks(it)).filter(f=>f.ft!=='check');if(i===i0&&at){l=l.filter(f=>{const y=f.y+f.h,d=y-at[1];return dir>0?d>5||Math.abs(d)<=5+f.h*.4&&f.x>at[0]+2:d<-5-0||Math.abs(d)<=5+f.h*.4&&f.x+f.w<at[0]-2;});}l=l.filter(f=>!filled(it,f));if(dir<0)l.reverse();const f=l[0];if(!f)continue;
        if(i!==E.i){await to(i);if(E.i!==i)return;}if(E.mode!=='text')setMode('text');const iv=minv(pageBase(E.pg,1,it.rot).base);addTextAt(mapp(iv,f.x+3,f.y+f.h-(f.ft==='multi'?f.h-12:5)));const me=L[i],k=E.scale,y=me.top+(f.y+f.h)*k+PAD();if(y<sc.scrollTop+70||y>sc.scrollTop+ch-40)sc.scrollTop=y-ch*.4;return;}
      toast(dir>0?'後面沒有空格了':'前面沒有空格了');}finally{nexting=false;}}
  window.addEventListener('pointerdown',e=>{if(!E.on||E.mode!=='text'||e.button!==0||!E.cssBase||!pg.contains(e.target)||e.target.closest('#edPop')||e.target.closest('.mk')&&!e.target.closest('.mk-fsym'))return;const it=A.items[E.i],l=now(it);if(!l)return;const p=toPage(e),r=E.scale,f=l.find(q=>q.ft==='check'&&Math.abs(q.c[0]-p[0])<q.w/2+2/r&&Math.abs(q.c[1]-p[1])<q.h/2+2/r);if(!f)return;e.preventDefault();e.stopImmediatePropagation();if(E.pop)finishPop();
    const it2=A.items[E.i],h=(it2.marks||[]).findIndex(m=>m.k==='fsym'&&Math.hypot(m.cx-f.c[0],m.cy-f.c[1])<f.w/2);if(h>=0){setMarks(it2.marks.filter((_,j)=>j!==h));A._lbl='拿掉勾';}else{const s=Math.min(f.w,f.h)*.86;setMarks([...(it2.marks||[]),{k:'fsym',t:'check',cx:f.c[0],cy:f.c[1],w:s,h:s,a:(-(E.rot||0))%360,color:'#000000',lr:.14}]);A._lbl='打勾';}E.sel=-1;commit();renderMarksDom();},true);
  pg.addEventListener('pointermove',e=>{if(E.mode!=='text'||e.buttons||!E.cssBase)return;const l=now(A.items[E.i]);if(!l)return;const p=toPage(e),f=l.find(q=>q.ft==='check'&&Math.abs(q.c[0]-p[0])<q.w/2+2/E.scale&&Math.abs(q.c[1]-p[1])<q.h/2+2/E.scale);pg.style.cursor=f?'pointer':'';});
  {const _s=setMode;setMode=function(m){const r=_s.apply(this,arguments);if(m!=='move'&&m!=='edit'&&m!=='hl')pg.style.cursor='';if(m==='text'){$('#edHint').textContent='點一下打字，按 Tab 跳到下一個空格；點小方框會打勾';const it=E.on&&A.items[E.i];if(it)setTimeout(()=>blanks(it),60);}else if(m==='move')$('#edHint').textContent='在字上拖曳可以選字、複製；放上去的簽名、印章、文字可以拖';return r;};}
  /* 空的時候打開一份檔案＝直接看內容（跟一般 PDF 軟體一樣）；一次好幾份、或按「合併」進來的，留在全部頁面排順序 */
  if(!window.RABY_OFF){const _af=addFiles;addFiles=async function(files){const n0=A.items.length,one=files&&files.length===1,r=await _af.apply(this,arguments);if(!n0&&one&&A.items.length&&!A.noRead)setTimeout(()=>{if(!E.on&&A.items.length&&!document.querySelector('dialog[open]')&&!$('#gridWrap').hidden&&$('#gridWrap').offsetParent){/* 有表單欄位就直接可以填 */let fm=false;try{fm=A.items.some(it=>pageFields(it).some(([f])=>!f.ro&&f.kind!=='sig'));}catch(e){}E.mode=fm?'form':'move';openEditor(0);}},150);A.noRead=false;return r;};}
  reg('text.copy','拿到某一頁的字（同一段接在一起）','page 頁碼（預設現在這頁）',async a=>{const i=a.page?clamp(Math.round(a.page)-1,0,A.items.length-1):E.on?E.i:0,it=A.items[i];if(!it)throw new Error('還沒有加入 PDF');const k=E.lines;try{const r=await renderPage(await itemPage(it),.5,{rot:it.rot,skip:editSkip(it)});E.lines=textLines(r.runs,true);if(!E.lines.length)return{nocommit:true,result:''};const n=E.lines.length-1;return{nocommit:true,result:textOf({li:0,gi:0},{li:n,gi:lineGlyphs(E.lines[n].fl||E.lines[n]).length})};}finally{E.lines=k;}});
  window.pdfView={next,blanks,place,mark:mark0,take,to,clear:clearSel,get sel(){return sel;},get layout(){return L;},ghosts:G};
})();
