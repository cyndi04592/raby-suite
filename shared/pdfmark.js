/* v590 PDF 頁面上放的東西（印章、簽名、圖片、文字、圖形…）：複製貼上、放到每一頁、右鍵選單、Alt 拖曳複製。
   在 pdfpages.js 後面載入（右鍵選單沿用它的 #pgMenu 樣式和關閉方式）。
   座標：記號存的是「頁面座標」，換頁時先換成「看到的畫面座標」再換過去（shift()），所以轉過方向、大小不同的頁也會放在看起來一樣的地方。
   放到每一頁的東西有同一個 gp（組號）：再按一次「放到每一頁」會把其他頁舊的換掉，不會越疊越多。 */
(function(){
  const $=s=>document.querySelector(s),el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;return n;};
  const pg=$('#edPage'),CAN=/^(img|ink|box|text|note|shp|lnk|ftx|rst|fsym|fld)$/,NAME={img:'圖片',ink:'簽名',box:'遮蓋',text:'文字',note:'便利貼',shp:'圖形',lnk:'連結',ftx:'文字框',rst:'審閱章',fsym:'符號',fld:'欄位'};
  const nm=m=>m.k==='box'&&m.redact?'塗黑':m.k==='img'&&m.blend==='multiply'?'印章':NAME[m.k]||'東西';
  const cur=()=>{const it=E.on&&A.items[E.i],m=it&&it.marks&&it.marks[E.sel];return m&&CAN.test(m.k)?m:null;};
  const mid=m=>m.cx!=null?[m.cx,m.cy]:m.x!=null?[m.x,m.y]:m.p0?[(m.p0[0]+m.p1[0])/2,(m.p0[1]+m.p1[1])/2]:null;
  async function base(it){const g=await itemPage(it),b=pageBase(g,1,it.rot);return{B:b.base,I:minv(b.base),W:b.W,H:b.H,rot:totalRot(it)};}
  /* 把一個記號從 S 頁換到 D 頁的同一個位置；off＝往右下錯開多少（畫面上的 pt） */
  function shift(m,S,D,off){const c=mid(m);if(!c)return null;const v=mapp(S.B,c[0],c[1]),big=Math.abs(S.W-D.W)>2||Math.abs(S.H-D.H)>2,t=[(big?v[0]*D.W/S.W:v[0])+(off||0),(big?v[1]*D.H/S.H:v[1])+(off||0)],dx=t[0]-v[0],dy=t[1]-v[1];
    const P=p=>{const q=mapp(S.B,p[0],p[1]);return mapp(D.I,q[0]+dx,q[1]+dy);},n={...m},dr=((S.rot-D.rot)%360+360)%360;
    if(m.cx!=null)[n.cx,n.cy]=P([m.cx,m.cy]);if(m.x!=null&&m.y!=null)[n.x,n.y]=P([m.x,m.y]);if(m.p0){n.p0=P(m.p0);n.p1=P(m.p1);}if(Array.isArray(m.pts))n.pts=m.pts.map(P);if(Array.isArray(m.cl))n.cl=P(m.cl);
    if(dr){if(m.a!=null||m.k==='rst'||m.k==='img'||m.k==='ink'||m.k==='text')n.a=((m.a||0)+dr)%360;else if(dr%180&&m.w!=null){n.w=m.h;n.h=m.w;}}return n;}
  const names=()=>{const s=new Set();A.items.forEach(i=>(i.marks||[]).forEach(m=>m.k==='fld'&&s.add(m.name)));return s;};
  function fresh(m){const n={...m};if(m.k==='fld'){const s=names();let b=String(m.name||'欄位').replace(/_\d+$/,''),i=2;while(s.has(b+'_'+i))i++;n.name=b+'_'+i;}return n;}
  /* ---------- 剪貼簿 ---------- */
  let clip=null;const TXT='RiDEA 頁面上的東西';
  const typing=()=>{const a=document.activeElement;return a&&(/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&!/checkbox|range|radio|color/.test(a.type)||a.isContentEditable)||!!document.querySelector('dialog[open]')||!!E.pop;};
  async function take(){const m=cur();if(!m)return false;const it=A.items[E.i];const{gp,...o}=m;clip={m:o,S:null,id:it.id,n:0};clip.S=await base(it);return true;}
  async function put(at){if(!clip||!E.on)return;const c=clip;for(let i=0;i<40&&!c.S;i++)await new Promise(r=>setTimeout(r,25));const it=A.items[E.i],D=await base(it);let n;
    if(at){const v=mapp(D.B,at[0],at[1]),k=mid(c.m),u=mapp(c.S.B,k[0],k[1]);n=shift(c.m,c.S,{...D,W:c.S.W,H:c.S.H});const w=mid(n),q=mapp(D.B,w[0],w[1]);const d=[v[0]-q[0],v[1]-q[1]];n=nudge(n,D,d);}
    else{const same=it.id===c.id;c.n=same?c.n+1:0;n=shift(c.m,c.S,D,same?12*c.n:0);if(!same&&(it.marks||[]).some(x=>x.k===n.k&&near(x,n)))n=nudge(n,D,[12,12]);}
    n=fresh(n);setMarks([...(it.marks||[]),n]);A._lbl='貼上'+nm(n);if(E.mode!=='move')setMode('move');E.sel=it.marks.length-1;commit();after(n);toast('已貼上'+nm(n)+'（跟原本同一個位置），可以拖曳');}
  const near=(a,b)=>{const p=mid(a),q=mid(b);return p&&q&&Math.hypot(p[0]-q[0],p[1]-q[1])<2;};
  function nudge(m,D,d){const P=p=>{const q=mapp(D.B,p[0],p[1]);return mapp(D.I,q[0]+d[0],q[1]+d[1]);},n={...m};if(m.cx!=null)[n.cx,n.cy]=P([m.cx,m.cy]);if(m.x!=null&&m.y!=null)[n.x,n.y]=P([m.x,m.y]);if(m.p0){n.p0=P(m.p0);n.p1=P(m.p1);}if(Array.isArray(m.pts))n.pts=m.pts.map(P);if(Array.isArray(m.cl))n.cl=P(m.cl);return n;}
  const after=m=>{if(m.k==='text')compose();renderMarksDom();};
  document.addEventListener('copy',e=>{if(!E.on||typing()||!cur()||String(getSelection())||window.pdfView&&pdfView.sel)return;const m=cur();e.preventDefault();e.clipboardData.setData('text/plain',TXT);take();toast('已複製'+nm(m)+'，換到別頁按 Ctrl+V 會貼在同一個位置');});
  document.addEventListener('cut',e=>{if(!E.on||typing()||!cur()||window.pdfView&&pdfView.sel)return;const m=cur();e.preventDefault();e.clipboardData.setData('text/plain',TXT);take();removeMark(E.sel);toast('已剪下'+nm(m)+'，按 Ctrl+V 貼上');});
  document.addEventListener('paste',e=>{if(!E.on||typing()||!clip)return;const t=e.clipboardData;if(t.files.length||t.getData('text/plain')!==TXT)return;e.preventDefault();e.stopImmediatePropagation();put();},true);
  /* ---------- 放到其他頁 ---------- */
  async function spread(i,idx,to){const it=A.items[i],m=it&&it.marks&&it.marks[idx];if(!m||!CAN.test(m.k))throw new Error('先選頁面上的一個東西');if(m.k==='fld')throw new Error('表單欄位的名字不能重複，請用複製貼上（會自動改名）');
    const gp=m.gp||'g'+Date.now().toString(36),S=await base(it),set=new Set(to),L=[];it.marks=it.marks.map(x=>x===m?{...x,gp}:x);
    for(const j of set){if(j===i||!A.items[j])continue;const q=A.items[j],D=await base(q);L.push([q,{...shift(m,S,D),gp}]);}
    for(const[q,n]of L)q.marks=[...(q.marks||[]).filter(x=>x.gp!==gp),n];A._lbl=nm(m)+'放到 '+(L.length+1)+' 頁';return L.length+1;}
  const gone=gp=>{let n=0;for(const it of A.items){const a=it.marks||[],b=a.filter(x=>x.gp!==gp);if(b.length!==a.length){it.marks=b;n++;}}return n;};
  const all=()=>A.items.map((_,i)=>i),picked=()=>A.items.map((x,i)=>A.sel.has(x.id)?i:-1).filter(i=>i>=0);
  async function doSpread(to){const m=cur();if(!m)return;try{const n=await spread(E.i,E.sel,to);commit();drawEditor(false);toast(nm(m)+'已放到 '+n+' 頁同一個位置。要換位置：拖好這一個，再放一次');}catch(e){toast(e.message);}}
  reg('mark.toPages','把頁面上放的東西放到其他頁的同一個位置（再放一次會換掉舊的）','page（頁碼）, index（第幾個，從 1 開始，預設最後一個）, pages（預設 "all"，也可以 "2-5"）',async a=>{const[i,it]=itemAt(a.page);const k=a.index?+a.index-1:(it.marks||[]).length-1;return{pages:await spread(i,k,pagesOf(a.pages||'all'))};});
  reg('mark.removeAll','把「放到每一頁」的東西從每一頁拿掉','page, index',a=>{const[,it]=itemAt(a.page),m=(it.marks||[])[a.index?+a.index-1:(it.marks||[]).length-1];if(!m||!m.gp)throw new Error('這個只在這一頁，請用 mark.delete');gone(m.gp);});
  /* ---------- 右鍵 ---------- */
  /* 右鍵、拖完馬上再按，都不可以被算成「點兩下」（以前會跳出留言視窗） */
  {let x=0,y=0;addEventListener('pointerdown',e=>{x=e.clientX;y=e.clientY;if(E.on&&e.button&&e.target.closest&&pg.contains(e.target)&&e.target.closest('.mk,[data-ri],[data-si],.mkm'))e.stopImmediatePropagation();},true);
    addEventListener('pointerup',e=>{if(E.on&&Math.hypot(e.clientX-x,e.clientY-y)>3)E.rstLast=E.shpLast=E.ftxLast=null;},true);}
  const close=()=>{const m=$('#pgMenu');if(m)m.remove();};$('#edScroll').addEventListener('scroll',close,{passive:true});
  pg.addEventListener('contextmenu',e=>{if(e.target.closest('input,textarea,select,#edPop')||!E.cssBase)return;e.preventDefault();close();const h=e.target.closest('.mk,[data-ri],[data-si],.mkm'),at=toPage(e),it=A.items[E.i];
    if(h){const i=+(h.dataset.i!=null?h.dataset.i:h.dataset.ri!=null?h.dataset.ri:h.dataset.si);if(i>=0&&it.marks[i]&&E.sel!==i){E.sel=i;renderMarksDom();}}else if(!(window.pdfView&&pdfView.sel)&&E.sel>=0){E.sel=-1;renderMarksDom();}
    const m=el('div');m.id='pgMenu';const b=(x,k,f,dis)=>{const n=el('button');n.append(el('span','',x),el('i','',k||''));n.disabled=!!dis;n.onclick=()=>{close();f();};m.append(n);},hr=()=>m.append(el('hr')),c=h&&cur(),n=A.items.length,sel=picked();
    if(c){b('剪下','Ctrl+X',()=>{take();removeMark(E.sel);});b('複製','Ctrl+C',()=>{take();toast('已複製'+nm(c)+'，換到別頁按右鍵或 Ctrl+V 貼上');});b('貼上','Ctrl+V',()=>put(),!clip);hr();
      if(n>1&&c.k!=='fld'){b(c.gp?'其他頁也移到這裡':'放到每一頁','',()=>doSpread(c.gp?A.items.map((x,i)=>(x.marks||[]).some(q=>q.gp===c.gp)?i:-1).filter(i=>i>=0):all()));if(!c.gp&&sel.length>1&&sel.length<n)b('放到選的 '+sel.length+' 頁','',()=>doSpread(sel));if(!c.gp)b('放到指定的頁…','',async()=>{const v=await rabyAsk('放到哪幾頁？（例如 2-5,8）','1-'+n);if(!v)return;let L;try{L=pagesOf(v);}catch(x){return toast(x.message);}if(L.length)doSpread(L);});if(c.gp)b('從每一頁拿掉','',()=>{gone(c.gp);E.sel=-1;A._lbl='從每一頁拿掉'+nm(c);commit();drawEditor(false);toast('已從每一頁拿掉');});hr();}
      const ord=(f)=>()=>{const a=it.marks.slice(),x=a.splice(E.sel,1)[0];if(f)a.push(x);else a.unshift(x);setMarks(a);E.sel=f?a.length-1:0;A._lbl='改上下順序';commit();after(x);};if((it.marks||[]).length>1){b('移到最上面','',ord(1));b('移到最下面','',ord(0));hr();}
      b('刪除','Delete',()=>removeMark(E.sel));}
    else{if(window.pdfView&&pdfView.sel){b('複製','Ctrl+C',()=>{const x=$('#selBar button');if(x)x.click();});hr();}b('貼到這裡','Ctrl+V',()=>put(at),!clip);if(h&&E.sel>=0){hr();b('刪除','Delete',()=>removeMark(E.sel));}else{hr();b('加文字','T',()=>{setMode('text');addTextAt(at);});b('便利貼','N',()=>{setMode('note');addNoteAt(at);});b('蓋章…','',()=>openStamp());b('簽名…','',()=>openSig());}}
    document.body.append(m);const r=m.getBoundingClientRect();m.style.left=Math.max(6,Math.min(e.clientX,innerWidth-r.width-6))+'px';m.style.top=Math.max(6,Math.min(e.clientY,innerHeight-r.height-6))+'px';});
  /* ---------- Alt 拖曳＝複製一個 ---------- */
  addEventListener('pointerdown',e=>{if(!E.on||!e.altKey||e.button||!E.cssBase||E.pop)return;const h=e.target.closest&&e.target.closest('.mk,[data-ri],[data-si]');if(!h||!pg.contains(h)||e.target.closest('button')||e.target.dataset.rz)return;const i=+(h.dataset.i!=null?h.dataset.i:h.dataset.ri!=null?h.dataset.ri:h.dataset.si),it=A.items[E.i],m=it.marks&&it.marks[i];if(!m||!CAN.test(m.k))return;
    const{gp,...o}=m,c=fresh(o),p0=JSON.stringify(mid(m)),x0=e.clientX,y0=e.clientY;let put=false;const mv=x=>{if(put||Math.hypot(x.clientX-x0,x.clientY-y0)<3)return;put=true;const L=A.items[E.i].marks;setMarks([...L,{...c,...(gp?{gp}:{})}],true);A.items[E.i].marks=A.items[E.i].marks.map((q,j)=>{if(j!==i||!gp)return q;const{gp:_,...z}=q;return z;});},
      up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);if(put){const a=A.items[E.i].marks;if(JSON.stringify(mid(a[i]))===p0)setMarks(a.slice(0,-1),true);else A._lbl='複製'+nm(m);setTimeout(()=>{if(E.on)renderMarksDom();},0);}};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  /* ---------- 蓋章視窗：現成的章、每一頁都蓋 ---------- */
  const d=$('#dStamp');if(d&&window.pdfRst){const row=el('div','row rstRow');row.style.cssText='flex-wrap:wrap;gap:6px';row.append(el('label','','現成的'));const all2=el('label','chk'),ck=el('input');ck.type='checkbox';ck.id='stAll';const tx=el('span','','每一頁都蓋');all2.append(ck,' ',tx);
    pdfRst.KINDS.forEach(([k,t,c])=>{const b=el('button','',t);b.type='button';b.style.cssText=`color:${c};background:#fff;border:1.5px solid ${c};font-weight:700;padding:4px 10px`;b.title='蓋「'+t+'」（帶日期）';b.onclick=async()=>{d.close();const ct=viewCenter();if(E.mode!=='move')setMode('move');pdfRst.add(E.i,pdfRst.make({kind:k,cx:ct[0],cy:ct[1]}));await wide();toast((ck.checked?'已蓋到每一頁，':'')+'可以拖曳位置；點兩下寫留言，Delete 刪除');};row.append(b);});
    const f=d.querySelector('.tp[data-t="make"]');f.prepend(row);const foot=d.querySelector('.foot .grow');foot.before(all2);
    const wide=async()=>{if(!ck.checked)return;const s=picked(),to=s.length>1?s:all();try{await spread(E.i,E.sel,to);commit();drawEditor(false);}catch(e){toast(e.message);}};
    const _o=openStamp;openStamp=function(){const r=_o.apply(this,arguments),n=A.items.length,s=picked();all2.hidden=n<2;ck.checked=false;tx.textContent=s.length>1&&s.length<n?'選的 '+s.length+' 頁都蓋':'每一頁都蓋';return r;};
    const _p=placeLib;placeLib=function(item,where,ii){const a=ck.checked&&ii==null&&item.kind==='stamp',r=_p.apply(this,arguments);if(a)wide().then(()=>toast('已蓋到每一頁的同一個位置。要換位置：拖好這一個，按右鍵「其他頁也移到這裡」'));return r;};}
  window.pdfMark={take,put,spread,gone,cur};
  if(window.RABY_KEYS)RABY_KEYS.push(['Ctrl+C／V（選到簽名、印章…）','複製到別頁，位置一樣'],['Alt 拖曳簽名、印章','複製一個']);
})();
