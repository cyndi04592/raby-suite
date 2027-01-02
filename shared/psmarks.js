'use strict';
/* v609 修圖：量尺、計數、便利貼。window.psMarks（跟吸管、取樣點同一格，I／Shift+I 輪流換）
   計數 S.doc.counts＝[{name,color,pts:[[x,y]…]}]、便利貼 S.doc.notes＝[{id,x,y,t,d}]、比例 S.doc.mscale＝{px,len,unit}（文件座標；換新陣列，不要直接改，復原才不會壞）。都跟著專案檔存，匯出的圖不會有。
   量尺 R＝{a,b,c}（a 是角點，c＝第二條臂，量夾角用）只在畫面上，換文件就清掉。
   裁切、改尺寸、轉向走 psSlice.move（init 時包一層），歪著裁切時 ps.js 的 rotateAll 另外叫 map()。 */
window.psMarks=(function(){
  const T3=['ruler','count','note'],COL=['#ff4d4d','#38a3ff','#ffb020','#2fd08c','#d06bff','#ff7ac0'],W=()=>S.doc.w,H=()=>S.doc.h;
  let R=null,G=0,pickN=null,D=null,ed=null,showN=localStorage.getItem('raby-ps-notes')!=='0',lab=localStorage.getItem('raby-ps-cntlab')!=='0';
  const cnts=()=>S.doc.counts||[],notes=()=>S.doc.notes||[],on=()=>T3.includes(S.tool);
  const put=(k,v,l)=>{S.doc={...S.doc,[k]:v};if(l)S._lbl=l;dirtyView=true;};
  const save=()=>{commit();buildProps();};
  const inn=p=>({x:clamp(p.x,0,W()),y:clamp(p.y,0,H())});
  function map(d,f){if(d.counts)d={...d,counts:d.counts.map(g=>({...g,pts:g.pts.map(p=>f(p[0],p[1]))}))};if(d.notes)d={...d,notes:d.notes.map(n=>{const p=f(n.x,n.y);return{...n,x:clamp(p[0],0,d.w),y:clamp(p[1],0,d.h)};})};
    if(d.mscale){const a=f(0,0),b=f(100,0);d={...d,mscale:{...d.mscale,px:d.mscale.px*Math.hypot(b[0]-a[0],b[1]-a[1])/100}};}return d;}
  /* 裁掉的地方的計數點也拿掉 */
  const trim=d=>d.counts?{...d,counts:d.counts.map(g=>({...g,pts:g.pts.filter(p=>p[0]>=0&&p[1]>=0&&p[0]<=d.w&&p[1]<=d.h)}))}:d;

  /* ---- 量尺 ---- */
  const D1=180/Math.PI,n2=v=>(Math.round(v*100)/100).toLocaleString('en-US',{maximumFractionDigits:2}),n1=v=>Math.round(v*10)/10;
  /* 一段長度怎麼寫：輸出的像素；設過比例就先寫實際長度 */
  const len=px=>{const m=S.doc.mscale,o=n1(px*outK())+' 像素';return m?n2(px/m.px*m.len)+' '+m.unit+'（'+o+'）':o;};
  const dimT=px=>{const m=S.doc.mscale;return m?n2(px/m.px*m.len)+' '+m.unit:Math.round(px*outK())+' px';};
  function info(){if(!R)return null;const dx=R.b.x-R.a.x,dy=R.b.y-R.a.y,L=Math.hypot(dx,dy),o={x:n1(R.a.x*outK()),y:n1(R.a.y*outK()),w:n1(Math.abs(dx)*outK()),h:n1(Math.abs(dy)*outK()),length:n1(L*outK()),angle:n1(-Math.atan2(dy,dx)*D1)+0};
    if(S.doc.mscale)o.real=+(L/S.doc.mscale.px*S.doc.mscale.len).toFixed(3),o.unit=S.doc.mscale.unit;if(R.c){let a=Math.abs(Math.atan2(R.c.y-R.a.y,R.c.x-R.a.x)-Math.atan2(dy,dx))*D1;if(a>180)a=360-a;o.between=n1(a);}return o;}
  const tilt=()=>{const d=Math.atan2(R.b.y-R.a.y,R.b.x-R.a.x)*D1;return((d%90)+135)%90-45;};
  const need=()=>{if(!R||Math.hypot(R.b.x-R.a.x,R.b.y-R.a.y)<2)throw new Error('先用量尺在畫面上拖一條線');};
  function levelLayer(){need();const l=sel();if(!l||!boxy(l))throw new Error('先在圖層面板點一張圖片、文字或形狀');if(l.locked)throw new Error('這層鎖住了');const d=tilt();l.rot=(l.rot||0)-d/D1;S._lbl='照量尺轉正圖層';R=null;dirty();return n1(-d);}
  function setScale(v,u){need();v=+v;if(!(v>0))throw new Error('請填實際長度');put('mscale',{px:Math.hypot(R.b.x-R.a.x,R.b.y-R.a.y),len:v,unit:String(u||'公分').slice(0,6)},'設定量尺比例');}
  /* 把尺寸畫在圖上（商品尺寸圖）：雙箭頭線＋字，是兩個一般圖層包成群組，都能再改 */
  function stamp(txt){need();const a=R.a,b=R.b,dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);let r=Math.atan2(dy,dx);if(r>Math.PI/2+1e-6)r-=Math.PI;if(r<=-Math.PI/2+1e-6)r+=Math.PI;
    const sz=clamp(Math.max(W(),H())/42,10,400),lw=Math.max(1,sz/9),c=S.brush.color||'#111111',mx=(a.x+b.x)/2,my=(a.y+b.y)/2;const l=newLayer('shape',{kind:'line',sides:5,inner:0,lw,arrow:2,dash:0,rot:Math.atan2(dy,dx),fill:c,fillOn:true,stroke:'#000000',strokeW:0,radius:0,x:mx,y:my,w:L,h:10,name:'尺寸線'});l.h=lineBoxH(l);addAbove(l);
    const t=newLayer('text',{text:String(txt||dimT(L)).slice(0,60),font:FONTS[0][1],size:sz,weight:'700',italic:false,color:c,stroke:'#ffffff',strokeW:0,align:'center',lh:1.25,ls:0,x:mx,y:my,name:'尺寸'});measureText(t);const off=l.h/2+t.h/2,up=Math.abs(Math.abs(r)-Math.PI/2)<.02;t.rot=up?-Math.PI/2:r;const q=up?-Math.PI/2:r;t.x=mx+Math.sin(q)*off;t.y=my-Math.cos(q)*off;addAbove(t);
    makeGroup([l.id,t.id]);const g=S.layers.find(x=>x.id===l.parent);if(g)g.name='尺寸 '+t.text;S._lbl='把尺寸畫在圖上';dirty();return t.text;}

  /* ---- 計數 ---- */
  const grp=()=>{const L=cnts();if(!L.length)return null;G=clamp(G,0,L.length-1);return L[G];};
  function addG(name){const L=cnts(),g={name:String(name||'計數 '+(L.length+1)).slice(0,30),color:COL[L.length%COL.length],pts:[]};put('counts',[...L,g],'新增計數組');G=L.length;return g;}
  const setG=(o,l)=>put('counts',cnts().map((g,i)=>i===G?{...g,...o}:g),l);
  function addP(P,l){if(!grp())addG();setG({pts:[...grp().pts,...P]},l||'計數');}
  /* 數選取範圍有幾塊：分開的一塊算一個，太小的（不到最大那塊的 2%）當雜點 */
  function blobs(min){if(!S.selA)throw new Error('先選好要數的東西（例如「選取 → 色彩範圍」或魔術棒），再來數');const k=Math.min(1,1600/Math.max(W(),H())),f={x:W()/2,y:H()/2,w:W(),h:H(),rot:0,bmp:mk(W()*k,H()*k)},m=selBmpMask(f),w=m.width,h=m.height,d=m.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
    const N=w*h,q=new Int32Array(N),v=new Uint8Array(N),B=[];for(let i=0;i<N;i++)if(d[i*4+3]>127)v[i]=1;
    for(let s=0;s<N;s++){if(v[s]!==1)continue;let a=0,b=0,sx=0,sy=0,best=1e18,bi=s;q[b++]=s;v[s]=2;while(a<b){const i=q[a++],x=i%w,y=(i-x)/w;sx+=x;sy+=y;if(x&&v[i-1]===1){v[i-1]=2;q[b++]=i-1;}if(x<w-1&&v[i+1]===1){v[i+1]=2;q[b++]=i+1;}if(y&&v[i-w]===1){v[i-w]=2;q[b++]=i-w;}if(y<h-1&&v[i+w]===1){v[i+w]=2;q[b++]=i+w;}}
      const cx=sx/b,cy=sy/b;/* 彎的、中間空的：點放在離中心最近、真的在裡面的地方 */for(let j=0;j<b;j++){const x=q[j]%w,y=(q[j]-x)/w,e=(x-cx)**2+(y-cy)**2;if(e<best){best=e;bi=q[j];}}B.push({n:b,x:(bi%w+.5)/k,y:(Math.floor(bi/w)+.5)/k});}
    const mx=Math.max(0,...B.map(b=>b.n)),lo=min>0?min*k*k:Math.max(4,mx*.02);const L=B.filter(b=>b.n>=lo),row=Math.sqrt(mx)*.6/k;L.sort((a,b)=>Math.abs(a.y-b.y)>row?a.y-b.y:a.x-b.x);return L.map(b=>[b.x,b.y]);}

  /* ---- 便利貼 ---- */
  const now=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return d.getFullYear()+'/'+z(d.getMonth()+1)+'/'+z(d.getDate())+' '+z(d.getHours())+':'+z(d.getMinutes());};
  function addN(x,y,t){const p=inn({x,y}),n={id:Math.max(0,...notes().map(q=>q.id))+1,x:p.x,y:p.y,t:String(t||'').slice(0,2000),d:now()};put('notes',[...notes(),n],'新增便利貼');pickN=n.id;return n;}
  const setN=(id,o,l)=>put('notes',notes().map(n=>n.id===id?{...n,...o}:n),l||'改便利貼');
  function shut(ok){if(!ed)return;const{box,id,tx,fresh}=ed;ed=null;box.remove();const n=notes().find(q=>q.id===id);if(!n)return;const v=tx.value.replace(/\s+$/,'');if(!v||!ok&&fresh){put('notes',notes().filter(q=>q.id!==id));pickN=null;if(fresh){buildProps();return;}S._lbl='刪除便利貼';save();}else if(ok&&v!==n.t){setN(id,{t:v,d:now()},fresh?'新增便利貼':'改便利貼');save();}else if(fresh)save();}
  function edit(id,fresh){shut(true);const n=notes().find(q=>q.id===id);if(!n)return;pickN=id;const box=el('div','pmEd'),tx=el('textarea'),r=view.getBoundingClientRect(),p=toScr(n);tx.value=n.t;tx.placeholder='寫給同事或自己的備註…';tx.maxLength=2000;const f=el('div','pmF'),x=el('button','','刪除'),k=el('button','pri','好');x.type=k.type='button';x.onclick=()=>{tx.value='';shut(true);};k.onclick=()=>shut(true);f.append(el('span','',n.t?n.d:''),x,k);box.append(tx,f);document.body.append(box);
    const q=psRot.back(r.left+p.x,r.top+p.y);box.style.left=clamp(q[0]+14,8,innerWidth-box.offsetWidth-8)+'px';box.style.top=clamp(q[1]-4,8,innerHeight-box.offsetHeight-8)+'px';tx.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();shut(false);}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();shut(true);}};ed={box,id,tx,fresh};setTimeout(()=>{if(ed&&ed.tx===tx){tx.focus();tx.setSelectionRange(tx.value.length,tx.value.length);}},0);}
  const delN=id=>{if(ed)shut(false);put('notes',notes().filter(n=>n.id!==id),'刪除便利貼');pickN=null;save();};
  function goto(n){const r=$('#stage').getBoundingClientRect();S.panX=r.width/2-n.x*S.zoom;S.panY=r.height/2-n.y*S.zoom;pickN=n.id;dirtyView=true;}

  /* ---- 畫（只在畫面上） ---- */
  const tag=(c,s,x,y,bg,fg)=>{c.font='600 12px system-ui,sans-serif';c.textBaseline='middle';const w=c.measureText(s).width+12;x=clamp(x,2,Math.max(2,view.getBoundingClientRect().width-w-2));y=clamp(y,2,Math.max(2,view.getBoundingClientRect().height-22));c.fillStyle=bg;c.beginPath();c.roundRect?c.roundRect(x,y,w,20,6):c.rect(x,y,w,20);c.fill();c.fillStyle=fg||'#fff';c.fillText(s,x+6,y+10.5);};
  function draw(c){const cn=cnts(),nt=notes();if(S.tool==='count')for(const[gi,g]of cn.entries()){c.globalAlpha=gi===G?1:.55;g.pts.forEach((q,i)=>{const p=toScr({x:q[0],y:q[1]});c.beginPath();c.arc(p.x,p.y,4.5,0,7);c.fillStyle=g.color;c.fill();c.lineWidth=1.5;c.strokeStyle='#fff';c.stroke();if(lab){c.font='700 12px system-ui,sans-serif';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle='#000b';c.strokeText(i+1,p.x+7,p.y-7);c.fillStyle='#fff';c.fillText(i+1,p.x+7,p.y-7);}});c.globalAlpha=1;}
    if(showN||S.tool==='note')nt.forEach(n=>{const p=toScr(n);c.save();c.translate(p.x,p.y);c.shadowColor='#0008';c.shadowBlur=5;c.shadowOffsetY=1;c.beginPath();c.moveTo(-10,-10);c.lineTo(10,-10);c.lineTo(10,4);c.lineTo(4,10);c.lineTo(-10,10);c.closePath();c.fillStyle='#ffd84d';c.fill();c.shadowColor='transparent';c.fillStyle='#d9ac1c';c.beginPath();c.moveTo(10,4);c.lineTo(4,4);c.lineTo(4,10);c.closePath();c.fill();c.strokeStyle='#7a5c00';c.lineWidth=1.4;c.beginPath();c.moveTo(-6,-5);c.lineTo(6,-5);c.moveTo(-6,-1);c.lineTo(6,-1);c.moveTo(-6,3);c.lineTo(1,3);c.stroke();if(S.tool==='note'&&pickN===n.id){c.strokeStyle='#fff';c.lineWidth=2;c.strokeRect(-12.5,-12.5,25,25);}c.restore();});
    if(S.tool==='ruler'&&R){const a=toScr(R.a),b=toScr(R.b),e=R.c&&toScr(R.c),I=info(),ln=(x0,y0,x1,y1)=>{for(const[w,k]of[[4,'#000a'],[1.6,'#ffd166']]){c.lineWidth=w;c.strokeStyle=k;c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();}};
      if(e){ln(a.x,a.y,e.x,e.y);const t0=Math.atan2(b.y-a.y,b.x-a.x),t1=Math.atan2(e.y-a.y,e.x-a.x);let d=t1-t0;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;c.strokeStyle='#ffd166';c.lineWidth=1.4;c.beginPath();c.arc(a.x,a.y,26,t0,t0+d,d<0);c.stroke();}
      else if(Math.abs(b.x-a.x)>12&&Math.abs(b.y-a.y)>12){c.setLineDash([4,4]);c.strokeStyle='#ffd16688';c.lineWidth=1;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.setLineDash([]);}
      ln(a.x,a.y,b.x,b.y);for(const p of[a,b,e])if(p){c.beginPath();c.arc(p.x,p.y,4.5,0,7);c.fillStyle='#ffd166';c.fill();c.lineWidth=1.5;c.strokeStyle='#000a';c.stroke();}
      tag(c,R.c?I.between+'°':len(Math.hypot(R.b.x-R.a.x,R.b.y-R.a.y))+'　'+I.angle+'°',(a.x+b.x)/2+12,(a.y+b.y)/2+12,'#000c','#ffd166');}}

  /* ---- 滑鼠 ---- */
  const tol=()=>(window.rabyTch?20:9)/S.zoom,near=(p,q)=>q&&Math.hypot(p.x-q.x,p.y-q.y)<tol();
  const segD=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(p.x-a.x-dx*t,p.y-a.y-dy*t);};
  const snap=(o,p,e)=>{if(!e.shiftKey)return p;const a=Math.round(Math.atan2(p.y-o.y,p.x-o.x)/(Math.PI/4))*Math.PI/4,l=(p.x-o.x)*Math.cos(a)+(p.y-o.y)*Math.sin(a);return{x:o.x+Math.cos(a)*l,y:o.y+Math.sin(a)*l};};
  const hitC=p=>{const g=grp();if(!g)return-1;for(let i=g.pts.length-1;i>=0;i--)if(near(p,{x:g.pts[i][0],y:g.pts[i][1]}))return i;return-1;};
  const hitN=p=>{const t=(window.rabyTch?22:13)/S.zoom;return[...notes()].reverse().find(n=>Math.abs(n.x-p.x)<t&&Math.abs(n.y-p.y)<t);};
  function down(e){if(!on()||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const ae=document.activeElement;if(ae&&ae!==document.body)ae.blur();const was=!!ed;shut(true);const p=toDoc(e);
    if(S.tool==='ruler'){const k=R&&(near(p,R.b)?'b':R.c&&near(p,R.c)?'c':near(p,R.a)?'a':null);if(k&&e.altKey&&!R.c){if(k==='b')R={a:R.b,b:R.a};R={...R,c:{...p}};D={m:'c'};}else if(k)D={m:k};else if(R&&segD(p,R.a,R.b)<tol()*.7)D={m:'mv',p,r:R};else{D={m:'new',o:p,keep:R};}}
    else if(S.tool==='count'){const i=hitC(p);if(e.altKey){if(i>=0){setG({pts:grp().pts.filter((q,j)=>j!==i)},'刪計數點');save();}return;}if(i>=0)D={m:'pt',i,pts:grp().pts};else{if(was||p.x<0||p.y<0||p.x>W()||p.y>H())return;addP([[p.x,p.y]]);save();return;}}
    else{const n=hitN(p);if(e.altKey){if(n)delN(n.id);return;}if(n){pickN=n.id;D={m:'nt',n,p};dirtyView=true;}else if(was)return;else{if(p.x<0||p.y<0||p.x>W()||p.y>H())return;D={m:'nn',p};}}
    if(D){D.sx=e.clientX;D.sy=e.clientY;try{view.setPointerCapture(e.pointerId);}catch(x){}}}
  function move(e){if(!on())return;if(!D){if(!e.buttons&&!spaceDown){const p=toDoc(e);view.style.cursor=S.tool==='ruler'?(R&&(near(p,R.a)||near(p,R.b)||near(p,R.c))?'grab':R&&segD(p,R.a,R.b)<tol()*.7?'move':'crosshair'):S.tool==='count'?(hitC(p)>=0?'grab':'crosshair'):hitN(p)?'grab':'copy';}return;}
    e.stopImmediatePropagation();const p=toDoc(e);if(!D.on&&Math.hypot(e.clientX-D.sx,e.clientY-D.sy)<4)return;D.on=true;
    if(D.m==='new')R={a:D.o,b:snap(D.o,p,e)};else if(D.m==='mv'){const dx=p.x-D.p.x,dy=p.y-D.p.y,s=q=>q&&{x:q.x+dx,y:q.y+dy};R={a:s(D.r.a),b:s(D.r.b),...(D.r.c?{c:s(D.r.c)}:{})};}else if(D.m==='a')R={...R,a:snap(R.b,p,e)};else if(D.m==='b'||D.m==='c')R={...R,[D.m]:snap(R.a,p,e)};
    else if(D.m==='pt'){const q=inn(p);setG({pts:D.pts.map((o,j)=>j===D.i?[q.x,q.y]:o)});}else if(D.m==='nt'){const q=inn({x:D.n.x+p.x-D.p.x,y:D.n.y+p.y-D.p.y});setN(D.n.id,q);}sync();dirtyView=true;}
  function up(){if(!D)return;const d=D;D=null;dirtyView=true;if(d.m==='pt'&&d.on){S._lbl='移動計數點';save();}else if(d.m==='nt'){if(d.on){S._lbl='移動便利貼';save();}else edit(d.n.id);}else if(d.m==='nn'){const n=addN(d.p.x,d.p.y,'');edit(n.id,true);}else if(T3[0]===S.tool){if(d.m==='new'&&!d.on)R=null;else if(d.m==='c'&&!d.on&&R)delete R.c;buildProps();sync();}}

  /* ---- 右邊面板和上面選項列 ---- */
  const go=f=>{try{const r=f();save();return r;}catch(e){toast(e.message);}};
  const say=(P,t)=>{const p=el('p','',t);p.style.cssText='color:var(--mut);font-size:13px;margin:4px 0 10px;line-height:1.6;white-space:pre-line';P.append(p);return p;};
  let unit='公分',bar,sync=()=>{};
  async function level(){try{need();const a=R.a,b=R.b;R=null;await raby.run('crop.straighten',{x1:a.x,y1:a.y,x2:b.x,y2:b.y});}catch(e){toast(e.message);}}
  function props(P){if(S.tool==='ruler'){P.append(el('h4','','量尺'));const I=info();if(!I)say(P,'在畫面上拖一條線，就會量出長度和角度。\nShift 拖＝水平、垂直、45°。\n拉線的兩端可以再改；按住 Alt 從一端再拖一條，量兩條線的夾角。');
        else{const t=say(P,'');t.id='rlTxt';}
        const q=el('div','btns');for(const[t,f,h]of[['拉正整張並裁掉空白',level,'這條線會變成水平（或垂直）'],['只轉正選到的圖層',()=>{const r=go(levelLayer);if(r!=null)toast('轉了 '+r+'°');},'畫布不動'],['把尺寸畫在圖上',()=>go(()=>stamp()),'加一條雙箭頭線和數字，都能再改（顏色＝目前的前景色）'],['清掉',()=>{R=null;buildProps();sync();dirtyView=true;}]]){const b=uiBtn(t,f,h);b.disabled=!I;q.append(b);}P.append(q);
        P.append(el('h4','','實際大小'));const v=el('input'),u=el('select');v.type='number';v.min=0;v.step='any';v.style.width='72px';v.setAttribute('aria-label','實際長度');['公分','公釐','公尺','英寸'].forEach(x=>u.append(new Option(x,x)));u.value=S.doc.mscale?S.doc.mscale.unit:unit;if(!u.value)u.value='公分';if(I&&I.real)v.value=I.real;u.onchange=()=>{unit=u.value;};P.append(uiRow('這段是',v,u,Object.assign(uiBtn('設定',()=>go(()=>setScale(v.value,u.value))),{disabled:!I})));v.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')go(()=>setScale(v.value,u.value));};
        if(S.doc.mscale){say(P,'比例：'+n1(S.doc.mscale.px/S.doc.mscale.len*outK())+' 像素＝1 '+S.doc.mscale.unit+'，之後量的都換算成實際大小。');P.append(uiBtn('不用比例',()=>go(()=>put('mscale',undefined,'拿掉量尺比例'))));}else say(P,'量一段你知道長度的東西（例如瓶身 15 公分），填進去，之後量別的地方就直接是公分。鏡頭有斜角時會有誤差。');}
    else if(S.tool==='count'){P.append(el('h4','','計數'));const L=cnts(),g=grp(),all=L.reduce((s,q)=>s+q.pts.length,0);if(!L.length)say(P,'點一下就加一個號碼。拖＝移動，Alt 點＝刪掉。');
        L.forEach((q,i)=>{const r=el('div','row cnR'+(i===G?' on':'')),c=el('input'),n=el('span','',q.name),x=el('button','','✕');c.type='color';c.value=q.color;c.title='這組的顏色';c.oninput=()=>{G=i;setG({color:c.value},'計數顏色');};c.onchange=()=>save();n.dataset.rid='cn'+i;n.title='點兩下改名字';n.ondblclick=()=>rabyRename(n,q.name,v=>{G=i;setG({name:v.slice(0,30)},'改計數組名字');save();});x.type='button';x.title='刪掉這組';x.onclick=e=>{e.stopPropagation();put('counts',L.filter((_,j)=>j!==i),'刪掉計數組');save();};r.append(c,n,el('b','',String(q.pts.length)),x);r.onclick=()=>{if(G!==i){G=i;buildProps();dirtyView=true;}};P.append(r);});
        if(L.length>1)say(P,'全部加起來 '+all);const q=el('div','btns');q.append(uiBtn('＋ 新的一組',()=>go(()=>addG()),'分開數不同的東西'));if(g&&g.pts.length)q.append(uiBtn('這組歸零',()=>go(()=>setG({pts:[]},'計數歸零'))));P.append(q);
        const k=el('label','chk'),ck=el('input');ck.type='checkbox';ck.checked=lab;ck.onchange=()=>{lab=ck.checked;localStorage.setItem('raby-ps-cntlab',lab?'1':'0');dirtyView=true;};k.append(ck,document.createTextNode(' 顯示號碼'));k.style.cssText='display:flex;gap:7px;align-items:center;margin:6px 0';P.append(k);
        P.append(el('h4','','自動數'));say(P,'先把要數的東西選起來（魔術棒、色彩範圍），再按這顆：分開的一塊算一個。黏在一起的會算成同一個，再自己補點。');const b=uiBtn('數選取範圍有幾塊',()=>{const r=go(()=>{const p=blobs();if(!p.length)throw new Error('選取範圍裡沒有東西');if(!grp()||grp().pts.length)addG();addP(p,'數選取範圍');return p.length;});if(r)toast('數到 '+r+' 個');});b.disabled=!S.selA;P.append(b);}
    else{P.append(el('h4','','便利貼'));const L=notes();say(P,L.length?'點便利貼＝打開，拖＝移動，Alt 點＝刪掉。':'點畫面上要說明的地方，寫下備註（例如「這裡皮膚再修一下」）。');L.forEach((n,i)=>{const r=el('div','row pmL'+(pickN===n.id?' on':'')),t=el('span','',(n.t||'（空白）').split('\n')[0].slice(0,40)),x=el('button','','✕');r.title=n.t+(n.d?'\n'+n.d:'');x.type='button';x.title='刪掉';x.onclick=e=>{e.stopPropagation();delN(n.id);};r.append(el('b','',String(i+1)),t,x);r.onclick=()=>{goto(n);edit(n.id);};P.append(r);});
        const k=el('label','chk'),ck=el('input');ck.type='checkbox';ck.checked=showN;ck.onchange=()=>vis(ck.checked);k.append(ck,document.createTextNode(' 用其他工具時也看得到'));k.style.cssText='display:flex;gap:7px;align-items:center;margin:8px 0';P.append(k);say(P,'便利貼跟著專案檔存。匯出的圖片和 PSD 不會有。');}
    refreshProps();}
  const vis=v=>{showN=v;localStorage.setItem('raby-ps-notes',v?'1':'0');dirtyView=true;};

  function init(){const list=[['ruler','量尺','量尺 (I)','<path d="M3 13L13 3l4 4L7 17z"/><path d="M6 10l1.6 1.6M8.5 7.5l2.4 2.4M11 5l1.6 1.6"/>','拖一條線量長度和角度，Shift＝水平垂直；可以拉正照片、把尺寸畫在圖上'],['count','計數','計數 (I)','<path d="M4 6l1.6-1v6M9 6.2C9.4 4.6 12 4.8 12 6.6 12 8 9 9 9 11h3"/><circle cx="6" cy="15.5" r="1"/><circle cx="10.5" cy="15.5" r="1"/><circle cx="15" cy="15.5" r="1"/>','點一下加一個號碼，拖＝移動，Alt 點＝刪掉'],['note','便利貼','便利貼 (I)','<path d="M4 4h12v8l-4 4H4z"/><path d="M16 12h-4v4M7 7.5h6M7 10.5h3"/>','點畫面寫備註，匯出的圖不會有']];
    let prev=$('#tools button[data-t="csamp"]')||$('#tools button[data-t="pick"]');for(const[t,lb,tip,ic,h]of list){TOOLS.push([t,'',tip]);ICON[t]=ic;LABEL[t]=lb;if(typeof HINTS!=='undefined')HINTS[t]=h;const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>'+lb+'</span>';b.dataset.t=t;b.title=tip+'：'+h;b.setAttribute('aria-label',tip);b.append(el('i','kb','⇧I'));b.onclick=()=>setTool(t);if(prev)prev.after(b);else $('#tools').append(b);prev=b;}
    const css=el('style');css.textContent='.pmEd{position:fixed;z-index:70;width:248px;background:#fff3b0;color:#3a2f00;border-radius:12px;box-shadow:0 10px 30px #0009;padding:10px}.pmEd textarea{width:100%;height:96px;border:0;background:none;color:#3a2f00;resize:vertical;font-size:14px;line-height:1.5;outline:0;user-select:text;box-shadow:none;padding:0}.pmEd textarea::placeholder{color:#8a7730}.pmF{display:flex;gap:6px;align-items:center;margin-top:6px}.pmF span{flex:1;font-size:11px;color:#7a6820}.pmF button{padding:3px 10px;font-size:12px}.pmF button:not(.pri){background:#0001;border-color:#0002;color:#5a4a00}#props .cnR,#props .pmL{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:8px;cursor:default}#props .cnR.on,#props .pmL.on{background:var(--panel3)}#props .cnR input{flex:none;width:22px;height:22px;padding:0}#props .cnR>span,#props .pmL>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#props .cnR button,#props .pmL button{flex:none;padding:0 7px;background:none;border:0;box-shadow:none;opacity:.6}';document.head.append(css);
    const _m=psSlice.move;psSlice.move=(d,f)=>trim(map(_m(d,f),f));
    const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);if(on()||showN&&notes().length){c.save();scrT(c);try{draw(c);}finally{c.restore();}}return r;};
    const _st=setTool;setTool=function(t){const was=on();if(ed)shut(true);const r=_st.apply(this,arguments);if(was||on()){buildProps();dirtyView=true;view.style.cursor=on()?'crosshair':view.style.cursor;}if(on()&&$('#sHint'))$('#sHint').textContent=(list.find(q=>q[0]===t)||[])[4]||'';sync();return r;};
    const _bp=buildProps;buildProps=function(){if(!on())return _bp.apply(this,arguments);const P=$('#props');P.textContent='';upd=[];props(P);sync();};
    /* 畫面一動，開著的便利貼要收起來（不然會停在原地） */view.addEventListener('wheel',()=>shut(true),{capture:true,passive:true});
    view.addEventListener('pointerdown',down,true);view.addEventListener('pointermove',move,true);addEventListener('pointerup',up,true);addEventListener('pointercancel',()=>{D=null;dirtyView=true;},true);
    view.addEventListener('dblclick',e=>{if(on()){e.preventDefault();e.stopImmediatePropagation();}},true);
    addEventListener('psleave',()=>shut(true));addEventListener('psdoc',()=>{R=null;G=0;pickN=null;D=null;const n=notes().length;if(n&&showN)setTimeout(()=>toast('這份有 '+n+' 張便利貼'),300);if(on())buildProps();});
    /* 上面的選項列 */const opt=$('#opt');bar=el('span');bar.id='mkOpt';bar.style.cssText='display:none;gap:8px;align-items:center';const t=el('b'),b1=uiBtn('拉正整張',level,'這條線會變成水平（或垂直），並裁掉空白'),b2=uiBtn('把尺寸畫在圖上',()=>go(()=>stamp()));t.style.cssText='font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap';bar.append(t,b1,b2);if(opt){const g=opt.querySelector('.grow');g?g.before(bar):opt.append(bar);}
    sync=()=>{const I=S.tool==='ruler'&&info(),g=S.tool==='count'&&grp();bar.style.display=on()?'inline-flex':'none';b1.style.display=b2.style.display=S.tool==='ruler'?'':'none';b1.disabled=b2.disabled=!I;
      t.textContent=S.tool==='ruler'?I?(I.between!=null?'夾角 '+I.between+'°':'長 '+len(Math.hypot(R.b.x-R.a.x,R.b.y-R.a.y))+'　角度 '+I.angle+'°　寬 '+I.w+'　高 '+I.h):'拖一條線來量':S.tool==='count'?g?g.name+'：'+g.pts.length+' 個':'點一下加一個號碼':notes().length?notes().length+' 張便利貼':'點畫面寫備註';
      const x=$('#rlTxt');if(x&&I)x.textContent='長度 '+len(Math.hypot(R.b.x-R.a.x,R.b.y-R.a.y))+'\n角度 '+I.angle+'°'+(I.between!=null?'\n兩條線夾角 '+I.between+'°':'')+'\n寬 '+len(Math.abs(R.b.x-R.a.x))+'\n高 '+len(Math.abs(R.b.y-R.a.y));};
    addEventListener('keydown',e=>{const q=e.target;if(!on()||q&&(q.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(q.tagName))||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key,stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
      if(k==='Delete'||k==='Backspace'){stop();if(S.tool==='ruler'){R=null;buildProps();dirtyView=true;}else if(S.tool==='note'){if(pickN!=null)delN(pickN);}else if(grp()&&grp().pts.length)go(()=>setG({pts:grp().pts.slice(0,-1)},'刪計數點'));}
      else if(k==='Escape'){stop();if(D){D=null;}else if(S.tool==='ruler')R=null;else pickN=null;buildProps();dirtyView=true;}},true);
    window.RABY_KEYS&&RABY_KEYS.push(['I／Shift+I','吸管、取樣點、量尺、計數、便利貼輪流換']);
    const N=r=>({nocommit:true,result:r}),pt=(a,x,y)=>{const p={x:+a[x],y:+a[y]};if(!isFinite(p.x)||!isFinite(p.y))throw new Error('要給 '+x+'、'+y);return p;};
    reg('ruler.measure','量尺：量兩點的長度、角度（給 x3、y3 就量夾角，x1、y1 是角）','x1, y1, x2, y2, x3, y3（畫布像素）',a=>{R={a:pt(a,'x1','y1'),b:pt(a,'x2','y2')};if(a.x3!=null)R.c=pt(a,'x3','y3');dirtyView=true;if(S.tool==='ruler')buildProps();return N(info());});
    reg('ruler.scale','量尺比例：剛剛量的那段實際多長','length, unit（公分、公釐、公尺、英寸）, off（true＝不用比例）',a=>{if(a.off)put('mscale',undefined,'拿掉量尺比例');else setScale(a.length,a.unit);return info();});
    reg('ruler.levelLayer','照量尺的線把選到的圖層轉正','layer',a=>{if(a&&a.layer!=null)select(cmdLayer(a).id);return{angle:levelLayer()};});
    reg('ruler.stamp','把量到的尺寸畫在圖上（雙箭頭線和字，商品尺寸圖用）','text（不給＝量到的長度）',a=>({text:stamp(a&&a.text)}));
    reg('count.add','計數：加一個點，或數選取範圍有幾塊','x, y（畫布像素）, group（組名，沒有就新增）, fromSelection（true）, min（最小幾像素才算）',a=>{a=a||{};if(a.group){const i=cnts().findIndex(g=>g.name===String(a.group));if(i>=0)G=i;else addG(a.group);}if(a.fromSelection){const p=blobs(+a.min);if(!p.length)throw new Error('選取範圍裡沒有東西');addP(p,'數選取範圍');}else{const p=pt(a,'x','y');addP([[p.x,p.y]]);}return{group:grp().name,count:grp().pts.length};});
    reg('count.list','列出計數','',()=>N(cnts().map(g=>({name:g.name,color:g.color,count:g.pts.length,points:g.pts.map(p=>p.map(n1))}))));
    reg('count.clear','清掉計數','group（不給＝全部）',a=>{put('counts',a&&a.group?cnts().filter(g=>g.name!==String(a.group)):[],'清掉計數');});
    reg('note.add','貼一張便利貼（匯出的圖不會有）','x, y（畫布像素）, text',a=>{if(!String(a.text||'').trim())throw new Error('要給 text');const p=pt(a,'x','y');return{id:addN(p.x,p.y,a.text).id};});
    reg('note.list','列出便利貼','',()=>N(notes().map(n=>({id:n.id,x:n1(n.x),y:n1(n.y),text:n.t,date:n.d}))));
    reg('note.delete','刪便利貼','id（不給＝全部）',a=>{put('notes',a&&a.id!=null?notes().filter(n=>n.id!==+a.id):[],'刪除便利貼');});
  }
  return{init,map,vis,cycle:T3,get showN(){return showN;},get ruler(){return R;}};
})();
