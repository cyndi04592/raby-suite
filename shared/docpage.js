/* 文件（Word）的「整頁」畫面：一張一張紙，字到頁尾自動跳下一張，每頁都看得到頁首、頁尾、頁碼（v571）
   做法：內文 .dcEd 還是同一個可以打字的區塊，只是用瀏覽器的分欄（column-wrap＋column-height）切成一頁一段，
   所以打字、選取、復原、存檔都不用改；紙張、頁首頁尾的分身畫在底下的 .dcBk。
   瀏覽器沒有這個功能（舊版 Chrome、Safari）時，照舊是一整張連著的紙加分頁虛線。
   make(o) 回傳 {on, able, set(v), lay(), flow(), pageOf(元素), tops()}；一頁的位置＝第幾頁 ×（紙高＋GAP）。 */
(function(){'use strict';
const GAP=16,KEY='raby-doc-page',able=!!(window.CSS&&CSS.supports('column-wrap','wrap')&&CSS.supports('column-height','10px'));
const WN='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function make(o){const{D,sc,pg,hd,ft,ed,fn,ov,el,padT,zoom}=o,bk=el('div','dcBk');bk.contentEditable='false';
  let on=false,n=0,at=0,H=0,key='';try{on=able&&(localStorage.getItem(KEY)||(innerWidth>600?'1':'0'))==='1';}catch(e){on=able;}
  const pb=()=>ft.classList.contains('emp')?D.pg.b:Math.max(D.pg.b,Math.min(36,D.pg.b/2)+ft.offsetHeight+6),rg=()=>pb()+GAP+padT(),step=()=>D.pg.h+GAP,hy=()=>Math.min(40,D.pg.t/2),fy=()=>Math.min(36,D.pg.b/2);
  /* 每一節自己的頁首頁尾（沒寫就沿用上一節），加上「第一頁不同」「單雙頁不同」 */
  const RN='http://schemas.openxmlformats.org/officeDocument/2006/relationships',W=(e,k)=>e.getAttributeNS(WN,k)||'',kd=(e,n)=>[...e.children].filter(c=>c.localName===n);
  let SC=null,secK='';function sections(){const L=[...ed.children].filter(p=>p.classList.contains('sec')),S=[...L.map(sect),D.sect].filter(Boolean),k=L.length+'|'+S.length;if(SC&&secK===k&&SC.d===D.sect)return SC;secK=k;let pv={};SC=S.map(s=>{const o={...pv};for(const[n,h]of[['headerReference','h'],['footerReference','f']])for(const r of kd(s,n))o[h+(W(r,'type')||'default')]=r.getAttributeNS(RN,'id');pv=o;const t=kd(s,'titlePg')[0];return{...o,title:!!t&&!/^(0|false|off)$/.test(W(t,'val')),sec:s};});SC.t0=SC.map(q=>q.title);SC.d=D.sect;SC.L=L;
    /* 沒有「單雙頁不同」的設定時，雙數頁那份不用 */SC.even=!!D.evenOdd;return SC;}
  /* 第 i 頁用哪一份：null＝就是可以改的那一份；{e}＝只能看的；{}＝空白 */
  let PG=[];function plan(){const S=sections(),hv=D.pg.hv;S.forEach((q,i)=>q.title=hv&&!i?!!hv.first:S.t0[i]);S.even=hv?!!hv.even:!!D.evenOdd;const k=zoom()||1,b=ed.getBoundingClientRect(),r=H+rg(),ends=SC.L.map(p=>{const R=p.getClientRects(),q=R[R.length-1];return q?Math.floor(((q.bottom-b.top)/k-1)/r):0;});PG=[];const seen=new Set();for(let i=0;i<n;i++){let j=0;while(j<ends.length&&(ends[j]<i))j++;j=Math.min(j,S.length-1);const s=S[j]||{},q={};const f=s.title&&!seen.has(j);seen.add(j);for(const h of['h','f']){const kv=hv&&(f&&!j?'first':S.even&&i%2&&!f?'even':null),ce=kv&&hv.t&&hv.t[kv+h]?o.hv(kv+h,hv.t[kv+h]):null;if(ce){q[h]={e:ce};continue;}const id=f?s[h+'first']:S.even&&i%2?s[h+'even']||s[h+'default']:s[h+'default'],main=D.hf[h==='h'?'header':'footer'];const pt=id?o.part(id):null;if(f&&!id)q[h]={};else if(!pt||main&&pt.path===main.path)q[h]=null;else q[h]={e:pt.e};}PG.push(q);}}
  const own=(i,h)=>PG[i]&&PG[i][h]===null;
  const clamp=()=>{at=Math.max(0,Math.min(n-1,at));if(!own(at,'h')&&!own(at,'f')){const j=PG.findIndex((_,i)=>own(i,'h')||own(i,'f'));if(j>=0)at=j;}};
  /* 頁碼欄位在分身裡換成那一頁的數字 */
  function nums(c,i){const set=(e,k)=>{if(/^\s*PAGE\b/i.test(k))e.textContent=i+1;else if(/^\s*(NUMPAGES|SECTIONPAGES)\b/i.test(k))e.textContent=n;};
    for(const e of c.querySelectorAll('[data-fd]'))set(e,e.dataset.fd);let st=0,k='',done=false;const w=document.createTreeWalker(c,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);let q;const L=[];while((q=w.nextNode()))L.push(q);
    for(const e of L){if(e.nodeType===1){const x=e.dataset.x!=null&&D.x[+e.dataset.x];if(!x||!x.getElementsByTagNameNS)continue;if(x.localName==='fldSimple'){set(e,x.getAttributeNS(WN,'instr')||'');continue;}
        for(const f of x.getElementsByTagNameNS(WN,'*')){if(f.localName==='instrText'){k+=f.textContent;}else if(f.localName==='fldChar'){const t=f.getAttributeNS(WN,'fldCharType');if(t==='begin'){st=1;k='';done=false;}else if(t==='separate')st=2;else st=0;}}}
      else if(st===2&&/^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.test(k)&&!e.parentElement.closest('.hidx')&&/\d/.test(e.data)){if(done)e.data='';else{const b={set textContent(v){e.data=String(v);}};set(b,k);done=true;}}}}
  const copy=(src,i,kind)=>{const c=src.cloneNode(true);c.removeAttribute('contenteditable');c.className=src.className+' dcC1';c.dataset.hf=kind;c.style.cssText=`left:${D.pg.l}px;right:${D.pg.r}px;`+(kind==='h'?`top:${hy()}px`:`bottom:${fy()}px`);nums(c,i);return c;};
  function sheets(){const g=D.pg,wm=pg.querySelector(':scope>.dcWm');plan();clamp();const K=[n,at,JSON.stringify(g.hv||0),PG.map(q=>(q.h?q.h.e?1:2:0)+''+(q.f?q.f.e?1:2:0)).join(''),g.w,g.h,g.t,g.b,g.l,g.r,hd.innerHTML,ft.innerHTML,hd.className,ft.className,wm?wm.outerHTML.length+(wm.firstChild&&wm.firstChild._k||''):''].join('|');if(K===key)return;key=K;
    const F=document.createDocumentFragment();for(let i=0;i<n;i++){const s=el('div','dcSh');s.dataset.i=i;s.style.cssText=`top:${i*step()}px;height:${g.h}px`;if(wm){const w=wm.cloneNode(true);s.append(w);}
      for(const[h,live]of[['h',hd],['f',ft]]){const q=PG[i][h];if(q&&!q.e)continue;const c=copy(q?q.e:live,i,h);if(q){c.classList.add('dcHF',h==='h'?'dcH':'dcF');c.dataset.one=1;}s.append(c);}
      F.append(s);}
    if(fn.childElementCount&&fn._own){const s=el('div','dcSh');s.style.cssText=`top:${n*step()}px;height:${fn.offsetHeight+80}px`;F.append(s);}
    bk.textContent='';bk.append(F);/* 第一頁自己的頁首比較高：第一頁的字往下讓 */{const c=bk.querySelector('.dcSh>.dcH[data-one]'),x=c&&c.parentNode===bk.firstChild?Math.max(0,Math.round(hy()+c.offsetHeight+6-padT())):0;ed.style.setProperty('--fp',x+'px');}hd.style.top=at*step()+hy()+'px';ft.style.bottom='auto';ft.style.top=at*step()+g.h-fy()-ft.offsetHeight+'px';}
  /* 註腳：最後一頁還有空位就放在那一頁的底部，沒有就另外放一張 */
  function notes(){if(!fn.childElementCount){fn.style.marginTop='';fn._own=false;return 0;}const k=zoom()||1,b=ed.getBoundingClientRect(),l=ed.lastElementChild,R=l&&l.getClientRects(),e=R&&R.length?(R[R.length-1].bottom-b.top)/k:0,free=ed.offsetHeight-e,h=fn.offsetHeight;fn._own=free<h+14;fn.style.marginTop=(fn._own?pb()+GAP+40:-h)+'px';return fn._own?h+80+GAP:0;}
  /* 表格的一列被切成兩頁時，瀏覽器不會在切口畫線，自己補上（跟 Word 一樣） */
  function cuts(){for(const e of ov.querySelectorAll('.dcTb'))e.remove();const k=zoom()||1,B=pg.getBoundingClientRect();for(const t of ed.querySelectorAll(':scope>table')){const R=t.getClientRects();if(R.length<2)continue;const td=t.querySelector('td'),c=td&&getComputedStyle(td);if(!c||c.borderLeftStyle==='none'||!parseFloat(c.borderLeftWidth))continue;
      for(const r of t.rows){const Q=r.getClientRects();if(Q.length>1&&Q[0].height>2)for(let i=1;i<Q.length;i++)for(const y of[Q[i-1].bottom-k,Q[i].top]){const l=el('div','dcTb');l.style.cssText=`left:${(Q[i].left-B.left)/k}px;width:${Q[i].width/k}px;top:${(y-B.top)/k}px;border-top:${c.borderLeftWidth} ${c.borderLeftStyle} ${c.borderLeftColor}`;ov.append(l);}}}}
  function flow(){if(!on||!ed.offsetParent)return;const r=H+rg(),m=Math.max(1,Math.round((ed.offsetHeight+rg())/r));n=m;const x=notes();pg.style.height=n*D.pg.h+(n-1)*GAP+x+'px';sheets();cuts();stat();}
  function lay(){pg.classList.toggle('pgv',on);if(!on){bk.remove();ed.style.cssText='';pg.style.height='';fn.style.marginTop='';key='';hd.style.top=hy()+'px';ft.style.top='';ft.style.bottom=fy()+'px';return;}
    pg.style.paddingBottom=pb()+'px';H=Math.max(60,D.pg.h-padT()-pb());ed.style.cssText=`column-count:1;column-fill:auto;column-wrap:wrap;column-height:${H}px;row-gap:${rg()}px;min-height:0`;pg.style.minHeight='0';if(bk.parentNode!==pg)pg.prepend(bk);key='';secs();flow();}
  /* 分節：下一節不是「接同一頁」就換頁 */
  function secs(){const L=[...ed.children].filter(p=>p.classList.contains('sec'));L.forEach((p,i)=>{const s=i+1<L.length?sect(L[i+1]):D.sect,t=s&&[...s.children].find(c=>c.localName==='type'),v=t&&t.getAttributeNS(WN,'val')||'nextPage',b=!/continuous/.test(v);if(p.classList.contains('sbr')!==b)p.classList.toggle('sbr',b);});}
  const sect=p=>{const q=p.dataset.p!=null&&D.p[+p.dataset.p];return q&&[...q.children].find(c=>c.localName==='sectPr')||null;};
  /* 現在在第幾頁：看畫面中間 */
  const cur=()=>{const k=zoom()||1,y=(sc.getBoundingClientRect().top+sc.clientHeight/2-pg.getBoundingClientRect().top)/k;return Math.max(1,Math.min(n,Math.floor(y/step())+1));};let sT=0;
  const stat=()=>{if(o.stat)o.stat();};sc.addEventListener('scroll',()=>{if(!on||sT)return;sT=requestAnimationFrame(()=>{sT=0;stat();});},{passive:true});
  new ResizeObserver(()=>flow()).observe(ed);new ResizeObserver(()=>{if(on)flow();}).observe(fn);
  let hT=0;for(const e of[hd,ft])e.addEventListener('input',()=>{clearTimeout(hT);hT=setTimeout(()=>{if(on)lay();},120);});
  /* 點別頁的頁首：把可以改的那一份搬過去。點紙邊的空白：游標放到最近的那一行 */
  /* 頁和頁之間的空白其實是內文區塊的一部分，所以用座標算點在哪一張紙的哪裡 */
  const spot=e=>{const k=zoom()||1,B=pg.getBoundingClientRect(),y=(e.clientY-B.top)/k,x=(e.clientX-B.left)/k,i=Math.floor(y/step()),v=y-i*step(),s=bk.children[i];if(!s||s.dataset.i==null||x<0||x>D.pg.w)return null;
    const r={i,v,s,z:v<padT()?'h':v>D.pg.h-pb()?'f':'b',c:null};for(const c of s.querySelectorAll(':scope>.dcHF')){const q=c.getBoundingClientRect();if(e.clientX>=q.left&&e.clientX<=q.right&&e.clientY>=q.top-3&&e.clientY<=q.bottom+3)r.c=c;}return r;};
  const mine=e=>on&&(e.target===ed||e.target===pg||bk.contains(e.target));
  const edit=(i,kind,e)=>{at=i;key='';sheets();const t=kind==='h'?hd:ft;if(t.classList.contains('emp'))o.hf(t);else o.caret(t,e.clientX,e.clientY);};
  sc.addEventListener('pointerdown',e=>{if(e.button||!mine(e))return;const q=spot(e);if(!q)return;const eat=()=>{e.preventDefault();e.stopPropagation();sc._eat=true;setTimeout(()=>{sc._eat=false;},0);};
    if(q.c){eat();if(q.c.dataset.one)o.say('這一頁用的是另外一份頁首頁尾，會照樣留著，這裡只能改其他頁的');else edit(q.i,q.c.dataset.hf,e);return;}
    if(q.z==='b'&&e.target===ed)return;eat();const b=ed.getBoundingClientRect(),k=zoom()||1,t0=pg.getBoundingClientRect().top+(q.i*step()+padT())*k,x=Math.max(b.left+3,Math.min(b.right-3,e.clientX)),y=Math.max(t0+4,Math.min(t0+H*k-4,e.clientY));o.caret(ed,x,y);},true);
  sc.addEventListener('mousedown',e=>{if(sc._eat)e.preventDefault();},true);
  /* 雙擊紙的上面、下面空白＝編輯頁首頁尾（跟 Word 一樣） */
  sc.addEventListener('dblclick',e=>{if(!mine(e))return;const q=spot(e);if(q&&q.z!=='b'&&!q.c&&own(q.i,q.z))edit(q.i,q.z,e);});
  let hv=null;sc.addEventListener('pointermove',e=>{const q=e.pointerType==='mouse'&&!e.buttons&&mine(e)?spot(e):null,c=q&&q.c;if(c===hv)return;if(hv)hv.classList.remove('hv');hv=c;if(c)c.classList.add('hv');});
  return{get on(){return on;},able,get n(){return n;},cur,lay,flow,secs,H:()=>H,set(v){on=able&&!!v;try{localStorage.setItem(KEY,on?'1':'0');}catch(e){}},
    /* 每一頁內文開頭離內文頂端多遠（圖片「照頁面放」要用） */tops:()=>Array.from({length:n},(_,i)=>i*(H+rg())),
    go(i){sc.scrollTo({top:pg.offsetTop+(Math.max(1,Math.min(n,i))-1)*step()*(zoom()||1)-10,behavior:'auto'});}};}
window.rabyDocPage={make,able};
})();
