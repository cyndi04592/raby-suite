'use strict';
/* v568 修圖：一份檔案放好幾個畫板（貼文、限動、橫幅放在一起做）。window.psBoard
   畫板＝有 `ab:{bg}` 的群組圖層；範圍直接用群組自己的 x、y（中心）、w、h，所以裁切、改尺寸、平移整份的程式不用另外處理。bg＝底色，null＝透明。
   畫的時候（ps.js renderList 呼叫 paint）先鋪底色，裡面的圖層只露出畫板範圍內的部分；畫板外面是空的。
   畫布永遠剛好包住所有畫板：commit 時 tidy() 會把畫布撐大或縮小（畫面看起來不會跳）。
   圖層屬於哪個畫板＝parent 往上找到的畫板（of）；拖到別的畫板上面就自動換過去（nest），新圖層放進目前的畫板（place）。
   「做出其他尺寸」用 relayout() 排好，變成新的畫板，每一層都可以再改；同一層在各尺寸有一樣的 vk 編號，改字、換圖、換顏色會一起改（sync），位置和大小各自獨立。S.doc.vkOff＝true 就不一起改。 */
window.psBoard=(function(){
  const GAP=80,MAX=16000,AREA=1.6e8;let _reframe=null,_relayout=null;
  const all=()=>S.layers.filter(l=>l.ab),any=()=>S.layers.some(l=>l.ab),byId=id=>S.layers.find(l=>l.id===id);
  const rc=b=>({x:b.x-b.w/2,y:b.y-b.h/2,w:b.w,h:b.h}),inR=(r,p)=>p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.w&&p.y<=r.y+r.h;
  const setR=(b,r)=>{b.w=r.w;b.h=r.h;b.x=r.x+r.w/2;b.y=r.y+r.h/2;};
  function of(l){for(let q=l,n=0;q&&n++<20;q=q.parent&&byId(q.parent))if(q.ab)return q;return null;}
  const at=p=>{const A=all();for(let i=A.length-1;i>=0;i--)if(A[i].visible&&inR(rc(A[i]),p))return A[i];return null;};
  /* 目前的畫板：選到的圖層所在的，沒選就是畫面中間那個 */
  function cur(){if(!any())return null;const b=of(sel());if(b)return b;const r=$('#stage').getBoundingClientRect(),c={x:(r.width/2-S.panX)/S.zoom,y:(r.height/2-S.panY)/S.zoom};return at(c)||all().map(q=>[Math.hypot(q.x-c.x,q.y-c.y),q]).sort((a,b)=>a[0]-b[0])[0][1];}
  /* 圖層要對齊、填滿的範圍：在畫板裡就是畫板，不然整張 */
  const box=l=>{const b=l?of(l):cur();return b?rc(b):{x:0,y:0,w:S.doc.w,h:S.doc.h};};
  const out=(l,p)=>{const b=of(l);return !!b&&b!==l&&!inR(rc(b),p);};

  /* ---- 畫 ---- */
  function paint(c,cv,k,l,mem){const r=rc(l),adj=descOf(l).some(q=>q.type==='adjust'&&q.visible),iso=adj||l.opacity<1||l.blend!=='source-over'||amOn(l);
    c.save();c.beginPath();c.rect(r.x,r.y,r.w,r.h);c.clip();const fill=x=>{if(l.ab.bg){x.fillStyle=l.ab.bg;x.fillRect(r.x,r.y,r.w,r.h);}};
    if(!iso){fill(c);renderList(c,cv,k,mem);}
    else{const[t,x]=subCv(cv,k);fill(x);renderList(x,t,k,mem);if(amOn(l)){x.globalCompositeOperation='destination-in';x.drawImage(l.amask,...amAt(l),S.doc.w,S.doc.h);x.globalCompositeOperation='source-over';}putSub(c,t,l.opacity,l.blend);}
    c.restore();}
  /* 畫面：畫板外面不是「透明的圖」，只是桌面，所以格子只鋪在畫板裡 */
  function back(c,chk){for(const b of all()){if(!b.visible)continue;const r=rc(b),a=toScr(r);c.fillStyle=chk;c.fillRect(a.x,a.y,r.w*S.zoom,r.h*S.zoom);}}
  const LH=18;
  function label(c,b){c.font='12px system-ui,sans-serif';const r=rc(b),a=toScr(r),t=b.name+'　'+Math.round(b.w)+'×'+Math.round(b.h);let s=t;const mw=Math.max(40,r.w*S.zoom);if(c.measureText(s).width>mw)s=b.name;while(s.length>2&&c.measureText(s).width>mw)s=s.slice(0,-2)+'…';return{s,x:a.x,y:a.y-LH-2,w:Math.min(mw,c.measureText(s).width+6),h:LH};}
  const HP=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
  const hpts=b=>{const r=rc(b);return HP.map(([hx,hy])=>({hx,hy,...toScr({x:r.x+r.w*(hx+1)/2,y:r.y+r.h*(hy+1)/2})}));};
  const PL=[[1,0],[-1,0],[0,1],[0,-1]],plus=b=>{const r=rc(b);return PL.map(([dx,dy])=>{const q=toScr({x:b.x+dx*r.w/2,y:b.y+dy*r.h/2});return{dx,dy,x:q.x+dx*24,y:q.y+dy*(dy<0?38:24)};});};
  const one=()=>{const l=sel();return l&&l.ab&&!(S.multi&&S.multi.length)?l:null;};
  function draw(c){if(!any())return;const S1=one(),C=of(sel());c.save();c.textBaseline='middle';
    for(const b of all()){if(!b.visible)continue;const r=rc(b),a=toScr(r),on=b===S1;c.strokeStyle=on?'#4da3ff':'#0009';c.lineWidth=on?1.5:1;c.strokeRect(a.x-.5,a.y-.5,r.w*S.zoom+1,r.h*S.zoom+1);const L=label(c,b);c.fillStyle=on||b===C?'#7cbcff':'#a3a7b3';c.fillText(L.s,L.x+1,L.y+LH/2);}
    if(S1&&!S1.locked&&(S.tool==='move'||S.tool==='board')){c.fillStyle='#fff';c.strokeStyle='#4da3ff';c.lineWidth=1.5;for(const h of hpts(S1)){c.beginPath();c.rect(h.x-4.5,h.y-4.5,9,9);c.fill();c.stroke();}
      if(S.tool==='board'&&!drag)for(const q of plus(S1)){c.beginPath();c.arc(q.x,q.y,10,0,7);c.fillStyle='#4da3ff';c.fill();c.strokeStyle='#fff';c.beginPath();c.moveTo(q.x-5,q.y);c.lineTo(q.x+5,q.y);c.moveTo(q.x,q.y-5);c.lineTo(q.x,q.y+5);c.stroke();}}
    if(drag&&drag.mode==='abnew'&&drag.r){const a=toScr(drag.r);c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.strokeRect(a.x,a.y,drag.r.w*S.zoom,drag.r.h*S.zoom);}
    c.restore();}

  /* ---- 滑鼠 ---- */
  const labAt=(mx,my)=>{const A=all();for(let i=A.length-1;i>=0;i--){if(!A[i].visible)continue;const L=label(vctx,A[i]);if(mx>=L.x-2&&mx<=L.x+L.w+2&&my>=L.y&&my<=L.y+L.h+2)return A[i];}return null;};
  const hit=(mx,my)=>{const b=one();if(!b||b.locked)return null;const near=window.rabyTch?22:9;if(S.tool==='board')for(const q of plus(b))if(Math.hypot(q.x-mx,q.y-my)<=Math.max(11,near))return{plus:q};let r=null,d0=near;for(const h of hpts(b)){const d=Math.hypot(h.x-mx,h.y-my);if(d<d0){d0=d;r=h;}}return r;};
  function dragBoard(b,p,e){const T=[b],D=[...new Set(blockOf(b))],ls=D.filter(l=>(boxy(l)||l.ab)&&!l.lockPos);drag={mode:'move',p0:p,main:b,l0:{x:b.x,y:b.y},moved:false,dup:e.altKey,last:{x:0,y:0},ls,masks:D.filter(l=>l.amask),others:ls.filter(o=>o!==b).map(o=>({o,x:o.x,y:o.y})),board:true,T};}
  /* 回傳 true＝處理好了 */
  function down(e,p){if(!any()&&S.tool!=='board')return false;const r=view.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,h=hit(mx,my);
    if(h&&h.plus){act(()=>beside(one(),h.plus.dx,h.plus.dy,e.altKey));return true;}
    if(h){const b=one();drag={mode:'absize',b,h,r0:rc(b),moved:false};return true;}
    const lb=labAt(mx,my),S1=one();
    if(lb){if(e.shiftKey){toggleMulti(lb.id);return true;}if(S1!==lb)select(lb.id);if(!lb.locked)dragBoard(lb,p,e);return true;}
    if(S.tool==='board'){const b=at(p);if(b){if(b!==S1)select(b.id);if(!b.locked)dragBoard(b,p,e);}else drag={mode:'abnew',p0:p,r:null,moved:false};return true;}
    if(S1&&inR(rc(S1),p)&&!S1.locked&&!e.shiftKey&&!hitLayer(p)){dragBoard(S1,p,e);return true;}return false;}
  const ev=v=>Math.round(v);
  function move(d,p,e){if(d.mode==='abnew'){let w=p.x-d.p0.x,h=p.y-d.p0.y;if(e.shiftKey){const m=Math.max(Math.abs(w),Math.abs(h));w=Math.sign(w||1)*m;h=Math.sign(h||1)*m;}d.r={x:ev(Math.min(d.p0.x,d.p0.x+w)),y:ev(Math.min(d.p0.y,d.p0.y+h)),w:ev(Math.abs(w)),h:ev(Math.abs(h))};d.moved=true;$('#sHint').textContent='新畫板 '+d.r.w+' × '+d.r.h;dirtyView=true;return;}
    const{r0,h,b}=d;let x0=r0.x,y0=r0.y,x1=r0.x+r0.w,y1=r0.y+r0.h;if(h.hx<0)x0=Math.min(p.x,x1-8);if(h.hx>0)x1=Math.max(p.x,x0+8);if(h.hy<0)y0=Math.min(p.y,y1-8);if(h.hy>0)y1=Math.max(p.y,y0+8);
    if(e.shiftKey&&h.hx&&h.hy){const k=Math.max((x1-x0)/r0.w,(y1-y0)/r0.h);if(h.hx<0)x0=x1-r0.w*k;else x1=x0+r0.w*k;if(h.hy<0)y0=y1-r0.h*k;else y1=y0+r0.h*k;}
    x0=ev(x0);y0=ev(y0);setR(b,{x:x0,y:y0,w:Math.max(8,ev(x1)-x0),h:Math.max(8,ev(y1)-y0)});d.moved=true;$('#sHint').textContent='畫板 '+b.w+' × '+b.h;dirty();refreshProps();}
  /* 放開；回傳 true＝自己存好步驟了 */
  function end(d){if(d.mode==='abnew'){if(!d.r||d.r.w<16||d.r.h<16){if(!d.moved)select(null);dirtyView=true;return true;}act(()=>add({...d.r}));return true;}
    if(d.mode==='absize'){S._lbl='改畫板大小';return false;}if(d.board&&d.main){const b=d.main,dx=ev(b.x-b.w/2)-(b.x-b.w/2),dy=ev(b.y-b.h/2)-(b.y-b.h/2);d.ls.forEach(l=>{l.x+=dx;l.y+=dy;});S._lbl='移動畫板';}return false;}
  function cursor(mx,my,p){if(!any()&&S.tool!=='board')return null;const h=hit(mx,my);if(h)return h.plus?'pointer':h.hx&&h.hy?(h.hx*h.hy>0?'nwse-resize':'nesw-resize'):h.hx?'ew-resize':'ns-resize';if(labAt(mx,my))return'move';if(S.tool==='board')return at(p)?'move':'crosshair';return null;}
  function dbl(e){const r=view.getBoundingClientRect(),b=any()&&labAt(e.clientX-r.left,e.clientY-r.top);if(!b)return false;focus(b);return true;}
  function focus(b){const r=$('#stage').getBoundingClientRect(),m=innerWidth<=820?28:90;S.zoom=clamp(Math.min((r.width-m)/b.w,(r.height-m)/b.h),.02,16);S.panX=r.width/2-b.x*S.zoom;S.panY=r.height/2-b.y*S.zoom;dirtyView=true;}

  /* ---- 圖層屬於哪個畫板 ---- */
  function into(l,b){const blk=blockOf(l);S.layers=S.layers.filter(x=>!blk.includes(x));l.parent=b?b.id:null;const m=b?blockOf(b):null,i=m?Math.max(...m.map(idxOf))+1:S.layers.length;S.layers.splice(i,0,...blk);}
  /* 拖曳中：中心跑到別的畫板上＝換過去；完全離開自己的畫板＝放在外面 */
  function nest(d){if(!any()||d.board)return;let ch=false;for(const l of psMT.tops()){if(l.ab||l.type==='adjust')continue;const pa=l.parent&&byId(l.parent);if(pa&&!pa.ab)continue;const q=lBox(l);if(!q)continue;const t=at({x:q.x+q.w/2,y:q.y+q.h/2});
      if(t&&t!==pa){into(l,t);if(l.clip)l.clip=false;ch=true;}else if(!t&&pa){const r=rc(pa);if(q.x>=r.x+r.w||q.y>=r.y+r.h||q.x+q.w<=r.x||q.y+q.h<=r.y){into(l,null);if(l.clip)l.clip=false;ch=true;}}}
    if(ch){d.sg=null;buildLayers();}}
  /* 新圖層：放進目前（或點下去的那個）畫板；預設放在整張中間的改放畫板中間 */
  function place(l,i){if(!any()||l.ab)return i;const s=sel(),dflt=Math.abs(l.x-S.doc.w/2)<.01&&Math.abs(l.y-S.doc.h/2)<.01,b=dflt?(s&&s.ab?s:cur()):boxy(l)?at(l)||of(l):cur();if(!b)return i;const r=rc(b);
    if(of(l)!==b){l.parent=b.id;const m=blockOf(b).filter(x=>x!==l);i=Math.max(...m.map(idxOf))+1;}
    if(dflt&&boxy(l)){const full=l.w>=S.doc.w-1&&l.h>=S.doc.h-1;if(l.type==='shape'&&full){l.w=r.w;l.h=r.h;}else if(l.type==='image'&&full)return i;/* 空白圖層＝整張大小，照原位 */else if(l.type!=='text'){const k=Math.min(1,r.w/l.w,r.h/l.h);l.w*=k;l.h*=k;}l.x=b.x;l.y=b.y;}
    return i;}

  /* 從別的畫板拷貝過來的：放在目前畫板裡一樣的位置 */
  function paste(l){if(!any())return;const f=at(l),t=cur();if(!t||!f||f===t)return;const a=rc(f),b=rc(t);l.x+=b.x-a.x;l.y+=b.y-a.y;}
  /* 刪畫板＝連裡面的一起刪 */
  function drop(b){const m=new Set(blockOf(b));S.layers=S.layers.filter(l=>!m.has(l));m.forEach(l=>cache.delete(l.id));S._lbl='刪除畫板';}

  /* ---- 畫布跟著畫板 ---- */
  function union(){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const l of S.layers){if(l.parent||l.type==='adjust')continue;const q=l.ab?rc(l):lBox(l);if(!q)continue;x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x+q.w);y1=Math.max(y1,q.y+q.h);}return{x:Math.floor(x0+.001),y:Math.floor(y0+.001),x1:Math.ceil(x1-.001),y1:Math.ceil(y1-.001)};}
  function refit(){if(!any())return;const u=union(),w=u.x1-u.x,h=u.y1-u.y;if(!u.x&&!u.y&&w===S.doc.w&&h===S.doc.h)return;if(w>MAX||h>MAX||w*h>AREA)throw new Error('畫板排得太開，整份超過能處理的大小，請把畫板拉近一點');
    const s=S.selA;_reframe(u.x,u.y,w,h,MAX);S.panX+=u.x*S.zoom;S.panY+=u.y*S.zoom;if(s&&!u.x&&!u.y&&s.kind!=='mask')S.selA=s;}
  function tidy(){if(!any()||S.aiHold||S.warp||S.liq||S.pup||S.mw||S.crop)return;try{refit();}catch(e){const h=hist[hi];if(h){const m=new Map(h.layers.map(l=>[l.id,l]));for(const l of S.layers){const o=m.get(l.id);if(o)Object.assign(l,{x:o.x,y:o.y,w:o.w,h:o.h});}}toast(e.message);}}

  /* ---- 一起改：各尺寸裡同一個東西（vk 一樣） ---- */
  const TX=['text','font','weight','italic','color','stroke','rich','ul','caps','ts'],SH=['fill','fillOn','stroke','kind','vp','sides','inner'];
  function sync(){if(!any()||S.doc.vkOff)return 0;const h=hist[hi];if(!h)return 0;const old=new Map(h.layers.map(l=>[l.id,l]));let n=0;const done=new Set(),same=(a,b)=>a===b||(a&&b&&typeof a==='object'&&!(a instanceof HTMLCanvasElement)&&JSON.stringify(a)===JSON.stringify(b));
    for(const l of S.layers){if(!l.vk||done.has(l.vk))continue;const o=old.get(l.id);if(!o||o.vk!==l.vk||o.type!==l.type)continue;const K=l.type==='text'?TX:l.type==='shape'?SH:l.type==='image'?['bmp']:[],ch=K.filter(k=>!same(l[k],o[k]));if(!ch.length)continue;done.add(l.vk);
      for(const q of S.layers){if(q===l||q.vk!==l.vk||q.type!==l.type||q.locked)continue;if(ch.includes('bmp')){if(q.bmp!==o.bmp&&(q.bmp.width!==l.bmp.width||q.bmp.height!==l.bmp.height||q.bmp!==o.bmp))continue;const k=Math.sqrt(q.w*q.h/(l.bmp.width*l.bmp.height));if(Math.abs(q.w/q.h/(l.bmp.width/l.bmp.height)-1)>.01){q.w=l.bmp.width*k;q.h=l.bmp.height*k;}if(q.mask&&(q.mask.width!==l.bmp.width||q.mask.height!==l.bmp.height))q.mask=null;q.bmp=l.bmp;n++;continue;}
        for(const k of ch){const v=l[k];if(v===undefined)delete q[k];else q[k]=v&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v;}
        if(q.type==='text'){if(ch.includes('text')&&q.name===o.name){q.name=l.name;q._an=l._an;}delete q.tc;const c=q.align==='left'?q.x-q.w/2:q.align==='right'?q.x+q.w/2:q.x;measureText(q);q.x=q.align==='left'?c+q.w/2:q.align==='right'?c-q.w/2:c;}n++;}}
    if(n)syncN=n;return n;}
  let syncN=0;

  /* ---- 新增、複製、做出其他尺寸 ---- */
  const guard=()=>{if(outK()>1)throw new Error('印刷大尺寸、超大圖的檔案不能放畫板，請另開一份一般尺寸的');};
  const nextName=()=>{let i=1;const N=new Set(all().map(b=>b.name));while(N.has('畫板 '+i))i++;return'畫板 '+i;};
  const mkB=o=>newLayer('group',{name:o.name||nextName(),open:true,ab:{bg:o.bg===undefined?'#ffffff':o.bg},w:o.w,h:o.h,x:o.x+o.w/2,y:o.y+o.h/2});
  /* 把現在這張變成第一個畫板 */
  function convert(name){if(any())return cur();guard();const b=mkB({name,x:0,y:0,w:S.doc.w,h:S.doc.h,bg:S.doc.bgOn?S.doc.bg:null});S.layers.forEach(l=>{if(!l.parent)l.parent=b.id;});S.layers.unshift(b);S.doc={...S.doc,bgOn:false,user:true};S.sel=b.id;S.multi=[];S.noWelcome=true;return b;}
  const chk=(w,h)=>{w=Math.round(+w);h=Math.round(+h);if(!(w>=8&&h>=8&&w<=MAX&&h<=MAX))throw new Error('畫板大小要在 8 到 '+MAX+' 像素之間');return[w,h];};
  /* 空位：接在右邊，太寬就換下一排 */
  function spot(w,h){const A=all().map(rc);if(!A.length)return{x:0,y:0};const x0=Math.min(...A.map(r=>r.x)),yT=Math.max(...A.map(r=>r.y+r.h)),last=rc(all().at(-1)),row=A.filter(r=>r.y<last.y+1&&r.y+r.h>last.y);let x=Math.max(...row.map(r=>r.x+r.w))+GAP;if(x+w-x0<=Math.max(8000,w))return free({x,y:last.y,w,h})?{x,y:last.y}:{x:Math.max(...A.map(r=>r.x+r.w))+GAP,y:last.y};return{x:x0,y:yT+GAP};}
  const free=r=>!all().some(b=>{const q=rc(b);return r.x<q.x+q.w+1&&q.x<r.x+r.w+1&&r.y<q.y+q.h+1&&q.y<r.y+r.h+1;});
  function add(o){guard();if(!any())convert();const[w,h]=chk(o.w,o.h),p=o.x!=null&&o.y!=null?{x:Math.round(o.x),y:Math.round(o.y)}:spot(w,h),b=mkB({name:o.name,bg:o.bg,w,h,...p});S.layers.push(b);S.sel=b.id;S.multi=[];S.noWelcome=true;refit();S._lbl='新增畫板';return b;}
  function beside(b,dx,dy,copy){const r=rc(b);let x=r.x+dx*(r.w+GAP),y=r.y+dy*(r.h+GAP);for(let n=0;n<40&&!free({x,y,w:r.w,h:r.h});n++){x+=dx*(r.w+GAP);y+=dy*(r.h+GAP);}if(!copy)return add({x,y,w:r.w,h:r.h,bg:b.ab.bg});return dup(b,x-r.x,y-r.y);}
  function dup(b,dx,dy){const N=psMT.dup([b.id])[0];if(dx==null){const p=spot(b.w,b.h);dx=p.x-(b.x-b.w/2);dy=p.y-(b.y-b.h/2);}blockOf(N).forEach(l=>{l.x+=dx;l.y+=dy;if(l.amask){const c=big(l.amask,dx,dy);l.amask=c;}});S.sel=N.id;S.multi=[];refit();S._lbl='複製畫板';return N;}
  /* 調整範圍（跟畫布同大）搬到畫布外面會被切掉，先記位移，等畫布撐大再貼 */
  const big=(m,dx,dy)=>{const w=S.doc.w,h=S.doc.h,x1=Math.max(w,Math.ceil(w+dx)),y1=Math.max(h,Math.ceil(h+dy)),c=mk(w,h);if(dx>=0&&dy>=0&&(x1>w||y1>h)){const u=union();if(u.x>=0&&u.y>=0){_reframe(0,0,Math.min(MAX,x1),Math.min(MAX,y1),MAX);const c2=mk(S.doc.w,S.doc.h);c2.getContext('2d').drawImage(m,dx,dy);return c2;}}c.getContext('2d').drawImage(m,dx,dy);return c;};
  const findS=v=>{if(v&&v.w)return[v.w,v.h,v.name||''];const m=/^\s*(\d+)\s*[x×*]\s*(\d+)\s*$/.exec(v);if(m)return[+m[1],+m[2],''];const s=SIZES.find(q=>q[2]===v||q[3]===v);if(!s)throw new Error('沒有這個尺寸：'+v+'（可用：'+SIZES.map(q=>q[2]).join('、')+'，或 1080x1920）');return s;};
  /* 一個畫板 → 其他尺寸的畫板 */
  function fromSizes(b,sizes){guard();if(!any())b=convert();b=b||cur();if(!descOf(b).length)throw new Error('這個畫板是空的，先放東西再做其他尺寸');const L=sizes.map(findS).map(s=>{const[w,h]=chk(s[0],s[1]);return[w,h,s[2]||w+'×'+h];}),made=[];
    descOf(b).forEach(l=>{if(boxy(l)&&!l.vk)l.vk=l.id;});
    for(const[w,h,nm]of L){const p=spot(w,h),n=mkB({name:nm,bg:b.ab.bg,w,h,...p});S.layers.push(n);refit();const r=rc(b),R=rc(n),D0=S.doc,src=descOf(b).slice().sort((x,y)=>idxOf(x)-idxOf(y)).map(l=>{const q=cp(l);q.x-=r.x;q.y-=r.y;if(q.parent===b.id)q.parent=null;q.amask=null;return q;});let q;
      S.doc={...D0,w:r.w,h:r.h};try{q=_relayout(w,h,src);}finally{S.doc=D0;}
      const m=new Map();q.layers.forEach((l,i)=>{const o=byId(src[i].id);m.set(o.id,l.id=uid++);l.x+=R.x;l.y+=R.y;delete l.lk;if(o.amask){const c=mk(S.doc.w,S.doc.h);c.getContext('2d').drawImage(o.amask,r.x,r.y,r.w,r.h,R.x,R.y,R.w,R.h);l.amask=c;}if(l.so&&l.so.box){/* 智慧型物件的位置換算到新的地方 */const B=l.so.box,kx=l.w/B.w,ky=l.h/B.h;if(l.so.pts)l.so={...l.so,pts:l.so.pts.map(z=>({x:l.x+(z.x-o.x)*kx,y:l.y+(z.y-o.y)*ky})),box:{x:l.x,y:l.y,w:l.w,h:l.h}};}});
      q.layers.forEach((l,i)=>{l.parent=src[i].parent?m.get(src[i].parent):n.id;});S.layers.splice(idxOf(n)+1,0,...q.layers);made.push(n);}
    S.sel=b.id;S.multi=[];S._lbl='做出其他尺寸';return made;}

  /* ---- 匯出 ---- */
  function render(b,k,white){const r=rc(b),v=b.visible;b.visible=true;try{return psPrint.tile(k,Math.round(r.x*k),Math.round(r.y*k),Math.max(1,Math.round(r.w*k)),Math.max(1,Math.round(r.h*k)),white);}finally{b.visible=v;}}
  const EXT={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'},FM={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
  async function exportAll(o){o=o||{};if(!any())throw new Error('這份沒有畫板');const L=o.boards?o.boards.map(find):all().filter(b=>b.visible);if(!L.length)throw new Error('沒有看得到的畫板');const k=clamp(+o.scale||1,.1,8),nm=o.name||'raby-ps',f=String(o.format||'png').toLowerCase(),safe=s=>String(s).replace(/[\\/:*?"<>|]/g,'_').trim()||'畫板',used={};
    for(const b of L)if(b.w*k*b.h*k>1.6e8)throw new Error('「'+b.name+'」放大後太大，請選小一點的倍率');
    const name=b=>{let n=safe(b.name);used[n]=(used[n]||0)+1;return used[n]>1?n+'-'+used[n]:n;},step=()=>new Promise(r=>setTimeout(r,10));let files=[];
    try{if(f.startsWith('pdf')){const cv=[];for(const b of L){cv.push(render(b,k,false));await step();}const blob=await rabySvgPdf.image(cv,{cmyk:f==='pdf-cmyk',ppi:(S.doc.ppi||+o.ppi||300)*k});files=[{name:nm+'.pdf',blob}];}
      else{const t=FM[f]||(EXT[f]?f:'image/png');for(const b of L){const cv=render(b,k,t==='image/jpeg'),blob=await new Promise(r=>cv.toBlob(r,t,o.quality||.92));if(!blob)throw new Error('「'+b.name+'」做不出來，圖片可能太大');files.push({name:nm+'-'+name(b)+'.'+EXT[t],blob,w:cv.width,h:cv.height});cv.width=cv.height=1;await step();}}}
    finally{cache.clear();dirty();}
    if(o.noDownload)return files;if(files.length>1){download(await rabyZip(files),nm+'-'+files.length+' 個畫板.zip');toast('已匯出 '+files.length+' 個畫板，打包成一個 ZIP');}else{download(files[0].blob,files[0].name);toast('已匯出 '+(f.startsWith('pdf')?L.length+' 頁 PDF':files[0].w+'×'+files[0].h));}return files;}
  function find(v){if(v==null)return cur();const b=S.layers.find(l=>l.ab&&(l.id===+v||l.name===v));if(!b)throw new Error('找不到畫板：'+v);return b;}

  /* ---- 介面 ---- */
  function act(f){try{const r=f();commit();buildLayers();buildProps();dirty();return r;}catch(e){toast(e.message);dirty();}}
  const PRE=()=>SIZES.map(s=>[s[2]+' '+s[0]+'×'+s[1],s]);
  /* 勾尺寸 */
  function sizesUI(b){if(any()&&!b)b=cur();const d=document.createElement('dialog');d.id='dBoard';d.className='rabyDlg';d.innerHTML='<h3 style="margin:0 0 6px">做出其他尺寸的畫板</h3><p style="margin:0 0 10px;color:var(--mut);font-size:13px;max-width:380px">照這張的設計自動重排，每一張都能再改。之後改字、換圖、換顏色，其他尺寸會一起改。</p><div class="g" style="display:grid;gap:8px"></div><div class="foot" style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button type="button" class="c">取消</button><button type="button" class="pri ok">做出來</button></div>';
    const g=d.querySelector('.g'),bw=b?b.w:S.doc.w,bh=b?b.h:S.doc.h,cs=SIZES.map(s=>{const l=document.createElement('label');l.style.cssText='display:flex;gap:8px;align-items:center;cursor:pointer';const i=document.createElement('input');i.type='checkbox';const me=s[0]===bw&&s[1]===bh;i.checked=!me&&['正方','限動','橫幅'].includes(s[2]);i.disabled=me;const t=document.createElement('span');t.textContent=s[2]+'　'+s[0]+'×'+s[1]+'　';const m=document.createElement('small');m.style.color='var(--mut)';m.textContent=me?'就是這張':s[3];l.append(i,t,m);g.append(l);return[i,s];});
    const c=document.createElement('label');c.style.cssText='display:flex;gap:8px;align-items:center';c.innerHTML='<input type="checkbox"><span>自訂</span><input type="number" min="8" value="1500" style="width:80px" aria-label="寬"> × <input type="number" min="8" value="1000" style="width:80px" aria-label="高">';g.append(c);const ci=c.querySelectorAll('input');ci[1].oninput=ci[2].oninput=()=>ci[0].checked=true;
    d.querySelector('.c').onclick=()=>d.close();d.querySelector('.ok').onclick=()=>{const L=cs.filter(q=>q[0].checked).map(q=>q[1][2]);if(ci[0].checked)L.push(ci[1].value+'x'+ci[2].value);if(!L.length)return toast('勾一個以上的尺寸');d.close();const n=act(()=>fromSizes(b,L));if(n){fit();toast('多了 '+n.length+' 個畫板，每張都可以再微調');}};d.onclose=()=>d.remove();document.body.append(d);d.showModal();}
  function newUI(){act(()=>{const b=cur();return add({w:b?b.w:S.doc.w,h:b?b.h:S.doc.h,bg:b?b.ab.bg:S.doc.bgOn?S.doc.bg:null});});setTool('board');fit();toast('已新增畫板。右邊可以改尺寸，拖上面的名字可以移動');}
  function props(P,l){const h=el('h4','','畫板');P.append(h);const nm=el('input');nm.value=l.name;nm.onchange=()=>{l.name=nm.value.trim().slice(0,60)||l.name;S._lbl='改名';commit();};P.append(uiRow('名稱',nm));
    const s=el('select');s.append(new Option('自訂',''));PRE().forEach(([t,z],i)=>s.append(new Option(t,i)));const at=SIZES.findIndex(z=>z[0]===l.w&&z[1]===l.h);s.value=at<0?'':at;s.onchange=()=>{const z=SIZES[+s.value];if(s.value!==''&&z)act(()=>{const r=rc(l);setR(l,{x:r.x,y:r.y,w:z[0],h:z[1]});S._lbl='改畫板大小';});};s.style.flex='1';P.append(uiRow('尺寸',s));
    const num=(k,t)=>{const i=el('input');i.type='number';i.min=8;i.setAttribute('aria-label',t);const f=()=>{if(document.activeElement!==i)i.value=Math.round(l[k]);};f();upd.push(f);i.onchange=()=>act(()=>{const r=rc(l),v=chk(k==='w'?i.value:l.w,k==='h'?i.value:l.h);setR(l,{x:r.x,y:r.y,w:v[0],h:v[1]});S._lbl='改畫板大小';});return i;};P.append(uiRow('寬 / 高',num('w','寬'),num('h','高')));
    const c=el('input');c.type='color';c.value=l.ab.bg||'#ffffff';c.oninput=()=>{l.ab={...l.ab,bg:c.value};dirty();};c.onchange=()=>{l.ab={...l.ab,bg:c.value};S._lbl='改畫板底色';commit();buildProps();};const t=el('label','chk'),ti=el('input');ti.type='checkbox';ti.checked=!l.ab.bg;ti.onchange=()=>{l.ab={...l.ab,bg:ti.checked?null:'#ffffff'};S._lbl='改畫板底色';commit();buildProps();};t.append(ti,document.createTextNode(' 透明'));P.append(uiRow('底色',c,t));
    const a=el('div','btns');a.append(uiBtn('做出其他尺寸…',()=>sizesUI(l),'照這張自動排成限動、橫幅…，每張都能再改'),uiBtn('複製畫板',()=>act(()=>dup(l))),uiBtn('匯出這張',()=>exportAll({boards:[l.id],name:$('#eName')&&$('#eName').value}).catch(e=>toast(e.message)),'存成 PNG；要選格式或全部一起，用上面的匯出'),uiBtn('放大看這張',()=>focus(l),'點兩下畫板名字也可以'));P.append(a);
    if(S.layers.some(q=>q.vk)){const y=el('label','chk'),i=el('input');i.type='checkbox';i.checked=!S.doc.vkOff;i.onchange=()=>{S.doc={...S.doc,vkOff:!i.checked};S._lbl='一起改';commit();};y.title='改字、換圖、換顏色時，其他尺寸同一個東西一起改；位置和大小各自獨立';y.style.cssText='display:flex;gap:7px;align-items:center;margin:8px 0;white-space:nowrap';y.append(i,document.createTextNode('改字、換圖時其他尺寸一起改'));P.append(y);}
    refreshProps();}
  function menu(){const A=any(),b=A&&cur();return[{n:'新增畫板',k:'',f:newUI},{n:'做出其他尺寸…',f:()=>sizesUI()},Object.assign({n:'把這張變成畫板',f:()=>{act(()=>convert());setTool('board');}},A?{on:false,why:'已經有畫板了'}:{}),Object.assign({n:'複製畫板',f:()=>act(()=>dup(b))},A?{}:{on:false,why:'還沒有畫板'}),Object.assign({n:'每個畫板各存一張…',f:()=>$('#bExport').click()},A?{}:{on:false,why:'還沒有畫板'})];}

  function init(){_reframe=psCanvasOps.reframe;_relayout=relayout;
    /* 整張重排、改尺寸遇到畫板：改成多做一個那個尺寸的畫板，不會把所有畫板擠在一起 */
    const _ra=relayoutApply;relayoutApply=function(w,h){if(!any())return _ra.apply(this,arguments);const n=fromSizes(cur(),[{w,h}]);commit();buildLayers();buildProps();fit();return n;};
    const _c=commit;commit=function(){if(any()&&!S.aiHold){syncN=0;try{sync();}catch(e){console.warn(e);}tidy();}const r=_c.apply(this,arguments);if(syncN){dirty();const n=syncN;syncN=0;if(!commit.told){commit.told=true;toast('其他尺寸的 '+n+' 個地方也一起改了（不要的話，點畫板名字，在右邊關掉）');}}return r;};
    /* 工具 */
    const tip='畫板 (Shift+V)',hint='拖曳畫一個新畫板；點畫板可以移動、改大小，按旁邊的＋多一張一樣大的（Alt＋點＝連內容一起複製）',ic='<path d="M5.5 2v16M14.5 2v16M2 5.5h16M2 14.5h16"/>';
    TOOLS.push(['board','',tip]);ICON.board=ic;LABEL.board='畫板';if(typeof HINTS!=='undefined')HINTS.board=hint;
    const A=$('#tools button[data-t="move"]');if(A){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>畫板</span>';b.dataset.t='board';b.title=tip+'：'+hint;b.append(el('i','kb','⇧V'));b.onclick=()=>setTool('board');A.after(b);}
    const _st=setTool;setTool=function(t){const r=_st.apply(this,arguments);if(t==='board'){view.style.cursor='crosshair';if($('#sHint'))$('#sHint').textContent=hint;dirtyView=true;}return r;};
    addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey||!e.shiftKey||e.key.toLowerCase()!=='v')return;e.preventDefault();e.stopImmediatePropagation();setTool(S.tool==='board'?'move':'board');},true);
    view.addEventListener('dblclick',e=>{if((S.tool==='move'||S.tool==='board')&&dbl(e)){e.preventDefault();e.stopImmediatePropagation();}},true);
    /* 匯出視窗 */
    const row=el('div','row');row.id='eBoardRow';row.innerHTML='<label>範圍</label><select id="eBoard"><option value="all">每個畫板各一張</option><option value="cur">只有目前的畫板</option><option value="doc">整份放在一張</option></select>';$('#eFmt').closest('.row').before(row);
    const lbl=()=>{const f=$('#eFmt').value,on=any()&&(f.startsWith('image/')||f==='pdf'||f==='pdf-cmyk');row.style.display=on?'':'none';if(on)for(const o of $('#eScale').options)if($('#eBoard').value!=='doc')o.textContent=+o.value===1?'原尺寸':o.value+' 倍';};$('#eFmt').addEventListener('change',lbl);$('#eBoard').addEventListener('change',lbl);
    new MutationObserver(()=>{if($('#dExp').open){lbl();const c=any()&&cur();if(c)row.querySelector('option[value=cur]').textContent='只有「'+c.name+'」';}}).observe($('#dExp'),{attributes:true,attributeFilter:['open']});
    const ok=$('#eOk'),old=ok.onclick;ok.onclick=function(){const f=$('#eFmt').value,w=$('#eBoard').value;if(!any()||w==='doc'||!(f.startsWith('image/')||f==='pdf'||f==='pdf-cmyk'))return old.apply(this,arguments);const o={format:f,scale:parseFloat($('#eScale').value),quality:$('#eQ').value/100,name:$('#eName').value};if(w==='cur')o.boards=[cur().id];$('#dExp').close();toast('匯出中…');setTimeout(()=>exportAll(o).catch(e=>toast('匯出失敗：'+e.message)),30);};
    const V=a=>({id:a.id,name:a.name,...rc(a),bg:a.ab.bg,layers:descOf(a).length});
    reg('artboard.add','新增畫板（還沒有畫板時，現在這張會先變成第一個畫板）','size（正方、直式、限動、橫幅、寬螢幕、A4 或 1080x1920）或 w、h, name, bg（顏色，null＝透明）, x, y',a=>{const s=a.size?findS(a.size):[a.w,a.h,''];return V(add({w:s[0],h:s[1],name:a.name||undefined,bg:a.bg,x:a.x,y:a.y}));});
    reg('artboard.fromSizes','照一個畫板的設計，自動做出其他尺寸的畫板（之後改字、換圖會一起改）','sizes（陣列：正方、直式、限動、橫幅、寬螢幕、A4 或 1080x1920）, board（id 或名字，不給＝目前的）',a=>{if(!Array.isArray(a.sizes)||!a.sizes.length)throw new Error('要給 sizes');const n=fromSizes(any()?find(a.board):null,a.sizes);return n.map(V);});
    reg('artboard.set','改畫板：名字、大小、位置、底色','board（id 或名字）, name, size 或 w、h, x, y（會連內容一起移動）, bg（null＝透明）',a=>{const b=find(a.board);if(!b)throw new Error('還沒有畫板');if(a.name)b.name=String(a.name).slice(0,60);const s=a.size?findS(a.size):[a.w||b.w,a.h||b.h],r=rc(b),[w,h]=chk(s[0],s[1]);setR(b,{x:r.x,y:r.y,w,h});if(a.bg!==undefined)b.ab={...b.ab,bg:a.bg};const dx=a.x!=null?a.x-r.x:0,dy=a.y!=null?a.y-r.y:0;if(dx||dy)blockOf(b).forEach(l=>{l.x+=dx;l.y+=dy;shiftAmask(l,dx,dy);});S._lbl='改畫板';return V(b);});
    reg('artboard.duplicate','複製畫板（連內容）','board',a=>{const b=find(a.board);if(!b)throw new Error('還沒有畫板');return V(dup(b));});
    reg('artboard.delete','刪掉畫板（連裡面的圖層）','board',a=>{const b=find(a.board);if(!b)throw new Error('還沒有畫板');drop(b);S.sel=null;S.multi=[];return{left:all().length};});
    reg('artboard.list','列出畫板','',()=>({nocommit:true,boards:all().map(V)}));
    reg('artboard.export','每個畫板各存一張（好幾張會包成 ZIP）','format（png、jpg、webp、pdf、pdf-cmyk）, scale, boards（id 或名字的陣列，不給＝全部）, name, noDownload',async a=>{const r=await exportAll(a);return{nocommit:true,files:r.map(f=>({name:f.name,w:f.w,h:f.h,size:f.blob.size,...(a.noDownload?{blob:f.blob}:{})}))};});
  }
  /* PSD：Photoshop 2015 起的畫板；舊版只看到一般群組，所以另外放一層底色（讀回來會拿掉） */
  const PSDBG='畫板底色';
  const psdTag=(b,K)=>rabyPsd.live.artb({x:Math.round((b.x-b.w/2)*K),y:Math.round((b.y-b.h/2)*K),w:Math.round(b.w*K),h:Math.round(b.h*K),bg:b.ab.bg});
  function psdBg(b,K){const w=Math.round(b.w*K),h=Math.round(b.h*K),c=mk(w,h),x=c.getContext('2d');x.fillStyle=b.ab.bg;x.fillRect(0,0,w,h);return{kind:'pixel',name:PSDBG,canvas:c,left:Math.round((b.x-b.w/2)*K),top:Math.round((b.y-b.h/2)*K),opacity:1,blend:'source-over',visible:true};}
  function psdIn(l,a){l.ab={bg:a.bg};setR(l,a);l.open=true;l.iso=false;}
  function psdClean(){for(const b of all()){const k=S.layers.find(l=>l.parent===b.id);if(k&&k.name===PSDBG&&b.ab.bg&&Math.abs(k.w-b.w)<2&&Math.abs(k.h-b.h)<2)S.layers=S.layers.filter(l=>l!==k);}}
  return{init,any,all,of,at,cur,box,out,paint,back,draw,down,move,end,cursor,nest,place,paste,drop,props,menu,add,fromSizes,exportAll,render,rect:rc,psdTag,psdBg,psdIn,psdClean,sizesUI};
})();
