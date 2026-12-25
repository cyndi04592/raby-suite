'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;};
let spare=null;/* v440：先在空檔複製好的一份（下面 psLite），畫筆一按下去就能用 */
const cloneCv=c=>{if(spare&&spare.of===c){const s=spare;spare=null;s.fin();return s.cv;}const n=mk(c.width,c.height);n.getContext('2d').drawImage(c,0,0);return n;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const rot=(p,a)=>{const c=Math.cos(a),s=Math.sin(a);return{x:p.x*c-p.y*s,y:p.x*s+p.y*c};};
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2200);}

/* ---------- 狀態 ---------- */
const S={doc:{w:1080,h:1080,bg:'#ffffff',bgOn:true},layers:[],sel:null,tool:'move',zoom:1,panX:0,panY:0,crop:null,
  brush:{color:'#ff4d8d',color2:'#ffffff',size:30,op:1,hard:1},tol:32,cont:true,selA:null};
let uid=1,hist=[],hi=-1,clip=null,spaceDown=false,mouse=null,guides=[];
const view=$('#view'),vctx=view.getContext('2d');
let comp=mk(S.doc.w,S.doc.h),dirtyComp=true,dirtyView=true,RS=1,viewK=0,lastK=0,kT=0,panT=0,waitT=0,REG=null;comp.__ox=comp.__oy=0;/* RS：文字和形狀畫成點陣時的倍率（跟著畫面縮放，放大看才清楚） */
const FONTS=[['黑體','"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif'],['明體','"Noto Serif TC","PMingLiU","Songti TC",serif'],['標楷體','"DFKai-SB","BiauKai","Kaiti TC",serif'],['Arial','Arial,sans-serif'],['Arial Black','"Arial Black",sans-serif'],['Impact','Impact,sans-serif'],['Georgia','Georgia,serif'],['Courier New','"Courier New",monospace']];
const BLENDS=[['source-over','正常'],['multiply','色彩增值'],['screen','濾色'],['overlay','覆蓋'],['darken','變暗'],['lighten','變亮'],['color-dodge','加亮顏色'],['color-burn','加深顏色'],['hard-light','實光'],['soft-light','柔光'],['difference','差異化'],['exclusion','排除'],['hue','色相'],['saturation','飽和度'],['color','顏色'],['luminosity','明度']];
const PRESETS=[['IG 貼文 1080×1080',1080,1080],['IG 直式 1080×1350',1080,1350],['限動／Reels 1080×1920',1080,1920],['FB 廣告 1200×628',1200,628],['蝦皮主圖 1024×1024',1024,1024],['YouTube 縮圖 1280×720',1280,720],['官網橫幅 1920×800',1920,800],['A4 直式 2480×3508',2480,3508]];
const ICON={"text": "<path d=\"M5 5.5V4h10v1.5M10 4v12M7.5 16h5\"/>", "rect": "<rect x=\"3.5\" y=\"5\" width=\"13\" height=\"10\" rx=\"1\"/>", "ellipse": "<ellipse cx=\"10\" cy=\"10\" rx=\"6.5\" ry=\"5.5\"/>", "pick": "<path d=\"M11 6l3 3M12.8 4.2a1.9 1.9 0 013 3L13.5 9.5l-3-3zM10.5 7.5L4.5 13.5 4 16l2.5-.5 6-6\"/>", "hand": "<path d=\"M6.5 10.5V5.2a1.1 1.1 0 012.2 0V9.5 4.2a1.1 1.1 0 012.2 0V9.5 5a1.1 1.1 0 012.2 0v5-2.3a1.1 1.1 0 012.2 0V13a5 5 0 01-5 5h-.8c-1.8 0-2.9-.8-3.8-2.2L3.3 12.3a1.05 1.05 0 011.7-1.2l1.5 1.9\"/>", "move": "<path d=\"M4.5 3l11 7.2-4.7.9 2.7 5.2-1.9 1-2.7-5.2-3.4 3.2z\" fill=\"currentColor\" stroke=\"none\"/>", "brush": "<path d=\"M16.5 3.5a1.4 1.4 0 00-2 0L8.5 9.8l1.8 1.8 6.2-6.1a1.4 1.4 0 000-2zM8 10.5c-1.8-.2-3 1-3.2 2.6-.1 1.1-.5 1.9-1.5 2.6 2.6.9 5.9.2 6.2-2.6.1-.7-.3-1.5-.7-1.9z\"/>", "eraser": "<path d=\"M8.5 16.5l-4.7-4.7a1 1 0 010-1.4l6.6-6.6a1 1 0 011.4 0l4.4 4.4a1 1 0 010 1.4l-6.9 6.9zM7.2 7.8l5.8 5.8M8.5 16.5h8\"/>", "crop": "<path d=\"M6 2v12h12M2 6h12v12\"/>", "marq": "<rect x=\"3.5\" y=\"4.5\" width=\"13\" height=\"11\" stroke-dasharray=\"2.6 2\"/>", "lasso": "<path d=\"M10 3.5c3.9 0 7 1.9 7 4.3s-3.1 4.3-7 4.3-7-1.9-7-4.3 3.1-4.3 7-4.3z\" stroke-dasharray=\"2.6 2\"/><path d=\"M6.3 11.6c-1.3 1.3-1.3 3.2 0 4.2 1.1.8 2.5.3 2.5-.9 0-1.1-1.3-1.6-2.3-.9\"/>", "bucket": "<path d=\"M3.8 10.8l6-6 5.6 5.6-5.3 5.3a1.5 1.5 0 01-2.1 0L3.8 11.5a.5.5 0 010-.7zM8.2 6.4L6.3 4.5M4 11h11\"/><path d=\"M16.8 12.8c.8 1.2 1.3 2.1 1.3 2.7a1.3 1.3 0 01-2.6 0c0-.6.5-1.5 1.3-2.7z\" fill=\"currentColor\" stroke=\"none\"/>", "grad": "<rect x=\"3.5\" y=\"5\" width=\"13\" height=\"10\" rx=\"1\"/><path d=\"M4 14.5V5.5h12z\" fill=\"currentColor\" stroke=\"none\" opacity=\".75\"/>", "wand": "<path d=\"M3.5 16.5l8.2-8.2M10.3 6.9l2.8 2.8\"/><path d=\"M14.5 2v3M13 3.5h3M17.2 8.2v2M16.2 9.2h2M8 2.8v2M7 3.8h2\"/>"};
const LABEL={move:'移動',brush:'筆刷',eraser:'橡皮擦',text:'文字',rect:'矩形',ellipse:'橢圓',crop:'裁切',pick:'吸色',marq:'框選',lasso:'套索',bucket:'填色',grad:'漸層',wand:'去背',hand:'平移'};
const TOOLS=[['move','移','移動／變形 (V)'],['brush','筆','筆刷 (B)'],['eraser','擦','橡皮擦 (E)'],['text','字','文字 (T)'],['rect','矩','矩形 (U)'],['ellipse','圓','橢圓 (Shift+U)'],['crop','裁','裁切 (C)'],['pick','吸','滴管 (I)'],['marq','框','矩形選取 (M)，按住 Alt 拖曳＝橢圓'],['lasso','套','套索選取 (L)'],['bucket','桶','油漆桶 (Shift+G)'],['grad','漸','漸層 (G)'],['wand','魔','魔術棒去背 (W)'],['hand','手','手形 (H)']];

const sel=()=>S.layers.find(l=>l.id===S.sel)||null;
const idxOf=l=>S.layers.indexOf(l);
function newLayer(type,o){return Object.assign({id:uid++,name:'',type,x:S.doc.w/2,y:S.doc.h/2,w:100,h:100,rot:0,opacity:1,blend:'source-over',visible:true,locked:false,flipX:false,flipY:false,
  f:{br:100,ct:100,sa:100,hue:0,blur:0,gray:0,sep:0,inv:0},sh:{on:false,color:'#000000',alpha:.5,blur:16,x:0,y:8},ol:{on:false,color:'#ffffff',w:8},clip:false,parent:null,open:true,adj:null,amask:null,fx:{}},o);}
const cp=l=>({...l,sf:l.sf?l.sf.map(f=>({...f,p:{...f.p}})):undefined,f:{...l.f},sh:{...l.sh},ol:{...(l.ol||{on:false,color:'#ffffff',w:8})},adj:l.adj?{k:l.adj.k,p:{...l.adj.p}}:null,fx:l.fx?JSON.parse(JSON.stringify(l.fx)):{}});
const boxy=l=>l&&l.type!=='adjust'&&l.type!=='group';
function dirty(){dirtyComp=true;dirtyView=true;compPart=null;lowDirty=true;chgT=performance.now();}
/* 只有一小塊變了（例如仿製印章刷一筆）：畫面只重畫那一塊（文件座標的方框），不用整張重算 */
let compPart=null,lowC=null,lowDirty=true,lowT=0,chgT=0,ptrDown=false;addEventListener('pointerdown',()=>ptrDown=true,true);addEventListener('pointerup',()=>ptrDown=false,true);addEventListener('pointercancel',()=>ptrDown=false,true);
function dirtyRect(x0,y0,x1,y1){const full=dirtyComp&&!compPart;dirtyView=true;lowDirty=true;chgT=performance.now();if(full)return;dirtyComp=true;compPart=compPart?[Math.min(compPart[0],x0),Math.min(compPart[1],y0),Math.max(compPart[2],x1),Math.max(compPart[3],y1)]:[x0,y0,x1,y1];}

/* ---------- 歷史 ---------- */
/* 步驟記錄（v41）：每一步有名稱（自動比較前後猜「移動／改字…」）；完全沒改到東西的 commit 不另外記一步（只換選取不算一步） */
const cvIds=new WeakMap();let cvN=0;const cvId=c=>c?(cvIds.get(c)||(cvIds.set(c,++cvN),cvN)):0;
const fxSig=l=>Object.entries(l.fx||{}).filter(([k,v])=>v&&v.on);
const LKEYS=[[l=>[!!l.locked,!!l.lockA,!!l.lockPx,!!l.lockPos],'鎖定'],[l=>l.text,'改字'],[l=>l.rich?JSON.stringify(l.rich.r):'','改部分文字的樣式'],[l=>l.tw?l.tw.k+l.tw.b:'','文字變形'],[l=>[l.size,l.font,l.weight,l.italic,l.align,l.lh,l.ls],'改文字樣式'],[l=>[l.x,l.y],'移動'],[l=>[l.w,l.h,l.rot,l.flipX,l.flipY],'變形'],[l=>l.visible,'顯示／隱藏'],[l=>cvId(l.bmp),'畫圖'],[l=>l.sf?JSON.stringify(l.sf.map(f=>[f.k,f.p,f.on,cvId(f.m)])):'','濾鏡'],[l=>cvId(l.mask),'遮色片'],[l=>!!l.maskOff,'停用遮罩'],[l=>cvId(l.amask),'調整範圍'],[l=>l.name,'改名'],[l=>l.locked,'鎖定'],
  [l=>[l.color,l.fill,l.fillOn,l.stroke],'改顏色'],[l=>[l.opacity,l.blend],'改透明度／混合'],[l=>[l.f,l.sh,l.ol&&l.ol.on?l.ol:null,fxSig(l)],'改效果'],[l=>l.adj,'改調整'],[l=>[l.parent,l.open,l.clip],'改群組'],
  [l=>Object.entries(l).filter(([k,v])=>(v==null||typeof v!=='object')&&k[0]!=='_').map(([k,v])=>k+'='+v).join('|'),'修改']];
function histLabel(a,b){const d=JSON.stringify(a.doc)!==JSON.stringify(b.doc);const t=window.rabyHist?rabyHist.diff(a.layers,b.layers,l=>l.id,l=>l.name,LKEYS):'編輯';return t||(d?'改畫布':null);}
function commit(){if(S.aiHold){dirty();return;}/* AI 做一整段只算一個復原步驟（v461） */clearTimeout(addEventListener.t);if(S.warp&&S._lbl!=='扭曲變形')warpEnd();if(S.liq){const L=S.liq;S.liq=null;const l=S.layers.find(x=>x.id===L.id);if(l)l.visible=L.vis;if($('#liqBar'))$('#liqBar').style.display='none';}/* 方向鍵延後的存檔點：別的動作先存了就不用再存一次（不然 Ctrl+Z 要按兩次） */
  const snap={doc:{...S.doc},sel:S.sel,layers:S.layers.map(cp)},prev=hist[hi];let lab=prev?histLabel(prev,snap):'開始';if(lab&&S._lbl)lab=S._lbl;S._lbl=null;
  if(prev&&!lab)prev.sel=S.sel;else{snap.label=lab;hist=hist.slice(0,hi+1);hist.push(snap);if(hist.length>40)hist.shift();histTrim();hi=hist.length-1;}
  dirty();buildLayers();refreshProps();scheduleSave();showWelcome();if(window.rabyHist)rabyHist.refresh();}
/* v56：大圖每畫一筆，復原記錄就多存一整張（8000×6000 一張約 190MB），40 步會吃掉好幾 GB 讓分頁當掉。
   超過記憶體預算就先丟掉最舊的步驟（至少留 5 步），電腦記憶體小的預算也小。 */
const HIST_BUDGET=(window.rabyMob?0.35:(navigator.deviceMemory||8)<=4?0.7:2.2)*1073741824;
function histBytes(h,seen){let n=0;const add=cv=>{if(cv&&cv.width&&!seen.has(cv)){seen.add(cv);n+=cv.width*cv.height*4;}};for(const l of h.layers){for(const k of['bmp','mask']){const d=Object.getOwnPropertyDescriptor(l,k);if(!d)continue;if(d.get){const v=d.get.V;if(v.cv)add(v.cv);if(v.link&&!seen.has(v)){seen.add(v);n+=v.link.n;}}else add(d.value);}add(l.amask);if(l.sf)l.sf.forEach(f=>add(f.m));}return n;}
function histTrim(){const seen=new Set();histBytes({layers:S.layers},seen);let tot=0;const per=[];for(let i=hist.length-1;i>=0;i--){per[i]=histBytes(hist[i],seen);tot+=per[i];}
  let dropped=0;while(tot>HIST_BUDGET&&hist.length>5){tot-=per[dropped]||0;hist.shift();dropped++;}if(dropped&&!histTrim.told){histTrim.told=1;toast('圖很大，為了不讓瀏覽器當掉，只保留最近 '+hist.length+' 步可以復原');}}
window.RABY_HIST={list:()=>hist,cur:()=>hi,go:i=>restore(i),max:40};
function restore(i){const h=hist[i];if(!h)return;if(S.liq){S.liq=null;if($('#liqBar'))$('#liqBar').style.display='none';}if(S.warp){S.warp=null;if($('#warpBar'))$('#warpBar').style.display='none';}hi=i;S.doc={...h.doc};S.layers=h.layers.map(cp);S.sel=h.sel;S.crop=null;dirty();buildLayers();buildProps();scheduleSave();showWelcome();if(window.rabyHist)rabyHist.refresh();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};

/* ---------- 文字與形狀快取 ---------- */
const mctx=mk(4,4).getContext('2d'),cache=new Map();
const fontStr=l=>`${l.italic?'italic ':''}${l.weight} ${l.size}px ${l.font}`;
function setLS(c,l){try{c.letterSpacing=(l.ls||0)+'px';}catch(e){}}
/* 範本的字（v40）：fitW＝版面留給它的最大寬度，字變長時自動縮小字級（以 fitSize 為準），不會撐出畫面 */
function fitText(l){if(!(l.fitW>0)||l.noFit)return;if(l._fs!==l.size||!(l.fitSize>0))l.fitSize=l.size;l.size=l.fitSize;
  mctx.font=fontStr(l);setLS(mctx,l);let w=1;for(const s of l.text.split('\n'))w=Math.max(w,mctx.measureText(s||' ').width);
  if(w>l.fitW)l.size=Math.max(6,Math.floor(l.fitSize*l.fitW/w*100)/100);l._fs=l.size;}
function measureText(l){fitText(l);if(l.rich)psRich.sync(l);const rich=l.rich&&!l.vt&&!l.tp?psRich.layout(l):null;mctx.font=fontStr(l);setLS(mctx,l);let w=1;const lines=rich?[]:pLines(l);if(rich)w=rich.w;for(const s of lines)w=Math.max(w,mctx.measureText(s||' ').width);const ow=l.w,oh=l.h;l.w=l.bw>0?Math.ceil(l.bw):Math.ceil(w);l.h=Math.ceil(rich?rich.h:lines.length*l.size*l.lh);
  if(l.bw>0&&oh>0&&l.h!==oh){const d=(l.h-oh)/2,r=l.rot||0;l.x-=d*Math.sin(r);l.y+=d*Math.cos(r);}/* 段落文字：上緣固定，往下長 */
  /* 靠左／靠右的字：改字或字級時固定那一邊，像專業軟體一樣往右（或往左）長，不會兩邊一起長 */
  if(ow>0&&l.align&&l.align!=='center'&&l.w!==ow){const d=(l.w-ow)/2*(l.align==='left'?1:-1),r=l.rot||0;l.x+=d*Math.cos(r);l.y+=d*Math.sin(r);}}
const maskCache=new Map();
/* 正在用筆刷畫的就是這一層（v56：以前畫任何一層，所有圖層的濾鏡都暫時關掉、遮罩每格重算） */
const paintingL=l=>!!(l&&l.__live)||!!(drag&&drag.mode==='paint'&&drag.st&&drag.st.l===l);
function source(l){
  if(l.type==='image'&&l.sf&&l.sf.some(f=>f.on!==false)&&!paintingL(l)){const fb=filtered(l);if(!l.mask||l.mask.width!==fb.width||l.mask.height!==fb.height)return{cv:fb,dw:l.w,dh:l.h};let m=maskCache.get(l.id);if(!m||m.bmp!==fb||m.mask!==l.mask){const mc=cloneCv(fb),mx=mc.getContext('2d');mx.globalCompositeOperation='destination-in';mx.drawImage(l.mask,0,0);m={bmp:fb,mask:l.mask,cv:mc};maskCache.set(l.id,m);}return{cv:m.cv,dw:l.w,dh:l.h};}
  if(l.type==='image'){if(!l.mask||l.mask.width!==l.bmp.width||l.mask.height!==l.bmp.height)return{cv:l.bmp,dw:l.w,dh:l.h};let m=maskCache.get(l.id);if(!m||m.bmp!==l.bmp||m.mask!==l.mask||paintingL(l)){const mc=cloneCv(l.bmp),mx=mc.getContext('2d');mx.globalCompositeOperation='destination-in';mx.drawImage(l.mask,0,0);m={bmp:l.bmp,mask:l.mask,cv:mc};maskCache.set(l.id,m);}return{cv:m.cv,dw:l.w,dh:l.h};}
  let key,pad;
  if(l.type==='text'){pad=Math.ceil(l.strokeW+l.size*.25);key=JSON.stringify([l.text,l.font,l.size,l.weight,l.italic,l.color,l.stroke,l.strokeW,l.align,l.lh,l.ls,l.w,l.h]);if(l.rich){psRich.sync(l);if(l.rich)key+=JSON.stringify(l.rich.r);}}
  else{pad=Math.ceil(l.strokeW/2+2);key=JSON.stringify([l.kind,l.fill,l.fillOn,l.stroke,l.strokeW,l.radius,Math.round(l.w),Math.round(l.h),l.sides,l.inner,l.lw,l.arrow,l.dash,l.kind==='path'?l.vp:0]);}
  key+='|'+RS;let c=cache.get(l.id);
  if(!c||c.key!==key){
    const q=RS>1?Math.max(1,Math.min(RS,Math.sqrt(4e7/Math.max(1,(l.w+pad*2)*(l.h+pad*2))))):RS,cv=mk((l.w+pad*2)*q,(l.h+pad*2)*q),x=cv.getContext('2d');x.scale(q,q);
    if(l.type==='text'){
      x.font=fontStr(l);setLS(x,l);x.textBaseline='middle';x.textAlign=l.align;x.lineJoin='round';
      const px=l.align==='left'?pad:l.align==='center'?pad+l.w/2:pad+l.w,lines=pLines(l);
      if(l.rich)psRich.draw(x,l,pad);else{
      if(l.strokeW>0){x.lineWidth=l.strokeW*2;x.strokeStyle=l.stroke;lines.forEach((s,i)=>x.strokeText(s,px,pad+(i+.5)*l.size*l.lh));}
      x.fillStyle=l.color;lines.forEach((s,i)=>x.fillText(s,px,pad+(i+.5)*l.size*l.lh));}
    }else{
      x.beginPath();
      if(l.kind==='ellipse')x.ellipse(pad+l.w/2,pad+l.h/2,l.w/2,l.h/2,0,0,Math.PI*2);
      else if(l.kind==='polygon'){polyPts(l).forEach(([a,b],i)=>i?x.lineTo(pad+a,pad+b):x.moveTo(pad+a,pad+b));x.closePath();}
      else if(l.kind==='path'&&window.psVecTrace){psVecTrace(x,l,pad);}
      else if(l.kind==='line'){lineShape(x,l,pad);c={key,cv,pad};cache.set(l.id,c);return{cv:c.cv,dw:l.w+c.pad*2,dh:l.h+c.pad*2};}
      else x.roundRect(pad,pad,l.w,l.h,clamp(l.radius,0,Math.min(l.w,l.h)/2));
      if(l.fillOn&&!(l.kind==='path'&&l.vp&&!l.vp.some(q=>q.c))){x.fillStyle=l.fill;if(l.kind==='path'&&l.vp&&l.vp.some(q=>q.op!=null))psVecFill(x,l,pad);else if(l.kind==='path')x.fill('evenodd');else x.fill();}
      if(l.strokeW>0){x.lineWidth=l.strokeW;x.strokeStyle=l.stroke;x.stroke();}
    }
    c={key,cv,pad};cache.set(l.id,c);
  }
  return{cv:c.cv,dw:l.w+c.pad*2,dh:l.h+c.pad*2};
}
function filterStr(l,k){const f=l.f,a=[];if(f.br!==100)a.push(`brightness(${f.br}%)`);if(f.ct!==100)a.push(`contrast(${f.ct}%)`);if(f.sa!==100)a.push(`saturate(${f.sa}%)`);if(f.hue)a.push(`hue-rotate(${f.hue}deg)`);if(f.gray)a.push(`grayscale(${f.gray}%)`);if(f.sep)a.push(`sepia(${f.sep}%)`);if(f.inv)a.push(`invert(${f.inv}%)`);if(f.blur)a.push(`blur(${f.blur*k}px)`);return a.length?a.join(' '):'none';}
function hexA(hex,a){const n=parseInt(hex.slice(1),16);return`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
function hexRgb(hex){const n=parseInt(String(hex||"#000").slice(1),16);return[n>>16&255,n>>8&255,n&255];}
const olCache=new WeakMap();
/* 描邊：l.ol={on,color,w,pos 沒有＝外面／'in' 裡面／'mid' 一半一半,op 不透明 0-1} */
function outlined(l,s){const q=l.ol,pos=q.pos||'out',w0=q.w,r=Math.min(3,Math.max(1,s.cv.width/s.dw)),op=q.op==null?1:q.op,key=[q.color,w0,s.dw,s.dh,pos,op].join(),painting=drag&&drag.mode==='paint'&&drag.st&&drag.st.l===l;/* v56：只有正在畫的那一層要重算（以前畫任何一層，所有有描邊／樣式的圖層每格都重算） */let c=olCache.get(s.cv);
  if(c&&c.key===key&&!painting)return c.out;
  const w=pos==='mid'?w0/2:w0,p=pos==='in'?0:w,W=(s.dw+2*p)*r,H=(s.dh+2*p)*r,n=Math.min(48,Math.max(12,Math.ceil(w*r*1.5))),
    spread=(src,x,o)=>{for(let i=0;i<n;i++){const a=i/n*Math.PI*2;x.drawImage(src,(o+Math.cos(a)*w)*r,(o+Math.sin(a)*w)*r,s.dw*r,s.dh*r);}},tint=x=>{x.globalCompositeOperation='source-in';x.fillStyle=q.color;x.fillRect(0,0,x.canvas.width,x.canvas.height);x.globalCompositeOperation='source-over';};
  const t=mk(W,H),x=t.getContext('2d');
  if(pos!=='in'){spread(s.cv,x,w);tint(x);if(op<1){const u=mk(W,H),y=u.getContext('2d');y.globalAlpha=op;y.drawImage(t,0,0);y.globalAlpha=1;y.globalCompositeOperation='destination-out';y.drawImage(s.cv,w*r,w*r,s.dw*r,s.dh*r);x.clearRect(0,0,W,H);x.drawImage(u,0,0);}}
  x.drawImage(s.cv,p*r,p*r,s.dw*r,s.dh*r);
  if(pos!=='out'){/* 裡面：把「形狀以外」往裡面擴，再只留形狀裡的部分 */
    const m=Math.ceil(w)+1,iv=mk((s.dw+2*m)*r,(s.dh+2*m)*r),y=iv.getContext('2d');y.fillRect(0,0,iv.width,iv.height);y.globalCompositeOperation='destination-out';y.drawImage(s.cv,m*r,m*r,s.dw*r,s.dh*r);
    const g=mk(s.dw*r,s.dh*r),z=g.getContext('2d');for(let i=0;i<n;i++){const a=i/n*Math.PI*2;z.drawImage(iv,(Math.cos(a)*w-m)*r,(Math.sin(a)*w-m)*r);}z.globalCompositeOperation='destination-in';z.drawImage(s.cv,0,0,g.width,g.height);tint(z);x.globalAlpha=op;x.drawImage(g,p*r,p*r);x.globalAlpha=1;}
  c={key,out:{cv:t,dw:s.dw+2*p,dh:s.dh+2*p}};olCache.set(s.cv,c);return c.out;}
function drawLayer(c,l,k){
  let s=source(l);if(l.ol&&l.ol.on&&l.ol.w>0)s=outlined(l,s);if(fxOn(l))s=styled(l,s);s=mipPick(c,l,s);c.save();c.globalAlpha=l.opacity;c.globalCompositeOperation=l.blend;c.filter=filterStr(l,k);
  if(l.sh.on){c.shadowColor=hexA(l.sh.color,l.sh.alpha);c.shadowBlur=l.sh.blur*k;c.shadowOffsetX=l.sh.x*k;c.shadowOffsetY=l.sh.y*k;}
  c.translate(l.x,l.y);c.rotate(l.rot);c.scale(l.flipX?-1:1,l.flipY?-1:1);
  /* v56：只重畫一小塊時，只拿來源圖對應的那一塊來畫（大圖改過以後，整張縮小很慢） */
  const sub=REG&&!l.rot&&!(l.sh&&l.sh.on)&&!(l.f&&l.f.blur)&&subRect(c,l,s);if(sub)c.drawImage(s.cv,sub[0],sub[1],sub[2],sub[3],sub[4],sub[5],sub[6],sub[7]);else c.drawImage(s.cv,-s.dw/2,-s.dh/2,s.dw,s.dh);c.restore();
}
function subRect(c,l,s){const[ox,oy]=cvO(c.canvas),m=c.getTransform(),kx=m.a,ky=m.d;if(!kx||!ky||m.b||m.c)return null;
  /* REG（整張的像素）→ 這層的區域座標（中心為原點） */
  const ax=(REG.x-ox-m.e)/kx,bx=(REG.x+REG.w-ox-m.e)/kx,ay=(REG.y-oy-m.f)/ky,by=(REG.y+REG.h-oy-m.f)/ky;
  let x0=Math.max(-s.dw/2,Math.min(ax,bx)),x1=Math.min(s.dw/2,Math.max(ax,bx)),y0=Math.max(-s.dh/2,Math.min(ay,by)),y1=Math.min(s.dh/2,Math.max(ay,by));if(x1<=x0||y1<=y0)return[0,0,1,1,-1e6,-1e6,0,0];
  const sx=s.cv.width/s.dw,sy=s.cv.height/s.dh,X0=Math.max(0,Math.floor((x0+s.dw/2)*sx)-2),Y0=Math.max(0,Math.floor((y0+s.dh/2)*sy)-2),X1=Math.min(s.cv.width,Math.ceil((x1+s.dw/2)*sx)+2),Y1=Math.min(s.cv.height,Math.ceil((y1+s.dh/2)*sy)+2);
  return[X0,Y0,X1-X0,Y1-Y0,X0/sx-s.dw/2,Y0/sy-s.dh/2,(X1-X0)/sx,(Y1-Y0)/sy];}

/* ---------- 圖層樣式：疊加、光暈、內陰影、浮雕（陰影和描邊在 sh、ol） ---------- */
const FXD={co:{on:false,color:'#ff4d8d',alpha:1,mode:'source-over'},go:{on:false,c1:'#ff4d8d',c2:'#ffd166',angle:90,alpha:1,mode:'source-over',type:'lin',rev:'0',scale:100},og:{on:false,color:'#ffe066',alpha:.9,size:20},ig:{on:false,color:'#ffffff',alpha:.8,blur:12,mode:'screen'},is:{on:false,color:'#000000',alpha:.6,blur:10,x:3,y:4,mode:'multiply'},
  bv:{on:false,style:'inner',tech:'smooth',dir:'up',depth:100,size:6,soften:0,angle:120,alt:30,hc:'#ffffff',hm:'screen',ho:.75,sc:'#000000',sm:'multiply',so:.75},
  sa:{on:false,color:'#000000',mode:'multiply',alpha:.5,angle:19,dist:11,size:14,inv:true}};
const fxOn=l=>!!l.fx&&Object.keys(FXD).some(k=>l.fx[k]&&l.fx[k].on);
const fxGet=(l,k)=>{l.fx=l.fx||{};if(!l.fx[k])l.fx[k]={...FXD[k]};else l.fx[k]=Object.assign({},FXD[k],l.fx[k]);return l.fx[k];};
const fxCache=new WeakMap();
/* 距離轉換（每個點到最近的「另一邊」有多遠，像素），用來做斜角的高度 */
function edt1(f,n,d,v,z){let k=0;v[0]=0;z[0]=-1e20;z[1]=1e20;for(let q=1;q<n;q++){let s;while(true){const p=v[k];s=((f[q]+q*q)-(f[p]+p*p))/(2*q-2*p);if(s<=z[k]&&k>0){k--;continue;}break;}if(s<=z[k]){v[0]=q;z[0]=-1e20;z[1]=1e20;k=0;continue;}k++;v[k]=q;z[k]=s;z[k+1]=1e20;}
  k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const p=v[k];d[q]=(q-p)*(q-p)+f[p];}}
function edt(inside,W,H,want){const INF=1e20,g=new Float64Array(W*H),n=Math.max(W,H),f=new Float64Array(n),d=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1);
  for(let i=0;i<W*H;i++)g[i]=inside[i]===want?0:INF;
  for(let x=0;x<W;x++){for(let y=0;y<H;y++)f[y]=g[y*W+x];edt1(f,H,d,v,z);for(let y=0;y<H;y++)g[y*W+x]=d[y];}
  for(let y=0;y<H;y++){for(let x=0;x<W;x++)f[x]=g[y*W+x];edt1(f,W,d,v,z);for(let x=0;x<W;x++)g[y*W+x]=Math.sqrt(d[x]);}return g;}
function boxBlurF(a,W,H,rad){if(rad<.5)return a;const R=Math.round(rad),t=new Float32Array(W*H);for(let pass=0;pass<3;pass++){
  for(let y=0;y<H;y++){let acc=0;const o=y*W;for(let x=-R;x<=R;x++)acc+=a[o+clamp(x,0,W-1)];for(let x=0;x<W;x++){t[o+x]=acc/(2*R+1);acc+=a[o+Math.min(W-1,x+R+1)]-a[o+Math.max(0,x-R)];}}
  /* 直的那一趟也一列一列走（記憶體連續，大圖快好幾倍） */const S=new Float64Array(W);for(let y=-R;y<=R;y++)for(let x=0,o=clamp(y,0,H-1)*W;x<W;x++)S[x]+=t[o+x];
  for(let y=0;y<H;y++)for(let x=0,o=y*W,i=Math.min(H-1,y+R+1)*W,j=Math.max(0,y-R)*W;x<W;x++){a[o+x]=S[x]/(2*R+1);S[x]+=t[i+x]-t[j+x];}}return a;}
/* 完整版斜角和浮雕：內斜角、外斜角、浮雕、枕狀浮雕；平滑／硬邊；往上／往下；光源角度和高度；亮部、暗部各自的顏色、混合模式、強度 */
function bevelPart(A,W,H,q,r,hi,lo){const N=W*H,ins=new Uint8Array(N);for(let i=0;i<N;i++)ins[i]=A[i*4+3]>=128?1:0;
  const din=edt(ins,W,H,0),dout=edt(ins,W,H,1),sz=Math.max(.5,q.size*r),h=new Float32Array(N),wt=new Float32Array(N);
  for(let i=0;i<N;i++){const al=A[i*4+3]/255,dd=ins[i]?din[i]-.5:.5-dout[i];let t;
    if(q.style==='outer'){t=clamp((dd+sz)/sz,0,1);wt[i]=1-al;}
    else if(q.style==='emboss'){t=clamp((dd+sz/2)/sz,0,1);wt[i]=1;}
    else if(q.style==='pillow'){t=clamp(Math.abs(dd)/(sz/2),0,1);if(dd<0)t=-t;wt[i]=1;}
    else{t=clamp(dd/sz,0,1);wt[i]=al;}
    if(q.tech!=='hard')t=Math.sign(t)*Math.sin(Math.abs(t)*Math.PI/2);
    h[i]=q.dir==='down'?-t:t;}
  if(q.style==='pillow'){/* 枕狀：外面那一半往下凹 */for(let i=0;i<N;i++)if(h[i]<0||(!ins[i]&&q.dir!=='down'))h[i]=-Math.abs(h[i]);}
  if(q.tech!=='hard')boxBlurF(h,W,H,sz/5);
  if(q.soften>0)boxBlurF(h,W,H,q.soften*r/2);
  const K=sz*q.depth/100,an=q.angle*Math.PI/180,el=clamp(q.alt,0,90)*Math.PI/180,Lx=Math.cos(el)*Math.cos(an),Ly=-Math.cos(el)*Math.sin(an),Lz=Math.sin(el);
  const hc=hexRGB(q.hc),sc=hexRGB(q.sc);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(!wt[i])continue;
    const gx=(h[y*W+Math.min(W-1,x+1)]-h[y*W+Math.max(0,x-1)])/2*K,gy=(h[Math.min(H-1,y+1)*W+x]-h[Math.max(0,y-1)*W+x])/2*K,nl=Math.hypot(gx,gy,1),dt=(-gx*Lx-gy*Ly+Lz)/nl-Lz;
    if(dt>0){const a=clamp(dt/Math.max(.05,1-Lz),0,1)*wt[i]*255,j=i*4;hi.data[j]=hc[0];hi.data[j+1]=hc[1];hi.data[j+2]=hc[2];hi.data[j+3]=a;}
    else if(dt<0){const a=clamp(-dt/Math.max(.05,1-Lz),0,1)*wt[i]*255,j=i*4;lo.data[j]=sc[0];lo.data[j+1]=sc[1];lo.data[j+2]=sc[2];lo.data[j+3]=a;}}
}
/* 離邊緣夠遠的地方高度是平的，一定沒有亮暗，所以只算「附近有邊緣」的小塊（每塊外面多帶影響得到的範圍，結果跟整張一起算一樣） */
function bevelLayers(shape,W,H,q,r){const x=shape.getContext('2d'),hcv=mk(W,H),lcv=mk(W,H),hx=hcv.getContext('2d'),lx=lcv.getContext('2d'),sz=Math.max(.5,q.size*r),rd=v=>v<.5?0:3*Math.round(v);
  const M=Math.ceil(sz)+(q.tech!=='hard'?rd(sz/5):0)+(q.soften>0?rd(q.soften*r/2):0)+4,T=clamp(Math.round(M*2),128,1024),B=16,bw=Math.ceil(W/B),bh=Math.ceil(H/B),n=new Uint16Array(bw*bh);
  const D=new Uint32Array(x.getImageData(0,0,W,H).data.buffer);for(let y=0,i=0;y<H;y++)for(let k=0,o=(y>>4)*bw;k<W;k++,i++)n[o+(k>>4)]+=D[i]>>>31;
  for(let y=0;y<H;y+=T)for(let k=0;k<W;k+=T){const X0=Math.max(0,k-M),Y0=Math.max(0,y-M),X1=Math.min(W,k+T+M),Y1=Math.min(H,y+T+M);let has=0,no=0;
      for(let j=Y0>>4;j<=(Y1-1)>>4&&!(has&&no);j++)for(let i=X0>>4;i<=(X1-1)>>4;i++){const v=n[j*bw+i],full=Math.min(B,W-i*B)*Math.min(B,H-j*B);if(v)has=1;if(v<full)no=1;}
      if(!has||!no)continue;const w=X1-X0,h=Y1-Y0,A=new Uint8ClampedArray(w*h*4),A32=new Uint32Array(A.buffer),hi=new ImageData(w,h),lo=new ImageData(w,h);
      for(let j=0;j<h;j++)A32.set(D.subarray((Y0+j)*W+X0,(Y0+j)*W+X1),j*w);
      bevelPart(A,w,h,q,r,hi,lo);const tw=Math.min(T,W-k),th=Math.min(T,H-y);hx.putImageData(hi,X0,Y0,k-X0,y-Y0,tw,th);lx.putImageData(lo,X0,Y0,k-X0,y-Y0,tw,th);}
  return{hcv,lcv};}
/* 柔邊用的模糊（光暈、陰影、緞面）：模糊大的先縮小再算、再放大，看起來一樣但快很多；外面當透明 */
const blurF=r=>r<8?1:Math.min(8,Math.floor(r/4));
function blurSoft(src,r){const W=src.width,H=src.height,f=blurF(r);if(f===1){const o=mk(W,H),c=o.getContext('2d');c.filter=r>0?`blur(${r}px)`:'none';c.drawImage(src,0,0);c.filter='none';return o;}
  const sm=mk(Math.ceil(W/f),Math.ceil(H/f)),c=sm.getContext('2d'),b=mk(sm.width,sm.height),x=b.getContext('2d'),o=mk(W,H),u=o.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(src,0,0,W/f,H/f);x.filter=`blur(${Math.sqrt(r*r/f/f-.3)}px)`;x.drawImage(sm,0,0);x.filter='none';u.imageSmoothingQuality='high';u.drawImage(b,0,0,b.width*f,b.height*f);return o;}
/* 漸層疊加的顏色：q.st＝多個色標（頭尾顏色跟著 c1、c2）、type lin 直線／rad 放射／ang 角度／ref 對稱／dia 菱形、scale 大小 %、rev 反過來、ox oy 位移 %。B＝這層的範圍 */
function psGradFill(c,q,B,W,H){let st=q.st&&q.st.length>1?q.st.map((v,i,a)=>[v[0],i===0?q.c1:i===a.length-1?q.c2:v[1],v[2]==null?1:v[2]]):[[0,q.c1,1],[1,q.c2,1]];if(String(q.rev)==='1')st=st.map(v=>[1-v[0],v[1],v[2]]).reverse();const col=v=>{const h=hexRGB(v[1]);return`rgba(${h[0]},${h[1]},${h[2]},${v[2]})`;},ty=q.type||'lin';
  const a=q.angle*Math.PI/180,co=Math.cos(a),si=Math.sin(a),k=(q.scale||100)/100,cx=B.x+B.w/2+B.w*(q.ox||0)/100,cy=B.y+B.h/2+B.h*(q.oy||0)/100,half=Math.max(.5,(q.tight?Math.min(Math.abs(B.w/2/(co||1e-9)),Math.abs(B.h/2/(si||1e-9))):(Math.abs(co)*B.w+Math.abs(si)*B.h)/2)*k);let g;
  if(ty==='dia'){const z=Math.min(1,700/Math.max(W,H)),w=Math.max(1,Math.round(W*z)),h=Math.max(1,Math.round(H*z)),m=mk(w,h),x=m.getContext('2d'),I=x.createImageData(w,h),D=I.data,L=mk(256,1),lx=L.getContext('2d'),lg=lx.createLinearGradient(0,0,256,0);st.forEach(v=>lg.addColorStop(v[0],col(v)));lx.fillStyle=lg;lx.fillRect(0,0,256,1);const T=lx.getImageData(0,0,256,1).data;
    for(let y=0,j=0;y<h;y++)for(let i=0;i<w;i++,j+=4){const X=(i+.5)/z-cx,Y=(y+.5)/z-cy,t=Math.min(255,Math.round((Math.abs(X*co+Y*si)+Math.abs(-X*si+Y*co))/half*255))*4;D[j]=T[t];D[j+1]=T[t+1];D[j+2]=T[t+2];D[j+3]=T[t+3];}x.putImageData(I,0,0);const o=mk(W,H);o.getContext('2d').drawImage(m,0,0,W,H);return o;}
  if(ty==='rad')g=c.createRadialGradient(cx,cy,0,cx,cy,half);else if(ty==='ang')g=c.createConicGradient(a,cx,cy);else g=c.createLinearGradient(cx-co*half,cy-si*half,cx+co*half,cy+si*half);
  if(ty==='ref')st.forEach(v=>{g.addColorStop(.5+v[0]/2,col(v));g.addColorStop(.5-v[0]/2,col(v));});else if(ty==='ang')st.slice().reverse().forEach(v=>g.addColorStop(1-v[0],col(v)));else st.forEach(v=>g.addColorStop(v[0],col(v)));return g;}
function styled(l,s){const f=l.fx,r=Math.min(3,Math.max(1,s.cv.width/s.dw)),key=JSON.stringify([f,s.dw,s.dh]),painting=drag&&drag.mode==='paint'&&drag.st&&drag.st.l===l;
  let c=fxCache.get(s.cv);if(c&&c.key===key&&!painting)return c.out;
  const on=k=>f[k]&&f[k].on,F=k=>Object.assign({},FXD[k],f[k]);
  let pad=0;if(on('og'))pad=Math.max(pad,Math.ceil(F('og').size*1.5));if(on('is')){const q=F('is');pad=Math.max(pad,Math.ceil(q.blur*2+Math.hypot(q.x,q.y)));}if(on('ig'))pad=Math.max(pad,Math.ceil(F('ig').blur*2));
  if(on('bv')){const q=F('bv');pad=Math.max(pad,Math.ceil(q.size*(q.style==='inner'?1:1.2)+q.soften+4));}
  const P=Math.round(pad*r),W=Math.ceil(s.dw*r+2*P),H=Math.ceil(s.dh*r+2*P),body=mk(W,H),b=body.getContext('2d');b.drawImage(s.cv,P,P,s.dw*r,s.dh*r);
  const shape=cloneCv(body);
  /* 疊一層顏色（或漸層）上去，用指定的混合模式，只留在圖層形狀裡 */
  const overlay=(paint,mode,alpha)=>{const t=mk(W,H),tc=t.getContext('2d');tc.drawImage(body,0,0);tc.globalCompositeOperation=mode||'source-over';if(paint.getContext)tc.drawImage(paint,0,0);else{tc.fillStyle=paint;tc.fillRect(0,0,W,H);}tc.globalCompositeOperation='destination-in';tc.drawImage(shape,0,0);
    b.save();b.globalCompositeOperation='source-atop';b.globalAlpha=alpha;b.drawImage(t,0,0);b.restore();};
  if(on('co')){const q=F('co');overlay(q.color,q.mode,q.alpha);}
  const tight=()=>{if(tight.b)return tight.b;const d=new Uint32Array(shape.getContext('2d').getImageData(0,0,W,H).data.buffer);let x0=W,y0=H,x1=-1,y1=-1;for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++)if(d[i]>>>24>7){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;y1=y;}return tight.b=x1<0?{x:P,y:P,w:s.dw*r,h:s.dh*r}:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};},frame=q=>q.tight?tight():{x:P,y:P,w:s.dw*r,h:s.dh*r};
  if(on('go')){const q=F('go');overlay(psGradFill(b,q,frame(q),W,H),q.mode,q.alpha);}
  if(on('po')&&window.psPatPaint){const q=F('po'),a=frame(q),pp=psPatPaint(b,q,r,q.tight?[a.x+(q.ox||0)*r,a.y+(q.oy||0)*r]:null);if(pp)overlay(pp,q.mode,q.alpha);}
  const inner=(color,alpha,blur,ox,oy,mode)=>{const inv=mk(W,H),i=inv.getContext('2d');i.fillStyle=color;i.fillRect(0,0,W,H);i.globalCompositeOperation='destination-out';i.drawImage(shape,0,0);
    const t=mk(W,H),tc=t.getContext('2d');tc.drawImage(blurSoft(inv,blur*r),ox*r,oy*r);tc.globalCompositeOperation='destination-in';tc.drawImage(shape,0,0);b.save();b.globalAlpha=alpha;b.globalCompositeOperation=mode||'source-over';b.drawImage(t,0,0);b.restore();};
  if(on('is')){const q=F('is');inner(q.color,q.alpha,q.blur/2,q.x,q.y,q.mode);}
  if(on('ig')){const q=F('ig');inner(q.color,q.alpha,q.blur/2,0,0,q.mode);}
  if(on('sa')&&window.psSatin){const q=F('sa');psSatin(b,shape,W,H,q,r);}
  if(on('bv')){const q=F('bv'),{hcv,lcv}=bevelLayers(shape,W,H,q,r);
    const put=(cv,mode,alpha)=>{const t=mk(W,H),tc=t.getContext('2d');tc.drawImage(body,0,0);tc.globalCompositeOperation=mode;tc.drawImage(cv,0,0);
      /* 只換掉斜角有畫到的地方 */const m=mk(W,H),mc=m.getContext('2d');mc.drawImage(cv,0,0);mc.globalCompositeOperation='source-in';mc.drawImage(t,0,0);
      b.save();b.globalAlpha=alpha;b.drawImage(m,0,0);b.restore();};
    if(q.ho>0)put(hcv,q.hm,q.ho);if(q.so>0)put(lcv,q.sm,q.so);}
  let out=body;
  if(on('og')){const q=F('og');out=mk(W,H);const o=out.getContext('2d'),t=mk(W,H),tc=t.getContext('2d');tc.drawImage(shape,0,0);tc.globalCompositeOperation='source-in';tc.fillStyle=q.color;tc.fillRect(0,0,W,H);
    const g=blurSoft(t,q.size*r/2);o.globalAlpha=Math.min(1,q.alpha);o.drawImage(g,0,0);o.drawImage(g,0,0);o.globalAlpha=1;o.drawImage(body,0,0);}
  const res={cv:out,dw:W/r,dh:H/r};fxCache.set(s.cv,{key,out:res});return res;}
const FXUI=[
 ['co','色彩疊加',[['color','顏色'],['mode','混合模式',BLENDS],['alpha','強度',0,100,100]]],
 ['go','漸層疊加',[['c1','起點色'],['c2','終點色'],['mode','混合模式',BLENDS],['type','形式',[['lin','直線'],['rad','放射（從中間往外）'],['ref','對稱（中間往兩邊）'],['ang','角度（繞一圈）'],['dia','菱形']]],['rev','方向',[['0','照原本'],['1','反過來']]],['angle','角度（90＝由上到下）',0,360,1],['scale','大小（%）',10,150,1],['alpha','強度',0,100,100]]],
 ['og','外光暈',[['color','顏色'],['alpha','強度',0,100,100],['size','大小',1,80,1]]],
 ['ig','內光暈',[['color','顏色'],['mode','混合模式',BLENDS],['alpha','強度',0,100,100],['blur','大小',1,60,1]]],
 ['is','內陰影',[['color','顏色'],['mode','混合模式',BLENDS],['alpha','強度',0,100,100],['blur','模糊',0,60,1],['x','位移 X',-40,40,1],['y','位移 Y',-40,40,1]]],
 ['bv','斜角和浮雕',[['style','樣式',[['inner','內斜角（往內鼓起）'],['outer','外斜角（往外長出）'],['emboss','浮雕（邊緣兩邊都有）'],['pillow','枕狀浮雕（邊緣壓下去）']]],
   ['tech','邊緣',[['smooth','平滑圓潤'],['hard','硬邊（像刀切）']]],['dir','方向',[['up','往上凸'],['down','往下凹']]],
   ['depth','深度',1,1000,1],['size','大小',1,100,1],['soften','柔化',0,16,1],['angle','光源角度',0,360,1],['alt','光源高度',0,90,1],
   ['hc','亮部顏色'],['hm','亮部混合',BLENDS],['ho','亮部強度',0,100,100],['sc','暗部顏色'],['sm','暗部混合',BLENDS],['so','暗部強度',0,100,100]]]];
function fxSection(P,l){P.append(el('h4','','圖層樣式（疊加、光暈、斜角和浮雕）'));
  for(const [k,name,ps] of FXUI){P.append(uiRow(name,uiCheck(l,()=>fxGet(l,k).on,v=>{fxGet(l,k).on=v;setTimeout(buildProps);},'啟用')));
    if(!fxGet(l,k).on)continue;
    ps.forEach(a=>{if(a.length===2)P.append(uiRow(a[1],uiColor(l,()=>fxGet(l,k)[a[0]],v=>fxGet(l,k)[a[0]]=v)));
      else if(a.length===3){const sl=uiSelect(l,()=>fxGet(l,k)[a[0]],v=>fxGet(l,k)[a[0]]=v,a[2]);sl.style.flex='1';P.append(uiRow(a[1],sl));}
      else{const sc=a[4];P.append(uiRow(a[1],uiRange(l,()=>Math.round(fxGet(l,k)[a[0]]*sc),v=>fxGet(l,k)[a[0]]=v/sc,a[2],a[3],1)));}});}}
/* 多色色標條：get() → [[位置,色碼,不透明]…]，set(新陣列)；點＝加色標、拖＝移動、點兩下＝改顏色、右鍵或往下拖出去＝刪 */
function uiStops(l,get,set){const c=el('canvas');c.className='stBar';c.style.cssText='width:100%;height:34px;display:block;touch-action:none;cursor:copy';c.title='點一下加顏色，拖曳移動，點兩下改顏色，往下拖出去（或右鍵）刪掉';let S0=null,last=0,lk=-1;
  const paint=()=>{const w=c.clientWidth;if(!w)return;const r=devicePixelRatio||1,g=c.getContext('2d'),S=S0||get();c.width=w*r;c.height=34*r;g.scale(r,r);const G=g.createLinearGradient(6,0,w-6,0);S.forEach(v=>{const h=hexRGB(v[1]);G.addColorStop(clamp(v[0],0,1),`rgba(${h[0]},${h[1]},${h[2]},${v[2]==null?1:v[2]})`);});g.fillStyle=G;g.beginPath();g.roundRect(6,2,w-12,16,5);g.fill();for(const v of S){const x=6+v[0]*(w-12);g.beginPath();g.moveTo(x,19);g.lineTo(x+5,24);g.lineTo(x+5,33);g.lineTo(x-5,33);g.lineTo(x-5,24);g.closePath();g.fillStyle=v[1];g.fill();g.strokeStyle='#fff';g.lineWidth=1.2;g.stroke();}};
  const at=e=>{const r=c.getBoundingClientRect();return[clamp((e.clientX-r.left-6)/(r.width-12),0,1),e.clientY-r.bottom];},hit=t=>{const S=get();let k=-1,b=(window.rabyTch?16:8)/Math.max(1,c.clientWidth-12);S.forEach((v,i)=>{const d=Math.abs(v[0]-t);if(d<b){b=d;k=i;}});return k;},del=k=>{const S=get();if(S.length<3){toast('至少要兩個顏色');return;}set(S.filter((_,i)=>i!==k));touch(l);commit();paint();};
  const mix=t=>{const S=get();for(let i=1;i<S.length;i++)if(t<=S[i][0]){const a=S[i-1],b=S[i],k=clamp((t-a[0])/Math.max(1e-6,b[0]-a[0]),0,1),p=hexRGB(a[1]),q=hexRGB(b[1]);return['#'+p.map((v,j)=>Math.round(v+(q[j]-v)*k).toString(16).padStart(2,'0')).join(''),(a[2]??1)+((b[2]??1)-(a[2]??1))*k];}return[S[S.length-1][1],1];};
  c.oncontextmenu=e=>{e.preventDefault();const k=hit(at(e)[0]);if(k>=0)del(k);};
  c.onpointerdown=e=>{if(e.button)return;e.preventDefault();let[t]=at(e),k=hit(t),n=performance.now();const dbl=k>=0&&k===lk&&n-last<420,ask=()=>{last=0;const i=el('input');i.type='color';i.value=get()[k][1];i.style.cssText='position:fixed;left:'+e.clientX+'px;top:'+e.clientY+'px;width:1px;height:1px;opacity:0';document.body.append(i);i.oninput=()=>{set(get().map((v,j)=>j===k?[v[0],i.value,v[2]]:v));touch(l);paint();};i.onchange=()=>{commit();i.remove();};i.click();};
    last=n;if(k<0){const[h,o]=mix(t),S=[...get(),[t,h,o]].sort((a,b)=>a[0]-b[0]);k=S.findIndex(v=>v[0]===t);set(S);touch(l);commit();paint();last=0;}lk=k;let mv=false,out=false;c.setPointerCapture(e.pointerId);const B=get();
    c.onpointermove=m=>{const[u,dy]=at(m);if(!mv&&Math.abs(u-B[k][0])*c.clientWidth<3&&dy<20)return;mv=true;out=dy>26&&B.length>2;const lo=k?B[k-1][0]:0,hi=k<B.length-1?B[k+1][0]:1;set(out?B.filter((_,i)=>i!==k):B.map((v,i)=>i===k?[clamp(u,lo,hi),v[1],v[2]]:v));touch(l);paint();};c.onpointerup=c.onpointercancel=()=>{c.onpointermove=c.onpointerup=c.onpointercancel=null;if(mv)commit();else if(dbl)ask();};};
  upd.push(paint);new ResizeObserver(paint).observe(c);return c;}
{const _f=fxSection;fxSection=function(P,l){const r=_f.apply(this,arguments),q=l&&l.fx&&l.fx.go;if(q&&q.on){const a=[...P.querySelectorAll('.row')].find(e=>(e.querySelector('label')||{}).textContent==='終點色');if(a){const G=()=>{const o=fxGet(l,'go');return o.st&&o.st.length>1?o.st.map((v,i,z)=>[v[0],i===0?o.c1:i===z.length-1?o.c2:v[1],v[2]==null?1:v[2]]):[[0,o.c1,1],[1,o.c2,1]];},d=uiRow('多個顏色',uiStops(l,G,S=>{const o={...fxGet(l,'go'),c1:S[0][1],c2:S[S.length-1][1],st:S};if(S.length===2&&S[0][0]===0&&S[1][0]===1&&S[0][2]===1&&S[1][2]===1)delete o.st;l.fx={...l.fx,go:o};}));a.after(d);}}return r;};}
function setStyle(l,name,on,params){const sh={shadow:'sh',stroke:'ol'}[name];
  if(sh){const o=l[sh];o.on=on!==false;Object.assign(o,params||{});return;}
  const k={colorOverlay:'co',gradientOverlay:'go',outerGlow:'og',innerGlow:'ig',innerShadow:'is',bevel:'bv'}[name];if(!k)throw new Error('沒有這個樣式：'+name);
  const o=fxGet(l,k);o.on=on!==false;Object.assign(o,params||{});if(k==='go'&&params&&params.stops){o.st=params.stops.map(v=>[clamp(+v[0],0,1),v[1],v[2]==null?1:+v[2]]).sort((a,b)=>a[0]-b[0]);delete o.stops;if(o.st.length<2)throw new Error('stops 至少要兩個顏色');o.c1=o.st[0][1];o.c2=o.st[o.st.length-1][1];}}

/* ---------- 調整圖層（不改原圖，套在它下面所有東西上） ---------- */
const ADJ={
 bc:{n:'亮度／對比',p:[['br','亮度',-150,150,0],['ct','對比',-50,100,0],['legacy','舊版算法（比較硬）','chk',false]]},
 hs:{n:'色相／飽和度',p:[['hue','色相',-180,180,0],['sa','飽和度',-100,100,0],['li','明暗',-100,100,0],['cz','上色（整張變成同一個色調）','chk',false]]},
 bw:{n:'黑白',p:[['re','紅色變多亮',-200,300,40],['ye','黃色變多亮',-200,300,60],['gr','綠色變多亮',-200,300,40],['cy','青色變多亮',-200,300,60],['bl','藍色變多亮',-200,300,20],['ma','洋紅變多亮',-200,300,80]]},
 inv:{n:'反相',p:[]},
 lv:{n:'色階',p:[['bk','暗部',0,253,0],['ga','中間調',10,999,100],['wh','亮部',2,255,255],['ol','輸出最暗',0,255,0],['oh','輸出最亮',0,255,255]]},
 cv:{n:'曲線',p:[['y0','最暗',0,255,0],['y1','暗部',0,255,64],['y2','中間',0,255,128],['y3','亮部',0,255,192],['y4','最亮',0,255,255]]},
 ex:{n:'曝光度',p:[['ev','曝光（格）',-5,5,0,.05],['of','整體加亮減暗',-.5,.5,0,.005],['gm','中間調（1＝不變）',.1,5,1,.01]]},
 tm:{n:'色溫',p:[['t','冷 ↔ 暖',-100,100,0],['n','綠 ↔ 洋紅',-100,100,0]]},
 th:{n:'臨界值（變成純黑白）',p:[['v','分界亮度',1,255,128]]},
 po:{n:'色調分離',p:[['n','階數',2,255,4]]},
 gm:{n:'漸層對應',p:[['lo','暗部顏色','#1b1464'],['mid','中間顏色','#ff4d8d'],['hi','亮部顏色','#fff3b0']]},
 vib:{n:'自然飽和度',p:[['vib','自然飽和度（先加淡的顏色）',-100,100,0],['sat','飽和度',-100,100,0]]},
 cb:{n:'色彩平衡',p:[['sr','暗部：青 ↔ 紅',-100,100,0],['sg','暗部：洋紅 ↔ 綠',-100,100,0],['sb','暗部：黃 ↔ 藍',-100,100,0],['mr','中間調：青 ↔ 紅',-100,100,0],['mg','中間調：洋紅 ↔ 綠',-100,100,0],['mb','中間調：黃 ↔ 藍',-100,100,0],['hr','亮部：青 ↔ 紅',-100,100,0],['hg','亮部：洋紅 ↔ 綠',-100,100,0],['hb','亮部：黃 ↔ 藍',-100,100,0],['pl','保持明暗','chk',true]]},
 sc:{n:'選取顏色（只調某一類顏色的油墨）',p:[['abs','絕對（調得比較重）','chk',false]]},
 pf:{n:'相片濾鏡（加一層色調）',p:[['col','濾鏡顏色','#ec8a00'],['den','濃度（%）',0,100,25],['pl','保持明暗','chk',true]]},
 cm:{n:'色版混合器',p:[['rr','紅色輸出：用多少紅',-200,200,100],['rg','紅色輸出：用多少綠',-200,200,0],['rb','紅色輸出：用多少藍',-200,200,0],['gr','綠色輸出：用多少紅',-200,200,0],['gg','綠色輸出：用多少綠',-200,200,100],['gb','綠色輸出：用多少藍',-200,200,0],['br','藍色輸出：用多少紅',-200,200,0],['bg','藍色輸出：用多少綠',-200,200,0],['bb','藍色輸出：用多少藍',-200,200,100],['mono','變黑白（用紅色輸出那排）','chk',false]]}};
const SC_COLS=[['re','紅色'],['ye','黃色'],['gr','綠色'],['cy','青色'],['bl','藍色'],['ma','洋紅'],['wh','白色'],['ne','中間灰'],['bk','黑色']];
const adjDef=a=>a.length===3?a[2]:a[2]==='chk'?a[3]:a[4];
function adjDefaults(k){const p={};ADJ[k].p.forEach(a=>{p[a[0]]=adjDef(a);});return p;}
function monoCurve(xs,ys){const n=xs.length,d=[],m=[];for(let i=0;i<n-1;i++)d.push((ys[i+1]-ys[i])/(xs[i+1]-xs[i]));m.push(d[0]);for(let i=1;i<n-1;i++)m.push(d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2);m.push(d[n-2]);
  for(let i=0;i<n-1;i++){if(d[i]===0){m[i]=m[i+1]=0;continue;}const a=m[i]/d[i],b=m[i+1]/d[i],h=Math.hypot(a,b);if(h>3){const t=3/h;m[i]=t*a*d[i];m[i+1]=t*b*d[i];}}
  const out=new Uint8ClampedArray(256);let j=0;for(let x=0;x<256;x++){while(j<n-2&&x>xs[j+1])j++;const h=xs[j+1]-xs[j],t=(x-xs[j])/h,t2=t*t,t3=t2*t;out[x]=Math.round((2*t3-3*t2+1)*ys[j]+(t3-2*t2+t)*h*m[j]+(-2*t3+3*t2)*ys[j+1]+(t3-t2)*h*m[j+1]);}return out;}
/* 自然三次樣條（Photoshop 的曲線用這種），回傳一個函式；x 超出頭尾就用頭尾的值 */
function natSpline(xs,ys){const n=xs.length;if(n<3){return x=>{if(x<=xs[0])return ys[0];if(x>=xs[n-1])return ys[n-1];return ys[0]+(ys[1]-ys[0])*(x-xs[0])/(xs[1]-xs[0]);};}
  const h=[],al=[0],l=[1],mu=[0],z=[0],c=new Array(n).fill(0),b=[],d=[];for(let i=0;i<n-1;i++)h.push(xs[i+1]-xs[i]);
  for(let i=1;i<n-1;i++)al.push(3/h[i]*(ys[i+1]-ys[i])-3/h[i-1]*(ys[i]-ys[i-1]));
  for(let i=1;i<n-1;i++){l[i]=2*(xs[i+1]-xs[i-1])-h[i-1]*mu[i-1];mu[i]=h[i]/l[i];z[i]=(al[i]-h[i-1]*z[i-1])/l[i];}
  for(let j=n-2;j>=1;j--)c[j]=z[j]-mu[j]*c[j+1];
  for(let j=0;j<n-1;j++){b[j]=(ys[j+1]-ys[j])/h[j]-h[j]*(c[j+1]+2*c[j])/3;d[j]=(c[j+1]-c[j])/(3*h[j]);}
  return x=>{if(x<=xs[0])return ys[0];if(x>=xs[n-1])return ys[n-1];let j=0;while(j<n-2&&x>xs[j+1])j++;const t=x-xs[j];return ys[j]+b[j]*t+c[j]*t*t+d[j]*t*t*t;};}
function hexRGB(h){const n=parseInt(String(h).slice(1),16)||0;return[n>>16&255,n>>8&255,n&255];}
const lutOf=f=>{const t=new Uint8ClampedArray(256);for(let i=0;i<256;i++)t[i]=Math.round(clamp(f(i/255),0,1)*255);return t;};
/* 亮度／對比的對照表：新版照 Photoshop 的曲線形狀（反推的近似），舊版是一條穿過中灰的直線 */
function bcLut(br,ct,legacy){const P=127/255;
  if(legacy){const sh=br/255;return lutOf(t=>ct>0?(t+sh-P)*(100/Math.max(100-ct,1e-6))+P:(t-P)*((100+ct)/100)+P+sh);}
  const c=ct/100,cs=natSpline([0,63/255,191/255,1],[0,63/255-c*25/255,191/255+c*25/255,1]),b=br/150,ab=Math.abs(b);
  const N=256,xr=new Float64Array(N),yr=new Float64Array(N);
  for(let i=0;i<N;i++){const t=i/(N-1),h=.5*(ab*(1.65*Math.pow(t,.35)-Math.pow(t,10))+(1-ab)*(1.96*Math.pow(t,.4)+Math.pow(t,4))+Math.pow(t,1.25)),bs=b*t*(1-t)*h;xr[i]=t-bs;yr[i]=cs(t)+bs;}
  return lutOf(t=>{if(t<=xr[0])return yr[0];for(let i=1;i<N;i++)if(xr[i]>=t){const f=(t-xr[i-1])/((xr[i]-xr[i-1])||1);return yr[i-1]+(yr[i]-yr[i-1])*f;}return yr[N-1];});}
function lvLut(q){const bk=q.bk/255,wh=q.wh/255,g=clamp((q.ga||100)/100,.01,9.99),ol=(q.ol==null?0:q.ol)/255,oh=(q.oh==null?255:q.oh)/255,sc=Math.abs(wh-bk)>1e-9?wh-bk:1;
  return lutOf(t=>Math.pow(clamp((t-bk)/sc,0,1),1/g)*(oh-ol)+ol);}
function rgb2hsl(r,g,b){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;if(mx===mn)return[0,0,l];const d=mx-mn,s=l>.5?d/(2-mx-mn):d/(mx+mn);
  const h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?(b-r)/d+2:(r-g)/d+4;return[h/6,s,l];}
function hsl2rgb(h,s,l){if(s===0)return[l,l,l];const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=t=>{t=(t%1+1)%1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};return[f(h+1/3),f(h),f(h-1/3)];}
/* 幾組「只調某個顏色」的飽和度疊在一起時怎麼合併：21×21 的實測對照表（x＝已累積、y＝新加的，都是 -1~1）。
   數值取自開源專案 psd-tools（MIT 授權）對 Photoshop 的實測。 */
const SATG=[-100,-100,-100,-100,-100,-100,-100,-100,-100,-100,-100,-89,-76,-58,-35,-1,32,56,74,88,100,-100,-100,-100,-100,-100,-100,-100,-100,-100,-99,-90,-79,-66,-48,-25,9,36,58,75,88,100,-100,-100,-100,-100,-100,-100,-100,-100,-99,-89,-80,-69,-56,-38,-15,17,41,59,76,88,100,-100,-100,-100,-100,-100,-100,-100,-99,-90,-79,-70,-59,-46,-28,-5,22,44,61,76,89,100,-100,-100,-100,-100,-100,-100,-99,-89,-79,-70,-60,-49,-36,-18,5,28,47,62,77,89,100,-100,-100,-100,-100,-100,-99,-90,-79,-70,-60,-49,-39,-26,-8,13,33,49,64,77,89,100,-100,-100,-100,-100,-99,-90,-79,-70,-60,-50,-40,-29,-16,2,21,37,52,65,78,89,100,-100,-100,-100,-99,-89,-79,-70,-59,-50,-40,-30,-19,-6,11,26,41,54,66,78,89,100,-100,-100,-99,-90,-79,-70,-60,-50,-40,-30,-20,-9,4,19,31,44,56,67,79,89,100,-100,-99,-89,-79,-70,-60,-50,-40,-30,-19,-10,1,13,24,36,47,58,68,79,89,100,-100,-90,-80,-70,-60,-49,-40,-30,-20,-10,0,10,20,30,40,50,60,70,80,90,100,-89,-79,-69,-59,-49,-39,-29,-19,-9,1,10,17,26,35,43,52,61,70,80,90,100,-76,-66,-56,-46,-36,-26,-16,-6,4,13,20,26,33,39,47,55,63,71,81,90,100,-58,-48,-38,-28,-18,-8,2,11,19,24,30,35,39,46,52,59,65,73,81,90,100,-35,-25,-15,-5,5,13,21,26,31,36,40,43,47,52,57,62,68,74,82,90,100,-1,9,17,22,28,33,37,41,44,47,50,52,55,59,62,66,71,77,83,90,100,32,36,41,44,47,49,52,54,56,58,60,61,63,65,68,71,75,79,84,91,100,56,58,59,61,62,64,65,66,67,68,70,70,71,73,74,77,79,82,86,91,100,74,75,76,76,77,77,78,78,79,79,80,80,81,81,82,83,84,86,89,92,100,88,88,88,89,89,89,89,89,89,89,90,90,90,90,90,90,91,91,92,94,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100];
function satMix(x,y){const fx=(clamp(x,-1,1)+1)*10,fy=(clamp(y,-1,1)+1)*10,i=Math.min(19,Math.floor(fx)),j=Math.min(19,Math.floor(fy)),u=fx-i,v=fy-j,g=(a,b)=>SATG[a*21+b]/100;
  return g(i,j)*(1-u)*(1-v)+g(i+1,j)*u*(1-v)+g(i,j+1)*(1-u)*v+g(i+1,j+1)*u*v;}
/* 色相／飽和度「只調某個顏色」的範圍：梯形，兩邊漸變（角度 0~360） */
function bandW(h,q){const u=x=>((x%1)+1)%1,c=u(h-q[0]/360),ls=u((q[1]-q[0])/360),cs=u((q[2]-q[0])/360),rs=u((q[3]-q[0])/360);
  if(c>=ls&&c<=cs)return 1;if(c<ls)return ls>1e-9?c/ls:0;if(c<=rs)return rs-cs>1e-9?(rs-c)/(rs-cs):0;return 0;}
const lightOf=(v,L)=>L>0?v*(1-L)+L:L<0?v*(1+L):v;
/* 色相／飽和度最常見的情況（不只調某個顏色、不是上色）：獨立成小函式，瀏覽器編譯得比較好；直接在 6 段色相上算，不用算三次小數 */
function hsFast(d,H0,Sa,L){const N=d.length,ks=Sa>0?1/(1-Sa+.01):1+Sa,h6=(H0-Math.floor(H0))*6,la=L>0?1-L:L<0?1+L:1,lb=L>0?L:0;
  for(let i=0;i<N;i+=4){if(d[i+3]===0)continue;const r=d[i]/255*la+lb,g=d[i+1]/255*la+lb,b=d[i+2]/255*la+lb,mx=r>g?(r>b?r:b):(g>b?g:b),mn=r<g?(r<b?r:b):(g<b?g:b),l=(mx+mn)/2;
    const dd=mx-mn;let s=0;if(dd!==0){s=(l>.5?dd/(2-mx-mn):dd/(mx+mn))*ks;if(s>1)s=1;}
    if(s<=0){d[i]=d[i+1]=d[i+2]=l*255+.5;continue;}
    let h=(mx===r?(g-b)/dd+(g<b?6:0):mx===g?(b-r)/dd+2:(r-g)/dd+4)+h6;if(h>=6)h-=6;
    const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,k=h|0,f=h-k,P=p*255+.5,Q=q*255+.5,U=P+(Q-P)*f,D=Q-(Q-P)*f;
    if(k===0){d[i]=Q;d[i+1]=U;d[i+2]=P;}else if(k===1){d[i]=D;d[i+1]=Q;d[i+2]=P;}else if(k===2){d[i]=P;d[i+1]=Q;d[i+2]=U;}else if(k===3){d[i]=P;d[i+1]=D;d[i+2]=Q;}else if(k===4){d[i]=U;d[i+1]=P;d[i+2]=Q;}else{d[i]=Q;d[i+1]=P;d[i+2]=D;}}}
/* v429：把調整換成顯示卡看得懂的設定（shared/gpuadj.js），算法要跟 adjustCanvas 對得起來；回傳 null＝這種只能用一般算法 */
function gpuSpec(adj){const p=adj.p,T=(R,G,B)=>{const a=new Uint8Array(768);for(let i=0;i<256;i++){a[i*3]=R[i];a[i*3+1]=G[i];a[i*3+2]=B[i];}return{m:'lut',lut:a};},T1=t=>T(t,t,t),via=(C,R)=>R.map(v=>C[v]);
  switch(adj.k){
    case'bc':return T1(bcLut(p.br,p.ct,!!p.legacy));
    case'vib':return{m:'vib',u:{v:p.vib/100,sa:p.sat/100}};
    case'cb':return{m:'cb',u:{S:[p.sr,p.sg,p.sb],M:[p.mr,p.mg,p.mb],I:[p.hr,p.hg,p.hb],pl:p.pl?1:0}};
    case'pf':return{m:'pf',u:{col:hexRgb(p.col),k:p.den/100,pl:p.pl?1:0}};
    case'sc':return{m:'sc',u:{V:SC_COLS.map(c=>((p.v||{})[c[0]]||[0,0,0,0]).map(x=>(+x||0)/100)),ab:p.abs?1:0}};
    case'cm':return{m:'cm',u:{R:[p.rr,p.rg,p.rb],Q:[p.gr,p.gg,p.gb],B:[p.br,p.bg,p.bb],mono:p.mono?1:0}};
    case'hs':{const u={hu:p.hue/360,sa:p.sa/100,li:p.li/100};if(p.cz)return{m:'hc',u};const b=p.bands||[];if(!b.length)return{m:'hs',u};if(b.length>16)return null;return{m:'hb',tab:SATG,u:{...u,nb:b.length,BA:b.map(q=>q.slice(0,4)),BB:b.map(q=>[q[4],q[5],q[6],0])}};}
    case'bw':{if(p.re==null&&p.ye==null&&p.gr==null&&p.cy==null&&p.bl==null&&p.ma==null&&p.r!=null)return null;const D=adjDefaults('bw');return{m:'bw',u:{K:['re','ye','gr','cy','bl','ma'].map(k=>(p[k]??D[k])/100)}};}
    case'lv':{const t=lvLut(p);if(!p.chs)return T1(t);const c=p.chs.map(lvLut);return T(...c.map(R=>via(t,R)));}
    case'cv':{const pts=p.pts&&Object.keys(p.pts).length?p.pts:null;if(!pts)return T1(monoCurve([0,64,128,192,255],[p.y0,p.y1,p.y2,p.y3,p.y4]));const mkc=a=>{const s=[...a].sort((u,v)=>u[0]-v[0]),f=natSpline(s.map(q=>q[0]/255),s.map(q=>q[1]/255));return lutOf(f);},id=lutOf(t=>t),C=pts[0]?mkc(pts[0]):id;return T(...[1,2,3].map(i=>via(C,pts[i]?mkc(pts[i]):id)));}
    case'ex':{const g=clamp(p.gm,.01,9.99),k=Math.pow(2,p.ev);return T1(lutOf(v=>Math.pow(clamp(Math.pow(v,2.2)*k+p.of,0,1),1/g/2.2)));}
    case'tm':return{m:'add',u:{d:[p.t*.5+p.n*.2,-p.n*.4,-p.t*.5+p.n*.2]}};
    case'th':return{m:'th',u:{v:p.v}};
    case'po':{const n=clamp(Math.round(p.n),2,255);return T1(lutOf(v=>Math.floor(255/256*v*n)/(n-1)));}
    case'gm':{const A=hexRGB(p.lo),B=hexRGB(p.mid),C=hexRGB(p.hi),t=new Uint8ClampedArray(768);for(let i=0;i<256;i++){const u=i/255,f=u<.5?u*2:(u-.5)*2,P=u<.5?A:B,Q=u<.5?B:C;for(let c=0;c<3;c++)t[i*3+c]=P[c]+(Q[c]-P[c])*f;}return{m:'map',lut:t,u:{w:[.299,.587,.114]}};}}
  return null;}
function adjustCanvas(snap,adj){if(window.rabyGpuAdj&&adj.k!=='inv'){const g=rabyGpuAdj.run(snap,gpuSpec(adj));if(g)return g;}
  const W=snap.width,H=snap.height,o=mk(W,H),x=o.getContext('2d'),p=adj.p;
  if(adj.k==='inv'){x.filter='invert(100%)';x.drawImage(snap,0,0);x.filter='none';return o;}
  x.drawImage(snap,0,0);const im=x.getImageData(0,0,W,H),d=im.data,N=d.length;
  const lut3=(R,G,B)=>{for(let i=0;i<N;i+=4){if(!d[i+3])continue;d[i]=R[d[i]];d[i+1]=G[d[i+1]];d[i+2]=B[d[i+2]];}};
  if(adj.k==='bc'){const t=bcLut(p.br,p.ct,!!p.legacy);lut3(t,t,t);}
  else if(adj.k==='vib'){const v=p.vib/100,sa=p.sat/100;for(let i=0;i<N;i+=4){const r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),L=r*.299+g*.587+b*.114,st=(mx-mn)/255,
      skin=(r>g&&g>b&&st<.6)?.5:1,k=(1+v*(v>0?(1-st)*skin:1))*(1+sa);d[i]=L+(r-L)*k;d[i+1]=L+(g-L)*k;d[i+2]=L+(b-L)*k;}}
  else if(adj.k==='cb'){for(let i=0;i<N;i+=4){const r=d[i],g=d[i+1],b=d[i+2],L=(r*.299+g*.587+b*.114)/255,ws=clamp(1-L*2.2,0,1),wh=clamp(L*2.2-1.2,0,1),wm=clamp(1-Math.abs(L-.5)*2.2,0,1),f=1.1;
      let R=r+(p.sr*ws+p.mr*wm+p.hr*wh)*f,G=g+(p.sg*ws+p.mg*wm+p.hg*wh)*f,B=b+(p.sb*ws+p.mb*wm+p.hb*wh)*f;
      if(p.pl){const d2=(r*.299+g*.587+b*.114)-(R*.299+G*.587+B*.114);R+=d2;G+=d2;B+=d2;}d[i]=R;d[i+1]=G;d[i+2]=B;}}
  else if(adj.k==='pf'){const c=hexRgb(p.col),k=p.den/100;for(let i=0;i<N;i+=4){const r=d[i],g=d[i+1],b=d[i+2];let R=r*(1-k)+r*c[0]/255*k*1.6,G=g*(1-k)+g*c[1]/255*k*1.6,B=b*(1-k)+b*c[2]/255*k*1.6;
      if(p.pl){const L0=r*.299+g*.587+b*.114,L1=R*.299+G*.587+B*.114;if(L1>0){const m=L0/L1;R*=m;G*=m;B*=m;}}d[i]=R;d[i+1]=G;d[i+2]=B;}}
  else if(adj.k==='sc'){/* v118 選取顏色：每一點先算它屬於紅黃綠青藍洋紅／白／中性灰／黑各多少（權重），
      再照該顏色的 青洋紅黃黑 滑桿改油墨量（油墨＝1−色版值）。相對＝照原本油墨多少按比例增減（沒有油墨的就不變），絕對＝直接加減。 */
    const V=p.v||{},ab=!!p.abs,cls=SC_COLS.map(c=>(V[c[0]]||[0,0,0,0]).map(x=>(+x||0)/100)),on=cls.map(a=>a.some(x=>x));
    if(on.some(x=>x))for(let i=0;i<N;i+=4){if(!d[i+3])continue;const r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),md=r+g+b-mx-mn;
      const W=[r===mx&&r>md?mx-md:0,b===mn&&b<md?md-mn:0,g===mx&&g>md?mx-md:0,r===mn&&r<md?md-mn:0,b===mx&&b>md?mx-md:0,g===mn&&g<md?md-mn:0,mn>.5?(mn-.5)*2:0,Math.max(0,1-(Math.abs(mx-.5)+Math.abs(mn-.5))),mx<.5?(.5-mx)*2:0];
      let I=[1-r,1-g,1-b];const I0=I.slice();
      for(let k=0;k<9;k++){const w=W[k];if(!w||!on[k])continue;const a=cls[k];for(let c=0;c<3;c++){const s2=a[c]+a[3];if(!s2)continue;I[c]+=ab?w*s2*(s2>0?1-I0[c]:1):w*s2*I0[c];}}
      d[i]=(1-I[0])*255;d[i+1]=(1-I[1])*255;d[i+2]=(1-I[2])*255;}}
  else if(adj.k==='cm'){for(let i=0;i<N;i+=4){const r=d[i],g=d[i+1],b=d[i+2],R=(p.rr*r+p.rg*g+p.rb*b)/100;if(p.mono){d[i]=d[i+1]=d[i+2]=R;continue;}d[i]=R;d[i+1]=(p.gr*r+p.gg*g+p.gb*b)/100;d[i+2]=(p.br*r+p.bg*g+p.bb*b)/100;}}
  else if(adj.k==='hs'){const H0=p.hue/360,Sa=p.sa/100,L=p.li/100,BD=p.bands&&p.bands.length?p.bands:null;
    if(!BD&&!p.cz){/* v56：最常見的情況（不只調某個顏色）不配置陣列、直接算，快 4 倍以上 */
      if(!H0&&!Sa&&!L){x.putImageData(im,0,0);return o;}
      hsFast(d,H0,Sa,L);
      x.putImageData(im,0,0);return o;}
    for(let i=0;i<N;i+=4){if(!d[i+3])continue;let r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255;
      if(p.cz){let[h,s,l]=rgb2hsl(r,g,b);[r,g,b]=hsl2rgb(((H0%1)+1)%1,clamp(Sa,0,1),clamp(lightOf(l,L),0,1));}
      else{r=lightOf(r,L);g=lightOf(g,L);b=lightOf(b,L);let[h,s,l]=rgb2hsl(r,g,b),bh=0,bs=0,bl=0;
        if(BD){for(const q of BD){const w=bandW(h,q);if(!w)continue;bh+=q[4]/360*w;bl=clamp(bl+q[6]/100*w,-1,1);const sv=q[5]/100;bs=satMix(bs,sv>0?sv*(1-Math.pow(1-w,1.5/(1-sv**4+.05))):sv*w);}
          if(bl){/* 個別顏色的明暗：在 HSV 裡做 */let V=l+s*Math.min(l,1-l),SV=V>0?2*(1-l/V):0;
            if(bl>=0)SV=SV*(1-bl);else{V=clamp(V*(1+bl*SV),0,1);const dv=1/(SV+1e-3);SV=clamp(1+(dv-1)/(Math.abs(bl)-dv+1e-3),0,1);}
            l=V*(1-SV/2);s=(l>0&&l<1)?(V-l)/Math.min(l,1-l):0;}}
        h+=H0+bh;const sat=(v,k)=>clamp(k>0?v/(1-k+.01):v*(1+k),0,1);s=sat(sat(s,Sa),bs);[r,g,b]=hsl2rgb(h,s,l);}
      d[i]=r*255+.5;d[i+1]=g*255+.5;d[i+2]=b*255+.5;}}
  else if(adj.k==='bw'){
    if(p.re==null&&p.ye==null&&p.gr==null&&p.cy==null&&p.bl==null&&p.ma==null&&p.r!=null){let a=p.r,b=p.g,c=p.b;const sm=a+b+c||1;a/=sm;b/=sm;c/=sm;for(let i=0;i<N;i+=4){const v=d[i]*a+d[i+1]*b+d[i+2]*c;d[i]=d[i+1]=d[i+2]=v;}}
    else{const D=adjDefaults('bw'),sl=['re','ye','gr','cy','bl','ma'].map(k=>(p[k]??D[k])/100);
      for(let i=0;i<N;i+=4){const r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),sp=mx-mn;let v=mn;
        if(sp>0){let h=mx===r?(((g-b)/sp)%6+6)%6:mx===g?(b-r)/sp+2:(r-g)/sp+4;const k=Math.floor(h),f=h-k,w=sl[k%6]*(1-f)+sl[(k+1)%6]*f;v=mn+sp*w;}
        d[i]=d[i+1]=d[i+2]=v;}}}
  else if(adj.k==='lv'){const t=lvLut(p);if(p.chs){const[R,G,B]=p.chs.map(lvLut);for(let i=0;i<N;i+=4){d[i]=t[R[d[i]]];d[i+1]=t[G[d[i+1]]];d[i+2]=t[B[d[i+2]]];}}else lut3(t,t,t);}
  else if(adj.k==='cv'){const pts=p.pts&&Object.keys(p.pts).length?p.pts:null;
    const mkc=a=>{const s=[...a].sort((u,v)=>u[0]-v[0]),f=natSpline(s.map(q=>q[0]/255),s.map(q=>q[1]/255));return lutOf(f);},id=lutOf(t=>t);
    if(pts){const C=pts[0]?mkc(pts[0]):id,R=pts[1]?mkc(pts[1]):id,G=pts[2]?mkc(pts[2]):id,B=pts[3]?mkc(pts[3]):id;for(let i=0;i<N;i+=4){d[i]=C[R[d[i]]];d[i+1]=C[G[d[i+1]]];d[i+2]=C[B[d[i+2]]];}}
    else{const t=monoCurve([0,64,128,192,255],[p.y0,p.y1,p.y2,p.y3,p.y4]);lut3(t,t,t);}}
  else if(adj.k==='ex'){const g=clamp(p.gm,.01,9.99),k=Math.pow(2,p.ev),t=lutOf(v=>Math.pow(clamp(Math.pow(v,2.2)*k+p.of,0,1),1/g/2.2));lut3(t,t,t);}
  else if(adj.k==='tm'){const tr=p.t*.5,tb=-p.t*.5,tg=-p.n*.4,tx=p.n*.2;for(let i=0;i<N;i+=4){d[i]+=tr+tx;d[i+1]+=tg;d[i+2]+=tb+tx;}}
  else if(adj.k==='th'){for(let i=0;i<N;i+=4){const v=Math.round(d[i]*.3+d[i+1]*.59+d[i+2]*.11)>=p.v?255:0;d[i]=d[i+1]=d[i+2]=v;}}
  else if(adj.k==='po'){const n=clamp(Math.round(p.n),2,255),t=lutOf(v=>Math.floor(255/256*v*n)/(n-1));lut3(t,t,t);}
  else if(adj.k==='gm'){const A=hexRGB(p.lo),B=hexRGB(p.mid),C=hexRGB(p.hi),T=new Uint8ClampedArray(256*3);for(let i=0;i<256;i++){const u=i/255,f=u<.5?u*2:(u-.5)*2,P=u<.5?A:B,Q=u<.5?B:C;for(let c=0;c<3;c++)T[i*3+c]=P[c]+(Q[c]-P[c])*f;}
    for(let i=0;i<N;i+=4){const v=Math.round(d[i]*.299+d[i+1]*.587+d[i+2]*.114);d[i]=T[v*3];d[i+1]=T[v*3+1];d[i+2]=T[v*3+2];}}
  x.putImageData(im,0,0);return o;}
const adjCore=adjustCanvas;/* 原本那支（後面會再包 LUT、漸層對應、取代顏色），背景程式用它的原始碼 */
/* 畫布的位置：comp 只畫一部分時 __ox/__oy＝它左上角在整張（倍率 k）裡的像素位置；REG＝這次只重畫的範圍 */
const cvO=cv=>[cv.__ox||0,cv.__oy||0];
function regOf(cv){const[ox,oy]=cvO(cv);if(!REG)return{x:0,y:0,w:cv.width,h:cv.height};const x=Math.max(ox,REG.x),y=Math.max(oy,REG.y),x1=Math.min(ox+cv.width,REG.x+REG.w),y1=Math.min(oy+cv.height,REG.y+REG.h);return{x:x-ox,y:y-oy,w:Math.max(1,x1-x),h:Math.max(1,y1-y)};}
/* 群組、剪裁用的暫存畫布：只開「這次要畫的範圍」那麼大 */
function subCv(cv,k){const[ox,oy]=cvO(cv),r=regOf(cv),t=mk(r.w,r.h);t.__ox=ox+r.x;t.__oy=oy+r.y;t.__fw=cv.__fw||cv.width;t.__fh=cv.__fh||cv.height;const tc=t.getContext('2d');tc.setTransform(k,0,0,k,-t.__ox,-t.__oy);return[t,tc];}
function putSub(c,t,alpha,blend){const[ox,oy]=cvO(c.canvas);c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=alpha;c.globalCompositeOperation=blend;c.drawImage(t,t.__ox-ox,t.__oy-oy);c.restore();}
/* v57：拖曳移動／縮放中，大範圍的調整圖層先用一半解析度算（快 4 倍），放開滑鼠後馬上用完整解析度重畫 */
/* v64：拖屬性面板的滑桿時也一樣（例如拖調整圖層的數值，每一格都要重算整張） */
let sliderDown=false,sliderTok=null;addEventListener('pointerdown',e=>{if(e.target&&e.target.type==='range'&&e.target.closest&&e.target.closest('#props')){sliderDown=true;sliderTok={};}},true);addEventListener('pointerup',()=>{if(sliderDown){sliderDown=false;if(typeof dirty==='function')dirty();}},true);
const dragLite=()=>sliderDown||!!(drag&&/^(move|resize|rotate|gmove)$/.test(drag.mode));let liteUsed=false;
function applyAdjust(c,l){if(!l.adj||!ADJ[l.adj.k])return;const cvs=c.canvas,r=regOf(cvs),[ox,oy]=cvO(cvs),half=dragLite()&&r.w*r.h>5e5&&(liteUsed=true),snap=half?mk(Math.ceil(r.w/2),Math.ceil(r.h/2)):mk(r.w,r.h);
  {const sc=snap.getContext('2d');if(half){sc.imageSmoothingQuality='medium';sc.drawImage(cvs,r.x,r.y,r.w,r.h,0,0,snap.width,snap.height);}else sc.drawImage(cvs,-r.x,-r.y);}
  let out=adjustCanvas(snap,l.adj);if(half){const o2=mk(r.w,r.h),x2=o2.getContext('2d');x2.imageSmoothingQuality='medium';x2.drawImage(out,0,0,r.w,r.h);out=o2;}if(amOn(l)){const o=out.getContext('2d');o.globalCompositeOperation='destination-in';const am_=amAt(l),ak_=(cvs.__fw||cvs.width)/S.doc.w;o.drawImage(l.amask,am_[0]*ak_-(r.x+ox),am_[1]*ak_-(r.y+oy),cvs.__fw||cvs.width,cvs.__fh||cvs.height);}
  c.save();c.setTransform(1,0,0,1,0,0);c.filter='none';c.globalAlpha=l.opacity;c.globalCompositeOperation='source-atop';c.drawImage(out,r.x,r.y);c.restore();}
const kidsOf=g=>S.layers.filter(x=>x.parent===g.id);
const amOn=l=>l.amask&&!l.maskOff;
/* 整組拖曳到一半時，遮罩也先跟著移（放開才真的改遮罩畫布） */
const amAt=l=>drag&&drag.mode==='gmove'&&drag.moved&&(l===drag.g||isAncestor(drag.g,l))?[drag.last.x,drag.last.y]:[0,0];
function renderList(c,cv,k,L){
  for(let i=0;i<L.length;i++){const l=L[i];
    if(l.type==='group'&&!(L[i+1]&&L[i+1].clip)){if(!l.visible)continue;const mem=kidsOf(l);if(!mem.length)continue;
      if(l.opacity>=1&&l.blend==='source-over'&&!l.iso&&!amOn(l)){renderList(c,cv,k,mem);continue;}
      const[tmp,tc]=subCv(c.canvas,k);renderList(tc,tmp,k,mem);if(amOn(l)){tc.globalCompositeOperation='destination-in';tc.drawImage(l.amask,...amAt(l),S.doc.w,S.doc.h);tc.globalCompositeOperation='source-over';}putSub(c,tmp,l.opacity,l.blend);continue;}
    if(l.type==='adjust'){if(l.visible)applyAdjust(c,l);continue;}
    const grp=clipOn(L,i);if(!grp.length){if(l.visible)drawLayer(c,l,k);continue;}
    if(l.visible)clipStack(c,k,l,grp);i+=grp.length;}}
/* 剪裁在第 i 層上面的那些圖層（v509：群組也可以剪裁、也可以當底） */
function clipOn(L,i){const g=[];while(i+1+g.length<L.length&&L[i+1+g.length].clip)g.push(L[i+1+g.length]);return g;}
/* v509 剪裁遮色片裡的圖層也照自己的混合模式：先把底的顏色填到不透明，上面的一層一層混上去，最後照底原本的透明度剪掉（跟專業軟體的「將剪裁圖層混合成群組」一樣）。
   以前一律用一般模式疊，設了色彩增值、濾色也沒作用。都是一般模式時照舊走比較快的 source-atop。 */
function clipStack(c,k,l,grp){const id=(x,f)=>{x.save();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;f(x);x.restore();},sub=q=>{const[t,x]=subCv(c.canvas,k);renderList(x,t,k,kidsOf(q));if(amOn(q)){x.globalCompositeOperation='destination-in';x.drawImage(q.amask,...amAt(q),S.doc.w,S.doc.h);x.globalCompositeOperation='source-over';}return[t,x];};
  let tmp,tc;if(l.type==='group')[tmp,tc]=sub(l);else{[tmp,tc]=subCv(c.canvas,k);drawLayer(tc,{...l,opacity:1,blend:'source-over'},k);}
  const hard=grp.some(g=>g.visible&&g.type!=='adjust'&&(g.blend||'source-over')!=='source-over');let O=tmp,oc=tc;
  if(hard){[O,oc]=subCv(c.canvas,k);id(oc,x=>{x.drawImage(tmp,0,0);for(let n=0;n<6;n++)x.drawImage(O,0,0);});}
  for(const g of grp){if(!g.visible)continue;if(g.type==='adjust')applyAdjust(oc,g);else if(g.type==='group')putSub(oc,sub(g)[0],g.opacity,hard?g.blend:'source-atop');else drawLayer(oc,{...g,blend:hard?g.blend||'source-over':'source-atop'},k);}
  if(hard)id(oc,x=>{x.globalCompositeOperation='destination-in';x.drawImage(tmp,0,0);});
  putSub(c,O,l.opacity,l.blend);}
function renderDoc(cv,k,forceBg){const oldRS=RS;RS=Math.min(4,Math.max(1,Math.round(k*4)/4));try{renderDoc0(cv,k,forceBg);}finally{RS=oldRS;}}
/* v56：拖曳移動／縮放／旋轉時，被拖的圖層「下面」那些圖層合成一次存起來，之後每格只畫上面的部分 */
let belowC=null;
function dragTop(top){if(!drag&&!sliderDown)return-1;const m=drag?drag.mode:'slider';let ls=null;if(m==='move'||m==='resize'||m==='rotate'||m==='slider')ls=selLayers();else if(m==='gmove'&&drag.g)ls=blockOf(drag.g);if(!ls||!ls.length)return-1;
  let i0=Infinity;for(const l of ls){if(!l)continue;let t=l,n=0;while(t&&t.parent&&n++<20)t=S.layers.find(x=>x.id===t.parent);const j=top.indexOf(t);if(j<0)return-1;i0=Math.min(i0,j);}
  while(i0>0&&i0<top.length&&top[i0].clip)i0--;return i0>0&&i0<top.length?i0:-1;}
function renderDoc0(cv,k,forceBg){const c=cv.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);const[ox,oy]=cvO(cv);c.setTransform(k,0,0,k,-ox,-oy);
  const top=S.layers.filter(l=>!l.parent),bg=()=>{if(S.doc.bgOn||forceBg){c.fillStyle=S.doc.bgOn?S.doc.bg:'#ffffff';c.fillRect(0,0,S.doc.w,S.doc.h);}};
  const i0=cv===comp?dragTop(top):-1;
  if(i0>0){const B=belowC;if(!B||B.drag!==(drag||sliderTok)||B.i0!==i0||B.k!==k||B.cv.width!==cv.width||B.cv.height!==cv.height||B.ox!==ox||B.oy!==oy||B.bg!==S.doc.bg+S.doc.bgOn+!!forceBg){
      const b=mk(cv.width,cv.height);b.__ox=ox;b.__oy=oy;b.__fw=cv.__fw;b.__fh=cv.__fh;const bc=b.getContext('2d');bc.setTransform(k,0,0,k,-ox,-oy);const r0=REG;REG=null;
      if(S.doc.bgOn||forceBg){bc.fillStyle=S.doc.bgOn?S.doc.bg:'#ffffff';bc.fillRect(0,0,S.doc.w,S.doc.h);}renderList(bc,b,k,top.slice(0,i0));REG=r0;
      belowC={drag:drag||sliderTok,i0,k,cv:b,ox,oy,bg:S.doc.bg+S.doc.bgOn+!!forceBg};}
    c.setTransform(1,0,0,1,0,0);c.drawImage(belowC.cv,0,0);c.setTransform(k,0,0,k,-ox,-oy);renderList(c,cv,k,top.slice(i0));return;}
  belowC=null;bg();renderList(c,cv,k,top);}

/* ---------- 畫面 ---------- */
const checker=(()=>{const c=mk(16,16),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,16,16);x.fillStyle='#d6d6d6';x.fillRect(0,0,8,8);x.fillRect(8,8,8,8);return c;})();
function resizeView(){const r=$('#stage').getBoundingClientRect(),d=devicePixelRatio||1;view.width=Math.max(1,r.width*d);view.height=Math.max(1,r.height*d);dirtyView=true;}
function fit(){const m=innerWidth<=820?28:80;const r=$('#stage').getBoundingClientRect();S.zoom=clamp(Math.min((r.width-m)/S.doc.w,(r.height-m)/S.doc.h),.02,16);S.panX=(r.width-S.doc.w*S.zoom)/2;S.panY=(r.height-S.doc.h*S.zoom)/2;dirtyView=true;}
function setZoom(z,cx,cy){z=clamp(z,.02,32);const r=$('#stage').getBoundingClientRect();if(cx==null){cx=r.width/2;cy=r.height/2;}S.panX=cx-(cx-S.panX)*z/S.zoom;S.panY=cy-(cy-S.panY)*z/S.zoom;S.zoom=z;dirtyView=true;}
/* 疊在畫面上的輔助線：用 toScr 的座標畫之前先叫這個，螢幕縮放不是 100% 時位置才會對（v461） */
const scrT=c=>{const d=c.canvas===view?devicePixelRatio||1:1;c.setTransform(d,0,0,d,0,0);};
const toScr=p=>({x:p.x*S.zoom+S.panX,y:p.y*S.zoom+S.panY});
function toDoc(e){const r=view.getBoundingClientRect();return{x:(e.clientX-r.left-S.panX)/S.zoom,y:(e.clientY-r.top-S.panY)/S.zoom};}
const HANDLES=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
/* v38：滑鼠移到角落外面一點點＝旋轉（游標變彎箭頭），移到控制點上＝顯示縮放方向，跟專業軟體的手感一樣 */
const ROT_CUR=`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path d="M5 14a7 7 0 0 1 12-6" fill="none" stroke="white" stroke-width="4"/><path d="M5 14a7 7 0 0 1 12-6" fill="none" stroke="black" stroke-width="1.6"/><path d="M19 4v6h-6z" fill="black" stroke="white"/></svg>')}") 12 12, alias`;
function cornerRot(l,mx,my,p){const q=rot({x:p.x-l.x,y:p.y-l.y},-(l.rot||0)),inside=Math.abs(q.x)<=l.w/2&&Math.abs(q.y)<=l.h/2;if(inside)return false;return handlePts(l).some(h=>h.hx&&h.hy&&Math.hypot(h.x-mx,h.y-my)<28);}
function hoverCursor(mx,my,p){const l=sel();let c=({move:'default'})[S.tool]||'';if(l&&boxy(l)&&!l.locked){const h=handlePts(l).find(h=>Math.hypot(h.x-mx,h.y-my)<10);
  if(h){if(h.rot)c=ROT_CUR;else{const a=((Math.atan2(h.hy*(l.h||1),h.hx*(l.w||1))+(l.rot||0))*180/Math.PI+360)%180;c=a<22.5||a>=157.5?'ew-resize':a<67.5?'nwse-resize':a<112.5?'ns-resize':'nesw-resize';}}else if(cornerRot(l,mx,my,p))c=ROT_CUR;}
  if(view.style.cursor!==c)view.style.cursor=c;}
/* v38：圖層縮圖（像專業軟體一樣一眼看出哪層是哪層）；群組、調整圖層還是用文字標記 */
function layerThumb(l){if(!['image','shape'].includes(l.type))return null;let src;try{src=source(l);}catch(e){return null;}if(!src||!src.cv||!src.cv.width)return null;
  const W=34,H=26,k=2,c=document.createElement('canvas');c.width=W*k;c.height=H*k;c.className='lthumb';c.style.cssText=`width:${W}px;height:${H}px;border-radius:4px;flex:none;background:repeating-conic-gradient(#3a3a40 0 25%,#2a2a2e 0 50%) 0 0/8px 8px`;
  const x=c.getContext('2d'),s=Math.min(W*k/src.cv.width,H*k/src.cv.height),w=src.cv.width*s,h=src.cv.height*s;x.drawImage(src.cv,(W*k-w)/2,(H*k-h)/2,w,h);return c;}
function handlePts(l){const pts=HANDLES.map(([hx,hy])=>{const p=rot({x:hx*l.w/2,y:hy*l.h/2},l.rot);return{hx,hy,...toScr({x:l.x+p.x,y:l.y+p.y})};});
  const rp=rot({x:0,y:-l.h/2-28/S.zoom},l.rot);pts.push({rot:true,...toScr({x:l.x+rp.x,y:l.y+rp.y})});return pts;}
function frame(){
  {/* 畫面用「螢幕實際像素」的倍率重畫，放大或高解析螢幕上文字形狀才不會糊。
     v56：大圖放大看時只重畫「看得到的範圍＋旁邊一圈」（以前整張 8000 像素都重畫，放大一格要好幾秒）；
     滾輪縮放、拖曳平移中先把舊的畫面放大縮小顯示，停下來 0.18 秒再畫清楚的。 */
    if(liteUsed&&!dragLite()){liteUsed=false;dirty();}
    const d=devicePixelRatio||1,now=performance.now();let k=S.zoom*d;
    const lim=(drag&&drag.mode!=='pan')?4e6:12e6,DW=S.doc.w,DH=S.doc.h;
    const vw=view.width/d,vh=view.height/d;
    let rx0=0,ry0=0,rx1=DW,ry1=DH;
    if(DW*DH*k*k>Math.max(3e6,vw*vh*d*d*2.5)){const mx=vw*.3/S.zoom,my=vh*.3/S.zoom;rx0=Math.max(0,-S.panX/S.zoom-mx);ry0=Math.max(0,-S.panY/S.zoom-my);rx1=Math.min(DW,(vw-S.panX)/S.zoom+mx);ry1=Math.min(DH,(vh-S.panY)/S.zoom+my);if(rx1<=rx0||ry1<=ry0){rx0=ry0=0;rx1=Math.min(DW,1);ry1=Math.min(DH,1);}}
    const area=(rx1-rx0)*(ry1-ry0)*k*k;if(area>lim)k*=Math.sqrt(lim/area);k=Math.max(k,Math.min(1,S.zoom*d,Math.sqrt(lim/Math.max(1,(rx1-rx0)*(ry1-ry0)))));
    const FW=Math.max(1,Math.round(DW*k)),FH=Math.max(1,Math.round(DH*k));
    const X0=Math.max(0,Math.floor(rx0*k)),Y0=Math.max(0,Math.floor(ry0*k)),X1=Math.min(FW,Math.ceil(rx1*k)),Y1=Math.min(FH,Math.ceil(ry1*k));
    if(Math.abs(k-lastK)>1e-6){lastK=k;kT=now;}
    const sameK=Math.abs(k-viewK)<=1e-6&&comp.__fw===FW&&comp.__fh===FH;
    /* 看得到的部分是不是都在已經畫好的 comp 裡 */
    const vx0=Math.max(0,Math.floor(-S.panX/S.zoom*k)),vy0=Math.max(0,Math.floor(-S.panY/S.zoom*k)),vx1=Math.min(FW,Math.ceil((vw-S.panX)/S.zoom*k)),vy1=Math.min(FH,Math.ceil((vh-S.panY)/S.zoom*k));
    const covered=sameK&&vx0>=comp.__ox&&vy0>=comp.__oy&&vx1<=comp.__ox+comp.width&&vy1<=comp.__oy+comp.height;
    const moving=(now-kT<180)||(drag&&drag.mode==='pan')||(now-panT<120);
    if(!dirtyComp&&viewK&&!covered&&moving){if(!waitT)waitT=setTimeout(()=>{waitT=0;dirtyView=true;},190);}
    else if(dirtyComp||!covered){
      const part=compPart&&covered?compPart:null;
      if(!part){const w=X1-X0,h=Y1-Y0,whole=!X0&&!Y0&&w===FW&&h===FH;if(comp.width!==w||comp.height!==h||(!whole&&comp===lowC))comp=mk(w,h);comp.__ox=X0;comp.__oy=Y0;comp.__fw=FW;comp.__fh=FH;viewK=k;renderDoc(comp,k,false);
        if(whole){lowC=comp;lowDirty=false;}}
      else{const c=comp.getContext('2d'),px=Math.max(comp.__ox,Math.floor(part[0]*k)-2),py=Math.max(comp.__oy,Math.floor(part[1]*k)-2),pw=Math.min(comp.__ox+comp.width,Math.ceil(part[2]*k)+2)-px,ph=Math.min(comp.__oy+comp.height,Math.ceil(part[3]*k)+2)-py;
        if(pw>0&&ph>0){REG={x:px,y:py,w:pw,h:ph};c.save();c.setTransform(1,0,0,1,0,0);c.beginPath();c.rect(px-comp.__ox,py-comp.__oy,pw,ph);c.clip();try{renderDoc(comp,k,false);}finally{REG=null;c.restore();}}}
      dirtyComp=false;compPart=null;dirtyView=true;}
    /* 只畫一部分時，另外留一張整張的小圖墊在底下：拖曳平移到還沒畫的地方先看到模糊的，不會一片空白 */
    /* v64：舊倍率的整張圖照樣可以當底圖（以前縮放中會把它丟掉，馬上又重畫一張小圖，縮放一格卡 0.2 秒） */
    if((comp.__ox||comp.__oy||comp.width<FW||comp.height<FH)&&(lowDirty||!lowC)&&!lowT)lowT=setTimeout(function low(){if(drag||ptrDown||performance.now()-chgT<900){lowT=setTimeout(low,300);return;}lowT=0;
      const kl=Math.min(1,Math.sqrt(1.2e6/(S.doc.w*S.doc.h))),c=mk(Math.max(1,Math.round(S.doc.w*kl)),Math.max(1,Math.round(S.doc.h*kl)));c.__ox=c.__oy=0;c.__fw=c.width;c.__fh=c.height;renderDoc(c,kl,false);lowC=c;lowDirty=false;dirtyView=true;},lowC?400:0);}
  if(dirtyView){dirtyView=false;const d=devicePixelRatio||1,c=vctx,W=view.width/d,H=view.height/d;
    c.setTransform(d,0,0,d,0,0);c.fillStyle='#131417';c.fillRect(0,0,W,H);
    const x0=S.panX,y0=S.panY,w=S.doc.w*S.zoom,h=S.doc.h*S.zoom;
    c.save();c.beginPath();c.rect(x0,y0,w,h);c.clip();c.fillStyle=c.createPattern(checker,'repeat');c.fillRect(x0,y0,w,h);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';if(lowC&&lowC!==comp)c.drawImage(lowC,x0,y0,w,h);{const q=S.zoom/viewK;c.drawImage(comp,x0+comp.__ox*q,y0+comp.__oy*q,comp.width*q,comp.height*q);}c.restore();
    c.strokeStyle='#000';c.lineWidth=1;c.strokeRect(x0-.5,y0-.5,w+1,h+1);
    const l=sel();
    if(S.warp||S.liq||S.pup){}
    else if(boxy(l)&&S.tool==='move'){const hp=handlePts(l);c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.beginPath();[0,2,4,6].forEach((i,n)=>n?c.lineTo(hp[i].x,hp[i].y):c.moveTo(hp[i].x,hp[i].y));c.closePath();c.stroke();
      if(!l.locked){c.beginPath();c.moveTo(hp[1].x,hp[1].y);c.lineTo(hp[8].x,hp[8].y);c.stroke();c.fillStyle='#fff';
        hp.forEach(p=>{c.beginPath();if(p.rot)c.arc(p.x,p.y,6,0,7);else c.rect(p.x-4.5,p.y-4.5,9,9);c.fill();c.stroke();});}}
    else if(l&&l.type==='group'){const b=groupBox(l);if(b){const a=toScr({x:b.x,y:b.y});c.strokeStyle=S.tool==='move'?'#4da3ff':'#4da3ff88';c.lineWidth=1.5;c.setLineDash([6,4]);c.strokeRect(a.x,a.y,b.w*S.zoom,b.h*S.zoom);c.setLineDash([]);}}
    else if(boxy(l)){const hp=handlePts(l);c.strokeStyle='#4da3ff88';c.setLineDash([4,4]);c.beginPath();[0,2,4,6].forEach((i,n)=>n?c.lineTo(hp[i].x,hp[i].y):c.moveTo(hp[i].x,hp[i].y));c.closePath();c.stroke();c.setLineDash([]);}
    for(const o of selLayers())if(o!==l&&boxy(o)){const hp=handlePts(o);c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.beginPath();[0,2,4,6].forEach((i,n)=>n?c.lineTo(hp[i].x,hp[i].y):c.moveTo(hp[i].x,hp[i].y));c.closePath();c.stroke();}
    if(guides.length){c.strokeStyle='#ff4d8d';c.lineWidth=1;guides.forEach(g=>{if(g.dist){drawDist(c,g);return;}c.beginPath();if(g.v!=null){const x=g.v*S.zoom+S.panX;c.moveTo(x,0);c.lineTo(x,H);}else{const y=g.h*S.zoom+S.panY;c.moveTo(0,y);c.lineTo(W,y);}c.stroke();});}
    if(S.warp)drawWarp(c);
    if(S.liq)drawLiq(c);
    if(S.pen&&typeof drawPen==='function')drawPen(c);
    if(S.cmv&&typeof drawCmv==='function')drawCmv(c);
    if(typeof drawPatch==='function'&&drawPatch)drawPatch(c);
    if(S.pup&&typeof drawPup==='function')drawPup(c);
    if(S.crop){if(typeof drawCrop==='function')drawCrop(c,W,H);else{const a=toScr({x:S.crop.x,y:S.crop.y}),cw=S.crop.w*S.zoom,ch=S.crop.h*S.zoom;c.fillStyle='#000a';c.beginPath();c.rect(0,0,W,H);c.rect(a.x,a.y,cw,ch);c.fill('evenodd');c.strokeStyle='#fff';c.lineWidth=1.5;c.strokeRect(a.x,a.y,cw,ch);
      c.fillStyle='#fff';c.font='12px sans-serif';c.fillText(`${Math.round(S.crop.w)} × ${Math.round(S.crop.h)}`,a.x+6,a.y-6);}}
    if(S.selA&&S.selA.kind==='mask'){const ed=maskEdge(S.selA,Math.floor(performance.now()/250)%2);c.save();c.translate(S.panX,S.panY);c.scale(S.zoom,S.zoom);c.imageSmoothingEnabled=false;c.drawImage(ed,0,0);c.restore();dirtyView=true;}
    else if(S.selA){const sp=selPath();c.save();c.translate(S.panX,S.panY);c.scale(S.zoom,S.zoom);c.lineWidth=1/S.zoom;c.strokeStyle='#fff';c.stroke(sp);c.strokeStyle='#000';c.setLineDash([5/S.zoom,5/S.zoom]);c.lineDashOffset=-((performance.now()/60)%10)/S.zoom;c.stroke(sp);c.restore();dirtyView=true;}
    if(drag&&drag.mode==='grad'){const a=toScr(drag.p0),b=toScr(drag.p1);c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();c.fillStyle=S.brush.color;c.beginPath();c.arc(a.x,a.y,5,0,7);c.fill();c.stroke();c.fillStyle=S.brush.color2;c.beginPath();c.arc(b.x,b.y,5,0,7);c.fill();c.stroke();}
    if(mouse&&(S.tool==='brush'||S.tool==='eraser'||S.tool==='qsel'||S.tool==='clone'||S.tool==='heal'||S.tool==='spot')){c.strokeStyle='#fff';c.lineWidth=1;c.beginPath();c.arc(mouse.x,mouse.y,Math.max(1,S.brush.size*S.zoom/2),0,7);c.stroke();c.strokeStyle='#0008';c.beginPath();c.arc(mouse.x,mouse.y,Math.max(1,S.brush.size*S.zoom/2)+1,0,7);c.stroke();}
    $('#sZoom').textContent=Math.round(S.zoom*100)+'%';$('#sDoc').textContent=dimOf().join(' × ')+' px';$('#sDoc').title=lightMsg();
  }
  requestAnimationFrame(frame);
}

/* ---------- 圖層操作 ---------- */
/* 多選（v40）：S.sel 是主要的那一層，S.multi 是一起選的其他層。圖層面板 Ctrl 點＝加／減、Shift 點＝連續選；畫面上 Shift 點＝加選 */
function selIds(){const ids=[S.sel,...(S.multi||[])].filter(id=>id!=null&&S.layers.some(l=>l.id===id));return[...new Set(ids)];}
function selLayers(){return selIds().map(id=>S.layers.find(l=>l.id===id));}
function toggleMulti(id){const ids=selIds();if(ids.includes(id)){const rest=ids.filter(x=>x!==id);S.sel=rest[0]??null;S.multi=rest.slice(1);}else{if(S.sel==null)S.sel=id;else S.multi=[...(S.multi||[]),id];}dirtyView=true;buildLayers();buildProps();}
function rangeSel(id){const rows=layerRows().map(r=>r[0].id),a=rows.indexOf(S.sel),b=rows.indexOf(id);if(a<0||b<0)return select(id);const [i,j]=a<b?[a,b]:[b,a];S.multi=rows.slice(i,j+1).filter(x=>x!==S.sel);dirtyView=true;buildLayers();buildProps();}
function selectMany(ids){ids=ids.filter(id=>S.layers.some(l=>l.id===id));S.sel=ids[0]??null;S.multi=ids.slice(1);dirtyView=true;buildLayers();buildProps();}
function select(id){if(S.sel===id&&!(S.multi&&S.multi.length))return;S.multi=[];S.sel=id;{const l=sel();if(l&&l.type==='image')lastPix=l.id;}dirtyView=true;buildLayers();buildProps();}
/* 群組可以放群組（v41）：parent 一路往上找；descOf＝裡面所有層（含更裡面的），blockOf＝群組本身＋裡面全部（照 S.layers 順序） */
const hiddenByGroup=l=>{let p=l.parent,n=0;while(p&&n++<20){const g=S.layers.find(x=>x.id===p);if(!g)return false;if(!g.visible)return true;p=g.parent;}return false;};
function descOf(g){const out=[],walk=id=>S.layers.forEach(x=>{if(x.parent===id){out.push(x);if(x.type==='group')walk(x.id);}});walk(g.id);return out;}
function blockOf(l){const set=new Set([l,...(l.type==='group'?descOf(l):[])]);return S.layers.filter(x=>set.has(x));}
const isAncestor=(a,b)=>{let p=b.parent,n=0;while(p&&n++<20){if(p===a.id)return true;const g=S.layers.find(x=>x.id===p);p=g&&g.parent;}return false;};
/* 文字工具點下去：就算文字被別的圖層（照片、形狀）蓋住，也找得到下面的文字來改（以前會變成多一個新文字） */
function textHit(p){for(let i=S.layers.length-1;i>=0;i--){const l=S.layers[i];if(l.type!=='text'||!l.visible||hiddenByGroup(l))continue;const q=rot({x:p.x-l.x,y:p.y-l.y},-(l.rot||0)),m=l.size*.15;if(Math.abs(q.x)<=l.w/2+m&&Math.abs(q.y)<=l.h/2+m)return l;}return null;}
/* 點畫面選圖層（v40，學專業軟體）：看「點到的地方有沒有畫到東西」，不是只看外框，
   所以空心框中間、細線旁邊、字底下的形狀都點得到；鎖住的圖層（例如範本背景）不會被點走。 */
const hitCv=document.createElement('canvas');hitCv.width=hitCv.height=9;const hitCx=hitCv.getContext('2d',{willReadFrequently:true});
function paintedAt(l,q,tol){let s;try{s=source(l);}catch(e){return true;}if(!s||!s.cv||!s.cv.width)return true;
  const fx=l.flipX?-1:1,fy=l.flipY?-1:1,kx=s.cv.width/s.dw,ky=s.cv.height/s.dh,cx=(q.x*fx+s.dw/2)*kx,cy=(q.y*fy+s.dh/2)*ky,rx=Math.max(1,tol*kx),ry=Math.max(1,tol*ky);
  hitCx.clearRect(0,0,9,9);try{hitCx.drawImage(s.cv,cx-rx,cy-ry,rx*2,ry*2,0,0,9,9);const d=hitCx.getImageData(0,0,9,9).data;for(let i=3;i<d.length;i+=4)if(d[i]>24)return true;}catch(e){return true;}return false;}
function hitLayer(p,loose){const tol=5/(S.zoom||1);let box=null;
  for(let i=S.layers.length-1;i>=0;i--){const l=S.layers[i];if(!l.visible||!boxy(l)||hiddenByGroup(l)||(l.locked&&!loose))continue;const q=rot({x:p.x-l.x,y:p.y-l.y},-l.rot),m=l.type==='text'?l.size*.15:tol;
    if(Math.abs(q.x)>l.w/2+m||Math.abs(q.y)>l.h/2+m)continue;
    if(paintedAt(l,q,l.type==='text'?Math.max(tol,l.size*.12):tol))return l;
    if(!box&&l.type==='text'&&Math.abs(q.x)<=l.w/2&&Math.abs(q.y)<=l.h/2)box=l;}
  return box;}
function addLayer(l,i){if(!l.name)l.name=({image:'圖片',text:'文字',shape:'形狀',adjust:'調整',group:'群組'})[l.type]+' '+l.id;if(i==null)S.layers.push(l);else S.layers.splice(i,0,l);S.sel=l.id;return l;}
/* 新圖層放在「選取的圖層」正上方、同一個群組裡（跟專業軟體一樣）；選的是群組就放在整個群組上面 */
function addAbove(l){const b=sel();if(!b)return addLayer(l);if(b.type==='group'){l.parent=b.parent||null;return addLayer(l,Math.max(...blockOf(b).map(idxOf))+1);}l.parent=b.parent||null;return addLayer(l,idxOf(b)+1);}
/* v56：放進來的照片保留原本解析度（以前一律縮到 4096，A7III 6000 像素的照片會變糊）；畫布小的時候最多留到 4096 或畫布兩倍，省記憶體 */
function addImage(img,name){let w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;const first=!S.layers.length&&!S.doc.user,cap=first?16000:Math.min(16000,Math.max(4096,2*Math.max(S.doc.w,S.doc.h),...(outK()>1?dimOf():[]))),k=Math.min(1,cap/Math.max(w,h),Math.sqrt((window.rabyMob?rabyMob.photo:1.6e8)/(w*h)));if(window.rabyMob&&w*h>rabyMob.photo*1.01)setTimeout(()=>toast('照片很大，手機上先縮成 '+Math.round(w*k)+'×'+Math.round(h*k)+'，要原尺寸請用電腦修'),60);const cv=mk(w*k,h*k);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);if(srcFile&&cv.width===w&&cv.height===h&&/^image\/(jpeg|png)$/.test(srcFile.type))blobCache.set(cv,srcFile);/* 沒改過的照片存檔時直接存原檔 */
  const ph=sel();if(ph&&ph.ph){const sc=Math.max(ph.w/cv.width,ph.h/cv.height),pl=newLayer('image',{bmp:cv,w:cv.width*sc,h:cv.height*sc,x:ph.x,y:ph.y,name:name||'',clip:true});addLayer(pl,idxOf(ph)+1);setTool('move');commit();buildProps();toast('照片已放進框裡，拖曳可以調整位置');return;}
  /* v59：空白文件放第一張照片＝畫布直接變成照片大小（像打開照片來修），不會縮小留白邊 */
  if(first){delete S.doc.ppi;delete S.doc.outPpi;delete S.doc.oz;/* 8192 以內照原尺寸；更大的自動用輕的畫布，照片本身還是原檔像素 */Object.assign(S.doc,Math.max(cv.width,cv.height)>(window.rabyMob?BIGL:8192)?lightDoc(cv.width,cv.height):{w:cv.width,h:cv.height});fit();const t=lightMsg()||`畫布已改成照片大小 ${S.doc.w}×${S.doc.h}`;setTimeout(()=>toast(t),50);}
  const s=Math.min(1,S.doc.w/cv.width,S.doc.h/cv.height);const nl=newLayer('image',{bmp:cv,w:cv.width*s,h:cv.height*s,name:name||''});if(first&&outK()>1){/* 對齊左上角，匯出才會跟原檔一個像素對一個像素 */const u=1/outK();nl.w=cv.width*u;nl.h=cv.height*u;nl.x=nl.w/2;nl.y=nl.h/2;}addAbove(nl);setTool('move');commit();buildProps();}
async function decodeFile(f){
  try{return await createImageBitmap(f,{imageOrientation:'from-image'});}catch(e){}
  try{return await createImageBitmap(f);}catch(e){}
  const viaURL=u=>new Promise((res,rej)=>{const im=new Image();im.onload=()=>res(im);im.onerror=()=>rej(new Error('decode'));im.src=u;});
  try{const u=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);});return await viaURL(u);}catch(e){}
  const u=URL.createObjectURL(f);try{return await viaURL(u);}finally{setTimeout(()=>URL.revokeObjectURL(u),5000);}}
let srcFile=null;async function loadImageFile(f){try{const im=await decodeFile(f);srcFile=f;try{addImage(im,f.name.replace(/\.[^.]+$/,''));}finally{srcFile=null;}}catch(e){toast('無法讀取：'+f.name+'（瀏覽器不支援這個格式，HEIC 請先轉成 JPG）');}}
async function importFiles(files){for(const f of files){if(/\.ps[bd]$/i.test(f.name)){await openPsd(f);continue;}if(f.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp|avif|svg)$/i.test(f.name))await loadImageFile(f);}}
function psdNotes(list,head,foot){const old=document.getElementById('psdNote');if(old)old.remove();const b=el('div');b.id='psdNote';
  b.style.cssText='position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:60;max-width:min(520px,92vw);background:#2b2b33;color:#fff;border:1px solid #ffb84d;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.7;box-shadow:0 8px 30px #0008';
  const t=el('div','',head||'PSD 打開了，有幾件事先知道：');t.style.cssText='font-weight:700;color:#ffb84d;margin-bottom:4px';b.append(t);
  list.forEach(x=>b.append(el('div','','・'+x)));const f=el('div','',foot||'圖層的位置、透明度、遮罩和像素都有保留。');f.style.cssText='opacity:.75;margin-top:4px';b.append(f);
  const c=el('button','btn','知道了');c.style.cssText='margin-top:8px';c.onclick=()=>b.remove();b.append(c);document.body.append(b);}
/* 開啟 Photoshop 的 PSD：讀圖層、透明度、混合模式、遮罩。讀不到的東西（調整圖層、樣式…）會照實告訴使用者 */
async function openPsd(src){
  if(!window.rabyPsd){toast('PSD 讀取器沒載入');return{ok:false};}
  let buf,name='psd';
  try{if(typeof src==='string'){const r=await fetch(src);if(!r.ok)throw new Error('下載失敗 '+r.status);buf=await r.arrayBuffer();name=src.split('/').pop().replace(/\.[^.]+$/,'');}
    else{buf=await src.arrayBuffer();name=src.name.replace(/\.[^.]+$/,'');}}catch(e){toast('讀不到檔案：'+e.message);return{ok:false,error:e.message};}
  let r;try{r=await rabyPsd.parse(buf);}catch(e){const m=(e instanceof RangeError||/bounds|Invalid typed array|out of range/i.test(e.message))?'檔案不完整或已經壞掉（可能是下載到一半）':e.message;toast('PSD 打不開：'+m);return{ok:false,error:m};}
  const oldN=document.getElementById('psdNote');if(oldN)oldN.remove();
  const had=S.layers.length>0;
  if(window.psTabs)psTabs.fresh(name);const hadTab=!!window.psTabs;S.savedSels=[];S.doc={w:r.w,h:r.h,bg:'#ffffff',bgOn:false};S.layers=[];S.sel=null;S.selA=null;S.crop=null;cache.clear();
  await psPsdIn.prep(r);
  if(r.layers.length){const gids={},pend=[];
    for(const L of r.layers){let l;
      if(L.kind==='group'){l=newLayer('group',{w:r.w,h:r.h,name:L.name.slice(0,60),opacity:L.opacity,blend:L.blend,visible:L.visible,iso:!!L.iso,clip:!!L.clip});if(L.amask)l.amask=L.amask;if(L.maskOff)l.maskOff=true;gids[L.key]=l.id;}
      else if(L.kind==='adjust'){l=newLayer('adjust',{w:r.w,h:r.h,name:L.name.slice(0,60),opacity:L.opacity,visible:L.visible,clip:L.clip,adj:{k:L.adj.k,p:Object.assign(adjDefaults(L.adj.k),L.adj.p)}});if(L.amask)l.amask=L.amask;if(L.maskOff)l.maskOff=true;}
      else if(L.kind==='shape'||L.text)l=psPsdIn.layer(L,r);
      else{l=newLayer('image',{bmp:L.canvas,w:L.w,h:L.h,x:L.left+L.w/2,y:L.top+L.h/2,name:L.name.slice(0,60),opacity:L.opacity,blend:L.blend,visible:L.visible,clip:L.clip});if(L.mask){l.mask=L.mask;if(L.maskOff)l.maskOff=true;}if(L.bif)l.bif=L.bif;if(L.smart)l._smart=L.smart;}
      psPsdIn.look(l,L);if(L.gid)pend.push([l,L.gid]);S.layers.push(l);}
    pend.forEach(([l,g])=>{l.parent=gids[g]||null;});}
  else{S.layers.push(newLayer('image',{bmp:r.merged,w:r.w,h:r.h,name:name}));}
  await psPsdIn.doc(r);S.sel=S.layers[S.layers.length-1].id;S.noWelcome=true;commit();buildProps();fit();
  const msg='已打開 PSD：'+r.w+'×'+r.h+'，'+S.layers.length+' 個圖層'+(had?(hadTab?'（放在新的分頁，原本那份還在）':'（原本的畫面可以按復原找回）'):'');
  toast(msg);
  if(r.notes.length)psdNotes(r.notes);
  return{ok:true,w:r.w,h:r.h,layers:S.layers.length,notes:r.notes};}

function dupLayer(){const l=sel();if(!l)return;const n=cp(l);n.id=uid++;n.name=l.name+' 複本';n.x+=20;n.y+=20;S.layers.splice(idxOf(l)+1,0,n);S.sel=n.id;commit();buildProps();}
function delMany(){const ls=selLayers().filter(l=>!l.locked);if(!ls.length)return toast('選到的圖層都鎖住了');ls.forEach(l=>{if(l.type==='group')kidsOf(l).forEach(k=>{k.parent=l.parent||null;});S.layers.splice(idxOf(l),1);cache.delete(l.id);});S.sel=null;S.multi=[];commit();buildProps();if(ls.length>1)toast('已刪除 '+ls.length+' 個圖層（Ctrl+Z 可復原）');}
function delLayer(){if(selIds().length>1)return delMany();const l=sel();if(!l)return;if(l.type==='group')kidsOf(l).forEach(k=>{k.parent=l.parent||null;});S.layers.splice(idxOf(l),1);cache.delete(l.id);S.sel=null;commit();buildProps();}
function moveLayer(d){const l=sel();if(!l)return;const i=idxOf(l);let j=i+d;while(j>=0&&j<S.layers.length&&(S.layers[j].parent||null)!==(l.parent||null))j+=d;if(j<0||j>=S.layers.length)return;S.layers.splice(i,1);S.layers.splice(j,0,l);commit();}
/* 合併用的倍率：大圖模式照原尺寸合併（最多 1 億像素），匯出才不會糊 */
function bakeK(){return Math.max(1,Math.min(outK(),Math.sqrt(1e8/(S.doc.w*S.doc.h))));}
function flattenLayers(list){const k=bakeK(),cv=mk(S.doc.w*k,S.doc.h*k),c=cv.getContext('2d'),oR=RS;if(k>1){RS=Math.min(4,k);c.setTransform(k,0,0,k,0,0);}try{renderList(c,cv,k,list.filter(l=>!list.some(x=>x.id===l.parent)));}finally{RS=oR;}return newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h});}
function mergeDown(){const l=sel();if(!l)return toast('先選要往下合併的圖層');const i=idxOf(l);if(i<=0)return toast('下方沒有圖層可以合併');if(l.type==='adjust'||l.type==='group'||S.layers[i-1].type==='adjust'||S.layers[i-1].type==='group'||l.parent!==S.layers[i-1].parent)return toast('調整圖層和群組不能直接向下合併；要合成一張圖，請先把它們下面的圖層「點陣化」或用複製再合併');const a=S.layers[i-1],n=flattenLayers([a,l]);n.name=a.name;S.layers.splice(i-1,2,n);S.sel=n.id;commit();buildProps();}
function rasterize(){const l=sel();if(!l||l.type==='image')return;if(l.type==='adjust'||l.type==='group')return toast('調整圖層和群組沒有像素可以點陣化');const n=flattenLayers([{...l,opacity:1,blend:'source-over'}]);n.name=l.name;n.opacity=l.opacity;n.blend=l.blend;S.layers.splice(idxOf(l),1,n);S.sel=n.id;commit();buildProps();}
function layerRows(){const out=[],walk=(pid,lv)=>{for(let i=S.layers.length-1;i>=0;i--){const l=S.layers[i];if((l.parent||null)!==pid)continue;out.push([l,lv]);if(l.type==='group'&&l.open)walk(l.id,lv+1);}};walk(null,0);return out;}
function dropLayer(src,l){if(!src||src===l)return;if(src.type==='group'&&(l===src||isAncestor(src,l)))return toast('不能把群組放進它自己裡面');
  const gid=l.type==='group'&&l.open?l.id:(l.parent||null),blk=blockOf(src);S.layers=S.layers.filter(x=>!blk.includes(x));src.parent=gid;
  let at;if(l.type==='group'&&l.open){const mem=descOf(l);at=mem.length?Math.max(...mem.map(idxOf))+1:idxOf(l)+1;}else{const lb=blockOf(l);at=Math.max(...lb.map(idxOf))+1;}
  S.layers.splice(at,0,...blk);commit();}
function clipEdge(r,l,e){const b=r.getBoundingClientRect(),y=e.clientY,R=layerRows().map(q=>q[0]),i=R.indexOf(l);if(b.bottom-y<=7){const n=R.slice(i+1).find(q=>(q.parent||null)===(l.parent||null));return n?l:null;}if(y-b.top<=7){for(let k=i-1;k>=0;k--)if((R[k].parent||null)===(l.parent||null))return R[k];}return null;}
function buildLayers(){const box=$('#layers');box.textContent='';$('#lcount').textContent=S.layers.length+' 層';
  for(const [l,lv] of layerRows()){const hid=hiddenByGroup(l),ids=selIds(),r=el('div','layer'+(l.id===S.sel?' on':ids.includes(l.id)?' on2':'')+((l.visible&&!hid)?'':' off'));r.draggable=true;if(lv)r.style.paddingLeft=(8+lv*14)+'px';
    const eye=el('span','eye',l.visible?'●':'○');eye.title='顯示／隱藏';eye.onclick=e=>{e.stopPropagation();if(e.altKey){const others=S.layers.filter(x=>x!==l&&x.id!==l.parent&&x.parent!==l.id);if(others.some(x=>x.visible)){S.solo={keep:others.filter(x=>x.visible).map(x=>x.id)};others.forEach(x=>x.visible=false);l.visible=true;}else{const k=new Set((S.solo&&S.solo.keep)||S.layers.map(x=>x.id));S.layers.forEach(x=>{if(k.has(x.id))x.visible=true;});S.solo=null;}commit();return;}l.visible=!l.visible;commit();};eye.title='顯示／隱藏（Alt 點＝只顯示這一層，再 Alt 點一次還原）';
    const hasFx=fxOn(l)||l.sh.on||(l.ol&&l.ol.on);const tp=el('span','tp',({image:'圖',text:'字',shape:'形',adjust:'調',group:l.open?'▾':'▸'})[l.type]);
    if(l.type==='group'){tp.title='展開／收合';tp.onclick=e=>{e.stopPropagation();l.open=!l.open;commit();};}
    const nm=el('span','nm',(l.clip?'↳ ':'')+l.name+(hasFx?'  ƒx':''));nm.title='點兩下改名';nm.dataset.rid='L'+l.id;nm.ondblclick=e=>{e.stopPropagation();setTimeout(()=>rabyRename(nm,l.name,v=>{l.name=v.slice(0,60);commit();}),0);};
    const lk=el('span','lock',l.locked?'鎖':(l.lockA||l.lockPx||l.lockPos)?'◪':'·');lk.title=l.locked?'全部鎖定（點一下解開）':(l.lockA||l.lockPx||l.lockPos)?'部分鎖定：'+[l.lockA&&'透明像素',l.lockPx&&'影像像素',l.lockPos&&'位置'].filter(Boolean).join('、')+'（點一下＝全部鎖定）':'鎖定';lk.onclick=e=>{e.stopPropagation();l.locked=!l.locked;commit();};
    const th=layerThumb(l);r.append(eye,th||tp,nm,lk);if(th&&l.type!=='group')th.title=tp.textContent==='字'?'文字':'';r.onclick=e=>{if(e.ctrlKey||e.metaKey)toggleMulti(l.id);else if(e.shiftKey&&S.sel!=null)rangeSel(l.id);else select(l.id);};
    /* 按住 Alt 點兩個圖層的交界＝上面那層剪裁到下面（再點一次取消），跟專業軟體一樣（v509） */
    r.addEventListener('mousemove',e=>{r.classList.toggle('clipCur',e.altKey&&!!clipEdge(r,l,e));});r.addEventListener('click',e=>{const q=e.altKey&&clipEdge(r,l,e);if(!q)return;e.stopPropagation();e.preventDefault();q.clip=!q.clip;S._lbl=q.clip?'剪裁到下層':'取消剪裁';commit();buildProps();},true);
    r.ondragstart=e=>{e.dataTransfer.setData('text/plain',String(l.id));};
    r.ondragover=e=>{e.preventDefault();r.classList.add('over');};r.ondragleave=()=>r.classList.remove('over');
    r.ondrop=e=>{e.preventDefault();e.stopPropagation();dropLayer(S.layers.find(x=>x.id===+e.dataTransfer.getData('text/plain')),l);};
    box.append(r);}
}


/* ---------- 調整圖層、群組 的操作與面板 ---------- */
function addAdjust(k,params,name){if(!ADJ[k])throw new Error('沒有這種調整：'+k);const l=newLayer('adjust',{w:S.doc.w,h:S.doc.h,name:name||ADJ[k].n,adj:{k,p:Object.assign(adjDefaults(k),params||{})}});
  const base=sel();let at=null;if(base){if(base.type==='group'){const mem=kidsOf(base);at=idxOf(base)+1;l.parent=null;}else{l.parent=base.parent||null;at=idxOf(base)+1;}}
  addLayer(l,at);return l;}
function adjMaskFromSel(l){if(!S.selA)return toast('請先用框選、套索或顏色範圍選出要調整的地方');l.amask=selToCv();S.selA=null;commit();buildProps();toast('只有選取範圍內會套用這個調整（邊緣羽化也會保留）');}
function adjSection(P,l){const A=ADJ[l.adj.k];P.append(el('h4','',A.n+'（調整圖層）'));
  const tip=el('p','','這一層會調整它下面所有圖層的顏色，不會改到原圖；隱藏或刪掉就回到原樣。');tip.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 6px';P.append(tip);
  const pp=l.adj.p;
  if(l.adj.k==='cv'&&pp.pts&&Object.keys(pp.pts).length){const t=el('p','','這條曲線是從 PSD 帶進來的（'+Object.keys(pp.pts).length+' 條、點比較多），下面的滑桿要按「改用簡易曲線」才會生效。');t.style.cssText='color:#ffb84d;font-size:12px;margin:2px 0 6px';P.append(t);
    P.append(uiBtn('改用簡易曲線',()=>{delete pp.pts;commit();buildProps();},'丟掉 PSD 的曲線，改用下面 5 個點'));}
  if(l.adj.k==='hs'&&pp.bands){const t=el('p','','從 PSD 帶進來時，還有只調某些顏色（'+pp.bands.length+' 組）的設定，已一起套用。');t.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 6px';P.append(t);
    P.append(uiBtn('清掉只調某些顏色的設定',()=>{delete pp.bands;commit();buildProps();}));}
  if(l.adj.k==='lv'&&pp.chs){const t=el('p','','這個色階從 PSD 帶進來時，紅、綠、藍各自也有調整，已一起套用。');t.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 6px';P.append(t);
    P.append(uiBtn('清掉紅綠藍各自的調整',()=>{delete pp.chs;commit();buildProps();}));}
  if(l.adj.k==='sc'){S.scCol=S.scCol||'re';const sel=el('select');SC_COLS.forEach(([k,n])=>{const o=el('option','',n+((pp.v&&pp.v[k]&&pp.v[k].some(x=>x))?' ●':''));o.value=k;sel.append(o);});sel.value=S.scCol;sel.onchange=()=>{S.scCol=sel.value;sel.blur();buildProps();};P.append(uiRow('顏色',sel));
    const cur=()=>((l.adj.p.v||{})[S.scCol]||[0,0,0,0]);['青','洋紅','黃','黑'].forEach((n,j)=>P.append(uiRow(n,uiRange(l,()=>cur()[j],v=>{const a=cur().slice();a[j]=v;l.adj.p={...l.adj.p,v:{...(l.adj.p.v||{}),[S.scCol]:a}};},-100,100,1))));}
  A.p.forEach(a=>{if(a.length===3)P.append(uiRow(a[1],uiColor(l,()=>l.adj.p[a[0]],v=>l.adj.p[a[0]]=v)));else if(a[2]==='chk')P.append(uiRow('',uiCheck(l,()=>l.adj.p[a[0]],v=>l.adj.p[a[0]]=v,a[1])));else P.append(uiRow(a[1],uiRange(l,()=>l.adj.p[a[0]]??adjDef(a),v=>l.adj.p[a[0]]=v,a[2],a[3],a[5]||1)));});
  const b=el('div','btns');b.append(uiBtn('重設',()=>{l.adj.p=adjDefaults(l.adj.k);commit();buildProps();}),uiBtn(l.amask?'換成目前的選取範圍':'只套用在選取範圍',()=>adjMaskFromSel(l),'先選出範圍；範圍外保持原樣'));
  if(l.amask)b.append(uiBtn('移除範圍限制',()=>{l.amask=null;commit();buildProps();}));P.append(b);
  P.append(uiRow('強度',uiRange(l,()=>Math.round(l.opacity*100),v=>l.opacity=v/100,0,100,1)));
  P.append(uiRow('',uiCheck(l,()=>l.clip,v=>l.clip=v,'只調整正下方那一層（剪裁）')));
  refreshProps();}
function makeGroup(ids){let list=(ids&&ids.length?ids.map(i=>S.layers.find(x=>x.id===+i)):[sel()]).filter(Boolean);if(!list.length)throw new Error('請先選一個圖層');
  list=list.filter(x=>!list.some(y=>y!==x&&y.type==='group'&&isAncestor(y,x)));const par=list.every(x=>(x.parent||null)===(list[0].parent||null))?list[0].parent||null:null;
  const blocks=list.sort((a,b)=>idxOf(a)-idxOf(b)).map(blockOf),all=blocks.flat(),top=Math.max(...all.map(idxOf));const g=newLayer('group',{w:S.doc.w,h:S.doc.h,name:'群組 '+uid,parent:par});
  const after=S.layers.slice(top+1),before=S.layers.slice(0,top+1).filter(x=>!all.includes(x));list.forEach(x=>x.parent=g.id);S.layers=[...before,g,...all,...after];S.sel=g.id;return g;}
function ungroup(g){if(!g||g.type!=='group')throw new Error('這不是群組');kidsOf(g).forEach(k=>{k.parent=g.parent||null;});S.layers.splice(idxOf(g),1);S.sel=null;}
/* 群組整組移動：裡面的圖層一起位移；調整圖層的範圍（amask，跟畫布同大）也跟著平移 */
function groupBox(g){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;descOf(g).forEach(k=>{if(!boxy(k)||!k.visible)return;const c=Math.abs(Math.cos(k.rot)),s=Math.abs(Math.sin(k.rot)),hw=(k.w*c+k.h*s)/2,hh=(k.w*s+k.h*c)/2;x0=Math.min(x0,k.x-hw);y0=Math.min(y0,k.y-hh);x1=Math.max(x1,k.x+hw);y1=Math.max(y1,k.y+hh);});
  return x1<x0?null:{x:x0,y:y0,w:x1-x0,h:y1-y0};}
function shiftAmask(k,dx,dy){if(!k.amask||(!dx&&!dy))return;const m=mk(k.amask.width,k.amask.height);m.getContext('2d').drawImage(k.amask,Math.round(dx),Math.round(dy));k.amask=m;}
function moveGroup(g,dx,dy,masks){if(!g||g.type!=='group')throw new Error('這不是群組');if(g.locked)throw new Error('群組鎖定中');descOf(g).forEach(k=>{if(boxy(k)&&!k.locked){k.x+=dx;k.y+=dy;}if(masks!==false)shiftAmask(k,dx,dy);});if(masks!==false)shiftAmask(g,dx,dy);}
function groupSection(P,l){P.append(el('h4','','群組（資料夾）'));
  const tip=el('p','','整組一起顯示／隱藏、調透明度和混合模式。用移動工具在畫面上拖曳，或按方向鍵，就能整組移動；要改裡面單一個東西，請點開裡面的圖層。');tip.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 6px';P.append(tip);
  P.append(uiRow('名稱',(()=>{const i=el('input');i.value=l.name;i.onchange=()=>{l.name=i.value||l.name;commit();};return i;})()));
  P.append(uiRow('不透明',uiRange(l,()=>Math.round(l.opacity*100),v=>l.opacity=v/100,0,100,1)));
  const bs=uiSelect(l,()=>l.blend,v=>l.blend=v,BLENDS);bs.style.flex='1';P.append(uiRow('混合模式',bs));
  P.append(uiRow('',uiCheck(l,()=>l.iso,v=>l.iso=v,'獨立混合（裡面的調整圖層只影響群組裡的東西）')));
  P.append(uiRow('',uiCheck(l,()=>l.clip,v=>l.clip=v,'只顯示在下方圖層的範圍內（剪裁遮色片）')));
  const b=el('div','btns');b.append(uiBtn('解散群組',()=>{ungroup(l);commit();buildProps();},'裡面的圖層會留下來'));P.append(b);refreshProps();}


function openAdjMenu(){const old=$('#adjMenu');if(old){old.remove();return;}const m=el('div');m.id='adjMenu';m.style.cssText='position:fixed;right:14px;bottom:60px;z-index:60;background:#1b1d22;border:1px solid #3a3d46;border-radius:8px;padding:8px;box-shadow:0 8px 30px #000a;display:grid;grid-template-columns:1fr 1fr;gap:4px;width:250px';
  const h=el('div','','新增調整圖層（不改原圖）');h.style.cssText='grid-column:1/3;font-size:12px;color:#9aa0ac;padding:2px 4px';m.append(h);
  Object.keys(ADJ).forEach(k=>{const b=el('button','',ADJ[k].n.replace(/（.*）/,''));b.onclick=()=>{m.remove();addAdjust(k);commit();buildProps();};m.append(b);});
  document.body.append(m);setTimeout(()=>{const f=e=>{if(!m.contains(e.target)&&e.target.id!=='lAdj'){m.remove();document.removeEventListener('pointerdown',f,true);}};document.addEventListener('pointerdown',f,true);},0);}

/* ---------- 屬性面板 ---------- */
let upd=[];
function refreshProps(){upd.forEach(f=>f());}
function touch(l){if(l&&l.type==='text')measureText(l);dirty();}
function uiRow(label,...els){const d=el('div','row');d.append(el('label','',label),...els);return d;}
function uiNum(l,get,set,o={}){const i=el('input');i.type='number';if(o.min!=null)i.min=o.min;if(o.max!=null)i.max=o.max;i.step=o.step||1;
  i.oninput=()=>{const v=parseFloat(i.value);if(!isNaN(v)){set(v);touch(l);}};i.onchange=()=>commit();upd.push(()=>{if(document.activeElement!==i)i.value=Math.round(get()*10)/10;});return i;}
function uiRange(l,get,set,min,max,step){const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const i=el('input');i.type='range';i.min=min;i.max=max;i.step=step||1;const v=el('span','val');
  i.oninput=()=>{set(parseFloat(i.value));v.textContent=i.value;touch(l);};i.onchange=()=>commit();upd.push(()=>{i.value=get();v.textContent=Math.round(get()*100)/100;});w.append(i,v);return w;}
function uiColor(l,get,set){const i=el('input');i.type='color';i.oninput=()=>{set(i.value);touch(l);};i.onchange=()=>commit();upd.push(()=>{i.value=get();});return i;}
function uiSelect(l,get,set,opts){const s=el('select');opts.forEach(([v,t])=>{const o=el('option','',t);o.value=v;s.append(o);});s.onchange=()=>{set(s.value);touch(l);commit();};upd.push(()=>{s.value=get();});return s;}
function uiCheck(l,get,set,txt){const w=el('label');w.style.cssText='width:auto;color:var(--tx);display:flex;gap:4px;align-items:center';const i=el('input');i.type='checkbox';i.onchange=()=>{set(i.checked);touch(l);commit();};upd.push(()=>{i.checked=!!get();});w.append(i,txt||'');return w;}
function uiBtn(txt,fn,title){const b=el('button','',txt);b.onclick=fn;if(title)b.title=title;return b;}
function alignLayer(l,m){if(m==='l')l.x=l.w/2;if(m==='c')l.x=S.doc.w/2;if(m==='r')l.x=S.doc.w-l.w/2;if(m==='t')l.y=l.h/2;if(m==='m')l.y=S.doc.h/2;if(m==='b')l.y=S.doc.h-l.h/2;commit();}
function buildProps(){const P=$('#props');P.textContent='';upd=[];const l=sel();selSection(P);
  if(!l){P.append(el('h4','','畫布'));
    P.append(uiRow('尺寸',el('span','',dimOf().join(' × ')+' px')));
    P.append(uiRow('背景',uiColor(null,()=>S.doc.bg,v=>S.doc.bg=v),uiCheck(null,()=>!S.doc.bgOn,v=>S.doc.bgOn=!v,'透明')));
    const b=el('div','btns');b.append(uiBtn('畫布尺寸',()=>openNew(true),'改畫布大小，圖層不縮放'),uiBtn('影像尺寸',()=>openNew('scale'),'整張圖連同圖層一起放大縮小'),uiBtn('改尺寸並重排',relayoutUI,'換成限動、橫幅等尺寸，東西自動重新排好'),uiBtn('旋轉 90°',rotateDoc,'整張順時針轉 90°'),uiBtn('逆轉 90°',()=>{canvasTurn(-90);S._lbl='畫布逆時針旋轉';commit();buildProps();fit();},'整張逆時針轉 90°'),uiBtn('轉 180°',()=>{canvasTurn(180);S._lbl='畫布旋轉 180°';commit();buildProps();},'整張上下顛倒'),uiBtn('左右翻轉',()=>{canvasTurn(0,'h');S._lbl='畫布左右翻轉';commit();buildProps();},'整張畫布鏡像（所有圖層一起）'),uiBtn('上下翻轉',()=>{canvasTurn(0,'v');S._lbl='畫布上下翻轉';commit();buildProps();},'整張畫布上下鏡像'),uiBtn('全選',selAll,'Ctrl+A'));P.append(b);
    const tip=el('p','','沒有選取圖層。點一下圖層，或把圖片拖進畫面。');tip.style.color='var(--mut)';P.append(tip);refreshProps();return;}
  if(l.type==='text'){P.append(el('h4','','文字'));const ta=el('textarea');ta.id='pText';ta.value=l.text;ta.oninput=()=>{l.text=ta.value;touch(l);refreshProps();};ta.onchange=()=>commit();P.append(ta);
    const fs=uiSelect(l,()=>l.font,v=>l.font=v,FONTS.map(([n,v])=>[v,n]));fs.style.flex='1';
    P.append(uiRow('字型',fs));
    if('queryLocalFonts'in window)P.append(uiRow('',uiBtn('載入這台電腦的字型',async()=>{try{const fl=await queryLocalFonts();[...new Set(fl.map(f=>f.family))].forEach(n=>{if(!FONTS.some(f=>f[0]===n))FONTS.push([n,`"${n}"`]);});buildProps();toast('已載入本機字型');}catch(e){toast('瀏覽器沒有允許讀取字型');}})));
    P.append(uiRow('大小',uiNum(l,()=>l.size,v=>l.size=clamp(v,4,2000),{min:4}),uiSelect(l,()=>l.weight,v=>l.weight=v,[['400','一般'],['700','粗體'],['900','特粗']]),uiCheck(l,()=>l.italic,v=>l.italic=v,'斜')));
    P.append(uiRow('',uiCheck(l,()=>l.bw>0,v=>{if(v)l.bw=Math.max(l.size*2,Math.round(l.w));else delete l.bw;measureText(l);buildProps();},'段落文字框（固定寬度、自動換行）')));if(l.bw>0)P.append(uiRow('框寬',uiNum(l,()=>Math.round(l.bw),v=>{l.bw=Math.max(l.size,v);},{min:4})));
    if(l.fitW>0)P.append(uiRow('',uiCheck(l,()=>!l.noFit,v=>{l.noFit=!v;},'字變長時自動縮小，不超出版面')));
    P.append(uiRow('顏色',uiColor(l,()=>l.color,v=>l.color=v),uiSelect(l,()=>l.align,v=>l.align=v,[['left','靠左'],['center','置中'],['right','靠右']])));
    P.append(uiRow('描邊',uiColor(l,()=>l.stroke,v=>l.stroke=v),uiRange(l,()=>l.strokeW,v=>l.strokeW=v,0,40,1)));
    P.append(uiRow('行高',uiRange(l,()=>l.lh,v=>l.lh=v,.8,3,.05)));
    P.append(uiRow('字距',uiRange(l,()=>l.ls,v=>l.ls=v,-10,80,1)));aiTextRow(P,l);}
  if(l.type==='shape'&&l.ph){P.append(el('h4','','照片位置'));const b=el('div','btns');const pb=uiBtn('放入照片…',()=>$('#fImg').click(),'選一張照片，會自動裁進這個框');pb.className='pri';b.append(pb);P.append(b);}
  if(l.type==='shape'){P.append(el('h4','','形狀'));
    P.append(uiRow('填色',uiColor(l,()=>l.fill,v=>l.fill=v),uiCheck(l,()=>l.fillOn,v=>l.fillOn=v,'啟用')));
    P.append(uiRow('外框',uiColor(l,()=>l.stroke,v=>l.stroke=v),uiRange(l,()=>l.strokeW,v=>l.strokeW=v,0,80,1)));
    if(l.kind==='rect')P.append(uiRow('圓角',uiRange(l,()=>l.radius,v=>l.radius=v,0,400,1)));
    if(l.kind==='polygon'){P.append(uiRow('邊數',uiRange(l,()=>l.sides,v=>{l.sides=v;S.polySides=v;},3,12,1)));P.append(uiRow('星形尖度',uiRange(l,()=>Math.round((l.inner?1-l.inner:0)*100),v=>{l.inner=v?1-v/100:0;S.polyInner=l.inner;},0,90,1)));}
    if(l.kind==='line'){P.append(uiRow('線條粗細',uiRange(l,()=>l.lw,v=>{l.lw=v;S.lineW=v;l.h=lineBoxH(l);},1,80,1)));
      P.append(uiRow('箭頭',uiSelect(l,()=>String(l.arrow||0),v=>{l.arrow=+v;S.lineArrow=+v;l.h=lineBoxH(l);},[['0','沒有'],['1','尾端'],['2','兩端']])));
      P.append(uiRow('虛線',uiCheck(l,()=>!!l.dash,v=>l.dash=v?1:0,'虛線')));}}
  if(l.type==='adjust'){adjSection(P,l);return;}
  if(l.type==='group'){groupSection(P,l);return;}
  if(l.type==='image'){P.append(el('h4','','去背'));const b=el('div','btns');
    b.append(uiBtn('純色背景一鍵去背',()=>autoRemoveBg(l),'從四個角落往內去掉相近顏色'),uiBtn('AI 去背（API）',()=>apiRemoveBg(l)));P.append(b);enhanceSection(P,l);}
  P.append(el('h4','','位置與大小'));
  P.append(uiRow('X / Y',uiNum(l,()=>l.x-l.w/2,v=>l.x=v+l.w/2),uiNum(l,()=>l.y-l.h/2,v=>l.y=v+l.h/2)));
  if(l.type!=='text')P.append(uiRow('寬 / 高',uiNum(l,()=>l.w,v=>l.w=Math.max(1,v),{min:1}),uiNum(l,()=>l.h,v=>l.h=Math.max(1,v),{min:1})));
  P.append(uiRow('旋轉',uiNum(l,()=>l.rot*180/Math.PI,v=>l.rot=v*Math.PI/180),uiBtn('水平翻轉',()=>{l.flipX=!l.flipX;commit();}),uiBtn('垂直翻轉',()=>{l.flipY=!l.flipY;commit();})));
  if(!l.locked){const wb=el('div','btns');wb.append(uiBtn('扭曲（拖四個角）',()=>warpStart(false),'移動工具下按住 Ctrl 拖角落也可以'),uiBtn('透視',()=>warpStart(true),'對邊一起動，做出近大遠小'),uiBtn('液化',()=>liqStart(),'推、膨脹、縮攏，修臉型、身形、商品形狀（Ctrl+Shift+X）'),uiBtn('操控彎曲（釘子）',()=>pupStart(),'在圖上點幾個釘子，拖其中一個，其他釘住的地方不動：彎手臂、改姿勢、彎商品'));if(l.type==='image')wb.append(uiBtn('內容感知縮放…',()=>contentScaleUI(),'改寬高時先拿掉背景這種沒什麼東西的地方，主體盡量不變形'));if(l.type==='image')wb.append(uiBtn('棚拍背景變乾淨',()=>bgCleanUI(),'淺色背景變均勻的白，去掉灰、不均勻和偏色，影子可保留'),uiBtn('選取棚拍背景',()=>{try{selectBackground(l);}catch(e){toast(e.message);}},'選取淺色牆或背景紙（影子算背景）；再按 Ctrl+Shift+I 反轉就是選人物'));P.append(wb);}
  const al=el('div','btns');[['l','靠左'],['c','水平置中'],['r','靠右'],['t','靠上'],['m','垂直置中'],['b','靠下']].forEach(([m,t])=>al.append(uiBtn(t,()=>alignLayer(l,m))));P.append(uiRow('對齊畫布',al));
  if(l.type==='image')P.append(uiRow('',uiBtn('填滿畫布',()=>{const s=Math.max(S.doc.w/l.w,S.doc.h/l.h);l.w*=s;l.h*=s;l.x=S.doc.w/2;l.y=S.doc.h/2;l.rot=0;commit();}),uiBtn('畫布改成這張圖大小',()=>{S.doc.w=Math.round(l.w);S.doc.h=Math.round(l.h);l.x=l.w/2;l.y=l.h/2;l.rot=0;commit();fit();})));
  if(l.type==='image'||l.type==='text'||l.type==='shape')filterSection(P,l);
  P.append(el('h4','','外觀'));
  P.append(uiRow('不透明',uiRange(l,()=>Math.round(l.opacity*100),v=>l.opacity=v/100,0,100,1)));
  const bs=uiSelect(l,()=>l.blend,v=>l.blend=v,BLENDS);bs.style.flex='1';P.append(uiRow('混合模式',bs));
  P.append(uiRow('',uiCheck(l,()=>l.clip,v=>l.clip=v,'只顯示在下方圖層的範圍內（剪裁遮色片）')));
  P.append(el('h4','','調整'));
  [['亮度','br',0,200],['對比','ct',0,200],['飽和度','sa',0,300],['色相','hue',-180,180],['灰階','gray',0,100],['復古','sep',0,100],['反相','inv',0,100],['模糊','blur',0,60]].forEach(([n,k,a,b])=>P.append(uiRow(n,uiRange(l,()=>l.f[k],v=>l.f[k]=v,a,b,1))));
  {const pr=el('div','btns');[['鮮豔',{sa:140,ct:110}],['柔和',{ct:90,br:106,sa:88}],['復古',{sep:60,ct:95}],['黑白',{gray:100,ct:115}],['戲劇',{ct:140,sa:120,br:95}]].forEach(([n,f])=>pr.append(uiBtn(n,()=>{l.f=Object.assign({br:100,ct:100,sa:100,hue:0,blur:0,gray:0,sep:0,inv:0},f);commit();})));P.append(uiRow('一鍵風格',pr));}
  P.append(uiRow('',uiBtn('重設調整',()=>{l.f={br:100,ct:100,sa:100,hue:0,blur:0,gray:0,sep:0,inv:0};commit();})));
  fxSection(P,l);
  P.append(el('h4','','陰影'));
  P.append(uiRow('陰影',uiCheck(l,()=>l.sh.on,v=>l.sh.on=v,'啟用'),uiColor(l,()=>l.sh.color,v=>l.sh.color=v)));
  P.append(uiRow('濃度',uiRange(l,()=>Math.round(l.sh.alpha*100),v=>l.sh.alpha=v/100,0,100,1)));
  P.append(uiRow('模糊',uiRange(l,()=>l.sh.blur,v=>l.sh.blur=v,0,120,1)));
  P.append(uiRow('位移 X/Y',uiNum(l,()=>l.sh.x,v=>l.sh.x=v),uiNum(l,()=>l.sh.y,v=>l.sh.y=v)));
  P.append(el('h4','','外框描邊'));
  P.append(uiRow('描邊',uiCheck(l,()=>l.ol.on,v=>l.ol.on=v,'啟用'),uiColor(l,()=>l.ol.color,v=>l.ol.color=v)));
  P.append(uiRow('粗細',uiRange(l,()=>l.ol.w,v=>l.ol.w=v,1,60,1)));
  P.append(uiRow('位置',uiSelect(l,()=>l.ol.pos||'out',v=>l.ol.pos=v,[['out','外面'],['mid','中間（一半一半）'],['in','裡面']])));
  P.append(uiRow('不透明',uiRange(l,()=>Math.round((l.ol.op==null?1:l.ol.op)*100),v=>l.ol.op=v/100,0,100,1)));
  refreshProps();
}

/* ---------- 像素工具 ---------- */
function docToBmp(l,p){let q=rot({x:p.x-l.x,y:p.y-l.y},-l.rot);if(l.flipX)q.x=-q.x;if(l.flipY)q.y=-q.y;return{x:(q.x/l.w+.5)*l.bmp.width,y:(q.y/l.h+.5)*l.bmp.height};}
/* v56：筆刷／橡皮擦每動一下只重畫新的那一小段附近（以前每動一下整條筆畫、整張 8000 像素重畫，一下要 1.7 秒） */
function paintStroke(st){if(st.l&&st.l.lockPx&&(!st.key||st.key==='bmp')){if(!st._told){st._told=1;toast('這一層的影像像素鎖住了（屬性面板「鎖定」可以解開）');}return;}const l=st.l,cv=l[st.key||'bmp'],c=cv.getContext('2d'),k=l.bmp.width/l.w,b=S.brush,P=st.pts,n=P.length,W=cv.width,H=cv.height;
  const lw0=Math.max(.5,b.size*k),soft=(1-b.hard)*b.size*k/4,blur=soft>.3,lw=blur?Math.max(.5,lw0-soft*2):lw0,pad=lw/2+(blur?soft*3:0)+2,first=st.done==null;
  const from=first?0:Math.max(0,st.done-1);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=from;i<n;i++){x0=Math.min(x0,P[i].x);y0=Math.min(y0,P[i].y);x1=Math.max(x1,P[i].x);y1=Math.max(y1,P[i].y);}
  x0=clamp(Math.floor(x0-pad),0,W);y0=clamp(Math.floor(y0-pad),0,H);x1=clamp(Math.ceil(x1+pad),0,W);y1=clamp(Math.ceil(y1+pad),0,H);st.done=n;if(x1<=x0||y1<=y0)return;if(!st.key||st.key==='bmp')markBox(cv,st.base,x0,y0,x1,y1);
  c.save();c.setTransform(1,0,0,1,0,0);c.beginPath();c.rect(x0,y0,x1-x0,y1-y0);c.clip();c.clearRect(x0,y0,x1-x0,y1-y0);c.drawImage(st.base,x0,y0,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);clipSel(c,l);
  const la_=l.lockA&&(!st.key||st.key==='bmp');c.globalCompositeOperation=la_?'source-atop':st.erase?'destination-out':'source-over';c.globalAlpha=b.op;c.strokeStyle=la_&&st.erase?(b.color2||'#ffffff'):st.erase?'#000':st.key==='mask'?'#ffffff':b.color;const mg_=st.key==='mask'&&!st.erase?psMaskGray(b.color):1;if(mg_<.004)c.globalCompositeOperation='destination-out';c.lineWidth=lw;c.lineCap=c.lineJoin='round';if(blur)c.filter=`blur(${soft}px)`;
  /* 只畫會碰到這一塊的線段（結果跟整條一起畫一樣） */
  const hit=(a,q)=>Math.max(a.x,q.x)+pad>=x0&&Math.min(a.x,q.x)-pad<=x1&&Math.max(a.y,q.y)+pad>=y0&&Math.min(a.y,q.y)-pad<=y1;
  c.beginPath();if(n===1){c.moveTo(P[0].x,P[0].y);c.lineTo(P[0].x+.01,P[0].y);}else{let open=false;for(let i=1;i<n;i++){if(hit(P[i-1],P[i])){if(!open){c.moveTo(P[i-1].x,P[i-1].y);open=true;}c.lineTo(P[i].x,P[i].y);}else open=false;}}
  if(mg_>=.004&&mg_<.996){c.globalCompositeOperation='destination-out';c.stroke();c.globalCompositeOperation='lighter';c.globalAlpha=b.op*mg_;}c.stroke();c.restore();/* 第一下：有濾鏡／描邊／樣式的圖層要整張換成「畫的時候」的樣子，其他只重畫那一塊（v57） */
  if(first&&((l.sf&&l.sf.some(f=>f.on!==false))||(l.ol&&l.ol.on)||fxSig(l).length))dirty();else layerDirty(l,x0,y0,x1,y1);}
/* 圖層點陣（bmp 像素）某一塊改了：只重畫畫面上對應的範圍；有外框、樣式或濾鏡（會擴散）時整張重畫 */
function layerDirty(l,x0,y0,x1,y1){if(l.ol&&l.ol.on||fxSig(l).length||(l.sf&&l.sf.some(f=>f.on!==false)&&!paintingL(l)))return dirty();
  const w=l.bmp.width,h=l.bmp.height,cs=Math.cos(l.rot||0),sn=Math.sin(l.rot||0),fx=l.flipX?-1:1,fy=l.flipY?-1:1;let X0=1e9,Y0=1e9,X1=-1e9,Y1=-1e9;
  for(const[bx,by]of[[x0,y0],[x1,y0],[x1,y1],[x0,y1]]){const u=(bx/w-.5)*l.w*fx,v=(by/h-.5)*l.h*fy,X=l.x+u*cs-v*sn,Y=l.y+u*sn+v*cs;X0=Math.min(X0,X);Y0=Math.min(Y0,Y);X1=Math.max(X1,X);Y1=Math.max(Y1,Y);}
  let e=2+((l.f&&l.f.blur)||0)*3;if(l.sh&&l.sh.on){const sb=l.sh.blur*1.5+e;X0=Math.min(X0,X0+l.sh.x)-sb;Y0=Math.min(Y0,Y0+l.sh.y)-sb;X1=Math.max(X1,X1+l.sh.x)+sb;Y1=Math.max(Y1,Y1+l.sh.y)+sb;}
  dirtyRect(X0-e,Y0-e,X1+e,Y1+e);}
function floodErase(l,seeds,tol,cont){const base=l.bmp,cv=cloneCv(base),c=cv.getContext('2d'),w=cv.width,h=cv.height,id=c.getImageData(0,0,w,h),d=id.data,t2=tol*tol*3;let n=0;
  const seen=new Uint8Array(w*h);
  for(const s of seeds){const sx=clamp(Math.floor(s.x),0,w-1),sy=clamp(Math.floor(s.y),0,h-1),o=(sy*w+sx)*4;if(d[o+3]===0)continue;const R=d[o],G=d[o+1],B=d[o+2];
    const ok=i=>{const a=d[i+3];if(a===0)return false;const dr=d[i]-R,dg=d[i+1]-G,db=d[i+2]-B;return dr*dr+dg*dg+db*db<=t2;};
    if(!cont){for(let i=0;i<d.length;i+=4)if(ok(i)){d[i+3]=0;n++;}continue;}
    const st=[sy*w+sx];
    while(st.length){const q=st.pop();if(seen[q])continue;seen[q]=1;if(!ok(q*4))continue;d[q*4+3]=0;n++;const x=q%w,y=(q-x)/w;if(x>0)st.push(q-1);if(x<w-1)st.push(q+1);if(y>0)st.push(q-w);if(y<h-1)st.push(q+w);}}
  if(!n)return 0;c.putImageData(id,0,0);l.bmp=cv;return n;}
function autoRemoveBg(l){const w=l.bmp.width,h=l.bmp.height,n=floodErase(l,[{x:0,y:0},{x:w-1,y:0},{x:0,y:h-1},{x:w-1,y:h-1},{x:w/2,y:0},{x:w/2,y:h-1},{x:0,y:h/2},{x:w-1,y:h/2}],S.tol,true);
  if(n){commit();toast('已去背。邊緣不乾淨可以調整容差再試，或用魔術棒補點');}else toast('找不到可以去掉的背景');}
async function apiRemoveBg(l){let cfg={};try{cfg=JSON.parse(localStorage.getItem('raby_ps_api')||'{}');}catch(e){}
  if(!cfg.url){toast('請先設定 AI 去背 API');openApi();return;}
  toast('AI 去背中…');
  try{const blob=await new Promise(r=>l.bmp.toBlob(r,'image/png')),fd=new FormData();fd.append(cfg.field||'image',blob,'image.png');
    const res=await fetch(cfg.url,{method:'POST',headers:cfg.hName?{[cfg.hName]:cfg.hVal||''}:{},body:fd});if(!res.ok)throw new Error('HTTP '+res.status);
    const out=await res.blob();if(!out.type.startsWith('image/'))throw new Error('回傳的不是圖片');const bm=await createImageBitmap(out),cv=mk(bm.width,bm.height);cv.getContext('2d').drawImage(bm,0,0);
    const t=S.layers.find(x=>x.id===l.id);if(!t)return;t.bmp=cv;commit();toast('AI 去背完成');}
  catch(e){toast('AI 去背失敗：'+e.message);}}

/* ---------- 選取範圍、填色、漸層 ---------- */
function selPath(){const a=S.selA,p=new Path2D();if(a.tf){const o=S.selA;S.selA=a.from;try{p.addPath(selPath(),a.tf);}finally{S.selA=o;}return p;}if(a.inv)p.rect(0,0,S.doc.w,S.doc.h);
  if(a.kind==='rect')p.rect(a.x,a.y,a.w,a.h);else if(a.kind==='ellipse')p.ellipse(a.x+a.w/2,a.y+a.h/2,Math.max(.1,a.w/2),Math.max(.1,a.h/2),0,0,Math.PI*2);
  else if(a.kind==='mask')p.addPath(maskInfo(a).path);
  else{a.pts.forEach((q,i)=>i?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y));p.closePath();}return p;}
function selBounds(){const a=S.selA;if(a.tf)return a.b;if(a.kind==='mask'){const b=maskInfo(a).b;return{x:b.x,y:b.y,w:b.w,h:b.h};}if(a.kind!=='lasso')return{x:a.x,y:a.y,w:a.w,h:a.h};const xs=a.pts.map(p=>p.x),ys=a.pts.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);return{x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};}
function docT(c,l){const w=c.canvas.width,h=c.canvas.height;c.setTransform(1,0,0,1,0,0);c.translate(w/2,h/2);c.scale(w/l.w*(l.flipX?-1:1),h/l.h*(l.flipY?-1:1));c.rotate(-l.rot);c.translate(-l.x,-l.y);}
function clipSel(c,l){if(!S.selA)return;docT(c,l);c.clip(selPath(),'evenodd');c.setTransform(1,0,0,1,0,0);}
function editPixels(l,fn){
  if(S.selA&&S.selA.kind==='mask'){/* 點陣選取範圍：邊緣有柔邊（羽化）時，新舊像素依選取程度混合 */
    const w=l.bmp.width,h=l.bmp.height,ed=cloneCv(l.bmp),ec=ed.getContext('2d');ec.save();fn(ec,ed);ec.restore();
    const sm=selSoftIn(l);ec.globalCompositeOperation='destination-in';ec.setTransform(1,0,0,1,0,0);ec.drawImage(sm,0,0);
    const out=cloneCv(l.bmp),oc=out.getContext('2d');oc.globalCompositeOperation='destination-out';oc.drawImage(sm,0,0);oc.globalCompositeOperation='source-over';oc.drawImage(ed,0,0);l.bmp=out;return;}
  const cv=cloneCv(l.bmp),c=cv.getContext('2d');c.save();clipSel(c,l);fn(c,cv);c.restore();l.bmp=cv;}
function selErase(){if(psMask.fill(0))return;const l=pixelTarget(false);if(!l)return;editPixels(l,(c,cv)=>c.clearRect(0,0,cv.width,cv.height));commit();}
function selFill(){if(psMask.fill(S.brush.color))return;const l=pixelTarget(true);if(!l)return;editPixels(l,(c,cv)=>{c.fillStyle=S.brush.color;c.fillRect(0,0,cv.width,cv.height);});commit();buildProps();}
function selToLayer(cut){const l=sel();if(!l||!S.selA)return toast('請先選圖層，並框出選取範圍');if(!boxy(l))return toast('調整圖層和群組不能複製選取範圍，請先點開裡面的圖片、文字或形狀');if(cut&&l.type!=='image')toast('文字和形狀不能剪下，已改成複製（要剪下請先點陣化）');const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');if(S.selA.kind==='mask'){drawLayer(c,{...l,opacity:1,blend:'source-over'},1);c.globalCompositeOperation='destination-in';c.drawImage(selToCv(),0,0);c.globalCompositeOperation='source-over';}else{c.save();c.clip(selPath(),'evenodd');drawLayer(c,{...l,opacity:1,blend:'source-over'},1);c.restore();}
  if(cut&&l.type==='image'&&!l.locked)editPixels(l,(x,v)=>x.clearRect(0,0,v.width,v.height));
  const n=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,name:l.name+' 選取'});addAbove(n);S.selA=null;setTool('move');commit();buildProps();}
function selAll(){S.selA={kind:'rect',x:0,y:0,w:S.doc.w,h:S.doc.h,inv:false};dirtyView=true;buildProps();}
function selNone(){S.selA=null;dirtyView=true;buildProps();}
function selCrop(){const b=selBounds(),x0=clamp(Math.round(b.x),0,S.doc.w),y0=clamp(Math.round(b.y),0,S.doc.h),x1=clamp(Math.round(b.x+b.w),0,S.doc.w),y1=clamp(Math.round(b.y+b.h),0,S.doc.h);if(x1-x0<2||y1-y0<2)return;S.selA=null;S.crop={x:x0,y:y0,w:x1-x0,h:y1-y0};applyCrop();}
function floodFill(l,q,tol,hex){const base=l.bmp,cv=cloneCv(base),c=cv.getContext('2d'),w=cv.width,h=cv.height,sx=Math.floor(q.x),sy=Math.floor(q.y);if(sx<0||sy<0||sx>=w||sy>=h)return false;
  const id=c.getImageData(0,0,w,h),d=id.data,o=(sy*w+sx)*4,R=d[o],G=d[o+1],B=d[o+2],A=d[o+3],t2=tol*tol*4,n=parseInt(hex.slice(1),16),fr=n>>16&255,fg=n>>8&255,fb=n&255,seen=new Uint8Array(w*h),st=[sy*w+sx];
  while(st.length){const p=st.pop();if(seen[p])continue;seen[p]=1;const i=p*4,dr=d[i]-R,dg=d[i+1]-G,db=d[i+2]-B,da=d[i+3]-A;if(dr*dr+dg*dg+db*db+da*da>t2)continue;d[i]=fr;d[i+1]=fg;d[i+2]=fb;d[i+3]=255;const x=p%w,y=(p-x)/w;if(x>0)st.push(p-1);if(x<w-1)st.push(p+1);if(y>0)st.push(p-w);if(y<h-1)st.push(p+w);}
  c.putImageData(id,0,0);
  if(S.selA){const out=cloneCv(base),x=out.getContext('2d');x.save();clipSel(x,l);x.clearRect(0,0,w,h);x.drawImage(cv,0,0);x.restore();l.bmp=out;}else l.bmp=cv;return true;}
function applyGradient(p0,p1){const l=pixelTarget(true);editPixels(l,c=>{docT(c,l);const g=c.createLinearGradient(p0.x,p0.y,p1.x,p1.y);g.addColorStop(0,S.brush.color);g.addColorStop(1,S.brush.color2);c.fillStyle=g;c.fillRect(-1e5,-1e5,2e5,2e5);});commit();buildProps();}
function scaleDoc(k){if(!(k>0)||k===1)return;const nw=Math.max(1,Math.round(S.doc.w*k)),nh=Math.max(1,Math.round(S.doc.h*k));S.layers.forEach(l=>{if(l.amask){const m=mk(nw,nh);m.getContext('2d').drawImage(l.amask,0,0,nw,nh);l.amask=m;}l.x*=k;l.y*=k;l.w*=k;l.h*=k;l.sh.blur*=k;l.sh.x*=k;l.sh.y*=k;l.ol.w*=k;l.f.blur*=k;if(l.fx){if(l.fx.og)l.fx.og.size*=k;if(l.fx.ig)l.fx.ig.blur*=k;if(l.fx.is){l.fx.is.blur*=k;l.fx.is.x*=k;l.fx.is.y*=k;}if(l.fx.bv){l.fx.bv.size*=k;if(l.fx.bv.soften)l.fx.bv.soften*=k;}}if(l.type==='text'){l.size*=k;l.strokeW*=k;l.ls*=k;measureText(l);}if(l.type==='shape'){l.strokeW*=k;l.radius*=k;if(l.lw)l.lw*=k;}});S.doc.w=Math.max(1,Math.round(S.doc.w*k));S.doc.h=Math.max(1,Math.round(S.doc.h*k));S.selA=null;}
function rotateDoc(){canvasTurn(90);commit();buildProps();fit();}
/* ---------- 點陣選取範圍（kind:'mask'）：修改、顏色範圍、存取 ----------
   選取範圍存成跟畫布一樣大的畫布，alpha＝選取程度（羽化後邊緣是漸層）。
   只用內建功能：邊緣用模糊再切門檻做擴大／縮小／平滑，不是向量運算，細小的東西會跟 Photoshop 有點差別。 */
function maskInfo(a){if(a._i)return a._i;const w=a.m.width,h=a.m.height,q=new Uint32Array(a.m.getContext('2d').getImageData(0,0,w,h).data.buffer),on=new Uint8Array(w*h);let x0=w,y0=h,x1=-1,y1=-1;/* on＝選到的點（alpha＞127），一點一個位元組 */
  for(let y=0,i=0;y<h;y++){let l=-1,r=-1;for(let x=0;x<w;x++,i++)if(q[i]>>>31){on[i]=1;if(l<0)l=x;r=x;}if(l>=0){if(l<x0)x0=l;if(r>x1)x1=r;if(y<y0)y0=y;y1=y;}}
  let path=null;return a._i={get path(){return path||(path=maskPath(on,w,h));},b:x1<0?{x:0,y:0,w:0,h:0}:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1},ed:[null,null],on,w,h};}
/* 選取範圍變成路徑（裁切、描邊才用得到，用到才做）：一列一列找連續段，跟上一列左右一樣的就接成同一個長方形 */
function maskPath(on,w,h){const p=new Path2D();let P=[],C=[],nx=on.indexOf(1);/* 每段三個數：左、右、從哪一列開始；nx＝下一個選到的點，空白的列直接跳過 */
  for(let y=0;y<=h;y++){C=[];let k=0;const close=x=>{while(k<P.length&&P[k]<x){p.rect(P[k],P[k+2],P[k+1]-P[k],y-P[k+2]);k+=3;}};
    if(y<h)for(const o=y*w;nx>=0&&nx<o+w;){const x=nx-o;let e=on.indexOf(0,o+x)-o;if(e<0||e>w)e=w;close(x);if(k<P.length&&P[k]===x&&P[k+1]===e){C.push(x,e,P[k+2]);k+=3;}else C.push(x,e,y);nx=on.indexOf(1,o+e);}
    close(1e9);P=C;}
  return p;}
function maskEdge(a,ph){const I=maskInfo(a);if(I.ed[ph])return I.ed[ph];const{w,h,on,b}=I,c=mk(w,h);if(!b.w)return I.ed[ph]=c;const x=c.getContext('2d'),W=b.w,o=x.createImageData(W,b.h),q=new Uint32Array(o.data.buffer);/* 只處理選到的範圍 */
  for(let j=b.y,e=b.y+b.h;j<e;j++)for(let i=b.x,k=j*w+i,m=(j-b.y)*W,r=i+W;i<r;i++,k++,m++)if(on[k]&&!(i>0&&i<w-1&&j>0&&j<h-1&&on[k-1]&&on[k+1]&&on[k-w]&&on[k+w]))q[m]=(((i+j+ph*4)>>2)&1)?0xff000000:0xffffffff;
  x.putImageData(o,b.x,b.y);return I.ed[ph]=c;}
function selToCv(){const a=S.selA,cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');
  if(a.kind==='mask'){c.drawImage(a.m,0,0,cv.width,cv.height);if(a.inv){c.globalCompositeOperation='xor';c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);}return cv;}
  c.fillStyle='#fff';c.fill(selPath(),'evenodd');return cv;}
function selSoftIn(l){const m=mk(l.bmp.width,l.bmp.height),c=m.getContext('2d'),sc=selToCv();c.save();docT(c,l);c.imageSmoothingEnabled=true;c.drawImage(sc,0,0);c.restore();return m;}
function setMaskSel(cv,msg){const A={kind:'mask',m:cv,inv:false};
  if(!maskInfo(A).b.w){S.selA=null;dirtyView=true;buildProps();toast('選取範圍變成空的了，沒有東西被選到');return false;}
  S.selA=A;dirtyView=true;buildProps();if(msg)toast(msg);return true;}
function selModify(op,r){if(!S.selA)throw new Error('請先用框選、套索或顏色範圍選一塊');r=clamp(Math.round(+r||0),1,300);
  const src=selToCv(),w=src.width,h=src.height,out=mk(w,h),c=out.getContext('2d');
  if(op==='feather'){c.filter='blur('+(r/2)+'px)';c.drawImage(src,0,0);c.filter='none';}
  else{c.filter='blur('+(op==='smooth'?r:r/2)+'px)';c.drawImage(src,0,0);c.filter='none';const id=c.getImageData(0,0,w,h),d=id.data,t=op==='grow'?6:op==='shrink'?249:128;for(let i=3;i<d.length;i+=4)d[i]=d[i]>=t?255:0;c.putImageData(id,0,0);}
  return setMaskSel(out,({grow:'已擴大 ',shrink:'已縮小 ',feather:'已羽化 ',smooth:'已平滑 '})[op]+r+' 像素');}
function selByColor(x,y,o){o=o||{};const W=S.doc.w,H=S.doc.h;x=Math.floor(x);y=Math.floor(y);if(x<0||y<0||x>=W||y>=H)throw new Error('請點在畫布範圍內');
  if(W*H>60e6)throw new Error('這張圖太大了，請先縮小再試');
  const tol=num(o.tol,0,255,S.tol),cv=mk(W,H);renderDoc(cv,1,false);const id=cv.getContext('2d').getImageData(0,0,W,H),d=id.data,i0=(y*W+x)*4,R=d[i0],G=d[i0+1],B=d[i0+2],A=d[i0+3],t2=tol*tol*4,hit=new Uint8Array(W*H);
  const ok=p=>{const i=p*4,dr=d[i]-R,dg=d[i+1]-G,db=d[i+2]-B,da=d[i+3]-A;return dr*dr+dg*dg+db*db+da*da<=t2;};
  if(o.contiguous){const st=[y*W+x];while(st.length){const p=st.pop();if(hit[p]||!ok(p))continue;hit[p]=1;const px=p%W,py=(p-px)/W;if(px>0)st.push(p-1);if(px<W-1)st.push(p+1);if(py>0)st.push(p-W);if(py<H-1)st.push(p+W);}}
  else for(let p=0;p<W*H;p++)if(ok(p))hit[p]=1;
  const out=mk(W,H),oc=out.getContext('2d'),od=oc.createImageData(W,H),q=od.data;for(let p=0;p<W*H;p++)if(hit[p]){const k=p*4;q[k]=q[k+1]=q[k+2]=255;q[k+3]=255;}oc.putImageData(od,0,0);
  const mode=o.mode||'new';if(S.selA&&mode!=='new'){const base=selToCv(),bc=base.getContext('2d');bc.globalCompositeOperation=mode==='sub'?'destination-out':'source-over';bc.drawImage(out,0,0);return setMaskSel(base,mode==='sub'?'已從選取範圍減掉這個顏色':'已加進選取範圍');}
  return setMaskSel(out,o.contiguous?'已選取相連的相近顏色（容差 '+tol+'）':'已選取整張圖裡相近的顏色（容差 '+tol+'）');}
S.savedSels=[];
function selSave(name){if(!S.selA)throw new Error('請先選一塊再存起來');const n=(name&&String(name).slice(0,20))||('選取範圍 '+(S.savedSels.length+1)),cv=selToCv(),i=S.savedSels.findIndex(s=>s.name===n);if(i>=0)S.savedSels[i]={name:n,cv};else S.savedSels.push({name:n,cv});buildProps();toast('已存起來：'+n);}
function selLoad(name){const it=typeof name==='number'?S.savedSels[name]:S.savedSels.find(s=>s.name===name);if(!it)throw new Error('找不到這個選取範圍：'+name);const cv=mk(S.doc.w,S.doc.h);cv.getContext('2d').drawImage(it.cv,0,0,cv.width,cv.height);setMaskSel(cv,'已載入：'+it.name);}
function selTools(P){P.append(el('h4','','選取工具'));let b=el('div','btns');
  b.append(uiBtn('顏色範圍（點一個顏色）',()=>{S.pickSel='color';view.style.cursor='crosshair';toast('在畫面上點一下，會選到整張圖裡跟它相近的顏色。按住 Shift 加選、Alt 減選');},'選整張圖裡跟你點的顏色相近的地方，不管有沒有連在一起'),
    uiBtn('相近色（只選相連的）',()=>{S.pickSel='wand';view.style.cursor='crosshair';toast('在畫面上點一下，會選到連在一起的相近顏色。容差用上方的「魔術棒容差」調');},'像魔術棒，但只是選起來，不會刪掉'));P.append(b);
  if(S.selA){const r=el('div','row');const n=el('input');n.type='number';n.min=1;n.max=300;n.value=S.modPx||5;n.style.width='56px';n.oninput=()=>{S.modPx=+n.value||5;};r.append(el('label','','修改選取（像素）'),n);P.append(r);
    b=el('div','btns');const go=(op)=>()=>{try{selModify(op,S.modPx||5);}catch(e){toast(e.message);}};
    b.append(uiBtn('擴大',go('grow'),'選取範圍往外長一圈'),uiBtn('縮小',go('shrink'),'選取範圍往內縮一圈'),uiBtn('羽化',go('feather'),'邊緣變柔，清除、填色、做遮罩時會自然淡出'),uiBtn('平滑',go('smooth'),'把鋸齒和小凹凸磨順'),uiBtn('存起來',()=>{try{selSave();}catch(e){toast(e.message);}},'存下這個選取範圍，之後可以再載入'),uiBtn('描邊',strokeSelUI,'沿著選取範圍的邊畫一圈線'));P.append(b);}
  if(S.savedSels.length){const b2=el('div','btns');S.savedSels.forEach((s,i)=>b2.append(uiBtn('載入：'+s.name,()=>{try{selLoad(i);}catch(e){toast(e.message);}})));P.append(b2);}}
function selSection(P){selTools(P);if(!S.selA)return;P.append(el('h4','','選取範圍'));const b=el('div','btns');
  b.append(uiBtn('清除內容',selErase,'Delete'),uiBtn('填入顏色',selFill,'Alt+Delete'),uiBtn('複製成新圖層',()=>selToLayer(false),'Ctrl+J'),uiBtn('剪下成新圖層',()=>selToLayer(true)),uiBtn('反轉選取',()=>{S.selA.inv=!S.selA.inv;dirtyView=true;},'Ctrl+Shift+I'),uiBtn('裁切到選取',selCrop),uiBtn('移除圈起來的東西',()=>{toast('正在從附近找相像的紋理…');setTimeout(()=>quickDo('image.repair',{},'已從附近找相像的紋理補上（不是 AI）。不滿意可以按復原，圈小一點再試'),40);},'把選取範圍裡的雜物抹掉，用周圍補上'),uiBtn('只顯示選取範圍（遮罩）',maskFromSel,'不會真的刪掉像素，之後還能改'),uiBtn('取消選取',selNone,'Ctrl+D'));P.append(b);}

/* ---------- 工具與指標 ---------- */
function setTool(t){S.tool=t;if(t!=='crop')S.crop=null;$('#cropBar').style.display=S.crop?'':'none';document.querySelectorAll('#tools button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));
  view.style.cursor=({move:'default',brush:'none',eraser:'none',text:'text',rect:'crosshair',ellipse:'crosshair',crop:'crosshair',pick:'crosshair',wand:'crosshair',hand:'grab'})[t]||'crosshair';
  $('#sHint').textContent=({move:'點選圖層後拖曳移動；Alt＋拖曳＝複製一份；Alt 拖控制點＝從中心縮放；其他工具按住 Ctrl 也能暫時移動',brush:'在圖片圖層上畫；Shift 點一下＝從上一筆畫直線；Alt＋右鍵拖曳改大小和硬度；數字鍵改不透明度',eraser:'擦掉圖片圖層的像素',text:'點畫面新增文字，右側改內容',rect:'拖曳畫矩形，Shift 正方形，Alt 從中心畫',ellipse:'拖曳畫橢圓，Shift 正圓，Alt 從中心畫',crop:'拖曳框出要保留的範圍，Enter 套用',pick:'點畫面吸取顏色',wand:'點要去掉的顏色（上方可調容差）',marq:'拖曳框出範圍；已有範圍時 Shift＋拖曳＝加入、Alt＋拖曳＝減去；Shift+M 換成橢圓；右側有清除、填色、複製成新圖層',lasso:'按住拖曳圈出任意形狀的範圍',bucket:'點一下，把相近顏色的區域填成目前顏色',grad:'拖曳拉出漸層（第一色到第二色），會填在目前圖片圖層或選取範圍',hand:'拖曳平移畫面'})[t];dirtyView=true;}
let drag=null;
/* v418：畫圖不再自己偷偷加圖層（以前選到文字、形狀、調整圖層、鎖住的圖層，或沒選圖層時，每用一次筆刷／油漆桶／漸層就多一層）。
   選到圖片＝直接畫在那一層；沒選＝回到上次畫的那一層；都不行＝跳出詢問讓使用者自己決定。只有整份文件一個圖層都沒有時才會建第一層。 */
let lastPix=null;
const canPix=l=>!!(l&&l.type==='image'&&!l.locked);
function pixelFallback(){if(sel())return null;const im=S.layers.filter(l=>canPix(l)&&l.visible);return im.find(l=>l.id===lastPix)||(im.length===1?im[0]:null);}
function firstPix(name){const l=newLayer('image',{bmp:mk(S.doc.w,S.doc.h),w:S.doc.w,h:S.doc.h,name:name||'圖層 1'});addAbove(l);S.sel=l.id;S.multi=[];buildLayers();buildProps();return l;}
/* 指令（raby.run）用：不能畫就直接報錯，不跳詢問 */
function needPix(){if(!S.layers.length||canPix(sel())||pixelFallback())return;const l=sel();throw new Error(l&&l.type==='image'?'這一層鎖住了，請先解鎖':'請先選一個圖片圖層，或用 layer.add 新增空白圖層');}
let askingPix=false;
async function askPix(l){if(askingPix)return;askingPix=true;try{const ras=l&&(l.type==='text'||l.type==='shape'),what=!l?'還沒有選圖層':l.type==='text'?'這一層是文字，不能直接畫':l.type==='shape'?'這一層是形狀，不能直接畫':l.type==='group'?'這是群組，不能直接畫':'這是調整圖層，不能直接畫';
    const it=[['new','新增一個空白圖層來畫','原本的東西都不會動到']];if(ras)it.push(['ras','把這一層變成圖片再畫',l.type==='text'?'之後就不能再改字了':'之後就不能再改形狀了']);
    const v=await rabyChoose(what+'，要怎麼做？',it,{hint:'也可以先取消，在圖層面板點你要畫的那張圖片。'});
    if(v==='new'){lastPix=firstPix('空白圖層').id;S._lbl='新增空白圖層';commit();buildProps();toast('已新增空白圖層，可以開始畫了');}
    else if(v==='ras'&&S.layers.includes(l)){select(l.id);rasterize();toast('已變成圖片，可以開始畫了');}}finally{askingPix=false;}}
function pixelTarget(make){let l=S.layers.find(x=>x.qm)||sel();if(canPix(l)){lastPix=l.id;return l;}
  if(l&&l.type==='image'){toast('這一層鎖住了，先在圖層面板解鎖');return null;}
  if(!make){toast(l&&(l.type==='text'||l.type==='shape')?'這是文字或形狀，請先按「點陣化」':l?'調整圖層和群組沒有像素，請先點選一個圖片圖層':'請先選一個圖片圖層');return null;}
  if(!S.layers.length){l=firstPix();lastPix=l.id;return l;}
  l=pixelFallback();if(l){select(l.id);lastPix=l.id;return l;}
  askPix(sel());return null;}
/* 筆刷畫到圖片外面：把同一層的範圍變大（以前會另外多一個圖層）。圖片放得很小、變大後太佔記憶體時就只畫在圖片裡面 */
function growPix(l){if(l.lockA||l.lockPx||l.lockPos||l.so||l.vec||(S.maskEdit&&l.mask))return null;const w=l.bmp.width,h=l.bmp.height,q=[[0,0],[S.doc.w,0],[S.doc.w,S.doc.h],[0,S.doc.h]].map(a=>docToBmp(l,{x:a[0],y:a[1]}));
  const x0=Math.min(0,Math.floor(Math.min(...q.map(a=>a.x))+.01)),y0=Math.min(0,Math.floor(Math.min(...q.map(a=>a.y))+.01)),x1=Math.max(w,Math.ceil(Math.max(...q.map(a=>a.x))-.01)),y1=Math.max(h,Math.ceil(Math.max(...q.map(a=>a.y))-.01));
  if(!x0&&!y0&&x1===w&&y1===h)return null;if((x1-x0)*(y1-y0)>Math.max(4e7,w*h*1.5)||x1-x0>16000||y1-y0>16000)return null;
  const o={x:l.x,y:l.y,w:l.w,h:l.h,bw:w,bh:h,mask:l.mask,sf:l.sf,ox:-x0,oy:-y0};framePix(l,x0,y0,x1,y1);return o;}
/* 把圖層的像素範圍改成 (x0,y0)-(x1,y1)（目前 bmp 的像素座標，可以超出），畫面上的東西位置不變 */
function framePix(l,x0,y0,x1,y1){const w=l.bmp.width,h=l.bmp.height,W=x1-x0,H=y1-y0,mv=(cv,white)=>{const n=mk(W,H),c=n.getContext('2d');if(white){c.fillStyle='#fff';c.fillRect(0,0,W,H);c.clearRect(-x0,-y0,w,h);}c.drawImage(cv,-x0,-y0);return n;};
  const u=((x0+x1)/2/w-.5)*l.w*(l.flipX?-1:1),v=((y0+y1)/2/h-.5)*l.h*(l.flipY?-1:1),d=rot({x:u,y:v},l.rot||0),sx=l.w/w,sy=l.h/h;
  l.bmp=mv(l.bmp);if(l.mask)l.mask=mv(l.mask,true);if(l.sf)l.sf=l.sf.map(f=>f.m?{...f,m:mv(f.m)}:f);l.x+=d.x;l.y+=d.y;l.w=W*sx;l.h=H*sy;}
/* 畫完：範圍收回「原本的圖＋畫到的地方」，沒畫到外面就跟原本一模一樣 */
function trimPix(st){const l=st.l,g=st.grow;if(!g)return;const k=l.bmp.width/l.w,r=S.brush.size*k*(window.psBrushDyn&&psBrushDyn.BD&&psBrushDyn.BD.on?3:.75)+4,W=l.bmp.width,H=l.bmp.height;let x0=g.ox,y0=g.oy,x1=g.ox+g.bw,y1=g.oy+g.bh;
  for(const p of st.pts){x0=Math.min(x0,p.x-r);y0=Math.min(y0,p.y-r);x1=Math.max(x1,p.x+r);y1=Math.max(y1,p.y+r);}x0=clamp(Math.floor(x0),0,W);y0=clamp(Math.floor(y0),0,H);x1=clamp(Math.ceil(x1),0,W);y1=clamp(Math.ceil(y1),0,H);
  if(x0||y0||x1!==W||y1!==H)framePix(l,x0,y0,x1,y1);st.pts=st.pts.map(p=>({x:p.x-x0,y:p.y-y0}));if(x0===g.ox&&y0===g.oy&&x1-x0===g.bw&&y1-y0===g.bh)Object.assign(l,{x:g.x,y:g.y,w:g.w,h:g.h,mask:g.mask,sf:g.sf});st.grow=null;}
const ALT_PICK=['brush','bucket','grad','text'];
view.addEventListener('pointerdown',e=>{
  view.setPointerCapture(e.pointerId);if(document.activeElement&&document.activeElement!==document.body&&/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement.tagName))document.activeElement.blur();
  const p=toDoc(e);let t=S.tool;if(e.altKey&&ALT_PICK.includes(t))t='pick';
  if((e.ctrlKey||e.metaKey)&&e.button===0&&!spaceDown&&!['move','hand','crop'].includes(t)&&!S.pickSel)t='move';
  if(e.button===2&&e.altKey&&(S.tool==='brush'||S.tool==='eraser')){e.preventDefault();drag={mode:'bsize',sx:e.clientX,sy:e.clientY,s0:S.brush.size,h0:S.brush.hard};return;}
  if(e.button===1||spaceDown||t==='hand'){drag={mode:'pan',sx:e.clientX,sy:e.clientY,px:S.panX,py:S.panY};view.style.cursor='grabbing';return;}
  if(e.button!==0)return;
  if(S.pickSel){const kind=S.pickSel;S.pickSel=null;view.style.cursor='';try{selByColor(p.x,p.y,{contiguous:kind==='wand',mode:e.shiftKey?'add':e.altKey?'sub':'new'});}catch(er){toast(er.message);}return;}
  if(t==='move'){const l=sel(),r=view.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
    if(boxy(l)&&!l.locked){const q0=rot({x:p.x-l.x,y:p.y-l.y},-l.rot),tiny=Math.min(l.w,l.h)*S.zoom<44&&Math.abs(q0.x)<l.w/2-3/S.zoom&&Math.abs(q0.y)<l.h/2-3/S.zoom;/* 小東西：點在裡面就是移動，不會誤抓到控制點 */
      const inn=Math.abs(q0.x)<l.w/2&&Math.abs(q0.y)<l.h/2,near=window.rabyTch?(inn?clamp(Math.min(l.w,l.h)*S.zoom/4,10,24):24):10,hs=tiny?[]:handlePts(l).map(h=>[Math.hypot(h.x-mx,h.y-my),h]).filter(q=>q[0]<near).sort((a,b)=>a[0]-b[0]),h=hs[0]&&hs[0][1];/* 手指比較粗：控制點抓得到的範圍放大 */if(h){drag={mode:h.rot?'rotate':'resize',h,l0:cp(l),a0:Math.atan2(p.y-l.y,p.x-l.x),moved:false};return;}}
    if(boxy(l)&&!l.locked&&cornerRot(l,mx,my,p)){drag={mode:'rotate',h:{rot:1},l0:cp(l),a0:Math.atan2(p.y-l.y,p.x-l.x),moved:false};return;}
    if(l&&l.type==='group'&&!l.locked){const b=groupBox(l),hit=hitLayer(p);if((b&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)||(hit&&isAncestor(l,hit))){drag={mode:'gmove',p0:p,g:l,last:{x:0,y:0},moved:false};return;}}
    const hit=hitLayer(p);if(hit){if(e.shiftKey){if(!selIds().includes(hit.id))toggleMulti(hit.id);}else if(!(selIds().includes(hit.id)&&selIds().length>1))select(hit.id);else if(S.sel!==hit.id){S.multi=selIds().filter(x=>x!==hit.id);S.sel=hit.id;}
      if(!hit.locked)drag={mode:'move',p0:p,l0:{x:hit.x,y:hit.y},moved:false,dup:e.altKey&&boxy(hit),others:selLayers().filter(o=>o!==hit&&boxy(o)&&!o.locked).map(o=>({o,x:o.x,y:o.y}))};}
      else{const c=sel(),q=c&&boxy(c)?rot({x:p.x-c.x,y:p.y-c.y},-c.rot):null;/* 點到空的地方：還在目前圖層的框裡就拖它（例如透明的筆刷層），不然取消選取 */
        if(c&&q&&!c.locked&&Math.abs(q.x)<=c.w/2&&Math.abs(q.y)<=c.h/2)drag={mode:'move',p0:p,l0:{x:c.x,y:c.y},moved:false,dup:e.altKey,others:selLayers().filter(o=>o!==c&&boxy(o)&&!o.locked).map(o=>({o,x:o.x,y:o.y}))};else if(!e.shiftKey)select(null);}return;}
  if(t==='brush'||t==='eraser'){const mt=psMask.begin(p,t==='eraser',e.shiftKey);if(mt){if(mt!==1){drag=mt;paintStroke(drag.st);}return;}let l=pixelTarget(t==='brush');if(!l)return;
    const grow=t==='brush'?growPix(l):null;if(grow&&S.lastPaint&&S.lastPaint.l===l)S.lastPaint.q={x:S.lastPaint.q.x+grow.ox,y:S.lastPaint.q.y+grow.oy};
    if(t==='brush'&&!grow&&!(S.maskEdit&&l.mask)){const q=docToBmp(l,p),r=S.brush.size*l.bmp.width/l.w;if(q.x<-r||q.y<-r||q.x>l.bmp.width+r||q.y>l.bmp.height+r)toast('這裡在這張圖片的外面，畫不到。要畫在這裡，請先按圖層面板的「＋空白」');}
    const key=(S.maskEdit&&l.mask)?'mask':'bmp',base=l[key];l[key]=cloneCv(base);const lp=S.lastPaint,pts=(e.shiftKey&&lp&&lp.l===l&&lp.key===key)?[lp.q,docToBmp(l,p)]:[docToBmp(l,p)];drag={mode:'paint',st:{l,key,base,erase:t==='eraser',pts,grow}};paintStroke(drag.st);return;}
  if(t==='text'){const hit=textHit(p);if(hit&&hit.locked){select(hit.id);toast('這個文字圖層鎖住了，先在圖層面板解鎖（點「鎖」）才能改字');return;}if(hit){select(hit.id);setTimeout(()=>inlineEdit(hit,false),0);return;}const l=newLayer('text',{text:'輸入文字',font:FONTS[0][1],size:Math.round(S.doc.w/12),weight:'700',italic:false,color:S.brush.color,stroke:'#ffffff',strokeW:0,align:'left',lh:1.25,ls:0,x:p.x,y:p.y});
    measureText(l);l.x=p.x+l.w/2;addAbove(l);setTool('move');commit();buildProps();setTimeout(()=>inlineEdit(l,true,true),0);return;}
  if(t==='poly'||t==='line'){const l=newLayer('shape',t==='poly'?{kind:'polygon',sides:S.polySides||6,inner:S.polyInner||0,fill:S.brush.color,fillOn:true,stroke:'#000000',strokeW:0,radius:0,x:p.x,y:p.y,w:1,h:1}
      :{kind:'line',lw:S.lineW||6,arrow:S.lineArrow||0,dash:0,fill:S.brush.color,fillOn:true,stroke:'#000000',strokeW:0,radius:0,x:p.x,y:p.y,w:1,h:1});
    if(t==='line')l.h=lineBoxH(l);addAbove(l);drag={mode:'shape',p0:p,l};buildLayers();return;}
  if(t==='rect'||t==='ellipse'){const l=newLayer('shape',{kind:t,fill:S.brush.color,fillOn:true,stroke:'#000000',strokeW:0,radius:0,x:p.x,y:p.y,w:1,h:1});addAbove(l);drag={mode:'shape',p0:p,l};buildLayers();return;}
  if(t==='crop'){drag={mode:'crop',p0:p};S.crop={x:p.x,y:p.y,w:0,h:0};return;}
  if(t==='marq'||t==='lasso'){const sm=e.shiftKey&&e.altKey?'int':e.altKey?'sub':e.shiftKey?'add':S.selMode||'new',comb=S.selA&&sm!=='new'?{mode:sm,base:selToCv()}:null;const kind=t==='lasso'?'lasso':(S.marqEll||(e.altKey&&!S.selA))?'ellipse':'rect';drag={mode:'sel',p0:p,kind,comb};S.selA=kind==='lasso'?{kind,pts:[p],inv:false}:{kind,x:p.x,y:p.y,w:0,h:0,inv:false};return;}
  if(t==='bucket'){const l=pixelTarget(true);if(!l)return;if(!floodFill(l,docToBmp(l,p),S.tol,S.brush.color))toast('請點在圖層範圍內');else commit();buildProps();return;}
  if(t==='grad'){drag={mode:'grad',p0:p,p1:p};return;}
  if(t==='pick'){const x=Math.floor(p.x),y=Math.floor(p.y);if(x>=0&&y>=0&&x<S.doc.w&&y<S.doc.h){const pc=mk(S.doc.w,S.doc.h);renderDoc(pc,1,false);const d=pc.getContext('2d').getImageData(x,y,1,1).data;const hex='#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('');S.brush.color=hex;$('#oColor').value=hex;toast('顏色 '+hex);}return;}
  if(t==='wand'){const l=pixelTarget(false);if(!l)return;const q=docToBmp(l,p);if(q.x<0||q.y<0||q.x>=l.bmp.width||q.y>=l.bmp.height)return;if(floodErase(l,[q],S.tol,S.cont))commit();else toast('這裡已經是透明的');return;}
});
view.addEventListener('pointermove',e=>{
  const r=view.getBoundingClientRect();mouse={x:e.clientX-r.left,y:e.clientY-r.top};const p=toDoc(e);$('#sPos').textContent=`${Math.round(p.x)}, ${Math.round(p.y)}`;
  if(S.tool==='brush'||S.tool==='eraser')dirtyView=true;
  if(!drag&&S.tool==='move'&&!spaceDown)hoverCursor(mouse.x,mouse.y,p);
  if(!drag)return;const d=drag;
  if(d.mode==='pan'){S.panX=d.px+e.clientX-d.sx;S.panY=d.py+e.clientY-d.sy;dirtyView=true;return;}
  if(d.mode==='gmove'){let dx=p.x-d.p0.x,dy=p.y-d.p0.y;if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    moveGroup(d.g,dx-d.last.x,dy-d.last.y,false);d.last={x:dx,y:dy};d.moved=true;dirty();return;}
  if(d.mode==='bsize'){const dx=e.clientX-d.sx,dy=e.clientY-d.sy;S.brush.size=clamp(Math.round(d.s0+dx/2),1,400);S.brush.hard=clamp(Math.round((d.h0-dy/200)*100)/100,0,1);const a=$('#oSize'),h=$('#oHard');if(a){a.value=S.brush.size;$('#oSizeV').textContent=S.brush.size;}if(h){h.value=Math.round(S.brush.hard*100);$('#oHardV').textContent=h.value;}$('#sHint').textContent='筆刷大小 '+S.brush.size+'、硬度 '+Math.round(S.brush.hard*100)+'%（左右拖改大小、上下拖改硬度）';dirtyView=true;return;}
  if(d.mode==='move'){let l=sel();if(!l)return;let dx=p.x-d.p0.x,dy=p.y-d.p0.y;
    if(d.dup&&!d.moved&&Math.hypot(dx,dy)*S.zoom>=3){const n=cp(l);n.id=uid++;n.name=l.name+' 複本';S.layers.splice(idxOf(l)+1,0,n);S.sel=n.id;l=n;buildLayers();}if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}
    l.x=d.l0.x+dx;l.y=d.l0.y+dy;guides=[];const th=6/S.zoom;
    if(!e.altKey&&l.rot===0){const GL=window.rabyRulers?rabyRulers.snapLines():{xs:[],ys:[]};
      /* 智慧參考線：靠齊畫布、參考線，還有其他圖層的邊和中心（圖片用看得到的像素範圍） */
      if(!d.sg)d.sg=smartTargets(l,d.others);const mb=contentBox(l),ox0=mb.x0-l.x,ox1=mb.x1-l.x,oy0=mb.y0-l.y,oy1=mb.y1-l.y;
      const best=(tg,vals)=>{let r=null;for(const g of tg)for(const v of vals){const dd=Math.abs(g-v[0]);if(dd<th&&(!r||dd<r.d))r={d:dd,g,off:g-v[0]};}return r;};
      const bx=best([S.doc.w/2,0,S.doc.w,...GL.xs,...d.sg.xs],[[l.x+ox0],[l.x+(ox0+ox1)/2],[l.x+ox1]]);if(bx){l.x+=bx.off;guides.push({v:bx.g});}
      const by=best([S.doc.h/2,0,S.doc.h,...GL.ys,...d.sg.ys],[[l.y+oy0],[l.y+(oy0+oy1)/2],[l.y+oy1]]);if(by){l.y+=by.off;guides.push({h:by.g});}
      /* v102：間距：左右（上下）都有東西時，兩邊距離差不多就靠成一樣；並顯示到最近圖層的距離 */
      if(typeof spacingSnap==='function'&&d.sg.boxes){const r=spacingSnap({x0:l.x+ox0,x1:l.x+ox1,y0:l.y+oy0,y1:l.y+oy1},d.sg.boxes,th,!bx,!by);l.x+=r.dx;l.y+=r.dy;guides.push(...r.marks);}}
    if(d.others&&d.others.length&&!d.dup){const ddx=l.x-d.l0.x,ddy=l.y-d.l0.y;d.others.forEach(r=>{r.o.x=r.x+ddx;r.o.y=r.y+ddy;});}
    d.moved=true;dirty();refreshProps();return;}
  if(d.mode==='rotate'){const l=sel(),o=d.l0;let a=o.rot+Math.atan2(p.y-o.y,p.x-o.x)-d.a0;if(e.shiftKey)a=Math.round(a/(Math.PI/12))*(Math.PI/12);l.rot=a;d.moved=true;dirty();refreshProps();return;}
  if(d.mode==='resize'){const l=sel(),o=d.l0,{hx,hy}=d.h,lp=rot({x:p.x-o.x,y:p.y-o.y},-o.rot),ax=-hx*o.w/2,ay=-hy*o.h/2;
    const ctr=e.altKey;let nw=hx?Math.max(2,(ctr?2*lp.x:lp.x-ax)*hx):o.w,nh=hy?Math.max(2,(ctr?2*lp.y:lp.y-ay)*hy):o.h;
    if(l.type==='text'&&o.bw>0&&hx&&!hy){l.bw=Math.max(l.size,nw);measureText(l);nw=l.w;nh=l.h;const c=ctr?{x:0,y:0}:rot({x:ax+hx*nw/2,y:ay+hy*nh/2},o.rot);l.x=o.x+c.x;l.y=o.y+c.y;d.moved=true;dirty();refreshProps();return;}
    const prop=l.type==='text'||(hx&&hy&&(l.type==='image'?!e.shiftKey:e.shiftKey));
    if(prop){const s=hx&&hy?Math.max(nw/o.w,nh/o.h):hx?nw/o.w:nh/o.h;nw=o.w*s;nh=o.h*s;if(l.type==='text'){l.size=Math.max(4,o.size*s);measureText(l);nw=l.w;nh=l.h;}}
    if(l.type!=='text'){l.w=nw;l.h=nh;}
    const c=ctr?{x:0,y:0}:rot({x:ax+hx*nw/2,y:ay+hy*nh/2},o.rot);l.x=o.x+c.x;l.y=o.y+c.y;d.moved=true;dirty();refreshProps();return;}
  if(d.mode==='paint'){psFeel.move(d.st,e);return;}
  if(d.mode==='shape'&&d.l.kind==='line'){const l=d.l;let dx=p.x-d.p0.x,dy=p.y-d.p0.y,a=Math.atan2(dy,dx),len=Math.hypot(dx,dy);if(e.shiftKey){a=Math.round(a/(Math.PI/4))*Math.PI/4;}
    l.rot=a;l.w=Math.max(1,len);l.h=lineBoxH(l);l.x=d.p0.x+Math.cos(a)*len/2;l.y=d.p0.y+Math.sin(a)*len/2;dirty();return;}
  if(d.mode==='shape'){let w=p.x-d.p0.x,h=p.y-d.p0.y;if(e.shiftKey){const m=Math.max(Math.abs(w),Math.abs(h));w=Math.sign(w||1)*m;h=Math.sign(h||1)*m;}
    const l=d.l;if(e.altKey){l.w=Math.max(1,Math.abs(w)*2);l.h=Math.max(1,Math.abs(h)*2);l.x=d.p0.x;l.y=d.p0.y;}else{l.w=Math.max(1,Math.abs(w));l.h=Math.max(1,Math.abs(h));l.x=d.p0.x+w/2;l.y=d.p0.y+h/2;}dirty();return;}
  if(d.mode==='sel'){if(d.kind==='lasso')S.selA.pts.push(p);else{let w=p.x-d.p0.x,h=p.y-d.p0.y;if(e.shiftKey){const m=Math.max(Math.abs(w),Math.abs(h));w=Math.sign(w||1)*m;h=Math.sign(h||1)*m;}S.selA.x=Math.min(d.p0.x,d.p0.x+w);S.selA.y=Math.min(d.p0.y,d.p0.y+h);S.selA.w=Math.abs(w);S.selA.h=Math.abs(h);}dirtyView=true;return;}
  if(d.mode==='grad'){d.p1=p;dirtyView=true;return;}
  if(d.mode==='crop'){const x0=clamp(Math.min(d.p0.x,p.x),0,S.doc.w),y0=clamp(Math.min(d.p0.y,p.y),0,S.doc.h),x1=clamp(Math.max(d.p0.x,p.x),0,S.doc.w),y1=clamp(Math.max(d.p0.y,p.y),0,S.doc.h);
    S.crop={x:Math.round(x0),y:Math.round(y0),w:Math.round(x1-x0),h:Math.round(y1-y0)};dirtyView=true;return;}
});
function endDrag(){const d=drag;drag=null;guides=[];dirtyView=true;if(!d)return;
  if(d.mode==='pan'){setTool(S.tool);return;}
  if(d.mode==='paint'){psFeel.end(d.st);trimPix(d.st);S.lastPaint={l:d.st.l,key:d.st.key,q:d.st.pts[d.st.pts.length-1]};commit();return;}
  if(d.mode==='bsize'){setTool(S.tool);return;}
  if(d.mode==='shape'){const l=d.l;if(l.kind==='line'){if(l.w<4){l.w=Math.round(S.doc.w/4);l.rot=0;}}else if(l.w<4&&l.h<4){l.w=l.h=Math.round(S.doc.w/4);}setTool('move');commit();buildProps();return;}
  if(d.mode==='sel'){const a=S.selA;if(a&&(a.kind==='lasso'?a.pts.length<3:(a.w<2||a.h<2)))S.selA=null;
    if(d.comb){const base=d.comb.base,bc=base.getContext('2d');if(S.selA){bc.globalCompositeOperation={sub:'destination-out',int:'destination-in'}[d.comb.mode]||'source-over';bc.drawImage(selToCv(),0,0);}setMaskSel(base,S.selA?({sub:'已從選取範圍減掉這塊',int:'只留下重疊的地方'}[d.comb.mode]||'已加進選取範圍'):'');return;}
    buildProps();return;}
  if(d.mode==='grad'){if(Math.hypot(d.p1.x-d.p0.x,d.p1.y-d.p0.y)>2)applyGradient(d.p0,d.p1);return;}
  if(d.mode==='gmove'){if(d.moved){[d.g,...descOf(d.g)].forEach(k=>shiftAmask(k,d.last.x,d.last.y));commit();}return;}
  if(d.mode==='crop'){if(!S.crop||S.crop.w<4||S.crop.h<4)S.crop=null;$('#cropBar').style.display=S.crop?'':'none';return;}
  if(d.moved)commit();}
view.addEventListener('pointerup',endDrag);view.addEventListener('pointercancel',endDrag);
view.addEventListener('pointerleave',()=>{mouse=null;dirtyView=true;});

/* v38：在畫面上直接打字（像專業軟體一樣，游標就在圖上）。做法：在文字圖層上面疊一個透明的 textarea，
   字本身還是畫布畫的（看到的就是成品），textarea 只負責游標、選取和輸入法；字的顏色設成透明。 */
let inl=null;
function inlineEdit(l,selectAll,fresh){if(!l||l.type!=='text')return;inlineEnd();const ta=document.createElement('textarea');ta.id='inlText';ta.spellcheck=false;ta.value=l.text;
  ta.style.cssText='position:absolute;z-index:5;margin:0;padding:0;border:0;outline:1px dashed rgba(80,160,255,.9);outline-offset:2px;background:transparent;color:transparent;resize:none;overflow:hidden;white-space:pre;transform-origin:50% 50%;user-select:text;caret-color:'+(l.color&&l.color.toLowerCase()!=='#ffffff'?l.color:'#3b82f6');
  $('#stage').append(ta);inl={l,ta,orig:l.text,fresh:!!fresh};
  ta.oninput=()=>{l.text=ta.value;touch(l);const p=$('#pText');if(p&&p!==ta)p.value=ta.value;inlinePlace();};
  ta.onkeydown=e=>{if(!/^(Control|Alt|Shift|Meta)$/.test(e.key))e.stopPropagation();if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){e.preventDefault();inlineEnd(e.key==='Escape');}};
  ta.onkeyup=e=>{if(!/^(Control|Alt|Shift|Meta)$/.test(e.key))e.stopPropagation();};
  inlinePlace();const fo=()=>{ta.focus();if(selectAll)ta.select();else ta.setSelectionRange(ta.value.length,ta.value.length);};fo();setTimeout(()=>{if(inl&&inl.ta===ta&&document.activeElement!==ta)fo();},30);
  (function loop(){if(!inl||inl.ta!==ta)return;inlinePlace();requestAnimationFrame(loop);})();}
function inlinePlace(){if(!inl)return;const{l,ta}=inl;if(!S.layers.includes(l)){inlineEnd();return;}const z=S.zoom,r=$('#view').getBoundingClientRect(),st=$('#stage').getBoundingClientRect();
  const w=Math.max(l.w,l.size)*z+l.size*z*.6,h=l.h*z;const cx=r.left-st.left+S.panX+l.x*z,cy=r.top-st.top+S.panY+l.y*z;
  const left=l.align==='left'?cx-l.w*z/2:l.align==='right'?cx+l.w*z/2-w:cx-w/2;
  Object.assign(ta.style,{left:left+'px',top:(cy-h/2)+'px',width:w+'px',height:h+'px',font:`${l.italic?'italic ':''}${l.weight} ${l.size*z}px ${l.font}`,lineHeight:(l.size*l.lh*z)+'px',letterSpacing:((l.ls||0)*z)+'px',textAlign:l.align,transform:`rotate(${l.rot||0}rad)`,transformOrigin:`${cx-left}px ${h/2}px`});}
function inlineEnd(cancel){if(!inl)return;const{l,ta,orig,fresh}=inl;inl=null;ta.remove();
  /* v418：用文字工具點了一下但沒打字（按 Esc 或點畫面別處）＝當作沒加，不會留下一個「輸入文字」圖層 */
  if(fresh&&cancel===true&&l.text===orig&&S.layers.includes(l)){const p=hist[hi-1];if(hi===hist.length-1&&p&&!p.layers.some(x=>x.id===l.id)&&hist[hi].layers.some(x=>x.id===l.id)){hist.pop();hi--;S.layers.splice(S.layers.indexOf(l),1);cache.delete(l.id);S.sel=S.layers.some(x=>x.id===p.sel)?p.sel:null;S.multi=[];dirty();buildLayers();buildProps();scheduleSave();if(window.rabyHist)rabyHist.refresh();return;}}
  if(l.text!==orig){if(!l.text.trim()&&S.layers.includes(l)){S.layers.splice(S.layers.indexOf(l),1);if(S.sel===l.id)S.sel=null;}commit();buildLayers();buildProps();}dirty();}
window.addEventListener('pointerdown',e=>{if(inl&&e.target!==inl.ta&&!psRich.keep(e))inlineEnd(e.target===view);},true);
view.addEventListener('dblclick',e=>{const dp=toDoc(e),l0=hitLayer(dp),tl=textHit(dp),l=(l0&&l0.type==='text')?l0:(tl&&(!l0||S.sel===tl.id||idxOf(tl)>=idxOf(l0)))?tl:l0;if(l&&l.ph){select(l.id);$('#fImg').click();return;}if(l&&l.type==='text'){select(l.id);if(l.locked)return toast('這個文字圖層鎖住了，先解鎖才能改字');inlineEdit(l,true);}});
view.addEventListener('wheel',e=>{e.preventDefault();panT=performance.now();const k=e.deltaMode===1?16:e.deltaMode===2?400:1,dy=e.deltaY*k,dx=e.deltaX*k;
  if(e.ctrlKey||e.metaKey||e.altKey){const r=view.getBoundingClientRect();setZoom(S.zoom*Math.exp(-dy*.0015),e.clientX-r.left,e.clientY-r.top);}
  else if(e.shiftKey){S.panX-=dy||dx;dirtyView=true;}else{S.panX-=dx;S.panY-=dy;dirtyView=true;}},{passive:false});
view.addEventListener('contextmenu',e=>{if(e.altKey&&(S.tool==='brush'||S.tool==='eraser'))e.preventDefault();});
function applyCrop(){const c=S.crop;if(!c)return;S.layers.forEach(l=>{if(l.amask){const m=mk(c.w,c.h);m.getContext('2d').drawImage(l.amask,-c.x,-c.y);l.amask=m;}l.x-=c.x;l.y-=c.y;});S.doc.w=c.w;S.doc.h=c.h;S.crop=null;setTool('move');commit();buildProps();fit();}

/* ---------- 檔案 ---------- */
const urlCache=new WeakMap();
function bmpURL(cv){let u=urlCache.get(cv);if(!u){u=cv.toDataURL('image/png');urlCache.set(cv,u);}return u;}
function serialize(){return JSON.stringify({app:'raby-ps',v:1,doc:S.doc,sels:S.savedSels.map(x=>({name:x.name,src:bmpURL(x.cv)})),layers:S.layers.map(l=>{const o=cp(l);if(o.bmp){o.src=bmpURL(o.bmp);delete o.bmp;}if(o.mask){o.msrc=bmpURL(o.mask);}delete o.mask;if(o.amask){o.asrc=bmpURL(o.amask);}delete o.amask;if(o.sf)o.sf=o.sf.map(f=>{const g={...f};if(g.m){g.msrc=bmpURL(g.m);delete g.m;}return g;});return o;})});}
/* 專案檔的圖：可能是網址字串（下載的專案檔）或 Blob（v56 起的自動存檔） */
async function toCv(v){if(v instanceof Blob){let bm;try{bm=await createImageBitmap(v,{imageOrientation:'from-image'});}catch(e){bm=await createImageBitmap(v);}const c=mk(bm.width,bm.height);c.getContext('2d').drawImage(bm,0,0);bm.close&&bm.close();blobCache.set(c,v);return c;}
  const im=new Image();im.src=v;await im.decode();const c=mk(im.naturalWidth,im.naturalHeight);c.getContext('2d').drawImage(im,0,0);urlCache.set(c,v);return c;}
async function deserialize(txt){const d=typeof txt==='string'?JSON.parse(txt):txt;if(!d||d.app!=='raby-ps')throw new Error('不是 RiDEA PS 的專案檔');const layers=[];
  for(const o0 of d.layers){const o={...o0};if(o.msrc){o.mask=await toCv(o.msrc);delete o.msrc;}if(o.src){o.bmp=await toCv(o.src);delete o.src;}if(o.asrc){o.amask=await toCv(o.asrc);delete o.asrc;}if(o.sf){o.sf=o.sf.map(f=>({...f}));for(const f of o.sf)if(f.msrc){f.m=await toCv(f.msrc);delete f.msrc;}}o.f=Object.assign({sep:0,inv:0},o.f);layers.push(cp(o));}
  if(window.psTabs)psTabs.fresh(d.name,d);S.savedSels=[];for(const o of(d.sels||[])){try{S.savedSels.push({name:o.name,cv:await toCv(o.src)});}catch(e){}}
  S.doc=d.doc;S.layers=layers;S.sel=null;S.selA=null;uid=Math.max(uid-1,...layers.map(l=>l.id))+1;cache.clear();hist=[];hi=-1;commit();buildProps();fit();}
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
function saveProject(){download(new Blob([serialize()],{type:'application/json'}),`raby-ps-${stamp()}.json`);toast('專案已下載');}
/* v441 大圖全自動：太大的圖，畫布自動用縮小的尺寸（S.doc.ppi＝工作、S.doc.outPpi＝輸出），使用者看到、輸入、匯出的都是原尺寸。
   outK()＝匯出要放大幾倍（一般文件是 1）；dimOf()＝原尺寸。照片的 bmp 一直是原檔像素，字和形狀匯出時照原尺寸重畫。 */
function outK(){const d=S.doc,k=d.outPpi&&d.ppi?d.outPpi/d.ppi:1;return k>1.005?k:1;}
/* S.doc.oz＝使用者要的準確像素（倍率除不盡時用），畫布尺寸一變就不算數 */
function dimOf(){const k=outK(),z=S.doc.oz;if(k>1&&z&&z.sw===S.doc.w&&z.sh===S.doc.h)return[z.w,z.h];return[Math.round(S.doc.w*k),Math.round(S.doc.h*k)];}
const BIGL=window.rabyMob?4100:5000;
/* 原尺寸 w×h 要用多大的畫布來做：長邊 5000 以下照原尺寸；以上縮到 4000（超大的取四分之一，最多 8000）*/
function workOf(w,h){const L=Math.max(w,h);return L<=BIGL?1:Math.min(8000,Math.max(4000,L/4))/L;}
function lightDoc(w,h,ppi){const k=workOf(w,h),o=Math.max(1,ppi||300);if(k===1)return{w,h};const sw=Math.ceil(w*k-1e-6),sh=Math.ceil(h*k-1e-6);return{w:sw,h:sh,ppi:o*k,outPpi:o,oz:{w,h,sw,sh}};}
/* 放大 K 倍（以畫布為準）時的輸出像素 */
function outWH(K){const[w,h]=dimOf(),k=K/outK();return[Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];}
const lightMsg=()=>{const[w,h]=dimOf();return outK()>1?'大圖會自動用輕的畫面讓你操作，匯出時是原尺寸 '+w+'×'+h:'';};
/* 照原尺寸 × k 畫一張。太大（單邊 16000、1.6 億像素）回傳 null，請改用 PDF */
function outCanvas(k,white){const K=outK()*k,[W,H]=outWH(K);if(W>16000||H>16000||W*H>(window.rabyMob?rabyMob.out:1.6e8))return null;return psPrint.tile(K,0,0,W,H,white);}
async function exportOut(o){o=o||{};const type=o.type||'image/png',k=o.scale||1,cv=outCanvas(k,type==='image/jpeg');if(!cv)return null;let b=await new Promise(r=>cv.toBlob(r,type,o.quality||.92));const w=cv.width,h=cv.height;cv.width=cv.height=1;cache.clear();dirty();if(!b)return null;if(type==='image/jpeg'&&S.doc.outPpi)b=await psSetJpgDpi(b,Math.round(S.doc.outPpi*k));return{blob:b,w,h};}
function exportImage(){if(outK()>1&&!$('#eFmt').value.startsWith('pdf')){const fmt=$('#eFmt').value,k=parseFloat($('#eScale').value),nm=$('#eName').value||'raby-ps',q=$('#eQ').value/100;$('#dExp').close();toast('正在用原尺寸輸出…');
    return void setTimeout(async()=>{try{const r=await exportOut({type:fmt,scale:k,quality:q});if(r){download(r.blob,nm+'.'+({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'})[fmt]);toast('已匯出 '+r.w+'×'+r.h);return;}
      const p=await psPrint.exportPrint({ppi:S.doc.outPpi*k,format:'pdf',quality:q,name:nm});toast('這張太大，單張圖片裝不下，已改存成 PDF（'+p.w+'×'+p.h+'，一樣是原尺寸）');}catch(e){toast(e.message);}},60);}
  if($('#eFmt').value.startsWith('pdf')){const k=parseFloat($('#eScale').value);$('#dExp').close();return exportPdf({cmyk:$('#eFmt').value==='pdf-cmyk',scale:k,name:$('#eName').value}).catch(e=>toast(e.message));}const fmt=$('#eFmt').value,k=parseFloat($('#eScale').value),cv=mk(S.doc.w*k,S.doc.h*k);renderDoc(cv,k,fmt==='image/jpeg');
  cv.toBlob(b=>{if(!b)return toast('匯出失敗，圖片可能太大');download(b,($('#eName').value||'raby-ps')+'.'+({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'})[fmt]);},fmt,$('#eQ').value/100);$('#dExp').close();}
/* 自動存檔（IndexedDB） */
let db=null,saveT=0;
function openDB(){return new Promise(res=>{try{const r=indexedDB.open('raby-ps',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{db=r.result;res();};r.onerror=()=>res();}catch(e){res();}});}
/* v56：自動存檔改存 Blob（瀏覽器在背景壓縮 PNG，只壓有改過的圖層）。以前每次都在畫面執行緒把整張轉成文字，8000 像素的圖每存一次畫面會停 3 秒 */
const blobCache=new WeakMap();
/* v427：自動存檔要把每一層壓成 PNG，2400 萬像素要好幾秒；Safari 的 toBlob 會把畫面整個停住。大圖改在背景（Worker）壓，不能用就照原本的方式。 */
const pngJob=(function(){let w=null,bad=false,n=0;const wait=new Map();
  const code='onmessage=async e=>{const{id,bm}=e.data;try{const c=new OffscreenCanvas(bm.width,bm.height);c.getContext("2d").drawImage(bm,0,0);bm.close();const blob=await c.convertToBlob({type:"image/png"});postMessage({id,blob})}catch(x){postMessage({id,err:String(x)})}}';
  const fail=()=>{bad=true;for(const q of wait.values())q(null);wait.clear();};
  return async cv=>{if(bad||!window.OffscreenCanvas||!window.Worker||cv.width*cv.height<1.5e6)return null;try{if(!w){w=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));w.onmessage=e=>{const d=e.data,q=wait.get(d.id);wait.delete(d.id);if(d.err)bad=true;if(q)q(d.blob&&d.blob.type==='image/png'?d.blob:null);};w.onerror=fail;}
    const bm=await createImageBitmap(cv);return await new Promise(res=>{const id=++n;wait.set(id,res);w.postMessage({id,bm},[bm]);});}catch(e){fail();return null;}};})();
const cvBlob=async cv=>{const b=blobCache.get(cv);if(b)return b;let o=await pngJob(cv);if(!o)o=await new Promise(res=>cv.toBlob(res,'image/png'));if(o)blobCache.set(cv,o);return o;};
async function serializeAuto(){const doc={...S.doc},sels=S.savedSels.map(x=>({name:x.name,cv:x.cv})),ls=S.layers.map(cp);
  const out={app:'raby-ps',v:2,doc,sels:[],layers:[]};for(const x of sels)out.sels.push({name:x.name,src:await cvBlob(x.cv)});
  for(const l of ls){const o={...l};if(o.bmp){o.src=await cvBlob(o.bmp);delete o.bmp;}if(o.mask)o.msrc=await cvBlob(o.mask);delete o.mask;if(o.amask)o.asrc=await cvBlob(o.amask);delete o.amask;
    if(o.sf){const sf=[];for(const f of o.sf){const g={...f};if(g.m){g.msrc=await cvBlob(g.m);delete g.m;}sf.push(g);}o.sf=sf;}out.layers.push(o);}return out;}
let saving=false;
function scheduleSave(){if(!db)return;clearTimeout(saveT);saveT=setTimeout(async()=>{if(drag||saving)return scheduleSave();saving=true;try{const v=await serializeAuto();if(window.psTabs)await psTabs.store(v);else db.transaction('kv','readwrite').objectStore('kv').put(v,'auto');}catch(e){}finally{saving=false;}},2500);}
function loadAuto(){return new Promise(res=>{if(!db)return res(null);try{const r=db.transaction('kv').objectStore('kv').get('auto');r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null);}catch(e){res(null);}});}


/* AI 連線在 shared/ai-connect.js */

/* ---------- 範本、AI 設計、起始畫面 ---------- */
const hexOk=(v,d)=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:d;
const pct=(v,b)=>(+v||0)/100*b;
const SPEC_FONT={serif:1,kai:2,georgia:6,impact:5,black:4};
/* 把範本／AI 的描述變成圖層（不動目前文件），縮圖和套用共用 */
function specBuild(sp,W,H){const doc={w:W,h:H,bg:hexOk(sp.bg,'#ffffff'),bgOn:true},out=[];
  if(sp.bg2){const cv=mk(W,H),c=cv.getContext('2d'),g=c.createLinearGradient(0,0,sp.bgDir==='x'?W:0,sp.bgDir==='x'?0:H);g.addColorStop(0,doc.bg);g.addColorStop(1,hexOk(sp.bg2,'#ffffff'));c.fillStyle=g;c.fillRect(0,0,W,H);out.push(newLayer('image',{bmp:cv,w:W,h:H,x:W/2,y:H/2,name:'背景（已鎖定，點鎖可解開）',locked:true}));}
  for(const o of(Array.isArray(sp.layers)?sp.layers:[]).slice(0,40)){if(!o||typeof o!=='object')continue;const x=pct(o.x==null?50:o.x,W),y=pct(o.y==null?50:o.y,H);let l;
    if(o.type==='text'){const al=['left','center','right'].includes(o.align)?o.align:(o.ax==='l'?'left':o.ax==='r'?'right':'center');
      l=newLayer('text',{text:String(o.text||'文字').slice(0,300),font:FONTS[SPEC_FONT[o.font]||0][1],size:Math.max(6,pct(o.size||6,W)),weight:+o.weight>=800?'900':+o.weight===300?'300':(+o.weight>=600||o.weight==null)?'700':'400',italic:!!o.italic,color:hexOk(o.color,'#111111'),stroke:hexOk(o.stroke,'#ffffff'),strokeW:Math.max(0,pct(o.strokeW||0,W)),align:al,lh:clamp(+o.lh||1.25,.8,3),ls:pct(o.ls||0,W),x,y});
      measureText(l);if(o.ax==='l')l.x=x+l.w/2;else if(o.ax==='r')l.x=x-l.w/2;if(o.name)l.name=o.name;
      {const m=W*.05,av=al==='left'?W-m-(l.x-l.w/2):al==='right'?(l.x+l.w/2)-m:2*Math.min(l.x-m,W-m-l.x);l.fitW=Math.max(l.w,Math.min(av,l.w*1.6));l.fitSize=l.size;l._fs=l.size;}}
    else if(o.type==='rect'||o.type==='ellipse'||o.type==='photo'){const hollow=!!o.hollow;l=newLayer('shape',{kind:o.type==='ellipse'||o.round?'ellipse':'rect',fill:hexOk(o.fill,o.type==='photo'?'#d5d6dc':'#ff4d8d'),fillOn:!hollow,stroke:hexOk(o.stroke,'#000000'),strokeW:Math.max(hollow?1:0,pct(o.strokeW||0,W)),radius:pct(o.radius||0,W),x,y,w:Math.max(1,pct(o.w||20,W)),h:Math.max(1,pct(o.h||20,H))});if(o.type==='photo'){l.ph=true;l.name='照片位置（點這層再匯入照片）';}else if(o.name)l.name=o.name;}
    else continue;
    l.rot=(+o.rot||0)*Math.PI/180;l.opacity=clamp(o.opacity==null?1:+o.opacity,0,1);if(o.shadow){l.sh.on=true;if(o.shadow==='soft'){l.sh.alpha=.18;l.sh.blur=pct(4,W);l.sh.y=pct(1.2,W);}}out.push(l);}
  for(const l of out)if(!l.name)l.name=l.type==='text'?l.text.replace(/\s+/g,' ').trim().slice(0,20):l.type==='shape'?(l.fillOn?(l.kind==='ellipse'?'圓形':'色塊'):'外框線')+' '+l.id:'圖片 '+l.id;
  return{doc,layers:out};}
function applySpec(sp,keep){const W=keep?S.doc.w:clamp(Math.round(+sp.w||1080),100,8000),H=keep?S.doc.h:clamp(Math.round(+sp.h||1080),100,8000);
  S.doc={w:W,h:H,bg:'#ffffff',bgOn:true};S.layers=[];S.sel=null;S.selA=null;S.crop=null;cache.clear();
  const r=specBuild(sp,W,H);S.doc=r.doc;r.layers.forEach(l=>addLayer(l));S._lbl=keep?'套用範本':'AI 設計';
  S.sel=null;S.noWelcome=true;setTool('move');commit();buildProps();fit();}
/* 範本縮圖：暫時換掉文件畫一張小圖，再換回來 */
function specThumb(sp,W,H,px){const d0=S.doc,L0=S.layers;const r=specBuild(sp,W,H);const k=px/Math.max(W,H),cv=mk(Math.round(W*k),Math.round(H*k));
  try{S.doc=r.doc;S.layers=r.layers;renderDoc(cv,k,true);}finally{S.doc=d0;S.layers=L0;r.layers.forEach(l=>cache.delete(l.id));}return cv;}
/* 範本（v29 重做，學高質感電商／雜誌版面的排法：大量留白、細線、襯線數字、英文小標加字距、一個主色＋一個點綴色）。
   x、y 是中心（%）；文字加 ax:'l' 時 x 是左邊緣；ls 字距（畫布寬 %）；hollow 只畫外框。 */
const TPL=[
 ['質感特賣','#7a0f1d','#f3d9a4',{bg:'#86121f',bg2:'#4a0712',layers:[
   {type:'rect',w:90,h:90,hollow:true,stroke:'#d9b878',strokeW:.18},
   {type:'text',text:'YEAR-END SALE',y:15,size:2.6,font:'georgia',color:'#e6c88f',weight:400,ls:.9},
   {type:'text',text:'年終限時特賣',y:25,size:7,color:'#ffffff',weight:900,ls:.4},
   {type:'text',text:'50',x:42,y:55,size:34,font:'georgia',color:'#f3d9a4',weight:400},
   {type:'text',text:'%',x:72,y:48,size:10,font:'georgia',color:'#f3d9a4',weight:400},
   {type:'text',text:'OFF',x:72,y:61,size:5,font:'georgia',color:'#f3d9a4',weight:400,ls:.5},
   {type:'rect',y:77,w:46,h:.18,fill:'#d9b878'},
   {type:'text',text:'12.01 — 12.31　全館指定商品',y:83,size:2.8,color:'#f3e4c6',weight:400,ls:.3}]}],
 ['新品上市','#efe9e1','#2b2622',{bg:'#efe9e1',layers:[
   {type:'text',text:'RABY  STUDIO',y:6,size:2,color:'#2b2622',weight:700,ls:.8},
   {type:'photo',y:42,w:80,h:62,fill:'#d8cfc3'},
   {type:'text',text:'New Arrival',y:80,size:7.5,font:'georgia',italic:true,color:'#2b2622',weight:400},
   {type:'text',text:'2026 春夏新品　正式上市',y:88,size:3.4,color:'#2b2622',weight:700,ls:.4},
   {type:'text',text:'LIMITED COLLECTION · NO.01',y:94,size:1.9,color:'#8a7f74',weight:400,ls:.5}]}],
 ['折扣吊牌','#b3202a','#f4ece0',{bg:'#bb2430',bg2:'#8f1620',layers:[
   {type:'rect',x:50,y:16,w:.35,h:16,fill:'#f4ece0'},
   {type:'rect',y:56,w:46,h:62,fill:'#f4ece0',radius:3,shadow:'soft'},
   {type:'ellipse',y:30.5,w:4,h:4,fill:'#9c1a25'},
   {type:'text',text:'SALE',y:40,size:9,font:'georgia',color:'#b3202a',weight:700,ls:.6},
   {type:'text',text:'夏季特賣・全館',y:48,size:2.8,color:'#5a1a1a',weight:700,ls:.3},
   {type:'text',text:'49',x:45,y:62,size:19,font:'georgia',color:'#b3202a',weight:400},
   {type:'text',text:'折\n起',x:62,y:64,size:3.6,color:'#b3202a',weight:900,lh:1.1},
   {type:'rect',y:75,w:28,h:.18,fill:'#b3202a',opacity:.5},
   {type:'text',text:'06.01 — 06.30',y:80,size:2.4,font:'georgia',color:'#7a4a3a',weight:400,ls:.3},
   {type:'text',text:'官網・門市同步',y:93,size:2.6,color:'#f4ece0',weight:400,ls:.6}]}],
 ['簡約引言','#f2f0ec','#1f1f1f',{bg:'#f2f0ec',layers:[
   {type:'text',text:'VOL.01',x:8,y:8,ax:'l',size:2,font:'georgia',color:'#1f1f1f',weight:400,ls:.3},
   {type:'text',text:'2026',x:92,y:8,ax:'r',size:2,font:'georgia',color:'#1f1f1f',weight:400,ls:.3},
   {type:'ellipse',y:47,w:58,h:58,hollow:true,stroke:'#1f1f1f',strokeW:.15},
   {type:'ellipse',x:71,y:25,w:6,h:6,fill:'#c8372d'},
   {type:'text',text:'把\n喜\n歡\n的\n事',x:56,y:47,size:5.2,font:'serif',color:'#1f1f1f',weight:700,lh:1.3},
   {type:'text',text:'做\n到\n最\n好',x:44,y:51,size:5.2,font:'serif',color:'#1f1f1f',weight:700,lh:1.3},
   {type:'rect',y:84,w:8,h:.15,fill:'#1f1f1f'},
   {type:'text',text:'你的品牌名稱',y:89,size:2.4,color:'#555555',weight:400,ls:.5},
   {type:'text',text:'make it good, every day.',y:94,size:2.2,font:'georgia',italic:true,color:'#8a8a8a',weight:400}]}],
 ['左文右圖','#f7f3ec','#231d17',{bg:'#f7f3ec',layers:[
   {type:'photo',x:70,y:50,w:60,h:100,fill:'#d9cdbd'},
   {type:'text',text:'NEW SEASON',x:7,y:18,ax:'l',size:2.2,color:'#b07a4a',weight:700,ls:.6},
   {type:'text',text:'夏日\n新色',x:7,y:36,ax:'l',size:11,color:'#231d17',weight:900,lh:1.12},
   {type:'rect',x:12,y:55,w:10,h:.3,fill:'#b07a4a'},
   {type:'text',text:'清爽上市\n全系列 8 折',x:7,y:63,ax:'l',size:3,color:'#5a4f45',weight:400,lh:1.6},
   {type:'rect',x:19,y:81,w:24,h:7,fill:'#231d17',radius:3.5},
   {type:'text',text:'立即選購　→',x:19,y:81,size:2.4,color:'#ffffff',weight:700,ls:.2}]}],
 ['公告通知','#13213c','#c9a96e',{bg:'#15243f',bg2:'#0b1526',layers:[
   {type:'rect',w:88,h:88,hollow:true,stroke:'#c9a96e',strokeW:.15},
   {type:'text',text:'NOTICE',y:17,size:3,font:'georgia',color:'#c9a96e',weight:400,ls:1},
   {type:'text',text:'春節出貨\n時間調整',y:36,size:8.5,color:'#ffffff',weight:700,lh:1.3,ls:.3},
   {type:'rect',y:53,w:10,h:.25,fill:'#c9a96e'},
   {type:'text',text:'1/25（六）— 2/2（日）暫停出貨\n2/3（一）起依訂單順序寄出',y:65,size:2.9,color:'#d8dbe3',weight:400,lh:1.8},
   {type:'text',text:'感謝您的耐心與支持',y:84,size:2.4,color:'#c9a96e',weight:400,ls:.5}]}],
 ['會員好禮','#f4dfd6','#c4473a',{bg:'#f6e3da',layers:[
   {type:'text',text:'MEMBERSHIP GIFT',y:17,size:2.3,color:'#9b4a3e',weight:700,ls:.7},
   {type:'text',text:'加入會員　立即領',y:26,size:6,color:'#3a2522',weight:900,ls:.2},
   {type:'rect',y:53,w:74,h:36,fill:'#ffffff',radius:2.5,shadow:'soft'},
   {type:'ellipse',x:13,y:53,w:6,h:6,fill:'#f6e3da'},{type:'ellipse',x:87,y:53,w:6,h:6,fill:'#f6e3da'},
   {type:'rect',x:66,y:53,w:.2,h:26,fill:'#c4473a',opacity:.35},
   {type:'text',text:'$200',x:39,y:50,size:13,font:'georgia',color:'#c4473a',weight:700},
   {type:'text',text:'新會員購物金',x:39,y:62,size:2.6,color:'#7a4a40',weight:400,ls:.3},
   {type:'text',text:'立即\n領取',x:77,y:53,size:3.6,color:'#c4473a',weight:900,lh:1.3},
   {type:'text',text:'活動至 12/31 止，每人限領一次',y:82,size:2.3,color:'#8a5a50',weight:400,ls:.2}]}],
 ['黑金典藏','#121212','#c9a96e',{bg:'#161514',bg2:'#0c0c0c',layers:[
   {type:'ellipse',y:41,w:62,h:62,hollow:true,stroke:'#c9a96e',strokeW:.15},
   {type:'photo',y:41,w:54,h:54,radius:27,fill:'#2e2a25'},
   {type:'text',text:'LIMITED EDITION',y:79,size:2.2,color:'#c9a96e',weight:400,ls:.8},
   {type:'text',text:'限量典藏系列',y:86,size:5.6,font:'serif',color:'#f1e6d0',weight:700,ls:.4},
   {type:'text',text:'NT$ 2,680',y:93,size:2.8,font:'georgia',color:'#c9a96e',weight:400,ls:.3}]}],
 ['最後一天','#ff5a1f','#ffffff',{bg:'#ff5a1f',layers:[
   {type:'text',text:'Last Day',y:16,size:6,font:'georgia',italic:true,color:'#ffffff',weight:400},
   {type:'text',text:'最後一天',y:35,size:15,color:'#ffffff',weight:900,ls:.3},
   {type:'text',text:'倒數 24 小時\n錯過再等一年',x:8,y:62,ax:'l',size:3.6,color:'#ffffff',weight:700,lh:1.5},
   {type:'ellipse',x:75,y:62,w:26,h:26,fill:'#1d1d1d'},
   {type:'text',text:'全館\n85折',x:75,y:62,size:4,color:'#ffffff',weight:900,lh:1.25},
   {type:'rect',y:94,w:100,h:12,fill:'#1d1d1d'},
   {type:'text',text:'SALE　·　SALE　·　SALE　·　SALE',y:93.5,size:2.6,font:'georgia',color:'#ffffff',weight:700,ls:.5}]}],
 ['雜誌封面','#d9d4cc','#ffffff',{bg:'#cfc8bd',layers:[
   {type:'photo',y:50,w:100,h:100,fill:'#a99d8c'},
   {type:'text',text:'RABY',y:17,size:22,font:'georgia',color:'#ffffff',weight:400,ls:1.5},
   {type:'text',text:'2026 / VOL.12',x:7,y:4,ax:'l',size:1.9,color:'#ffffff',weight:700,ls:.4},
   {type:'text',text:'秋冬穿搭\n必備單品',x:7,y:78,ax:'l',size:7,color:'#ffffff',weight:900,lh:1.2},
   {type:'text',text:'特別企劃 — 10 款質感外套',x:7,y:92,ax:'l',size:2.5,color:'#ffffff',weight:400,ls:.3}]}],
 ['活動資訊','#ece6dc','#1f3a2e',{bg:'#ece6dc',layers:[
   {type:'text',text:'EVENT',y:12,size:2.4,color:'#1f3a2e',weight:700,ls:1},
   {type:'text',text:'12.24',y:27,size:16,font:'georgia',color:'#1f3a2e',weight:400},
   {type:'text',text:'聖誕手作市集',y:43,size:6.5,color:'#1f3a2e',weight:900,ls:.3},
   {type:'rect',y:51,w:64,h:.15,fill:'#1f3a2e'},
   {type:'text',text:'時間｜14:00 – 20:00\n地點｜台中草悟道\n入場｜免費，請事先報名',x:18,y:63,ax:'l',size:3,color:'#3f4a44',weight:400,lh:1.9},
   {type:'rect',y:84,w:30,h:7,fill:'#1f3a2e',radius:3.5},
   {type:'text',text:'立即報名',y:84,size:2.6,color:'#ffffff',weight:700,ls:.4}]}],
 ['柔光美妝','#f9dfe4','#b4485f',{bg:'#f8dce2',bg2:'#fdf2ec',layers:[
   {type:'ellipse',x:78,y:18,w:30,h:30,fill:'#ffffff',opacity:.45},
   {type:'photo',y:42,w:58,h:58,radius:29,fill:'#efc9cf'},
   {type:'text',text:'Glow Up',y:79,size:8.5,font:'georgia',italic:true,color:'#b4485f',weight:400},
   {type:'text',text:'保養品　第二件 6 折',y:88,size:3.6,color:'#5b2b35',weight:700,ls:.3},
   {type:'text',text:'2026 SPRING BEAUTY',y:94,size:1.9,color:'#b4485f',weight:400,ls:.6}]}]];
const DESIGN_SYS='你是平面設計師。依使用者需求設計一張廣告圖，只輸出一個 JSON 物件，不要任何其他文字。格式：{"bg":"#RRGGBB","bg2":"#RRGGBB","layers":[...]}，bg2 可省略，有的話背景是由上到下的漸層。layers 由下層到上層，最多 12 個。所有元素的 x、y 是中心點，單位是畫布寬、高的百分比（0 到 100）；w 是畫布寬的百分比，h 是畫布高的百分比。元素種類：{"type":"rect" 或 "ellipse","x":,"y":,"w":,"h":,"fill":"#RRGGBB","radius":寬度百分比,"opacity":0到1,"rot":角度}；{"type":"photo","x":,"y":,"w":,"h":,"radius":} 代表留給使用者放商品照的位置，需要照片時才用；{"type":"text","text":"文字，可用\\n換行","x":,"y":,"size":字高佔畫布寬度的百分比（標題 8 到 14，內文 3 到 5）,"color":"#RRGGBB","weight":400 或 700 或 900,"align":"center"}。規則：文案用繁體中文，簡短有力；每一行的「字數 × size」不可超過 86，超過就換行或縮小；文字中心要離邊緣至少 8；文字和它下面的底色對比要明顯；主標題最大、只放一個重點；顏色一律用 #RRGGBB。';
/* v461：AI 當面動手做（shared/ai-live.js）。bg、add 是只給 AI 用的兩個指令，版面寫法跟範本一樣 */
const AI_TOOL={get cmds(){return CMDS;},name:c=>({bg:'鋪背景',add:'加一個元素',art:'畫插圖'})[c]||(CMDS[c]&&CMDS[c].label)||'',extraIds:['bg','add'],
  core:['layer.set','layer.order','layer.align','layer.delete','layer.duplicate','layer.style','layer.blend','text.set','shape.add','shape.set','adjustLayer.add','canvas.background','image.removeBackground'],
  sys:'你是資深平面設計師，坐在使用者旁邊，直接操作修圖軟體做給他看。從背景開始，再放大色塊、照片位置、主標題、副標、小字、點綴，一步一個元素，由下層做到上層。座標 x、y 是中心點，單位是畫布寬、高的百分比；大小是百分比；顏色用 #RRGGBB。圖層清單裡 order 越大越上層。只是要改東西時，只動他說的那幾層，其他不要碰；他沒指定是哪一層就依描述判斷（「標題」是字最大的文字）。設計規則：文案簡短有力；主標題最大、只有一個重點；每一行「字數 × size」不超過 86，超過就換行或縮小；文字中心離邊緣至少 8，不要疊在一起；字和底色對比要明顯；字要嘛整個在照片框裡、要嘛整個在外面，不要壓在框的邊上；不要放沒有用途的色塊；留白要夠，配色用一個主色加一個點綴色；新設計用 8 到 14 步。',
  extra:['bg：鋪滿背景。參數：color, color2（可省略，有的話由上到下漸層）','add：加一個元素。參數：type（rect、ellipse、text、photo＝留給使用者放照片的位置）, name（圖層名稱）, x, y, w（畫布寬的%）, h（畫布高的%）, fill, radius（寬的%）, opacity（0到1）, rot（度）, hollow（true＝只有外框）, stroke, strokeW（寬的%）, shadow（soft＝柔和陰影）；text 另有 text（\\n 換行）, size（字高佔畫布寬的%：標題 8 到 14、內文 3 到 5）, color, weight（400、700、900）, align, ax（l＝x 是左邊緣、r＝右邊緣）, font（'+Object.keys(SPEC_FONT).join('、')+'）, ls（字距，寬的%）, lh（行距倍數）'],
  exec(c,a){S.aiHold=true;S.noWelcome=true;let r;try{if(c==='bg'){const b=specBuild({bg:a.color,bg2:a.color2},S.doc.w,S.doc.h);S.doc.bg=b.doc.bg;S.doc.bgOn=true;S.layers=S.layers.filter(l=>!l.aiBg);if(b.layers[0]){b.layers[0].aiBg=1;addLayer(b.layers[0],0);}}
      else if(c==='add'){if(a.type==='text'&&(a.text==null||!String(a.text).trim()))throw new Error('text 沒有寫要放什麼字');const b=specBuild({layers:[a]},S.doc.w,S.doc.h).layers;if(!b.length)throw new Error('type 只能用 rect、ellipse、text、photo');b.forEach(l=>{/* 照片框、大色塊永遠放在字下面，不會把先寫好的字蓋住 */const i=l.ph||(l.type==='shape'&&l.fillOn&&l.w*l.h>.12*S.doc.w*S.doc.h)?S.layers.findIndex(x=>x.type==='text'):-1;addLayer(l,i<0?undefined:i);});}
      else if(c==='art'){const A=rabyLayout.ART[a.art],W=S.doc.w,H=S.doc.h,w=pct(a.w,W),h=pct(a.h,H);psVecArt(a.d?[['p','m',a.d]]:A[1],{x:pct(a.x,W)-w/2,y:pct(a.y,H)-h/2,w,h},a.colors,a.name||'插圖');}
      else r=runCmd(c,a);}catch(e){S.aiHold=false;throw e;}
    if(r&&typeof r.then==='function')return r.finally(()=>{S.aiHold=false;});S.aiHold=false;return r;},
  ids:()=>S.layers.map(l=>l.id),summary:()=>docSummary(),
  box(id){const l=S.layers.find(x=>x.id===id),r=view.getBoundingClientRect();return l&&{x:r.left+S.panX+(l.x-l.w/2)*S.zoom,y:r.top+S.panY+(l.y-l.h/2)*S.zoom,w:l.w*S.zoom,h:l.h*S.zoom};},
  op(id,v){const l=S.layers.find(x=>x.id===id);if(!l)return 0;if(v!=null){l.opacity=v;dirty();}return l.opacity;},
  shot(){const k=Math.min(1,1000/Math.max(S.doc.w,S.doc.h)),w=Math.max(1,Math.round(S.doc.w*k)),h=Math.max(1,Math.round(S.doc.h*k)),a=mk(w,h),b=mk(w,h),c=b.getContext('2d');renderDoc(a,k,false);c.fillStyle='#fff';c.fillRect(0,0,w,h);c.drawImage(a,0,0);return b;},
  texts:()=>S.layers.filter(l=>l.type==='text'&&l.visible!==false&&l.opacity>.2).map(l=>{const W=S.doc.w,H=S.doc.h,c=parseInt(hexOk(l.color,'#000000').slice(1),16);return{id:l.id,name:l.name,text:l.text,x:(l.x-l.w/2)/W,y:(l.y-l.h/2)/H,w:l.w/W,h:l.h/H,size:l.size/W,rgb:[c>>16,c>>8&255,c&255],outline:l.strokeW>0||!!(l.sh&&l.sh.on)};}),
  frames:()=>S.layers.filter(l=>l.visible!==false&&(l.ph||(l.type==='shape'&&l.kind==='rect'&&l.fillOn&&l.opacity>.5&&!l.rot&&l.w*l.h>.02*S.doc.w*S.doc.h&&l.w*l.h<.8*S.doc.w*S.doc.h))).map(l=>({id:l.id,s:!l.ph,x:(l.x-l.w/2)/S.doc.w,y:(l.y-l.h/2)/S.doc.h,w:l.w/S.doc.w,h:l.h/S.doc.h})),
  tidy(w){const W=S.doc.w,H=S.doc.h;for(const p of w){const l=S.layers.find(x=>x.id===p.id);if(!l||l.type!=='text')continue;
      if(p.k==='over'){/* 疊在一起的那幾行（和它們下面同一欄的字）由上到下重新排開，放不下就一起縮小 */const o=S.layers.find(x=>x.id===p.b);if(!o)continue;const x0=Math.min(l.x-l.w/2,o.x-o.w/2),x1=Math.max(l.x+l.w/2,o.x+o.w/2),top=Math.min(l.y-l.h/2,o.y-o.h/2),g=.014*H,
          C=S.layers.filter(t=>t.type==='text'&&t.visible!==false&&t.x+t.w/2>x0&&t.x-t.w/2<x1&&t.y-t.h/2>=top-1).sort((a,b)=>Math.abs(a.y-b.y)<.01*H?b.size-a.size:a.y-b.y),sum=C.reduce((n,t)=>n+t.h,0)+g*(C.length-1),k=Math.min(1,(.96*H-top)/sum);let y=top;
        for(const t of C){if(k<1){t.size*=k;t.ls*=k;measureText(t);t.fitW=t.w;t.fitSize=t.size;t._fs=t.size;}t.y=Math.max(t.y,y+t.h/2);y=t.y+t.h/2+g*Math.min(1,k);}const ov=y-g*Math.min(1,k)-.965*H;if(ov>0){let b=.965*H;for(let i=C.length-1;i>=0;i--){const t=C[i];if(t.y+t.h/2>b)t.y=b-t.h/2;b=t.y-t.h/2-g*k;}}continue;}
      if(p.k==='edge'&&p.f.s){const f=p.f,k=Math.min(1,f.w*.86*W/l.w,f.h*.8*H/l.h);if(k<.35)continue;l.size*=k;l.ls*=k;measureText(l);const hx=l.w/2/W+f.w*.05,hy=l.h/2/H+f.h*.05;l.x=clamp(l.x/W,f.x+hx,Math.max(f.x+hx,f.x+f.w-hx))*W;l.y=clamp(l.y/H,f.y+hy,Math.max(f.y+hy,f.y+f.h-hy))*H;l.fitW=l.w;l.fitSize=l.size;l._fs=l.size;}
      else if(p.k==='edge'){const f=p.f,L=Math.max(0,f.x),R=Math.max(0,1-f.x-f.w),T=Math.max(0,f.y),B=Math.max(0,1-f.y-f.h);
        if(Math.max(L,R)>=.28&&f.h>.55){const left=L>=R,m=.05,x0=left?m:f.x+f.w+.04,x1=left?f.x-.04:1-m,k=Math.min(1,(x1-x0)*W/l.w);if(k<1){l.size*=k;l.ls*=k;measureText(l);}l.x=(x0+x1)/2*W;}
        else{const up=l.y/H<f.y+f.h/2,sp=up?T:B,h=l.h/H;if(sp>h+.02)l.y=(up?f.y-.02-h/2:f.y+f.h+.02+h/2)*H;}
        l.fitW=Math.max(l.w,l.fitW||0);l.fitSize=l.size;l._fs=l.size;}
      else if(p.k==='dim')l.color=p.bg>.3?'#1d1a18':'#ffffff';}},
  /* v463：從頭設計時 AI 只出文案和挑選，版面由 shared/ai-layout.js 排 */
  brief:{sys:()=>rabyLayout.sys,ask:q=>rabyLayout.ask(q),plan(t,q){const b=rabyLayout.parse(t);if(!b)return null;const d=rabyLayout.vary(rabyLayout.clean(b,q)),c=mk(1,1).getContext('2d');
    return{extra:d.extra,steps:rabyLayout.compose(d,S.doc.w,S.doc.h,(x,f)=>{c.font=fontStr({italic:false,weight:f.weight>=800?'900':f.weight>=600?'700':'400',size:f.size,font:FONTS[SPEC_FONT[f.font]||0][1]});return c.measureText(x).width;})};}},
  /* 從頭設計時附一個我們自己的範本當底，留白和大小比例會好很多。只給一個：給兩個的話比較弱的模型會混在一起 */
  fresh(q){const K={美妝:11,保養:11,雜誌:9,封面:9,公告:5,通知:5,會員:6,金:7,精品:7,最後:8,倒數:8,活動:10,課程:10,展:10,新品:1,上市:1,折:2,特賣:0,週年:0,引言:3,語錄:3},i=Object.keys(K).filter(k=>q.includes(k)).map(k=>K[k]),num=/[0-9０-９]/.test(q),k0=i.length?i[0]:[4,1,10][q.length%3],p=[!num&&[0,2,6,8].includes(k0)?7:k0],/* 沒給折扣就不要用折扣版面；範本裡的假日期、假數字先換掉，不然 AI 會照抄 */fake=x=>JSON.stringify({...x,layers:x.layers.map(l=>l.text&&/\d/.test(l.text)&&!(num&&+l.size>12)?{...l,text:'活動說明'}:l)});return'\n專業版面（拿它當底：元素的位置、大小、字距、字型直接沿用，文案和配色換成這次的，用不到的元素拿掉，需要的再加，它沒有照片位置就不要放照片；裡面的日期、數字、品牌名是假的，不可以留下來；寫法跟 add 一樣）：\n'+p.map(k=>fake(TPL[k][3])).join('\n')+'\n';},
  refresh(){dirty();buildLayers();buildProps();showWelcome();},commit(n){S.aiHold=false;S.noWelcome=true;S._lbl=n;commit();buildProps();},doc:()=>{const c=CMDS['document.list'];return c?(c.run({}).result.find(x=>x.current)||{}).id:0;}};
async function aiDesign(prompt,W,H){if(!aiReady())throw aiNeed();const had=S.layers.length;S.doc={w:W,h:H,bg:'#ffffff',bgOn:true};S.layers=[];S.sel=null;S.selA=null;S.crop=null;S.noWelcome=true;setTool('move');AI_TOOL.refresh();fit();
  const back=()=>{if(!S.layers.length&&S.doc.bg==='#ffffff'){S.noWelcome=!!had;restore(hi);fit();}};let r;try{r=await rabyLive.run(AI_TOOL,prompt,{fresh:true,retry:()=>aiDesign(prompt,W,H).catch(e=>{if(!e.quiet)toast(e.message);})});}catch(e){back();throw e;}if(!r.ok)back();return r;}
function aiTextRow(P,l){const b=el('div','btns');[['更吸睛','更吸睛、更有記憶點的廣告標語'],['更短','更精簡，字數減少一半左右'],['更口語','更口語、像朋友推薦']].forEach(([n,st])=>{const bt=uiBtn(n,()=>aiRun(bt,async()=>{const out=(await callLLM('你是廣告文案寫手。把使用者給的文字改寫成指定風格，用繁體中文，只輸出改寫後的文字本身，不要引號和說明，行數和原文差不多。',`風格：${st}\n原文：\n${l.text}`,600)).trim();if(!out)throw new Error('沒有收到文字');const t=S.layers.find(x=>x.id===l.id);if(!t)return;t.text=out.slice(0,300);measureText(t);commit();buildProps();}));b.append(bt);});P.append(uiRow('AI 改寫',b));}
function showWelcome(force){const w=$('#welcome');if(!w)return;const on=force||(!S.layers.length&&!S.noWelcome);if(on){const ws=$('#wSize');ws.options[0].textContent=`目前畫布 ${dimOf().join('×')}`;}w.style.display=on?'grid':'none';}
/* 智慧改尺寸（v42）：每個東西依「在畫面上的相對位置」搬到新畫布，大小照短邊比例縮放；
   滿版的背景（蓋住 9 成以上）改成填滿新畫布；群組整組一起搬；搬完再推回畫面內。不改原本文件。 */
function relayout(W2,H2,src){const L=src||S.layers,W=S.doc.w,H=S.doc.h,s=Math.min(W2/W,H2/H),cov=Math.max(W2/W,H2/H);
  const layers=L.map(cp),byId=new Map(layers.map(l=>[l.id,l])),top=l=>{let t=l;while(t.parent!=null&&byId.get(t.parent))t=byId.get(t.parent);return t;};
  const full=l=>boxy(l)&&!l.rot&&l.w>=W*.9&&l.h>=H*.9;
  /* 以最上層群組為一個單位，算原本的外框 */
  const U=new Map();layers.forEach(l=>{if(!boxy(l)||full(l))return;const t=top(l);let u=U.get(t.id);if(!u)U.set(t.id,u={ls:[],x0:1e9,y0:1e9,x1:-1e9,y1:-1e9});u.ls.push(l);
    const c=Math.abs(Math.cos(l.rot||0)),sn=Math.abs(Math.sin(l.rot||0)),hw=(l.w*c+l.h*sn)/2,hh=(l.w*sn+l.h*c)/2;u.x0=Math.min(u.x0,l.x-hw);u.y0=Math.min(u.y0,l.y-hh);u.x1=Math.max(u.x1,l.x+hw);u.y1=Math.max(u.y1,l.y+hh);});
  let us=[...U.values()];
  /* 疊在一起的（按鈕底＋按鈕字、圓框＋裡面的圓）當成同一組，搬的時候不會分開 */
  for(let again=true;again;){again=false;
    for(let i=0;i<us.length&&!again;i++)for(let j=i+1;j<us.length;j++){const a=us[i],b=us[j],iw=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),ih=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);
      if(iw>0&&ih>0&&iw*ih>=.5*Math.min((a.x1-a.x0)*(a.y1-a.y0),(b.x1-b.x0)*(b.y1-b.y0))){a.ls.push(...b.ls);a.x0=Math.min(a.x0,b.x0);a.y0=Math.min(a.y0,b.y0);a.x1=Math.max(a.x1,b.x1);a.y1=Math.max(a.y1,b.y1);us.splice(j,1);again=true;break;}}}
  us.forEach(u=>{u.cx=(u.x0+u.x1)/2;u.cy=(u.y0+u.y1)/2;u.w=u.x1-u.x0;u.h=u.y1-u.y0;});
  const mg=Math.min(W2,H2)*.06;
  /* 橫幅：原本比較直，新的很寬 → 最大的圖放左邊，其他照原本上下順序排在右邊 */
  const hero=us.filter(u=>u.w*u.h>W*H*.12&&u.w<u.h*3&&u.h<u.w*3&&u.ls.some(l=>l.type!=='text')).sort((a,b)=>b.w*b.h-a.w*a.h)[0];
  if(W2/H2>(W/H)*1.5&&hero&&us.length>1){const rest=us.filter(u=>u!==hero).sort((a,b)=>a.cy-b.cy);
    const lw=W2*.46-mg*1.5;hero.k=Math.min(lw/hero.w,(H2-2*mg)/hero.h);hero.X=mg+lw/2;hero.Y=H2/2;
    /* 右欄重新疊：原本中間隔著大圖的空隙縮小（每段空隙最多原本高度的 6%） */
    let yy=0;rest.forEach((u,i)=>{const g=i?Math.max(0,Math.min(u.y0-rest[i-1].y1,H*.06)):0;yy+=g;u.sy=yy+u.h/2;yy+=u.h;});
    const rx0=W2*.46+mg*.5,rw=W2-rx0-mg,w=Math.max(...rest.map(u=>u.w)),k=Math.min(rw/w,(H2-2*mg)/yy,cov);
    rest.forEach(u=>{u.k=k;u.X=rx0+rw/2;u.Y=H2/2+(u.sy-yy/2)*k;});}
  else{/* 一般：位置照兩軸比例的折衷，大小比短邊比例稍大；不能比位置的比例大（才不會疊在一起）；整體放不下就一起縮 */
    const ax=Math.sqrt(s*W2/W),ay=Math.sqrt(s*H2/H);let k=Math.min(s*Math.pow(cov/s,.25),ax,ay);
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;us.forEach(u=>{const X=W2/2+(u.cx-W/2)*ax,Y=H2/2+(u.cy-H/2)*ay;x0=Math.min(x0,X-u.w/2*k);x1=Math.max(x1,X+u.w/2*k);y0=Math.min(y0,Y-u.h/2*k);y1=Math.max(y1,Y+u.h/2*k);});
    const f=x1>x0?Math.min(1,(W2-2*mg)/(x1-x0),(H2-2*mg)/(y1-y0)):1;us.forEach(u=>{u.k=k*f;u.X=W2/2+(u.cx-W/2)*ax*f;u.Y=H2/2+(u.cy-H/2)*ay*f;});}
  const scl=(l,k)=>{l.w*=k;l.h*=k;if(l.type==='text'){l.size*=k;if(l.fitW>0){l.fitW*=k;l.fitSize=(l.fitSize||l.size/k)*k;l._fs=l.size;}if(l.bw>0)l.bw*=k;}
    if(l.type==='text'&&l.ls)l.ls*=k;if(l.lw)l.lw*=k;if(l.strokeW)l.strokeW*=k;if(l.type==='shape'&&l.radius)l.radius*=k;if(l.sh){l.sh.blur*=k;l.sh.x*=k;l.sh.y*=k;}if(l.ol&&l.ol.w)l.ol.w*=k;if(l.f&&l.f.blur)l.f.blur*=k;
    const fx=l.fx;if(fx){if(fx.og)fx.og.size*=k;if(fx.ig)fx.ig.blur*=k;if(fx.is){fx.is.blur*=k;fx.is.x*=k;fx.is.y*=k;}if(fx.bv){fx.bv.size*=k;if(fx.bv.soften)fx.bv.soften*=k;}}};
  layers.forEach(l=>{if(!boxy(l)||!full(l))return;
    if(l.type==='shape'&&(l.w<W*.995||l.h<H*.995||!l.fillOn)){/* 外框、內框這類：四邊留白照比例，拉成新畫布的形狀 */
      const ml=(l.x-l.w/2)*s,mt=(l.y-l.h/2)*s,mr=(W-l.x-l.w/2)*s,mb=(H-l.y-l.h/2)*s;if(l.strokeW)l.strokeW*=s;if(l.radius)l.radius*=s;
      l.w=W2-ml-mr;l.h=H2-mt-mb;l.x=ml+l.w/2;l.y=mt+l.h/2;return;}
    l.x=W2/2+(l.x-W/2)*cov;l.y=H2/2+(l.y-H/2)*cov;scl(l,cov);});
  us.forEach(u=>u.ls.forEach(l=>{l.x=u.X+(l.x-u.cx)*u.k;l.y=u.Y+(l.y-u.cy)*u.k;scl(l,u.k);}));
  /* 量好文字後推回畫面內（邊界留 3%） */
  const m=Math.min(W2,H2)*.03,doc={...S.doc,w:W2,h:H2,guides:[]},d0=S.doc,L0=S.layers;S.doc=doc;S.layers=layers;
  try{layers.forEach(l=>{if(l.type==='text')measureText(l);});
    us.forEach(u=>{let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;u.ls.forEach(k=>{x0=Math.min(x0,k.x-k.w/2);y0=Math.min(y0,k.y-k.h/2);x1=Math.max(x1,k.x+k.w/2);y1=Math.max(y1,k.y+k.h/2);});
      let dx=0,dy=0;if(x1-x0<=W2-2*m){if(x0<m)dx=m-x0;else if(x1>W2-m)dx=W2-m-x1;}if(y1-y0<=H2-2*m){if(y0<m)dy=m-y0;else if(y1>H2-m)dy=H2-m-y1;}
      u.ls.forEach(k=>{k.x+=dx;k.y+=dy;});});}finally{S.doc=d0;S.layers=L0;}
  return{doc,layers};}
function relayoutRender(W2,H2){const r=relayout(W2,H2),cv=mk(W2,H2),d0=S.doc,L0=S.layers;
  try{S.doc=r.doc;S.layers=r.layers;renderDoc(cv,1,true);}finally{S.doc=d0;S.layers=L0;}return cv;}
function relayoutApply(W2,H2){const r=relayout(W2,H2);r.layers.forEach(l=>{if(l.amask){const m=mk(W2,H2);m.getContext('2d').drawImage(l.amask,0,0,W2,H2);l.amask=m;}});S.doc.w=W2;S.doc.h=H2;if(outK()>1)S.doc.ppi=S.doc.outPpi;S.doc.guides=[];S.layers=r.layers;S.selA=null;S._lbl="改尺寸並重新排版";fit();commit();buildProps();dirty();}
const SIZES=[[1080,1080,'正方','IG 貼文'],[1080,1350,'直式','IG 直式貼文'],[1080,1920,'限動','限時動態、短影音封面'],[1200,628,'橫幅','FB 連結、網頁橫幅'],[1920,1080,'寬螢幕','簡報、YouTube 封面'],[2480,3508,'A4','列印海報']];
async function relayoutUI(){const r=await rabyChoose('改尺寸並重新排版',SIZES.map(([w,h,n,d])=>[w+'x'+h,n+' '+w+'×'+h,d]),{def:'1080x1920'});const v=r&&(r.value||r);if(!v||typeof v!=='string')return;
  const[w,h]=v.split('x').map(Number);relayoutApply(w,h);toast('已改成 '+w+'×'+h+'，東西照原本位置重新排過。不滿意按 Ctrl+Z');}
async function exportMulti(){const list=SIZES.slice(0,4),nm=$('#eName').value||'raby-ps';$('#dExp').close();
  for(const[W,H,n]of list){const cv=relayoutRender(W,H);
    await new Promise(r=>cv.toBlob(b=>{if(b)download(b,`${nm}-${n}-${W}x${H}.png`);r();},'image/png'));await new Promise(r=>setTimeout(r,400));}
  toast('已匯出 4 種尺寸，每種都重新排過版（瀏覽器若詢問，請允許下載多個檔案）');}
(function initAIUI(){
  const ws=$('#wSize');ws.append(new Option('目前畫布',''));PRESETS.forEach(([n,w,h])=>ws.append(new Option(n,w+'x'+h)));
  const g=$('#wTpl');TPL.forEach(([n,bg,fg,sp],i)=>{const b=el('button','tplB');b.title='套用「'+n+'」範本';const th=el('span','tth');th.style.background=bg;b.append(th,el('span','tn',n));b.onclick=()=>{if(S.layers.length){confirmReplace().then(y=>{if(y)applySpec(sp,true);});return;}applySpec(sp,true);toast('已套用範本。點兩下文字就能直接改字；照片位置點兩下放入照片');};g.append(b);
    setTimeout(()=>{try{const W=S.doc.w||1080,H=S.doc.h||1080;th.append(specThumb(sp,W,H,220));}catch(e){}},30+i*15);});
  const go=async()=>{const p=$('#wPrompt').value.trim();if(!p)return toast('請先用一句話描述你要的圖');if(S.layers.length&&!await confirmReplace())return;let W=S.doc.w,H=S.doc.h;if(ws.value){[W,H]=ws.value.split('x').map(Number);}aiRun($('#wGo'),()=>aiDesign(p,W,H));};
  $('#wGo').onclick=go;$('#wPrompt').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  $('#wOpen').onclick=()=>{S.noWelcome=true;showWelcome();$('#fImg').click();};$('#wBlank').onclick=()=>{S.noWelcome=true;showWelcome();openNew(false);newBlank=true;};$('#wClose').onclick=()=>{S.noWelcome=true;showWelcome();};
  $('#bTpl').onclick=()=>showWelcome(true);$('#bAI').onclick=()=>openAI();$('#eMulti').onclick=exportMulti;
})();
function confirmReplace(){return window.rabyConfirm?rabyConfirm('這會取代目前畫布上的內容（可以按復原救回來）。要繼續嗎？',{ok:'取代'}):Promise.resolve(true);}

/* ---------- 圖層遮罩：藏起來但不刪掉 ---------- */
/* 做法在檔案後面的 psMask（v510）：每一種圖層都能有遮罩 */
function maskFromSel(){return psMask.add();}
function maskInvert(){return psMask.invert();}
function maskRemove(){return psMask.remove();}
function maskApply(){return psMask.apply();}
function maskSection(P,l){return psMask.section(P,l);}
/* ---------- AI 生圖（接你自己的生圖服務） ---------- */
async function aiGenerate(prompt,size){const c=aiCfg(),base=(c.imgBase||OPENAI_URL).replace(/\/+$/,''),key=c.imgKey||(c.imgBase?'':aiOpenAIKey(c));if(!key&&!c.imgBase)throw aiNeed('img','AI 生圖要用 ChatGPT 的金鑰');
  const h={'content-type':'application/json'};if(key)h.authorization='Bearer '+key;const old=!c.imgBase&&/^(gpt-image-1|dall-e-[23])$/.test(c.imgModel||'')/* 已經停用的型號 */,{j}=await aiFetch(base+'/images/generations',{method:'POST',headers:h,body:JSON.stringify({model:old?AI_MODEL.img:c.imgModel||AI_MODEL.img,prompt,size,n:1})});
  const d=j&&j.data&&j.data[0];if(!d)throw new Error('服務沒有回傳圖片');let blob;if(d.b64_json)blob=await(await fetch('data:image/png;base64,'+d.b64_json)).blob();else if(d.url)blob=await(await fetch(d.url)).blob();else throw new Error('看不懂服務回傳的格式');
  S.noWelcome=true;await importFiles([new File([blob],'AI 生圖.png',{type:blob.type||'image/png'})]);toast('圖生好了，已放到畫布上');}
/* ---------- 快速修圖：一鍵變好看、配色、移除雜物 ---------- */
function layerStats(cv){const k=Math.min(1,160/Math.max(cv.width,cv.height)),t=mk(cv.width*k,cv.height*k),c=t.getContext('2d',{willReadFrequently:true});c.drawImage(cv,0,0,t.width,t.height);const d=c.getImageData(0,0,t.width,t.height).data,h=new Uint32Array(256),m=[0,0,0],q=[0,0,0];let n=0;
  for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;n++;h[Math.round(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)]++;for(let j=0;j<3;j++){m[j]+=d[i+j];q[j]+=d[i+j]*d[i+j];}}
  if(!n)throw new Error('這個圖層是空的');const mean=m.map(v=>v/n),sd=q.map((v,j)=>Math.sqrt(Math.max(1,v/n-mean[j]*mean[j]))),pct=p=>{let a=0;for(let i=0;i<256;i++){a+=h[i];if(a>=n*p)return i/255;}return 1;};return{mean,sd,lo:pct(.02),mid:pct(.5),hi:pct(.98)};}
function autoFix(l){if(l.type!=='image')throw new Error('這層不是圖片');const st=layerStats(l.bmp);l.f.br=Math.round(clamp(100*Math.pow(.47/Math.max(.05,st.mid),.55),75,160));l.f.ct=Math.round(clamp(100+(.8-(st.hi-st.lo))*70,100,135));l.f.sa=112;}
function matchColors(l,ref){if(l.type!=='image')throw new Error('這層不是圖片');if(!ref||ref===l)throw new Error('要有另一個圖層當作參考');const w=l.bmp.width,h=l.bmp.height;if(w*h>20e6)throw new Error('這張圖太大了，請先縮小再試');const a=layerStats(l.bmp),b=layerStats(source(ref).cv),cv=cloneCv(l.bmp),c=cv.getContext('2d'),id=c.getImageData(0,0,w,h),d=id.data,K=.85;
  const g=[0,1,2].map(j=>clamp(b.sd[j]/a.sd[j],.5,2));for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++){const v=d[i+j];d[i+j]=v+((v-a.mean[j])*g[j]+b.mean[j]-v)*K;}c.putImageData(id,0,0);l.bmp=cv;}
function repairSel(l,mc0){if(l.type==='adjust'||l.type==='group')throw new Error('請先點選一個圖片圖層');if(l.type!=='image')throw new Error('這層不是圖片，請先按「點陣化」');if(!S.selA&&!mc0)throw new Error('請先用框選或套索，把要移除的東西圈起來');const w=l.bmp.width,h=l.bmp.height;if(w*h>20e6)throw new Error('這張圖太大了，請先縮小再試');
  let mc=mc0,mx;if(!mc){mc=mk(w,h);mx=mc.getContext('2d');mx.save();clipSel(mx,l);mx.fillStyle='#fff';mx.fillRect(0,0,w,h);mx.restore();}else mx=mc.getContext('2d',{willReadFrequently:true});const md=mx.getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(md[(y*w+x)*4+3]>127){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(x1<0)throw new Error('選取範圍不在這個圖層上');const pad=3;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);const rw=x1-x0+1,rh=y1-y0+1,N=rw*rh,cv=cloneCv(l.bmp),c=cv.getContext('2d'),id=c.getImageData(x0,y0,rw,rh),d=id.data,st=new Uint8Array(N);let unk=0;
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){if(md[((y+y0)*w+x+x0)*4+3]>127){st[y*rw+x]=0;unk++;}else st[y*rw+x]=1;}
  if(unk===N)throw new Error('圈的範圍把整張圖都包住了，旁邊要留一點才能補');
  const fill=new Int32Array(unk);let fn=0,cur=[];for(let i=0;i<N;i++)if(!st[i]){const x=i%rw,y=(i/rw)|0;if((x>0&&st[i-1]===1)||(x<rw-1&&st[i+1]===1)||(y>0&&st[i-rw]===1)||(y<rh-1&&st[i+rw]===1)){st[i]=2;cur.push(i);}}
  while(cur.length){const vals=new Float32Array(cur.length*4);cur.forEach((i,k)=>{const x=i%rw,y=(i/rw)|0;let r=0,g=0,b=0,a=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=rw||Y>=rh)continue;const j=Y*rw+X;if(st[j]!==1)continue;const wt=dx&&dy?.7:1;r+=d[j*4]*wt;g+=d[j*4+1]*wt;b+=d[j*4+2]*wt;a+=d[j*4+3]*wt;n+=wt;}vals[k*4]=r/n;vals[k*4+1]=g/n;vals[k*4+2]=b/n;vals[k*4+3]=a/n;});
    const nx=[];cur.forEach((i,k)=>{d[i*4]=vals[k*4];d[i*4+1]=vals[k*4+1];d[i*4+2]=vals[k*4+2];d[i*4+3]=vals[k*4+3];st[i]=1;fill[fn++]=i;});cur.forEach(i=>{const x=i%rw,y=(i/rw)|0;for(const j of[x>0?i-1:-1,x<rw-1?i+1:-1,y>0?i-rw:-1,y<rh-1?i+rw:-1])if(j>=0&&st[j]===0){st[j]=2;nx.push(j);}});cur=nx;}
  const f=new Float32Array(N*4);for(let i=0;i<N*4;i++)f[i]=d[i];const passes=Math.round(clamp(Math.sqrt(fn)/1.5,10,70));for(let p=0;p<passes;p++)for(let k=p%2?fn-1:0;k>=0&&k<fn;k+=p%2?-1:1){const i=fill[k],x=i%rw,y=(i/rw)|0,L=x>0?i-1:i,Rr=x<rw-1?i+1:i,U=y>0?i-rw:i,D=y<rh-1?i+rw:i;for(let ch=0;ch<4;ch++)f[i*4+ch]=(f[L*4+ch]+f[Rr*4+ch]+f[U*4+ch]+f[D*4+ch])/4;}
  for(let k=0;k<fn;k++){const i=fill[k],nz=(prandPS(i)-.5)*5;for(let ch=0;ch<3;ch++)d[i*4+ch]=clamp(f[i*4+ch]+nz,0,255);d[i*4+3]=f[i*4+3];}c.putImageData(id,x0,y0);l.bmp=cv;return fn;}
const prandPS=i=>{const v=Math.sin(i*12.9898)*43758.5453;return v-Math.floor(v);};
function quickDo(id,args,msg){try{runCmd(id,args);commit();buildProps();if(msg)toast(msg);}catch(e){toast(e.message);}}
function enhanceSection(P,l){P.append(el('h4','','快速修圖'));const b=el('div','btns');b.append(uiBtn('一鍵變好看',()=>quickDo('adjust.auto',{},'已自動調整亮度和對比，下面的滑桿還能再微調'),'自動調亮度、對比、鮮豔度，不會改到原圖，可以再調回來'),
  uiBtn('色調配成下面那層',()=>quickDo('image.matchColors',{},'已把色調配成跟下面那層接近。不滿意按復原'),'合成時用：讓這張圖的顏色跟下面那張看起來像同一個場景'),
  uiBtn('移除圈起來的東西',()=>{toast('正在從附近找相像的紋理…');setTimeout(()=>quickDo('image.repair',{},'已從附近找相像的紋理補上（不是 AI）。不滿意可以按復原，圈小一點再試'),40);},'先用框選或套索把雜物圈起來，再按這裡'));P.append(b);}
/* ---------- 指令系統：畫面按鈕、AI、外部程式都走同一套指令 ---------- */
const CMDS={};
function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
function cmdLayer(a){const v=a&&a.layer;if(v==null||v==='selected'){const l=sel();if(!l)throw new Error('沒有選取圖層');return l;}const l=S.layers.find(x=>x.id===+v)||S.layers.find(x=>x.name===v);if(!l)throw new Error('找不到圖層 '+v);return l;}
const num=(v,lo,hi,d)=>{v=+v;return isFinite(v)?clamp(v,lo,hi):d;};
reg('template.apply','套用範本（會取代目前畫面，可復原）','name：範本名稱（'+TPL.map(t=>t[0]).join('／')+'）',a=>{const t=TPL.find(x=>x[0]===a.name);if(!t)throw new Error('沒有這個範本：'+a.name);applySpec(t[3],true);return{layers:S.layers.length};});
reg('template.list','列出所有範本名稱','',()=>TPL.map(t=>t[0]));
reg('file.openPsd','打開 PSD 檔（會取代目前畫面，可復原）','file（檔案物件）或 url（網址）',a=>openPsd(a.file||a.url));
reg('select.modify','修改目前的選取範圍：擴大、縮小、羽化、平滑','op（grow、shrink、feather、smooth）, px（1到300）',a=>{selModify(String(a.op||''),a.px);});
reg('select.byColor','依顏色選取（整張圖相近顏色，或只選相連的）','x, y（畫布像素）, tol（容差0到255）, contiguous（true只選相連的）, mode（new、add、sub）',a=>{selByColor(+a.x,+a.y,a);});
reg('select.save','把目前選取範圍存起來','name',a=>{selSave(a.name);});
reg('select.load','載入存起來的選取範圍','name',a=>{selLoad(a.name);});
reg('select.none','取消選取（Ctrl+D）','',()=>{selNone();});
reg('select.all','全選（Ctrl+A）','',()=>{selAll();});
reg('select.invert','反轉選取範圍','',()=>{if(!S.selA)throw new Error('沒有選取範圍');S.selA.inv=!S.selA.inv;dirtyView=true;});
reg('layer.add','新增空白圖層（放在選取的圖層上面）','name',a=>{const l=newLayer('image',{bmp:mk(S.doc.w,S.doc.h),w:S.doc.w,h:S.doc.h,name:a.name?String(a.name).slice(0,40):'空白圖層'});addAbove(l);S.sel=l.id;S._lbl='新增空白圖層';return l.id;});
reg('layer.select','選取圖層（layers 給陣列＝一次選多層）','layer 或 layers（圖層 id 陣列）',a=>{if(Array.isArray(a.layers)){selectMany(a.layers.map(Number));return selIds();}select(cmdLayer(a).id);});
reg('layer.set','改圖層的位置、大小、旋轉、透明度、名稱、顯示','layer, x, y（中心點，畫布百分比）, w, h（百分比）, rot（度）, opacity（0到1）, name, visible',a=>{const l=cmdLayer(a),W=S.doc.w,H=S.doc.h;
  if(a.x!=null)l.x=num(a.x,-100,200,50)/100*W;if(a.y!=null)l.y=num(a.y,-100,200,50)/100*H;
  if(l.type!=='text'){if(a.w!=null&&a.h==null){const k=num(a.w,.5,400,20)/100*W/l.w;l.w*=k;l.h*=k;}else{if(a.w!=null)l.w=num(a.w,.5,400,20)/100*W;if(a.h!=null)l.h=num(a.h,.5,400,20)/100*H;}}
  if(a.rot!=null)l.rot=num(a.rot,-360,360,0)*Math.PI/180;if(a.opacity!=null)l.opacity=num(a.opacity,0,1,1);if(a.name)l.name=String(a.name).slice(0,40);if(a.visible!=null)l.visible=!!a.visible;});
reg('layer.delete','刪除圖層','layer',a=>{const l=cmdLayer(a);S.layers.splice(idxOf(l),1);if(S.sel===l.id)S.sel=null;});
reg('layer.duplicate','複製圖層','layer',a=>{const l=cmdLayer(a),n=cp(l);n.id=uid++;n.name=l.name+' 複本';n.x+=20;n.y+=20;S.layers.splice(idxOf(l)+1,0,n);S.sel=n.id;});

reg('adjustLayer.add','新增調整圖層（套在下面所有圖層上，不改原圖）','kind（bc 亮度對比、hs 色相飽和度、bw 黑白、inv 反相、lv 色階、cv 曲線、ex 曝光度、tm 色溫、th 臨界值、po 色調分離、gm 漸層對應、vib 自然飽和度、cb 色彩平衡、pf 相片濾鏡、cm 色版混合器、sc 選取顏色（params:{abs,v:{re:[青,洋紅,黃,黑],ye,gr,cy,bl,ma,wh,ne,bk}} 各 -100～100）), params（物件，例如 {br:20,ct:10}）, name',a=>{addAdjust(a.kind,a.params,a.name);});
reg('adjustLayer.set','改調整圖層的參數','layer, params（物件）, strength（0到1）',a=>{const l=cmdLayer(a);if(l.type!=='adjust')throw new Error('這不是調整圖層');Object.assign(l.adj.p,a.params||{});if(a.strength!=null)l.opacity=num(a.strength,0,1,1);});
reg('adjustLayer.limitToSelection','讓調整圖層只作用在目前選取範圍','layer',a=>{const l=cmdLayer(a);if(l.type!=='adjust')throw new Error('這不是調整圖層');if(!S.selA)throw new Error('請先選出範圍');l.amask=selToCv();S.selA=null;});
reg('group.make','把圖層放進新群組','layers（圖層 id 陣列，不填就用目前選取的）, name',a=>{const g=makeGroup(a.layers);if(a.name)g.name=String(a.name).slice(0,40);});
reg('group.move','整組移動群組（裡面的圖層一起動）','layer（群組 id）, dx, dy（畫布百分比，正數往右／往下）',a=>{const g=cmdLayer(a);moveGroup(g,(+a.dx||0)*S.doc.w/100,(+a.dy||0)*S.doc.h/100);});
reg('group.ungroup','解散群組','layer',a=>{ungroup(cmdLayer(a));});
reg('layer.blend','改圖層或群組的混合模式','layer, mode（'+BLENDS.map(b=>b[0]).join('、')+'）',a=>{const l=cmdLayer(a);if(!BLENDS.some(b=>b[0]===a.mode))throw new Error('沒有這個混合模式');l.blend=a.mode;});
reg('layer.style','開關圖層樣式','layer, effect（shadow 陰影、stroke 描邊、outerGlow 外光暈、innerGlow 內光暈、innerShadow 內陰影、colorOverlay 色彩疊加、gradientOverlay 漸層疊加、bevel 斜角和浮雕、satin 緞面（color、mode、alpha、angle、dist、size、inv）、patternOverlay 圖樣覆蓋）, on（true/false）, params（物件，如 {color:"#ff0000",alpha:0.8,size:20}；疊加、內光暈、內陰影可加 mode 混合模式；bevel 可用 style（inner、outer、emboss、pillow）、tech（smooth、hard）、dir（up、down）、depth、size、soften、angle、alt、hc、hm、ho、sc、sm、so）',a=>{const l=cmdLayer(a);if(!boxy(l))throw new Error('調整圖層和群組沒有樣式');setStyle(l,a.effect,a.on,a.params);});
reg('layer.order','調整圖層上下順序','layer, to（top、bottom、up、down）',a=>{const l=cmdLayer(a),i=idxOf(l);S.layers.splice(i,1);const j=a.to==='top'?S.layers.length:a.to==='bottom'?0:a.to==='up'?Math.min(S.layers.length,i+1):Math.max(0,i-1);S.layers.splice(j,0,l);});
reg('layer.align','把圖層對齊畫布','layer, how（left、center、right、top、middle、bottom）',a=>{const l=cmdLayer(a),m={left:'l',center:'c',right:'r',top:'t',middle:'m',bottom:'b'}[a.how];if(!m)throw new Error('how 不正確');if(m==='l')l.x=l.w/2;if(m==='c')l.x=S.doc.w/2;if(m==='r')l.x=S.doc.w-l.w/2;if(m==='t')l.y=l.h/2;if(m==='m')l.y=S.doc.h/2;if(m==='b')l.y=S.doc.h-l.h/2;});
reg('text.add','新增文字','text, x, y（百分比）, size（字高佔畫布寬度百分比）, color, weight（400、700、900）, align',a=>{const W=S.doc.w,l=newLayer('text',{text:String(a.text||'文字').slice(0,300),font:FONTS[0][1],size:num(a.size,1,60,7)/100*W,weight:+a.weight>=800?'900':+a.weight===400?'400':'700',italic:false,color:hexOk(a.color,'#111111'),stroke:'#ffffff',strokeW:0,align:['left','center','right'].includes(a.align)?a.align:'center',lh:1.25,ls:0,x:num(a.x,0,100,50)/100*W,y:num(a.y,0,100,50)/100*S.doc.h});measureText(l);addAbove(l);});
reg('text.set','改文字的內容與樣式','layer, text, size（佔畫布寬度百分比）, color, weight, align, stroke（描邊色）, strokeW（描邊粗細，佔畫布寬度百分比）, font（'+FONTS.map(f=>f[0]).join('、')+'）, ls（字距）, lh（行高）, italic',a=>{const l=cmdLayer(a);if(l.type!=='text')throw new Error('這層不是文字');const W=S.doc.w;if(a.text!=null)l.text=String(a.text).slice(0,5000);if(a.size!=null)l.size=num(a.size,1,60,7)/100*W;if(a.color)l.color=hexOk(a.color,l.color);if(a.weight!=null)l.weight=+a.weight>=800?'900':+a.weight===400?'400':'700';if(['left','center','right'].includes(a.align))l.align=a.align;if(a.stroke)l.stroke=hexOk(a.stroke,l.stroke);if(a.strokeW!=null)l.strokeW=num(a.strokeW,0,5,0)/100*W;if(a.font!=null){const f=FONTS.find(f=>f[0]===a.font||f[1]===a.font);if(!f)throw new Error('沒有這個字型，可用：'+FONTS.map(f=>f[0]).join('、'));l.font=f[1];}if(a.ls!=null)l.ls=num(a.ls,-20,100,0);if(a.lh!=null)l.lh=num(a.lh,.6,3,1.25);if(a.italic!=null)l.italic=!!a.italic;measureText(l);});
reg('layer.warp','扭曲／透視圖層（四個角移到新位置）','layer, pts:[{x,y}×4]（畫布像素，順序：左上、右上、右下、左下）或 dx:[4 個 x 位移], dy:[4 個 y 位移]',a=>{const l0=cmdLayer(a);S.sel=l0.id;warpStart(false);const w=S.warp;if(!w)throw new Error('這層不能扭曲');if(Array.isArray(a.pts)&&a.pts.length===4)w.pts=a.pts.map(p=>({x:+p.x,y:+p.y}));else w.pts=w.pts.map((p,i)=>({x:p.x+(+(a.dx||[])[i]||0),y:p.y+(+(a.dy||[])[i]||0)}));warpApply();const l=sel();return{x:l.x,y:l.y,w:l.w,h:l.h};});
reg('select.quick','快速選取（像刷過去一樣，沿顏色邊緣長出範圍）','points:[{x,y}...]（畫布像素）, size（筆刷大小）, sub（true＝減掉）',a=>{const pts=(a.points||[]).map(p=>({x:+p.x,y:+p.y}));if(!pts.length)throw new Error('要給 points');if(a.size)S.brush.size=+a.size;const ev0=(p,t)=>new PointerEvent(t,{clientX:view.getBoundingClientRect().left+S.panX+p.x*S.zoom,clientY:view.getBoundingClientRect().top+S.panY+p.y*S.zoom,altKey:!!a.sub,bubbles:true,pointerId:1});const t0=S.tool;S.tool='qsel';view.dispatchEvent(ev0(pts[0],'pointerdown'));pts.slice(1).forEach(p=>view.dispatchEvent(ev0(p,'pointermove')));view.dispatchEvent(ev0(pts[pts.length-1],'pointerup'));S.tool=t0;return !!S.selA;});
reg('image.liquify','液化（推、膨脹、縮攏、旋轉）','layer, strokes:[{tool:push|bloat|pucker|twirl|restore, pts:[{x,y}...]（畫布像素）, size, strength（1-100）, steps（不是推的工具在每點停幾下，預設 5）}]',a=>{if(a.layer!=null)S.sel=cmdLayer(a).id;liqStart();const L=S.liq;if(!L)throw new Error('這層不能液化');const l=S.layers.find(x=>x.id===L.id);for(const s2 of(a.strokes||[])){L.tool=s2.tool||'push';if(s2.size)L.size=+s2.size;if(s2.strength)L.str=+s2.strength;const pts=(s2.pts||[]).map(p=>({x:+p.x,y:+p.y}));if(L.tool==='push'){for(let i=1;i<pts.length;i++){const a0=pts[i-1],b0=pts[i],n=Math.max(1,Math.ceil(Math.hypot(b0.x-a0.x,b0.y-a0.y)/Math.max(1,L.size/8)));for(let j=1;j<=n;j++)liqStroke(l,{x:a0.x+(b0.x-a0.x)*(j-1)/n,y:a0.y+(b0.y-a0.y)*(j-1)/n},{x:a0.x+(b0.x-a0.x)*j/n,y:a0.y+(b0.y-a0.y)*j/n});}}else for(const p of pts)for(let k=0;k<(s2.steps||5);k++)liqStroke(l,p,p);}liqApply();});
reg('filter.add','加濾鏡（可再改、可關掉，不改原圖）','layer, kind（gblur、motion、zoom、spin、sharp、hpass、noise、pixel、twirl、sphere、wave、vign、edge、denoise、median、lens、skin 磨皮）, 其他數值照濾鏡（例如 gblur 的 r）, noSel（true＝不限選取範圍）',a=>{if(a.layer!=null)S.sel=cmdLayer(a).id;const r=filterAdd(String(a.kind),a,{noSel:!!a.noSel});if(!r)throw new Error('這層不能加濾鏡');const P=r.l.sf[r.i].p;Object.keys(P).forEach(k=>{if(a[k]!=null&&k!=='kind'&&k!=='layer')P[k]=typeof P[k]==='number'?+a[k]:a[k];});delete P.kind;delete P.layer;delete P.noSel;S._lbl='加濾鏡：'+FILTERS[a.kind].n;return r.i;});
reg('filter.set','改／關掉／刪除圖層上的濾鏡','layer, index, on（true/false）, remove（true）, bake（true＝合併到圖片）, 其他數值',a=>{const l=cmdLayer(a);if(!l.sf)throw new Error('這層沒有濾鏡');if(a.bake){l.bmp=cloneCv(filtered(l));delete l.sf;return;}const i=a.index|0,f=l.sf[i];if(!f)throw new Error('沒有第 '+i+' 個濾鏡');if(a.remove){l.sf=l.sf.filter((_,j)=>j!==i);if(!l.sf.length)delete l.sf;return;}if(a.on!=null)f.on=!!a.on;Object.keys(f.p).forEach(k=>{if(a[k]!=null)f.p[k]=typeof f.p[k]==='number'?+a[k]:a[k];});});
reg('shape.add','新增形狀','kind（rect、ellipse、polygon、star、line）, sides（多邊形邊數）, inner（星形內圈 0.2-0.9）, lw（線粗）, arrow（0／1／2）, rot（度）, x, y, w, h（百分比）, fill, radius（佔畫布寬度百分比）, opacity',a=>{const W=S.doc.w,H=S.doc.h,K=a.kind==='star'?'polygon':a.kind,l=newLayer('shape',{kind:['ellipse','polygon','line'].includes(K)?K:'rect',sides:num(a.sides,3,24,a.kind==='star'?5:6),inner:a.kind==='star'?num(a.inner,.1,.95,.45):num(a.inner,0,.95,0),lw:num(a.lw,1,400,6),arrow:num(a.arrow,0,2,0)|0,dash:a.dash?1:0,rot:num(a.rot,-360,360,0)*Math.PI/180,fill:hexOk(a.fill,'#ff4d8d'),fillOn:true,stroke:'#000000',strokeW:0,radius:num(a.radius,0,50,0)/100*W,x:num(a.x,0,100,50)/100*W,y:num(a.y,0,100,50)/100*H,w:num(a.w,.5,200,30)/100*W,h:num(a.h,.5,200,20)/100*H});if(l.kind==='line')l.h=lineBoxH(l);l.opacity=num(a.opacity,0,1,1);addAbove(l);return l.id;});
reg('shape.set','改形狀的顏色與圓角','layer, fill, radius（佔畫布寬度百分比）, stroke, strokeW',a=>{const l=cmdLayer(a);if(l.type!=='shape')throw new Error('這層不是形狀');if(a.fill)l.fill=hexOk(a.fill,l.fill);if(a.radius!=null)l.radius=num(a.radius,0,50,0)/100*S.doc.w;if(a.stroke)l.stroke=hexOk(a.stroke,l.stroke);if(a.strokeW!=null)l.strokeW=num(a.strokeW,0,10,0)/100*S.doc.w;});
reg('style.shadow','開關圖層陰影','layer, on（true、false）, blur, y',a=>{const l=cmdLayer(a);l.sh.on=a.on!==false;if(a.blur!=null)l.sh.blur=num(a.blur,0,120,16);if(a.y!=null)l.sh.y=num(a.y,-100,100,8);});
reg('style.outline','開關圖層外框描邊','layer, on, color, w（像素）, pos（out 外面／mid 中間／in 裡面）, opacity（0-100）',a=>{const l=cmdLayer(a);l.ol.on=a.on!==false;if(a.color)l.ol.color=hexOk(a.color,l.ol.color);if(a.w!=null)l.ol.w=num(a.w,1,250,8);if(a.pos!=null){if(!['out','mid','in'].includes(a.pos))throw new Error('pos 要 out、mid 或 in');l.ol.pos=a.pos;}if(a.opacity!=null)l.ol.op=num(a.opacity,0,100,100)/100;});
reg('adjust.set','調整亮度對比等（100 是原樣）','layer, br（亮度0-200）, ct（對比0-200）, sa（飽和0-300）, hue（-180到180）, blur（0-60）, gray（0-100）, sep（0-100）',a=>{const l=cmdLayer(a),r={br:[0,200],ct:[0,200],sa:[0,300],hue:[-180,180],blur:[0,60],gray:[0,100],sep:[0,100],inv:[0,100]};for(const k in r)if(a[k]!=null)l.f[k]=num(a[k],r[k][0],r[k][1],l.f[k]);});
reg('adjust.preset','套用一鍵風格','layer, name（鮮豔、柔和、復古、黑白、戲劇、原圖）',a=>{const l=cmdLayer(a),P={鮮豔:{sa:140,ct:110},柔和:{ct:90,br:106,sa:88},復古:{sep:60,ct:95},黑白:{gray:100,ct:115},戲劇:{ct:140,sa:120,br:95},原圖:{}}[a.name];if(!P)throw new Error('沒有這個風格');l.f=Object.assign({br:100,ct:100,sa:100,hue:0,blur:0,gray:0,sep:0,inv:0},P);});
reg('image.removeBackground','把圖片的純色背景去掉','layer',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('這層不是圖片');const w=l.bmp.width,h=l.bmp.height;if(!floodErase(l,[{x:0,y:0},{x:w-1,y:0},{x:0,y:h-1},{x:w-1,y:h-1},{x:w/2,y:0},{x:w/2,y:h-1},{x:0,y:h/2},{x:w-1,y:h/2}],S.tol,true))throw new Error('找不到可以去掉的背景');});
reg('canvas.background','改畫布背景','color, transparent（true、false）',a=>{if(a.color)S.doc.bg=hexOk(a.color,S.doc.bg);if(a.transparent!=null)S.doc.bgOn=!a.transparent;});
reg('canvas.relayout','改尺寸並重新排版','w, h（像素）：東西依相對位置重新排、大小照比例縮放，滿版背景填滿',a=>{relayoutApply(num(a.w,16,8000,S.doc.w),num(a.h,16,8000,S.doc.h));return {w:S.doc.w,h:S.doc.h};});
reg('canvas.resize','改畫布尺寸','w, h（像素）, scale（true 表示圖層一起縮放）',a=>{const w=num(a.w,16,8000,S.doc.w),h=num(a.h,16,8000,S.doc.h);if(a.scale)scaleDoc(w/S.doc.w);else{const dx=(w-S.doc.w)/2,dy=(h-S.doc.h)/2;S.layers.forEach(l=>{l.x+=dx;l.y+=dy;});S.doc.w=Math.round(w);S.doc.h=Math.round(h);}});
reg('adjust.auto','一鍵自動調整圖片的亮度、對比、鮮豔度（不改原圖，可再調）','layer',a=>autoFix(cmdLayer(a)));
reg('image.matchColors','把圖片的色調配成跟另一個圖層接近（合成用）','layer, to（參考圖層 id，不填就用下面那一層）',a=>{const l=cmdLayer(a),i=S.layers.indexOf(l),ref=a.to!=null?(S.layers.find(x=>x.id===+a.to)||S.layers.find(x=>x.name===a.to)):S.layers[i-1];if(!ref)throw new Error('下面沒有別的圖層可以參考');matchColors(l,ref);});
reg('image.repair','把目前選取範圍裡的東西抹掉，從附近找相像的紋理拼上（不是 AI，大範圍或主體被切掉時可能不自然）','layer',a=>{repairSel(cmdLayer(a));});
reg('mask.fromSelection','用目前的選取範圍替選取的圖層做遮罩（沒有選取範圍就加一個全顯示的遮罩）','無',()=>maskFromSel());
reg('mask.invert','反轉選取圖層的遮罩','無',()=>maskInvert());
reg('mask.remove','刪除選取圖層的遮罩','無',()=>maskRemove());
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);return c.run(args&&typeof args==='object'?args:{});}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,40)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){S.noWelcome=true;commit();buildProps();}return{ok,fail};}
function docSummary(){const W=S.doc.w,H=S.doc.h,r=v=>Math.round(v*10)/10;return{canvas:{w:W,h:H,bg:S.doc.bg},selected:S.sel,layers:S.layers.map((l,i)=>Object.assign({id:l.id,order:i,name:l.name,type:l.type,x:r(l.x/W*100),y:r(l.y/H*100),w:r(l.w/W*100),h:r(l.h/H*100)},l.type==='text'?{text:l.text,size:r(l.size/W*100),color:l.color}:l.type==='shape'?{fill:l.fill,photoSlot:!!l.ph}:{}))};}
async function aiCommand(text){return rabyLive.run(AI_TOOL,text,{fresh:!S.layers.length});}
(function(){const go=()=>{const t=$('#aiCmd').value.trim();if(!t)return toast('先打你想怎麼改');aiRun($('#aiCmdGo'),async()=>{const r=await aiCommand(t);if(r.ok&&!r.error)$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});})();
(function(){$('#bGen').onclick=()=>$('#dGen').showModal();$('#genGo').onclick=()=>{const p=$('#genPrompt').value.trim();if(!p)return toast('請先描述你要的圖');aiRun($('#genGo'),async()=>{await aiGenerate(p,$('#genSize').value);$('#dGen').close();});};})();
window.RABY_EXPORT=async()=>{if(!S.layers.length){toast('畫布上還沒有東西');return null;}const xk=bakeK(),cv=mk(S.doc.w*xk,S.doc.h*xk);renderDoc(cv,xk,false);const blob=await new Promise(r=>cv.toBlob(r,'image/png'));return blob?{blob,name:'raby-ps.png'}:null;};
window.RABY_IMPORT=f=>{if(window.psTabs)return psTabs.open([f]);S.noWelcome=true;showWelcome();return importFiles([f]);};
window.raby={run:(id,args)=>{const r=runCmd(id,args);if(r&&typeof r.then==='function')return r.then(v=>v&&typeof v==='object'&&v.nocommit?v.result:v);if(r&&typeof r==='object'&&r.nocommit)return r.result;commit();buildProps();return r;},batch:runBatch,commands:CMDS,summary:docSummary};

/* ---------- 對話框與按鈕 ---------- */
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
let newKeep=false;
let newBlank=false;
function openNew(keep){if(keep===true)return psCanvasOps.sizeUI();newKeep=keep||false;newBlank=false;{const[w,h]=dimOf();$('#nW').value=w;$('#nH').value=h;}$('#nBg').value=S.doc.bg;$('#nTrans').checked=!S.doc.bgOn;$('#dNew h3').textContent=keep==='scale'?'影像尺寸（只看寬度，高度等比例）':keep?'畫布尺寸（保留圖層）':'新增畫布';$('#nOk').textContent=keep?'套用':'建立';$('#dNew').showModal();}
function openApi(){let c={};try{c=JSON.parse(localStorage.getItem('raby_ps_api')||'{}');}catch(e){}$('#aUrl').value=c.url||'';$('#aField').value=c.field||'image';$('#aHName').value=c.hName||'';$('#aHVal').value=c.hVal||'';$('#dApi').showModal();}
(function initUI(){
  const ps=$('#nPreset');ps.append(new Option('自訂',''));PRESETS.forEach(([n,w,h])=>ps.append(new Option(n,w+'x'+h)));ps.onchange=()=>{if(ps.value){const[w,h]=ps.value.split('x');$('#nW').value=w;$('#nH').value=h;}};
  $('#nOk').onclick=()=>{const w=clamp(parseInt($('#nW').value)||1080,1,40000),h=clamp(parseInt($('#nH').value)||1080,1,40000);
    if(window.psTabs)psTabs.fresh();S.layers=[];S.sel=null;cache.clear();S.noWelcome=newBlank;
    S.doc={...lightDoc(w,h),bg:$('#nBg').value,bgOn:!$('#nTrans').checked,user:true};$('#dNew').close();commit();buildProps();fit();if(outK()>1)toast(lightMsg());};
  $('#aOk').onclick=()=>{localStorage.setItem('raby_ps_api',JSON.stringify({url:$('#aUrl').value.trim(),field:$('#aField').value.trim()||'image',hName:$('#aHName').value.trim(),hVal:$('#aHVal').value}));$('#dApi').close();toast('已儲存');};
  $('#eQ').oninput=()=>$('#eQV').textContent=$('#eQ').value;$('#eOk').onclick=exportImage;
  const tb=$('#tools');TOOLS.forEach(([t,g,tip])=>{const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+(ICON[t]||'')+'</svg><span>'+(LABEL[t]||'')+'</span>';b.setAttribute('aria-label',tip);b.dataset.t=t;b.title=tip;{const mk=/\(([^)]+)\)\s*$/.exec(tip);if(mk){const i=el('i','kb',mk[1]);b.append(i);}}b.onclick=()=>setTool(t);tb.append(b);});
  $('#bNew').onclick=()=>openNew(false);$('#bOpen').onclick=()=>{if(window.psTabs)psTabs.place=false;$('#fImg').click();};$('#bLoad').onclick=()=>$('#fPrj').click();$('#bSave').onclick=saveProject;$('#bExport').onclick=()=>$('#dExp').showModal();
  $('#bUndo').onclick=undo;$('#bRedo').onclick=redo;$('#bFit').onclick=fit;$('#b100').onclick=()=>setZoom(1);$('#bApi').onclick=openApi;$('#bHelp').onclick=()=>window.rabyShowKeys&&rabyShowKeys();
  $('#fImg').onchange=e=>{const fs=[...e.target.files];e.target.value='';if(window.psTabs)psTabs.picked(fs);else importFiles(fs);};
  $('#fPrj').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{await deserialize(await f.text());toast('專案已開啟');}catch(err){toast('開啟失敗：'+err.message);}};
  $('#lAdd').onclick=()=>{const l=newLayer('image',{bmp:mk(S.doc.w,S.doc.h),w:S.doc.w,h:S.doc.h,name:'空白圖層'});addAbove(l);commit();buildProps();};
  $('#lAdj').onclick=openAdjMenu;$('#lGrp').onclick=()=>{try{makeGroup(selIds().length>1?selIds():null);S.multi=[];commit();buildProps();}catch(e){toast(e.message);}};$('#lDup').onclick=dupLayer;$('#lUp').onclick=()=>moveLayer(1);$('#lDown').onclick=()=>moveLayer(-1);$('#lMerge').onclick=mergeDown;$('#lRas').onclick=rasterize;$('#lDel').onclick=delLayer;
  $('#bCropOk').onclick=applyCrop;$('#bCropNo').onclick=()=>{S.crop=null;$('#cropBar').style.display='none';dirtyView=true;};
  const bind=(id,vid,fn)=>{$(id).oninput=()=>{const v=+$(id).value;if(vid)$(vid).textContent=v;fn(v);dirtyView=true;};};
  $('#oColor').oninput=()=>{S.brush.color=$('#oColor').value;};$('#oColor2').oninput=()=>{S.brush.color2=$('#oColor2').value;};bind('#oSize','#oSizeV',v=>S.brush.size=v);bind('#oOp','#oOpV',v=>S.brush.op=v/100);bind('#oHard','#oHardV',v=>S.brush.hard=v/100);bind('#oTol','#oTolV',v=>S.tol=v);$('#oCont').onchange=()=>S.cont=$('#oCont').checked;
})();
/* 拖放與貼上 */
let dragN=0;
addEventListener('dragenter',e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){dragN++;$('#drop').style.display='grid';}});
addEventListener('dragleave',()=>{dragN=Math.max(0,dragN-1);if(!dragN)$('#drop').style.display='none';});
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();dragN=0;$('#drop').style.display='none';if(e.dataTransfer.files.length)importFiles([...e.dataTransfer.files]);});
addEventListener('paste',e=>{if(/INPUT|TEXTAREA/.test(document.activeElement.tagName))return;const fs=[...e.clipboardData.files].filter(f=>f.type.startsWith('image/'));if(fs.length){e.preventDefault();importFiles(fs);}else if(clip){e.preventDefault();pasteClip();}});
/* 鍵盤 */
addEventListener('keydown',e=>{
  const typing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&document.activeElement.type!=='range'&&document.activeElement.type!=='checkbox';
  const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
  if(mod&&k==='s'){e.preventDefault();saveProject();return;}
  if(typing){if(e.key==='Escape')document.activeElement.blur();return;}
  if(document.querySelector('dialog[open]'))return;
  if(e.code==='Space'){spaceDown=true;e.preventDefault();return;}
  if(e.key==='F7'){e.preventDefault();togglePanel('#layersWrap','圖層');return;}
  if(e.key==='F5'||e.key==='F6'){e.preventDefault();togglePanel('#props','屬性');return;}
  if(e.key==='Tab'&&!mod){e.preventDefault();document.body.classList.toggle('noPanels');setTimeout(()=>{resizeView();fit();},30);toast(document.body.classList.contains('noPanels')?'已隱藏面板（再按 Tab 顯示）':'已顯示面板');return;}
  if(e.key==='Alt'){e.preventDefault();if(ALT_PICK.includes(S.tool))view.style.cursor='crosshair';return;}
  if(mod&&!e.shiftKey&&!e.altKey&&ADJ_KEYS[k]){e.preventDefault();quickAdjust(ADJ_KEYS[k]);return;}
  if(mod&&e.shiftKey&&!e.altKey&&k==='u'){e.preventDefault();quickAdjust('bw');return;}
  if(mod&&!e.shiftKey&&!e.altKey&&k==='g'){e.preventDefault();try{makeGroup(selIds().length>1?selIds():null);S.multi=[];commit();buildLayers();buildProps();toast('已放進群組');}catch(er){toast(er.message);}return;}
  if(mod&&e.altKey&&!e.shiftKey&&k==='g'){e.preventDefault();const l=sel();if(!l)return toast('請先選一個圖層');l.clip=!l.clip;commit();buildProps();toast(l.clip?'已剪裁到下方圖層':'已取消剪裁');return;}
  if(mod&&e.altKey&&!e.shiftKey&&k==='i'){e.preventDefault();openNew('scale');return;}
  if(mod&&e.altKey&&!e.shiftKey&&k==='c'){e.preventDefault();openNew(true);return;}
  if(mod&&e.altKey&&e.shiftKey&&k==='e'){e.preventDefault();if(!S.layers.length)return;const bk=bakeK(),cv=mk(S.doc.w*bk,S.doc.h*bk);renderDoc(cv,bk,false);const n=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,name:'蓋印（合併的複本）'});addAbove(n);commit();buildLayers();buildProps();toast('已把看得到的內容合併成一個新圖層（原圖層保留）');return;}
  if(mod&&e.shiftKey&&!e.altKey&&(k===']'||k==='['||k==='}'||k==='{')){e.preventDefault();for(let i=0;i<200;i++){const b=JSON.stringify(S.layers.map(l=>l.id));moveLayer(k===']'||k==='}'?1:-1);if(JSON.stringify(S.layers.map(l=>l.id))===b)break;}commit();buildLayers();return;}
  if(!mod&&e.altKey&&(k===']'||k==='[')){e.preventDefault();const vis=S.layers.filter(l=>!l.parent||true);const i=vis.findIndex(l=>l.id===S.sel);const j=clamp((i<0?vis.length-1:i)+(k===']'?1:-1),0,vis.length-1);if(vis[j])select(vis[j].id);return;}
  if(!mod&&e.shiftKey&&(k===']'||k==='['||k==='{'||k==='}')){const up=k===']'||k==='}';S.brush.hard=clamp(Math.round((S.brush.hard+(up?.25:-.25))*4)/4,0,1);const h=$('#oHard');if(h){h.value=Math.round(S.brush.hard*100);$('#oHardV').textContent=h.value;}toast('筆刷硬度 '+Math.round(S.brush.hard*100)+'%');return;}
  if((e.key==='Backspace'||e.key==='Delete')&&(e.altKey||mod)&&!S.selA){e.preventDefault();const col=mod?S.brush.color2:S.brush.color;if(psMask.fill(col))return;const l=pixelTarget(true);if(!l)return;editPixels(l,(c,cv)=>{c.fillStyle=col;c.fillRect(0,0,cv.width,cv.height);});commit();buildProps();toast(mod?'已填滿背景色':'已填滿前景色');return;}
  if((e.key==='Backspace'||e.key==='Delete')&&mod&&S.selA){e.preventDefault();const c0=S.brush.color;S.brush.color=S.brush.color2;try{selFill();}finally{S.brush.color=c0;}return;}
  if(!mod&&!e.altKey&&!e.shiftKey&&/^[0-9]$/.test(e.key)&&(S.tool==='brush'||S.tool==='eraser')){S.brush.op=e.key==='0'?1:(+e.key)/10;const o=$('#oOp');if(o){o.value=Math.round(S.brush.op*100);$('#oOpV').textContent=o.value;}toast('筆刷不透明度 '+Math.round(S.brush.op*100)+'%');return;}
  if(!mod&&!e.altKey&&/^[0-9]$/.test(e.key)&&S.tool==='move'){const l=sel();if(l){l.opacity=e.key==='0'?1:(+e.key)/10;commit();buildProps();toast('不透明度 '+Math.round(l.opacity*100)+'%');}return;}
  if(mod){if(k==='z'&&e.altKey){e.preventDefault();undo();return;}if(k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(k==='y'){e.preventDefault();redo();}
    else if(k==='t'&&!e.shiftKey&&!e.altKey){e.preventDefault();const l=sel();if(!l||!boxy(l))return toast('先選一個圖層');setTool('move');dirtyView=true;toast('自由變形：拉控制點縮放（Shift 不等比）、角落外面拖曳旋轉、拖中間移動');}
    else if(k==='j'){e.preventDefault();S.selA?selToLayer(false):dupLayer();}else if(k==='d'){e.preventDefault();selNone();}else if(k==='a'){e.preventDefault();selAll();}else if(k==='i'&&e.shiftKey){e.preventDefault();if(S.selA){S.selA.inv=!S.selA.inv;dirtyView=true;}}else if(k==='e'){e.preventDefault();if(e.shiftKey)mergeVisible();else mergeDown();}
    else if(k==='w'&&e.altKey&&e.shiftKey){e.preventDefault();$('#dExp').showModal();}
    else if(k==='z'&&e.altKey){e.preventDefault();undo();}
    else if(k==='n'&&e.shiftKey){e.preventDefault();$('#lAdd').click();}
    else if(k==='='||k==='+'){e.preventDefault();setZoom(S.zoom*1.25);}else if(k==='-'){e.preventDefault();setZoom(S.zoom/1.25);}
    else if(k===']'){e.preventDefault();moveLayer(1);}else if(k==='['){e.preventDefault();moveLayer(-1);}
    else if(k==='0'){e.preventDefault();fit();}else if(k==='1'){e.preventDefault();setZoom(1);}
    else if(k==='c')copyClip(e.shiftKey);else if(k==='x'&&!e.shiftKey)cutClip();
    return;}
  const map={v:'move',b:'brush',e:'eraser',t:'text',u:'rect',c:'crop',i:'pick',w:'wand',h:'hand',m:'marq',l:'lasso',g:'grad'};
  if(k==='u'&&e.shiftKey){const cyc={ellipse:'poly',poly:'line',line:'rect'};const to=cyc[S.tool]||'ellipse';setTool(to);if(to==='poly'||to==='line')toast(to==='poly'?'多邊形／星形：拖曳畫出，右邊可改邊數和尖度（Shift+U 換下一種）':'直線／箭頭：拖曳畫線，Shift＝每 45 度（Shift+U 換下一種）');return;}if(k==='m'&&e.shiftKey){S.marqEll=!S.marqEll;setTool('marq');toast(S.marqEll?'框選改成橢圓（Shift+M 換回矩形）':'框選改成矩形');return;}if(k==='g'&&e.shiftKey){setTool('bucket');return;}
  if(k==='d'||k==='x'){const a=S.brush.color,b=S.brush.color2;if(k==='d'){S.brush.color='#000000';S.brush.color2='#ffffff';}else{S.brush.color=b;S.brush.color2=a;}const i1=$('#oColor'),i2=$('#oColor2');if(i1)i1.value=S.brush.color;if(i2)i2.value=S.brush.color2;toast(k==='d'?'顏色回到預設：黑色和白色':'已對調兩個顏色');return;}
  if(map[k]&&!e.shiftKey){setTool(map[k]);return;}
  if(k==='['||k===']'){S.brush.size=clamp(Math.round(S.brush.size*(k===']'?1.2:1/1.2))||1,1,400);$('#oSize').value=S.brush.size;$('#oSizeV').textContent=S.brush.size;dirtyView=true;return;}
  if(e.key==='Enter'&&S.crop){applyCrop();return;}
  if(e.key==='Escape'){if(S.pickSel){S.pickSel=null;view.style.cursor='';toast('已取消');return;}if(S.crop){S.crop=null;$('#cropBar').style.display='none';dirtyView=true;}else if(S.selA)selNone();else select(null);return;}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();if(S.selA){e.altKey?selFill():selErase();}else delLayer();return;}
  const l=sel();if(l&&l.type==='group'&&!l.locked&&e.key.startsWith('Arrow')){e.preventDefault();const s=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,dy=e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0;moveGroup(l,dx,dy);dirty();clearTimeout(addEventListener.t);addEventListener.t=setTimeout(commit,400);return;}
  if(boxy(l)&&!l.locked&&e.key.startsWith('Arrow')){e.preventDefault();const s=e.shiftKey?10:1;for(const l of selLayers().filter(o=>boxy(o)&&!o.locked)){if(e.key==='ArrowLeft')l.x-=s;if(e.key==='ArrowRight')l.x+=s;if(e.key==='ArrowUp')l.y-=s;if(e.key==='ArrowDown')l.y+=s;}dirty();refreshProps();clearTimeout(addEventListener.t);addEventListener.t=setTimeout(commit,400);}
});
addEventListener('keyup',e=>{if(e.code==='Space')spaceDown=false;if(e.key==='Alt'&&view.style.cursor==='crosshair'&&!S.pickSel)view.style.cursor='';});
addEventListener('blur',()=>{spaceDown=false;if(view.style.cursor==='crosshair'&&!S.pickSel)view.style.cursor='';});
/* 下拉選單、數字欄改完就把焦點還給畫面，快捷鍵才不會失效 */
document.addEventListener('change',e=>{const t=e.target;if(t&&(t.tagName==='SELECT'||t.type==='color'||t.type==='checkbox'))setTimeout(()=>t.blur(),0);},true);
const ADJ_KEYS={l:'lv',m:'cv',u:'hs',b:'cb',i:'inv'};
function quickAdjust(k){try{addAdjust(k);commit();buildLayers();buildProps();toast('已加「'+ADJ[k].n+'」調整圖層（不會改到原圖，可隨時改或刪）');}catch(er){toast(er.message);}}
function togglePanel(q,n){const el2=$(q);if(!el2)return;const off=el2.style.display==='none';el2.style.display=off?'':'none';toast((off?'顯示':'隱藏')+n+'面板');}
window.RABY_BTNKEYS=[['#bOpen','Ctrl+O','ctrl+o'],['#bLoad','Ctrl+Alt+O','ctrl+alt+o'],['#bNew','Ctrl+Alt+N','ctrl+alt+n'],['#bSave','Ctrl+S'],['#bExport','Ctrl+Alt+Shift+S'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bFit','Ctrl+0'],['#b100','Ctrl+1'],['#bHelp','?'],['#aiCmdGo','/'],['#lAdd','Ctrl+Shift+N'],['#lDup','Ctrl+J'],['#lUp','Ctrl+]'],['#lDown','Ctrl+['],['#lMerge','Ctrl+E'],['#lDel','Delete'],['#bCropOk','Enter'],['#bCropNo','Esc']];
window.RABY_KEYS=[['Ctrl+R','尺標（從尺標往畫面拖＝拉出參考線，拖回尺標＝刪掉）'],['Ctrl+;','顯示／隱藏參考線'],['F9','步驟記錄（點一下回到之前任何一步）'],['V B E T','移動、筆刷、橡皮擦、文字（跟 Photoshop 一樣）'],['M L W C I H','選取框、套索、魔術棒、裁切、滴管、手形'],['U／Shift+U','矩形／橢圓'],['G／Shift+G','漸層／油漆桶'],['D／X','預設顏色（黑白）／對調兩個顏色'],['[ ]','筆刷變小、變大'],['/','跳到「叫 AI 改」輸入框（我們獨有）'],['Ctrl+O／Ctrl+Alt+O','匯入圖片／開啟專案'],['Ctrl+Alt+N','新增畫布（瀏覽器會佔用 Ctrl+N）'],['Ctrl+Shift+N／Ctrl+Alt+Shift+N','新增空白圖層'],['Ctrl+G／Ctrl+Shift+G','群組／解散群組'],['Ctrl+,／Ctrl+/','隱藏圖層／鎖定圖層'],['Ctrl+B／Ctrl+Alt+Shift+B','色彩平衡／黑白'],['Ctrl+Shift+L／Ctrl+Shift+B','自動色調／自動色彩'],['Ctrl+C／X／V、Ctrl+Shift+C','拷貝／剪下／貼上（有選取範圍只拿裡面）、拷貝合併的畫面'],['Ctrl+Alt+A','選取全部圖層'],['空白鍵＋拖曳','移動畫面'],['Delete／Backspace','刪除圖層或選取範圍的內容（Alt＋＝填前景色）'],['Ctrl+Z／Ctrl+Shift+Z／Ctrl+Alt+Z','復原／重做／再往前一步'],['Ctrl+J','複製圖層'],['Ctrl+D／Ctrl+A／Ctrl+Shift+I','取消選取／全選／反向選取'],['Ctrl+E／Ctrl+Shift+E','向下合併／合併所有看得到的圖層'],['Ctrl+0／Ctrl+1','符合視窗／100%'],['Ctrl+＋／Ctrl+－','放大／縮小'],['Ctrl+] ／Ctrl+[','圖層上移／下移'],['方向鍵','微調圖層位置（Shift 一次 10 格）'],['Ctrl+S／Ctrl+Shift+S','儲存專案'],['Ctrl+Alt+Shift+W','匯出圖片'],['F7／F5','顯示／隱藏圖層面板／屬性面板'],['Tab','隱藏左右面板，只看畫面'],['畫筆時按住 Alt 點畫面','暫時變滴管吸顏色（油漆桶、漸層、文字、形狀也可以）'],['Ctrl+L／M／U／B／I','直接調這張圖：色階／曲線／色相飽和度／色溫／反相（要另外一層請按「＋調整」）'],['Ctrl+Shift+U','這張圖變黑白'],['Ctrl+G／Ctrl+Alt+G','放進群組／剪裁到下方圖層'],['Ctrl+Alt+I／Ctrl+Alt+C','影像尺寸／畫布尺寸'],['Ctrl+Shift+Alt+E','把看得到的內容蓋印成新圖層'],['Ctrl+Shift+] ／[','圖層移到最上面／最下面'],['Alt+] ／Alt+[','選上一個／下一個圖層'],['Shift+] ／Shift+[','筆刷變硬／變軟'],['Alt+Delete／Ctrl+Delete','填滿前景色／背景色'],['移動工具時按 1～9、0','圖層不透明度 10%～90%、100%'],['不能一樣的','Ctrl+T 自由變形、Ctrl+N、Ctrl+W 被瀏覽器佔用，改用拖曳控制點／Ctrl+Alt+N'],['按住 Ctrl','任何工具暫時變成移動（放開回原工具）'],['Alt＋拖曳（移動工具）','複製一份圖層'],['Alt＋拖控制點','從中心縮放'],['Alt（矩形、橢圓）','從中心往外畫'],['Shift＋點（筆刷、橡皮擦）','從上一筆畫直線'],['Alt＋右鍵拖曳','筆刷大小（左右）、硬度（上下）'],['數字鍵（筆刷）','筆刷不透明度 10%-100%'],['Shift／Alt＋拖曳（選取框、套索）','加入／減去選取範圍'],['Shift+M','選取框換成矩形／橢圓'],['滾輪／Shift＋滾輪','上下／左右捲動畫面'],['Ctrl 或 Alt＋滾輪','縮放']];
addEventListener('beforeunload',e=>{if(S.layers.length&&!db){e.preventDefault();e.returnValue='';}});
new ResizeObserver(resizeView).observe($('#stage'));
/* 啟動 */
(async()=>{resizeView();setTool('move');await openDB();let ok=false;const auto=await psTabs.boot(await loadAuto());
  if(auto){try{await deserialize(auto);ok=true;if(S.layers.length)toast('已還原上次的工作（按「新增」可重新開始）');}catch(e){}}
  if(!ok){commit();buildProps();fit();}
  psTabs.start();requestAnimationFrame(frame);})();
window.__ps={addAdjust,makeGroup,ungroup,renderList,selModify,selByColor,selSave,selLoad,renderDoc,mk,openPsd,applySpec,TPL,aiDesign,showWelcome,selAll,selErase,selFill,selToLayer,applyGradient,floodFill,scaleDoc,rotateDoc,buildProps,S,commit,addImage,serialize,deserialize,setTool,sel,exportImage,floodErase};

/* v41：尺標與參考線（shared/rulers.js） */
(function attachR(){if(!window.rabyRulers)return setTimeout(attachR,50);rabyRulers.attach({stage:$('#stage'),coordEl:()=>view,view:()=>({zoom:S.zoom,panX:S.panX,panY:S.panY}),guides:()=>S.doc.guides||[],
  set:(arr,lab)=>{S.doc={...S.doc,guides:arr};S._lbl=lab;commit();},canGrab:()=>S.tool==='move'&&!spaceDown,toast});})();
reg('guide.add','新增參考線','x 或 y（畫布像素；x＝直線、y＝橫線）',a=>{const g=[...(S.doc.guides||[])];if(a.x!=null)g.push({o:'v',p:+a.x});if(a.y!=null)g.push({o:'h',p:+a.y});if(g.length===(S.doc.guides||[]).length)throw new Error('要給 x 或 y');S.doc={...S.doc,guides:g};if(window.rabyRulers)rabyRulers.toggleGuides(true);});
reg('guide.clear','清除所有參考線','',()=>{S.doc={...S.doc,guides:[]};});
reg('view.rulers','顯示／隱藏尺標','show（true／false，不給＝切換）',a=>window.rabyRulers&&rabyRulers.toggleRulers(a.show));

/* v41：修圖三支筆（學專業軟體的仿製印章、修復筆刷、污點修復）：
   S 仿製印章：先 Alt 點要複製的地方，再在要蓋掉的地方刷；Shift+J 修復筆刷：一樣先 Alt 點來源，刷完會自動配合周圍的明暗顏色；
   J 污點修復：直接刷過斑點／雜物，放開就用周圍顏色補（跟「移除圈起來的東西」同一套，不是 AI，花紋複雜的地方會糊）。
   都只改目前這一張圖片圖層，大小、硬度用筆刷的設定。來源跟著筆走（對齊模式），重新 Alt 點才換來源。 */
function strokeMask(st){const l=st.l,w=l.bmp.width,h=l.bmp.height,k=w/l.w,b=S.brush,m=mk(w,h),c=m.getContext('2d');clipSel(c,l);c.strokeStyle='#fff';c.lineCap=c.lineJoin='round';c.lineWidth=Math.max(1,b.size*k);
  const soft=(1-b.hard)*b.size*k/4;if(soft>.3){c.filter=`blur(${soft}px)`;c.lineWidth=Math.max(1,b.size*k-soft*2);}
  c.beginPath();c.moveTo(st.pts[0].x,st.pts[0].y);if(st.pts.length===1)c.lineTo(st.pts[0].x+.01,st.pts[0].y);for(let i=1;i<st.pts.length;i++)c.lineTo(st.pts[i].x,st.pts[i].y);c.stroke();return m;}
/* 仿製／修復拖曳中只重畫「這次新筆畫附近」的一小塊（以前每動一下就整張重算遮罩和整張圖，大照片會很卡） */
function cloneStep(st,full){const l=st.l,w=l.bmp.width,h=l.bmp.height,k=w/l.w,b=S.brush,soft=(1-b.hard)*b.size*k/4,rad=b.size*k/2+soft*3+3,P=st.pts,n=P.length;
  if(!st.mask){st.mask=mk(w,h);st.done=0;}
  const a=P[Math.max(0,n-2)],z=P[n-1];let x0=Math.floor(Math.min(a.x,z.x)-rad),y0=Math.floor(Math.min(a.y,z.y)-rad),x1=Math.ceil(Math.max(a.x,z.x)+rad),y1=Math.ceil(Math.max(a.y,z.y)+rad);
  if(full){x0=0;y0=0;x1=w;y1=h;}x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(w,x1);y1=Math.min(h,y1);const rw=x1-x0,rh=y1-y0;if(rw<1||rh<1)return;
  /* 遮罩：這一塊清掉，把碰得到這一塊的筆畫段重畫（結果跟整條重畫一樣） */
  const c=st.mask.getContext('2d');c.save();c.beginPath();c.rect(x0,y0,rw,rh);c.clip();c.clearRect(x0,y0,rw,rh);clipSel(c,l);c.strokeStyle='#fff';c.lineCap=c.lineJoin='round';c.lineWidth=Math.max(1,b.size*k);if(soft>.3){c.filter=`blur(${soft}px)`;c.lineWidth=Math.max(1,b.size*k-soft*2);}
  c.beginPath();const hit=(p,q)=>Math.max(p.x,q.x)+rad>=x0&&Math.min(p.x,q.x)-rad<=x1&&Math.max(p.y,q.y)+rad>=y0&&Math.min(p.y,q.y)-rad<=y1;let open=false;
  if(n===1){c.moveTo(P[0].x,P[0].y);c.lineTo(P[0].x+.01,P[0].y);}else for(let i=1;i<n;i++){if(hit(P[i-1],P[i])){if(!open){c.moveTo(P[i-1].x,P[i-1].y);open=true;}c.lineTo(P[i].x,P[i].y);}else open=false;}
  c.stroke();c.restore();
  /* 圖片：這一塊先還原，再蓋上來源×遮罩 */
  const t=mk(rw,rh),tc=t.getContext('2d');if(st.kind==='spot'){tc.fillStyle='#ff4d8d';tc.fillRect(0,0,rw,rh);}else tc.drawImage(st.base,-st.off.x-x0,-st.off.y-y0);tc.globalCompositeOperation='destination-in';tc.drawImage(st.mask,-x0,-y0);
  const o=l.bmp.getContext('2d');o.save();o.setTransform(1,0,0,1,0,0);o.clearRect(x0,y0,rw,rh);o.drawImage(st.base,x0,y0,rw,rh,x0,y0,rw,rh);o.globalAlpha=st.kind==='spot'?.45:b.op;o.drawImage(t,x0,y0);o.restore();
  markBox(l.bmp,st.base,x0,y0,x1,y1);layerDirty(l,x0,y0,x1,y1);}
function paintClone(st){const l=st.l,w=l.bmp.width,h=l.bmp.height,m=strokeMask(st),t=mk(w,h),tc=t.getContext('2d');tc.drawImage(st.base,-st.off.x,-st.off.y);tc.globalCompositeOperation='destination-in';tc.drawImage(m,0,0);
  const c=l.bmp.getContext('2d');c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='copy';c.drawImage(st.base,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=S.brush.op;c.drawImage(t,0,0);c.restore();st.mask=m;dirty();}
function healFinish(st){const l=st.l,w=l.bmp.width,h=l.bmp.height,k=w/l.w,r=Math.max(2,S.brush.size*k*.6),pad=Math.ceil(S.brush.size*k*.5+(1-S.brush.hard)*S.brush.size*k*.75+16);/* v418：只算筆畫本身加一圈邊（以前多算很寬的外圍，大圖放開時會停 0.7～2 秒） */
  let x0=w,y0=h,x1=0,y1=0;st.pts.forEach(q=>{x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);});x0=Math.max(0,Math.floor(x0-pad));y0=Math.max(0,Math.floor(y0-pad));x1=Math.min(w,Math.ceil(x1+pad));y1=Math.min(h,Math.ceil(y1+pad));
  const rw=x1-x0,rh=y1-y0;if(rw<2||rh<2)return;const grab=(src,dx,dy,blur)=>{const c=mk(rw,rh),x=c.getContext('2d',{willReadFrequently:true});if(blur)x.filter=`blur(${r}px)`;x.drawImage(src,-x0+dx,-y0+dy);return x.getImageData(0,0,rw,rh).data;};
  const A=grab(st.base,-st.off.x,-st.off.y),B=grab(st.base,0,0),M=grab(st.mask,0,0),N=rw*rh;
  /* 差值（目的地−來源）在筆刷外面是已知的，裡面用周圍的差值平滑補進去（像專業軟體的修復：只換紋理、明暗顏色跟周圍接上） */
  const D=new Float32Array(N*3),kn=new Uint8Array(N);for(let i=0;i<N;i++){if(M[i*4+3]<8){kn[i]=1;for(let ch=0;ch<3;ch++)D[i*3+ch]=B[i*4+ch]-A[i*4+ch];}}
  {/* 先用「靠近筆刷的外圈」差值的平均當起點，收斂比較快 */const sm=[0,0,0];let n=0;for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++){const i=y*rw+x;if(kn[i]&&(!kn[i-1]||!kn[i+1]||!kn[i-rw]||!kn[i+rw])){for(let ch=0;ch<3;ch++)sm[ch]+=D[i*3+ch];n++;}}
    if(n)for(let i=0;i<N;i++)if(!kn[i])for(let ch=0;ch<3;ch++)D[i*3+ch]=sm[ch]/n;}
  {/* 先在縮小的格子上把差值擴散到收斂（快），再放大回來當起點，最後全尺寸只要少量幾輪修邊 */
    const f=Math.max(1,Math.ceil(Math.max(rw,rh)/160));if(f>1){const sw=Math.ceil(rw/f),sh=Math.ceil(rh/f),G=new Float32Array(sw*sh*3),gk=new Uint8Array(sw*sh),cn=new Uint16Array(sw*sh);
      for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const i=y*rw+x;if(!kn[i])continue;const g=Math.floor(y/f)*sw+Math.floor(x/f);cn[g]++;for(let ch=0;ch<3;ch++)G[g*3+ch]+=D[i*3+ch];}
      for(let g=0;g<sw*sh;g++){if(cn[g]*2>=f*f){gk[g]=1;for(let ch=0;ch<3;ch++)G[g*3+ch]/=cn[g];}else{for(let ch=0;ch<3;ch++)G[g*3+ch]=cn[g]?G[g*3+ch]/cn[g]:D[0]*0;}}
      {const sm=[0,0,0];let m=0;for(let g=0;g<sw*sh;g++)if(gk[g]){for(let ch=0;ch<3;ch++)sm[ch]+=G[g*3+ch];m++;}if(m)for(let g=0;g<sw*sh;g++)if(!gk[g])for(let ch=0;ch<3;ch++)G[g*3+ch]=sm[ch]/m;}
      for(let it=0;it<Math.max(200,Math.max(sw,sh)*3);it++)for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const g=y*sw+x;if(gk[g])continue;for(let ch=0;ch<3;ch++){let t=0,c=0;if(x>0){t+=G[(g-1)*3+ch];c++;}if(x<sw-1){t+=G[(g+1)*3+ch];c++;}if(y>0){t+=G[(g-sw)*3+ch];c++;}if(y<sh-1){t+=G[(g+sw)*3+ch];c++;}G[g*3+ch]=t/c;}}
      for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const i=y*rw+x;if(kn[i])continue;const gx=Math.min(sw-1,Math.max(0,(x+.5)/f-.5)),gy=Math.min(sh-1,Math.max(0,(y+.5)/f-.5)),ax=Math.floor(gx),ay=Math.floor(gy),bx=Math.min(sw-1,ax+1),by=Math.min(sh-1,ay+1),fx=gx-ax,fy=gy-ay;
        for(let ch=0;ch<3;ch++)D[i*3+ch]=(G[(ay*sw+ax)*3+ch]*(1-fx)+G[(ay*sw+bx)*3+ch]*fx)*(1-fy)+(G[(by*sw+ax)*3+ch]*(1-fx)+G[(by*sw+bx)*3+ch]*fx)*fy;}}
    var passes=f>1?Math.min(24,f*6):Math.min(500,Math.max(60,Math.max(rw,rh)*2));}
  /* v418：先列出筆畫裡面的點，只跑那些（結果一樣，不用每一輪掃整塊） */
  {const U=[],r3=rw*3;for(let y=1;y<rh-1;y++)for(let x=1;x<rw-1;x++){const i=y*rw+x;if(!kn[i])U.push(i*3);}const Q=Int32Array.from(U),nQ=Q.length;
  for(let it=0;it<passes;it++)for(let q=0;q<nQ;q++){const j=Q[q];D[j]=(D[j-3]+D[j+3]+D[j-r3]+D[j+r3])/4;D[j+1]=(D[j-2]+D[j+4]+D[j+1-r3]+D[j+1+r3])/4;D[j+2]=(D[j-1]+D[j+5]+D[j+2-r3]+D[j+2+r3])/4;}}
  const out=l.bmp.getContext('2d'),id=out.getImageData(x0,y0,rw,rh),d=id.data,op=S.brush.op;
  for(let i=0;i<N;i++){const j=i*4,a=M[j+3]/255*op;if(!a){d[j]=B[j];d[j+1]=B[j+1];d[j+2]=B[j+2];d[j+3]=B[j+3];continue;}for(let ch=0;ch<3;ch++){const v=A[j+ch]+D[i*3+ch];d[j+ch]=B[j+ch]*(1-a)+clamp(v,0,255)*a;}d[j+3]=B[j+3]*(1-a)+A[j+3]*a;}
  out.putImageData(id,x0,y0);dirty();}
/* 液化（v44）：推、膨脹、縮攏、旋轉、還原。用一張「位移場」（每格記錄要從原圖哪裡取色）做，
   預覽用縮小版（長邊最多 900），按套用時用原圖解析度重新取樣一次。 */
function liqStart(){let l=sel();if(!boxy(l))return toast('先選一個圖片圖層');if(l.locked)return toast('這層鎖住了');
  if(l.type!=='image'){const n=layerToImage(l);S.layers[idxOf(l)]=n;cache.delete(n.id);l=n;toast('文字／形狀已轉成圖片才能液化（Ctrl+Z 可還原）');}
  const src=(l.sf&&l.sf.length)?filtered(l):l.bmp,BW=src.width,BH=src.height,k=Math.min(1,900/Math.max(BW,BH)),fw=Math.max(2,Math.round(BW*k)),fh=Math.max(2,Math.round(BH*k)),pv=mk(fw,fh);pv.getContext('2d').drawImage(src,0,0,fw,fh);
  S.liq={id:l.id,src,k,fw,fh,fx:new Float32Array(fw*fh),fy:new Float32Array(fw*fh),pd:pv.getContext('2d').getImageData(0,0,fw,fh).data,out:mk(fw,fh),tool:S.liqTool||'push',size:S.liqSize||Math.round(Math.min(l.w,l.h)/6),str:S.liqStr||50,vis:l.visible};
  l.visible=false;liqRender();liqBar();setTool('move');dirty();}
function liqBar(){let b=$('#liqBar');if(!b){b=el('div','');b.id='liqBar';b.style.cssText='position:fixed;left:50%;top:110px;transform:translateX(-50%);z-index:55;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:12px;padding:6px 10px;display:flex;gap:6px;align-items:center;color:var(--tx,#eee);font-size:13px;box-shadow:0 6px 24px #0006;flex-wrap:wrap;max-width:92vw';document.body.append(b);}
  b.textContent='';const L=S.liq;b.append(el('b','','液化'));
  [['push','推（拖曳）'],['bloat','膨脹'],['pucker','縮攏'],['twirl','旋轉'],['restore','還原筆']].forEach(([t,n])=>{const x=el('button',L.tool===t?'pri':'',n);x.onclick=()=>{L.tool=S.liqTool=t;liqBar();};b.append(x);});
  const rg=(lab,key,mn,mx,save)=>{const w=el('label','');w.style.cssText='display:flex;gap:4px;align-items:center';const r=el('input');r.type='range';r.min=mn;r.max=mx;r.value=L[key];r.style.width='90px';r.oninput=()=>{L[key]=+r.value;S[save]=L[key];};r.onchange=()=>r.blur();w.append(lab,r);b.append(w);};
  rg('大小','size',4,Math.max(400,Math.round(Math.max(S.doc.w,S.doc.h)/2)),'liqSize');rg('力道','str',1,100,'liqStr');
  const ok=el('button','pri','套用 Enter');ok.onclick=()=>liqApply();const no=el('button','','取消 Esc');no.onclick=()=>liqEnd(true);const rs=el('button','','全部還原');rs.onclick=()=>{L.fx.fill(0);L.fy.fill(0);liqRender();};b.append(rs,ok,no);b.style.display='flex';}
function liqRender(){const L=S.liq,{fw,fh,fx,fy,pd}=L,c=L.out.getContext('2d'),id=c.createImageData(fw,fh),o=id.data;
  for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){const i=y*fw+x;let sx=x+fx[i],sy=y+fy[i];sx=Math.max(0,Math.min(fw-1.001,sx));sy=Math.max(0,Math.min(fh-1.001,sy));const ix=sx|0,iy=sy|0,ax=sx-ix,ay=sy-iy,a0=(iy*fw+ix)*4,a1=a0+4,a2=a0+fw*4,a3=a2+4,q=i*4;
    for(let k=0;k<4;k++)o[q+k]=(pd[a0+k]*(1-ax)+pd[a1+k]*ax)*(1-ay)+(pd[a2+k]*(1-ax)+pd[a3+k]*ax)*ay;}
  c.putImageData(id,0,0);dirtyView=true;}
function liqStroke(l,p0,p1){/* p0,p1：畫布座標；換成位移場的格子座標 */const L=S.liq,a=docToBmp(l,p0),b=docToBmp(l,p1),sc=L.k,ax=a.x*sc,ay=a.y*sc,bx=b.x*sc,by=b.y*sc,vx=bx-ax,vy=by-ay;
  const R=Math.max(1.5,L.size/2*(L.src.width/l.w)*sc),R2=R*R,st=L.str/100,{fw,fh,fx,fy}=L,x0=Math.max(0,Math.floor(bx-R)),x1=Math.min(fw-1,Math.ceil(bx+R)),y0=Math.max(0,Math.floor(by-R)),y1=Math.min(fh-1,Math.ceil(by+R));
  const ox=fx.slice(),oy=fy.slice();
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const dx=x-bx,dy=y-by,d2=dx*dx+dy*dy;if(d2>=R2)continue;const w0=1-d2/R2,t=Math.sqrt(d2/R2),w=L.tool==='push'?w0*w0:1-t*t*(3-2*t),i=y*fw+x;
    if(L.tool==='push'){const w2=w*Math.min(1,st*1.6);/* 從往回推的位置取原本的位移（位移場跟著一起被推） */const sx=Math.max(0,Math.min(fw-1,Math.round(x-vx*w2))),sy=Math.max(0,Math.min(fh-1,Math.round(y-vy*w2))),j=sy*fw+sx;fx[i]=ox[j]-vx*w2+(sx-(x-vx*w2));fy[i]=oy[j]-vy*w2+(sy-(y-vy*w2));}
    else if(L.tool==='bloat'||L.tool==='pucker'){const s2=(L.tool==='bloat'?1:-1)*w*st*.08;fx[i]-=dx*s2;fy[i]-=dy*s2;}
    else if(L.tool==='twirl'){const an=w*st*.06,c=Math.cos(an),sn=Math.sin(an);fx[i]+=(dx*c-dy*sn)-dx;fy[i]+=(dx*sn+dy*c)-dy;}
    else if(L.tool==='restore'){const r=1-w*st*.25;fx[i]*=r;fy[i]*=r;}}
  liqRender();}
function liqEnd(cancel){const L=S.liq;if(!L)return;S.liq=null;const l=S.layers.find(x=>x.id===L.id);if(l)l.visible=L.vis;if($('#liqBar'))$('#liqBar').style.display='none';dirty();if(cancel){restore(hi);if(S.layers.some(x=>x.id===L.id)){S.sel=L.id;buildLayers();buildProps();}}}
/* v56：只算有被推動的範圍（以前整張每個像素都算，8000×6000 要 3 秒） */
function liqApply(){const L=S.liq;if(!L)return;const l=S.layers.find(x=>x.id===L.id);const src=L.src,W=src.width,H=src.height,{fw,fh,fx,fy,k}=L;
  let gx0=fw,gy0=fh,gx1=-1,gy1=-1,md=0;for(let j=0;j<fh;j++)for(let i=0;i<fw;i++){const q=j*fw+i,a=Math.abs(fx[q]),b=Math.abs(fy[q]);if(a>1e-3||b>1e-3){if(i<gx0)gx0=i;if(i>gx1)gx1=i;if(j<gy0)gy0=j;if(j>gy1)gy1=j;md=Math.max(md,a,b);}}
  const o=cloneCv(src);
  if(gx1>=0){const X0=Math.max(0,Math.floor((gx0-2)/k)),Y0=Math.max(0,Math.floor((gy0-2)/k)),X1=Math.min(W,Math.ceil((gx1+3)/k)),Y1=Math.min(H,Math.ceil((gy1+3)/k)),D=Math.ceil(md/k)+2;
    const SX0=Math.max(0,X0-D),SY0=Math.max(0,Y0-D),SX1=Math.min(W,X1+D),SY1=Math.min(H,Y1+D),SW=SX1-SX0,sd=src.getContext('2d').getImageData(SX0,SY0,SW,SY1-SY0).data,RW=X1-X0,RH=Y1-Y0,oc=o.getContext('2d'),id=oc.createImageData(RW,RH),od=id.data;
    const field=(F,x,y)=>{x=Math.max(0,Math.min(fw-1.001,x));y=Math.max(0,Math.min(fh-1.001,y));const ix=x|0,iy=y|0,ax=x-ix,ay=y-iy,i=iy*fw+ix;return(F[i]*(1-ax)+F[i+1]*ax)*(1-ay)+(F[i+fw]*(1-ax)+F[i+fw+1]*ax)*ay;};
    for(let y=Y0;y<Y1;y++)for(let x=X0;x<X1;x++){const gx=(x+.5)*k-.5,gy=(y+.5)*k-.5;let sx=x+field(fx,gx,gy)/k,sy=y+field(fy,gx,gy)/k;sx=Math.max(SX0,Math.min(SX1-1.001,Math.min(W-1.001,sx)));sy=Math.max(SY0,Math.min(SY1-1.001,Math.min(H-1.001,sy)));
      const ix=(sx|0)-SX0,iy=(sy|0)-SY0,ax=sx-(sx|0),ay=sy-(sy|0),a0=(iy*SW+ix)*4,a1=a0+4,a2=a0+SW*4,a3=a2+4,q=((y-Y0)*RW+x-X0)*4;for(let c=0;c<4;c++)od[q+c]=(sd[a0+c]*(1-ax)+sd[a1+c]*ax)*(1-ay)+(sd[a2+c]*(1-ax)+sd[a3+c]*ax)*ay;}
    oc.putImageData(id,X0,Y0);}
  S.liq=null;if($('#liqBar'))$('#liqBar').style.display='none';if(l){l.visible=L.vis;l.bmp=o;delete l.sf;}S._lbl='液化';commit();buildProps();}
function drawLiq(c){const L=S.liq,l=S.layers.find(x=>x.id===L.id);if(!l)return;c.save();c.translate(S.panX,S.panY);c.scale(S.zoom,S.zoom);c.translate(l.x,l.y);c.rotate(l.rot);c.scale(l.flipX?-1:1,l.flipY?-1:1);c.globalAlpha=l.opacity;
  c.imageSmoothingEnabled=true;c.drawImage(L.out,-l.w/2,-l.h/2,l.w,l.h);c.restore();if(mouse){c.strokeStyle='#fff';c.lineWidth=1;c.beginPath();c.arc(mouse.x,mouse.y,Math.max(2,L.size*S.zoom/2),0,7);c.stroke();c.strokeStyle='#0008';c.beginPath();c.arc(mouse.x,mouse.y,Math.max(2,L.size*S.zoom/2)+1,0,7);c.stroke();}}
(function(){let ld=null,hold=null;
  view.addEventListener('pointerdown',e=>{if(!S.liq||e.button)return;e.preventDefault();e.stopImmediatePropagation();const l=S.layers.find(x=>x.id===S.liq.id);if(!l)return;ld={l,last:toDoc(e)};try{view.setPointerCapture(e.pointerId);}catch(er){}
    if(S.liq.tool!=='push'){const step=()=>{if(!ld)return;liqStroke(ld.l,ld.last,ld.last);hold=setTimeout(step,40);};step();}},true);
  view.addEventListener('pointermove',e=>{if(!S.liq)return;const r=view.getBoundingClientRect();mouse={x:e.clientX-r.left,y:e.clientY-r.top};dirtyView=true;if(!ld)return;e.stopImmediatePropagation();const p=toDoc(e);
    if(S.liq.tool==='push'){const d=Math.hypot(p.x-ld.last.x,p.y-ld.last.y),stp=Math.max(1,S.liq.size/8);if(d<stp)return;liqStroke(ld.l,ld.last,p);}ld.last=p;},true);
  view.addEventListener('pointerup',e=>{if(!ld)return;e.stopImmediatePropagation();ld=null;clearTimeout(hold);},true);
  addEventListener('keydown',e=>{if(!S.liq)return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='range')return;
    if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();liqApply();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();liqEnd(true);}
    else if(e.key===']'||e.key==='['){e.preventDefault();e.stopImmediatePropagation();S.liq.size=S.liqSize=Math.max(4,Math.round(S.liq.size*(e.key===']'?1.15:1/1.15)));liqBar();dirtyView=true;}
    else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key.toLowerCase()==='x'){e.preventDefault();e.stopImmediatePropagation();}
    else if(!e.ctrlKey&&!e.metaKey&&!e.altKey){const m={w:'push',b:'bloat',s:'pucker',c:'twirl',r:'restore'}[e.key.toLowerCase()];if(m){e.preventDefault();e.stopImmediatePropagation();S.liq.tool=S.liqTool=m;liqBar();}}},true);
  addEventListener('keydown',e=>{if(S.liq)return;const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='x'){e.preventDefault();e.stopImmediatePropagation();liqStart();}},true);})();
/* 快速選取（v44）：像筆刷一樣刷過要選的東西，會沿著顏色邊緣自己長出去。Alt 刷＝減掉。結果是點陣選取範圍。 */
(function(){const T=['qsel','快速選取 (Shift+W)','<path d="M5 15c2-1 2-4 4-5s4 1 5-1"/><path d="M12.5 3.5l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.8 1 .3-2-1.5-1.4 2-.3z"/>','快選','用刷的：刷過要選的東西，會沿著邊緣自動長出範圍；按住 Alt 刷＝減掉；筆刷大小用上方的設定'];
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="lasso"]');TOOLS.push([T[0],'',T[1]]);ICON[T[0]]=T[2];LABEL[T[0]]=T[3];if(typeof HINTS!=='undefined')HINTS[T[0]]=T[4];
  if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+T[2]+'</svg><span>'+T[3]+'</span>';b.dataset.t=T[0];b.title=T[1]+'：'+T[4];b.setAttribute('aria-label',T[1]);b.append(el('i','kb','Shift+W'));b.onclick=()=>{setTool('qsel');toast(T[4]);};after?after.after(b):tb.append(b);}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.shiftKey&&e.key.toLowerCase()==='w'){e.preventDefault();e.stopImmediatePropagation();setTool('qsel');toast(T[4]);}},true);
  let st=null,tm=0;
  view.addEventListener('pointerdown',e=>{if(S.tool!=='qsel'||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();
    const W=S.doc.w,H=S.doc.h,k=Math.min(1,Math.sqrt(4e6/(W*H))),w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k)),cv=mk(w,h);renderDoc(cv,k,true);
    st={k,w,h,d:cv.getContext('2d').getImageData(0,0,w,h).data,pts:[toDoc(e)],sub:e.altKey,base:S.selA?selToCv():null};try{view.setPointerCapture(e.pointerId);}catch(er){}grow(true);},true);
  view.addEventListener('pointermove',e=>{if(!st)return;e.stopImmediatePropagation();st.pts.push(toDoc(e));const n=performance.now();if(n-tm>70){tm=n;grow(true);}},true);
  view.addEventListener('pointerup',e=>{if(!st)return;e.stopImmediatePropagation();grow(false);st=null;},true);
  function grow(live){const{k,w,h,d,pts}=st,r=Math.max(2,S.brush.size*k/2),seen=new Uint8Array(w*h),q=[];let sr=0,sg=0,sb=0,sq=0,n=0;
    const add=p=>{if(seen[p])return;seen[p]=1;q.push(p);const i=p*4;sr+=d[i];sg+=d[i+1];sb+=d[i+2];sq+=d[i]*d[i]+d[i+1]*d[i+1]+d[i+2]*d[i+2];n++;};
    for(const p0 of pts){const cx=p0.x*k,cy=p0.y*k;for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(h-1,cy+r);y++)for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(w-1,cx+r);x++)if((x-cx)**2+(y-cy)**2<=r*r)add(y*w+x);}
    if(!n)return;const mr=sr/n,mg=sg/n,mb=sb/n,vr=Math.max(0,sq/n-(mr*mr+mg*mg+mb*mb)),tol=Math.max(28,Math.min(110,Math.sqrt(vr)*2.2+18)),t2=tol*tol,lim=Math.max(r*8,Math.min(w,h)*.35);
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(p0=>{x0=Math.min(x0,p0.x*k);y0=Math.min(y0,p0.y*k);x1=Math.max(x1,p0.x*k);y1=Math.max(y1,p0.y*k);});x0-=lim;y0-=lim;x1+=lim;y1+=lim;
    for(let qi=0;qi<q.length;qi++){const p=q[qi],px=p%w,py=(p-px)/w,i=p*4;
      for(const np of[px>0?p-1:-1,px<w-1?p+1:-1,py>0?p-w:-1,py<h-1?p+w:-1]){if(np<0||seen[np])continue;const nx=np%w,ny=(np-nx)/w;if(nx<x0||nx>x1||ny<y0||ny>y1)continue;const j=np*4,dr=d[j]-mr,dg=d[j+1]-mg,db=d[j+2]-mb,er=d[j]-d[i],eg=d[j+1]-d[i+1],eb=d[j+2]-d[i+2];
        if(dr*dr+dg*dg+db*db<=t2&&er*er+eg*eg+eb*eb<=Math.max(900,t2*.35)){seen[np]=1;q.push(np);}}}
    const m=mk(w,h),mc=m.getContext('2d'),id=mc.createImageData(w,h),o=id.data;for(let p=0;p<w*h;p++)if(seen[p]){o[p*4]=o[p*4+1]=o[p*4+2]=o[p*4+3]=255;}mc.putImageData(id,0,0);
    const out=mk(S.doc.w,S.doc.h),oc=out.getContext('2d');if(st.base)oc.drawImage(st.base,0,0);
    const sm=mk(S.doc.w,S.doc.h),sc=sm.getContext('2d');sc.filter='blur('+Math.max(.8,1/k)+'px)';sc.drawImage(m,0,0,S.doc.w,S.doc.h);sc.filter='none';const sd=sc.getImageData(0,0,sm.width,sm.height);for(let i=3;i<sd.data.length;i+=4)sd.data[i]=sd.data[i]>=128?255:0;sc.putImageData(sd,0,0);
    oc.globalCompositeOperation=st.sub?'destination-out':'source-over';oc.drawImage(sm,0,0);
    if(live){S.selA={kind:'mask',m:out,inv:false};dirtyView=true;}else setMaskSel(out,st.sub?'已從選取範圍減掉':'已選取。繼續刷＝加選，按住 Alt 刷＝減掉；右邊有羽化、擴大縮小');}
})();
/* 濾鏡（v44）：像 Photoshop 的智慧型濾鏡，掛在圖層上 l.sf=[{k,p,on,m}]，隨時可改參數、關掉、刪掉，原圖不會被改；
   m＝套用時的選取範圍（跟 bmp 同尺寸，白＝套用）。「合併到圖片」才真的寫進像素。 */
var FILTERS={
 gblur:{n:'高斯模糊',g:'模糊',p:[['r','強度（像素）',0,250,8,.5]]},
 motion:{n:'動態模糊',g:'模糊',p:[['a','角度',-180,180,0],['d','距離（像素）',1,500,30]]},
 zoom:{n:'放射模糊（衝擊感）',g:'模糊',p:[['amt','強度',1,100,20],['cx','中心 X（%）',0,100,50],['cy','中心 Y（%）',0,100,50]]},
 spin:{n:'旋轉模糊',g:'模糊',p:[['a','角度',1,90,10],['cx','中心 X（%）',0,100,50],['cy','中心 Y（%）',0,100,50]]},
 sharp:{n:'銳利化（遮色片銳利化）',g:'銳利',p:[['amt','強度（%）',1,500,80],['r','範圍（像素）',.1,64,1.5,.1],['th','略過差異小於',0,255,2]]},
 hpass:{n:'高反差保留',g:'銳利',p:[['r','範圍（像素）',.1,250,4,.1]]},
 noise:{n:'增加雜訊（顆粒）',g:'雜訊',p:[['amt','數量（%）',0,100,8,.5],['mono','單色顆粒','chk',true]]},
 pixel:{n:'馬賽克',g:'像素',p:[['c','格子大小',2,200,16]]},
 twirl:{n:'旋轉扭曲',g:'扭曲',p:[['a','角度',-999,999,90],['r','範圍（%）',5,100,70]]},
 sphere:{n:'魚眼／膨脹',g:'扭曲',p:[['amt','強度（負＝內縮）',-100,100,50],['r','範圍（%）',5,100,80]]},
 wave:{n:'波浪',g:'扭曲',p:[['amp','高度（像素）',0,200,12],['len','波長（像素）',4,999,120],['dir','方向','sel','h',[['h','左右波'],['v','上下波'],['b','兩個方向']]]]},
 vign:{n:'暈影（四周變暗）',g:'光線',p:[['amt','強度（負＝變亮）',-100,100,45],['size','中間保留（%）',0,100,55],['soft','柔和度（%）',1,100,60]]},
 edge:{n:'找出邊緣（線稿）',g:'風格化',p:[['amt','強度（%）',10,400,100]]},
 denoise:{n:'減少雜訊（保留邊緣）',g:'雜訊',p:[['amt','強度',1,100,55],['r','範圍（像素）',1,20,3,.5],['keep','保留細節（%）',0,100,20]]},
 median:{n:'中間值（去斑點）',g:'雜訊',p:[['r','範圍（像素）',1,15,2]]},
 skin:{n:'自然修膚（保留毛孔）',g:'人像',p:[['amt','強度（%）',0,100,35],['r','斑點大小（像素）',2,60,8,.5],['tex','保留毛孔紋理（%）',0,100,100],['only','只修皮膚的顏色','chk',true]]},
 shl:{n:'陰影／亮部（暗處拉亮、亮處拉回）',g:'光線',p:[['sh','暗部拉亮（%）',0,100,35],['hi','亮部拉回（%）',0,100,0],['r','範圍（像素）',2,500,40],['col','顏色濃度補償',-100,100,20],['mid','中間調對比',-100,100,0]]},
 lens:{n:'鏡頭模糊（散景）',g:'模糊',p:[['r','光圈大小（像素）',1,120,14,.5],['bright','亮點變光斑（%）',0,100,40],['th','亮點門檻',150,255,215]]},
};
const fdef=a=>a[2]==='chk'||a[2]==='sel'?a[3]:a[4];
function padEdge(src,pad){const W=src.width,H=src.height,o=mk(W+pad*2,H+pad*2),c=o.getContext('2d');c.drawImage(src,pad,pad);
  c.drawImage(src,0,0,W,1,pad,0,W,pad);c.drawImage(src,0,H-1,W,1,pad,H+pad,W,pad);c.drawImage(o,pad,0,1,H+pad*2,0,0,pad,H+pad*2);c.drawImage(o,W+pad-1,0,1,H+pad*2,W+pad,0,pad,H+pad*2);return o;}
function blurCvF(src,r){if(r<=0)return cloneCv(src);const pad=Math.ceil(r*3),p=padEdge(src,pad),o=mk(src.width,src.height),c=o.getContext('2d');c.filter=`blur(${r}px)`;c.drawImage(p,-pad,-pad);c.filter='none';return o;}
function meanOf(src,n,place){/* 把 n 張變化過的圖平均起來（逐張用 1/(i+1) 疊，等於平均） */const pad=Math.ceil(Math.max(src.width,src.height)*.5),p=padEdge(src,Math.min(pad,600)),P=Math.min(pad,600),o=mk(src.width,src.height),c=o.getContext('2d');
  if(n<=8){for(let i=0;i<n;i++){c.save();c.globalAlpha=1/(i+1);place(c,i/(n-1||1),p,P);c.restore();}return o;}
  /* 張數多時 8 位元一直疊會越疊越暗：先每 8 張平均成一張，再把這些平均起來 */
  const groups=[];for(let s=0;s<n;s+=8){const e=Math.min(n,s+8),g=mk(src.width,src.height),gc=g.getContext('2d');for(let i=s;i<e;i++){gc.save();gc.globalAlpha=1/(i-s+1);place(gc,i/(n-1||1),p,P);gc.restore();}groups.push([g,e-s]);}
  let tot=0;for(const[g,k]of groups){tot+=k;c.globalAlpha=k/tot;c.drawImage(g,0,0);}c.globalAlpha=1;return o;}
function pix(src,fn){const W=src.width,H=src.height,c=src.getContext('2d'),a=c.getImageData(0,0,W,H),o=mk(W,H),oc=o.getContext('2d'),b=oc.createImageData(W,H);fn(a.data,b.data,W,H);oc.putImageData(b,0,0);return o;}
function warpPix(src,map){/* 反向取樣：map(x,y)→原圖座標（雙線性） */return pix(src,(A,B,W,H)=>{const q={x:0,y:0};for(let y=0;y<H;y++)for(let x=0;x<W;x++){map(x+.5,y+.5,q);let fx=q.x-.5,fy=q.y-.5;fx=Math.max(0,Math.min(W-1.001,fx));fy=Math.max(0,Math.min(H-1.001,fy));
  const ix=fx|0,iy=fy|0,ax=fx-ix,ay=fy-iy,i0=(iy*W+ix)*4,i1=i0+4,i2=i0+W*4,i3=i2+4,o=(y*W+x)*4;for(let k=0;k<4;k++)B[o+k]=(A[i0+k]*(1-ax)+A[i1+k]*ax)*(1-ay)+(A[i2+k]*(1-ax)+A[i3+k]*ax)*ay;}});}
/* 鏡頭模糊：圓盤平均（亮點先放大）。一列一列往下算，只留用得到的 2ri+1 列累加表；不透明的圖不用算透明度。顯示卡版在 shared/gpuadj.js 的 lens */
function lensOf(A,B,W,H,{ri,span,gain,th,area}){let op=true;for(let i=3;i<A.length;i+=4)if(A[i]!==255){op=false;break;}
  const n=2*ri+1,C=op?3:4,W1=W+1,P=[],X=[],K=new Float64Array(W),O=[],w0=ri+1;/* w0＝左右兩邊要另外處理的寬度 */
  for(let c=0;c<C;c++){P.push(Array.from({length:n},()=>new Float64Array(W1)));O.push(new Float64Array(W));X.push(new Float64Array(n*2));}
  const load=y=>{const k=y%n;for(let x=0,i=y*W*4;x<W;x++,i+=4){const l=A[i]*.299+A[i+1]*.587+A[i+2]*.114;K[x]=(l>th?1+gain*Math.min(1,(l-th)/Math.max(1,255-th)*2):1)*(op?1:A[i+3]/255);}
    for(let c=0;c<C;c++){const p=P[c][k];let t=0;if(c<3)for(let x=0,i=y*W*4+c;x<W;x++,i+=4)p[x+1]=t+=A[i]*K[x];else for(let x=0,i=y*W*4+3;x<W;x++,i+=4)p[x+1]=t+=A[i]/255;X[c][k*2]=p[1];X[c][k*2+1]=t-p[W-1];}};
  for(let y=0;y<Math.min(H,ri);y++)load(y);
  for(let y=0;y<H;y++){if(y+ri<H)load(y+ri);
    for(let c=0;c<C;c++){const o=O[c];o.fill(0);for(let d=0;d<n;d++){const w=span[d],k=Math.min(H-1,Math.max(0,y+d-ri))%n,p=P[c][k],L=X[c][k*2],R=X[c][k*2+1],a=Math.min(W,w0),b=Math.max(a,W-w0);
        const side=(x,e)=>{for(;x<e;x++){const q=x-w,z=x+w+1;o[x]+=(z>W?p[W]+R*(z-W):p[z])-(q<0?L*q:p[q]);}};
        side(0,a);for(let x=a,q=a-w,z=a+w+1;x<b;x++,q++,z++)o[x]+=p[z]-p[q];side(b,W);}}
    const[r,g,u,h]=O;if(op)for(let x=0,i=y*W*4;x<W;x++,i+=4){B[i]=r[x]/area;B[i+1]=g[x]/area;B[i+2]=u[x]/area;B[i+3]=255;}
    else for(let x=0,i=y*W*4;x<W;x++,i+=4){const a=h[x]/area;B[i+3]=Math.round(a*255);if(a>1e-9){B[i]=r[x]/area/a;B[i+1]=g[x]/area/a;B[i+2]=u[x]/area/a;}}}}
/* 中間值：每個顏色取 (2r+1)² 個鄰點的中位數（邊緣只算圖裡面的點）。範圍小：滑動直方圖，記住目前的中位數，下一點只往旁邊挪一點；範圍大：每欄一個直方圖，時間跟範圍無關。顯示卡版在 shared/gpuadj.js 的 median，結果要完全一樣 */
function medianOf(A,B,W,H,r){const N=W*H,S=new Uint8Array(N),D=new Uint8Array(N);
  for(let c=0;c<3;c++){for(let i=0,j=c;i<N;i++,j+=4)S[i]=A[j];(r<4?medSlide:medCols)(S,D,W,H,r);for(let i=0,j=c;i<N;i++,j+=4)B[j]=D[i];}
  for(let j=3;j<N*4;j+=4)B[j]=A[j];}
function medSlide(S,D,W,H,r){const h=new Int32Array(257);
  for(let y=0;y<H;y++){const y0=Math.max(0,y-r)*W,y1=Math.min(H-1,y+r)*W,rows=(y1-y0)/W+1;h.fill(0);let n=0,m=0,lt=0;/* lt＝比 m 小的有幾個 */
    for(let o=y0;o<=y1;o+=W)for(let x=0,e=Math.min(W-1,r);x<=e;x++){h[S[o+x]]++;n++;}
    for(let x=0,d=y*W;x<W;x++){if(x){const xo=x-r-1,xi=x+r;
        if(xo>=0){for(let i=y0+xo,e=y1+xo;i<=e;i+=W){const v=S[i];h[v]--;if(v<m)lt--;}n-=rows;}
        if(xi<W){for(let i=y0+xi,e=y1+xi;i<=e;i+=W){const v=S[i];h[v]++;if(v<m)lt++;}n+=rows;}}
      const half=n>>1;while(lt>half)lt-=h[--m];while(lt+h[m]<=half)lt+=h[m++];D[d+x]=m;}}}
function medCols(S,D,W,H,r){const F=new Uint16Array(W*256),C=new Uint16Array(W*16),f=new Int32Array(256),k=new Int32Array(16),at=new Int32Array(16);/* F、C＝每欄的細、粗直方圖；f、k＝目前視窗的；at＝每一段細的更新到哪一欄 */
  const add=(y,s)=>{for(let x=0,o=y*W;x<W;x++){const v=S[o+x];F[x*256+v]+=s;C[x*16+(v>>4)]+=s;}};
  for(let y=0;y<Math.min(H,r);y++)add(y,1);
  for(let y=0;y<H;y++){if(y+r<H)add(y+r,1);if(y-r-1>=0)add(y-r-1,-1);
    const rows=Math.min(H-1,y+r)-Math.max(0,y-r)+1;k.fill(0);at.fill(-1e6);let n=0;
    for(let x=0,e=Math.min(W,r);x<e;x++){for(let i=0;i<16;i++)k[i]+=C[x*16+i];n+=rows;}
    for(let x=0,d=y*W;x<W;x++){const xi=x+r,xo=x-r-1;
      if(xi<W){for(let i=0,j=xi*16;i<16;i++,j++)k[i]+=C[j];n+=rows;}if(xo>=0){for(let i=0,j=xo*16;i<16;i++,j++)k[i]-=C[j];n-=rows;}
      let t=n>>1,b=0;while(t>=k[b])t-=k[b++];
      const g=b*16,a=at[b];
      if(x-a>r){for(let i=0;i<16;i++)f[g+i]=0;for(let q=Math.max(0,x-r),e=Math.min(W-1,xi);q<=e;q++)for(let i=0,j=q*256+g;i<16;i++,j++)f[g+i]+=F[j];}
      else for(let u=a+1;u<=x;u++){if(u+r<W)for(let i=0,j=(u+r)*256+g;i<16;i++,j++)f[g+i]+=F[j];if(u-r-1>=0)for(let i=0,j=(u-r-1)*256+g;i<16;i++,j++)f[g+i]-=F[j];}
      at[b]=x;let v=g;while(t>=f[v])t-=f[v++];D[d+x]=v;}}}
function runFilter(src,k,p,res){/* res＝圖片像素／畫布像素，讓「像素」參數照畫布大小算 */const W=src.width,H=src.height,R=v=>v*res;
  const gp=(m,u,tex)=>window.rabyGpuAdj?rabyGpuAdj.run(src,{m,u,tex}):null;/* v429：先試顯示卡（shared/gpuadj.js 的 FILT，公式要跟下面一樣），不行再用一般算法 */
  switch(k){
  case'gblur':return blurCvF(src,R(p.r));
  case'motion':{const d=R(p.d),a=p.a*Math.PI/180,n=Math.min(64,Math.max(4,Math.ceil(d/2)));return gp('mean',{n,k:0,v:[d*Math.cos(a),d*Math.sin(a),0]})||meanOf(src,n,(c,t,P,pd)=>{const s=(t-.5)*d;c.drawImage(P,-pd+Math.cos(a)*s,-pd+Math.sin(a)*s);});}
  case'zoom':{const cx=W*p.cx/100,cy=H*p.cy/100,z=p.amt/100*.35,n=Math.min(48,8+p.amt|0);return gp('mean',{n,k:1,v:[cx,cy,z]})||meanOf(src,n,(c,t,P,pd)=>{const k=1+z*t;c.translate(cx,cy);c.scale(k,k);c.translate(-cx,-cy);c.drawImage(P,-pd,-pd);});}
  case'spin':{const cx=W*p.cx/100,cy=H*p.cy/100,a=p.a*Math.PI/180,n=Math.min(64,8+p.a|0);return gp('mean',{n,k:2,v:[cx,cy,a]})||meanOf(src,n,(c,t,P,pd)=>{c.translate(cx,cy);c.rotate((t-.5)*a);c.translate(-cx,-cy);c.drawImage(P,-pd,-pd);});}
  case'sharp':case'hpass':{const b=blurCvF(src,R(p.r)),amt=(p.amt||0)/100,th=p.th||0,g=gp('sharp',{amt,th,hp:k==='hpass'?1:0},[b]);if(g)return g;const bd=b.getContext('2d').getImageData(0,0,W,H).data;
    return pix(src,(A,B)=>{for(let i=0;i<A.length;i+=4){B[i+3]=A[i+3];for(let c=0;c<3;c++){const df=A[i+c]-bd[i+c];B[i+c]=k==='hpass'?128+df:(Math.abs(df)<th?A[i+c]:A[i+c]+df*amt);}}});}
  case'noise':{const amt=p.amt/100*255,mono=p.mono;let sd=12345;const rnd=()=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd/0x7fffffff;},g=()=>(rnd()+rnd()+rnd()-1.5)*1.15;
    return pix(src,(A,B)=>{for(let i=0;i<A.length;i+=4){B[i+3]=A[i+3];if(mono){const v=g()*amt;for(let c=0;c<3;c++)B[i+c]=A[i+c]+v;}else for(let c=0;c<3;c++)B[i+c]=A[i+c]+g()*amt;}});}
  case'pixel':{const c=Math.max(2,R(p.c)),w=Math.max(1,Math.round(W/c)),h=Math.max(1,Math.round(H/c)),t=mk(w,h),tc=t.getContext('2d');tc.imageSmoothingQuality='high';tc.drawImage(src,0,0,w,h);const o=mk(W,H),oc=o.getContext('2d');oc.imageSmoothingEnabled=false;oc.drawImage(t,0,0,W,H);return o;}
  case'twirl':{const cx=W/2,cy=H/2,rr=Math.min(W,H)/2*p.r/100,a=p.a*Math.PI/180;return gp('twirl',{rr,a})||warpPix(src,(x,y,q)=>{const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);if(d>=rr){q.x=x;q.y=y;return;}const t=1-d/rr,th=a*t*t,c=Math.cos(th),s=Math.sin(th);q.x=cx+dx*c-dy*s;q.y=cy+dx*s+dy*c;});}
  case'sphere':{const cx=W/2,cy=H/2,rr=Math.min(W,H)/2*p.r/100,k2=p.amt/100;return gp('sphere',{rr,k:k2})||warpPix(src,(x,y,q)=>{const dx=x-cx,dy=y-cy,d=Math.hypot(dx,dy);if(d>=rr||!d){q.x=x;q.y=y;return;}const t=d/rr,nt=k2>=0?Math.pow(t,1+k2*1.2):Math.pow(t,1/(1-k2*1.2));q.x=cx+dx/d*nt*rr;q.y=cy+dy/d*nt*rr;});}
  case'wave':{const amp=R(p.amp),L=Math.max(1,R(p.len)),dir=p.dir;return gp('wave',{amp,len:L,hx:dir!=='v'?1:0,vy:dir!=='h'?1:0})||warpPix(src,(x,y,q)=>{q.x=x+(dir!=='v'?Math.sin(y/L*Math.PI*2)*amp:0);q.y=y+(dir!=='h'?Math.sin(x/L*Math.PI*2)*amp:0);});}
  case'vign':{const o=cloneCv(src),c=o.getContext('2d'),cx=W/2,cy=H/2,rad=Math.hypot(cx,cy),inner=rad*p.size/100,outer=Math.min(rad*1.2,inner+rad*p.soft/100+1),g=c.createRadialGradient(cx,cy,inner,cx,cy,outer),dark=p.amt>=0;
    g.addColorStop(0,dark?'rgba(0,0,0,0)':'rgba(255,255,255,0)');g.addColorStop(1,dark?`rgba(0,0,0,${p.amt/100})`:`rgba(255,255,255,${-p.amt/100})`);c.globalCompositeOperation='source-atop';c.fillStyle=g;c.fillRect(0,0,W,H);return o;}
  case'edge':{const amt=p.amt/100;return gp('edge',{amt})||pix(src,(A,B,W2,H2)=>{const L=new Float32Array(W2*H2);for(let i=0;i<W2*H2;i++)L[i]=A[i*4]*.299+A[i*4+1]*.587+A[i*4+2]*.114;
    for(let y=0;y<H2;y++)for(let x=0;x<W2;x++){const g=(xx,yy)=>L[Math.min(H2-1,Math.max(0,yy))*W2+Math.min(W2-1,Math.max(0,xx))],gx=g(x+1,y-1)+2*g(x+1,y)+g(x+1,y+1)-g(x-1,y-1)-2*g(x-1,y)-g(x-1,y+1),gy=g(x-1,y+1)+2*g(x,y+1)+g(x+1,y+1)-g(x-1,y-1)-2*g(x,y-1)-g(x+1,y-1),v=255-Math.min(255,Math.hypot(gx,gy)*amt/2),o=(y*W2+x)*4;B[o]=B[o+1]=B[o+2]=v;B[o+3]=A[o+3];}});}
  case'denoise':{/* 導向濾波（自己當導引）：平坦處平均掉雜訊、邊緣附近保留 */const r=Math.max(1,Math.round(R(p.r))),eps=Math.pow(p.amt/100*60,2),keep=p.keep/100;
    return gp('denoise',{r,eps,keep})||pix(src,(A,B,W2,H2)=>{const N=W2*H2,box=(X)=>{/* 積分圖算 (2r+1)² 平均 */const I=new Float64Array((W2+1)*(H2+1));for(let y=0;y<H2;y++){let row=0;for(let x=0;x<W2;x++){row+=X[y*W2+x];I[(y+1)*(W2+1)+x+1]=I[y*(W2+1)+x+1]+row;}}
        const O=new Float32Array(N);for(let y=0;y<H2;y++){const y0=Math.max(0,y-r),y1=Math.min(H2,y+r+1);for(let x=0;x<W2;x++){const x0=Math.max(0,x-r),x1=Math.min(W2,x+r+1);O[y*W2+x]=(I[y1*(W2+1)+x1]-I[y0*(W2+1)+x1]-I[y1*(W2+1)+x0]+I[y0*(W2+1)+x0])/((x1-x0)*(y1-y0));}}return O;};
      for(let c=0;c<3;c++){const X=new Float32Array(N),X2=new Float32Array(N);for(let i=0;i<N;i++){const v=A[i*4+c];X[i]=v;X2[i]=v*v;}const m=box(X),m2=box(X2),a=new Float32Array(N),b=new Float32Array(N);
        for(let i=0;i<N;i++){const vr=m2[i]-m[i]*m[i],k=vr/(vr+eps);a[i]=k;b[i]=m[i]-k*m[i];}const ma=box(a),mb=box(b);for(let i=0;i<N;i++){const v=ma[i]*X[i]+mb[i];B[i*4+c]=v+(X[i]-v)*keep;}}
      for(let i=0;i<N;i++)B[i*4+3]=A[i*4+3];});}
  case'skin':{/* v69 自然修膚（高低頻分開）：照片拆成三層：細紋理（毛孔，原封不動）、中間層（斑點、泛紅、暗沉，這次要修的）、
      大範圍明暗（臉的立體感，原封不動）。中間層＝「斑點大小」模糊 − 4 倍大的模糊，只把這層減弱：膚色變均勻但光影和毛孔都在，不會塑膠感。
      顏色不均修得比明暗多（明暗全拿掉臉會平）。tex＜100 才會再柔一點最細的紋理。大模糊在縮小圖上算＝大圖也快。 */
    const rp=Math.max(1,R(p.r)),k=p.amt/100,only=p.only!==false,t=p.tex/100;
    const lowAt=(sig)=>{const f=Math.max(1,Math.min(16,sig/3)),sw=Math.max(8,Math.round(W/f)),sh=Math.max(8,Math.round(H/f)),sm=mk(sw,sh),sc=sm.getContext('2d');sc.imageSmoothingQuality='high';sc.drawImage(src,0,0,sw,sh);
      const b=blurCvF(sm,sig/f),up=mk(W,H),uc=up.getContext('2d');uc.imageSmoothingQuality='high';uc.drawImage(b,0,0,W,H);return up;};
    const C1=lowAt(rp*.6),C2=lowAt(rp*2.4);if(t>=1){const g=gp('skin',{k,only:only?1:0},[C1,C2]);if(g)return g;}
    const B1=C1.getContext('2d').getImageData(0,0,W,H).data,B2=C2.getContext('2d').getImageData(0,0,W,H).data,F=t<1?blurCvF(src,Math.max(.6,R(1.1))).getContext('2d').getImageData(0,0,W,H).data:null;
    const ss=(x,a,b)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
    return pix(src,(A,B)=>{for(let i=0;i<A.length;i+=4){let m=1;if(only){const r=B2[i],g=B2[i+1],b=B2[i+2],cb=128-.168736*r-.331264*g+.5*b,cr=128+.5*r-.418688*g-.081312*b;m=ss(cb,72,84)*(1-ss(cb,124,136))*ss(cr,128,138)*(1-ss(cr,172,184));}
      const w=k*m;if(w<=0){B[i]=A[i];B[i+1]=A[i+1];B[i+2]=A[i+2];B[i+3]=A[i+3];continue;}
      const d0=B1[i]-B2[i],d1=B1[i+1]-B2[i+1],d2=B1[i+2]-B2[i+2],dl=(d0*.299+d1*.587+d2*.114);
      /* 比周圍暗的斑點（痘疤、黑眼圈邊）多修一點，比周圍亮的（臉上的亮面）少修，保留光澤 */
      const lw=w*(dl<0?.85:.45),cw=w*1.15;
      for(let c=0;c<3;c++){const d=c===0?d0:c===1?d1:d2;let v=A[i+c]-dl*lw-(d-dl)*Math.min(1,cw);if(F)v-=(A[i+c]-F[i+c])*(1-t)*w;B[i+c]=v;}B[i+3]=A[i+3];}});}
  case'shl':{/* v114 陰影／亮部：用「附近平均亮度」判斷哪裡是暗區、亮區（不是看單一像素），暗區用局部 gamma 拉亮、亮區往回壓，
      顏色照亮度比例放大縮小（色相不變），再補一點濃度（拉亮的地方本來會變淡）。附近平均在縮小圖上模糊＝大圖也快。 */
    const r=Math.max(1,R(p.r)),f=Math.max(1,Math.min(16,r/3)),sw=Math.max(8,Math.round(W/f)),sh=Math.max(8,Math.round(H/f)),sm=mk(sw,sh),sc=sm.getContext('2d');sc.imageSmoothingQuality='high';sc.drawImage(src,0,0,sw,sh);
    const bl=blurCvF(sm,r/f),up=mk(W,H),uc=up.getContext('2d');uc.imageSmoothingQuality='high';uc.drawImage(bl,0,0,W,H);
    const S=p.sh/100,Hh=p.hi/100,C=p.col/100,Md=p.mid/100,g=gp('shl',{S,Hh,C,Md},[up]);if(g)return g;const M=uc.getImageData(0,0,W,H).data,ss=(x,a,b)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
    return pix(src,(A,B)=>{for(let i=0;i<A.length;i+=4){const r0=A[i],g0=A[i+1],b0=A[i+2],L=(r0*.299+g0*.587+b0*.114)/255,Lb=(M[i]*.299+M[i+1]*.587+M[i+2]*.114)/255;
      let L2=L;const ws=1-ss(Lb,.05,.6),wh=ss(Lb,.45,.95);
      if(S>0&&ws>0)L2=Math.pow(L2,1/(1+S*2.2*ws));
      if(Hh>0&&wh>0)L2=1-Math.pow(1-L2,1/(1+Hh*1.6*wh));
      if(Md){const d=L2-Lb;L2=Math.max(0,Math.min(1,L2+d*Md*.8*(1-Math.abs(2*Lb-1))));}
      /* 色差（顏色減亮度）只放大一部分：全照比例放大會變得太鮮豔偏橘，只加亮度又會變灰；濃度補償再微調 */
      const k=L>.004?Math.min(4,L2/L):1,cs=Math.max(0,(1+(k-1)*.3)*(1+C*Math.min(1,Math.abs(L2-L)*3))),g=L2*255,l0=L*255;
      for(let c=0;c<3;c++)B[i+c]=g+(A[i+c]-l0)*cs;B[i+3]=A[i+3];}});}
  case'median':{const r=Math.max(1,Math.min(30,Math.round(R(p.r))));return gp('median',{r})||pix(src,(A,B,W2,H2)=>medianOf(A,B,W2,H2,r));}
  case'lens':{if(R(p.r)>10){/* 光圈大時先縮小算再放大（結果本來就很糊，看不出差別，快很多） */const k=10/R(p.r),sm=mk(Math.max(1,Math.round(W*k)),Math.max(1,Math.round(H*k)));const sc=sm.getContext('2d');sc.imageSmoothingQuality='high';sc.drawImage(src,0,0,sm.width,sm.height);const r2=runFilter(sm,'lens',{...p,r:10},1),o=mk(W,H),oc=o.getContext('2d');oc.imageSmoothingQuality='high';oc.drawImage(r2,0,0,W,H);return o;}}
  {/* 圓形光圈：每一橫列用累加表取圓盤內的平均（浮點數，邊緣是硬的不是高斯）；亮點先放大再平均＝光斑 */const r=Math.max(.5,R(p.r)),ri=Math.ceil(r),gain=p.bright/100*8,th=p.th;
    const span=[];for(let dy=-ri;dy<=ri;dy++)span.push(Math.floor(Math.sqrt(Math.max(0,r*r-dy*dy))));const area=span.reduce((q,w)=>q+2*w+1,0);
    return gp('lens',{ri,span,gain,th,area})||pix(src,(A,B,W2,H2)=>lensOf(A,B,W2,H2,{ri,span,gain,th,area}));}
  }return cloneCv(src);}
const fCache=new WeakMap();
/* v56：畫筆、仿製改了圖片的一小塊後，濾鏡只重算那一塊附近（會擴散多遠照濾鏡算），不用整張 8000 像素重算。
   位置有關的濾鏡（扭曲、放射、雜訊、馬賽克、暈影）或只套在選取範圍的，還是整張重算。 */
const FLOCAL={gblur:p=>p.r*3,motion:p=>p.d,sharp:p=>p.r*3,hpass:p=>p.r*3,edge:()=>3,denoise:p=>p.r*3+2,median:p=>p.r+1};
function markBox(cv,base,x0,y0,x1,y1){const b=cv.__chg;if(b&&b.base===base){b.box=[Math.min(b.box[0],x0),Math.min(b.box[1],y0),Math.max(b.box[2],x1),Math.max(b.box[3],y1)];}else cv.__chg={base,box:[x0,y0,x1,y1]};}
function filtered(l){const key=JSON.stringify(l.sf.map(f=>[f.k,f.p,f.on!==false,cvId(f.m)]))+'|'+l.w+'x'+l.h;let c=fCache.get(l.bmp);if(c&&c.key===key)return c.cv;
  let cv=l.bmp;const res=Math.max(l.bmp.width/l.w,l.bmp.height/l.h)||1;
  {const ch=l.bmp.__chg,pc=ch&&fCache.get(ch.base),act=l.sf.filter(f=>f.on!==false&&FILTERS[f.k]);
    if(pc&&pc.key===key&&act.every(f=>FLOCAL[f.k]&&!f.m)){const P=Math.ceil(act.reduce((s2,f)=>s2+FLOCAL[f.k](f.p)*res,0))+8,W=cv.width,H=cv.height,[bx0,by0,bx1,by1]=ch.box;
      const rx0=Math.max(0,bx0-P),ry0=Math.max(0,by0-P),rx1=Math.min(W,bx1+P),ry1=Math.min(H,by1+P),ix0=Math.max(0,rx0-P),iy0=Math.max(0,ry0-P),ix1=Math.min(W,rx1+P),iy1=Math.min(H,ry1+P);
      if((ix1-ix0)*(iy1-iy0)<W*H*.5){let t=mk(ix1-ix0,iy1-iy0);t.getContext('2d').drawImage(cv,-ix0,-iy0);for(const f of act)t=runFilter(t,f.k,f.p,res);
        const o=cloneCv(pc.cv),oc=o.getContext('2d');oc.clearRect(rx0,ry0,rx1-rx0,ry1-ry0);oc.drawImage(t,rx0-ix0,ry0-iy0,rx1-rx0,ry1-ry0,rx0,ry0,rx1-rx0,ry1-ry0);
        fCache.set(l.bmp,{key,cv:o});return o;}}}
  for(const f of l.sf){if(f.on===false||!FILTERS[f.k])continue;let out=runFilter(cv,f.k,f.p,res);
    if(f.m){/* 只套用在選取範圍：原圖＋（濾鏡結果×範圍） */const t=cloneCv(out),tc=t.getContext('2d');tc.globalCompositeOperation='destination-in';tc.drawImage(f.m,0,0,t.width,t.height);const o=cloneCv(cv),oc=o.getContext('2d');
      oc.globalCompositeOperation='destination-out';oc.drawImage(f.m,0,0,o.width,o.height);oc.globalCompositeOperation='source-over';oc.drawImage(t,0,0);out=o;}
    cv=out;}
  fCache.set(l.bmp,{key,cv});return cv;}
function selBmpMask(l){if(!S.selA)return null;if(S.selA.kind==='mask')return selSoftIn(l);const m=mk(l.bmp.width,l.bmp.height),c=m.getContext('2d');c.save();clipSel(c,l);c.fillStyle='#fff';c.fillRect(0,0,m.width,m.height);c.restore();return m;}
function filterTarget(){let l=sel();if(!boxy(l))return toast('先選一個圖片、文字或形狀圖層'),null;if(l.locked)return toast('這層鎖住了'),null;
  if(l.type!=='image'){const n=layerToImage(l);S.layers[idxOf(l)]=n;cache.delete(n.id);toast('文字／形狀已轉成圖片才能加濾鏡（Ctrl+Z 可還原）');l=n;}return l;}
function filterAdd(k,p,opts){const l=filterTarget();if(!l)return null;if(!FILTERS[k])throw new Error('沒有這個濾鏡：'+k);const pp={};FILTERS[k].p.forEach(a=>pp[a[0]]=fdef(a));Object.assign(pp,p||{});
  const f={k,p:pp,on:true};const m=(opts&&opts.noSel)?null:selBmpMask(l);if(m)f.m=m;l.sf=[...(l.sf||[]),f];S.lastFilter={k,p:{...pp}};return{l,i:l.sf.length-1};}
let fdlg=null;
function filterDialog(l,i,isNew){const f=l.sf[i],def=FILTERS[f.k],before=JSON.stringify(f.p);if(fdlg)fdlg.remove();
  const d=el('div','');fdlg=d;d.id='fDlg';d.style.cssText='position:fixed;right:300px;top:110px;z-index:60;width:300px;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:14px;padding:12px;color:var(--tx,#eee);font-size:13px;box-shadow:0 12px 40px #0008';
  d.append(el('h4','',def.n));let tm=null;const upd2=()=>{clearTimeout(tm);tm=setTimeout(()=>{dirty();},60);};
  def.p.forEach(a=>{const r=el('div','row');r.style.cssText='display:flex;align-items:center;gap:6px;margin:6px 0';r.append(el('label','',a[1]));
    if(a[2]==='chk'){const c=el('input');c.type='checkbox';c.checked=!!f.p[a[0]];c.onchange=()=>{f.p[a[0]]=c.checked;c.blur();upd2();};r.append(c);}
    else if(a[2]==='sel'){const s2=el('select');a[4].forEach(([v,t])=>{const o=el('option','',t);o.value=v;s2.append(o);});s2.value=f.p[a[0]];s2.onchange=()=>{f.p[a[0]]=s2.value;s2.blur();upd2();};r.append(s2);}
    else{const rg=el('input');rg.type='range';rg.min=a[2];rg.max=a[3];rg.step=a[5]||1;rg.value=f.p[a[0]];rg.style.flex='1';const n=el('input');n.type='number';n.min=a[2];n.max=a[3];n.step=a[5]||1;n.value=f.p[a[0]];n.style.width='64px';
      rg.oninput=()=>{n.value=rg.value;f.p[a[0]]=+rg.value;upd2();};n.oninput=()=>{rg.value=n.value;f.p[a[0]]=clamp(+n.value||0,a[2],a[3]);upd2();};r.append(rg,n);}
    d.append(r);});
  if(f.m)d.append(el('div','',' 只套用在選取範圍裡'));
  const b=el('div','btns');b.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:8px';
  const ok=el('button','pri','確定');const no=el('button','','取消');b.append(no,ok);d.append(b);document.body.append(d);
  const close=()=>{d.remove();fdlg=null;};
  ok.onclick=()=>{close();S.lastFilter={k:f.k,p:{...f.p}};S._lbl=(isNew?'加濾鏡：':'改濾鏡：')+def.n;commit();buildProps();};
  no.onclick=()=>{close();if(isNew)restore(hi);else{f.p=JSON.parse(before);dirty();}buildProps();};
  d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')ok.click();if(e.key==='Escape')no.click();});dirty();}
function filterUI(k){const r=filterAdd(k);if(!r)return;select(r.l.id);buildProps();filterDialog(r.l,r.i,true);}
function filterSection(P,l){P.append(el('h4','','濾鏡'));const row=el('div','row');const s2=el('select');s2.append(new Option('＋ 加濾鏡…',''));
  const gs={};Object.entries(FILTERS).forEach(([k,f])=>{(gs[f.g]=gs[f.g]||[]).push([k,f.n]);});Object.entries(gs).forEach(([g,list])=>{const og=el('optgroup');og.label=g;list.forEach(([k,n])=>og.append(new Option(n,k)));s2.append(og);});
  s2.onchange=()=>{const k=s2.value;s2.value='';s2.blur();if(k)filterUI(k);};row.append(s2);P.append(row);
  if(l.type==='image'&&l.sf&&l.sf.length){l.sf.forEach((f,i)=>{const r=el('div','row');r.style.cssText='display:flex;align-items:center;gap:4px';const c=el('input');c.type='checkbox';c.checked=f.on!==false;c.title='暫時關掉／打開';c.onchange=()=>{f.on=c.checked;c.blur();commit();};
      const nm=el('span','',(FILTERS[f.k]||{n:f.k}).n+(f.m?'（選取範圍）':''));nm.style.flex='1';
      r.append(c,nm,uiBtn('改',()=>filterDialog(l,i,false),'改這個濾鏡的數值'),uiBtn('刪',()=>{l.sf=l.sf.filter((_,j)=>j!==i);if(!l.sf.length)delete l.sf;commit();buildProps();},'拿掉這個濾鏡'));P.append(r);});
    const b=el('div','btns');b.append(uiBtn('合併到圖片',()=>{l.bmp=cloneCv(filtered(l));delete l.sf;S._lbl='濾鏡合併到圖片';commit();buildProps();},'把濾鏡效果寫進像素（之後就不能再改數值）'));P.append(b);}}
function filterAgain(){const lf=S.lastFilter;if(!lf)return toast('還沒用過濾鏡');const r=filterAdd(lf.k,lf.p);if(!r)return;S._lbl='再套一次：'+FILTERS[lf.k].n;commit();buildProps();toast('已再套用一次「'+FILTERS[lf.k].n+'」');}
addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.altKey&&e.key.toLowerCase()==='f'){e.preventDefault();e.stopImmediatePropagation();filterAgain();}},true);
/* 任意變形／透視（v43）：四個角自由拖，Enter 套用（把像素重新取樣成新的圖片），Esc 取消。
   文字、形狀會先變成圖片（跟 Photoshop 一樣，扭曲要像素）。 */
function homog(q){/* 單位正方形 (0,0)(1,0)(1,1)(0,1) → 四邊形 q[0..3] */const[x0,y0]=[q[0].x,q[0].y],[x1,y1]=[q[1].x,q[1].y],[x2,y2]=[q[2].x,q[2].y],[x3,y3]=[q[3].x,q[3].y];
  const sx=x0-x1+x2-x3,sy=y0-y1+y2-y3;let g=0,h=0;
  if(Math.abs(sx)>1e-9||Math.abs(sy)>1e-9){const dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2,den=dx1*dy2-dx2*dy1||1e-9;g=(sx*dy2-dx2*sy)/den;h=(dx1*sy-sx*dy1)/den;}
  return[x1-x0+g*x1,x3-x0+h*x3,x0,y1-y0+g*y1,y3-y0+h*y3,y0,g,h,1];}
function inv3(m){const[a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=-(d*i-f*g),C=d*h-e*g,det=a*A+b*B+c*C||1e-12;
  return[A/det,-(b*i-c*h)/det,(b*f-c*e)/det,B/det,(a*i-c*g)/det,-(a*f-c*d)/det,C/det,-(a*h-b*g)/det,(a*e-b*d)/det];}
const hmap=(m,u,v)=>{const w=m[6]*u+m[7]*v+m[8];return{x:(m[0]*u+m[1]*v+m[2])/w,y:(m[3]*u+m[4]*v+m[5])/w};};
function layerToImage(l){let s0=source(l);if(l.ol&&l.ol.on&&l.ol.w>0)s0=outlined(l,s0);if(fxOn(l))s0=styled(l,s0);
  const n=newLayer('image',{bmp:cloneCv(s0.cv),w:s0.dw,h:s0.dh,x:l.x,y:l.y,rot:l.rot,flipX:l.flipX,flipY:l.flipY,opacity:l.opacity,blend:l.blend,visible:l.visible,parent:l.parent,clip:l.clip,
    f:{...l.f},sh:{...l.sh},name:l.name});n.id=l.id;return n;}
function warpCorners(l){const sx=l.flipX?-1:1,sy=l.flipY?-1:1;return[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const p=rot({x:a*sx*l.w/2,y:b*sy*l.h/2},l.rot);return{x:l.x+p.x,y:l.y+p.y};});}
function warpStart(persp){const l=sel();if(!boxy(l))return toast('先選一個圖片、文字或形狀圖層');if(l.locked)return toast('這層鎖住了');
  if(l.type!=='image'){const n=layerToImage(l);S.layers[idxOf(l)]=n;cache.delete(n.id);toast('文字／形狀已轉成圖片才能扭曲（Ctrl+Z 可還原）');}
  const L=sel();S.warp={id:L.id,pts:warpCorners(L),persp:!!persp,vis:L.visible};L.visible=false;setTool('move');dirty();
  if(!$('#warpBar')){const b=el('div','');b.id='warpBar';b.style.cssText='position:fixed;left:50%;top:120px;transform:translateX(-50%);z-index:55;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:12px;padding:6px 10px;display:flex;gap:8px;align-items:center;color:var(--tx,#eee);font-size:13px;box-shadow:0 6px 24px #0006';
    const t=el('span','');t.id='warpTxt';const ck=el('label','');ck.style.cssText='display:flex;gap:4px;align-items:center';const cb=el('input');cb.type='checkbox';cb.id='warpP';cb.onchange=()=>{if(S.warp)S.warp.persp=cb.checked;cb.blur();};ck.append(cb,'透視（對邊一起動）');
    const ok=el('button','pri','套用 Enter');ok.onclick=()=>warpApply();const no=el('button','','取消 Esc');no.onclick=()=>warpCancel();b.append(t,ck,ok,no);document.body.append(b);}
  $('#warpBar').style.display='flex';$('#warpTxt').textContent='拖四個角變形，拖邊上的圓點傾斜（Shift＝只沿著邊）；';$('#warpP').checked=S.warp.persp;dirtyView=true;}
function warpEnd(){const w=S.warp;if(!w)return null;S.warp=null;const l=S.layers.find(x=>x.id===w.id);if(l)l.visible=w.vis;if($('#warpBar'))$('#warpBar').style.display='none';dirty();return{w,l};}
function warpCancel(){const r=warpEnd();if(r){restore(hi);if(S.layers.some(x=>x.id===r.w.id)){S.sel=r.w.id;buildLayers();buildProps();dirtyView=true;}}}
function warpApply(){const r=warpEnd();if(!r||!r.l)return;const{w,l}=r;l.bmp=warpBitmap(l,w.pts);S._lbl='扭曲變形';commit();buildProps();}
function warpBitmap(l,pts){/* 依四個新角，把圖片重新取樣；回傳新圖並改 l 的位置大小 */
  const src=(l.mask&&l.mask.width===l.bmp.width)?source(l).cv:l.bmp,SW=src.width,SH=src.height,res=Math.max(SW/l.w,SH/l.h);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});
  const W=Math.max(1,Math.min(8000,Math.round((x1-x0)*res))),H=Math.max(1,Math.min(8000,Math.round((y1-y0)*res))),kx=W/(x1-x0),ky=H/(y1-y0);
  const q=pts.map(p=>({x:(p.x-x0)*kx,y:(p.y-y0)*ky})),Mi=inv3(homog(q));
  let out=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'warp',out:[W,H],u:{M0:Mi.slice(0,3),M1:Mi.slice(3,6),M2:Mi.slice(6,9)}});if(!out){out=mk(W,H);
  const sd=src.getContext('2d').getImageData(0,0,SW,SH).data,oc=out.getContext('2d'),id=oc.createImageData(W,H),d=id.data;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=x+.5,Y=y+.5,ww=Mi[6]*X+Mi[7]*Y+Mi[8],u=(Mi[0]*X+Mi[1]*Y+Mi[2])/ww,v=(Mi[3]*X+Mi[4]*Y+Mi[5])/ww;
    if(u<0||u>1||v<0||v>1)continue;const fx=u*SW-.5,fy=v*SH-.5,ix=Math.floor(fx),iy=Math.floor(fy),ax=fx-ix,ay=fy-iy,o=(y*W+x)*4;
    const xa=ix<0?0:ix,xb=ix+1>=SW?SW-1:ix+1,ya=(iy<0?0:iy)*SW,yb=(iy+1>=SH?SH-1:iy+1)*SW,i0=(ya+xa)*4,i1=(ya+xb)*4,i2=(yb+xa)*4,i3=(yb+xb)*4,w0=(1-ax)*(1-ay),w1=ax*(1-ay),w2=(1-ax)*ay,w3=ax*ay;
    for(let c=0;c<4;c++)d[o+c]=sd[i0+c]*w0+sd[i1+c]*w1+sd[i2+c]*w2+sd[i3+c]*w3;}
  oc.putImageData(id,0,0);}l.mask=null;l.x=(x0+x1)/2;l.y=(y0+y1)/2;l.w=x1-x0;l.h=y1-y0;l.rot=0;l.flipX=false;l.flipY=false;return out;}
function drawWarp(c){const w=S.warp,l=S.layers.find(x=>x.id===w.id);if(!l)return;const s0=(l.mask&&l.mask.width===l.bmp.width)?source(l).cv:l.bmp,SW=s0.width,SH=s0.height;
  const sp=w.pts.map(toScr),M=homog(sp),N=10;c.save();c.globalAlpha=l.opacity;
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){const u0=i/N,u1=(i+1)/N,v0=j/N,v1=(j+1)/N,P=[hmap(M,u0,v0),hmap(M,u1,v0),hmap(M,u1,v1),hmap(M,u0,v1)],T=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]];
    for(const tri of[[0,1,2],[0,2,3]]){const[a,b,d2]=tri.map(k=>P[k]),[ta,tb,td]=tri.map(k=>[T[k][0]*SW,T[k][1]*SH]);
      const den=(tb[0]-ta[0])*(td[1]-ta[1])-(td[0]-ta[0])*(tb[1]-ta[1]);if(!den)continue;
      const m11=((b.x-a.x)*(td[1]-ta[1])-(d2.x-a.x)*(tb[1]-ta[1]))/den,m12=((d2.x-a.x)*(tb[0]-ta[0])-(b.x-a.x)*(td[0]-ta[0]))/den,
        m21=((b.y-a.y)*(td[1]-ta[1])-(d2.y-a.y)*(tb[1]-ta[1]))/den,m22=((d2.y-a.y)*(tb[0]-ta[0])-(b.y-a.y)*(td[0]-ta[0]))/den;
      c.save();c.beginPath();const cx=(a.x+b.x+d2.x)/3,cy=(a.y+b.y+d2.y)/3,dl=p=>Math.hypot(p.x-cx,p.y-cy)||1,ex=p=>p.x+(p.x-cx)/dl(p)*1.2,ey=p=>p.y+(p.y-cy)/dl(p)*1.2;c.moveTo(ex(a),ey(a));c.lineTo(ex(b),ey(b));c.lineTo(ex(d2),ey(d2));c.closePath();c.clip();
      c.transform(m11,m21,m12,m22,a.x-m11*ta[0]-m12*ta[1],a.y-m21*ta[0]-m22*ta[1]);c.drawImage(s0,0,0);c.restore();}}
  c.restore();c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.beginPath();sp.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();
  c.fillStyle='#fff';sp.forEach((p,i)=>{c.beginPath();c.rect(p.x-5,p.y-5,10,10);c.fill();c.stroke();const q=sp[(i+1)%4];c.beginPath();c.arc((p.x+q.x)/2,(p.y+q.y)/2,4.5,0,7);c.fill();c.stroke();});}
(function(){let wd=null;
  view.addEventListener('pointerdown',e=>{if(!S.warp&&S.tool==='move'&&(e.ctrlKey||e.metaKey)&&!e.button){const l=sel();if(boxy(l)&&!l.locked){const r=view.getBoundingClientRect(),m={x:e.clientX-r.left,y:e.clientY-r.top},hp=handlePts(l);
      if([0,1,2,3,4,5,6,7].some(i=>hp[i]&&!hp[i].rot&&Math.hypot(hp[i].x-m.x,hp[i].y-m.y)<12))warpStart(e.shiftKey&&e.altKey);}}
    if(!S.warp||e.button)return;e.preventDefault();e.stopImmediatePropagation();const r=view.getBoundingClientRect(),m={x:e.clientX-r.left,y:e.clientY-r.top};
    const sp=S.warp.pts.map(toScr);let k=-1,best=14;sp.forEach((p,i)=>{const dd=Math.hypot(p.x-m.x,p.y-m.y);if(dd<best){best=dd;k=i;}});
    /* 邊的中點（v481）：0 上、1 右、2 下、3 左 ＝拖整條邊，做傾斜 */let ed=-1;if(k<0){best=13;sp.forEach((p,i)=>{const q=sp[(i+1)%4],dd=Math.hypot((p.x+q.x)/2-m.x,(p.y+q.y)/2-m.y);if(dd<best){best=dd;ed=i;}});}
    const inside=(()=>{let c2=false;for(let i=0,j=3;i<4;j=i++){const a=sp[i],b=sp[j];if((a.y>m.y)!==(b.y>m.y)&&m.x<(b.x-a.x)*(m.y-a.y)/(b.y-a.y)+a.x)c2=!c2;}return c2;})();
    if(k<0&&ed<0&&!inside)return;wd={k,ed,p0:toDoc(e),orig:S.warp.pts.map(p=>({...p}))};try{view.setPointerCapture(e.pointerId);}catch(er){}},true);
  view.addEventListener('pointermove',e=>{if(!wd||!S.warp)return;e.stopImmediatePropagation();const p=toDoc(e),dx=p.x-wd.p0.x,dy=p.y-wd.p0.y,o=wd.orig,P=o.map(q=>({...q}));
    if(wd.ed>=0){const a=P[wd.ed],b=P[(wd.ed+1)%4];let ex=dx,ey=dy;if(e.shiftKey){/* Shift＝只沿著這條邊滑動 */const o1=o[wd.ed],o2=o[(wd.ed+1)%4],L=Math.hypot(o2.x-o1.x,o2.y-o1.y)||1,ux=(o2.x-o1.x)/L,uy=(o2.y-o1.y)/L,t=dx*ux+dy*uy;ex=t*ux;ey=t*uy;}a.x+=ex;a.y+=ey;b.x+=ex;b.y+=ey;}
    else if(wd.k<0)P.forEach(q=>{q.x+=dx;q.y+=dy;});
    else if(S.warp.persp||e.shiftKey&&e.altKey){const k=wd.k,hz=k^1,vt=3-k;/* 同一條橫邊的另一角 k^1；同一條直邊的另一角 3-k */
      if(Math.abs(dx)>=Math.abs(dy)){P[k].x+=dx;P[hz].x-=dx;}else{P[k].y+=dy;P[vt].y-=dy;}}
    else{P[wd.k].x+=dx;P[wd.k].y+=dy;}
    S.warp.pts=P;dirtyView=true;},true);
  view.addEventListener('pointerup',e=>{if(!wd)return;e.stopImmediatePropagation();wd=null;},true);
  addEventListener('keydown',e=>{if(!S.warp)return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='checkbox')return;
    if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();warpApply();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();warpCancel();}},true);})();
/* 多邊形、星形、直線、箭頭（v43） */
function polyPts(l){const n=clamp(Math.round(l.sides||6),3,24),st=l.inner>0&&l.inner<1,N=st?n*2:n,raw=[];
  for(let i=0;i<N;i++){const a=-Math.PI/2+i*Math.PI*2/N,r=st&&i%2?l.inner:1;raw.push([Math.cos(a)*r,Math.sin(a)*r]);}
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;raw.forEach(([a,b])=>{x0=Math.min(x0,a);x1=Math.max(x1,a);y0=Math.min(y0,b);y1=Math.max(y1,b);});
  return raw.map(([a,b])=>[(a-x0)/(x1-x0)*l.w,(b-y0)/(y1-y0)*l.h]);}
function lineBoxH(l){const lw=Math.max(1,l.lw||6);return l.arrow?Math.max(lw*3.2,lw+8):lw;}
function lineShape(x,l,pad){const lw=Math.max(1,l.lw||6),cy=pad+l.h/2,hl=l.arrow?Math.min(l.w*.45,lw*3.6):0,hw=Math.min(l.h/2,lw*1.6);
  let a0=pad+(l.arrow===2?hl*.9:0),a1=pad+l.w-(l.arrow?hl*.9:0);
  x.strokeStyle=l.fill;x.fillStyle=l.fill;x.lineWidth=lw;x.lineCap=l.dash?'butt':'round';if(l.dash)x.setLineDash([lw*3,lw*2]);
  if(a1>a0){x.beginPath();x.moveTo(a0,cy);x.lineTo(a1,cy);x.stroke();}x.setLineDash([]);
  const head=(tip,dir)=>{x.beginPath();x.moveTo(tip,cy);x.lineTo(tip-dir*hl,cy-hw);x.lineTo(tip-dir*hl,cy+hw);x.closePath();x.fill();};
  if(l.arrow)head(pad+l.w,1);if(l.arrow===2)head(pad,-1);}
(function(){const T=[['poly','多邊形／星形 (Shift+U)','<path d="M10 3l2.2 4.6 5 .7-3.6 3.5.9 5L10 14.4 5.5 16.8l.9-5L2.8 8.3l5-.7z"/>','多邊形','拖曳畫出；右邊可以改邊數，拉「星形尖度」變星星'],
    ['line','直線／箭頭 (Shift+U)','<path d="M4 16L16 4M11 4h5v5"/>','直線','拖曳畫線，按住 Shift＝每 45 度；右邊可以改粗細、加箭頭、虛線']];
  const tb=$('#tools');let prev=tb&&tb.querySelector('button[data-t="ellipse"]');
  T.forEach(([t,tip,ic,lab,hint])=>{TOOLS.push([t,'',tip]);ICON[t]=ic;LABEL[t]=lab;if(typeof HINTS!=='undefined')HINTS[t]=hint;if(!tb)return;const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>'+lab+'</span>';b.dataset.t=t;b.title=tip+'：'+hint;b.setAttribute('aria-label',tip);
    const mk2=/\(([^)]+)\)/.exec(tip);if(mk2)b.append(el('i','kb',mk2[1]));b.onclick=()=>{setTool(t);toast(hint);};prev?prev.after(b):tb.append(b);prev=b;});})();
(function(){const T=[['clone','仿製印章 (S)','<path d="M8 3.5h4v4.5h-4zM6.5 8h7l1 3.5h-9zM5 13h10v3H5z"/>','仿製','先按住 Alt 點一下要複製的地方，再在要蓋掉的地方刷（大小、硬度用筆刷的設定）'],
    ['heal','修復筆刷 (Shift+J)','<path d="M4 12.5l8.5-8.5 3.5 3.5-8.5 8.5z"/><path d="M8 8.5l3.5 3.5M9.5 7l.01 0M11 8.5l.01 0"/>','修復','先按住 Alt 點一下乾淨的地方，再刷過要修的地方，放開會自動配合周圍明暗'],
    ['spot','污點修復 (J)','<path d="M4 12.5l8.5-8.5 3.5 3.5-8.5 8.5z"/><circle cx="15.5" cy="15.5" r="1.6"/>','污點','直接刷過斑點、雜物，放開就從附近找相像的紋理補上（不是 AI）']];
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="eraser"]');let prev=after;
  T.forEach(([t,tip,ic,lab,hint])=>{TOOLS.push([t,'',tip]);ICON[t]=ic;LABEL[t]=lab;if(typeof HINTS!=='undefined')HINTS[t]=hint;if(!tb)return;const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>'+lab+'</span>';b.dataset.t=t;b.title=tip+'：'+hint;b.setAttribute('aria-label',tip);
    const mk2=/\(([^)]+)\)/.exec(tip);if(mk2)b.append(el('i','kb',mk2[1]));b.onclick=()=>{setTool(t);toast(hint);};prev?prev.after(b):tb.append(b);prev=b;});
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();
    const to=k==='s'&&!e.shiftKey?'clone':k==='j'?(e.shiftKey?'heal':'spot'):null;if(!to)return;e.preventDefault();e.stopImmediatePropagation();setTool(to);toast(T.find(x=>x[0]===to)[4]);},true);
  let st=null;
  view.addEventListener('pointerdown',e=>{if(!['clone','heal','spot'].includes(S.tool)||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e),l=sel();
    if(!l||l.type!=='image'||l.locked){toast(!l?'先在圖層面板選一張圖片':l.locked?'這層鎖住了':'這層不是圖片（文字、形狀要先「點陣化」）');return;}
    const q=docToBmp(l,p);
    if(S.tool!=='spot'&&e.altKey){S.cloneSrc={id:l.id,q,fresh:true};toast('已設定來源。放開 Alt，到要蓋掉的地方刷');return;}
    if(S.tool!=='spot'){const cs=S.cloneSrc;if(!cs||cs.id!==l.id){toast('先按住 Alt 點一下要複製的地方');return;}if(cs.fresh||!S.cloneOff){S.cloneOff={x:cs.q.x-q.x,y:cs.q.y-q.y};cs.fresh=false;}}
    const base=l.bmp;l.bmp=cloneCv(base);l.__live=true;if((l.sf&&l.sf.some(f=>f.on!==false))||(l.ol&&l.ol.on)||fxSig(l).length)dirty();st={l,base,pts:[q],off:S.cloneOff||{x:0,y:0},kind:S.tool};try{view.setPointerCapture(e.pointerId);}catch(er){}draw1();},true);
  const draw1=()=>cloneStep(st),draw1Old=()=>{if(st.kind==='spot'){const m=strokeMask(st),c=st.l.bmp.getContext('2d');c.save();c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='copy';c.drawImage(st.base,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=.45;
      const t=mk(m.width,m.height),tc=t.getContext('2d');tc.fillStyle='#ff4d8d';tc.fillRect(0,0,t.width,t.height);tc.globalCompositeOperation='destination-in';tc.drawImage(m,0,0);c.drawImage(t,0,0);c.restore();st.mask=m;dirty();}else cloneStep(st);};
  view.addEventListener('pointermove',e=>{if(!st)return;e.stopImmediatePropagation();const evs=e.getCoalescedEvents?e.getCoalescedEvents():[];for(const ev of (evs.length?evs:[e])){const q=docToBmp(st.l,toDoc(ev)),lp=st.pts[st.pts.length-1];if(Math.hypot(q.x-lp.x,q.y-lp.y)<1)continue;st.pts.push(q);cloneStep(st);}},true);
  const spotBox=s0=>{const k=s0.base.width/s0.l.w,r=S.brush.size*k*(.5+(1-S.brush.hard)*.75)+4,xs=s0.pts.map(q=>q.x),ys=s0.pts.map(q=>q.y);return{x0:Math.min(...xs)-r,y0:Math.min(...ys)-r,x1:Math.max(...xs)+r,y1:Math.max(...ys)+r};};
  view.addEventListener('pointerup',e=>{if(!st)return;e.stopImmediatePropagation();const s0=st;st=null;
    if(s0.kind==='spot'){try{if(psSpotBg.start(s0.l,s0.base,s0.mask,spotBox(s0)))return;}catch(er){if(er.message!=='nosrc'){s0.l.__live=false;s0.l.bmp=s0.base;dirty();toast(er.message);return;}}}
    s0.l.__live=false;fCache.delete(s0.l.bmp);/* 有濾鏡的圖層：刷的時候先不套濾鏡，放開後只重算刷過的那一塊 */
    try{if(s0.kind==='heal')healFinish(s0);else if(s0.kind==='spot'){s0.l.bmp=s0.base;repairSel(s0.l,s0.mask,spotBox(s0));}
      S._lbl=({clone:'仿製印章',heal:'修復筆刷',spot:'污點修復'})[s0.kind];commit();}catch(er){s0.l.bmp=s0.base;dirty();toast(er.message);}},true);
})();
reg('image.clone','仿製：把圖片某一塊複製到另一個地方（像仿製印章刷一筆）','layer, from:{x,y}, to:{x,y}（畫布像素）, size, heal（true＝自動配合周圍明暗）',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('要是圖片圖層');
  const f=docToBmp(l,a.from||{}),t=docToBmp(l,a.to||{});const base=l.bmp;l.bmp=cloneCv(base);const s0=S.brush.size;if(a.size)S.brush.size=+a.size;try{const st={l,base,pts:[t],off:{x:f.x-t.x,y:f.y-t.y}};paintClone(st);if(a.heal)healFinish(st);}finally{S.brush.size=s0;}});
reg('image.spotHeal','污點修復：把一個圓形範圍從附近找相像的紋理補上','layer, x, y（畫布像素）, size',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('要是圖片圖層');const s0=S.brush.size;if(a.size)S.brush.size=+a.size;try{const st={l,pts:[docToBmp(l,{x:+a.x,y:+a.y})]};repairSel(l,strokeMask(st));}finally{S.brush.size=s0;}});

/* v41：PS 段落文字（文字工具拖一個框＝固定寬度自動換行；中文逐字、英文整字、標點不放行首）。l.bw＝框寬；拖左右控制點只改框寬；上緣固定往下長。 */
function pLines(l){const PNOHEAD='，。、；：！？）」』】》〉,.;:!?)]}%';const raw=String(l.text||'').split('\n');if(!(l.bw>0))return raw;mctx.font=fontStr(l);setLS(mctx,l);const wd=t=>mctx.measureText(t).width,out=[];
  for(const para of raw){if(!para){out.push('');continue;}const toks=para.match(/[A-Za-z0-9\u00C0-\u024F'’\-]+\s*|\s+|./gu)||[];let line='';
    for(const t of toks){const tryL=line+t;if(!line||wd(tryL.replace(/\s+$/,''))<=l.bw){line=tryL;continue;}if(PNOHEAD.includes(t[0])){line=tryL;continue;}
      if(wd(t)>l.bw&&t.length>1){for(const ch of t){if(line&&wd((line+ch).replace(/\s+$/,''))>l.bw){out.push(line.replace(/\s+$/,''));line='';}line+=ch;}continue;}
      out.push(line.replace(/\s+$/,''));line=t.replace(/^\s+/,'');}
    out.push(line.replace(/\s+$/,''));}
  return out;}
(function(){let st=null,pv=null;
  view.addEventListener('pointerdown',e=>{if(S.tool!=='text'||e.button||spaceDown)return;const p=toDoc(e);if(textHit(p))return;e.preventDefault();e.stopImmediatePropagation();st={p,c:{x:e.clientX,y:e.clientY}};try{view.setPointerCapture(e.pointerId);}catch(er){}},true);
  view.addEventListener('pointermove',e=>{if(!st)return;e.stopImmediatePropagation();const w=Math.abs(e.clientX-st.c.x),h=Math.abs(e.clientY-st.c.y);if(!pv){pv=document.createElement('div');pv.style.cssText='position:fixed;border:1px dashed #4da3ff;pointer-events:none;z-index:50';document.body.append(pv);}
    Object.assign(pv.style,{left:Math.min(e.clientX,st.c.x)+'px',top:Math.min(e.clientY,st.c.y)+'px',width:w+'px',height:h+'px'});},true);
  view.addEventListener('pointerup',e=>{if(!st)return;e.stopImmediatePropagation();const p0=st.p,p=toDoc(e),big=Math.abs(e.clientX-st.c.x)>14&&Math.abs(e.clientY-st.c.y)>8;st=null;if(pv){pv.remove();pv=null;}
    const l=newLayer('text',{text:big?'':'輸入文字',font:FONTS[0][1],size:big?Math.max(12,Math.round(S.doc.w/36)):Math.round(S.doc.w/12),weight:big?'400':'700',italic:false,color:S.brush.color,stroke:'#ffffff',strokeW:0,align:'left',lh:big?1.5:1.25,ls:0,x:p0.x,y:p0.y});
    if(big){l.bw=Math.round(Math.abs(p.x-p0.x));l.name='段落文字';}measureText(l);l.x=(big?Math.min(p0.x,p.x):p0.x)+l.w/2;if(big)l.y=Math.min(p0.y,p.y)+l.h/2;
    addAbove(l);setTool('move');commit();buildProps();setTimeout(()=>inlineEdit(l,true,true),0);},true);})();
reg('text.area','段落文字框：固定寬度自動換行（width 給 0＝改回一般文字）','layer, width（框寬，畫布像素）',a=>{const l=cmdLayer(a);if(l.type!=='text')throw new Error('要是文字圖層');if(+a.width>0)l.bw=+a.width;else delete l.bw;measureText(l);});

/* v51：修飾筆刷（模糊／銳利、指尖、加亮／加深／海綿）。在圖片圖層上一點一點「刷上去」，越刷越明顯（跟專業軟體一樣會累加）。
   每一點（dab）只處理筆刷範圍那一小塊：先取出那塊像素，算好效果，再照筆刷軟硬和強度混回去。有選取範圍時只改範圍內。 */
var RT={focus:'blur',tone:'dodge',range:'mid',str:50};
function rtDabs(st,q){/* 從上一點到這一點，每 1/4 筆刷寬放一點 */const r=st.r,sp=Math.max(1,r*.5),out=[];let p=st.last;if(!p){st.last=q;return[q];}const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<sp)return out;const n=Math.floor(d/sp);for(let i=1;i<=n;i++)out.push({x:p.x+(q.x-p.x)*i/n,y:p.y+(q.y-p.y)*i/n});st.last=out[out.length-1];return out;}
function rtApply(st,c){const l=st.l,W=l.bmp.width,H=l.bmp.height,r=st.r,x0=Math.max(0,Math.floor(c.x-r)),y0=Math.max(0,Math.floor(c.y-r)),x1=Math.min(W,Math.ceil(c.x+r)),y1=Math.min(H,Math.ceil(c.y+r)),w=x1-x0,h=y1-y0;if(w<1||h<1)return;
  const ctx=l.bmp.getContext('2d',{willReadFrequently:true}),id=ctx.getImageData(x0,y0,w,h),d=id.data,hard=S.brush.hard,k=st.k,mode=st.mode;let ref=null;
  if(mode==='blur'||mode==='sharp'){/* 周圍一點一起模糊，邊才不會有接縫 */const pad=Math.ceil(r*.35)+2,bx=Math.max(0,x0-pad),by=Math.max(0,y0-pad),bw=Math.min(W,x1+pad)-bx,bh=Math.min(H,y1+pad)-by,t=mk(bw,bh),tc=t.getContext('2d',{willReadFrequently:true});tc.filter=`blur(${Math.max(.6,r*.12)}px)`;tc.drawImage(l.bmp,bx,by,bw,bh,0,0,bw,bh);ref=tc.getImageData(x0-bx,y0-by,w,h).data;}
  if(mode==='smudge'){if(!st.pick||st.pick.w!==w||st.pick.h!==h){st.pick={w,h,d:new Float32Array(d)};}}
  const sel=st.sel,sk=st.selK;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const dx=x0+i+.5-c.x,dy=y0+j+.5-c.y,dist=Math.hypot(dx,dy)/r;if(dist>=1)continue;let wt=dist<=hard?1:1-(dist-hard)/Math.max(1e-3,1-hard);wt=wt*wt*(3-2*wt)*k;
    if(sel){const sx=Math.min(sel.w-1,Math.floor((x0+i)*sk.x)),sy=Math.min(sel.h-1,Math.floor((y0+j)*sk.y));wt*=sel.d[(sy*sel.w+sx)*4+3]/255;}if(wt<=0)continue;
    const p=(j*w+i)*4;let R=d[p],G=d[p+1],B=d[p+2];
    if(mode==='blur'){R+=(ref[p]-R)*wt;G+=(ref[p+1]-G)*wt;B+=(ref[p+2]-B)*wt;d[p+3]+=(ref[p+3]-d[p+3])*wt;}
    else if(mode==='sharp'){const a=wt*1.6;R+=(R-ref[p])*a;G+=(G-ref[p+1])*a;B+=(B-ref[p+2])*a;}
    else if(mode==='smudge'){const P=st.pick.d;for(let q=0;q<4;q++){const v=d[p+q]+(P[p+q]-d[p+q])*wt;d[p+q]=v;P[p+q]=P[p+q]+(v-P[p+q])*.25;}continue;}
    else{const L=(.299*R+.587*G+.114*B)/255,rw=st.range==='sh'?Math.max(0,1-L*2.2):st.range==='hi'?Math.max(0,L*2.2-1.2):1-Math.abs(L-.5)*1.6,a=wt*Math.max(0,rw)*.5;
      if(mode==='dodge'){R+=(255-R)*a;G+=(255-G)*a;B+=(255-B)*a;}else if(mode==='burn'){R-=R*a;G-=G*a;B-=B*a;}
      else{const Y=.299*R+.587*G+.114*B,s=mode==='sat'?1+wt*.6:1-wt*.6;R=Y+(R-Y)*s;G=Y+(G-Y)*s;B=Y+(B-Y)*s;}}
    d[p]=R;d[p+1]=G;d[p+2]=B;}
  ctx.putImageData(id,x0,y0);}
function rtStroke(l,mode,ptsBmp,o){/* 給指令用：一次刷一整筆 */o=o||{};const k=w=>w/l.w;const st={l,mode,r:Math.max(1,(o.size||S.brush.size)*k(l.bmp.width)/2),k:clamp((o.strength!=null?+o.strength:RT.str)/100,.01,1),range:o.range||RT.range,last:null};
  if(S.selA){const sc=selSoftIn(l);st.sel={w:sc.width,h:sc.height,d:sc.getContext('2d').getImageData(0,0,sc.width,sc.height).data};st.selK={x:1,y:1};}
  for(const q of ptsBmp)for(const c of rtDabs(st,q))rtApply(st,c);}
(function(){const T=[['focus','模糊／銳利 (R)','<path d="M10 3c3 4 5 6.5 5 9a5 5 0 0 1-10 0c0-2.5 2-5 5-9z"/>','模糊','在照片上刷一刷讓那裡變模糊（上方可換成「銳利」；按住 Alt＝暫時換另一種）'],
    ['smudge','指尖 (Shift+R)','<path d="M7 17V8.5a1.5 1.5 0 0 1 3 0V12M10 11V5.5a1.5 1.5 0 0 1 3 0V12M13 11V7.5a1.5 1.5 0 0 1 3 0V13c0 2.5-2 4-4.5 4H7"/>','指尖','像用手指推開還沒乾的顏料：從起點把顏色往拖的方向推'],
    ['dodge','加亮／加深／海綿 (O)','<circle cx="8" cy="8" r="4"/><path d="M11 11l6 6"/>','加亮','刷過的地方變亮（上方可換成加深、加飽和、減飽和；按住 Alt＝加亮和加深互換）']];
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="spot"]')||tb&&tb.querySelector('button[data-t="eraser"]');let prev=after;
  T.forEach(([t,tip,ic,lab,hint])=>{TOOLS.push([t,'',tip]);ICON[t]=ic;LABEL[t]=lab;if(typeof HINTS!=='undefined')HINTS[t]=hint;if(!tb)return;const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>'+lab+'</span>';b.dataset.t=t;b.title=tip+'：'+hint;b.setAttribute('aria-label',tip);
    const mk2=/\(([^)]+)\)/.exec(tip);if(mk2)b.append(el('i','kb',mk2[1]));b.onclick=()=>{setTool(t);toast(hint);};prev?prev.after(b):tb.append(b);prev=b;});
  /* 上方設定：種類＋強度（只在這三個工具時出現） */const opt=$('#opt'),box=el('span');box.id='rtOpt';box.style.cssText='display:none;gap:8px;align-items:center';
  box.innerHTML='<select id="rtMode"></select><select id="rtRange" title="影響哪些亮度"><option value="sh">暗部</option><option value="mid" selected>中間調</option><option value="hi">亮部</option></select><label>強度 <input type="range" id="rtStr" min="1" max="100" value="50"><span id="rtStrV">50</span></label>';
  if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  const MODES={focus:[['blur','模糊'],['sharp','銳利']],dodge:[['dodge','加亮'],['burn','加深'],['sat','海綿：加飽和'],['desat','海綿：減飽和']]};
  const sync=()=>{const t=S.tool,on=['focus','smudge','dodge'].includes(t);box.style.display=on?'inline-flex':'none';if(!on)return;const m=$('#rtMode');m.style.display=MODES[t]?'':'none';$('#rtRange').style.display=t==='dodge'&&/dodge|burn/.test(RT.tone)?'':'none';
    if(MODES[t]){m.innerHTML=MODES[t].map(([v,n])=>`<option value="${v}">${n}</option>`).join('');m.value=t==='focus'?RT.focus:RT.tone;}};
  const _st=setTool;setTool=function(t){_st(t);sync();if(['focus','smudge','dodge'].includes(t)){view.style.cursor='none';$('#sHint').textContent=T.find(x=>x[0]===t)[4]+'；[ ] 改大小，上方調強度';}};
  if(box.isConnected){$('#rtMode').onchange=e=>{if(S.tool==='focus')RT.focus=e.target.value;else RT.tone=e.target.value;sync();e.target.blur();};$('#rtRange').onchange=e=>{RT.range=e.target.value;e.target.blur();};
    $('#rtStr').oninput=e=>{RT.str=+e.target.value;$('#rtStrV').textContent=e.target.value;};}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();
    const to=k==='r'?(e.shiftKey?'smudge':'focus'):k==='o'&&!e.shiftKey?'dodge':null;if(!to)return;e.preventDefault();e.stopImmediatePropagation();setTool(to);toast(T.find(x=>x[0]===to)[4]);},true);
  let st=null;
  view.addEventListener('pointerdown',e=>{if(!['focus','smudge','dodge'].includes(S.tool)||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const l=sel();
    if(!l||l.type!=='image'||l.locked){toast(!l?'先在圖層面板選一張圖片':l.locked?'這層鎖住了':'這層不是圖片（文字、形狀要先「點陣化」）');return;}
    let mode=S.tool==='smudge'?'smudge':S.tool==='focus'?RT.focus:RT.tone;if(e.altKey){mode=({blur:'sharp',sharp:'blur',dodge:'burn',burn:'dodge'})[mode]||mode;}
    const base=l.bmp;l.bmp=cloneCv(base);const k=l.bmp.width/l.w;st={l,base,mode,r:Math.max(1,S.brush.size*k/2),k:clamp(RT.str/100,.01,1)*(mode==='smudge'?.9:mode==='blur'||mode==='sharp'?.5:.35),range:RT.range,last:null};
    if(S.selA){const sc=selSoftIn(l);st.sel={w:sc.width,h:sc.height,d:sc.getContext('2d').getImageData(0,0,sc.width,sc.height).data};st.selK={x:1,y:1};}
    try{view.setPointerCapture(e.pointerId);}catch(er){}const q=docToBmp(l,toDoc(e));for(const c of rtDabs(st,q))rtApply(st,c);dirty();},true);
  view.addEventListener('pointermove',e=>{if(!st)return;e.stopImmediatePropagation();const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];for(const ev of (evs.length?evs:[e])){const q=docToBmp(st.l,toDoc(ev));for(const c of rtDabs(st,q))rtApply(st,c);}dirty();},true);
  view.addEventListener('pointerup',e=>{if(!st)return;e.stopImmediatePropagation();const s0=st;st=null;S._lbl=({blur:'模糊',sharp:'銳利',smudge:'指尖',dodge:'加亮',burn:'加深',sat:'加飽和',desat:'減飽和'})[s0.mode];commit();},true);
})();
reg('image.retouch','修飾筆刷：在圖片上刷一筆模糊／銳利／指尖／加亮／加深／加飽和／減飽和','layer, mode（blur、sharp、smudge、dodge、burn、sat、desat）, points:[[x,y]…]（畫布像素）, size, strength（1-100）, range（sh、mid、hi，加亮加深用）',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('要是圖片圖層');
  const m=String(a.mode||'blur');if(!['blur','sharp','smudge','dodge','burn','sat','desat'].includes(m))throw new Error('mode 不對');const pts=(a.points||[]).map(p=>docToBmp(l,{x:+p[0],y:+p[1]}));if(!pts.length)throw new Error('要給 points');
  const base=l.bmp;l.bmp=cloneCv(base);rtStroke(l,m,pts,a);S._lbl=({blur:'模糊',sharp:'銳利',smudge:'指尖',dodge:'加亮',burn:'加深',sat:'加飽和',desat:'減飽和'})[m];});

/* v51：整張畫布旋轉／翻轉（影像 → 影像旋轉）。每個圖層的位置、角度一起轉，調整圖層的範圍畫布、參考線也一起轉；選取範圍會清掉。 */
function canvasTurn(deg,flip){const W=S.doc.w,H=S.doc.h,sw=deg===90||deg===-90||deg===270;const W2=sw?H:W,H2=sw?W:H;
  const tp=(x,y)=>{if(flip==='h')return{x:W-x,y};if(flip==='v')return{x,y:H-y};if(deg===90)return{x:H-y,y:x};if(deg===-90||deg===270)return{x:y,y:W-x};if(deg===180)return{x:W-x,y:H-y};return{x,y};};
  const tcv=cv=>{if(!cv)return cv;const o=mk(W2*cv.width/W,H2*cv.height/H),c=o.getContext('2d');c.translate(o.width/2,o.height/2);if(flip==='h')c.scale(-1,1);else if(flip==='v')c.scale(1,-1);else c.rotate(deg*Math.PI/180);c.drawImage(cv,-cv.width/2,-cv.height/2);return o;};
  for(const l of S.layers){if(l.type==='group')continue;if(l.type==='adjust'){if(l.amask)l.amask=tcv(l.amask);continue;}const p=tp(l.x,l.y);l.x=p.x;l.y=p.y;
    if(flip){l.rot=-(l.rot||0);if(flip==='h')l.flipX=!l.flipX;else l.flipY=!l.flipY;}else{let r=(l.rot||0)+deg*Math.PI/180;while(r>Math.PI)r-=2*Math.PI;while(r<=-Math.PI)r+=2*Math.PI;l.rot=r;}}
  S.doc={...S.doc,w:W2,h:H2,guides:(S.doc.guides||[]).map(g=>{if(flip==='h'&&g.o==='v')return{...g,p:W-g.p};if(flip==='v'&&g.o==='h')return{...g,p:H-g.p};if(flip)return g;if(deg===180)return{...g,p:g.o==='v'?W-g.p:H-g.p};
    if(deg===90)return g.o==='h'?{o:'v',p:H-g.p}:{o:'h',p:g.p};return g.o==='h'?{o:'v',p:g.p}:{o:'h',p:W-g.p};})};S.selA=null;S.crop=null;cache&&cache.clear&&cache.clear();}
reg('canvas.rotate','整張畫布旋轉（所有圖層一起轉，畫布長寬會對調）','deg（90＝順時針、-90＝逆時針、180）',a=>{const d=+a.deg;if(![90,-90,180,270].includes(d))throw new Error('deg 要是 90、-90 或 180');canvasTurn(d===270?-90:d);});
reg('canvas.flip','整張畫布翻轉（所有圖層一起鏡像）','dir（h＝左右、v＝上下）',a=>{if(!['h','v'].includes(a.dir))throw new Error('dir 要是 h 或 v');canvasTurn(0,a.dir);});

/* v51：選取範圍描邊（編輯 → 描邊）：沿著選取範圍的邊畫一圈線（v418 起預設畫在目前圖片圖層，可勾新圖層）。用模糊＋門檻做擴大縮小，所以轉角會稍微圓。 */
function strokeSel(o){if(!S.selA)throw new Error('先用框選、套索或魔術棒選一塊');const w=clamp(+o.width||4,1,200),pos=['inside','center','outside'].includes(o.pos)?o.pos:'center',color=o.color||S.brush.color;
  const src=selToCv(),W=src.width,H=src.height,grow=r=>{const c=mk(W,H),x=c.getContext('2d');if(r<=0){x.drawImage(src,0,0);}else{x.filter=`blur(${r/2}px)`;x.drawImage(src,0,0);x.filter='none';}const id=x.getImageData(0,0,W,H),d=id.data;for(let i=3;i<d.length;i+=4)d[i]=d[i]>=6?255:0;x.putImageData(id,0,0);return c;},
    shrink=r=>{const c=mk(W,H),x=c.getContext('2d');x.filter=`blur(${r/2}px)`;x.drawImage(src,0,0);x.filter='none';const id=x.getImageData(0,0,W,H),d=id.data;for(let i=3;i<d.length;i+=4)d[i]=d[i]>=249?255:0;x.putImageData(id,0,0);return c;};
  const outer=pos==='inside'?grow(0):grow(pos==='center'?w/2:w),inner=pos==='outside'?(()=>{const c=mk(W,H),x=c.getContext('2d'),id0=src.getContext('2d').getImageData(0,0,W,H);for(let i=3;i<id0.data.length;i+=4)id0.data[i]=id0.data[i]>=128?255:0;x.putImageData(id0,0,0);return c;})():shrink(pos==='center'?w/2:w);
  const cv=mk(W,H),c=cv.getContext('2d');c.drawImage(outer,0,0);c.globalCompositeOperation='destination-out';c.drawImage(inner,0,0);c.globalCompositeOperation='source-in';c.fillStyle=color;c.fillRect(0,0,W,H);
  return stampDoc(cv,o.newLayer,'描邊');}
/* 把一張跟畫布一樣大的圖蓋到目前圖片圖層（預設），或放成新圖層（使用者勾選時） */
function stampDoc(cv,isNew,name){if(isNew){const n=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,name});addAbove(n);S.sel=n.id;return n;}
  needPix();const l=pixelTarget(true),s0=S.selA;const g=growPix(l);S.selA=null;try{editPixels(l,c=>{docT(c,l);c.drawImage(cv,0,0,S.doc.w,S.doc.h);});}finally{S.selA=s0;}
  if(g){/* 沒畫到圖片外面就收回原本大小 */let out=false;const t=mk(S.doc.w,S.doc.h),tc=t.getContext('2d');tc.drawImage(cv,0,0);tc.globalCompositeOperation='destination-out';tc.translate(g.x,g.y);tc.rotate(l.rot||0);tc.fillRect(-g.w/2,-g.h/2,g.w,g.h);const d=tc.getImageData(0,0,t.width,t.height).data;for(let i=3;i<d.length;i+=4)if(d[i]>8){out=true;break;}if(!out){framePix(l,g.ox,g.oy,g.ox+g.bw,g.oy+g.bh);Object.assign(l,{x:g.x,y:g.y,w:g.w,h:g.h,mask:g.mask,sf:g.sf});}}return l;}
reg('select.stroke','選取範圍描邊：沿著選取範圍的邊畫一圈線（畫在目前圖片圖層）','width（像素）, pos（inside 內側、center 置中、outside 外側）, color, newLayer（true＝放在新圖層）',a=>{strokeSel(a);});
async function strokeSelUI(){if(!S.selA)return toast('先用框選、套索或魔術棒選一塊');const r=await rabyChoose('選取範圍描邊：線要畫在哪裡？',[['outside','外側','線畫在範圍外面，原本的東西不會被蓋到'],['center','置中','一半在裡面一半在外面'],['inside','內側','線畫在範圍裡面']],{check:['放在新圖層（不改原本的圖）',false]});if(!r||r.value==null)return;const pos=r.value;
  const v=await rabyAsk('線的粗細（像素），顏色用目前的前景色',S.lastStrokeW||'6');if(v==null)return;S.lastStrokeW=v;try{if(!r.checked&&S.layers.length&&!canPix(sel())&&!pixelFallback()){askPix(sel());return;}strokeSel({width:parseFloat(v),pos,newLayer:r.checked});S._lbl='描邊';commit();buildProps();toast(r.checked?'已在新圖層畫好描邊':'已畫好描邊');}catch(e){toast(e.message);}}

/* v51：多個圖層互相對齊／平均分佈（選 2 個以上圖層時，屬性面板最上面出現）。對齊的基準是「這些圖層合起來的範圍」；分佈用每個圖層的中心（3 個以上才有）。群組整組移動。 */
function lBox(l){if(l.type==='group')return groupBox(l);if(!boxy(l))return null;const c=Math.abs(Math.cos(l.rot||0)),s=Math.abs(Math.sin(l.rot||0)),w=l.w*c+l.h*s,h=l.w*s+l.h*c;return{x:l.x-w/2,y:l.y-h/2,w,h};}
function lShift(l,dx,dy){if(!dx&&!dy)return;if(l.type==='group')return moveGroup(l,dx,dy);if(l.locked)return;l.x+=dx;l.y+=dy;shiftAmask(l,dx,dy);}
function alignMany(how,ids){const ls=(ids?ids.map(id=>S.layers.find(l=>l.id===id)):selLayers()).filter(Boolean).filter(l=>!ls0Locked(l)).map(l=>({l,b:lBox(l)})).filter(o=>o.b);
  if(ls.length<2)throw new Error('要選 2 個以上能移動的圖層（在圖層面板按住 Ctrl 點）');const X0=Math.min(...ls.map(o=>o.b.x)),Y0=Math.min(...ls.map(o=>o.b.y)),X1=Math.max(...ls.map(o=>o.b.x+o.b.w)),Y1=Math.max(...ls.map(o=>o.b.y+o.b.h));
  if(how==='hdist'||how==='vdist'){if(ls.length<3)throw new Error('平均分佈要選 3 個以上圖層');const h=how==='hdist',k=o=>h?o.b.x+o.b.w/2:o.b.y+o.b.h/2;ls.sort((a,b)=>k(a)-k(b));const a=k(ls[0]),z=k(ls.at(-1));ls.forEach((o,i)=>{const t=a+(z-a)*i/(ls.length-1)-k(o);lShift(o.l,h?t:0,h?0:t);});return;}
  if(how==='hspace'||how==='vspace'){if(ls.length<3)throw new Error('平均間距要選 3 個以上圖層');const h=how==='hspace';ls.sort((a,b)=>h?a.b.x-b.b.x:a.b.y-b.b.y);const tot=ls.reduce((s,o)=>s+(h?o.b.w:o.b.h),0),gap=((h?X1-X0:Y1-Y0)-tot)/(ls.length-1);let p=h?X0:Y0;ls.forEach(o=>{const d=p-(h?o.b.x:o.b.y);lShift(o.l,h?d:0,h?0:d);p+=(h?o.b.w:o.b.h)+gap;});return;}
  ls.forEach(({l,b})=>{let dx=0,dy=0;if(how==='left')dx=X0-b.x;else if(how==='center')dx=(X0+X1)/2-(b.x+b.w/2);else if(how==='right')dx=X1-(b.x+b.w);else if(how==='top')dy=Y0-b.y;else if(how==='middle')dy=(Y0+Y1)/2-(b.y+b.h/2);else if(how==='bottom')dy=Y1-(b.y+b.h);else throw new Error('how 不正確');lShift(l,dx,dy);});}
function ls0Locked(l){return l.locked&&l.type!=='group';}
reg('layers.align','多個圖層互相對齊或平均分佈','how（left、center、right、top、middle、bottom、hdist 水平平均分佈、vdist 垂直平均分佈、hspace 水平間距一樣、vspace 垂直間距一樣）, layers（圖層 id 陣列，預設＝目前選的）',a=>{alignMany(String(a.how||''),a.layers);S._lbl='對齊／分佈';});
(function(){const orig=buildProps;buildProps=function(){orig.apply(this,arguments);const ids=selIds();if(ids.length<2)return;const P=$('#props');
  const h=el('h4','',`對齊與分佈（${ids.length} 個圖層）`),b=el('div','btns'),go=how=>()=>{try{alignMany(how);S._lbl='對齊／分佈';commit();buildProps();}catch(e){toast(e.message);}};
  b.append(uiBtn('靠左',go('left'),'對齊最左邊那個'),uiBtn('水平置中',go('center')),uiBtn('靠右',go('right')),uiBtn('靠上',go('top')),uiBtn('垂直置中',go('middle')),uiBtn('靠下',go('bottom')));
  const b2=el('div','btns');b2.append(uiBtn('左右平均分佈',go('hdist'),'3 個以上：中心點等距'),uiBtn('上下平均分佈',go('vdist'),'3 個以上：中心點等距'),uiBtn('左右間距一樣',go('hspace'),'3 個以上：彼此空隙一樣寬'),uiBtn('上下間距一樣',go('vspace'),'3 個以上：彼此空隙一樣高'));
  const first=P.firstChild;P.insertBefore(b2,first);P.insertBefore(b,b2);P.insertBefore(h,b);};})();

/* v51：選取主體（自動）。不是 AI 模型：用「畫面四周大多是背景」的假設，邊緣取背景顏色群、跟背景差很多又靠中間的當主體，
   兩邊各做顏色分群（k-means）反覆修正，再用相鄰像素平滑（顏色像的鄰居傾向同一邊），最後留大塊、補小洞。背景單純、主體跟背景顏色不同時效果最好。 */
function subjectMask(){const full=mk(S.doc.w,S.doc.h);renderDoc(full,1);return rabySubject.mask(full);}
function refineMask(full,out,k){return rabySubject.refine(full,out,k);}
function rbdSaliency(Lb,w,h){return rabySubject.saliency(Lb,w,h);}
function selectSubject(o){o=o||{};const r=subjectMask();let cv=r.cv;if(o.add&&S.selA){const c=selToCv();c.getContext('2d').drawImage(cv,0,0);cv=c;}
  return setMaskSel(cv,r.how==='alpha'?'已選取：照透明背景切出主體':'已自動選取主體（照顏色判斷，不是 AI）。不準的地方用快速選取刷：直接刷＝加、按住 Alt 刷＝減');}
reg('select.subject','自動選取主體（照顏色和位置判斷，不是 AI 模型，背景單純時最準）','add（true＝加到目前選取）',a=>{selectSubject(a);});
(function(){const orig=selTools;selTools=function(P){orig(P);const b=P.querySelector('.btns');if(!b)return;const x=uiBtn('選取主體',()=>{toast('正在找主體…');setTimeout(()=>{try{selectSubject();}catch(e){toast(e.message);}},30);},'自動選出畫面裡的主要東西（人、商品）。照顏色判斷，不是 AI：背景單純最準');x.classList.add('pri');b.prepend(x);};})();

/* v51：PS 匯出 PDF（整張畫面一張圖，300ppi 決定印出來的大小；可轉印刷四色 CMYK） */
async function exportPdf(o){o=o||{};if(!window.rabySvgPdf)throw new Error('PDF 元件還在載入，請再按一次');const K0=outK();if(K0>1&&!o.cmyk&&!o.noDownload){await psPrint.exportPrint({ppi:Math.round(S.doc.outPpi*(+o.scale||1)),format:'pdf',name:o.name});return;}const k=clamp(+o.scale||1,0.25,4)*K0,ppi=(K0>1?S.doc.ppi:clamp(+o.ppi||300,72,1200))*k;if(S.doc.w*k*S.doc.h*k>1.6e8)throw new Error('印刷四色單張最多 1.6 億像素，請選 0.5x，或改存一般 PDF');const cv=mk(Math.round(S.doc.w*k),Math.round(S.doc.h*k));renderDoc(cv,k);
  const blob=await rabySvgPdf.image(cv,{cmyk:!!o.cmyk,ppi});if(o.noDownload)return blob;download(blob,(o.name||'raby-ps')+'.pdf');
  toast(`PDF 已下載：印出來約 ${blob.mm[0]} × ${blob.mm[1]} mm（${Math.round(ppi/k)}ppi）${o.cmyk?'，印刷四色 CMYK（照一般銅版紙換算，顏色以印刷廠打樣為準）':''}。整張是一張圖，字不能在 PDF 裡改`);return blob;}
reg('export.pdf','匯出 PDF（整張一張圖）','cmyk（true＝印刷四色）, ppi（每英寸像素，預設 300，決定印出來大小）, scale（倍率）, name',a=>exportPdf(a));

/* ---------- v61 實測：一次出多種尺寸（先看預覽、自己勾尺寸、照選的格式、打包成 ZIP）、新文字圖層用內容命名 ---------- */
(function(){
  /* 文字圖層：名字還是預設的「文字 N」就跟著內容改（跟專業軟體一樣看名字就知道是哪段字） */
  const _c=commit;commit=function(){for(const l of S.layers)if(l.type==='text'&&l.text){const auto=/^文字 \d+$/.test(l.name)||l.name===l._an;if(auto){const n=String(l.text).split('\n')[0].trim().slice(0,24)||l.name;l.name=n;l._an=n;}}return _c.apply(this,arguments);};
  const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
  async function multiDlg(){$('#dExp').close();const fmt0=$('#eFmt').value.startsWith('pdf')?'image/jpeg':$('#eFmt').value,nm=$('#eName').value||'raby-ps';
    const d=document.createElement('dialog');d.className='rabyDlg';d.style.cssText='max-width:min(760px,94vw)';
    d.innerHTML='<h3 style="margin:0 0 6px">一次匯出多種尺寸</h3><p style="margin:0 0 10px;color:var(--mut);font-size:13px">每種尺寸都會重新排版（規則排版，不是 AI；特殊版面可能要再微調）。勾選要的尺寸：</p><div class="g" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;max-height:56vh;overflow:auto"></div><div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap"><label>格式 <select class="f"><option value="image/jpeg">JPG（照片、檔案小）</option><option value="image/png">PNG（可透明）</option><option value="image/webp">WebP</option></select></label><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" class="z" checked>打包成一個 ZIP</label></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="c">取消</button><button class="pri ok">下載</button></div>';
    d.querySelector('.f').value=fmt0;const g=d.querySelector('.g'),pick=JSON.parse(localStorage.getItem('raby_ps_multi')||'null')||[0,1,2,3];
    const items=SIZES.map(([W,H,n,desc],i)=>{const l=document.createElement('label');l.style.cssText='display:flex;flex-direction:column;gap:4px;cursor:pointer;font-size:12px';const top=document.createElement('div');top.style.cssText='display:flex;gap:6px;align-items:center';const ck=document.createElement('input');ck.type='checkbox';ck.checked=pick.includes(i);top.append(ck,document.createTextNode(`${n} ${W}×${H}`));
      const box=document.createElement('div');box.style.cssText='height:120px;display:grid;place-items:center;background:#0006;border-radius:8px';const sub=document.createElement('div');sub.textContent=desc;sub.style.opacity='.6';l.append(top,box,sub);g.append(l);return{ck,box,W,H,n};});
    document.body.append(d);d.showModal();
    /* 預覽：一張一張畫，畫小的 */
    (async()=>{for(const it of items){if(!d.open)return;await new Promise(r=>setTimeout(r,20));try{const cv=relayoutRender(it.W,it.H),k=Math.min(140/it.W,112/it.H),t=document.createElement('canvas');t.width=Math.max(1,Math.round(it.W*k));t.height=Math.max(1,Math.round(it.H*k));t.getContext('2d').drawImage(cv,0,0,t.width,t.height);t.style.cssText='border-radius:4px;box-shadow:0 1px 4px #0008';it.box.append(t);}catch(e){it.box.textContent='預覽失敗';}}})();
    const r=await new Promise(res=>{d.querySelector('.c').onclick=()=>res(null);d.addEventListener('cancel',e=>{e.preventDefault();res(null);});d.querySelector('.ok').onclick=()=>res({fmt:d.querySelector('.f').value,zip:d.querySelector('.z').checked,sel:items.map((it,i)=>it.ck.checked?i:-1).filter(i=>i>=0)});});
    d.close();d.remove();if(!r)return;if(!r.sel.length)return toast('沒有勾選任何尺寸');localStorage.setItem('raby_ps_multi',JSON.stringify(r.sel));
    try{await runMulti({sizes:r.sel.map(i=>SIZES[i][2]),format:r.fmt,zip:r.zip,name:nm});}catch(e){toast('匯出失敗：'+e.message);}}
  async function runMulti(a){const list=(a.sizes&&a.sizes.length?a.sizes:SIZES.slice(0,4).map(s=>s[2])).map(n=>{const s=SIZES.find(q=>q[2]===n||q[3]===n||`${q[0]}x${q[1]}`===String(n));if(!s)throw new Error('沒有這個尺寸：'+n+'（可用：'+SIZES.map(q=>q[2]).join('、')+'）');return s;});
    const fmt=ext[a.format]?a.format:a.format==='png'?'image/png':a.format==='webp'?'image/webp':'image/jpeg',q=($('#eQ')?+$('#eQ').value:92)/100,nm=a.name||'raby-ps',files=[];
    for(const[W,H,n]of list){toast(`排版中：${n} ${W}×${H}`);await new Promise(r=>setTimeout(r,20));const cv=relayoutRender(W,H);let c2=cv;if(fmt==='image/jpeg'){c2=mk(W,H);const x=c2.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.drawImage(cv,0,0);}
      const b=await new Promise(r=>c2.toBlob(r,fmt,q));if(!b)throw new Error('圖片太大做不出來');files.push({name:`${nm}-${n}-${W}x${H}.${ext[fmt]}`,blob:b});}
    if(a.noDownload)return files;
    if(a.zip!==false&&files.length>1&&window.rabyZip){download(await rabyZip(files),`${nm}-${files.length}種尺寸.zip`);toast(`已匯出 ${files.length} 種尺寸，打包成一個 ZIP`);}
    else{for(const f of files){download(f.blob,f.name);await new Promise(r=>setTimeout(r,400));}toast(`已匯出 ${files.length} 種尺寸（瀏覽器若詢問，請允許下載多個檔案）`);}return files.length;}
  $('#eMulti').onclick=multiDlg;$('#eMulti').textContent='一次匯出多種尺寸…';$('#eMulti').title='先看每種尺寸重新排版的樣子，再勾要的尺寸';
  reg('export.multi','一次匯出多種尺寸（每種重新排版）','sizes（正方、直式、限動、橫幅、寬螢幕、A4，不給＝前四種）, format（jpg、png、webp）, zip（預設 true）, name, noDownload',a=>runMulti(a));
})();

/* v63：圖層面板下方按鈕（學專業軟體的習慣：遮罩、樣式、純色、Ctrl 點＝加在下面） */
(()=>{
  function addBelow(l){const b=sel();if(!b)return addLayer(l,0);const blk=b.type==='group'?blockOf(b):[b];l.parent=b.parent||null;return addLayer(l,Math.min(...blk.map(idxOf)));}
  window.addBelow=addBelow;
  function newBlank(below,name,color){const cv=mk(S.doc.w,S.doc.h);if(color){const c=cv.getContext('2d');c.fillStyle=color;c.fillRect(0,0,cv.width,cv.height);}const l=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,name});below?addBelow(l):addAbove(l);S.sel=l.id;S.multi=[];return l;}
  const add=$('#lAdd');add.onclick=e=>{const below=e&&(e.ctrlKey||e.metaKey);newBlank(below,'空白圖層');S._lbl='新增空白圖層';commit();buildProps();if(below)toast('已加在選取圖層的下面');};
  add.title='新增空白圖層（按住 Ctrl 點＝加在下面）';
  const box=$('#lbtns'),mkB=(id,txt,title,fn,after)=>{const b=document.createElement('button');b.id=id;b.textContent=txt;b.title=title;b.onclick=fn;after.after(b);return b;};
  const bMask=mkB('lMask','＋遮罩','加上遮罩：有選取範圍＝只留選取的地方；沒有＝整個顯示，之後用橡皮擦藏起來',()=>{const l=sel();if(!l)return toast('請先選一個圖層');if(psMask.of(l)){S.maskEdit=true;buildProps();return toast('這層已經有遮罩，已打開「編輯遮罩」');}maskFromSel();},$('#lAdj'));
  const bFill=mkB('lFill','＋純色','加一層滿版的純色（用目前的前景色），按住 Ctrl 點＝加在下面，適合當背景',e=>{const below=e&&(e.ctrlKey||e.metaKey);newBlank(below,'純色 '+S.brush.color,S.brush.color);S._lbl='新增純色圖層';commit();buildProps();toast(below?'已在下面加一層純色':'已加一層純色（要當背景：按住 Ctrl 點，或 Ctrl+Shift+[ 移到最下面）');},bMask);
  const bFx=mkB('lFx','樣式','圖層樣式：陰影、描邊、光暈、斜角浮雕',()=>{const l=sel();if(!l)return toast('請先選一個圖層');const h=[...document.querySelectorAll('#props h4')].find(h=>/圖層樣式/.test(h.textContent));if(!h)return toast('這種圖層沒有樣式');const sec=h.closest('.sec')||h;if(sec.classList&&sec.classList.contains('closed'))h.click();h.scrollIntoView({block:'start',behavior:'smooth'});h.animate([{background:'var(--acc)'},{background:'transparent'}],{duration:900});},$('#lGrp'));
  reg('layer.fill','新增滿版純色圖層','color（色碼，預設前景色）, below（true＝加在選取圖層下面）, name',a=>{const c=a.color||S.brush.color;const l=newBlank(!!a.below,a.name||('純色 '+c),c);S._lbl='新增純色圖層';return l.id;});
  reg('layer.addBelow','新增空白圖層（放在選取的圖層下面）','name',a=>{const l=newBlank(true,a.name?String(a.name).slice(0,40):'空白圖層');S._lbl='新增空白圖層';return l.id;});
})();

/* v64 縮圖金字塔：大圖縮得很小顯示時（例如 6000×4000 的照片在「符合視窗」），每一格都把整張大圖縮下來畫很慢。
   先做好 1/2、1/4…的小圖（第一次用到時才做），畫的時候挑「剛好比畫面需要大一點」的那張。正在畫的圖層不用（像素還在變）；
   commit 時把選取圖層的小圖丟掉（有些修圖動作會直接改原本的畫布）。 */
/* v429：以「畫布」記住小圖，復原／重做回到舊畫布時小圖還在，不用重縮；只改一塊的（畫布上有 __chg 記號）從上一張的小圖抄過來、只重縮那一塊。
   小圖總量超過 MIP_MAX 就丟掉 3 秒以上沒用到的（從最久的開始）。 */
let MIP=new WeakMap(),MIPL=[],MIPB=0;const MIP_MAX=window.rabyMob?90e6:(navigator.deviceMemory||8)<=4?150e6:400e6;
/* v440：lv[k]＝縮成 1/2^k 的圖。上一張（__chg.base）有同一級的就抄過來，只把改到的那塊從原圖一路縮下來補上，不用先做出 1/2 那張大的 */
function mipLevel(e,cv,k){if(e.lv[k])return e.lv[k];const f=1<<k;let nw=cv.width,nh=cv.height;for(let i=0;i<k;i++){nw=Math.floor(nw/2);nh=Math.max(1,Math.floor(nh/2));}
  const ch=cv.__chg,be=ch&&ch.base!==cv&&MIP.get(ch.base),bl=be&&be.lv[k];let t=null;
  if(bl&&bl.width===nw&&bl.height===nh&&cv.width%f===0&&cv.height%f===0){const x0=Math.max(0,Math.floor(ch.box[0]/f)-3),y0=Math.max(0,Math.floor(ch.box[1]/f)-3),x1=Math.min(nw,Math.ceil(ch.box[2]/f)+3),y1=Math.min(nh,Math.ceil(ch.box[3]/f)+3);
    if((x1-x0)*(y1-y0)<nw*nh*.6){t=mk(nw,nh);const x=t.getContext('2d');x.drawImage(bl,0,0);if(x1>x0&&y1>y0){
        /* 多帶 4 點的邊，縮完再切掉，邊上才會跟整張縮的一樣 */const ax=Math.max(0,x0-4),ay=Math.max(0,y0-4),bx=Math.min(nw,x1+4),by=Math.min(nh,y1+4);let sw=(bx-ax)*f,sh=(by-ay)*f,sc=mk(sw,sh);/* 先原尺寸剪下來：直接從大圖縮，瀏覽器會先替整張大圖做一套縮圖 */sc.getContext('2d').drawImage(cv,ax*f,ay*f,sw,sh,0,0,sw,sh);for(let i=0;i<k;i++){const q=mk(sw/2,sh/2),z=q.getContext('2d');z.imageSmoothingQuality='high';z.drawImage(sc,0,0,sw,sh,0,0,sw/2,sh/2);sc=q;sw/=2;sh/=2;}
        x.clearRect(x0,y0,x1-x0,y1-y0);x.drawImage(sc,x0-ax,y0-ay,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);}}}
  if(!t){const cur=k>1?mipLevel(e,cv,k-1):cv;t=mk(nw,nh);const x=t.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cur,0,0,nw,nh);}
  e.lv[k]=t;const b=t.width*t.height*4;e.b+=b;MIPB+=b;return t;}
function mipTrim(now){MIPL.sort((a,b)=>a.t-b.t);while(MIPB>MIP_MAX&&MIPL.length&&now-MIPL[0].t>3000){const e=MIPL.shift();MIPB-=e.b;e.lv=[null];e.b=0;e.off=true;}}
function mipPick(c,l,s){if(l.type!=='image'||!s||!s.cv||paintingL(l)||s.cv.width*s.cv.height<2e6)return s;const m=c.getTransform(),sc=Math.hypot(m.a,m.b);if(!sc)return s;
  const need=Math.max(1,s.dw*sc);if(s.cv.width<need*2)return s;const now=performance.now();
  let e=MIP.get(s.cv);if(!e||e.off){e={lv:[null],b:0,t:now};MIP.set(s.cv,e);MIPL.push(e);}e.t=now;
  let i=0,w=s.cv.width;while(true){const nw=Math.floor(w/2);if(nw<need*1.05||nw<64)break;w=nw;i++;}if(!i)return s;
  let t=e.lv[i];if(!t){t=mipLevel(e,s.cv,i);if(MIPB>MIP_MAX)mipTrim(now);}return{cv:t,dw:s.dw,dh:s.dh};}
/* 有些修圖動作會直接改原本的畫布：存檔點時把「選取圖層現在那張」的小圖丟掉，其他的（舊步驟的畫布）留著 */
function mipDropLayer(id){const l=S.layers.find(x=>x.id===id),cv=l&&l.bmp,e=cv&&MIP.get(cv);if(e){MIPB-=e.b;e.b=0;e.off=true;e.lv=[null];MIPL=MIPL.filter(x=>x!==e);MIP.delete(cv);}}
{const _c=commit;commit=function(){try{(typeof selIds==='function'?selIds():[S.sel]).forEach(mipDropLayer);}catch(e){}return _c.apply(this,arguments);};}

/* v65 漸層工具：直線／放射／對稱，前景→背景或前景→透明，不透明度，在遮罩上畫＝由顯示漸漸變成藏起來 */
var GR={type:'linear',mode:'fgbg',op:100};
applyGradient=function(p0,p1,o){o=Object.assign({},GR,o||{});const l0=sel(),onMask=!!(S.maskEdit&&l0&&psMask.of(l0));
  const l=onMask?(l0.type==='image'?l0:psMask.proxy(l0)):pixelTarget(true);if(!l)return;
  const c1=o.c1||S.brush.color,c2=o.mode==='clear'?hexA(c1,0):(o.c2||S.brush.color2);
  /* 平滑過渡（像專業軟體的「平滑度」）：中間多放幾個色標，用 smoothstep 曲線，放射光暈才不會有一圈明顯的邊 */
  const rgba=v=>{const m=/rgba?\(([^)]+)\)/.exec(v);if(m){const q=m[1].split(',').map(Number);return[q[0],q[1],q[2],q[3]==null?1:q[3]];}const n=hexRgb(v);return[n[0],n[1],n[2],1];};
  const stops=(g,a,b,from,to)=>{const A=rgba(a),B=rgba(b);for(let i=0;i<=12;i++){const t=i/12,u=o.smooth===false?t:t*t*(3-2*t),q=A.map((x,k)=>x+(B[k]-x)*u);g.addColorStop(from+(to-from)*t,`rgba(${q[0]|0},${q[1]|0},${q[2]|0},${q[3].toFixed(3)})`);}};
  const grad=(c,a,b)=>{const r=Math.hypot(p1.x-p0.x,p1.y-p0.y)||1;let g;
    if(o.type==='radial'){g=c.createRadialGradient(p0.x,p0.y,0,p0.x,p0.y,r);stops(g,a,b,0,1);}
    else if(o.type==='reflect'){g=c.createLinearGradient(2*p0.x-p1.x,2*p0.y-p1.y,p1.x,p1.y);stops(g,b,a,0,.5);stops(g,a,b,.5,1);}
    else{g=c.createLinearGradient(p0.x,p0.y,p1.x,p1.y);stops(g,a,b,0,1);}return g;};
  const paint=(c,a,b,replace)=>{docT(c,l);if(replace){c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);c.restore();}c.globalAlpha=clamp(o.op/100,0,1);c.fillStyle=grad(c,a,b);c.fillRect(-1e5,-1e5,2e5,2e5);};
  if(onMask){const bmp=l.bmp;l.bmp=l.mask;try{editPixels(l,c=>paint(c,'rgba(0,0,0,1)','rgba(0,0,0,0)',o.op>=100));l.mask=l.bmp;}finally{l.bmp=bmp;}if(l.__real)l.__put(l.mask);S._lbl='遮罩漸層';}
  else{editPixels(l,c=>paint(c,c1,c2,false));S._lbl='漸層';}
  commit();buildProps();};
reg('image.gradient','畫漸層（在目前圖片圖層，或正在編輯的遮罩上）','x0,y0,x1,y1（畫布像素，起點到終點）, type（linear 直線、radial 放射、reflect 對稱）, mode（fgbg 前景色到背景色、clear 前景色到透明）, opacity（0-100）, c1, c2（顏色，不給＝前景／背景色）, mask（true＝畫在遮罩上：起點顯示、終點藏起來）',a=>{
  if(!a.mask)needPix();const m0=S.maskEdit;if(a.mask){const l=sel();if(!l||!psMask.of(l))throw new Error('這個圖層沒有遮罩');S.maskEdit=true;}
  try{applyGradient({x:+a.x0,y:+a.y0},{x:+a.x1,y:+a.y1},{type:a.type||GR.type||'linear',mode:a.mode||GR.mode||'fgbg',op:a.opacity==null?100:+a.opacity,c1:a.c1,c2:a.c2});}finally{S.maskEdit=m0;}});
{const opt=$('#opt'),box=el('span');box.id='grOpt';box.style.cssText='display:none;gap:8px;align-items:center';
  box.innerHTML='<select id="grType" title="漸層形狀"><option value="linear">直線</option><option value="radial">放射（從中心往外）</option><option value="reflect">對稱（中間往兩邊）</option></select><select id="grMode" title="顏色"><option value="fgbg">前景色 → 背景色</option><option value="clear">前景色 → 透明</option></select><label>不透明 <input type="range" id="grOp" min="1" max="100" value="100"><span id="grOpV">100</span>%</label>';
  if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  const sync=()=>{box.style.display=S.tool==='grad'?'inline-flex':'none';};
  const _st=setTool;setTool=function(t){_st(t);sync();if(t==='grad'){const l=sel();$('#sHint').textContent=(S.maskEdit&&l&&psMask.of(l))?'在遮罩上拖曳：起點顯示、終點藏起來（倒影、淡出常用）':'拖曳畫漸層；上方可選放射、前景到透明、不透明度';}};
  if(box.isConnected){$('#grType').onchange=e=>{GR.type=e.target.value;e.target.blur();};$('#grMode').onchange=e=>{GR.mode=e.target.value;e.target.blur();};$('#grOp').oninput=e=>{GR.op=+e.target.value;$('#grOpV').textContent=e.target.value;};}}
reg('select.rect','框出矩形或橢圓選取範圍','x, y, w, h（畫布像素）, ellipse（true＝橢圓）, feather（羽化像素，可不給）',a=>{const k=a.ellipse?'ellipse':'rect';S.selA={kind:k,x:+a.x,y:+a.y,w:+a.w,h:+a.h,inv:false};if(+a.feather>0&&typeof selModify==='function')selModify('feather',+a.feather);dirtyView=true;});

/* v65 鋼筆（P）：點＝直線錨點、拖曳＝曲線錨點（Alt 拖＝只拉後面把手、轉角），Shift＝每 45 度；點第一個點或按 Enter＝封閉並變成選取範圍；Backspace 刪最後一點、Esc 取消。
   商品去背的標準做法：比「選取主體」準，黑底黑瓶也行。存在 S.pen={pts:[{x,y,i,o}]}（i/o 是前後把手，文件座標）。 */
function penPath(pts,close){const p=new Path2D();if(!pts.length)return p;p.moveTo(pts[0].x,pts[0].y);
  const seg=(a,b)=>{const c1=a.o||a,c2=b.i||b;if(c1===a&&c2===b)p.lineTo(b.x,b.y);else p.bezierCurveTo(c1.x,c1.y,c2.x,c2.y,b.x,b.y);};
  for(let i=1;i<pts.length;i++)seg(pts[i-1],pts[i]);if(close&&pts.length>2){seg(pts[pts.length-1],pts[0]);p.closePath();}return p;}
function penToSel(pts,o){o=o||{};pts=pts||(S.pen&&S.pen.pts);if(!pts||pts.length<3){toast('至少要 3 個點才能變成選取範圍');return false;}
  const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');c.fillStyle='#fff';c.fill(penPath(pts,true));
  let base=null;if(o.mode&&o.mode!=='new'&&S.selA)base=selToCv();
  if(base){const b=base.getContext('2d');b.globalCompositeOperation=o.mode==='sub'?'destination-out':'source-over';b.drawImage(cv,0,0);S.pen=null;dirtyView=true;return setMaskSel(base,'已把路徑'+(o.mode==='sub'?'從選取範圍減掉':'加到選取範圍'));}
  S.pen=null;dirtyView=true;return setMaskSel(cv,'已把路徑變成選取範圍（可再羽化、做遮罩、複製成新圖層）');}
function drawPen(c){const P=S.pen;if(!P||!P.pts.length)return;const sc=q=>toScr(q),pts=P.pts;
  c.save();c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.setTransform(S.zoom,0,0,S.zoom,S.panX,S.panY);c.lineWidth=1.5/S.zoom;c.stroke(penPath(pts,false));
  if(P.hover&&!P.drag){const a=pts[pts.length-1],h=P.hover,p=new Path2D();p.moveTo(a.x,a.y);const c1=a.o||a;p.bezierCurveTo(c1.x,c1.y,h.x,h.y,h.x,h.y);c.setLineDash([4/S.zoom,4/S.zoom]);c.stroke(p);c.setLineDash([]);}
  c.setTransform(1,0,0,1,0,0);
  pts.forEach((q,i)=>{const s=sc(q);for(const h of[q.i,q.o])if(h){const t=sc(h);c.strokeStyle='#4da3ffaa';c.lineWidth=1;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(t.x,t.y);c.stroke();c.fillStyle='#4da3ff';c.beginPath();c.arc(t.x,t.y,3,0,7);c.fill();}
    c.fillStyle=i===0&&pts.length>2?'#ffd34d':'#fff';c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.fillRect(s.x-4,s.y-4,8,8);c.strokeRect(s.x-4,s.y-4,8,8);});
  c.restore();}
reg('select.path','用鋼筆路徑做選取範圍（商品去背最準）','pts:[[x,y]…] 或 [[x,y,入把手x,入把手y,出把手x,出把手y]…]（畫布像素，把手可省略＝直線）, d（SVG 路徑字串，可代替 pts）, mode（new、add、sub）, feather（羽化像素）',a=>{
  let ok;if(a.d){const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');c.fillStyle='#fff';c.fill(new Path2D(a.d));let base=null;if(a.mode&&a.mode!=='new'&&S.selA){base=selToCv();const b=base.getContext('2d');b.globalCompositeOperation=a.mode==='sub'?'destination-out':'source-over';b.drawImage(cv,0,0);}ok=setMaskSel(base||cv,'已把路徑變成選取範圍');}
  else{const pts=(a.pts||[]).map(q=>({x:+q[0],y:+q[1],i:q.length>=4?{x:+q[2],y:+q[3]}:null,o:q.length>=6?{x:+q[4],y:+q[5]}:null}));ok=penToSel(pts,{mode:a.mode});}
  if(!ok)throw new Error('路徑太少點或是空的');if(+a.feather>0)selModify('feather',+a.feather);});
(function(){const tb=$('#tools');TOOLS.push(['pen','','鋼筆 (P)']);ICON.pen='<path d="M4 16l3-1 8-8-2-2-8 8-1 3z"/><path d="M12 6l2 2"/><circle cx="4.5" cy="15.5" r=".6"/>';LABEL.pen='鋼筆';
  const hint='點一下＝直線點，拖曳＝曲線點（Alt 拖＝轉角）；點第一個點或按 Enter＝變成選取範圍；Backspace 刪一點、Esc 取消';if(typeof HINTS!=='undefined')HINTS.pen=hint;
  if(tb){const ref=tb.querySelector('button[data-t="lasso"]');const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ICON.pen+'</svg><span>鋼筆</span>';b.dataset.t='pen';b.title='鋼筆 (P)：'+hint;b.setAttribute('aria-label','鋼筆 (P)');b.append(el('i','kb','P'));b.onclick=()=>{setTool('pen');toast(hint);};ref?ref.after(b):tb.append(b);}
  const _st=setTool;setTool=function(t){if(t!=='pen'&&S.pen){S.pen=null;dirtyView=true;}_st(t);if(t==='pen'){view.style.cursor='crosshair';$('#sHint').textContent=hint;}};
  let d=null;const snap=(a,p)=>{const dx=p.x-a.x,dy=p.y-a.y,r=Math.hypot(dx,dy),t=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);return{x:a.x+r*Math.cos(t),y:a.y+r*Math.sin(t)};};
  view.addEventListener('pointerdown',e=>{if(S.tool!=='pen'||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
    let p=toDoc(e);if(!S.pen)S.pen={pts:[]};const pts=S.pen.pts;
    if(pts.length>2){const f=toScr(pts[0]),r=view.getBoundingClientRect();if(Math.hypot(e.clientX-r.left-f.x,e.clientY-r.top-f.y)<9){d={close:true,a:pts[0],x0:e.clientX,y0:e.clientY};try{view.setPointerCapture(e.pointerId);}catch(er){}return;}}
    if(e.shiftKey&&pts.length)p=snap(pts[pts.length-1],p);
    const a={x:p.x,y:p.y,i:null,o:null};pts.push(a);d={a,x0:e.clientX,y0:e.clientY};S.pen.drag=true;try{view.setPointerCapture(e.pointerId);}catch(er){}dirtyView=true;},true);
  view.addEventListener('pointermove',e=>{if(S.tool!=='pen'||!S.pen)return;const p=toDoc(e);
    if(!d){S.pen.hover=p;dirtyView=true;return;}e.stopImmediatePropagation();if(Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<3)return;
    let h=p;if(e.shiftKey)h=snap(d.a,p);d.a.o={x:h.x,y:h.y};if(!e.altKey&&!d.brk)d.a.i={x:2*d.a.x-h.x,y:2*d.a.y-h.y};else{d.brk=true;if(!d.close&&!d.a.i)d.a.i=null;}dirtyView=true;},true);
  view.addEventListener('pointerup',e=>{if(S.tool!=='pen'||!d)return;e.stopImmediatePropagation();const dd=d;d=null;if(S.pen)S.pen.drag=false;
    if(dd.close){if(dd.a.o&&!dd.brk){/* 在起點拖曳＝調整起點的入把手 */const o=dd.a.o;dd.a.i={x:2*dd.a.x-o.x,y:2*dd.a.y-o.y};dd.a.o=o;}penToSel(null,{mode:e.altKey?'sub':e.shiftKey?'add':'new'});}dirtyView=true;},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(S.tool==='pen'&&S.pen){if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();penToSel();return;}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();S.pen=null;dirtyView=true;toast('已取消路徑');return;}
      if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();e.stopImmediatePropagation();S.pen.pts.pop();if(!S.pen.pts.length)S.pen=null;dirtyView=true;return;}}
    if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='p'){e.preventDefault();e.stopImmediatePropagation();setTool('pen');toast(hint);}},true);
})();

/* v65 加亮／加深／海綿：一筆之內不會一直疊加（跟專業軟體的「不透明度」一樣，同一筆刷過兩次不會更深），筆刷邊緣一律柔和。
   以前每個點各自疊上去，大筆刷會出現一圈一圈的條紋。做法：記錄這一筆每個像素的「覆蓋量」（取最大值），從刷之前的原圖算結果。 */
{const _ra=rtApply;rtApply=function(st,c){if(!/^(dodge|burn|sat|desat|sharp)$/.test(st.mode))return _ra(st,c);
  const l=st.l,W=l.bmp.width,H=l.bmp.height,r=st.r,x0=Math.max(0,Math.floor(c.x-r)),y0=Math.max(0,Math.floor(c.y-r)),x1=Math.min(W,Math.ceil(c.x+r)),y1=Math.min(H,Math.ceil(c.y+r)),w=x1-x0,h=y1-y0;if(w<1||h<1)return;
  if(!st.base)st.base=cloneCv(l.bmp);if(!st.cov||st.cov.length!==W*H)st.cov=new Uint8Array(W*H);if(!st.bctx)st.bctx=st.base.getContext('2d',{willReadFrequently:true});
  const ctx=l.bmp.getContext('2d',{willReadFrequently:true}),id=ctx.getImageData(x0,y0,w,h),d=id.data,bd=st.bctx.getImageData(x0,y0,w,h).data,hard=Math.min(S.brush.hard,.15),cap=clamp(st.k/.35,0,1),mode=st.mode,sel=st.sel,sk=st.selK,cov=st.cov;let rf=null;if(mode==='sharp'){const pad=Math.ceil(Math.max(2,r*.12)*3)+2,bx=Math.max(0,x0-pad),by=Math.max(0,y0-pad),bw=Math.min(W,x1+pad)-bx,bh=Math.min(H,y1+pad)-by,t=mk(bw,bh),tc=t.getContext('2d',{willReadFrequently:true});tc.filter=`blur(${Math.max(.8,Math.min(3,r*.05))}px)`;tc.drawImage(st.base,bx,by,bw,bh,0,0,bw,bh);rf=tc.getImageData(x0-bx,y0-by,w,h).data;}
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const dx=x0+i+.5-c.x,dy=y0+j+.5-c.y,dist=Math.hypot(dx,dy)/r;if(dist>=1)continue;let wt=dist<=hard?1:1-(dist-hard)/Math.max(1e-3,1-hard);wt=wt*wt*(3-2*wt)*cap;
    if(sel){const sx=Math.min(sel.w-1,Math.floor((x0+i)*sk.x)),sy=Math.min(sel.h-1,Math.floor((y0+j)*sk.y));wt*=sel.d[(sy*sel.w+sx)*4+3]/255;}
    const ci=(y0+j)*W+x0+i,v=Math.round(wt*255);if(v<=cov[ci])continue;cov[ci]=v;const a0=v/255,p=(j*w+i)*4;let R=bd[p],G=bd[p+1],B=bd[p+2];
    if(mode==='sharp'){/* 只銳利亮度、小差異不動（不會把暗部雜點放大）、同一筆刷兩次不會越來越硬 */const Y=.299*R+.587*G+.114*B,q=(j*w+i)*4,Yr=.299*rf[q]+.587*rf[q+1]+.114*rf[q+2];let df=Y-Yr;const ad=Math.abs(df),th=ad<2?0:ad>7?1:(ad-2)/5;df*=th*th*(3-2*th)*a0*1.4;R+=df;G+=df;B+=df;}
    else if(mode==='dodge'||mode==='burn'){const L=(.299*R+.587*G+.114*B)/255,rw=st.range==='sh'?Math.max(0,1-L*2.2):st.range==='hi'?Math.max(0,L*2.2-1.2):(4*L*(1-L))**2,a=a0*Math.max(0,rw)*.5;
      if(mode==='dodge'){/* 三個色版加同樣的亮度：色相、色彩濃度不變（以前往白推會灰一塊；照比例放大暗部會偏紅） */const dl=(1-L)*a*255*Math.min(1,L/.12);/* 純黑（瞳孔）不會被推成灰 */R+=dl;G+=dl;B+=dl;}else{R-=R*a;G-=G*a;B-=B*a;}}
    else{const Y=.299*R+.587*G+.114*B,s=mode==='sat'?1+a0*.6:1-a0*.6;R=Y+(R-Y)*s;G=Y+(G-Y)*s;B=Y+(B-Y)*s;}
    d[p]=R;d[p+1]=G;d[p+2]=B;d[p+3]=bd[p+3];}
  ctx.putImageData(id,x0,y0);};}

/* v67 棚拍背景變乾淨（學修圖師的「平場」做法）：淺色棚拍常常背景灰灰的、上亮下暗、偏紫或偏黃，又跟白衣服一樣亮，
   選取主體抓不準，整張調亮又會把白衣服一起爆掉。做法：
   1. 縮小圖上用畫面四邊的背景點，配一個平滑的「背景亮度面」（二次曲面，排除跟它差很多的點再配幾次）。
   2. 從四邊往內長出背景範圍：相鄰點差很小（背景是慢慢變的，碰到人或衣服的邊就停），而且跟背景面差不多（地上的影子也算）。
   3. 用照片明暗把範圍邊緣貼齊（refineMask），放回原尺寸。
   4. 範圍裡每個點＝目標亮度 ×（原本 ÷ 背景面）：灰變白、不均勻和色偏都消失，影子照比例留著（可調保留多少）。
   不是 AI：主體跟背景幾乎同色又沒有邊（白衣服貼白牆）時可能會被吃進背景，介面要照實講。 */
function bgFit(D,w,h){const band=Math.max(2,Math.round(Math.min(w,h)*.05)),pts=[];
  for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2)if(x<band||y<band||x>=w-band||y>=h-band)pts.push(y*w+x);
  const bas=(x,y)=>[1,x,y,x*x,x*y,y*y];let use=pts.map(()=>true),C=null;
  const solve=(A,b)=>{const n=6,M=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];const v=M[c][c]||1e-9;for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/v;for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k];}}return M.map((r,i)=>r[n]/(r[i]||1e-9));};
  const ev=(c,x,y)=>c[0]+c[1]*x+c[2]*y+c[3]*x*x+c[4]*x*y+c[5]*y*y;
  for(let it=0;it<5;it++){const A=[...Array(6)].map(()=>new Float64Array(6)),B=[0,1,2].map(()=>new Float64Array(6));
    pts.forEach((p,i)=>{if(!use[i])return;const f=bas((p%w)/w,Math.floor(p/w)/h);for(let a=0;a<6;a++){for(let b=0;b<6;b++)A[a][b]+=f[a]*f[b];for(let ch=0;ch<3;ch++)B[ch][a]+=f[a]*D[p*4+ch];}});
    C=[0,1,2].map(ch=>solve(A.map(r=>[...r]),[...B[ch]]));
    const res=pts.map(p=>{const x=(p%w)/w,y=Math.floor(p/w)/h;let s=0;for(let ch=0;ch<3;ch++)s=Math.max(s,Math.abs(ev(C[ch],x,y)-D[p*4+ch]));return s;});
    const ok=res.filter((r,i)=>use[i]).sort((a,b)=>a-b),med=ok[ok.length>>1]||1;use=res.map(r=>r<Math.max(5,med*3));}
  return{C,ev};}
function bgCleanMask(src,tol){const W=src.width,H=src.height,k=Math.min(1,700/Math.max(W,H)),w=Math.max(8,Math.round(W*k)),h=Math.max(8,Math.round(H*k)),N=w*h;
  const a=mk(w,h),ac=a.getContext('2d',{willReadFrequently:true});ac.imageSmoothingQuality='high';ac.filter='blur(0.7px)';ac.drawImage(src,0,0,w,h);const D=ac.getImageData(0,0,w,h).data;
  const F=bgFit(D,w,h),mod=new Float32Array(N*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let ch=0;ch<3;ch++)mod[(y*w+x)*3+ch]=F.ev(F.C[ch],x/w,y/h);
  const m=new Uint8Array(N),q=new Int32Array(N),dev=new Float32Array(N),over=new Float32Array(N),step=3.2;
  const flood=(relax)=>{for(let p=0;p<N;p++){let s2=0,o=0;for(let ch=0;ch<3;ch++){const d=D[p*4+ch]-mod[p*3+ch];s2=Math.max(s2,Math.abs(d));o=Math.max(o,d);}dev[p]=s2;over[p]=o;}
    /* 比背景面暗（影子）放寬，比背景面亮（白衣服）收緊 */
    /* v69 relax：地板反光這種「比背景亮、但顏色（色偏）跟背景一樣、而且平滑」的地方也算背景（以前會留下一塊塊亮斑） */
    const chr=p=>{const a=(D[p*4]+D[p*4+1]+D[p*4+2])/3,b=(mod[p*3]+mod[p*3+1]+mod[p*3+2])/3;let c=0;for(let ch=0;ch<3;ch++)c=Math.max(c,Math.abs((D[p*4+ch]-a)-(mod[p*3+ch]-b)));return c;};
    const okP=p=>dev[p]<tol&&(over[p]<Math.max(6,tol*.25)||(relax&&over[p]<tol*.7&&chr(p)<3.5));m.fill(0);let qh=0,qt=0;
    const seed=p=>{if(!m[p]&&dev[p]<tol*.5&&okP(p)){m[p]=1;q[qt++]=p;}};for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x);}for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1);}
    while(qh<qt){const p=q[qh++],x=p%w,y=(p-x)/w;for(const [dx,dy] of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const n=ny*w+nx;if(m[n]||!okP(n))continue;
        if(Math.max(Math.abs(D[n*4]-D[p*4]),Math.abs(D[n*4+1]-D[p*4+1]),Math.abs(D[n*4+2]-D[p*4+2]))>step)continue;m[n]=1;q[qt++]=n;}}};
  /* 第二輪：用找到的背景點本身做一張很模糊的「背景亮度圖」（只平均背景點），比二次曲面更貼地板和牆的接縫，再長一次 */
  const modelCv=mk(w,h);const refit=()=>{const t=mk(w,h),tc=t.getContext('2d'),id=tc.createImageData(w,h);for(let p=0;p<N;p++){id.data[p*4]=D[p*4];id.data[p*4+1]=D[p*4+1];id.data[p*4+2]=D[p*4+2];id.data[p*4+3]=m[p]?255:0;}tc.putImageData(id,0,0);
    const mc=modelCv.getContext('2d',{willReadFrequently:true});mc.clearRect(0,0,w,h);mc.filter=`blur(${Math.max(4,Math.round(Math.max(w,h)/14))}px)`;mc.drawImage(t,0,0);mc.filter='none';
    const md=mc.getImageData(0,0,w,h).data;for(let p=0;p<N;p++){const al=md[p*4+3]/255,wq=Math.min(1,al*4);for(let ch=0;ch<3;ch++){const e=F.ev(F.C[ch],(p%w)/w,Math.floor(p/w)/h);mod[p*3+ch]=al>0.01?md[p*4+ch]*wq+e*(1-wq):e;}}
    const oid=mc.createImageData(w,h);for(let p=0;p<N;p++){for(let ch=0;ch<3;ch++)oid.data[p*4+ch]=mod[p*3+ch];oid.data[p*4+3]=255;}mc.putImageData(oid,0,0);};
  flood();refit();flood();refit();flood(true);
  /* 主體裡的小洞不要；背景裡被圍住的小塊（灰塵、小雜點）補進背景 */
  const lab=new Int32Array(N).fill(-1),sizes=[];for(let p=0;p<N;p++){if(m[p]||lab[p]>=0)continue;const id=sizes.length;let n=0;const st=[p];lab[p]=id;while(st.length){const c=st.pop();n++;const x=c%w,y=(c-x)/w;for(const [dx,dy] of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const nn=ny*w+nx;if(!m[nn]&&lab[nn]<0){lab[nn]=id;st.push(nn);}}}sizes.push(n);}
  const small=N*.0015;for(let p=0;p<N;p++)if(!m[p]&&sizes[lab[p]]<small)m[p]=1;
  const mc=mk(w,h),mcc=mc.getContext('2d'),id=mcc.createImageData(w,h);for(let p=0;p<N;p++)id.data[p*4+3]=m[p]?255:0;mcc.putImageData(id,0,0);
  const out=mk(W,H),oc=out.getContext('2d');oc.imageSmoothingQuality='high';oc.filter='blur(1px)';oc.drawImage(mc,0,0,W,H);oc.filter='none';
  try{refineMask(src,out,k);}catch(e){}
  let cnt=0;for(let p=0;p<N;p++)cnt+=m[p];return{mask:out,F,model:modelCv,share:cnt/N};}
function bgCleanApply(l,o){o=o||{};const level=clamp(+o.level||245,180,255),shadow=clamp(o.shadow==null?70:+o.shadow,0,100)/100,tol=clamp(+o.tol||40,10,90);
  const src=o.src||l.bmp,W=src.width,H=src.height,r=o.res||bgCleanMask(src,tol);/* 背景顏色：給 color（例如帶一點粉的白 #faf6f5）就照它，不然是中性白 */let tc=[level,level,level];if(o.color){const h=hexRgb(o.color);if(h)tc=[h[0],h[1],h[2]].map(v=>v*level/Math.max(1,Math.max(h[0],h[1],h[2])));}
  const sd=src.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H),md=r.mask.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data,d=sd.data;
  const big=mk(W,H),bgc=big.getContext('2d',{willReadFrequently:true});bgc.imageSmoothingQuality='high';bgc.drawImage(r.model,0,0,W,H);const Md=bgc.getImageData(0,0,W,H).data;
  /* v69 柔光漸層 light（0-100）：像棚燈打在背景紙上，中間偏上最亮、往四角和地面慢慢暗一點（最多約 12%），背景才有空氣感，不是一片死白 */
  const lg=clamp(+o.light||0,0,100)/100,cx=W*.5,cy=H*.36,rx=W*.75,ry=H*.8;
  for(let p=0;p<d.length;p+=4){const m=md[p+3]/255;if(m<=0)continue;let g=1;if(lg>0){const q=p>>2,x=q%W,y=(q/W)|0,dx=(x-cx)/rx,dy=(y-cy)/ry,dd=Math.min(1.6,dx*dx+dy*dy);g=1-lg*.12*dd*(1-dd*.2);}
    for(let ch=0;ch<3;ch++){const M=Math.max(8,Md[p+ch]);let rr=d[p+ch]/M;if(rr<1)rr=1-(1-rr)*shadow;const t=tc[ch]*rr*g;d[p+ch]+=(t-d[p+ch])*m;}}
  const out=mk(W,H);out.getContext('2d').putImageData(sd,0,0);return{cv:out,res:r};}
function bgClean(l,o){if(l.type!=='image')throw new Error('要選照片圖層');const r=bgCleanApply(l,o);l.bmp=r.cv;cache.delete(l.id);if(typeof MIP!=='undefined'&&MIP.delete)MIP.delete(l.id);S._lbl='棚拍背景變乾淨';commit();dirty();return{share:Math.round(r.res.share*100)};}
reg('image.cleanBackground','棚拍背景變乾淨：淺色背景變均勻的白／淺灰，去掉上亮下暗和色偏，地上影子可保留（不是 AI，白衣服貼白牆又沒有邊時可能被當成背景）','layer, level（背景亮度 180-255，預設 245）, color（背景色調，例如 #faf6f5 帶一點粉，不給＝中性白）, shadow（保留影子 0-100，預設 70）, light（柔光漸層 0-100，中間亮四周微暗，預設 0）, tol（多像背景才算背景 10-90，預設 40）',a=>bgClean(cmdLayer(a),a));
function bgCleanUI(){const l=sel();if(!l||l.type!=='image'){toast('先選一張照片圖層');return;}if(fdlg)fdlg.remove();
  const orig=l.bmp,P={level:245,shadow:70,tol:40,light:40};let res=null,tm=null;
  const d=el('div','');fdlg=d;d.id='fDlg';d.style.cssText='position:fixed;right:300px;top:110px;z-index:60;width:320px;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:14px;padding:12px;color:var(--tx,#eee);font-size:13px;box-shadow:0 12px 40px #0008';
  d.append(el('h4','','棚拍背景變乾淨'));const tip=el('div','','把灰灰、不均勻、偏色的淺色背景變成乾淨的白。照片背景要是單純的淺色牆或背景紙。');tip.style.cssText='opacity:.75;margin-bottom:6px;line-height:1.5';d.append(tip);
  const prev=()=>{clearTimeout(tm);tm=setTimeout(()=>{const r=bgCleanApply(l,{...P,src:orig,res});res=r.res;l.bmp=r.cv;cache.delete(l.id);dirty();},80);};
  [['level','背景亮度',200,255],['light','柔光漸層（中間亮、四周微暗）',0,100],['shadow','保留地上影子（%）',0,100],['tol','背景範圍（越大吃越多）',10,90]].forEach(([k,t,a,b])=>{const r=el('div','row');r.style.cssText='display:flex;align-items:center;gap:6px;margin:6px 0';const lb=el('label','',t);lb.style.minWidth='120px';const rg=el('input');rg.type='range';rg.min=a;rg.max=b;rg.value=P[k];rg.style.flex='1';const n=el('span','',P[k]);
    rg.oninput=()=>{P[k]=+rg.value;n.textContent=rg.value;if(k==='tol')res=null;prev();};r.append(lb,rg,n);d.append(r);});
  {const r=el('div','row');r.style.cssText='display:flex;align-items:center;gap:6px;margin:6px 0';const lb=el('label','','背景色調');lb.style.minWidth='120px';const c=el('input');c.type='color';c.value='#ffffff';c.oninput=()=>{P.color=c.value;prev();};const w2=el('button','','白');w2.onclick=()=>{c.value='#ffffff';P.color=null;prev();};const pk=el('button','','粉白');pk.onclick=()=>{c.value='#fbf5f4';P.color='#fbf5f4';prev();};const gy=el('button','','淺灰藍');gy.onclick=()=>{c.value='#eef1f6';P.color='#eef1f6';prev();};r.append(lb,c,w2,pk,gy);d.append(r);}
  const b=el('div','btns');b.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:8px';const ok=el('button','pri','確定'),no=el('button','','取消');b.append(no,ok);d.append(b);document.body.append(d);
  const close=()=>{d.remove();fdlg=null;};
  no.onclick=()=>{clearTimeout(tm);close();l.bmp=orig;cache.delete(l.id);dirty();};
  ok.onclick=()=>{close();clearTimeout(tm);const r=bgCleanApply(l,{...P,src:orig,res});l.bmp=r.cv;cache.delete(l.id);S._lbl='棚拍背景變乾淨';commit();dirty();buildProps();};
  prev();}
/* v67 選取淺色棚拍的背景（跟「棚拍背景變乾淨」同一套找背景的方法），反轉就是人物＋影子以外的全部 */
function selectBackground(l,o){o=o||{};if(l.type!=='image')throw new Error('要選照片圖層');const r=bgCleanMask(l.sf&&l.sf.length?filtered(l):l.bmp,clamp(+o.tol||40,10,90));
  const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');c.translate(l.x,l.y);c.rotate(l.rot||0);c.scale(l.flipX?-1:1,l.flipY?-1:1);c.drawImage(r.mask,-l.w/2,-l.h/2,l.w,l.h);
  setMaskSel(cv,'已選取背景（Ctrl+Shift+I 反轉＝選人物）');return{share:Math.round(r.share*100)};}
reg('select.background','選取淺色棚拍的背景（純色牆、背景紙；影子算背景）','layer, tol（10-90，預設 40）, invert（true＝反轉成選人物）',a=>{const r=selectBackground(cmdLayer(a),a);if(a.invert)raby.run('select.invert',{});return r;});
/* v73：Adobe 日常快捷鍵補齊：Shift+F6 羽化、Ctrl+Shift+D 重新選取、Shift+F5 填滿、Q 快速遮色片、Ctrl+Shift+S 存專案、Ctrl+Alt+Shift+S 匯出 */
(function(){
  let lastSel=null;
  const _sn=selNone;selNone=function(){if(S.selA)lastSel=S.selA;return _sn.apply(this,arguments);};
  function reselect(){if(!lastSel)throw new Error('之前沒有選取過範圍');S.selA=lastSel;dirtyView=true;buildProps();}
  async function featherUI(){if(!S.selA)return toast('請先選一塊範圍再羽化');const v=await rabyAsk('羽化半徑（像素，邊緣變柔和的寬度）','10');if(v==null)return;const r=+v;if(!(r>0))return toast('請打大於 0 的數字');selModify('feather',r);}
  const FILLS=[['fg','前景色'],['bg','背景色'],['white','白色'],['black','黑色'],['gray','50% 灰']];
  function doFill(what,cmd){if(cmd)needPix();const col=what==='fg'?S.brush.color:what==='bg'?S.brush.color2:what==='white'?'#ffffff':what==='black'?'#000000':what==='gray'?'#808080':hexOk(what);
    const l=pixelTarget(true);if(!l)return;editPixels(l,(c,cv)=>{c.fillStyle=col;c.fillRect(0,0,cv.width,cv.height);});S._lbl='填滿';commit();buildProps();}
  function hexOk(v){v=String(v||'');if(/^#?[0-9a-f]{6}$/i.test(v))return v[0]==='#'?v:'#'+v;throw new Error('顏色請用 fg、bg、white、black、gray 或 #RRGGBB');}
  async function fillUI(){const v=await rabyChoose(S.selA?'選取範圍要填什麼顏色':'整個圖層要填什麼顏色',FILLS.map(([v,t])=>[v,t]));if(v==null)return;try{doFill(v);}catch(e){toast(e.message);}}
  reg('edit.fill','填滿（有選取範圍只填裡面）','color（fg 前景、bg 背景、white、black、gray 或 #RRGGBB）',a=>doFill(a.color||'fg',true));
  reg('select.reselect','重新選取（拿回上一次取消的選取範圍）','',()=>reselect());
  reg('select.feather','羽化選取範圍','r（像素）',a=>selModify('feather',+a.r||10));
  /* 快速遮色片：紅色＝會被選取。用筆刷塗＝加進選取、橡皮擦擦＝拿掉，再按 Q 變回選取範圍 */
  const qmLayer=()=>S.layers.find(l=>l.qm);
  function qmOn(){if(qmLayer())return qmOff();const W=S.doc.w,H=S.doc.h,bmp=mk(W,H),c=bmp.getContext('2d');
    if(S.selA){c.fillStyle='#ff2a2a';c.fillRect(0,0,W,H);c.globalCompositeOperation='destination-out';c.drawImage(selToCv(),0,0);c.globalCompositeOperation='source-over';}
    const l=newLayer('image',{bmp,w:W,h:H,x:W/2,y:H/2,name:'快速遮色片（按 Q 變回選取）',opacity:.5,qm:true});S.layers.push(l);S.sel=l.id;S.selA=null;
    S.qmPrev={color:S.brush.color,tool:S.tool};S.brush.color='#ff2a2a';setTool('brush');S._lbl='快速遮色片';commit();buildLayers&&buildLayers();
    toast('快速遮色片（跟 Photoshop 一樣）：紅色＝不選的地方。用筆刷塗紅色＝排除，用橡皮擦（E）擦掉紅色＝選進來。好了再按 Q');}
  function qmOff(){const l=qmLayer();if(!l)return;const W=S.doc.w,H=S.doc.h,cv=mk(W,H),c=cv.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,W,H);c.globalCompositeOperation='destination-out';c.drawImage(l.bmp,l.x-l.w/2,l.y-l.h/2,l.w,l.h);c.globalCompositeOperation='source-over';
    S.layers.splice(S.layers.indexOf(l),1);if(S.qmPrev){S.brush.color=S.qmPrev.color;setTool(S.qmPrev.tool==='brush'?'move':S.qmPrev.tool);S.qmPrev=null;}
    S.sel=S.layers.length?S.layers[S.layers.length-1].id:null;S._lbl='快速遮色片變成選取';commit();setMaskSel(cv,'已變成選取範圍');}
  reg('select.quickMask','快速遮色片（開／關）：紅色＝不選，用筆刷塗紅色排除、橡皮擦擦掉選進來','',()=>qmOn());
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable)return;if(document.querySelector('dialog[open]'))return;
    const k=rabyKey(e),mod=e.ctrlKey||e.metaKey,stop=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(mod&&e.shiftKey&&!e.altKey&&k==='d'){stop();try{reselect();toast('已重新選取');}catch(er){toast(er.message);}return;}
    if(mod&&e.shiftKey&&e.altKey&&k==='s'){stop();$('#bExport').click();return;}
    if(mod&&e.shiftKey&&!e.altKey&&k==='s'){stop();$('#bSave').click();return;}
    if(!mod&&!e.altKey&&e.shiftKey&&e.key==='F6'){stop();featherUI();return;}
    if(!mod&&!e.altKey&&e.shiftKey&&e.key==='F5'){stop();fillUI();return;}
    if(!mod&&!e.altKey&&!e.shiftKey&&k==='q'&&!S.pen&&!S.liq&&!S.warp){stop();qmOn();return;}},true);
  if(window.RABY_KEYS)RABY_KEYS.push(['Q','快速遮色片：紅色＝不選（跟 Photoshop 一樣），塗好再按 Q 變成選取'],['Shift+F6','羽化選取範圍'],['Ctrl+Shift+D','重新選取'],['Shift+F5','填滿（選顏色）'],['Ctrl+Alt+Shift+S','匯出']);
})();

/* v74：智慧參考線用的「看得到的範圍」：圖片圖層算不透明像素的外框（縮小算、快取），其他用外框；有旋轉用四角的外接框 */
var CBOX=new WeakMap();
function contentBox(l){let bx={x0:-l.w/2,y0:-l.h/2,x1:l.w/2,y1:l.h/2};
  if(l.type==='image'&&l.bmp&&!l.rot){let c=CBOX.get(l.bmp);if(!c){const W=l.bmp.width,H=l.bmp.height,k=Math.min(1,256/Math.max(W,H)),w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k)),t=mk(w,h),x=t.getContext('2d');x.drawImage(l.bmp,0,0,w,h);
      const dd=x.getImageData(0,0,w,h).data;let a=w,b=h,e=-1,f=-1;for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(dd[(j*w+i)*4+3]>16){if(i<a)a=i;if(i>e)e=i;if(j<b)b=j;if(j>f)f=j;}
      c=e<0?{a:0,b:0,e:1,f:1}:{a:a/w,b:b/h,e:(e+1)/w,f:(f+1)/h};CBOX.set(l.bmp,c);}
    bx={x0:-l.w/2+c.a*l.w,y0:-l.h/2+c.b*l.h,x1:-l.w/2+c.e*l.w,y1:-l.h/2+c.f*l.h};if(l.flipX)bx={...bx,x0:-bx.x1,x1:-bx.x0};if(l.flipY)bx={...bx,y0:-bx.y1,y1:-bx.y0};}
  else if(l.rot){const C=Math.abs(Math.cos(l.rot)),S2=Math.abs(Math.sin(l.rot)),hw=(l.w*C+l.h*S2)/2,hh=(l.w*S2+l.h*C)/2;bx={x0:-hw,y0:-hh,x1:hw,y1:hh};}
  return{x0:l.x+bx.x0,y0:l.y+bx.y0,x1:l.x+bx.x1,y1:l.y+bx.y1};}
function smartTargets(l,others){const skip=new Set([l.id,...(others||[]).map(r=>r.o.id)]),xs=[],ys=[],boxes=[];
  for(const o of S.layers){if(skip.has(o.id)||!o.visible||o.type==='adjust'||o.type==='group'||o.qm)continue;if(typeof hiddenByGroup==='function'&&hiddenByGroup(o))continue;
    const b=contentBox(o);if(b.x1-b.x0>=S.doc.w*.98&&b.y1-b.y0>=S.doc.h*.98)continue;xs.push(b.x0,(b.x0+b.x1)/2,b.x1);ys.push(b.y0,(b.y0+b.y1)/2,b.y1);boxes.push(b);}
  return{xs,ys,boxes};}
/* v76：縮放工具（Z）：點一下放大、Alt 點縮小、左右拖曳＝連續縮放（以按下的點為中心）。按住 Z 不放＝暫時縮放，放開回原工具 */
(function(){const tb=$('#tools');const ic='<circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2L17 17M6.5 8.5h4M8.5 6.5v4"/>',hint='點一下放大、Alt＋點一下縮小、按住左右拖曳＝連續縮放；Ctrl+0 整張、Ctrl+1 實際像素';
  TOOLS.push(['zoom','','縮放 (Z)']);ICON.zoom=ic;LABEL.zoom='縮放';if(typeof HINTS!=='undefined')HINTS.zoom=hint;
  if(tb){const ref=tb.querySelector('button[data-t="hand"]');const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>縮放</span>';b.dataset.t='zoom';b.title='縮放 (Z)：'+hint;b.setAttribute('aria-label','縮放 (Z)');b.append(el('i','kb','Z'));b.onclick=()=>setTool('zoom');ref?ref.after(b):tb.append(b);}
  const ZIN='zoom-in',ZOUT='zoom-out';
  const _st=setTool;setTool=function(t){_st(t);if(t==='zoom'){view.style.cursor=altDown?ZOUT:ZIN;$('#sHint').textContent=hint;}};
  let altDown=false;const cur=()=>{if(S.tool==='zoom')view.style.cursor=altDown?ZOUT:ZIN;};
  addEventListener('keydown',e=>{if(e.key==='Alt'){altDown=true;cur();}});addEventListener('keyup',e=>{if(e.key==='Alt'){altDown=false;cur();}});addEventListener('blur',()=>{altDown=false;cur();});
  const STEPS=[.02,.03,.05,.0667,.0833,.125,.1667,.25,.3333,.5,.6667,1,2,3,4,5,6,7,8,12,16,32];
  const step=(z,dir)=>dir>0?(STEPS.find(s=>s>z*1.001)||32):([...STEPS].reverse().find(s=>s<z*.999)||.02);
  let d=null;
  view.addEventListener('pointerdown',e=>{if(S.tool!=='zoom'||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const r=view.getBoundingClientRect();d={x0:e.clientX,cx:e.clientX-r.left,cy:e.clientY-r.top,z0:S.zoom,moved:false,alt:e.altKey};try{view.setPointerCapture(e.pointerId);}catch(er){}},true);
  view.addEventListener('pointermove',e=>{if(!d)return;e.stopImmediatePropagation();const dx=e.clientX-d.x0;if(Math.abs(dx)>3)d.moved=true;if(d.moved){setZoom(d.z0*Math.exp(dx*.008),d.cx,d.cy);kick();}},true);
  view.addEventListener('pointerup',e=>{if(!d)return;e.stopImmediatePropagation();if(!d.moved)setZoom(step(S.zoom,d.alt?-1:1),d.cx,d.cy);kick();d=null;},true);
  function kick(){if(typeof updZoomLabel==='function')updZoomLabel();dirtyView=true;}
  /* Z 鍵：短按＝切到縮放；按住（超過 0.3 秒）＝暫時縮放，放開回原工具 */
  let zt=null,prev=null;
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;if(document.querySelector('dialog[open]')||S.liq||S.warp)return;
    if(rabyKey(e)!=='z')return;e.preventDefault();e.stopImmediatePropagation();if(e.repeat)return;if(S.tool==='zoom'){prev=null;return;}prev=S.tool;zt=Date.now();setTool('zoom');},true);
  addEventListener('keyup',e=>{if(rabyKey(e)!=='z'||!prev)return;if(Date.now()-zt>300&&S.tool==='zoom')setTool(prev);prev=null;},true);
  reg('view.zoom','畫面縮放','zoom（倍率，1＝實際像素）, x, y（以文件座標的這一點為中心，可不給）, fit（true＝整張放進畫面）',a=>{if(a.fit){fit();kick();return S.zoom;}const z=+a.zoom;if(!(z>0))throw new Error('zoom 要大於 0');let cx,cy;if(a.x!=null){cx=S.panX+a.x*S.zoom;cy=S.panY+a.y*S.zoom;}setZoom(z,cx,cy);kick();return S.zoom;});
  window.RABY_KEYS&&window.RABY_KEYS.push(['Z','縮放工具（按住＝暫時縮放）']);
})();
/* v76：Ctrl 點圖層縮圖＝把這層的形狀變成選取範圍（Ctrl+Shift＝加入、Ctrl+Alt＝減去、Ctrl+Shift+Alt＝交集） */
(function(){
  const _lt=layerThumb;layerThumb=function(l){const c=_lt.apply(this,arguments);if(c){c.dataset.lid=l.id;c.title='Ctrl＋點＝選取這層的形狀（Shift 加入、Alt 減去）';}return c;};
  function layerAlphaCv(l){const W=S.doc.w,H=S.doc.h,cv=mk(W,H),c=cv.getContext('2d');let s;
    if(l.type==='group'){(typeof descOf==='function'?descOf(l):[]).filter(k=>k.visible&&k.type!=='adjust'&&k.type!=='group').forEach(k=>c.drawImage(layerAlphaCv(k),0,0));return cv;}
    try{s=source(l);}catch(e){s=null;}if(!s||!s.cv||!s.cv.width)return cv;
    c.save();c.translate(l.x,l.y);c.rotate(l.rot||0);c.scale(l.flipX?-1:1,l.flipY?-1:1);c.drawImage(s.cv,-s.dw/2,-s.dh/2,s.dw,s.dh);c.restore();return cv;}
  function loadLayerSel(l,mode){if(!l)throw new Error('找不到圖層');if(l.type==='adjust')throw new Error('調整圖層沒有形狀');const a=layerAlphaCv(l);
    if(mode&&mode!=='new'&&S.selA){const old=selToCv(),c=old.getContext('2d');c.globalCompositeOperation=mode==='add'?'source-over':mode==='sub'?'destination-out':'destination-in';c.drawImage(a,0,0);return setMaskSel(old,mode==='add'?'已加入「'+l.name+'」的形狀':mode==='sub'?'已減去「'+l.name+'」的形狀':'只留跟「'+l.name+'」重疊的部分');}
    return setMaskSel(a,'已選取「'+l.name+'」的形狀（Ctrl+D 取消）');}
  reg('select.layer','把圖層的形狀變成選取範圍（像 Ctrl 點圖層縮圖）','layer（圖層 id 或名稱，預設選取的）, mode（new／add／sub／and）',a=>{const v=a.layer;const l=v==null?sel():S.layers.find(k=>k.id===+v||k.name===v);loadLayerSel(l,a.mode||'new');return !!S.selA;});
  document.addEventListener('pointerdown',e=>{if(!(e.ctrlKey||e.metaKey))return;const t=e.target.closest&&e.target.closest('#layers .layer');if(!t)return;if(!e.target.closest('.lthumb,.tp'))return;e.preventDefault();e.stopImmediatePropagation();
    const rows=[...document.querySelectorAll('#layers .layer')],i=rows.indexOf(t),lr=layerRows()[i],l=lr&&lr[0];const mode=e.shiftKey&&e.altKey?'and':e.shiftKey?'add':e.altKey?'sub':'new';try{loadLayerSel(l,mode);}catch(er){toast(er.message);}},true);
  document.addEventListener('click',e=>{if((e.ctrlKey||e.metaKey)&&e.target.closest&&e.target.closest('#layers .lthumb,#layers .tp')){e.preventDefault();e.stopImmediatePropagation();}},true);
  window.RABY_KEYS&&window.RABY_KEYS.push(['Ctrl＋點圖層縮圖','選取這層的形狀（Shift 加入、Alt 減去）']);
})();
/* v79：文字變形（像專業軟體的「彎曲文字」）：l.tw={k,b}，k＝arc 圓弧／arch 拱形／bulge 膨脹／flag 旗幟／wave 波浪／rise 上升，b＝彎曲 -100～100。
   做法：文字照常畫好（source 的快取），再一欄一欄（1 像素寬）搬到新畫布：圓弧＝每欄繞圓心轉、其他＝每欄上下移或拉高。字還是可以改，畫質跟著 RS。 */
var TWARP=[['none','不變形'],['arc','圓弧'],['arcL','下緣弧形'],['arcU','上緣弧形'],['arch','拱形'],['bulge','膨脹'],['shellL','下寬貝殼'],['shellU','上寬貝殼'],['flag','旗幟'],['wave','波浪'],['fish','魚形'],['rise','上升'],['eye','魚眼'],['inflate','鼓起來'],['squeeze','擠壓'],['twist','扭轉']];
(function(){
  const WC=new Map();
  function warpCv(src,k,b){const W=src.width,H=src.height,B=b/100;if(!W||!H)return{cv:src,ex:0};let ex,out,x;
    if(k==='arc'){const T=Math.abs(B)*Math.PI*.95,R=W/T,sgn=B<0?-1:1,half=T/2,drop=R*(1-Math.cos(half))+H/2*Math.sin(half);ex=Math.ceil(drop);out=mk(W,H+ex*2);x=out.getContext('2d');x.imageSmoothingQuality='high';
      const cy=sgn>0?ex+H/2+R:ex+H/2-R;for(let i=0;i<W;i++){const th=(i+.5-W/2)/W*T*sgn;x.save();x.translate(W/2,cy);x.rotate(th);x.drawImage(src,i,0,1,H,-.75,sgn>0?-R-H/2:R-H/2,1.5,H);x.restore();}return{cv:out,ex};}
    const amp=Math.abs(B)*H*(k==='bulge'?.5:k==='rise'?.6:.45);ex=Math.ceil(amp);out=mk(W,H+ex*2);x=out.getContext('2d');
    for(let i=0;i<W;i++){const u=(i+.5)/W;let dy=0,sc=1;
      if(k==='arch')dy=-B*H*.45*Math.sin(Math.PI*u);else if(k==='flag')dy=-B*H*.45*Math.sin(2*Math.PI*u);else if(k==='wave')dy=-B*H*.45*Math.sin(2*Math.PI*u)*(.6+.4*Math.cos(Math.PI*u));else if(k==='rise')dy=-B*H*.6*(u-.5)*2;else if(k==='bulge')sc=1+B*Math.sin(Math.PI*u);
      sc=Math.max(.05,sc);const h=H*sc;x.drawImage(src,i,0,1,H,i,ex+H/2-h/2+dy,1.2,h);}
    return{cv:out,ex};}
  const OLD={arc:1,arch:1,bulge:1,flag:1,wave:1,rise:1};
  /* 其他種類、左右／上下透視、直的彎（tw.h、tw.v、tw.o）：先算格點彎到哪裡，再一格一格貼過去（每點反算，邊緣乾淨） */
  function warpGrid(src,w){const o=w.o?1:0,W0=src.width,H0=src.height,W=o?H0:W0,H=o?W0:H0,B=w.b/100,PI=Math.PI,k=w.k;
    const f=(u,v)=>{const X=u-.5,Y=v-.5,arc=Math.sin(PI*u);let x=X*W,y=Y*H;
      if(k==='arc'){if(B){const T=B*PI*.95,R=W/T,a=X*T,q=R-y;x=Math.sin(a)*q;y=R-Math.cos(a)*q;}}else if(k==='arcL')y+=B*H*.6*v*(arc-0);else if(k==='arcU')y-=B*H*.6*(1-v)*arc;else if(k==='arch')y-=B*H*.45*arc;
      else if(k==='bulge')y*=1+B*arc;else if(k==='shellL'){x*=1+B*.5*v;y+=B*H*.45*v*(arc-.35);}else if(k==='shellU'){x*=1+B*.5*(1-v);y-=B*H*.45*(1-v)*(arc-.35);}
      else if(k==='flag')y-=B*H*.45*Math.sin(2*PI*u);else if(k==='wave')y-=B*H*.45*Math.sin(2*PI*u)*(.6+.4*Math.cos(PI*u));else if(k==='fish')y*=1+B*.85*Math.sin(2*PI*Math.pow(u,.8));else if(k==='rise')y-=B*H*1.2*X;
      else if(k==='eye'){const r=Math.min(1,Math.hypot(X,Y)*2),z=r>0?Math.pow(r,-B*.55*(1-r)):1;x*=z;y*=z;}else if(k==='inflate'){x*=1+B*.3*Math.cos(PI*Y);y*=1+B*.7*Math.cos(PI*X);}else if(k==='squeeze'){x*=1-B*.4*Math.cos(PI*Y);y*=1+B*.35*Math.cos(PI*X);}
      else if(k==='twist'){const r=Math.min(1,Math.hypot(X,Y)*1.6),a=B*PI*.6*(1-r)*(1-r),c=Math.cos(a),s=Math.sin(a);[x,y]=[(X*c-Y*s)*W,(X*s+Y*c)*H];}
      y*=1+(w.h||0)/100*2*X*.9;x*=1+(w.v||0)/100*2*Y*.9;return o?[y,x]:[x,y];};
    const NX=k==='twist'||k==='eye'?48:40,NY=k==='twist'||k==='eye'?32:12,nx=o?NY:NX,ny=o?NX:NY,G=[];let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const p=o?f(j/ny,i/nx):f(i/nx,j/ny);G.push(p);x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
    const hw=Math.ceil(Math.min(W0*3,Math.max(-x0,x1)))+2,hh=Math.ceil(Math.min(Math.max(H0,W0)*3,Math.max(-y0,y1)))+2,OW=hw*2,OH=hh*2,out=mk(OW,OH),oc=out.getContext('2d'),I=oc.createImageData(OW,OH),D=I.data,S0=src.getContext('2d').getImageData(0,0,W0,H0).data;
    const tri=(a,b,c,ua,ub,uc)=>{const ax=a[0]+hw,ay=a[1]+hh,bx=b[0]+hw,by=b[1]+hh,cx=c[0]+hw,cy=c[1]+hh,den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(den)<1e-6)return;const X0=Math.max(0,Math.floor(Math.min(ax,bx,cx)-.5)),X1=Math.min(OW-1,Math.ceil(Math.max(ax,bx,cx))),Y0=Math.max(0,Math.floor(Math.min(ay,by,cy)-.5)),Y1=Math.min(OH-1,Math.ceil(Math.max(ay,by,cy))),e=-1e-4;
      for(let y=Y0;y<=Y1;y++)for(let x=X0;x<=X1;x++){const p=x+.5,q=y+.5,l=((by-cy)*(p-cx)+(cx-bx)*(q-cy))/den,m=((cy-ay)*(p-cx)+(ax-cx)*(q-cy))/den,n=1-l-m;if(l<e||m<e||n<e)continue;const sx=l*ua[0]+m*ub[0]+n*uc[0]-.5,sy=l*ua[1]+m*ub[1]+n*uc[1]-.5,ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy;let r=0,g=0,h=0,A=0;
        for(let t=0;t<4;t++){const X=ix+(t&1),Y=iy+(t>>1);if(X<0||Y<0||X>=W0||Y>=H0)continue;const w=(t&1?fx:1-fx)*(t>>1?fy:1-fy),i=(Y*W0+X)*4,z=S0[i+3]*w;A+=z;r+=S0[i]*z;g+=S0[i+1]*z;h+=S0[i+2]*z;}
        const i=(y*OW+x)*4;if(A>0){D[i]=r/A;D[i+1]=g/A;D[i+2]=h/A;D[i+3]=A;}else D[i+3]=0;}};
    const U=(i,j)=>[i/nx*W0,j/ny*H0],P=(i,j)=>G[j*(nx+1)+i];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){tri(P(i,j),P(i+1,j),P(i,j+1),U(i,j),U(i+1,j),U(i,j+1));tri(P(i+1,j),P(i+1,j+1),P(i,j+1),U(i+1,j),U(i+1,j+1),U(i,j+1));}
    oc.putImageData(I,0,0);return{cv:out,exx:(OW-W0)/2,ex:(OH-H0)/2};}
  const _src=source;source=function(l){const s=_src.apply(this,arguments);if(!l||l.type!=='text'||!l.tw||!l.tw.k||l.tw.k==='none'||!(l.tw.b||l.tw.h||l.tw.v)||!s||!s.cv)return s;
    let c=WC.get(l.id);const key=[l.tw.k,l.tw.b,l.tw.h||0,l.tw.v||0,l.tw.o||0].join('|');if(!c||c.src!==s.cv||c.key!==key){const r=OLD[l.tw.k]&&!l.tw.h&&!l.tw.v&&!l.tw.o?warpCv(s.cv,l.tw.k,l.tw.b):warpGrid(s.cv,l.tw);c={src:s.cv,key,cv:r.cv,ex:r.ex,exx:r.exx||0};WC.set(l.id,c);}
    const k=s.dh/s.cv.height;return{cv:c.cv,dw:s.dw+(c.exx||0)*2*k,dh:s.dh+c.ex*2*k};};
  reg('text.warp','文字變形：彎成圓弧、拱形、波浪…（字還能改）','layer, style（'+TWARP.map(x=>x[0]).join('、')+'）, bend（彎曲 -100～100，負的往反方向）, horizontal、vertical（左右、上下透視 -100～100）, upright（true＝直的彎）',a=>{const l=a.layer!=null?S.layers.find(k=>k.id===+a.layer||k.name===a.layer):sel();if(!l||l.type!=='text')throw new Error('請先選文字圖層');
    const st=a.style||'arc';if(!TWARP.some(x=>x[0]===st))throw new Error('沒有這種變形');l.tw=st==='none'?null:{k:st,b:clamp(a.bend!=null?+a.bend:50,-100,100)};if(l.tw){if(+a.horizontal)l.tw.h=clamp(+a.horizontal,-100,100);if(+a.vertical)l.tw.v=clamp(+a.vertical,-100,100);if(a.upright)l.tw.o=1;}dirty();return l.tw;});
  const _at=aiTextRow;aiTextRow=function(P,l){if(l&&l.type==='text'){const tw=()=>l.tw||{k:'none',b:50};
      P.append(uiRow('文字變形',uiSelect(l,()=>tw().k,v=>{l.tw=v==='none'?null:{...(l.tw||{}),k:v,b:(l.tw&&l.tw.b)||50};buildProps();},TWARP)));
      if(l.tw)P.append(uiRow('彎曲',uiRange(l,()=>tw().b,v=>{l.tw={...tw(),b:v};},-100,100,1)),uiRow('左右透視',uiRange(l,()=>tw().h||0,v=>{l.tw={...tw(),h:v};},-100,100,1)),uiRow('上下透視',uiRange(l,()=>tw().v||0,v=>{l.tw={...tw(),v};},-100,100,1)),uiRow('方向',uiSelect(l,()=>tw().o?'1':'0',v=>{l.tw={...tw(),o:+v};},[['0','橫的彎'],['1','直的彎']])));}
    return _at.apply(this,arguments);};
})();

/* v88：色彩範圍（像 Photoshop 的「選取 > 色彩範圍」）：柔和選取（邊緣是漸層，不是一刀切），可以選
   取樣顏色（在畫面上點，Shift 點加更多顏色）、紅黃綠青藍洋紅、亮部／中間調／暗部、膚色。「朦朧度」控制範圍多寬。
   預覽在縮小圖上算（黑白小圖），按確定才用整張解析度算。 */
var CRANGE=[['sample','取樣顏色（在畫面上點）'],['red','紅色'],['yellow','黃色'],['green','綠色'],['cyan','青色'],['blue','藍色'],['magenta','洋紅'],['hi','亮部'],['mid','中間調'],['sh','暗部'],['skin','膚色']];
function crWeights(d,n,o){const out=new Uint8ClampedArray(n),f=Math.max(1,+o.fuzz||40),S2=(o.samples||[]).map(c=>[c[0],c[1],c[2]]),ss=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  const HUE={red:0,yellow:60,green:120,cyan:180,blue:240,magenta:300};
  for(let p=0,i=0;p<n;p++,i+=4){const r=d[i],g=d[i+1],b=d[i+2];let w=0;
    if(o.k==='sample'){let best=1e9;for(const c of S2){const dr=r-c[0],dg=g-c[1],db=b-c[2];const dd=Math.sqrt(.3*dr*dr+.59*dg*dg+.11*db*db);if(dd<best)best=dd;}w=1-ss(best/(f*1.2));}
    else if(HUE[o.k]!=null){const mx=Math.max(r,g,b),mn=Math.min(r,g,b),c=mx-mn;if(c>8){let h;if(mx===r)h=((g-b)/c+6)%6;else if(mx===g)h=(b-r)/c+2;else h=(r-g)/c+4;h*=60;let dh=Math.abs(h-HUE[o.k]);if(dh>180)dh=360-dh;const width=20+f*.5;w=(1-ss(dh/width))*ss(c/60);}}
    else{const L=(.299*r+.587*g+.114*b)/255,s=f/400;
      if(o.k==='hi')w=ss((L-(.62-s))/(.2+s));else if(o.k==='sh')w=1-ss((L-(.18+s))/(.2+s));else if(o.k==='mid')w=1-ss(Math.abs(L-.5)/(.22+s));
      else if(o.k==='skin'){const Y=.299*r+.587*g+.114*b,cb=128-.168736*r-.331264*g+.5*b,cr=128+.5*r-.418688*g-.081312*b;const dc=Math.hypot((cb-110)/(12+f*.25),(cr-152)/(10+f*.2));w=(1-ss(dc-.3))*ss((Y-40)/40);}}
    out[p]=Math.round(w*255*(d[i+3]/255));}
  return out;}
function colorRange(o){const W=S.doc.w,H=S.doc.h;if(W*H>60e6)throw new Error('這張圖太大了，請先縮小再試');if(o.k==='sample'&&!(o.samples||[]).length)throw new Error('先在畫面上點一個顏色');
  const cv=mk(W,H);renderDoc(cv,1,false);const d=cv.getContext('2d').getImageData(0,0,W,H).data,w=crWeights(d,W*H,o);const out=mk(W,H),oc=out.getContext('2d'),od=oc.createImageData(W,H),q=od.data;
  for(let p=0;p<W*H;p++){const k=p*4;q[k]=q[k+1]=q[k+2]=255;q[k+3]=o.inv?255-w[p]:w[p];}oc.putImageData(od,0,0);
  const mode=o.mode||'new';if(S.selA&&mode!=='new'){const base=selToCv(),bc=base.getContext('2d');bc.globalCompositeOperation=mode==='sub'?'destination-out':mode==='and'?'destination-in':'source-over';bc.drawImage(out,0,0);return setMaskSel(base,'已更新選取範圍');}
  return setMaskSel(out,'已用色彩範圍選取（邊緣是柔和的）');}
reg('select.colorRange','色彩範圍：依顏色、亮暗、膚色做柔和選取','range（'+CRANGE.map(x=>x[0]).join('、')+'）, colors（取樣顏色陣列，例如 ["#ff0000"]）, fuzz（朦朧度 0-200，預設 40）, invert, mode（new、add、sub、and）',a=>{
  const k=CRANGE.some(x=>x[0]===a.range)?a.range:(a.colors?'sample':'hi');const samples=(a.colors||[]).map(h=>{const m=/^#?([0-9a-f]{6})$/i.exec(String(h).trim());if(!m)throw new Error('顏色要像 #ff8800');const v=parseInt(m[1],16);return[v>>16,(v>>8)&255,v&255];});
  return colorRange({k,samples,fuzz:a.fuzz!=null?clamp(+a.fuzz,0,200):40,inv:!!a.invert,mode:a.mode});});
function colorRangeUI(){document.querySelector('.crPan')?.remove();const W=S.doc.w,H=S.doc.h,k=Math.min(1,520/Math.max(W,H)),pw=Math.max(1,Math.round(W*k)),ph=Math.max(1,Math.round(H*k));
  const small=mk(pw,ph);{const full=mk(W,H);renderDoc(full,1,false);small.getContext('2d').drawImage(full,0,0,pw,ph);}const sd=small.getContext('2d').getImageData(0,0,pw,ph).data;
  const st={k:'sample',samples:[],fuzz:40,inv:false,mode:S.selA?'add':'new'};
  const pan=document.createElement('div');pan.className='crPan';pan.style.cssText='position:fixed;right:330px;top:80px;z-index:80;width:300px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
  pan.innerHTML='<b style="display:block;margin-bottom:8px">色彩範圍</b>';const sel=document.createElement('select');CRANGE.forEach(([v,t])=>sel.append(new Option(t,v)));sel.style.width='100%';
  const fz=document.createElement('input');fz.type='range';fz.min=0;fz.max=200;fz.value=40;fz.style.flex='1';const fv=document.createElement('span');fv.textContent='40';fv.style.width='30px';
  const fr=document.createElement('div');fr.style.cssText='display:flex;gap:8px;align-items:center;margin:8px 0';fr.append(Object.assign(document.createElement('span'),{textContent:'朦朧度'}),fz,fv);
  const chips=document.createElement('div');chips.style.cssText='display:flex;flex-wrap:wrap;gap:4px;min-height:20px;margin:4px 0';
  const tip=document.createElement('div');tip.style.cssText='font-size:11px;color:var(--mut,#999)';tip.textContent='在畫面上點要選的顏色，按住 Shift 點加更多顏色、Alt 點拿掉。';
  const pv=document.createElement('canvas');pv.width=pw;pv.height=ph;pv.style.cssText='width:100%;border-radius:8px;background:#000;margin:6px 0;display:block';
  const inv=document.createElement('label');inv.style.cssText='display:flex;gap:6px;align-items:center';const ic=document.createElement('input');ic.type='checkbox';inv.append(ic,document.createTextNode('反轉（選沒被選到的地方）'));
  const md=document.createElement('select');[['new','新的選取'],['add','加到目前選取'],['sub','從目前選取減掉'],['and','跟目前選取交集']].forEach(([v,t])=>md.append(new Option(t,v)));md.value=st.mode;if(!S.selA)md.disabled=true;
  const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:10px';const no=document.createElement('button');no.textContent='取消';const ok=document.createElement('button');ok.textContent='確定';ok.className='pri';bt.append(no,ok);
  pan.append(sel,fr,chips,tip,pv,inv,md,bt);document.body.append(pan);
  let raf=0;const draw=()=>{raf=0;const x=pv.getContext('2d'),im=x.createImageData(pw,ph);if(st.k==='sample'&&!st.samples.length){x.fillStyle='#000';x.fillRect(0,0,pw,ph);return;}const w=crWeights(sd,pw*ph,st);for(let p=0;p<pw*ph;p++){const v=st.inv?255-w[p]:w[p];im.data[p*4]=im.data[p*4+1]=im.data[p*4+2]=v;im.data[p*4+3]=255;}x.putImageData(im,0,0);};
  const redraw=()=>{if(!raf)raf=requestAnimationFrame(draw);};
  const chipsDraw=()=>{chips.textContent='';st.samples.forEach((c,i)=>{const s=document.createElement('span');s.style.cssText=`width:18px;height:18px;border-radius:5px;border:1px solid #fff6;background:rgb(${c})`;s.title='點一下拿掉';s.onclick=()=>{st.samples.splice(i,1);chipsDraw();redraw();};chips.append(s);});tip.style.display=st.k==='sample'?'':'none';chips.style.display=st.k==='sample'?'flex':'none';};
  sel.onchange=()=>{st.k=sel.value;sel.blur();chipsDraw();redraw();};fz.oninput=()=>{st.fuzz=+fz.value;fv.textContent=fz.value;redraw();};ic.onchange=()=>{st.inv=ic.checked;redraw();};md.onchange=()=>{st.mode=md.value;md.blur();};
  const pick=e=>{if(!document.body.contains(pan))return;if(e.button)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);const x=Math.round(p.x*k),y=Math.round(p.y*k);if(x<0||y<0||x>=pw||y>=ph)return;
    const i=(y*pw+x)*4,c=[sd[i],sd[i+1],sd[i+2]];if(st.k!=='sample'){st.k='sample';sel.value='sample';}
    if(e.altKey){let bi=-1,bd=1e9;st.samples.forEach((s,j)=>{const dd=Math.hypot(s[0]-c[0],s[1]-c[1],s[2]-c[2]);if(dd<bd){bd=dd;bi=j;}});if(bi>=0)st.samples.splice(bi,1);}else if(e.shiftKey||!st.samples.length)st.samples.push(c);else st.samples=[c];chipsDraw();redraw();};
  view.addEventListener('pointerdown',pick,true);const close=()=>{view.removeEventListener('pointerdown',pick,true);view.style.cursor='';pan.remove();};view.style.cursor='crosshair';
  no.onclick=close;ok.onclick=()=>{try{colorRange(st);}catch(e){toast(e.message);return;}close();};
  pan.addEventListener('keydown',e=>{if(e.key==='Escape'){close();}e.stopPropagation();});chipsDraw();draw();}
(function(){const _st=selTools;selTools=function(P){const v=_st.apply(this,arguments);const b=P.querySelector('.btns');if(b)b.prepend(uiBtn('色彩範圍…',colorRangeUI,'像 Photoshop 的色彩範圍：點顏色或選亮部、暗部、膚色，做邊緣柔和的選取'));return v;};})();

/* v89：混合範圍（像 Photoshop 圖層樣式裡的「如果混合」）：l.bif={tl,th,ul,uh,soft}（0-255）。
   本圖層：比 tl 暗、比 th 亮的地方藏起來；下面的圖層：下面比 ul 暗、比 uh 亮的地方，這層藏起來。soft＝邊界柔和的寬度（像 Alt 拆開滑桿）。
   做法：drawLayer 包一層，有 bif 時把這層畫到暫存畫布，跟畫好的下面比亮度，乘上權重再疊回去（混合模式、不透明照舊）。 */
(function(){
  LKEYS.unshift([l=>l.bif?JSON.stringify(l.bif):'','混合範圍']);
  const on=b=>b&&(b.tl>0||b.th<255||b.ul>0||b.uh<255);
  const wOf=(v,lo,hi,s)=>{let w=1;if(lo>0){const a=lo-s,b=lo+s;w*=v<=a?0:v>=b?1:(v-a)/Math.max(1,b-a);}if(hi<255){const a=hi-s,b=hi+s;w*=v>=b?0:v<=a?1:(b-v)/Math.max(1,b-a);}return w;};
  const _dl=drawLayer;drawLayer=function(c,l,k){if(!l||!on(l.bif)||l.type==='adjust'||l.type==='group')return _dl.apply(this,arguments);
    const[t,tc]=subCv(c.canvas,k);_dl.call(this,tc,{...l,opacity:1,blend:'source-over',bif:null},k);const W=t.width,H=t.height;if(!W||!H)return;
    const[ox,oy]=cvO(c.canvas),dx=t.__ox-ox,dy=t.__oy-oy;const ti=tc.getImageData(0,0,W,H),td=ti.data;let ud=null;
    const b=l.bif,s=Math.max(0,+b.soft||0)*1.275;if(b.ul>0||b.uh<255){try{ud=c.getImageData(dx,dy,W,H).data;}catch(e){ud=null;}}
    const LUT=new Float32Array(256),ULUT=new Float32Array(256);for(let v=0;v<256;v++){LUT[v]=wOf(v,b.tl||0,b.th==null?255:b.th,s);ULUT[v]=wOf(v,b.ul||0,b.uh==null?255:b.uh,s);}
    for(let i=0;i<td.length;i+=4){if(!td[i+3])continue;let w=LUT[(td[i]*77+td[i+1]*150+td[i+2]*29)>>8];if(ud&&ud[i+3])w*=ULUT[(ud[i]*77+ud[i+1]*150+ud[i+2]*29)>>8];if(w<1)td[i+3]=Math.round(td[i+3]*w);}
    tc.putImageData(ti,0,0);putSub(c,t,l.opacity,l.blend||'source-over');};
  reg('layer.blendIf','混合範圍（如果混合）：依亮暗把這層的一部分藏起來','layer, thisLow、thisHigh（本圖層 0-255）, underLow、underHigh（下面的圖層 0-255）, soft（邊界柔和 0-100）, reset',a=>{const l=a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l)throw new Error('沒有選圖層');if(l.type==='adjust'||l.type==='group')throw new Error('調整圖層、群組不能用混合範圍');
    if(a.reset){delete l.bif;commit();return null;}const o=l.bif||{tl:0,th:255,ul:0,uh:255,soft:0},n=(v,d)=>v==null?d:clamp(Math.round(+v),0,255);
    l.bif={tl:n(a.thisLow,o.tl),th:n(a.thisHigh,o.th),ul:n(a.underLow,o.ul),uh:n(a.underHigh,o.uh),soft:a.soft==null?o.soft:clamp(+a.soft,0,100)};dirty();commit();return l.bif;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='adjust'||l.type==='group')return;const P=$('#props');
    const box=el('div');box.append(el('h4','','混合範圍（依亮暗藏起來）'));const tip=el('p','','往右拉「暗部」＝比這個暗的藏起來，往左拉「亮部」＝比這個亮的藏起來。「下面的圖層」看的是下面畫面的亮暗（例如字只出現在暗的地方）。');tip.style.cssText='color:var(--mut);font-size:12px;margin:2px 0 6px';box.append(tip);
    const g=()=>l.bif||{tl:0,th:255,ul:0,uh:255,soft:0},st=(k)=>v=>{l.bif={...g(),[k]:v};};
    box.append(uiRow('本圖層 暗部',uiRange(l,()=>g().tl,st('tl'),0,255,1)),uiRow('本圖層 亮部',uiRange(l,()=>g().th,st('th'),0,255,1)),uiRow('下面 暗部',uiRange(l,()=>g().ul,st('ul'),0,255,1)),uiRow('下面 亮部',uiRange(l,()=>g().uh,st('uh'),0,255,1)),uiRow('柔和',uiRange(l,()=>g().soft,st('soft'),0,100,1)));
    if(on(l.bif)){const b=el('div','btns');b.append(uiBtn('重設',()=>{delete l.bif;dirty();commit();buildProps();},'回到全部顯示'));box.append(b);}
    const h=[...P.querySelectorAll('h4')].find(x=>/圖層樣式/.test(x.textContent));if(h)h.before(box);else P.append(box);refreshProps();};
})();
/* v96：路徑面板（像 Photoshop 的路徑）：鋼筆畫的路徑不再一變成選取就不見。S.doc.paths=[{id,name,pts,closed}]（每次換新陣列，跟著復原、專案檔、自動存檔）。
   封閉（點第一點、Enter）時自動存成「路徑 N」；換工具也會先存。上方鋼筆選項：選路徑（載入後可再改）、新路徑、變成選取範圍、描邊、填滿、改名、刪除。
   修改：鋼筆工具按住 Ctrl 拖錨點／把手（把手預設兩邊對稱，Alt 拖＝只動這一邊），Alt 點錨點＝轉角↔平滑；載入的封閉路徑直接拖點就能改。 */
(function(){
  const list=()=>S.doc.paths||[];const cl=pts=>pts.map(q=>({x:q.x,y:q.y,i:q.i?{x:q.i.x,y:q.i.y}:null,o:q.o?{x:q.o.x,y:q.o.y}:null}));
  const nid=()=>Math.max(uid++,Math.max(0,...list().map(p=>p.id))+1);const nextName=()=>{let n=1;while(list().some(p=>p.name==='路徑 '+n))n++;return '路徑 '+n;};
  function storePen(label){const P=S.pen;if(!P||P.pts.length<2)return null;let ps=list().slice(),id=P.pid;const old=id!=null&&ps.find(x=>x.id===id);
    if(old){if(JSON.stringify(old.pts)===JSON.stringify(P.pts)&&!!old.closed===!!P.closed)return id;ps=ps.map(x=>x.id===id?{...x,pts:cl(P.pts),closed:!!P.closed}:x);}
    else{id=nid();ps.push({id,name:nextName(),pts:cl(P.pts),closed:!!P.closed});P.pid=id;}
    S.doc={...S.doc,paths:ps};S._lbl=label||(old?'修改路徑':'新增路徑');commit();sync();return id;}
  window.storePen=storePen;
  function loadPath(id){const p=list().find(x=>x.id===+id||x.name===id);if(!p)throw new Error('找不到這個路徑');if(S.tool!=='pen')setTool('pen');else if(S.pen&&S.pen.pid!==p.id)storePen();S.pen={pts:cl(p.pts),closed:!!p.closed,pid:p.id};dirtyView=true;sync();return p;}
  const curP=()=>{if(S.pen&&S.pen.pts.length)return{pts:S.pen.pts,closed:!!S.pen.closed};const p=list().find(x=>x.id===+($('#penSel')||{}).value);return p?{pts:p.pts,closed:!!p.closed}:null;};const curPts=()=>{const c=curP();return c&&c.pts;};
  function pathCv(pts,closed,mode,w,color){const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d'),path=penPath(pts,!!closed);if(mode==='fill'){c.fillStyle=color;c.fill(penPath(pts,true));}else{c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.stroke(path);}return cv;}
  const pathReady=()=>{if(!S.layers.length||canPix(sel())||pixelFallback())return true;askPix(sel());return false;};
  function pathToLayer(mode,o={}){const P=o.p||curP(),pts=P&&P.pts;if(!pts||pts.length<2)throw new Error('先用鋼筆畫一條路徑，或選一個存好的路徑');if(S.pen&&S.pen.pts.length>=2)storePen();
    const cv=pathCv(pts,P.closed,mode,clamp(+o.width||S.brush.size||4,1,300),o.color||S.brush.color);const n=stampDoc(cv,o.newLayer,mode==='fill'?'路徑填滿':'路徑描邊');S._lbl=mode==='fill'?'填滿路徑':'描邊路徑';commit();return n;}
  /* 封閉時先存 */
  const _pts=penToSel;penToSel=function(pts,o){if(!pts&&S.pen&&S.pen.pts.length>=3){S.pen.closed=true;storePen();}return _pts.apply(this,arguments);};
  const _st=setTool;setTool=function(t){if(t!=='pen'&&S.pen&&S.pen.pts.length>=2&&!S.pen.drag){try{storePen();}catch(e){}}_st.apply(this,arguments);sync();};
  const _dp=drawPen;drawPen=function(c){_dp.apply(this,arguments);const P=S.pen;if(!P||!P.closed||P.pts.length<3)return;c.save();c.setTransform(S.zoom,0,0,S.zoom,S.panX,S.panY);c.strokeStyle='#4da3ff';c.lineWidth=1.5/S.zoom;c.stroke(penPath([P.pts[P.pts.length-1],P.pts[0]],false));c.restore();};
  /* 直接選取：Ctrl 拖點、Alt 點錨點 */
  let ed=null;const vr=()=>view.getBoundingClientRect();
  function hit(e){const P=S.pen;if(!P)return null;const r=vr(),mx=e.clientX-r.left,my=e.clientY-r.top;let best=null,bd=8;
    P.pts.forEach(q=>{for(const k of['i','o']){const h=q[k];if(!h)continue;const s=toScr(h),d=Math.hypot(s.x-mx,s.y-my);if(d<bd){bd=d;best={q,k};}}});
    P.pts.forEach(q=>{const s=toScr(q),d=Math.hypot(s.x-mx,s.y-my);if(d<=bd+.5&&d<8){bd=d;best={q,k:'a'};}});return best;}
  const bz=(a,b,c,d,t)=>{const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;};
  function segPts(i){const P=S.pen.pts,a=P[i],z=P[(i+1)%P.length],c1=a.o||a,c2=z.i||z;return[a,c1,c2,z];}
  function segHit(e){const P=S.pen;if(!P||P.pts.length<2)return null;const r=vr(),mx=e.clientX-r.left,my=e.clientY-r.top,n=P.closed?P.pts.length:P.pts.length-1;let best=null,bd=6;
    for(let i=0;i<n;i++){const[a,b,c,d]=segPts(i);for(let k=1;k<40;k++){const t=k/40,s=toScr({x:bz(a.x,b.x,c.x,d.x,t),y:bz(a.y,b.y,c.y,d.y,t)}),dd=Math.hypot(s.x-mx,s.y-my);if(dd<bd){bd=dd;best={i,t};}}}return best;}
  function splitSeg(i,t){const P=S.pen.pts,a=P[i],z=P[(i+1)%P.length],line=!a.o&&!z.i;const L=(p,q)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
    if(line){P.splice(i+1,0,{...L(a,z),i:null,o:null});return;}const c1=a.o||{x:a.x,y:a.y},c2=z.i||{x:z.x,y:z.y},p01=L(a,c1),p12=L(c1,c2),p23=L(c2,z),p012=L(p01,p12),p123=L(p12,p23),m=L(p012,p123);
    a.o=p01;z.i=p23;P.splice(i+1,0,{x:m.x,y:m.y,i:p012,o:p123});}
  function smoothAt(q){const P=S.pen,i=P.pts.indexOf(q),n=P.pts.length,pr=P.pts[(i-1+n)%n],nx=P.pts[(i+1)%n];if(!pr||!nx||n<2)return;
    let dx=nx.x-pr.x,dy=nx.y-pr.y;const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;const a=Math.hypot(q.x-pr.x,q.y-pr.y)/3,b=Math.hypot(nx.x-q.x,nx.y-q.y)/3;q.i={x:q.x-dx*a,y:q.y-dy*a};q.o={x:q.x+dx*b,y:q.y+dy*b};}
  addEventListener('pointerdown',e=>{if(S.tool!=='pen'||e.button||!S.pen||!(e.target===view||view.contains(e.target)))return;const P=S.pen;
    const h=hit(e);const direct=e.ctrlKey||e.metaKey||P.closed;
    if(h&&(direct||(e.altKey&&h.k==='a'))){e.preventDefault();e.stopImmediatePropagation();ed={...h,x0:e.clientX,y0:e.clientY,alt:e.altKey,moved:false,start:toDoc(e)};try{view.setPointerCapture(e.pointerId);}catch(er){}return;}
    if(P.closed&&!e.ctrlKey&&!e.metaKey&&!e.altKey){const sg=segHit(e);if(sg){e.preventDefault();e.stopImmediatePropagation();splitSeg(sg.i,sg.t);dirtyView=true;storePen('加錨點');return;}
      /* 封閉的路徑點空白＝開始畫新的路徑 */storePen();S.pen=null;sync();return;}
    if((e.ctrlKey||e.metaKey)&&P.pts.length){e.preventDefault();e.stopImmediatePropagation();}},true);
  addEventListener('pointermove',e=>{if(!ed)return;e.preventDefault();e.stopImmediatePropagation();if(!ed.moved&&Math.hypot(e.clientX-ed.x0,e.clientY-ed.y0)<3)return;ed.moved=true;const p=toDoc(e),q=ed.q;
    if(ed.k==='a'){const dx=p.x-q.x,dy=p.y-q.y;q.x+=dx;q.y+=dy;for(const k of['i','o'])if(q[k]){q[k].x+=dx;q[k].y+=dy;}}
    else{q[ed.k]={x:p.x,y:p.y};const ok=ed.k==='i'?'o':'i';if(!ed.alt&&!e.altKey&&q[ok]){const L=Math.hypot(q[ok].x-q.x,q[ok].y-q.y),dx=q.x-p.x,dy=q.y-p.y,M=Math.hypot(dx,dy)||1;q[ok]={x:q.x+dx/M*L,y:q.y+dy/M*L};}}
    dirtyView=true;},true);
  addEventListener('pointerup',e=>{if(!ed)return;e.stopImmediatePropagation();const d=ed;ed=null;
    if(!d.moved&&!d.alt&&d.k==='a'&&S.pen&&S.pen.closed&&!(e.ctrlKey||e.metaKey)&&S.pen.pts.length>3){S.pen.pts.splice(S.pen.pts.indexOf(d.q),1);dirtyView=true;storePen('刪錨點');return;}
    if(!d.moved&&d.alt&&d.k==='a'){if(d.q.i||d.q.o){d.q.i=null;d.q.o=null;}else smoothAt(d.q);}
    dirtyView=true;if(S.pen&&S.pen.pid!=null&&(d.moved||d.alt))storePen('修改路徑');},true);
  /* 上方選項 */
  const opt=$('#opt'),box=el('span');box.id='penOpt';box.style.cssText='display:none;gap:6px;align-items:center;flex-wrap:wrap';
  box.innerHTML='<span>路徑</span><select id="penSel" title="存好的路徑：選了可以再改（按住 Ctrl 拖點）"></select>';
  const B=(t,tip,fn)=>{const b=el('button','',t);b.title=tip;b.onclick=()=>{b.blur();try{fn();}catch(er){toast(er.message);}};box.append(b);return b;};
  B('新路徑','開始畫一條新的路徑（目前的會先存起來）',()=>{if(S.pen)storePen();S.pen=null;sync();dirtyView=true;toast('在畫面上點／拖曳開始畫新路徑');});
  B('變成選取範圍','把路徑變成選取範圍（Ctrl+Enter 也可以）',()=>{const pts=curPts();if(!pts)throw new Error('先畫或選一條路徑');if(S.pen)penToSel();else penToSel(cl(pts));});
  B('描邊','用目前的前景色和筆刷大小，沿著路徑畫一條線（畫在目前的圖片圖層）',()=>{if(!pathReady())return;pathToLayer('stroke');toast('已描邊（筆刷 '+S.brush.size+' 像素）');});
  B('填滿','用前景色填滿路徑（畫在目前的圖片圖層）',()=>{if(!pathReady())return;pathToLayer('fill');toast('已填滿');});
  B('改名','',async()=>{const id=S.pen&&S.pen.pid!=null?S.pen.pid:+$('#penSel').value;const p=list().find(x=>x.id===id);if(!p)return toast('先選一個存好的路徑');const n=await rabyAsk('路徑名字',p.name);if(n==null||!String(n).trim())return;S.doc={...S.doc,paths:list().map(x=>x.id===id?{...x,name:String(n).trim().slice(0,30)}:x)};S._lbl='路徑改名';commit();sync();});
  B('刪除','刪掉這個存好的路徑',()=>{const id=S.pen&&S.pen.pid!=null?S.pen.pid:+$('#penSel').value;if(!list().some(x=>x.id===id))return toast('先選一個存好的路徑');S.doc={...S.doc,paths:list().filter(x=>x.id!==id)};if(S.pen&&S.pen.pid===id)S.pen=null;S._lbl='刪除路徑';commit();sync();dirtyView=true;});
  if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  function sync(){box.style.display=S.tool==='pen'?'inline-flex':'none';const s=$('#penSel');if(!s)return;const cur=S.pen&&S.pen.pid!=null?S.pen.pid:'';s.innerHTML='';s.append(new Option(S.pen&&S.pen.pid==null&&S.pen.pts.length?'正在畫（還沒存）':'（選一個路徑）',''));list().forEach(p=>s.append(new Option(p.name+(p.closed?'':'（開放）'),p.id)));s.value=String(cur);}
  $('#penSel')&&($('#penSel').onchange=e=>{e.target.blur();if(!e.target.value){if(S.pen)storePen();S.pen=null;dirtyView=true;sync();return;}try{loadPath(e.target.value);toast('已載入：按住 Ctrl 拖錨點或把手修改，Enter 變成選取範圍');}catch(er){toast(er.message);}});
  const _rs=restore;restore=function(){_rs.apply(this,arguments);if(S.pen&&S.pen.pid!=null){const p=list().find(x=>x.id===S.pen.pid);if(p)S.pen={pts:cl(p.pts),closed:!!p.closed,pid:p.id};else S.pen=null;}sync();dirtyView=true;};
  addEventListener('keydown',e=>{if(S.tool!=='pen'||!S.pen)return;const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.stopImmediatePropagation();penToSel();}},true);
  reg('path.save','把正在畫的鋼筆路徑存起來（或改名）','name, closed',a=>{if(!S.pen||S.pen.pts.length<2)throw new Error('沒有正在畫的路徑');if(a.closed)S.pen.closed=true;const id=storePen();if(a.name){S.doc={...S.doc,paths:list().map(x=>x.id===id?{...x,name:String(a.name)}:x)};commit();sync();}return id;});
  reg('path.add','直接加一條路徑','pts:[[x,y]…或[x,y,入x,入y,出x,出y]…], name, closed（預設 true）',a=>{const pts=(a.pts||[]).map(q=>({x:+q[0],y:+q[1],i:q.length>=4?{x:+q[2],y:+q[3]}:null,o:q.length>=6?{x:+q[4],y:+q[5]}:null}));if(pts.length<2)throw new Error('至少要 2 個點');const id=nid();S.doc={...S.doc,paths:[...list(),{id,name:a.name?String(a.name):nextName(),pts,closed:a.closed!==false}]};S._lbl='新增路徑';commit();sync();return id;});
  reg('path.load','載入存好的路徑（之後可按住 Ctrl 拖點修改）','path（id 或名字）',a=>loadPath(a.path).id);
  reg('path.select','把存好的路徑變成選取範圍','path, mode（new、add、sub）, feather',a=>{const p=a.path!=null?list().find(x=>x.id===+a.path||x.name===a.path):null;const pts=p?p.pts:curPts();if(!pts)throw new Error('找不到路徑');if(S.pen&&(!p||S.pen.pid===p.id))S.pen=null;if(!penToSel(cl(pts),{mode:a.mode}))throw new Error('路徑太少點');if(+a.feather>0)selModify('feather',+a.feather);return true;});
  reg('path.stroke','沿著路徑描邊（畫在目前圖片圖層）','path, width, color, newLayer（true＝放在新圖層）',a=>{const p=a.path!=null?list().find(x=>x.id===+a.path||x.name===a.path):null;return pathToLayer('stroke',{...a,p:p||null}).id;});
  reg('path.fill','填滿路徑（畫在目前圖片圖層）','path, color, newLayer（true＝放在新圖層）',a=>{const p=a.path!=null?list().find(x=>x.id===+a.path||x.name===a.path):null;return pathToLayer('fill',{...a,p:p||null}).id;});
  reg('path.delete','刪掉存好的路徑','path',a=>{const p=list().find(x=>x.id===+a.path||x.name===a.path);if(!p)throw new Error('找不到路徑');S.doc={...S.doc,paths:list().filter(x=>x!==p)};S._lbl='刪除路徑';commit();sync();return true;});
  reg('path.list','列出存好的路徑','',()=>list().map(p=>({id:p.id,name:p.name,points:p.pts.length,closed:!!p.closed})));
  sync();
})();

/* v102：智慧參考線的間距（像 Photoshop／Illustrator 拖曳時顯示的距離和「間距一樣」）。 */
function spacingSnap(cb,boxes,th,okX,okY){let dx=0,dy=0;const marks=[];
  const near=(axis)=>{const H=axis==='x';let lo=null,hi=null;for(const b of boxes){const ov=H?Math.min(b.y1,cb.y1)-Math.max(b.y0,cb.y0):Math.min(b.x1,cb.x1)-Math.max(b.x0,cb.x0);if(ov<=0)continue;
      if(H){if(b.x1<=cb.x0+.5&&(!lo||b.x1>lo.x1))lo=b;if(b.x0>=cb.x1-.5&&(!hi||b.x0<hi.x0))hi=b;}else{if(b.y1<=cb.y0+.5&&(!lo||b.y1>lo.y1))lo=b;if(b.y0>=cb.y1-.5&&(!hi||b.y0<hi.y0))hi=b;}}return[lo,hi];};
  let[L,Rt]=near('x');if(okX&&L&&Rt){const diff=(Rt.x0-cb.x1)-(cb.x0-L.x1);if(Math.abs(diff)/2<th){dx=diff/2;cb={...cb,x0:cb.x0+dx,x1:cb.x1+dx};}}
  let[T,B]=near('y');if(okY&&T&&B){const diff=(B.y0-cb.y1)-(cb.y0-T.y1);if(Math.abs(diff)/2<th){dy=diff/2;cb={...cb,y0:cb.y0+dy,y1:cb.y1+dy};}}
  [L,Rt]=near('x');[T,B]=near('y');const gl=L&&cb.x0-L.x1,gr=Rt&&Rt.x0-cb.x1,gt=T&&cb.y0-T.y1,gb=B&&B.y0-cb.y1,eqX=L&&Rt&&Math.abs(gl-gr)<.5,eqY=T&&B&&Math.abs(gt-gb)<.5;
  const my=(b)=>(Math.max(b.y0,cb.y0)+Math.min(b.y1,cb.y1))/2,mx=(b)=>(Math.max(b.x0,cb.x0)+Math.min(b.x1,cb.x1))/2;
  if(L&&gl>0)marks.push({dist:1,a:[L.x1,my(L)],b:[cb.x0,my(L)],t:Math.round(gl),eq:eqX});if(Rt&&gr>0)marks.push({dist:1,a:[cb.x1,my(Rt)],b:[Rt.x0,my(Rt)],t:Math.round(gr),eq:eqX});
  if(T&&gt>0)marks.push({dist:1,a:[mx(T),T.y1],b:[mx(T),cb.y0],t:Math.round(gt),eq:eqY});if(B&&gb>0)marks.push({dist:1,a:[mx(B),cb.y1],b:[mx(B),B.y0],t:Math.round(gb),eq:eqY});
  return{dx,dy,marks};}
function drawDist(c,g){const A={x:g.a[0]*S.zoom+S.panX,y:g.a[1]*S.zoom+S.panY},B={x:g.b[0]*S.zoom+S.panX,y:g.b[1]*S.zoom+S.panY},col=g.eq?'#ff4d8d':'#31a8ff';c.save();c.strokeStyle=col;c.lineWidth=1;c.beginPath();c.moveTo(A.x,A.y);c.lineTo(B.x,B.y);
  const v=Math.abs(A.x-B.x)<1,e=4;if(v){c.moveTo(A.x-e,A.y);c.lineTo(A.x+e,A.y);c.moveTo(B.x-e,B.y);c.lineTo(B.x+e,B.y);}else{c.moveTo(A.x,A.y-e);c.lineTo(A.x,A.y+e);c.moveTo(B.x,B.y-e);c.lineTo(B.x,B.y+e);}c.stroke();
  const t=String(g.t),mx=(A.x+B.x)/2,my=(A.y+B.y)/2;c.font='600 11px sans-serif';const w=c.measureText(t).width+8;c.fillStyle=col;c.beginPath();c.roundRect(mx-w/2,my-8,w,16,4);c.fill();c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.fillText(t,mx,my);c.restore();}
/* v107：動作（像 Photoshop 的動作面板）：按「錄製」後照平常操作，每次 commit 比對前後（`recSnap()`／`recDiff()`）把做得到的改變變成指令（adjust.auto、adjustLayer.add/set、adjust.set、filter.add/set、layer.set 透明度、layer.blend、select.subject/all/none/invert、canvas.rotate/flip、image.scale、canvas.resize、layers.flatten、image.cleanBackground）；
   畫筆、移動、文字、手拉選取範圍這種跟位置有關的不錄，面板會講幾步沒錄到。同一層連續改同一種設定會併成一步。動作存在 localStorage `raby-ps-actions`。播放＝依序 runCmd，最後 commit 一次（一步就能復原）。
   批次：選很多張照片，每張開成新文件 → 跑動作 → 可縮長邊 → 匯出 JPG/PNG/WebP（可打包 ZIP），做完回到原本的文件和復原記錄。 */
reg('image.scale','整張圖片（含所有圖層）照比例縮放','percent（百分比）, long（長邊像素，跟 percent 二選一）',a=>{const L=Math.max(S.doc.w,S.doc.h),k=a.long?(+a.long)/L:(+a.percent||100)/100;if(!(k>0.01&&k<20))throw new Error('比例不對');scaleDoc(k);});
reg('layers.flatten','合併所有看得到的圖層（平面化）','',()=>{const vs=S.layers.filter(l=>l.visible!==false);if(!vs.length)throw new Error('沒有圖層');const n=flattenLayers(S.layers.filter(l=>!l.parent));n.name='合併圖層';S.layers=[n];S.sel=n.id;});
var REC={on:false,steps:[],skipped:0,startIds:[],created:[],prev:null,explicit:null,lastBg:null,busy:false};
const ACT_KEY='raby-ps-actions';
const ACT_DEMO=[{name:'網拍主圖：自動調整＋清楚',steps:[{cmd:'adjust.auto',args:{}},{cmd:'filter.add',args:{kind:'sharp',noSel:true}}]},{name:'經典黑白',steps:[{cmd:'adjustLayer.add',args:{kind:'bw'}},{cmd:'adjustLayer.add',args:{kind:'bc',params:{ct:25}}}]}];
function actList(){try{const v=JSON.parse(localStorage.getItem(ACT_KEY)||'null');return Array.isArray(v)?v:ACT_DEMO.map(x=>JSON.parse(JSON.stringify(x)));}catch(e){return[];}}
function actSave(v){localStorage.setItem(ACT_KEY,JSON.stringify(v));}
function recSnap(){const L=new Map();S.layers.forEach(l=>L.set(l.id,{type:l.type,adj:l.adj?JSON.stringify(l.adj):'',f:l.f?{...l.f}:null,sf:(l.sf||[]).map(f=>({k:f.k,p:JSON.stringify(f.p),on:f.on})),op:l.opacity,blend:l.blend||'source-over',name:l.name,
  sig:[Math.round(l.x),Math.round(l.y),Math.round(l.w),Math.round(l.h),l.rot||0,cvId(l.bmp),cvId(l.mask),l.text||'',l.visible!==false].join(',')}));return{w:S.doc.w,h:S.doc.h,L,ids:S.layers.map(l=>l.id),selA:S.selA?{inv:!!S.selA.inv}:null};}
function recPush(cmd,args,lid,kind){const last=REC.steps[REC.steps.length-1];
  if(last&&lid!=null&&last.lid===lid&&kind&&last.kind===kind){if(cmd==='adjustLayer.set'&&last.cmd==='adjustLayer.add'){last.args.params={...(last.args.params||{}),...args.params};}else Object.assign(last.args,args);return;}
  REC.steps.push({cmd,args,lid,kind});}
function recDiff(a,b){let got=0;const P=(c,x,lid,kind)=>{recPush(c,x,lid,kind);got++;};
  if(b.ids.length===1&&a.ids.length>1&&!a.L.has(b.ids[0])&&b.L.get(b.ids[0]).name==='合併圖層'){P('layers.flatten',{});return got;}
  if(a.w!==b.w||a.h!==b.h){const same=b.ids.find(id=>a.L.has(id));const k=b.w/a.w;let scaled=false;if(same){const s0=a.L.get(same).sig.split(','),s1=b.L.get(same).sig.split(',');scaled=Math.abs(+s1[2]/Math.max(1,+s0[2])-k)<.02;}
    if(scaled)P('image.scale',{percent:Math.round(k*1000)/10});else P('canvas.resize',{w:b.w,h:b.h});}
  for(const id of b.ids){const y=b.L.get(id),x=a.L.get(id);
    if(!x){if(y.type==='adjust'){const ad=JSON.parse(y.adj);P('adjustLayer.add',{kind:ad.k,params:ad.p},id,'adj');REC.steps[REC.steps.length-1].add=1;REC.created.push(id);}else if(!got)REC.skipped++,got=-99;continue;}
    if(x.adj!==y.adj&&y.type==='adjust'){P('adjustLayer.set',{params:JSON.parse(y.adj).p},id,'adj');}
    if(y.f&&x.f){const d={};for(const k in y.f)if(y.f[k]!==x.f[k])d[k]=y.f[k];if(Object.keys(d).length)P('adjust.set',d,id,'f');}
    if(y.sf.length>x.sf.length){const f=y.sf[y.sf.length-1];P('filter.add',{kind:f.k,noSel:true,...JSON.parse(f.p)},id,'sf'+(y.sf.length-1));}
    else if(y.sf.length===x.sf.length)y.sf.forEach((f,i)=>{if(f.p!==x.sf[i].p||f.on!==x.sf[i].on)P('filter.set',{index:i,on:f.on!==false,...JSON.parse(f.p)},id,'sf'+i);});
    else P('filter.set',{index:y.sf.length,remove:true},id);
    if(x.op!==y.op)P('layer.set',{opacity:y.op},id,'op');
    if(x.blend!==y.blend)P('layer.blend',{mode:y.blend},id,'blend');}
  if(!!a.selA!==!!b.selA&&!b.selA)P('select.none',{});else if(a.selA&&b.selA&&a.selA.inv!==b.selA.inv)P('select.invert',{});
  if(got===0){const ch=b.ids.some(id=>{const x=a.L.get(id);return!x||x.sig!==b.L.get(id).sig;})||a.ids.length!==b.ids.length||(!a.selA&&b.selA);if(ch)REC.skipped++;}
  return got;}
(function(){
  addEventListener('psdoc',()=>{REC.prev=null;});
  const _c=commit;commit=function(){const lbl=S._lbl;_c.apply(this,arguments);if(!REC.on||REC.busy)return;const b=recSnap();
    if(REC.explicit){REC.explicit.forEach(s=>recPush(s.cmd,s.args,s.lid));REC.explicit=null;}
    else if(lbl==='棚拍背景變乾淨'&&REC.lastBg){recPush('image.cleanBackground',{...REC.lastBg},S.sel);}
    else if(REC.prev)recDiff(REC.prev,b);REC.prev=b;actUI.refresh&&actUI.refresh();};
  const ex=(c,a,lid)=>{if(REC.on&&!REC.busy)(REC.explicit=REC.explicit||[]).push({cmd:c,args:a,lid});};
  const w=(name,f)=>{const o=window[name];if(typeof o!=='function')return;window[name]=f(o);};
  const _af=autoFix;autoFix=function(l){ex('adjust.auto',{},l&&l.id);return _af.apply(this,arguments);};
  const _ct=canvasTurn;canvasTurn=function(deg,flip){if(flip)ex('canvas.flip',{dir:flip});else ex('canvas.rotate',{deg});return _ct.apply(this,arguments);};
  const _ss=selectSubject;selectSubject=function(o){ex('select.subject',{add:!!(o&&o.add)});return _ss.apply(this,arguments);};
  const _sa=selAll;selAll=function(){ex('select.all',{});return _sa.apply(this,arguments);};
  const _bg=bgCleanApply;bgCleanApply=function(l,o){if(o){const{src,res,...r}=o;REC.lastBg=r;}return _bg.apply(this,arguments);};
})();
/* 錄的時候記 layer id；存檔時換成「錄製開始時第幾層」或「錄製中新加的第幾個調整圖層」，播放時對到新文件的圖層 */
function recOut(s){const o={cmd:s.cmd,args:s.args};if(s.add)o.add=1;if(s.lid!=null&&s.cmd!=='adjustLayer.add'){const i=REC.startIds.indexOf(s.lid),j=REC.created.indexOf(s.lid);if(i>=0)o.ref={s:i};else if(j>=0)o.ref={c:j};}return o;}
function stepText(s){const c=CMDS[s.cmd];let t=c?c.label.replace(/（.*$/,''):s.cmd;const a=s.args||{};
  if(s.cmd==='adjustLayer.add'&&ADJ[a.kind])t='加調整圖層：'+ADJ[a.kind].n;else if(s.cmd==='filter.add'&&FILTERS[a.kind])t='加濾鏡：'+(FILTERS[a.kind].n||a.kind);else if(s.cmd==='layer.set'&&a.opacity!=null)t='不透明度 '+Math.round(a.opacity*100)+'%';
  else if(s.cmd==='image.scale')t='圖片縮放 '+(a.long?'長邊 '+a.long+' 像素':a.percent+'%');else if(s.cmd==='canvas.rotate')t='畫布旋轉 '+a.deg+'°';else if(s.cmd==='layer.blend')t='混合模式：'+((BLENDS.find(b=>b[0]===a.mode)||[])[1]||a.mode);return t;}
async function actPlay(steps){REC.busy=true;let ok=0;const fail=[];const st=S.layers.map(l=>l.id),cr=[];try{for(const s of steps){try{const a=JSON.parse(JSON.stringify(s.args||{}));if(s.ref){const id=s.ref.s!=null?st[Math.min(s.ref.s,st.length-1)]:cr[s.ref.c];if(id!=null&&S.layers.some(l=>l.id===id)){a.layer=id;if(s.cmd==='filter.add')S.sel=id;}}
    const r=runCmd(s.cmd,a);if(r&&r.then)await r;if(s.add&&S.sel!=null)cr.push(S.sel);ok++;}catch(e){fail.push(stepText(s)+'：'+e.message);}}}finally{REC.busy=false;}return{ok,fail};}
async function actRunNamed(name){const a=actList().find(x=>x.name===name);if(!a)throw new Error('找不到動作：'+name);if(!S.layers.length)throw new Error('畫布上還沒有東西');const r=await actPlay(a.steps);S._lbl='動作：'+a.name;S.noWelcome=true;commit();buildProps();return r;}
async function actBatch(name,files,o){o=o||{};const a=actList().find(x=>x.name===name);if(!a)throw new Error('找不到動作：'+name);if(!files||!files.length)throw new Error('沒有選照片');
  const save={doc:{...S.doc},sel:S.sel,selA:S.selA,layers:S.layers.slice(),hist:hist.slice(),hi},recOn=REC.on;REC.on=false;const out=[],fails=[],fmt=o.format||'jpg',mime={jpg:'image/jpeg',png:'image/png',webp:'image/webp'}[fmt]||'image/jpeg';
  try{for(let i=0;i<files.length;i++){const f=files[i];if(o.onProgress)o.onProgress(i,files.length,f.name);
      S.layers=[];S.selA=null;S.sel=null;S.doc={...S.doc,user:false};let im;try{im=await decodeFile(f);}catch(e){fails.push(f.name+'：讀不到');continue;}addImage(im,f.name.replace(/\.[^.]+$/,''));
      const r=await actPlay(a.steps);r.fail.forEach(x=>fails.push(f.name+'：'+x));if(o.long>0){const L=Math.max(S.doc.w,S.doc.h);if(L!==+o.long)scaleDoc(+o.long/L);}
      const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');if(fmt==='jpg'){c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height);}renderDoc(cv,1,false);
      const blob=await new Promise(res=>cv.toBlob(res,mime,(o.quality||90)/100));out.push({name:f.name.replace(/\.[^.]+$/,'')+(o.suffix==null?'':o.suffix)+'.'+fmt,blob});await new Promise(r=>setTimeout(r,0));}}
  finally{S.doc=save.doc;S.layers=save.layers;S.sel=save.sel;S.selA=save.selA;hist=save.hist;hi=save.hi;REC.on=recOn;if(hist[hi])restore(hi);else{dirty();buildLayers();buildProps();}if(window.rabyHist)rabyHist.refresh();scheduleSave();}
  return{out,fails};}
reg('action.record','開始／停止錄製動作','on（true＝開始、false＝停止）, name（停止時存成這個名字）',a=>{if(a.on){REC.on=true;REC.steps=[];REC.skipped=0;REC.startIds=S.layers.map(l=>l.id);REC.created=[];REC.prev=recSnap();REC.explicit=null;}else{REC.on=false;if(a.name&&REC.steps.length){const v=actList().filter(x=>x.name!==a.name);v.push({name:String(a.name),steps:REC.steps.map(recOut)});actSave(v);}}actUI.refresh&&actUI.refresh();return{steps:REC.steps.length,skipped:REC.skipped};});
reg('action.play','播放動作（對目前的文件）','name',a=>actRunNamed(a.name).then(r=>{if(r.fail.length)toast('有 '+r.fail.length+' 步沒做成：'+r.fail[0]);return r;}));
reg('action.list','列出存好的動作','',()=>actList().map(x=>({name:x.name,steps:x.steps.map(stepText)})));
reg('action.delete','刪除動作','name',a=>{actSave(actList().filter(x=>x.name!==a.name));actUI.refresh&&actUI.refresh();});
reg('action.batch','批次：很多張照片跑同一個動作再匯出','name, urls（圖片網址陣列）, long（長邊像素，0＝不縮）, format（jpg/png/webp）, quality, zip（預設 true）, noDownload',async a=>{const files=[];for(const u of a.urls||[]){const b=await (await fetch(u)).blob();files.push(new File([b],u.split('/').pop()||'image.png',{type:b.type}));}
  const r=await actBatch(a.name,files,a);if(!a.noDownload)await actDownload(r.out,a.zip!==false,a.name);return{count:r.out.length,fails:r.fails,sizes:r.out.map(x=>x.blob.size)};});
async function actDownload(out,zip,name){if(!out.length)return;if(zip&&out.length>1&&window.rabyZip)download(await rabyZip(out),(name||'批次')+'-'+out.length+'張.zip');else for(const x of out){download(x.blob,x.name);await new Promise(r=>setTimeout(r,250));}}
var actUI=(function(){let box=null,cur=null;
  function ensure(){if(box)return;box=el('div','actPan');box.style.cssText='position:fixed;right:330px;top:64px;width:290px;max-height:70vh;display:none;flex-direction:column;gap:8px;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 10px 30px #0008);padding:12px;z-index:60;font-size:13px;color:var(--tx,#eee)';
    document.body.append(box);}
  function refresh(){if(!box||box.style.display==='none')return;const L=actList();if(!cur||!L.some(x=>x.name===cur))cur=L[0]&&L[0].name;box.textContent='';
    const h=el('div','');h.style.cssText='display:flex;align-items:center;gap:6px';const t=el('b','','動作');t.style.flex='1';const x=el('button','','✕');x.onclick=()=>toggle(false);h.append(t,x);box.append(h);
    const tip=el('div','',REC.on?'● 錄製中：照平常操作，做完按「停止並存檔」':'把常做的步驟錄起來，下次一鍵做完，也能一次處理很多張照片');tip.style.cssText='color:'+(REC.on?'#ff6b6b':'var(--mut,#aaa)')+';font-size:12px;line-height:1.5';box.append(tip);
    if(REC.on){const ls=el('div','');ls.style.cssText='overflow:auto;max-height:40vh;display:flex;flex-direction:column;gap:3px';REC.steps.forEach((s,i)=>{const r=el('div','',(i+1)+'. '+stepText(s));ls.append(r);});if(!REC.steps.length)ls.append(el('div','','（還沒有步驟）'));box.append(ls);
      if(REC.skipped){const n=el('div','','有 '+REC.skipped+' 個操作沒辦法錄（畫筆、移動、文字、手拉的選取範圍這類跟位置有關的）');n.style.cssText='color:#f0b94b;font-size:12px';box.append(n);}
      const b1=el('button','','停止並存檔');b1.onclick=async()=>{if(!REC.steps.length){REC.on=false;refresh();return toast('沒有錄到任何步驟');}const n=await rabyAsk('動作名稱','我的動作 '+(actList().length+1));if(n==null)return;runCmd('action.record',{on:false,name:n});cur=n;toast('已存成動作「'+n+'」（'+REC.steps.length+' 步）');refresh();};
      const b2=el('button','','取消錄製');b2.onclick=()=>{REC.on=false;REC.steps=[];refresh();};const row=el('div','');row.style.cssText='display:flex;gap:6px';row.append(b1,b2);box.append(row);return;}
    const ls=el('div','');ls.style.cssText='overflow:auto;max-height:22vh;display:flex;flex-direction:column;gap:3px';L.forEach(a=>{const r=el('div','',a.name+'（'+a.steps.length+' 步）');r.style.cssText='padding:5px 8px;border-radius:8px;cursor:pointer;background:'+(a.name===cur?'var(--acc,#31a8ff)':'var(--panel2,#2a2a2a)')+';color:'+(a.name===cur?'#fff':'inherit');r.onclick=()=>{cur=a.name;refresh();};r.ondblclick=()=>play();ls.append(r);});if(!L.length)ls.append(el('div','','（還沒有動作，按「錄製」開始）'));box.append(ls);
    const A=L.find(a=>a.name===cur);if(A){const st=el('div','');st.style.cssText='overflow:auto;max-height:22vh;display:flex;flex-direction:column;gap:2px;border-top:1px solid var(--line,#444);padding-top:6px';A.steps.forEach((s,i)=>{const r=el('div','');r.style.cssText='display:flex;gap:4px;align-items:center';const tx=el('span','',(i+1)+'. '+stepText(s));tx.style.flex='1';const d=el('button','','✕');d.title='刪掉這一步';d.style.cssText='padding:0 6px';d.onclick=()=>{A.steps.splice(i,1);actSave(L);refresh();};r.append(tx,d);st.append(r);});box.append(st);}
    const row=el('div','');row.style.cssText='display:flex;gap:6px;flex-wrap:wrap';const mkb=(t,f,ti)=>{const b=el('button','',t);b.onclick=f;if(ti)b.title=ti;row.append(b);return b;};
    mkb('● 錄製',()=>{runCmd('action.record',{on:true});refresh();},'開始錄，之後照平常操作');mkb('▶ 播放',play,'對目前的圖跑一次（Ctrl+Z 一步復原）');mkb('批次…',batchUI,'選很多張照片，每張跑這個動作再匯出');
    mkb('改名',async()=>{if(!A)return;const n=await rabyAsk('新名稱',A.name);if(!n||n===A.name)return;if(L.some(x=>x.name===n))return toast('已經有這個名字');A.name=n;cur=n;actSave(L);refresh();});
    mkb('刪除',async()=>{if(!A)return;if(!await rabyConfirm('刪除動作「'+A.name+'」？'))return;actSave(L.filter(x=>x!==A));cur=null;refresh();});box.append(row);}
  async function play(){if(!cur)return;try{const r=await actRunNamed(cur);toast(r.fail.length?'做了 '+r.ok+' 步，'+r.fail.length+' 步沒做成：'+r.fail[0]:'已跑完「'+cur+'」（'+r.ok+' 步），不滿意按 Ctrl+Z');}catch(e){toast(e.message);}}
  function batchUI(){if(!cur)return toast('先選一個動作');const d=el('dialog','');d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:16px;padding:16px;min-width:340px';
    const P=JSON.parse(localStorage.getItem('raby_ps_batch')||'{}');d.innerHTML=`<b>批次：每張照片跑「${cur.replace(/</g,'&lt;')}」</b><div style="display:grid;grid-template-columns:auto 1fr;gap:8px 10px;margin:12px 0;align-items:center"><span>照片</span><input type="file" multiple accept="image/*" id="abF"><span>長邊縮成</span><select id="abL"><option value="0">不縮（原尺寸）</option><option>1080</option><option>1600</option><option>2048</option><option>3000</option></select><span>格式</span><select id="abT"><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select><span>品質</span><input type="number" id="abQ" min="50" max="100" value="${P.q||90}"><span>檔名後面加</span><input id="abS" value="${P.s==null?'-修':P.s}"><span></span><label><input type="checkbox" id="abZ" ${P.z===false?'':'checked'}> 打包成一個 ZIP</label></div><div id="abP" style="color:var(--mut,#aaa);font-size:12px;min-height:16px"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button id="abC">取消</button><button id="abG" class="pri">開始</button></div>`;
    document.body.append(d);d.querySelector('#abL').value=String(P.l||0);d.querySelector('#abT').value=P.t||'jpg';d.showModal();d.querySelector('#abC').onclick=()=>{d.close();d.remove();};
    d.querySelector('#abG').onclick=async()=>{const fs=[...d.querySelector('#abF').files];if(!fs.length)return toast('先選照片');const o={long:+d.querySelector('#abL').value,format:d.querySelector('#abT').value,quality:+d.querySelector('#abQ').value,suffix:d.querySelector('#abS').value,zip:d.querySelector('#abZ').checked};
      localStorage.setItem('raby_ps_batch',JSON.stringify({l:o.long,t:o.format,q:o.quality,s:o.suffix,z:o.zip}));const g=d.querySelector('#abG');g.disabled=true;
      try{const r=await actBatch(cur,fs,{...o,onProgress:(i,n,nm)=>{d.querySelector('#abP').textContent='處理中 '+(i+1)+'/'+n+'：'+nm;}});await actDownload(r.out,o.zip,cur);d.close();d.remove();toast('批次完成 '+r.out.length+' 張'+(r.fails.length?'，'+r.fails.length+' 個問題：'+r.fails[0]:''));}catch(e){toast(e.message);g.disabled=false;}};}
  function toggle(on){ensure();if(on==null)on=box.style.display==='none';box.style.display=on?'flex':'none';const b=document.getElementById('bAct');if(b)b.classList.toggle('on',on);if(on)refresh();}
  const b=document.createElement('button');b.id='bAct';b.textContent='動作';b.title='動作：錄下常做的步驟、一鍵重播、批次處理很多張（Alt+F9）';b.onclick=()=>toggle();const ref=document.getElementById('bRedo');if(ref)ref.after(b);
  addEventListener('keydown',e=>{if(e.key==='F9'&&e.altKey){e.preventDefault();toggle();}});
  return{refresh,toggle};})();
/* v108：「移除圈起來的東西」、污點修復改成從附近找相像的紋理拼上（多層 PatchMatch＋投票，像早期內容感知填色的做法，不是 AI），
   洞邊再用 pull-push 把亮度差補平（不會有方塊接縫）。`patchRepair(l,遮罩)`：只算洞附近（洞外擴約一個洞大小），工作範圍長邊超過 900 先縮小算再放大（大範圍會比較柔），
   邊緣 1.5px 羽化。失敗（例如圈到整張）退回舊的周圍顏色擴散 `REPAIR_DIFFUSE`。 */
/* 補洞（像早期 Photoshop 內容感知填色的做法，不是 AI）：多層金字塔 PatchMatch＋投票（Wexler 2007／Barnes 2009）。
   d：RGBA（會被改），W×H，hole：Uint8Array（1＝要補）。只在洞附近找相像的小方塊來拼。 */
/* pmInpaint／pullPush 在 shared/inpaint.js（LR 也用） */
const REPAIR_DIFFUSE=repairSel;
/* v434：分成「準備（讀遮罩、縮小）→ 拼紋理 → 貼回去」三段；中間那段可以在背景執行緒做（見下面 psSpotBg） */
function patchRepair(l,mc0,box){const q=patchPrep(l,mc0,box);if(!pmInpaint(q.data,q.sw,q.sh,q.hole,{}))throw new Error('nosrc');return q.fin(q.data);}
function patchPrep(l,mc0,box){if(l.type==='adjust'||l.type==='group')throw new Error('請先點選一個圖片圖層');if(l.type!=='image')throw new Error('這層不是圖片，請先按「點陣化」');if(!S.selA&&!mc0)throw new Error('請先用框選或套索，把要移除的東西圈起來');
  const w=l.bmp.width,h=l.bmp.height;let mc=mc0;if(!mc){mc=mk(w,h);const mx=mc.getContext('2d');mx.save();clipSel(mx,l);mx.fillStyle='#fff';mx.fillRect(0,0,w,h);mx.restore();}
  /* v418：只讀筆畫／選取框附近的遮罩（以前每次都把整張遮罩讀出來，8000 像素的圖光這步就要快 1 秒） */
  if(!box&&!mc0&&S.selA&&!S.selA.inv&&S.selA.kind!=='mask'){const b=selBounds(),q=[[b.x,b.y],[b.x+b.w,b.y],[b.x+b.w,b.y+b.h],[b.x,b.y+b.h]].map(a=>docToBmp(l,{x:a[0],y:a[1]}));box={x0:Math.min(...q.map(a=>a.x)),y0:Math.min(...q.map(a=>a.y)),x1:Math.max(...q.map(a=>a.x)),y1:Math.max(...q.map(a=>a.y))};}
  const X0=box?clamp(Math.floor(box.x0)-2,0,w-1):0,Y0=box?clamp(Math.floor(box.y0)-2,0,h-1):0,X1=box?clamp(Math.ceil(box.x1)+2,1,w):w,Y1=box?clamp(Math.ceil(box.y1)+2,1,h):h,mw=Math.max(1,X1-X0),mh=Math.max(1,Y1-Y0);
  const md=mc.getContext('2d').getImageData(X0,Y0,mw,mh).data;let x0=w,y0=h,x1=-1,y1=-1,cnt=0;for(let y=Y0;y<Y0+mh;y++)for(let x=X0;x<X0+mw;x++)if(md[((y-Y0)*mw+x-X0)*4+3]>20){cnt++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(x1<0)throw new Error('選取範圍不在這個圖層上');const hw=x1-x0+1,hh=y1-y0+1,mg=Math.round(clamp(Math.min(hw,hh)*.9+Math.max(hw,hh)*.2+16,24,2400));
  const rx0=Math.max(0,x0-mg),ry0=Math.max(0,y0-mg),rx1=Math.min(w-1,x1+mg),ry1=Math.min(h-1,y1+mg),rw=rx1-rx0+1,rh=ry1-ry0+1;if(cnt>=rw*rh*.97)throw new Error('圈的範圍把整張圖都包住了，旁邊要留一點才能補');
  const s=Math.min(1,(mc0?640:900)/Math.max(rw,rh)),sw=Math.max(8,Math.round(rw*s)),sh=Math.max(8,Math.round(rh*s));
  const small=mk(sw,sh),sc=small.getContext('2d',{willReadFrequently:true});sc.imageSmoothingQuality='high';sc.drawImage(l.bmp,rx0,ry0,rw,rh,0,0,sw,sh);const id=sc.getImageData(0,0,sw,sh);
  const sm=mk(sw,sh),smc=sm.getContext('2d',{willReadFrequently:true});smc.drawImage(mc,rx0,ry0,rw,rh,0,0,sw,sh);const smd=smc.getImageData(0,0,sw,sh).data;const hole=new Uint8Array(sw*sh);
  for(let i=0;i<sw*sh;i++)if(smd[i*4+3]>8)hole[i]=1;{const hb=hole.slice();for(let y=0;y<sh;y++)for(let x=0;x<sw;x++)if(hb[y*sw+x])for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<sw&&Y<sh)hole[Y*sw+X]=1;}}
  return{data:id.data,sw,sh,hole,fin(out){if(out!==id.data)id.data.set(out);sc.putImageData(id,0,0);
  /* 貼回去只處理洞加柔邊那一塊（以前處理整個取樣範圍，大圖這步就要停 0.3 秒） */
  const br=s<1?1.5/s:1.2,pd=Math.ceil(br*3+2),fx0=Math.max(rx0,x0-pd),fy0=Math.max(ry0,y0-pd),fw=Math.min(rx1,x1+pd)-fx0+1,fh=Math.min(ry1,y1+pd)-fy0+1,ox=rx0-fx0,oy=ry0-fy0;
  const big=mk(fw,fh),bc=big.getContext('2d',{willReadFrequently:true});bc.imageSmoothingQuality='high';bc.drawImage(small,ox,oy,rw,rh);const fd=bc.getImageData(0,0,fw,fh).data;
  const fm=mk(fw,fh),fmc=fm.getContext('2d',{willReadFrequently:true});fmc.filter='blur('+br+'px)';fmc.drawImage(mc,fx0,fy0,fw,fh,0,0,fw,fh);fmc.filter='none';fmc.globalCompositeOperation='lighter';fmc.drawImage(mc,fx0,fy0,fw,fh,0,0,fw,fh);const fa=fmc.getImageData(0,0,fw,fh).data;
  const cv=cloneCv(l.bmp),c=cv.getContext('2d',{willReadFrequently:true}),od=c.getImageData(fx0,fy0,fw,fh),d=od.data;
  for(let i=0;i<fw*fh;i++){const a=Math.min(255,fa[i*4+3])/255;if(a<=0)continue;for(let k=0;k<4;k++)d[i*4+k]=d[i*4+k]*(1-a)+fd[i*4+k]*a;}c.putImageData(od,fx0,fy0);markBox(cv,l.bmp,fx0,fy0,fx0+fw,fy0+fh);l.bmp=cv;return cnt;}};}
repairSel=function(l,mc0,box){try{return patchRepair(l,mc0,box);}catch(e){if(e.message!=='nosrc')throw e;return REPAIR_DIFFUSE(l,mc0);}};
/* v434 污點修復大筆放開後不停住：拼紋理丟到背景執行緒（shared/inpaint.js 當 Worker），算好前先留著粉紅預覽，畫面照樣可以縮放、平移。
   還沒算好就按了別的東西（滑鼠點、快捷鍵、指令、存一步）→ `flush()` 當場算完再繼續，所以順序和結果跟以前一模一樣（算法用固定亂數）。小筆直接算。 */
var psSpotBg=(function(){let wk=null,bad=false,job=null,no=0;
  const worker=()=>{if(wk||bad)return wk;try{const t=[...document.scripts].find(x=>/shared\/inpaint\.js/.test(x.src));wk=new Worker(t.src);wk.onmessage=e=>{const j=job;if(j&&e.data.no===j.no)done(j,e.data.out);};wk.onerror=()=>{bad=true;wk=null;flush();};}catch(e){bad=true;}return wk;};
  function done(j,out){job=null;const l=j.l;if(j.busy)wk&&(wk.terminate(),wk=null);l.__live=false;fCache.delete(l.bmp);if(l.bmp!==j.live)return;/* 圖層已經被換掉 */
    try{l.bmp=j.base;if(out)j.q.fin(out);else REPAIR_DIFFUSE(l,j.mask);S._lbl='污點修復';commit();}catch(er){l.bmp=j.base;dirty();toast(er.message);}}
  function flush(){const j=job;if(!j)return;j.busy=true;done(j,pmInpaint(j.q.data,j.q.sw,j.q.sh,j.q.hole,{})||null);}
  /* 可以在背景做就回傳 true；太小或不能用 Worker 回傳 false（呼叫的人照舊當場算） */
  function start(l,base,mask,box){const live=l.bmp;let q;l.bmp=base;try{q=patchPrep(l,mask,box);}finally{l.bmp=live;}
    let n=0;for(let i=0;i<q.hole.length;i++)n+=q.hole[i];if(n<1500||!worker())return false;
    job={no:++no,l,base,live,mask,q};l.__live=true;const d=q.data.slice(),h=q.hole.slice();wk.postMessage({no,d,W:q.sw,H:q.sh,hole:h},[d.buffer,h.buffer]);return true;}
  addEventListener('pointerdown',e=>{if(job&&e.button!==1&&!spaceDown&&!(e.target===view&&S.tool==='hand'))flush();},true);
  addEventListener('keydown',e=>{if(job&&!['Control','Shift','Alt','Meta',' '].includes(e.key))flush();},true);
  for(const k of ['paste','cut','copy','drop','pagehide'])addEventListener(k,()=>flush(),true);
  const _c=commit;commit=function(){flush();return _c.apply(this,arguments);};
  const _r=restore;restore=function(){flush();return _r.apply(this,arguments);};
  const _run=runCmd;runCmd=function(){flush();return _run.apply(this,arguments);};
  const _s=scheduleSave;scheduleSave=function(){if(job){setTimeout(()=>scheduleSave(),800);return;}return _s.apply(this,arguments);};
  return{start,flush,get busy(){return!!job;}};})();
/* v123 內容感知移動（像 Photoshop 的內容感知移動工具，不是 AI）：先圈起來，按「內容感知移動」，在畫面上把東西拖到新位置。
   放開時：原本的地方用 v108 的紋理拼貼補起來（repairSel），東西貼到新位置，邊緣羽化讓它融進新背景。只改目前這個圖片圖層。 */
var drawCmv=null;
(function(){
  function cmvApply(l,dx,dy){if(!l||l.type!=='image')throw new Error('請先點選一個圖片圖層（文字、形狀要先點陣化）');if(!S.selA)throw new Error('請先用框選、套索或選取主體圈出要移動的東西');
    const m=selSoftIn(l),w=l.bmp.width,h=l.bmp.height,c0=docToBmp(l,{x:0,y:0}),c1=docToBmp(l,{x:dx,y:dy}),bx=c1.x-c0.x,by=c1.y-c0.y;
    const md=m.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y+=2)for(let x=0;x<w;x+=2)if(md[(y*w+x)*4+3]>20){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
    if(x1<0)throw new Error('選取範圍不在這個圖層上');const fr=Math.max(1.2,Math.min(x1-x0,y1-y0)*.012);
    /* 要搬的那塊：原圖×（稍微內縮再羽化的遮罩），邊緣才不會帶到太多原本的背景 */
    const fm=mk(w,h),fc=fm.getContext('2d');fc.filter=`blur(${fr}px)`;fc.drawImage(m,0,0);fc.filter='none';
    const patch=cloneCv(l.bmp),pc=patch.getContext('2d');pc.globalCompositeOperation='destination-in';pc.drawImage(fm,0,0);
    /* 原本的位置補起來：洞稍微放大一點，邊緣的殘影一起補掉 */
    const hole=mk(w,h),hc=hole.getContext('2d');hc.filter=`blur(${fr}px)`;hc.drawImage(m,0,0);hc.drawImage(m,0,0);hc.filter='none';
    repairSel(l,hole);
    const out=cloneCv(l.bmp);out.getContext('2d').drawImage(patch,Math.round(bx),Math.round(by));l.bmp=out;
    S.selA=null;return{dx:bx,dy:by};}
  window.cmvApply=cmvApply;
  function start(){const l=sel();if(!l||l.type!=='image')return toast('請先點選一個圖片圖層');if(!S.selA)return toast('先圈起來要移動的東西（框選、套索、選取主體都可以）');
    const W=S.doc.w,H=S.doc.h,full=mk(W,H);renderDoc(full,1,false);const sm=selToCv(),c=full.getContext('2d');c.globalCompositeOperation='destination-in';c.drawImage(sm,0,0);
    S.cmv={l,img:full,dx:0,dy:0};toast('在畫面上把圈起來的東西拖到新的位置（Esc 取消）');dirty();}
  drawCmv=function(c){const M=S.cmv;if(!M)return;const a=toScr({x:M.dx,y:M.dy});c.save();c.globalAlpha=.85;c.imageSmoothingEnabled=true;c.drawImage(M.img,a.x,a.y,S.doc.w*S.zoom,S.doc.h*S.zoom);c.restore();
    c.save();c.setLineDash([6,4]);c.strokeStyle='#31a8ff';c.lineWidth=1.5;c.translate(a.x,a.y);c.scale(S.zoom,S.zoom);c.lineWidth=1.5/S.zoom;if(S.selA&&S.selA.kind!=='mask'){c.stroke(selPath());}c.restore();};
  let dg=null;
  view.addEventListener('pointerdown',e=>{if(!S.cmv||e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();const r=view.getBoundingClientRect();dg={x:e.clientX,y:e.clientY,dx:S.cmv.dx,dy:S.cmv.dy};view.setPointerCapture(e.pointerId);},true);
  view.addEventListener('pointermove',e=>{if(!S.cmv||!dg)return;e.stopImmediatePropagation();S.cmv.dx=dg.dx+(e.clientX-dg.x)/S.zoom;S.cmv.dy=dg.dy+(e.clientY-dg.y)/S.zoom;if(e.shiftKey){if(Math.abs(S.cmv.dx)>Math.abs(S.cmv.dy))S.cmv.dy=0;else S.cmv.dx=0;}dirty();},true);
  view.addEventListener('pointerup',e=>{if(!S.cmv||!dg)return;e.stopImmediatePropagation();dg=null;const M=S.cmv;if(Math.hypot(M.dx,M.dy)*S.zoom<3)return;
    toast('正在補原本的位置…');setTimeout(()=>{try{cmvApply(M.l,M.dx,M.dy);S.cmv=null;S._lbl='內容感知移動';commit();buildProps();toast('已移動，原本的位置用附近的紋理補上（不是 AI，花紋複雜的地方可能要再修）');}catch(er){S.cmv=null;dirty();toast(er.message);}},30);},true);
  addEventListener('keydown',e=>{if(S.cmv&&e.key==='Escape'){S.cmv=null;dg=null;dirty();toast('已取消內容感知移動');e.stopImmediatePropagation();}},true);
  reg('image.contentMove','內容感知移動：把選取範圍裡的東西搬到新位置，原本的地方自動補（不是 AI）','dx, dy（往右、往下移幾個畫布像素）, layer',a=>cmvApply(cmdLayer(a),+a.dx||0,+a.dy||0));
  const _st=selTools;selTools=function(P){const v=_st.apply(this,arguments);const b=P.querySelector('.btns');if(b&&S.selA)b.append(uiBtn('內容感知移動',start,'把圈起來的東西拖到別的位置，原本的地方自動補（不是 AI）'));return v;};
})();

/* v127 操控彎曲（像 Photoshop 的操控變形，做法自己寫）：在圖層上點釘子，拖釘子時用「最小平方剛性變形」（MLS rigid，Schaefer 2006）算每個網格點的新位置：
   離被拖的釘子近的跟著走、靠近其他釘子的不動，中間平滑彎過去，而且局部只轉不拉伸（看起來像真的彎）。預覽＝網格三角形貼圖，套用＝每個像素反算（雙線性）。 */
var PUP_N=22;
function bmpToDoc(l,u,v){let q={x:(u/l.bmp.width-.5)*l.w,y:(v/l.bmp.height-.5)*l.h};if(l.flipX)q.x=-q.x;if(l.flipY)q.y=-q.y;q=rot(q,l.rot);return{x:l.x+q.x,y:l.y+q.y};}
function mlsRigid(P,Q,x,y,al){/* P 原本、Q 現在（{x,y}），回傳 (x,y) 的新位置 */
  const n=P.length;if(!n)return{x,y};let sw=0,px=0,py=0,qx=0,qy=0;const w=new Float64Array(n);
  for(let i=0;i<n;i++){const d2=(P[i].x-x)**2+(P[i].y-y)**2;if(d2<1e-9)return{x:Q[i].x,y:Q[i].y};w[i]=1/Math.pow(d2,al);sw+=w[i];px+=w[i]*P[i].x;py+=w[i]*P[i].y;qx+=w[i]*Q[i].x;qy+=w[i]*Q[i].y;}
  px/=sw;py/=sw;qx/=sw;qy/=sw;if(n===1)return{x:x-px+qx,y:y-py+qy};
  let a=0,b=0;for(let i=0;i<n;i++){const ax=P[i].x-px,ay=P[i].y-py,bx=Q[i].x-qx,by=Q[i].y-qy;a+=w[i]*(ax*bx+ay*by);b+=w[i]*(ax*by-ay*bx);}
  const m=Math.hypot(a,b);if(m<1e-12)return{x:x-px+qx,y:y-py+qy};const c=a/m,s2=b/m,vx=x-px,vy=y-py;return{x:c*vx-s2*vy+qx,y:s2*vx+c*vy+qy};}
function pupGrid(l,N){const W=l.bmp.width,H=l.bmp.height,nx=Math.max(2,Math.round(N*Math.min(1,W/H)*(W>=H?1:1))),ny=Math.max(2,Math.round(N*Math.min(1,H/W)));
  const gx=W>=H?N:Math.max(2,Math.round(N*W/H)),gy=H>=W?N:Math.max(2,Math.round(N*H/W));return{gx,gy,W,H};}
function pupDeform(l,pins,N){/* 回傳網格：每點原本的 bmp 座標 (u,v) 與變形後的畫布座標 */
  const g=pupGrid(l,N),P=pins.map(p=>p.o),Q=pins.map(p=>p.p),al=(S.pup&&S.pup.al)||1,pts=[];
  for(let j=0;j<=g.gy;j++)for(let i=0;i<=g.gx;i++){const u=i/g.gx*g.W,v=j/g.gy*g.H,d=bmpToDoc(l,u,v);pts.push({u,v,...mlsRigid(P,Q,d.x,d.y,al)});}
  return{...g,pts};}
function pupStart(){const l=sel();if(!boxy(l))return toast('先選一個圖片、文字或形狀圖層');if(l.locked)return toast('這層鎖住了');
  if(S.warp)warpCancel();if(l.type!=='image'){const n=layerToImage(l);S.layers[idxOf(l)]=n;cache.delete(n.id);toast('文字／形狀已轉成圖片才能操控彎曲（Ctrl+Z 可還原）');}
  const L=sel();const src=(L.mask&&L.mask.width===L.bmp.width)?source(L).cv:L.bmp;
  const k=Math.min(1,1600/Math.max(src.width,src.height)),pv=mk(Math.max(1,Math.round(src.width*k)),Math.max(1,Math.round(src.height*k)));pv.getContext('2d').drawImage(src,0,0,pv.width,pv.height);
  S.pup={id:L.id,pins:[],vis:L.visible,pv,src,al:1,mesh:true,sel:-1};L.visible=false;setTool('move');dirty();
  if(!$('#pupBar')){const b=el('div','');b.id='pupBar';b.style.cssText='position:fixed;left:50%;top:120px;transform:translateX(-50%);z-index:55;background:var(--panel2,#26272c);border:1px solid var(--line,#333);border-radius:12px;padding:6px 10px;display:flex;gap:8px;align-items:center;color:var(--tx,#eee);font-size:13px;box-shadow:0 6px 24px #0006;flex-wrap:wrap;max-width:92vw';
    const t=el('span','');t.id='pupTxt';const ck=el('label','');ck.style.cssText='display:flex;gap:4px;align-items:center';const cb=el('input');cb.type='checkbox';cb.id='pupMesh';cb.checked=true;cb.onchange=()=>{if(S.pup)S.pup.mesh=cb.checked;cb.blur();dirtyView=true;};ck.append(cb,'顯示網格');
    const rg=el('select','');rg.id='pupRig';[['1','一般'],['0.75','柔軟（影響比較遠）'],['1.5','硬（只動釘子附近）']].forEach(([v,t2])=>{const o=el('option','',t2);o.value=v;rg.append(o);});rg.onchange=()=>{if(S.pup)S.pup.al=+rg.value;rg.blur();dirtyView=true;};
    const clr=el('button','','清掉釘子');clr.onclick=()=>{if(S.pup){S.pup.pins=[];S.pup.sel=-1;pupTip();dirtyView=true;}};
    const ok=el('button','pri','套用 Enter');ok.onclick=()=>pupApply();const no=el('button','','取消 Esc');no.onclick=()=>pupCancel();b.append(t,ck,rg,clr,ok,no);document.body.append(b);}
  $('#pupBar').style.display='flex';$('#pupMesh').checked=true;$('#pupRig').value='1';pupTip();dirtyView=true;}
function pupTip(){if($('#pupTxt'))$('#pupTxt').textContent=!S.pup||!S.pup.pins.length?'在圖上點一下放釘子（關節、要固定的地方）':S.pup.pins.length<2?'再多放幾個釘子固定不想動的地方，然後拖釘子':'拖釘子彎曲；Alt 點釘子＝拿掉';}
function pupEnd(){const w=S.pup;if(!w)return null;S.pup=null;const l=S.layers.find(x=>x.id===w.id);if(l)l.visible=w.vis;if($('#pupBar'))$('#pupBar').style.display='none';dirty();return{w,l};}
function pupCancel(){const r=pupEnd();if(r){restore(hi);if(S.layers.some(x=>x.id===r.w.id)){S.sel=r.w.id;buildLayers();buildProps();dirtyView=true;}}}
function pupApply(){const r=pupEnd();if(!r||!r.l)return;const{w,l}=r;if(!w.pins.some(p=>Math.hypot(p.p.x-p.o.x,p.p.y-p.o.y)>.01)){restore(hi);return;}
  S.pup={al:w.al};const out=pupBitmap(l,w.pins,w.src);S.pup=null;l.bmp=out;S._lbl='操控彎曲';commit();buildProps();}
function pupBitmap(l,pins,src){src=src||((l.mask&&l.mask.width===l.bmp.width)?source(l).cv:l.bmp);const SW=src.width,SH=src.height,res=Math.max(SW/l.w,SH/l.h);
  const N=clamp(Math.round(Math.max(SW,SH)/50),24,90),g=pupDeform(l,pins,N);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;g.pts.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});
  const W=Math.max(1,Math.min(8000,Math.round((x1-x0)*res))),H=Math.max(1,Math.min(8000,Math.round((y1-y0)*res))),kx=W/(x1-x0),ky=H/(y1-y0);
  const sd=src.getContext('2d').getImageData(0,0,SW,SH).data,out=mk(W,H),oc=out.getContext('2d'),id=oc.createImageData(W,H),d=id.data,su=SW/g.W,sv=SH/g.H,cols=g.gx+1;
  const tri=(A,B,C)=>{const ax=(A.x-x0)*kx,ay=(A.y-y0)*ky,bx=(B.x-x0)*kx,by=(B.y-y0)*ky,cx=(C.x-x0)*kx,cy=(C.y-y0)*ky,den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(den)<1e-9)return;
    const xa=Math.max(0,Math.floor(Math.min(ax,bx,cx))),xb=Math.min(W-1,Math.ceil(Math.max(ax,bx,cx))),ya=Math.max(0,Math.floor(Math.min(ay,by,cy))),yb=Math.min(H-1,Math.ceil(Math.max(ay,by,cy))),e=-1e-4;
    for(let y=ya;y<=yb;y++){const Y=y+.5;for(let x=xa;x<=xb;x++){const X=x+.5,l1=((by-cy)*(X-cx)+(cx-bx)*(Y-cy))/den,l2=((cy-ay)*(X-cx)+(ax-cx)*(Y-cy))/den,l3=1-l1-l2;if(l1<e||l2<e||l3<e)continue;
      const o=(y*W+x)*4;if(d[o+3])continue;const fx=(l1*A.u+l2*B.u+l3*C.u)*su-.5,fy=(l1*A.v+l2*B.v+l3*C.v)*sv-.5,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy;
      const x0i=clamp(ix,0,SW-1),x1i=clamp(ix+1,0,SW-1),y0i=clamp(iy,0,SH-1),y1i=clamp(iy+1,0,SH-1),p00=(y0i*SW+x0i)*4,p10=(y0i*SW+x1i)*4,p01=(y1i*SW+x0i)*4,p11=(y1i*SW+x1i)*4,w00=(1-tx)*(1-ty),w10=tx*(1-ty),w01=(1-tx)*ty,w11=tx*ty;
      const al=sd[p00+3]*w00+sd[p10+3]*w10+sd[p01+3]*w01+sd[p11+3]*w11;if(al<.5){d[o+3]=0;continue;}
      for(let ch=0;ch<3;ch++)d[o+ch]=(sd[p00+ch]*sd[p00+3]*w00+sd[p10+ch]*sd[p10+3]*w10+sd[p01+ch]*sd[p01+3]*w01+sd[p11+ch]*sd[p11+3]*w11)/al;d[o+3]=Math.max(1,al);}}};
  for(let j=0;j<g.gy;j++)for(let i=0;i<g.gx;i++){const a=g.pts[j*cols+i],b=g.pts[j*cols+i+1],c=g.pts[(j+1)*cols+i+1],e2=g.pts[(j+1)*cols+i];tri(a,b,c);tri(a,c,e2);}
  oc.putImageData(id,0,0);l.mask=null;l.x=(x0+x1)/2;l.y=(y0+y1)/2;l.w=x1-x0;l.h=y1-y0;l.rot=0;l.flipX=false;l.flipY=false;return out;}
function drawPup(c){const w=S.pup;if(!w||!w.pv)return;const l=S.layers.find(x=>x.id===w.id);if(!l)return;const s0=w.pv,SW=s0.width,SH=s0.height,g=pupDeform(l,w.pins,PUP_N),cols=g.gx+1,ku=SW/g.W,kv=SH/g.H;
  const sp=g.pts.map(p=>({...toScr(p),u:p.u*ku,v:p.v*kv}));c.save();c.globalAlpha=l.opacity;
  const tri=(a,b,d2)=>{const den=(b.u-a.u)*(d2.v-a.v)-(d2.u-a.u)*(b.v-a.v);if(!den)return;
    const m11=((b.x-a.x)*(d2.v-a.v)-(d2.x-a.x)*(b.v-a.v))/den,m12=((d2.x-a.x)*(b.u-a.u)-(b.x-a.x)*(d2.u-a.u))/den,m21=((b.y-a.y)*(d2.v-a.v)-(d2.y-a.y)*(b.v-a.v))/den,m22=((d2.y-a.y)*(b.u-a.u)-(b.y-a.y)*(d2.u-a.u))/den;
    c.save();c.beginPath();const cx=(a.x+b.x+d2.x)/3,cy=(a.y+b.y+d2.y)/3,ex=p=>{const dl=Math.hypot(p.x-cx,p.y-cy)||1;return[p.x+(p.x-cx)/dl*.8,p.y+(p.y-cy)/dl*.8];};
    c.moveTo(...ex(a));c.lineTo(...ex(b));c.lineTo(...ex(d2));c.closePath();c.clip();c.transform(m11,m21,m12,m22,a.x-m11*a.u-m12*a.v,a.y-m21*a.u-m22*a.v);c.drawImage(s0,0,0);c.restore();};
  for(let j=0;j<g.gy;j++)for(let i=0;i<g.gx;i++){const a=sp[j*cols+i],b=sp[j*cols+i+1],cc=sp[(j+1)*cols+i+1],e=sp[(j+1)*cols+i];tri(a,b,cc);tri(a,cc,e);}
  c.restore();
  if(w.mesh){c.strokeStyle='#4da3ff55';c.lineWidth=1;c.beginPath();for(let j=0;j<=g.gy;j++)for(let i=0;i<=g.gx;i++){const p=sp[j*cols+i];if(i<g.gx){const q=sp[j*cols+i+1];c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);}if(j<g.gy){const q=sp[(j+1)*cols+i];c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);}}c.stroke();}
  w.pins.forEach((p,i)=>{const q=toScr(p.p);c.beginPath();c.arc(q.x,q.y,6,0,7);c.fillStyle=i===w.sel?'#ffd400':'#fff';c.fill();c.lineWidth=2;c.strokeStyle='#111';c.stroke();c.beginPath();c.arc(q.x,q.y,2,0,7);c.fillStyle='#111';c.fill();});}
function pupInside(l,p){const b=docToBmp(l,p);if(b.x<0||b.y<0||b.x>=l.bmp.width||b.y>=l.bmp.height)return false;const s=S.pup&&S.pup.src;if(!s)return true;
  try{return s.getContext('2d').getImageData(Math.floor(b.x*s.width/l.bmp.width),Math.floor(b.y*s.height/l.bmp.height),1,1).data[3]>8;}catch(e){return true;}}
(function(){let pd=null;
  view.addEventListener('pointerdown',e=>{if(!S.pup||e.button)return;e.preventDefault();e.stopImmediatePropagation();const w=S.pup,l=S.layers.find(x=>x.id===w.id);if(!l)return;
    const r=view.getBoundingClientRect(),m={x:e.clientX-r.left,y:e.clientY-r.top};let k=-1,best=11;w.pins.forEach((p,i)=>{const q=toScr(p.p),dd=Math.hypot(q.x-m.x,q.y-m.y);if(dd<best){best=dd;k=i;}});
    if(k>=0&&e.altKey){/* 拿掉釘子：其他釘子保持現在的位置，原本位置換成「拿掉後」的變形反推太複雜，所以直接拿掉（形狀會依剩下的釘子重算） */w.pins.splice(k,1);w.sel=-1;pupTip();dirtyView=true;return;}
    const p=toDoc(e);if(k<0){/* 新釘子：在目前變形後的畫面上點，要換回原本的位置（用反向的剛性變形近似，再修正幾次） */
      let o={...p};if(w.pins.length){const P=w.pins.map(q=>q.p),Q=w.pins.map(q=>q.o);o=mlsRigid(P,Q,p.x,p.y,w.al);for(let it=0;it<6;it++){const f=mlsRigid(w.pins.map(q=>q.o),w.pins.map(q=>q.p),o.x,o.y,w.al);o={x:o.x+(p.x-f.x),y:o.y+(p.y-f.y)};}}
      if(!pupInside(l,o)){toast('釘子要放在圖片上');return;}w.pins.push({o,p:{...p}});k=w.pins.length-1;pupTip();}
    w.sel=k;pd={k,p0:p,orig:{...w.pins[k].p}};try{view.setPointerCapture(e.pointerId);}catch(er){}dirtyView=true;},true);
  view.addEventListener('pointermove',e=>{if(!pd||!S.pup)return;e.stopImmediatePropagation();const p=toDoc(e);S.pup.pins[pd.k].p={x:pd.orig.x+p.x-pd.p0.x,y:pd.orig.y+p.y-pd.p0.y};dirtyView=true;},true);
  view.addEventListener('pointerup',e=>{if(!pd)return;e.stopImmediatePropagation();pd=null;dirtyView=true;},true);
  window.addEventListener('keydown',e=>{if(!S.pup)return;if(e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();pupApply();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();pupCancel();}
    else if((e.key==='Delete'||e.key==='Backspace')&&S.pup.sel>=0){e.preventDefault();e.stopImmediatePropagation();S.pup.pins.splice(S.pup.sel,1);S.pup.sel=-1;pupTip();dirtyView=true;}},true);
  const c0=commit;commit=function(){if(S.pup&&!S._pupOk)pupEnd();return c0.apply(this,arguments);};
  reg('layer.puppet','操控彎曲：放釘子，把某些釘子移到新位置，其他釘子固定（畫布像素）','layer, pins:[{x,y,tx,ty}]（x,y 原本位置；tx,ty 新位置，省略＝固定不動）, rigidity（"soft"／"normal"／"hard"）',a=>{
    const l0=cmdLayer(a);if(!l0)throw new Error('找不到圖層');S.sel=l0.id;if(!Array.isArray(a.pins)||!a.pins.length)throw new Error('要給 pins');
    if(l0.type!=='image'){const n=layerToImage(l0);S.layers[idxOf(l0)]=n;cache.delete(n.id);}const l=sel();
    const pins=a.pins.map(q=>({o:{x:+q.x,y:+q.y},p:{x:q.tx!=null?+q.tx:+q.x,y:q.ty!=null?+q.ty:+q.y}}));
    S.pup={al:{soft:.75,hard:1.5}[a.rigidity]||1};try{l.bmp=pupBitmap(l,pins);}finally{S.pup=null;}cache.delete(l.id);S._lbl='操控彎曲';});
  reg('layer.puppetStart','開始操控彎曲（在畫面上放釘子、拖曳）','',()=>{setTimeout(pupStart,0);});
})();

/* v132 選取天空（shared/subject.js 的 rabySubject.sky）：從上緣平滑的天空往下長，補上樹枝、鐵塔縫隙看出去的天空。不是 AI。 */
function selectSky(o){o=o||{};const full=mk(S.doc.w,S.doc.h);renderDoc(full,1);const r=rabySubject.sky(full);let cv=r.cv;
  if(o.invert){const c=mk(S.doc.w,S.doc.h),x=c.getContext('2d');x.fillRect(0,0,c.width,c.height);x.globalCompositeOperation='destination-out';x.drawImage(cv,0,0);cv=c;}
  if(o.add&&S.selA){const c=selToCv();c.getContext('2d').drawImage(cv,0,0);cv=c;}
  return setMaskSel(cv,o.invert?'已選取天空以外的地方（地面、建築、人）':'已選取天空（照顏色判斷，不是 AI）。換天空：貼上天空照片當新圖層，按「＋遮罩」就只露出天空');}
reg('select.sky','自動選取天空（從畫面上面平滑的天空往下找，樹枝縫隙也會選到；不是 AI，雲紋很多或天空被擋住大半時會不準）','invert（true＝選天空以外）, add（true＝加到目前選取）',a=>{selectSky(a);});
(function(){const orig=selTools;selTools=function(P){orig(P);const b=P.querySelector('.btns');if(!b)return;const x=uiBtn('選取天空',()=>{toast('正在找天空…');setTimeout(()=>{try{selectSky();}catch(e){toast(e.message);}},30);},'自動選出天空（換天空、只調天空用）。照顏色判斷，不是 AI');const f=[...b.children].find(e=>e.textContent==='選取主體');if(f)f.after(x);else b.prepend(x);};})();

/* v135 換天空：自動選天空（rabySubject.sky）→ 天空放成新圖層（遮罩＝天空範圍），再加一層「前景配色」相片濾鏡（只作用在天空以外），
   讓地面、人物帶一點新天空的顏色，看起來像同一個光線。內建天空全部是程式畫的（漸層＋柔和的雲，固定亂數），也可以用自己的天空照片。 */
var SKIES=[['藍天白雲',['#2f6cc9','#6fa4e3','#b9d7f3'],'#ffffff',.85],['晴朗漸層',['#2a62bd','#5c95db','#cfe3f6'],null,0],['夕陽',['#33366e','#c9667a','#f39a55','#ffd492'],'#ffc7a8',.55],
  ['黃昏紫',['#1d1640','#6a3f8f','#d0708a','#f5b183'],'#f2b3c6',.4],['陰天柔光',['#9ea8b3','#c6ccd3','#e3e6e9'],'#f4f5f6',.7],['清晨粉藍',['#7fa6d9','#c2c9e8','#f3d3d6'],'#ffffff',.5]];
function skyCanvas(name,w,h){const sp=SKIES.find(s=>s[0]===name)||SKIES[0],c=mk(w,h),x=c.getContext('2d'),g=x.createLinearGradient(0,0,0,h);sp[1].forEach((col,i)=>g.addColorStop(i/(sp[1].length-1),col));x.fillStyle=g;x.fillRect(0,0,w,h);
  if(sp[2]){const s=4,cw=Math.max(8,Math.round(w/s)),ch=Math.max(8,Math.round(h/s)),cl=mk(cw,ch),cx=cl.getContext('2d');let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let i=0;i<70;i++){const px=rnd()*cw,py=Math.pow(rnd(),1.4)*ch*.85,rx=(.04+rnd()*.12)*cw,ry=rx*(.25+rnd()*.25);const rg=cx.createRadialGradient(px,py,0,px,py,rx);rg.addColorStop(0,sp[2]);rg.addColorStop(1,'rgba(255,255,255,0)');
      cx.globalAlpha=.25+rnd()*.5;cx.fillStyle=rg;cx.save();cx.translate(px,py);cx.scale(1,ry/rx);cx.translate(-px,-py);cx.beginPath();cx.arc(px,py,rx,0,7);cx.fill();cx.restore();}
    x.globalAlpha=sp[3];x.filter=`blur(${Math.max(1,w/400)}px)`;x.imageSmoothingQuality='high';x.drawImage(cl,0,0,w,h);x.filter='none';x.globalAlpha=1;}
  return c;}
async function replaceSky(o){o=o||{};const W=S.doc.w,H=S.doc.h,full=mk(W,H);renderDoc(full,1);const r=rabySubject.sky(full);
  const md=r.cv.getContext('2d').getImageData(0,0,W,H).data;let yb=0;for(let y=H-1;y>=0&&!yb;y--)for(let x=0;x<W;x+=4)if(md[(y*W+x)*4+3]>128){yb=y;break;}yb=Math.max(yb,H*.2);
  const rh=Math.min(H,Math.round(yb*1.12+H*.03));let src;
  if(o.image){src=o.image;}else if(o.url){const im=new Image();im.crossOrigin='anonymous';im.src=o.url;await im.decode();src=im;}else if(o.file){const u=URL.createObjectURL(o.file);const im=new Image();im.src=u;await im.decode();URL.revokeObjectURL(u);src=im;}
  else{if(o.sky&&!SKIES.some(s=>s[0]===o.sky))throw new Error('沒有這個天空，可用：'+SKIES.map(s=>s[0]).join('、')+'，或給 url／file');src=skyCanvas(o.sky||SKIES[0][0],W,rh);}
  const bmp=mk(W,H),bx=bmp.getContext('2d'),sw=src.naturalWidth||src.width,sh=src.naturalHeight||src.height,k=Math.max(W/sw,rh/sh)*(o.scale?o.scale/100:1);bx.imageSmoothingQuality='high';
  bx.drawImage(src,(W-sw*k)/2,rh-sh*k+(o.shift||0)/100*H,sw*k,sh*k);
  /* 天空底下沒畫到的部分（照片不夠高）用最下面一列延伸 */const by=Math.round(rh+(o.shift||0)/100*H);if(by<H){bx.drawImage(bmp,0,Math.max(0,by-2),W,2,0,by-2,W,H-by+2);}
  const top=S.layers.filter(l=>!l.parent).pop();if(top)S.sel=top.id;
  const sl=newLayer('image',{bmp,w:W,h:H,name:'天空（換）'});sl.mask=r.cv;addLayer(sl);
  /* 前景配色：取新天空靠近地平線那一帶的平均色 */
  const hz=mk(1,1),hc=hz.getContext('2d');hc.drawImage(bmp,0,Math.max(0,yb-H*.15),W,Math.max(2,H*.15),0,0,1,1);const a=hc.getImageData(0,0,1,1).data,col='#'+[a[0],a[1],a[2]].map(v=>v.toString(16).padStart(2,'0')).join('');
  const hm=o.harmonize==null?40:clamp(+o.harmonize,0,100);let al=null;
  if(hm>0){al=addAdjust('pf',{col,den:Math.round(hm*.35),pl:true},'前景配色（換天空）');const inv=mk(W,H),ic=inv.getContext('2d');ic.fillStyle='#fff';ic.fillRect(0,0,W,H);ic.globalCompositeOperation='destination-out';ic.drawImage(r.cv,0,0);al.amask=inv;}
  S.selA=null;S.sel=sl.id;S._lbl='換天空';return{sky:o.sky||(src instanceof HTMLCanvasElement?SKIES[0][0]:'照片'),share:+(r.share||0).toFixed(2),harmonize:hm,tint:col};}
reg('image.replaceSky','換天空：自動找出天空，換成新的天空（新圖層＋遮罩），再讓前景帶一點天空的顏色（不是 AI，照顏色找天空）','sky（'+SKIES.map(s=>s[0]).join('、')+'）或 url（天空照片網址）, harmonize（前景配色 0-100，預設 40）, scale（天空放大 %）, shift（天空上下移，畫面高 %）',a=>replaceSky(a).then(r=>{commit();buildProps();return r;}));
function replaceSkyUI(){const items=[...SKIES.map(s=>[s[0],s[0],'程式畫的天空，可放心商用']),['__file','用自己的天空照片…','選一張天空照片（JPG／PNG）']];
  rabyChoose('換天空',items,{hint:'會自動找出天空，換成新天空（新圖層，可以再移動、調透明度），前景加一點新天空的顏色。照顏色判斷，不是 AI：天空被擋住大半或雲紋很多時可能不準。'}).then(v=>{if(!v)return;
    const go=a=>{toast('正在換天空…');setTimeout(async()=>{try{const r=await replaceSky(a);commit();buildProps();toast('已換成「'+r.sky+'」。天空在「天空（換）」圖層，可拖曳移動；「前景配色」調整圖層控制顏色融合');}catch(e){toast(e.message);}},30);};
    if(v==='__file'){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=()=>{if(i.files[0])go({file:i.files[0]});};i.click();}else go({sky:v});});}
(function(){const orig=selTools;selTools=function(P){orig(P);const b=P.querySelector('.btns');if(!b)return;const x=uiBtn('換天空…',replaceSkyUI,'自動選出天空換成新的（內建 6 種程式畫的天空，或用自己的照片）');const f=[...b.children].find(e=>e.textContent==='選取天空');if(f)f.after(x);else b.append(x);};})();

/* v139：調整邊緣（像 Photoshop「選取並遮住」的「調整邊緣」）：頭髮、毛邊這種一刀切不準的地方，用「附近確定是主體的顏色 F」和「附近確定是背景的顏色 B」
   推算每個像素有幾成是主體：α＝(像素−B)·(F−B)／|F−B|²（顏色差太小時退回原本的選取）。只在邊緣帶（原選取邊緣往內外「半徑」像素）和用筆刷刷過的地方算。
   F／B 在縮小圖（長邊 800）上用「只平均確定區域」的方塊模糊估計（找不到就放大範圍），整張解析度每點雙線性取。
   之後可調對比、移動邊緣、羽化；「淨化顏色」把邊緣的背景色換成附近的主體色（輸出成新圖層）。不是 AI 去背。 */
function reBox(src,w,h,ch,r){r=Math.max(1,Math.round(r));const tmp=new Float32Array(src.length),out=new Float32Array(src.length);
  for(let y=0;y<h;y++){const o=y*w;for(let c=0;c<ch;c++){let s=0,n=0;for(let x=0;x<=Math.min(r,w-1);x++){s+=src[(o+x)*ch+c];n++;}
    for(let x=0;x<w;x++){tmp[(o+x)*ch+c]=s/n;const a=x+r+1,b=x-r;if(a<w){s+=src[(o+a)*ch+c];n++;}if(b>=0){s-=src[(o+b)*ch+c];n--;}}}}
  const L=w*ch,S=new Float64Array(L);let n=0;for(let y=0;y<=Math.min(r,h-1);y++,n++)for(let i=0,o=y*L;i<L;i++)S[i]+=tmp[o+i];/* 直的那一趟也一列一列走，大圖快很多 */
  for(let y=0;y<h;y++){const o=y*L,a=(y+r+1)*L,b=(y-r)*L;for(let i=0;i<L;i++)out[o+i]=S[i]/n;if(y+r+1<h){for(let i=0;i<L;i++)S[i]+=tmp[a+i];n++;}if(y>=r){for(let i=0;i<L;i++)S[i]-=tmp[b+i];n--;}}
  return out;}
function reEstimate(Il,Ml,Bl,w,h,want,R,ring,need){/* need＝之後真的會用到的點，這些都有值就停（遠離邊緣的地方不用一直放大範圍找） *//* 確定區域的平均色：want＝'f'|'b'。只取靠近邊緣那一圈（ring）的樣本，才不會把臉中間的膚色平均進頭髮。回傳 Float32 RGB（w*h*3） */
  const n=w*h,wt=new Float32Array(n),num=new Float32Array(n*3);
  for(let p=0;p<n;p++){const m=Ml[p],ok=!Bl[p]&&(!ring||ring[p])&&(want==='f'?m>=235:m<=20);if(ok){wt[p]=1;num[p*3]=Il[p*4];num[p*3+1]=Il[p*4+1];num[p*3+2]=Il[p*4+2];}}
  const out=new Float32Array(n*3),done=new Uint8Array(n);let left=0;for(let p=0;p<n;p++)if(!need||need[p])left++;
  for(let it=0;it<6&&left;it++,R*=2){const a=reBox(reBox(num,w,h,3,R),w,h,3,R),b=reBox(reBox(wt,w,h,1,R),w,h,1,R);
    for(let p=0;p<n;p++)if(!done[p]&&b[p]>1e-4){out[p*3]=a[p*3]/b[p];out[p*3+1]=a[p*3+1]/b[p];out[p*3+2]=a[p*3+2]/b[p];done[p]=1;if(!need||need[p])left--;}
    if(R>Math.max(w,h))break;}
  if(left&&ring){const o2=reEstimate(Il,Ml,Bl,w,h,want,R/64,null,need);for(let p=0;p<n;p++)if(!done[p]){out[p*3]=o2[p*3];out[p*3+1]=o2[p*3+1];out[p*3+2]=o2[p*3+2];}return out;}
  if(left){const g=want==='f'?[255,255,255]:[0,0,0];for(let p=0;p<n;p++)if(!done[p]){out[p*3]=g[0];out[p*3+1]=g[1];out[p*3+2]=g[2];}}
  return out;}
function reAlpha(ir,ig,ib,f0,f1,f2,b0,b1,b2,m){const dr=f0-b0,dg=f1-b1,db=f2-b2,dd=dr*dr+dg*dg+db*db;let t=((ir-b0)*dr+(ig-b1)*dg+(ib-b2)*db)/(dd||1);t=t<0?0:t>1?1:t;
  /* 不是 F 和 B 混出來的顏色（例如臉上的膚色）＝殘差大，就不相信這個推算 */const er=ir-b0-t*dr,eg=ig-b1-t*dg,eb=ib-b2-t*db,res=er*er+eg*eg+eb*eb;const c=dd/(dd+900)*dd/(dd+res*8+1);let am=t*c+m*(1-c);
  /* 原本選到的地方，顏色跟背景差很多就留著 */if(m>.5){const dB=Math.sqrt((ir-b0)*(ir-b0)+(ig-b1)*(ig-b1)+(ib-b2)*(ib-b2)),k2=Math.min(1,Math.max(0,(dB-25)/60)),keep=m*k2*k2*(3-2*k2);if(keep>am)am=keep;}
  return am;}
function edgeRefine(I,M,W,H,o){o=o||{};const s=Math.min(1,800/Math.max(W,H)),w=Math.max(4,Math.round(W*s)),h=Math.max(4,Math.round(H*s)),n=w*h,sx=W/w,sy=H/h;
  const r=Math.max(1,+o.radius||12),rl=Math.max(1,r/sx);
  /* 縮小圖（區塊平均） */const Il=new Float32Array(n*4),Ml=new Float32Array(n),Brl=new Uint8Array(n),cnt=new Float32Array(n);
  for(let y=0;y<H;y++){const ly=Math.min(h-1,Math.floor(y/sy));for(let x=0;x<W;x++){const lx=Math.min(w-1,Math.floor(x/sx)),q=ly*w+lx,p=y*W+x;cnt[q]++;Il[q*4]+=I[p*4];Il[q*4+1]+=I[p*4+1];Il[q*4+2]+=I[p*4+2];Ml[q]+=M[p];if(o.brush&&o.brush[p])Brl[q]=1;}}
  for(let q=0;q<n;q++){const c=cnt[q]||1;Il[q*4]/=c;Il[q*4+1]/=c;Il[q*4+2]/=c;Ml[q]/=c;}
  /* 邊緣帶：模糊後介於中間的地方 */const mb=reBox(reBox(Ml,w,h,1,rl/2),w,h,1,rl/2),band=new Float32Array(n),Bl=new Uint8Array(n);
  for(let q=0;q<n;q++){const v=mb[q]/255;let b=v>.01&&v<.99?1:0;if(o.edgeOnly===false)b=0;if(Brl[q])b=1;band[q]=b;Bl[q]=b;}
  const R=Math.max(2,rl*1.5),bin=new Float32Array(n);for(let q=0;q<n;q++)bin[q]=Ml[q]>=128?1:0;const rb=reBox(bin,w,h,1,Math.max(3,rl*1.2+3)),ring=new Uint8Array(n);for(let q=0;q<n;q++)ring[q]=(rb[q]>.002&&rb[q]<.998)||Bl[q]?1:0;
  /* 會用到顏色的地方：邊緣帶往外 3 格，加上選取範圍半透明的地方 */const nr=reBox(band,w,h,1,3),need=new Uint8Array(n);for(let q=0;q<n;q++)need[q]=nr[q]>1e-6||(Ml[q]>0&&Ml[q]<255)?1:0;
  let F=reEstimate(Il,Ml,Bl,w,h,'f',Math.max(2,R/2),ring,need),B=reEstimate(Il,Ml,Bl,w,h,'b',R,ring,need);
  /* 再修兩輪：先在縮小圖上算一次透明度，透明度很低的點（包括邊緣帶裡面頭髮之間的空隙）當背景、很高的當主體，重新估 F／B，背景不會被頭髮染色 */
  for(let it=0;it<(o.iter==null?2:o.iter);it++){const Al=new Float32Array(n),aMl=new Float32Array(n),aBl=new Uint8Array(n);
    for(let q=0;q<n;q++){const m=Ml[q]/255;if(!band[q]){Al[q]=m;}else Al[q]=reAlpha(Il[q*4],Il[q*4+1],Il[q*4+2],F[q*3],F[q*3+1],F[q*3+2],B[q*3],B[q*3+1],B[q*3+2],m);
      aMl[q]=Al[q]<.06?0:Al[q]>.94?255:128;}
    F=reEstimate(Il,aMl,aBl,w,h,'f',Math.max(2,R/2),ring,need);B=reEstimate(Il,aMl,aBl,w,h,'b',Math.max(2,R/2),ring,need);}
  const bs=reBox(band,w,h,1,1);/* 帶子邊上柔和過渡 */
  const A=new Uint8ClampedArray(W*H),con=+o.contrast||0,sh=(+o.shift||0)/100;
  for(let y=0;y<H;y++){const fy=Math.max(0,Math.min(h-1.001,(y+.5)/sy-.5)),y0=fy|0,ty=fy-y0;
    for(let x=0;x<W;x++){const p=y*W+x,m=M[p]/255;const fx=Math.max(0,Math.min(w-1.001,(x+.5)/sx-.5)),x0=fx|0,tx=fx-x0,q00=y0*w+x0,q01=q00+1,q10=q00+w,q11=q10+1;
      let bw=(bs[q00]*(1-tx)+bs[q01]*tx)*(1-ty)+(bs[q10]*(1-tx)+bs[q11]*tx)*ty;if(o.brush&&o.brush[p])bw=1;let a=m;
      if(bw>0.001){const w00=(1-tx)*(1-ty),w01=tx*(1-ty),w10=(1-tx)*ty,w11=tx*ty;let dr=0,dg=0,db=0,ir=I[p*4],ig=I[p*4+1],ib=I[p*4+2];
        const f0=F[q00*3]*w00+F[q01*3]*w01+F[q10*3]*w10+F[q11*3]*w11,f1=F[q00*3+1]*w00+F[q01*3+1]*w01+F[q10*3+1]*w10+F[q11*3+1]*w11,f2=F[q00*3+2]*w00+F[q01*3+2]*w01+F[q10*3+2]*w10+F[q11*3+2]*w11;
        const b0=B[q00*3]*w00+B[q01*3]*w01+B[q10*3]*w10+B[q11*3]*w11,b1=B[q00*3+1]*w00+B[q01*3+1]*w01+B[q10*3+1]*w10+B[q11*3+1]*w11,b2=B[q00*3+2]*w00+B[q01*3+2]*w01+B[q10*3+2]*w10+B[q11*3+2]*w11;
        const am=reAlpha(ir,ig,ib,f0,f1,f2,b0,b1,b2,m);a=am*bw+m*(1-bw);}
      if(con)a=(a-.5)*(1+con/25)+.5;if(sh)a=sh>0?a+(1-a)*a*sh*2+sh*.15*(a>0?1:0):a-(a*(1-a))*(-sh)*2+sh*.15*(a<1?1:0);
      A[p]=Math.round((a<0?0:a>1?1:a)*255);}}
  return {a:A,F,w,h,sx,sy};}
/* 淨化顏色：邊緣（α<1）的像素往附近主體色 F 拉 */
function reDecon(I,r,W,H,amt){const out=new Uint8ClampedArray(I),{a,F,w,h,sx,sy}=r,k=amt/100;
  for(let y=0;y<H;y++){const ly=Math.min(h-1,Math.floor(y/sy));for(let x=0;x<W;x++){const p=y*W+x,al=a[p]/255;if(al>=.995||al<=0)continue;const q=(ly*w+Math.min(w-1,Math.floor(x/sx)))*3,t=(1-al)*k;
    out[p*4]=I[p*4]*(1-t)+F[q]*t;out[p*4+1]=I[p*4+1]*(1-t)+F[q+1]*t;out[p*4+2]=I[p*4+2]*(1-t)+F[q+2]*t;}}return out;}
function refineEdge(o){o=o||{};if(!S.selA)throw new Error('請先選取（例如「選取主體」），再調整邊緣');const W=S.doc.w,H=S.doc.h;if(W*H>60e6)throw new Error('這張圖太大了，請先縮小再試');
  const full=mk(W,H);renderDoc(full,1,false);const I=full.getContext('2d').getImageData(0,0,W,H).data,sc=selToCv(),sd=sc.getContext('2d').getImageData(0,0,W,H).data,M=new Uint8Array(W*H);for(let p=0;p<W*H;p++)M[p]=sd[p*4+3];
  let brush=null;if(o.strokes&&o.strokes.length){const bc=mk(W,H),bx=bc.getContext('2d');bx.lineCap=bx.lineJoin='round';bx.strokeStyle=bx.fillStyle='#fff';
    o.strokes.forEach(st=>{const pts=st.points||[];if(!pts.length)return;bx.lineWidth=Math.max(1,+st.size||40);bx.beginPath();bx.moveTo(pts[0][0],pts[0][1]);pts.forEach(q=>bx.lineTo(q[0],q[1]));if(pts.length===1)bx.lineTo(pts[0][0]+.1,pts[0][1]);bx.stroke();});
    const bd=bx.getImageData(0,0,W,H).data;brush=new Uint8Array(W*H);for(let p=0;p<W*H;p++)brush[p]=bd[p*4+3]>100?1:0;}
  const r=edgeRefine(I,M,W,H,{radius:o.radius,contrast:o.contrast,shift:o.shift,brush});let A=r.a;
  if(o.feather>0){const c=mk(W,H),x=c.getContext('2d'),id=x.createImageData(W,H);for(let p=0;p<W*H;p++){id.data[p*4+3]=A[p];}x.putImageData(id,0,0);const c2=mk(W,H),x2=c2.getContext('2d');x2.filter=`blur(${o.feather/2}px)`;x2.drawImage(c,0,0);const d2=x2.getImageData(0,0,W,H).data;A=new Uint8ClampedArray(W*H);for(let p=0;p<W*H;p++)A[p]=d2[p*4+3];}
  const mc=mk(W,H),mx=mc.getContext('2d'),mid=mx.createImageData(W,H);for(let p=0;p<W*H;p++){const k=p*4;mid.data[k]=mid.data[k+1]=mid.data[k+2]=255;mid.data[k+3]=A[p];}mx.putImageData(mid,0,0);
  const out=o.output||'sel';
  if(out==='layer'){const px=o.decon?reDecon(I,{...r,a:A},W,H,o.deconAmt==null?100:+o.deconAmt):I;const cv=mk(W,H),cx=cv.getContext('2d'),im=cx.createImageData(W,H);im.data.set(px);cx.putImageData(im,0,0);
    const n=newLayer('image',{bmp:cv,w:W,h:H,name:'去背（調整邊緣）'});n.mask=mc;addAbove(n);S.selA=null;S._lbl='調整邊緣';setTool('move');commit();buildProps();return n.id;}
  setMaskSel(mc,'邊緣已調整');if(out==='mask'){maskFromSel();return;}}
reg('select.refineEdge','調整邊緣（頭髮、毛邊）：依附近主體色和背景色算邊緣每點的透明度','radius（邊緣帶寬 1-200 像素，預設 12）, contrast（-100～100）, shift（移動邊緣 -100～100）, feather（羽化像素）, strokes（[{size,points:[[x,y]…]}] 刷過的地方也算邊緣，畫布像素）, output（sel 選取範圍／mask 圖層遮罩／layer 新圖層含遮罩）, decon（淨化顏色，output layer 時）, deconAmt（0-100）',a=>refineEdge({radius:a.radius!=null?clamp(+a.radius,1,200):12,contrast:clamp(+a.contrast||0,-100,100),shift:clamp(+a.shift||0,-100,100),feather:clamp(+a.feather||0,0,100),strokes:a.strokes,output:a.output,decon:!!a.decon,deconAmt:a.deconAmt}));
function refineEdgeUI(){if(!S.selA)return toast('請先選取（例如「選取主體」），再調整邊緣');document.querySelector('.rePan')?.remove();const W=S.doc.w,H=S.doc.h,k=Math.min(1,700/Math.max(W,H)),pw=Math.max(4,Math.round(W*k)),ph=Math.max(4,Math.round(H*k));
  const small=mk(pw,ph);{const full=mk(W,H);renderDoc(full,1,false);small.getContext('2d').imageSmoothingQuality='high';small.getContext('2d').drawImage(full,0,0,pw,ph);}const SI=small.getContext('2d').getImageData(0,0,pw,ph).data;
  const ms=mk(pw,ph);ms.getContext('2d').drawImage(selToCv(),0,0,pw,ph);const md=ms.getContext('2d').getImageData(0,0,pw,ph).data,SM=new Uint8Array(pw*ph);for(let p=0;p<pw*ph;p++)SM[p]=md[p*4+3];
  const st={radius:30,contrast:0,shift:0,feather:0,view:'black',output:'layer',decon:true,deconAmt:100,strokes:[],brush:false,bsize:Math.round(Math.max(W,H)/25)};
  const pan=document.createElement('div');pan.className='rePan';pan.style.cssText='position:fixed;right:330px;top:70px;z-index:80;width:340px;max-height:calc(100vh - 90px);overflow:auto;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
  pan.innerHTML='<b style="display:block;margin-bottom:6px">調整邊緣（頭髮、毛邊）</b>';
  const mkRow=(t,min,max,key,unit)=>{const r=document.createElement('div');r.style.cssText='display:flex;gap:8px;align-items:center;margin:5px 0';const s=document.createElement('input');s.type='range';s.min=min;s.max=max;s.value=st[key];s.style.flex='1';const v=document.createElement('span');v.style.width='44px';v.style.textAlign='right';v.textContent=st[key]+(unit||'');
    s.oninput=()=>{st[key]=+s.value;v.textContent=s.value+(unit||'');redraw();};s.onchange=()=>s.blur();const lb=document.createElement('span');lb.textContent=t;lb.style.width='74px';r.append(lb,s,v);return r;};
  const vs=document.createElement('select');[['black','黑底'],['white','白底'],['check','透明格'],['red','紅色疊在背景'],['bw','黑白（看遮罩）']].forEach(([v,t])=>vs.append(new Option('預覽：'+t,v)));vs.style.width='100%';vs.onchange=()=>{st.view=vs.value;vs.blur();redraw();};
  const pv=document.createElement('canvas');pv.width=pw;pv.height=ph;pv.style.cssText='width:100%;border-radius:8px;margin:6px 0;display:block;background:#000';
  const bb=document.createElement('button');bb.textContent='刷邊緣（頭髮）';bb.title='在畫面上沿著頭髮、毛邊刷，刷過的地方會重新判斷';const bz=mkRow('筆刷大小',4,400,'bsize','');const clr=document.createElement('button');clr.textContent='清掉刷過的';
  const brow=document.createElement('div');brow.style.cssText='display:flex;gap:6px;margin:6px 0';brow.append(bb,clr);
  const os=document.createElement('select');[['layer','輸出：新圖層＋遮罩（原圖保留）'],['mask','輸出：目前圖層的遮罩'],['sel','輸出：選取範圍']].forEach(([v,t])=>os.append(new Option(t,v)));os.style.width='100%';os.onchange=()=>{st.output=os.value;os.blur();dc.disabled=st.output!=='layer';};
  const dl=document.createElement('label');dl.style.cssText='display:flex;gap:6px;align-items:center;margin:6px 0';const dc=document.createElement('input');dc.type='checkbox';dc.checked=true;dc.onchange=()=>{st.decon=dc.checked;redraw();};dl.append(dc,document.createTextNode('淨化顏色（邊緣的背景色換成主體色）'));
  const tip=document.createElement('div');tip.style.cssText='font-size:11px;color:var(--mut,#999);margin:4px 0';tip.textContent='不是 AI 去背：照附近的主體色和背景色推算。背景跟頭髮顏色很像時會不準，可以用「刷邊緣」只刷頭髮那圈。';
  const bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;justify-content:flex-end;margin-top:8px';const no=document.createElement('button');no.textContent='取消';const ok=document.createElement('button');ok.textContent='確定';ok.className='pri';bt.append(no,ok);
  pan.append(vs,pv,mkRow('邊緣寬度',1,200,'radius',' px'),brow,bz,mkRow('對比',-100,100,'contrast',''),mkRow('移動邊緣',-100,100,'shift',''),mkRow('羽化',0,60,'feather',' px'),dl,os,tip,bt);document.body.append(pan);
  let raf=0,last=null;const draw=()=>{raf=0;let brush=null;if(st.strokes.length){const bc=mk(pw,ph),bx=bc.getContext('2d');bx.lineCap=bx.lineJoin='round';bx.strokeStyle='#fff';st.strokes.forEach(s=>{bx.lineWidth=Math.max(1,s.size*k);bx.beginPath();s.points.forEach((q,i)=>i?bx.lineTo(q[0]*k,q[1]*k):bx.moveTo(q[0]*k,q[1]*k));if(s.points.length===1)bx.lineTo(s.points[0][0]*k+.1,s.points[0][1]*k);bx.stroke();});const d=bx.getImageData(0,0,pw,ph).data;brush=new Uint8Array(pw*ph);for(let p=0;p<pw*ph;p++)brush[p]=d[p*4+3]>100?1:0;}
    const r=edgeRefine(SI,SM,pw,ph,{radius:st.radius*k,contrast:st.contrast,shift:st.shift,brush});last=r;let A=r.a;
    if(st.feather>0){const c=mk(pw,ph),x=c.getContext('2d'),id=x.createImageData(pw,ph);for(let p=0;p<pw*ph;p++)id.data[p*4+3]=A[p];x.putImageData(id,0,0);const c2=mk(pw,ph),x2=c2.getContext('2d');x2.filter=`blur(${st.feather*k/2}px)`;x2.drawImage(c,0,0);const d2=x2.getImageData(0,0,pw,ph).data;A=new Uint8ClampedArray(pw*ph);for(let p=0;p<pw*ph;p++)A[p]=d2[p*4+3];}
    const px=st.decon&&st.output==='layer'?reDecon(SI,{...r,a:A},pw,ph,100):SI;const x=pv.getContext('2d'),im=x.createImageData(pw,ph),q=im.data;
    for(let p=0;p<pw*ph;p++){const i=p*4,a=A[p]/255;let br,bg,bb2;
      if(st.view==='bw'){q[i]=q[i+1]=q[i+2]=A[p];q[i+3]=255;continue;}
      if(st.view==='red'){const t=(1-a)*.6;q[i]=SI[i]*(1-t)+255*t;q[i+1]=SI[i+1]*(1-t);q[i+2]=SI[i+2]*(1-t);q[i+3]=255;continue;}
      if(st.view==='white'){br=bg=bb2=255;}else if(st.view==='check'){const c=((((p%pw)>>3)+((p/pw|0)>>3))&1)?200:255;br=bg=bb2=c;}else{br=bg=bb2=0;}
      q[i]=px[i]*a+br*(1-a);q[i+1]=px[i+1]*a+bg*(1-a);q[i+2]=px[i+2]*a+bb2*(1-a);q[i+3]=255;}
    x.putImageData(im,0,0);};
  const redraw=()=>{if(!raf)raf=requestAnimationFrame(draw);};
  let painting=null;const down=e=>{if(!st.brush||!document.body.contains(pan)||e.button)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);painting={size:st.bsize,points:[[p.x,p.y]]};st.strokes.push(painting);view.setPointerCapture?.(e.pointerId);redraw();};
  const move=e=>{if(!painting)return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);painting.points.push([p.x,p.y]);redraw();};
  const up=e=>{if(!painting)return;e.stopImmediatePropagation();painting=null;};
  view.addEventListener('pointerdown',down,true);view.addEventListener('pointermove',move,true);window.addEventListener('pointerup',up,true);
  bb.onclick=()=>{st.brush=!st.brush;bb.classList.toggle('on',st.brush);bb.style.outline=st.brush?'2px solid var(--acc,#4af)':'';view.style.cursor=st.brush?'crosshair':'';bb.blur();};clr.onclick=()=>{st.strokes=[];redraw();clr.blur();};
  const close=()=>{view.removeEventListener('pointerdown',down,true);view.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',up,true);view.style.cursor='';pan.remove();};
  no.onclick=close;ok.onclick=()=>{toast('正在用整張解析度算邊緣…');setTimeout(()=>{try{refineEdge(st);}catch(e){toast(e.message);return;}close();toast(st.output==='layer'?'已輸出成新圖層（含遮罩），原本的圖層沒動':'邊緣已調整');},30);};
  pan.addEventListener('keydown',e=>{if(e.key==='Escape')close();e.stopPropagation();});window.__reUI={st,redraw,pan};draw();}
(function(){const _st=selTools;selTools=function(P){const v=_st.apply(this,arguments);const b=P.querySelector('.btns');if(b&&S.selA){const x=uiBtn('調整邊緣（頭髮）…',refineEdgeUI,'像 Photoshop 的選取並遮住：頭髮、毛邊算出半透明，還能淨化邊緣顏色');const ref=[...b.children].find(c=>/選取天空|換天空/.test(c.textContent));if(ref&&ref.nextSibling)b.insertBefore(x,ref.nextSibling);else b.append(x);}return v;};})();

/* v145 修補工具（像 Photoshop 的修補工具「來源」模式，做法自己寫）：先圈起來要修的地方（痘痘、電線、皺褶、污點），按「修補…」，
   在畫面上把圈圈拖到乾淨的地方（預覽會在原位置顯示拖到那裡的紋理），放開＝用那裡的紋理蓋上來，再像修復筆刷一樣把「明暗顏色差」從邊緣平滑補進去
   （膜插值：差值在洞外已知，洞內解拉普拉斯方程，先縮小格子收斂再全尺寸修），所以紋理是乾淨的、明暗跟周圍接得上。只改目前這個圖片圖層。 */
var drawPatch=null;
(function(){
  function membrane(D,kn,w,h){/* D：每點 3 色的差值；kn=1 的點已知。先縮小格子擴散到收斂，放大當起點，全尺寸再修幾輪 */
    const f=Math.max(1,Math.ceil(Math.max(w,h)/120)),sw=Math.ceil(w/f),sh=Math.ceil(h/f),G=new Float32Array(sw*sh*3),gk=new Uint8Array(sw*sh),cn=new Uint32Array(sw*sh);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!kn[i])continue;const g=((y/f)|0)*sw+((x/f)|0);cn[g]++;for(let c=0;c<3;c++)G[g*3+c]+=D[i*3+c];}
    let tot=[0,0,0],tn=0;for(let g=0;g<sw*sh;g++){if(cn[g]){for(let c=0;c<3;c++){G[g*3+c]/=cn[g];tot[c]+=G[g*3+c];}tn++;if(cn[g]*2>=f*f)gk[g]=1;}}
    for(let g=0;g<sw*sh;g++)if(!gk[g]&&!cn[g]&&tn)for(let c=0;c<3;c++)G[g*3+c]=tot[c]/tn;
    const it=Math.max(150,Math.max(sw,sh)*4);for(let k=0;k<it;k++)for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const g=y*sw+x;if(gk[g])continue;for(let c=0;c<3;c++){let t=0,n=0;if(x>0){t+=G[(g-1)*3+c];n++;}if(x<sw-1){t+=G[(g+1)*3+c];n++;}if(y>0){t+=G[(g-sw)*3+c];n++;}if(y<sh-1){t+=G[(g+sw)*3+c];n++;}G[g*3+c]=t/n;}}
    if(f>1)for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(kn[i])continue;const gx=Math.min(sw-1,Math.max(0,(x+.5)/f-.5)),gy=Math.min(sh-1,Math.max(0,(y+.5)/f-.5)),ax=gx|0,ay=gy|0,bx=Math.min(sw-1,ax+1),by=Math.min(sh-1,ay+1),fx=gx-ax,fy=gy-ay;
      for(let c=0;c<3;c++)D[i*3+c]=(G[(ay*sw+ax)*3+c]*(1-fx)+G[(ay*sw+bx)*3+c]*fx)*(1-fy)+(G[(by*sw+ax)*3+c]*(1-fx)+G[(by*sw+bx)*3+c]*fx)*fy;}
    else for(let i=0;i<w*h;i++)if(!kn[i])for(let c=0;c<3;c++)D[i*3+c]=G[i*3+c];
    const fine=f>1?40:0;for(let k=0;k<fine;k++)for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(kn[i])continue;for(let c=0;c<3;c++)D[i*3+c]=(D[(i-1)*3+c]+D[(i+1)*3+c]+D[(i-w)*3+c]+D[(i+w)*3+c])/4;}}
  function patchApply(l,dx,dy){if(!l||l.type!=='image')throw new Error('請先點選一個圖片圖層（文字、形狀要先點陣化）');if(!S.selA)throw new Error('請先用框選、套索圈出要修的地方');
    const m=selSoftIn(l),w=l.bmp.width,h=l.bmp.height,c0=docToBmp(l,{x:0,y:0}),c1=docToBmp(l,{x:dx,y:dy}),ox=Math.round(c1.x-c0.x),oy=Math.round(c1.y-c0.y);
    const md=m.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(md[(y*w+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
    if(x1<0)throw new Error('選取範圍不在這個圖層上');const pad=Math.max(4,Math.round(Math.max(x1-x0,y1-y0)*.06));x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(w-1,x1+pad);y1=Math.min(h-1,y1+pad);
    if(x0+ox<0||y0+oy<0||x1+ox>=w||y1+oy>=h)throw new Error('拖到的地方超出圖片了，請拖到圖片裡面');
    if(Math.abs(ox)<(x1-x0)*.25&&Math.abs(oy)<(y1-y0)*.25)throw new Error('拖得太近了，要拖到旁邊乾淨的地方');
    const rw=x1-x0+1,rh=y1-y0+1,N=rw*rh,bc=l.bmp.getContext('2d',{willReadFrequently:true}),B=bc.getImageData(x0,y0,rw,rh).data,A=bc.getImageData(x0+ox,y0+oy,rw,rh).data,M=m.getContext('2d').getImageData(x0,y0,rw,rh).data;
    const D=new Float32Array(N*3),kn=new Uint8Array(N);for(let i=0;i<N;i++)if(M[i*4+3]<8){kn[i]=1;for(let c=0;c<3;c++)D[i*3+c]=B[i*4+c]-A[i*4+c];}
    membrane(D,kn,rw,rh);
    const out=cloneCv(l.bmp),oc=out.getContext('2d'),im=oc.getImageData(x0,y0,rw,rh),O=im.data;
    for(let i=0;i<N;i++){const a=M[i*4+3]/255;if(a<=0)continue;for(let c=0;c<3;c++){const v=A[i*4+c]+D[i*3+c];O[i*4+c]=O[i*4+c]*(1-a)+(v<0?0:v>255?255:v)*a;}O[i*4+3]=O[i*4+3]*(1-a)+A[i*4+3]*a;}
    oc.putImageData(im,x0,y0);l.bmp=out;if(typeof markBox==='function')try{markBox(out,x0,y0,rw,rh);}catch(e){}return{dx:ox,dy:oy};}
  window.patchApply=patchApply;
  let P=null,dg=null;
  function start(){const l=sel();if(!l||l.type!=='image')return toast('請先點選一個圖片圖層');if(!S.selA)return toast('先用框選或套索圈起來要修的地方');
    const W=S.doc.w,H=S.doc.h,full=mk(W,H);renderDoc(full,1,false);const mc=selToCv(),md=mc.getContext('2d',{willReadFrequently:true}).getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1;for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2)if(md[(y*W+x)*4+3]>20){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}P={l,img:full,mask:mc,dx:0,dy:0,bb:x1<0?null:[x0,y0,x1-x0,y1-y0]};toast('把圈圈拖到旁邊乾淨的地方，放開就會用那裡的紋理修補（Esc 取消）');dirty();}
  drawPatch=function(c){if(!P)return;/* 在原本位置顯示「拖到的地方」的樣子 */const W=S.doc.w,H=S.doc.h;if(!P.tmp){P.tmp=mk(W,H);}const t=P.tmp,tc=t.getContext('2d');tc.globalCompositeOperation='copy';tc.drawImage(P.img,-P.dx,-P.dy);tc.globalCompositeOperation='destination-in';tc.drawImage(P.mask,0,0);tc.globalCompositeOperation='source-over';
    const a=toScr({x:0,y:0});c.save();c.imageSmoothingEnabled=true;c.drawImage(t,a.x,a.y,W*S.zoom,H*S.zoom);c.restore();
    if((P.dx||P.dy)&&P.bb){/* 拖到的地方（紋理從這裡來）畫藍色虛線框 */const b=toScr({x:P.dx,y:P.dy});c.save();c.setLineDash([6,4]);c.strokeStyle='#31a8ff';c.translate(b.x,b.y);c.scale(S.zoom,S.zoom);c.lineWidth=1.5/S.zoom;if(S.selA&&S.selA.kind!=='mask')c.stroke(selPath());else c.strokeRect(P.bb[0],P.bb[1],P.bb[2],P.bb[3]);c.restore();}};
  view.addEventListener('pointerdown',e=>{if(!P||e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();dg={x:e.clientX,y:e.clientY,dx:P.dx,dy:P.dy};view.setPointerCapture(e.pointerId);},true);
  view.addEventListener('pointermove',e=>{if(!P||!dg)return;e.stopImmediatePropagation();P.dx=dg.dx+(e.clientX-dg.x)/S.zoom;P.dy=dg.dy+(e.clientY-dg.y)/S.zoom;if(e.shiftKey){if(Math.abs(P.dx)>Math.abs(P.dy))P.dy=0;else P.dx=0;}dirty();},true);
  view.addEventListener('pointerup',e=>{if(!P||!dg)return;e.stopImmediatePropagation();dg=null;const Q=P;if(Math.hypot(Q.dx,Q.dy)*S.zoom<3)return;
    setTimeout(()=>{try{patchApply(Q.l,Q.dx,Q.dy);P=null;S._lbl='修補';commit();buildProps();toast('已修補：紋理來自拖到的地方，明暗顏色跟周圍接上（選取範圍還在，可以再修一次或按 Ctrl+D 取消）');}catch(er){P=null;dirty();toast(er.message);}},20);},true);
  addEventListener('keydown',e=>{if(P&&e.key==='Escape'){P=null;dg=null;dirty();toast('已取消修補');e.stopImmediatePropagation();}},true);
  reg('image.patch','修補（像修補工具）：用另一個地方的紋理蓋掉選取範圍，明暗顏色自動跟周圍接上','dx, dy（來源在選取範圍的右邊／下面幾個畫布像素，可以是負的）, layer',a=>patchApply(cmdLayer(a),+a.dx||0,+a.dy||0));
  const _st=selTools;selTools=function(Pn){const v=_st.apply(this,arguments);const b=Pn.querySelector('.btns');if(b&&S.selA){const x=uiBtn('修補…',start,'像修補工具：把圈圈拖到乾淨的地方，用那裡的紋理修掉痘痘、電線、皺褶');const ref=[...b.children].find(c=>/內容感知移動/.test(c.textContent));if(ref)b.insertBefore(x,ref);else b.append(x);}return v;};
})();

/* v150 顏色查詢（LUT）調整圖層（像 Photoshop 的「顏色查詢」，做法自己寫）：用 .cube 3D LUT 色彩檔調整下面所有圖層，可調強度、可限制範圍、可關。
   LUT 存在這台電腦的瀏覽器（shared/lut.js，跟 LR、PR 共用同一個庫），文件裡只記 id 和名字（p.id、p.name），換電腦要重新載入同一個檔（介面會提醒）。
   運算先用 WebGL（rabyLut.apply），失敗（太大、沒 WebGL）改用 CPU 三線性內插。 */
ADJ.lut={n:'顏色查詢（LUT 色彩檔）',p:[['amt','強度（%）',0,100,100]]};
(function(){
  function cpuLut(d,v,amt){const n=v.n,R=v.rgb,s=(n-1)/255,i0=new Int32Array(256),f=new Float32Array(256);for(let c=0;c<256;c++){const x=c*s,a=Math.min(n-2,Math.floor(x));i0[c]=a;f[c]=x-a;}
    for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const r=d[i],g=d[i+1],b=d[i+2],ri=i0[r],gi=i0[g],bi=i0[b],fr=f[r],fg=f[g],fb=f[b];
      for(let ch=0;ch<3;ch++){const at=(x,y,z)=>R[((x+y*n+z*n*n)*3)+ch];
        const c00=at(ri,gi,bi)*(1-fr)+at(ri+1,gi,bi)*fr,c10=at(ri,gi+1,bi)*(1-fr)+at(ri+1,gi+1,bi)*fr,c01=at(ri,gi,bi+1)*(1-fr)+at(ri+1,gi,bi+1)*fr,c11=at(ri,gi+1,bi+1)*(1-fr)+at(ri+1,gi+1,bi+1)*fr;
        const v2=(c00*(1-fg)+c10*fg)*(1-fb)+(c01*(1-fg)+c11*fg)*fb,o=d[i+ch];d[i+ch]=o+(v2-o)*amt;}}}
  const lutOf=p=>{if(!window.rabyLut)return null;let v=p.id&&rabyLut.get(p.id);if(!v&&p.name){const m=rabyLut.list().find(x=>x.name===p.name);if(m)v=rabyLut.get(m.id);}return v||null;};
  const _ac=adjustCanvas;adjustCanvas=function(snap,adj){if(!adj||adj.k!=='lut')return _ac.apply(this,arguments);const W=snap.width,H=snap.height,o=mk(W,H),x=o.getContext('2d'),p=adj.p||{},v=lutOf(p),amt=clamp((p.amt??100)/100,0,1);
    if(!v||!amt){x.drawImage(snap,0,0);return o;}
    let r=null;try{if(W*H<=64e6)r=rabyLut.apply(snap,W,H,v.id,amt);}catch(e){r=null;}
    if(r){x.drawImage(r,0,0,W,H);/* WebGL 輸出沒有預乘，透明處顏色可能不對：用原本的透明度再遮一次 */x.globalCompositeOperation='destination-in';x.drawImage(snap,0,0);x.globalCompositeOperation='source-over';return o;}
    x.drawImage(snap,0,0);const im=x.getImageData(0,0,W,H);cpuLut(im.data,v,amt);x.putImageData(im,0,0);return o;};
  window.__psLutCpu=cpuLut;
  async function loadFile(f){const t=await f.text();const r=rabyLut.add(f.name,t);if(!r.saved)toast('LUT 太大，這次可以用，但沒辦法存在這台電腦');return r;}
  function pick(cb){const i=document.createElement('input');i.type='file';i.accept='.cube';i.onchange=async()=>{const f=i.files[0];if(!f)return;try{const r=await loadFile(f);cb(r);}catch(e){toast(e.message);}};i.click();}
  const _as=adjSection;adjSection=function(P,l){_as.apply(this,arguments);if(!l.adj||l.adj.k!=='lut')return;const p=l.adj.p||{},list=window.rabyLut?rabyLut.list():[],v=lutOf(p);
    const s=el('select');s.append(new Option(list.length?'（選一個 LUT）':'（還沒有 LUT，按右邊載入）',''));list.forEach(x=>s.append(new Option(x.name+'（'+x.n+'³）',x.id)));s.value=v?v.id:'';
    s.onchange=()=>{const x=list.find(y=>y.id===s.value);l.adj.p={...l.adj.p,id:s.value||undefined,name:x?x.name:undefined};s.blur();commit();buildProps();};
    const b=uiBtn('載入 .cube…',()=>pick(r=>{l.adj.p={...l.adj.p,id:r.id,name:r.name};commit();buildProps();toast('已套用「'+r.name+'」（存在這台電腦的瀏覽器，LR、PR 也能用）');}),'讀電腦裡的 .cube 色彩檔（3D LUT）');
    const row=uiRow('LUT',s,b);const h=[...P.querySelectorAll('h4')].pop();if(h&&h.nextSibling&&h.nextSibling.nextSibling)P.insertBefore(row,h.nextSibling.nextSibling);else P.append(row);
    if(p.name&&!v){const t=el('p','','這個文件用了「'+p.name+'」，但這台電腦還沒有這個 LUT，請按「載入 .cube…」選同一個檔。');t.style.cssText='color:#ffb84d;font-size:12px;margin:2px 0 6px';row.after(t);}};
  reg('lut.load','載入 LUT 色彩檔（.cube 3D LUT）到這台電腦，LR、PR、PS 共用','url（.cube 網址）, name',async a=>{if(!a.url)throw new Error('要給 url');const t=await (await fetch(a.url)).text();const r=rabyLut.add(a.name||a.url.split('/').pop(),t);return r;});
})();
/* v153 一次調好光線顏色（像相機原始檔調整那種整合面板）：濾鏡 `raw`（FILTERS，光線組），可改可關。
   順序：線性光下曝光、白平衡 → 轉回一般亮度 → 對比、亮部、陰影、白色、黑色（一條色調曲線 LUT）→ 清晰度（大範圍）、紋理（小範圍）局部對比 → 去除霧氣（暗通道）→ 自然飽和度、飽和度。
   對話框開著時大圖先在 400 萬像素內算（拖滑桿才順），按確定後清快取重算原尺寸。 */
(function(){
  FILTERS.raw={n:'一次調好光線顏色（曝光、白平衡、清晰度…）',g:'光線',p:[['exp','曝光（格）',-4,4,0,.05],['con','對比',-100,100,0],['hi','亮部',-100,100,0],['sh','陰影',-100,100,0],['wh','白色',-100,100,0],['bk','黑色',-100,100,0],
    ['temp','色溫（負＝冷、正＝暖）',-100,100,0],['tint','色調（負＝綠、正＝洋紅）',-100,100,0],['tex','紋理',-100,100,0],['clar','清晰度',-100,100,0],['dz','去除霧氣',-100,100,0],['vib','自然飽和度',-100,100,0],['sat','飽和度',-100,100,0]]};
  const LIN=new Float32Array(256);for(let i=0;i<256;i++){const v=i/255;LIN[i]=v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);}
  const GAM=new Float32Array(4097);for(let i=0;i<=4096;i++){const v=i/4096;GAM[i]=v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;}
  const toG=v=>v<=0?0:v>=1?1:GAM[(v*4096)|0];
  const ss=(x,a,b)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u);};
  function toneLut(p){const N=1024,T=new Float32Array(N+1),C=p.con/100,H=p.hi/100,Sh=p.sh/100,Wh=p.wh/100,Bk=p.bk/100;
    for(let i=0;i<=N;i++){let v=i/N;
      // 黑白端點：白色正＝把接近白的拉到全白，黑色負＝把接近黑的壓到全黑
      const wp=1-Wh*.25,bp=-Bk*.12;v=(v-bp)/(wp-bp);
      // 陰影／亮部：只動暗半邊／亮半邊，邊界柔和
      if(Sh)v=v+Sh*.42*v*Math.pow(1-v,2)*1.6*(v<0?0:1);
      if(H)v=v+H*.42*(1-v)*v*v*1.6*(v>1?0:1);
      // 對比：以中灰為中心的柔和 S 曲線
      if(C){const x=Math.max(0,Math.min(1,v)),s=x<.5?.5*Math.pow(2*x,1+C*.9):1-.5*Math.pow(2*(1-x),1+C*.9);v=C>0?s:x+(s-x);}
      T[i]=Math.max(0,Math.min(1,v));}
    return T;}
  function rawFilter(src,p,res){const W=src.width,H=src.height;
    const ex=Math.pow(2,p.exp||0),t=(p.temp||0)/100,ti=(p.tint||0)/100,kr=ex*(1+t*.32)*(1+ti*.08),kg=ex*(1-ti*.22),kb=ex*(1-t*.32)*(1+ti*.08);
    const T=toneLut(p),N=1024,needTone=!!(p.con||p.hi||p.sh||p.wh||p.bk),cs=1+((p.con||0)/100)*.25,LR=LIN.map(v=>toG(v*kr)),LG=LIN.map(v=>toG(v*kg)),LB=LIN.map(v=>toG(v*kb)),Q=[0,0,0];
    /* 一點的曝光、白平衡、色調曲線 → Q（0-1，可以超出一點） */
    const tone=(R,G,Bl)=>{let r=LR[R],g=LG[G],b=LB[Bl];
      if(needTone){const L=.2126*r+.7152*g+.0722*b,L2=T[Math.max(0,Math.min(N,(L*N)|0))];
        // 亮度照色調曲線改，顏色差照比例保留（色相不跑），對比加的時候飽和度跟著一點
        const k=L>.002?L2/L:1;if(L2>=L||L<.002){const q=(1+(Math.min(k,4)-1)*.35)*cs;r=L2+(r-L)*q;g=L2+(g-L)*q;b=L2+(b-L)*q;}else{r*=k;g*=k;b*=k;const m=(r+g+b)/3;r=m+(r-m)*cs;g=m+(g-m)*cs;b=m+(b-m)*cs;}}
      Q[0]=r;Q[1]=g;Q[2]=b;};
    /* 局部對比、霧氣要用的大範圍平均：在縮小圖上算，三種放在同一張圖的紅（清晰度）、綠（紋理）、藍（霧）裡 */
    const short=Math.min(W,H),cl=(p.clar||0)/100,tx=(p.tex||0)/100,dz=(p.dz||0)/100;let MP=null;
    const low=(f,r,ch,val)=>{const sw=Math.max(8,Math.round(W/f)),sh=Math.max(8,Math.round(H/f)),c=mk(sw,sh),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;x.drawImage(src,0,0,sw,sh);const d=x.getImageData(0,0,sw,sh),D=d.data;
      for(let o=0;o<D.length;o+=4){tone(D[o],D[o+1],D[o+2]);const v=val(Q)*255;D[o]=D[o+1]=D[o+2]=0;D[o+ch]=v;D[o+3]=255;}
      x.putImageData(d,0,0);const bl=blurCvF(c,r);if(!MP)MP=mk(W,H);const u=MP.getContext('2d');u.imageSmoothingQuality='high';u.globalCompositeOperation='lighter';u.drawImage(bl,0,0,W,H);},lum=q=>.2126*q[0]+.7152*q[1]+.0722*q[2];
    if(cl){const r=Math.max(4,short*.035),f=Math.max(1,Math.min(16,r/3));low(f,r/f,0,lum);}
    if(tx){const r=Math.max(1.2,res*2.2),f=Math.max(1,Math.min(16,r/3));low(f,r/f,1,lum);}
    if(dz){const f=Math.max(1,Math.round(short/300));low(f,Math.max(3,Math.max(8,Math.round(W/f))/40),2,q=>Math.min(q[0],q[1],q[2]));}
    const vb=(p.vib||0)/100,st=(p.sat||0)/100;
    /* 顯示卡版＝shared/gpuadj.js 的 raw，公式跟下面一樣 */
    {const g=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'raw',ftab:T,wtab:[LR,LG,LB],tex:MP?[MP]:[],u:{nt:needTone?1:0,cs,cl,tx,dz,vb,st}});if(g)return g;}
    const id=src.getContext('2d').getImageData(0,0,W,H),A=id.data,M=MP&&MP.getContext('2d').getImageData(0,0,W,H).data;
    for(let i=0;i<A.length;i+=4){tone(A[i],A[i+1],A[i+2]);let r=Q[0],g=Q[1],b=Q[2];
      if(cl||tx){const L=.2126*r+.7152*g+.0722*b,mw=1-(2*L-1)*(2*L-1)*.7;let d=0;if(cl)d+=(L-M[i]/255)*cl*.9*mw;if(tx)d+=(L-M[i+1]/255)*tx*1.1;r+=d;g+=d;b+=d;}
      if(dz){const h=Math.min(.92,M[i+2]/255*Math.abs(dz)*.85);if(dz>0){const q=1/(1-h);r=(r-h)*q;g=(g-h)*q;b=(b-h)*q;const m=(r+g+b)/3,k=1+dz*.25;r=m+(r-m)*k;g=m+(g-m)*k;b=m+(b-m)*k;}else{r=r*(1-h)+h;g=g*(1-h)+h;b=b*(1-h)+h;}}
      if(vb||st){const L=.2126*r+.7152*g+.0722*b,mx=Math.max(r,g,b),mn=Math.min(r,g,b),s=mx>0?(mx-mn)/mx:0;
        // 自然飽和度：淡的顏色加得多、膚色（偏橘紅）減半；飽和度：全部一樣
        const skin=r>g&&g>b&&(r-b)>.06?.5:1;let k=1+st+(vb>0?vb*(1-s)*skin*1.2:vb*.9);k=Math.max(0,k);r=L+(r-L)*k;g=L+(g-L)*k;b=L+(b-L)*k;}
      A[i]=r*255+.5;A[i+1]=g*255+.5;A[i+2]=b*255+.5;}
    const o=mk(W,H);o.getContext('2d').putImageData(id,0,0);return o;}
  window.__psRaw=rawFilter;
  const PV=4e6,_rf=runFilter;
  runFilter=function(src,k,p,res){if(k!=='raw')return _rf.apply(this,arguments);const W=src.width,H=src.height;
    if(window.fdlg&&W*H>PV||(typeof fdlg!=='undefined'&&fdlg&&W*H>PV)){const s=Math.sqrt(PV/(W*H)),w=Math.max(1,Math.round(W*s)),h=Math.max(1,Math.round(H*s)),c=mk(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
      const r=rawFilter(c,p,res*s),u=mk(W,H),uc=u.getContext('2d');uc.imageSmoothingQuality='high';uc.drawImage(r,0,0,W,H);u.__lowres=1;return u;}
    return rawFilter(src,p,res);};
  const _fd=filterDialog;
  filterDialog=function(l,i){_fd.apply(this,arguments);const d=document.getElementById('fDlg');if(!d)return;
    if(l.sf[i]&&l.sf[i].k==='raw'){d.style.top='60px';d.style.width='320px';d.style.maxHeight='calc(100vh - 80px)';d.style.overflow='auto';
      const note=el('div','','大照片調的時候先用比較小的預覽，按確定後會用原尺寸算一次。');note.style.cssText='color:var(--mut,#999);font-size:11px;margin-top:4px';d.querySelector('.btns').before(note);}
    d.querySelectorAll('.btns button').forEach(b=>{const f0=b.onclick;b.onclick=function(){const r=f0.apply(this,arguments);try{fCache.delete(l.bmp);}catch(e){}dirty();return r;};});};
  addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||!e.shiftKey||e.altKey||e.key.toLowerCase()!=='a')return;const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName))return;if(document.querySelector('dialog[open]'))return;
    e.preventDefault();e.stopPropagation();const l=S.layers.find(x=>x.id===S.sel);if(!l||l.type==='adjust'||l.type==='group')return toast('先選一個圖片圖層（文字、形狀會先變成圖片）');filterUI('raw');},true);
})();

/* v160 內容感知縮放（像 Photoshop 的「內容感知比例」）：用接縫雕刻（seam carving，前向能量）改圖片圖層的寬高，
   先拿掉（或複製）沒什麼東西的直條／橫條，人、商品這種有細節的地方盡量不變形。
   做法：在縮小圖（長邊 ≤640）上一條一條找接縫，記下每個點「第幾輪被拿掉」（order），再到原尺寸每一列照 order 從小到大拿掉（或複製）需要的欄數。
   保護：subject（rabySubject 主體）、selection（目前選取範圍）、skin（膚色）、none。放大一次最多 +50%，超過就分幾次做。
   bmp、圖層遮罩、濾鏡的選取範圍（sf[].m）一起照同一個對應改，所以對得上。 */
(function(){
  function protectOf(l,small,how){const w=small.width,h=small.height,P=new Float32Array(w*h);if(!how||how==='none')return P;
    if(how==='skin'){const d=small.getContext('2d').getImageData(0,0,w,h).data;for(let i=0;i<w*h;i++){const r=d[i*4],g=d[i*4+1],b=d[i*4+2],cb=128-.1687*r-.3313*g+.5*b,cr=128+.5*r-.4187*g-.0813*b;if(cb>=77&&cb<=127&&cr>=133&&cr<=173&&r>g)P[i]=1;}return P;}
    let m=null;if(how==='subject'){if(!window.rabySubject)throw new Error('找不到主體偵測');m=rabySubject.mask(l.bmp).cv;}
    else if(how==='selection'){if(!S.selA)throw new Error('沒有選取範圍：先圈出要保護的東西');m=selSoftIn(l);}
    if(m){const c=mk(w,h);c.getContext('2d').drawImage(m,0,0,w,h);const d=c.getContext('2d').getImageData(0,0,w,h).data;for(let i=0;i<w*h;i++)P[i]=d[i*4+3]/255;}return P;}
  /* 在縮小圖上找 n 條直的接縫，回傳 order（Int32，-1＝沒被拿掉） */
  function seamOrder(lum,prot,w,h,n){const L=new Float32Array(lum),Pr=new Float32Array(prot),id=new Int32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)id[y*w+x]=x;
    const order=new Int32Array(w*h).fill(-1),M=new Float32Array(w*h),B=new Int8Array(w*h),seam=new Int32Array(h);let cw=w;
    for(let it=0;it<n&&cw>2;it++){
      for(let y=0;y<h;y++){const r=y*w,u=(y-1)*w;for(let x=0;x<cw;x++){const xl=x>0?x-1:x,xr=x<cw-1?x+1:x,cU=Math.abs(L[r+xr]-L[r+xl]),pr=Pr[r+x]*4000;
        if(!y){M[r+x]=cU+pr;continue;}const up=y>0?L[u+x]:L[r+x],cL=cU+Math.abs(up-L[r+xl]),cR=cU+Math.abs(up-L[r+xr]);
        let best=M[u+x]+cU,bk=0;if(x>0){const v=M[u+x-1]+cL;if(v<best){best=v;bk=-1;}}if(x<cw-1){const v=M[u+x+1]+cR;if(v<best){best=v;bk=1;}}M[r+x]=best+pr;B[r+x]=bk;}}
      let bx=0,bv=Infinity;const r=(h-1)*w;for(let x=0;x<cw;x++)if(M[r+x]<bv){bv=M[r+x];bx=x;}
      for(let y=h-1;y>=0;y--){seam[y]=bx;bx+=B[y*w+bx];if(bx<0)bx=0;if(bx>cw-1)bx=cw-1;}
      for(let y=0;y<h;y++){const r=y*w,s=seam[y];order[r+id[r+s]]=it;L.copyWithin(r+s,r+s+1,r+cw);Pr.copyWithin(r+s,r+s+1,r+cw);id.copyWithin(r+s,r+s+1,r+cw);}cw--;}
    return order;}
  /* 原尺寸：每一列挑 k 欄（order 最小的先），回傳每一列的「輸出第 i 欄＝來源第幾欄」，dup 時 2x+1＝x 和 x+1 平均 */
  function rowPlan(order,ws,hs,W,H,k,enlarge){const sx=ws/W,sy=hs/H,big=1<<29;return function(y,out){const ys=Math.min(hs-1,Math.floor(y*sy)),r=ys*ws;
      const key=new Int32Array(W);for(let x=0;x<W;x++){const o=order[r+Math.min(ws-1,Math.floor(x*sx))];key[x]=o<0?big:o;}
      const ix=Array.from({length:W},(_,i)=>i).sort((a,b)=>key[a]-key[b]||a-b),mark=new Uint8Array(W);for(let i=0;i<k;i++)mark[ix[i]]=1;
      let j=0;for(let x=0;x<W;x++){if(!enlarge){if(!mark[x])out[j++]=2*x;}else{out[j++]=2*x;if(mark[x])out[j++]=x<W-1?2*x+1:2*x;}}return j;};}
  function transpose(d,w,h){const o=new Uint8ClampedArray(d.length),a=new Uint32Array(d.buffer,d.byteOffset,w*h),b=new Uint32Array(o.buffer);for(let y=0;y<h;y++)for(let x=0;x<w;x++)b[x*h+y]=a[y*w+x];return o;}
  /* 一次橫向改寬（imgs＝同尺寸的 ImageData 資料陣列，第一個是照片），回傳新的資料陣列 */
  function carveX(imgs,W,H,W2,prot0){const enlarge=W2>W;let k=Math.abs(W2-W);if(!k)return imgs;
    const s=Math.min(1,640/Math.max(W,H)),ws=Math.max(8,Math.round(W*s)),hs=Math.max(2,Math.round(H*s));
    const sm=mk(ws,hs),sd=(()=>{const id=new ImageData(new Uint8ClampedArray(imgs[0]),W,H),c=mk(W,H);c.getContext('2d').putImageData(id,0,0);sm.getContext('2d').drawImage(c,0,0,ws,hs);return sm.getContext('2d').getImageData(0,0,ws,hs).data;})();
    const lum=new Float32Array(ws*hs);for(let i=0;i<ws*hs;i++)lum[i]=(.299*sd[i*4]+.587*sd[i*4+1]+.114*sd[i*4+2])*(sd[i*4+3]/255);
    const prot=prot0(sm);const ns=Math.min(ws-2,Math.ceil(k*ws/W)+2),order=seamOrder(lum,prot,ws,hs,ns),plan=rowPlan(order,ws,hs,W,H,k,enlarge);
    const outs=imgs.map(()=>new Uint8ClampedArray(W2*H*4)),idx=new Int32Array(W*2+2);
    for(let y=0;y<H;y++){const n=plan(y,idx),m=Math.min(n,W2);for(let q=0;q<imgs.length;q++){const a=imgs[q],o=outs[q],r=y*W*4,ro=y*W2*4;
      for(let i=0;i<W2;i++){const v=idx[Math.min(i,m-1)],x=v>>1,p=r+x*4,po=ro+i*4;if(v&1){const p2=p+4;o[po]=(a[p]+a[p2])>>1;o[po+1]=(a[p+1]+a[p2+1])>>1;o[po+2]=(a[p+2]+a[p2+2])>>1;o[po+3]=(a[p+3]+a[p2+3])>>1;}else{o[po]=a[p];o[po+1]=a[p+1];o[po+2]=a[p+2];o[po+3]=a[p+3];}}}}
    return outs;}
  function carve(cvs,W2,H2,protFn){let W=cvs[0].width,H=cvs[0].height;let data=cvs.map(c=>c.getContext('2d').getImageData(0,0,W,H).data);
    const step=(target,prot)=>{while(W!==target){const t=target>W?Math.min(target,Math.floor(W*1.5)):target;data=carveX(data,W,H,t,prot);W=t;}};
    step(W2,sm=>protFn(sm,false));
    if(H2!==H){data=data.map(d=>transpose(d,W,H));[W,H]=[H,W];const tp=sm=>{/* 縮小圖已經轉置過 */return protFn(sm,true);};step(H2,tp);data=data.map(d=>transpose(d,W,H));[W,H]=[H,W];}
    return data.map(d=>{const c=mk(W,H);c.getContext('2d').putImageData(new ImageData(d,W,H),0,0);return c;});}
  window.contentScale=function(l,o){o=o||{};if(!l||l.type!=='image')throw new Error('請先點選一個圖片圖層（文字、形狀要先點陣化）');if(l.locked)throw new Error('這層鎖住了，先解鎖');
    const bw=l.bmp.width,bh=l.bmp.height;let W2=o.w!=null?+o.w:l.w,H2=o.h!=null?+o.h:l.h;if(o.fill){W2=S.doc.w;H2=S.doc.h;}
    if(o.percentW!=null)W2=l.w*o.percentW/100;if(o.percentH!=null)H2=l.h*o.percentH/100;if(!(W2>=8&&H2>=8))throw new Error('尺寸太小');
    const pw=Math.max(8,Math.round(bw*W2/l.w)),ph=Math.max(8,Math.round(bh*H2/l.h));if(pw>bw*4||ph>bh*4)throw new Error('最多放大到 4 倍');if(pw*ph>8192*8192)throw new Error('太大了');
    if(pw===bw&&ph===bh)return{w:pw,h:ph};
    // 保護遮罩在原圖算一次（轉置時也轉）
    const how=o.protect||'none';let base=null;if(how!=='none'){const s=Math.min(1,640/Math.max(bw,bh)),c=mk(Math.round(bw*s),Math.round(bh*s));c.getContext('2d').drawImage(l.bmp,0,0,c.width,c.height);base={c,P:protectOf(l,c,how)};}
    const protFn=(sm,tr)=>{const P=new Float32Array(sm.width*sm.height);if(!base)return P;const t=mk(base.c.width,base.c.height),td=t.getContext('2d').createImageData(t.width,t.height);for(let i=0;i<base.P.length;i++){td.data[i*4+3]=base.P[i]*255;}t.getContext('2d').putImageData(td,0,0);
      const c=mk(sm.width,sm.height),x=c.getContext('2d');if(tr){x.setTransform(0,1,1,0,0,0);x.drawImage(t,0,0,sm.height,sm.width);}else x.drawImage(t,0,0,sm.width,sm.height);const d=x.getImageData(0,0,sm.width,sm.height).data;for(let i=0;i<P.length;i++)P[i]=d[i*4+3]/255;return P;};
    const list=[l.bmp];if(l.mask)list.push(l.mask);const sfm=(l.sf||[]).map(f=>f.m&&f.m.width===bw&&f.m.height===bh?list.push(f.m)-1:-1);
    const res=carve(list,pw,ph,protFn);l.bmp=res[0];if(l.mask)l.mask=res[1];if(l.sf)l.sf=l.sf.map((f,i)=>sfm[i]>=0?{...f,m:res[sfm[i]]}:f);
    const ow=l.w,oh=l.h;l.w=W2;l.h=H2;if(o.fill){l.x=S.doc.w/2;l.y=S.doc.h/2;l.rot=0;}
    S._lbl='內容感知縮放';commit();buildProps();return{w:pw,h:ph,from:[Math.round(ow),Math.round(oh)],to:[Math.round(W2),Math.round(H2)]};};
  reg('image.contentScale','內容感知縮放：改圖片寬高時先拿掉（或複製）沒什麼東西的地方，人和商品盡量不變形','layer, w, h（畫布像素）或 percentW, percentH（%）, fill（true＝撐滿畫布）, protect（none、subject 主體、selection 選取範圍、skin 膚色）',a=>{
    const l=a.layer?cmdLayer(a):sel();return contentScale(l,a);});
  /* 介面：圖片屬性面板一顆按鈕 → 小視窗 */
  function ui(){const l=sel();if(!l||l.type!=='image'){toast('請先點選一個圖片圖層');return;}document.querySelector('.casPan')?.remove();
    const pan=document.createElement('div');pan.className='casPan';pan.style.cssText='position:fixed;right:330px;top:80px;z-index:80;width:300px;background:var(--panel2,#2a2a2e);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh3,0 8px 30px #0008);padding:12px;font-size:13px';
    pan.innerHTML='<b style="display:block;margin-bottom:6px">內容感知縮放</b><div style="font-size:11px;color:var(--mut,#999);margin-bottom:8px">改寬高時先拿掉（或補上）背景這種沒什麼東西的地方，人和商品盡量不變形。不是 AI：畫面塞滿東西時還是會擠到。</div>'+
      '<div style="display:flex;gap:6px;align-items:center;margin:6px 0"><span style="width:28px">寬</span><input type=number class=cw style="flex:1"><span style="width:28px">高</span><input type=number class=ch style="flex:1"></div>'+
      '<div style="display:flex;gap:6px;margin:6px 0"><button class=cfill>撐滿畫布</button><button class=cr>還原數字</button></div>'+
      '<label style="display:flex;gap:6px;align-items:center;margin:6px 0">保護<select class=cp style="flex:1"><option value=subject>主體（人、商品）</option><option value=none>不保護</option><option value=skin>膚色</option><option value=selection>目前的選取範圍</option></select></label>'+
      '<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button class=cno>取消</button><button class="cok pri">確定</button></div>';
    document.body.append(pan);const q=s=>pan.querySelector(s),cw=q('.cw'),ch=q('.ch');const reset=()=>{cw.value=Math.round(l.w);ch.value=Math.round(l.h);};reset();if(S.selA)q('.cp').value='selection';
    q('.cfill').onclick=()=>{cw.value=S.doc.w;ch.value=S.doc.h;pan._fill=true;};q('.cr').onclick=()=>{reset();pan._fill=false;};
    const close=()=>pan.remove();q('.cno').onclick=close;pan.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter')q('.cok').click();e.stopPropagation();});
    q('.cok').onclick=()=>{toast('計算中…');setTimeout(()=>{try{const r=contentScale(l,{w:+cw.value,h:+ch.value,fill:pan._fill&&+cw.value===S.doc.w&&+ch.value===S.doc.h,protect:q('.cp').value});close();toast(`已改成 ${r.to[0]}×${r.to[1]}`);}catch(e){toast(e.message);}},30);};}
  window.contentScaleUI=ui;
})();
/* v166 配合顏色（像 Photoshop 的「符合顏色」做法）：智慧型濾鏡 mcol，把這層的顏色、明暗分布調成跟另一層一樣（Lab 空間的平均值＋標準差對齊）。
   p.src＝參考圖層 id（空白＝不用參考，只去掉偏色），lum 明暗、ci 顏色濃度、fade 淡化、neut 去偏色。合成照片時讓兩張色調一致。 */
(function(){
  const LIN=new Float32Array(256);for(let i=0;i<256;i++){const c=i/255;LIN[i]=c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);}
  const toS=v=>{v=v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;return v<0?0:v>1?255:v*255+.5;};
  const fL=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,iL=t=>{const c=t*t*t;return c>.008856?c:(t-16/116)/7.787;};
  function lab(r,g,b,o){r=LIN[r];g=LIN[g];b=LIN[b];const x=fL((.4124*r+.3576*g+.1805*b)/.95047),y=fL(.2126*r+.7152*g+.0722*b),z=fL((.0193*r+.1192*g+.9505*b)/1.08883);o[0]=116*y-16;o[1]=500*(x-y);o[2]=200*(y-z);}
  function rgb(L,a,b,o){const y=(L+16)/116,x=y+a/500,z=y-b/200,X=iL(x)*.95047,Y=iL(y),Z=iL(z)*1.08883;o[0]=toS(3.2406*X-1.5372*Y-.4986*Z);o[1]=toS(-.9689*X+1.8758*Y+.0415*Z);o[2]=toS(.0557*X-.204*Y+1.057*Z);}
  const SC=new WeakMap();
  function stats(cv){if(SC.has(cv))return SC.get(cv);const s=Math.min(1,Math.sqrt(250000/(cv.width*cv.height))),w=Math.max(1,Math.round(cv.width*s)),h=Math.max(1,Math.round(cv.height*s)),c=mk(w,h),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(cv,0,0,w,h);
    const d=x.getImageData(0,0,w,h).data,o=[0,0,0],S1=[0,0,0],S2=[0,0,0];let n=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;lab(d[i],d[i+1],d[i+2],o);for(let k=0;k<3;k++){S1[k]+=o[k];S2[k]+=o[k]*o[k];}n++;}
    const r=n?{m:S1.map(v=>v/n),s:S2.map((v,k)=>Math.sqrt(Math.max(1e-6,v/n-(S1[k]/n)**2)))}:null;SC.set(cv,r);return r;}
  function refCv(id){const l=id&&S.layers.find(x=>String(x.id)===String(id));return l&&l.bmp?l.bmp:null;}
  function match(src,p){const W=src.width,H=src.height;
    const s0=stats(src),rc=refCv(p.src),s1=rc?stats(rc):null;if(!s0)return cloneCv(src);
    const lum=(p.lum!=null?p.lum:100)/100,ci=(p.ci!=null?p.ci:100)/100,fade=(p.fade||0)/100,neut=!!p.neut||!s1;
    const cl=v=>Math.max(.4,Math.min(2.5,v));
    // 目標：L 的平均和範圍照參考（乘 lum），a、b 的平均照參考（去偏色＝往 0 拉），範圍照參考；ci 乘上顏色濃度
    const mL=s1?s1.m[0]:s0.m[0],kL=s1?cl(s1.s[0]/s0.s[0]):1,ma=s1?s1.m[1]:s0.m[1],mb=s1?s1.m[2]:s0.m[2],ka=s1?cl(s1.s[1]/s0.s[1]):1,kb=s1?cl(s1.s[2]/s0.s[2]):1;
    const tmL=s0.m[0]+(mL-s0.m[0])*lum,tkL=1+(kL-1)*Math.min(1,lum),tma=neut&&!s1?0:ma*(neut?.25:1),tmb=neut&&!s1?0:mb*(neut?.25:1);
    const g=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'mcol',u:{m0:s0.m,mt:[tmL,tma,tmb],kk:[tkL,ka,kb],ci,fade}});if(g)return g;
    const c=mk(W,H),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);const id=x.getImageData(0,0,W,H),A=id.data,o=[0,0,0],q=[0,0,0];
    for(let i=0;i<A.length;i+=4){if(!A[i+3])continue;lab(A[i],A[i+1],A[i+2],o);
      const L=Math.max(0,Math.min(100,tmL+(o[0]-s0.m[0])*tkL)),a=(tma+(o[1]-s0.m[1])*ka)*ci,b=(tmb+(o[2]-s0.m[2])*kb)*ci;rgb(L,a,b,q);
      if(fade){A[i]=q[0]+(A[i]-q[0])*fade;A[i+1]=q[1]+(A[i+1]-q[1])*fade;A[i+2]=q[2]+(A[i+2]-q[2])*fade;}else{A[i]=q[0];A[i+1]=q[1];A[i+2]=q[2];}}
    x.putImageData(id,0,0);return c;}
  const P=[['lum','明暗跟參考（%）',0,200,100],['ci','顏色濃度（%）',0,200,100],['fade','淡化（保留原本 %）',0,100,0],['neut','去掉偏色','chk',false]];
  const srcRow=['src','參考哪一層','sel',''];Object.defineProperty(srcRow,4,{get(){const me=S.sel;return[['','（不用參考，只去偏色）'],...S.layers.filter(l=>l.bmp&&l.id!==me&&l.type!=='adjust'&&l.type!=='group').map(l=>[String(l.id),l.name||('圖層 '+l.id)])];}});
  FILTERS.mcol={n:'配合顏色（跟另一張照片色調一致）',g:'光線',p:[srcRow,...P]};
  const PV=4e6,_rf=runFilter;
  runFilter=function(src,k,p,res){if(k!=='mcol')return _rf.apply(this,arguments);const W=src.width,H=src.height;
    if(typeof fdlg!=='undefined'&&fdlg&&W*H>PV){const s=Math.sqrt(PV/(W*H)),w=Math.max(1,Math.round(W*s)),h=Math.max(1,Math.round(H*s)),c=mk(w,h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
      const r=match(c,p),u=mk(W,H),uc=u.getContext('2d');uc.imageSmoothingQuality='high';uc.drawImage(r,0,0,W,H);u.__lowres=1;return u;}
    return match(src,p);};
  // 參考圖層改了內容（bmp 換新）時，fCache 的 key 要跟著變：參數裡多帶參考圖的代號
  const _flt=filtered;filtered=function(l){if(l.sf&&l.sf.some(f=>f.k==='mcol')){const t=l.sf.filter(f=>f.k==='mcol').map(f=>{const c=refCv(f.p.src);return c?cvId(c):0;}).join();if(l._mcTok!==t){l._mcTok=t;fCache.delete(l.bmp);}}return _flt.apply(this,arguments);};
  const _fd=filterDialog;
  filterDialog=function(l,i){_fd.apply(this,arguments);const d=document.getElementById('fDlg');if(!d||!l.sf[i]||l.sf[i].k!=='mcol')return;
    const note=el('div','','選一層當標準（例如背景照片），這層的明暗和顏色會跟它一致。合成時去背的人物、商品最好用。');note.style.cssText='color:var(--mut,#999);font-size:11px;margin-top:4px';d.querySelector('.btns').before(note);
    d.querySelectorAll('.btns button').forEach(b=>{const f0=b.onclick;b.onclick=function(){const r=f0.apply(this,arguments);try{fCache.delete(l.bmp);}catch(e){}dirty();return r;};});};
  window.__psMatch={match,stats};
  reg('image.matchColor','配合顏色：把這層的顏色明暗調成跟另一層一樣（智慧型濾鏡，可再改）','layer（要改的層）, ref（參考的層 id；不給＝只去偏色）, luminance（0-200，預設 100）, intensity（0-200）, fade（0-100）, neutralize（true／false）',a=>{
    if(a.layer!=null)S.sel=cmdLayer(a).id;if(a.ref!=null&&!S.layers.some(l=>String(l.id)===String(a.ref)&&l.bmp))throw new Error('找不到參考圖層（要是圖片圖層）');
    const r=filterAdd('mcol',{src:a.ref!=null?String(a.ref):'',lum:a.luminance!=null?+a.luminance:100,ci:a.intensity!=null?+a.intensity:100,fade:+a.fade||0,neut:!!a.neutralize},{noSel:!!a.noSel});if(!r)throw new Error('這層不能加濾鏡');
    S._lbl='配合顏色';return r.i;});
})();
/* v172 選取框裡的物件（像 Photoshop「物件選取工具」的做法）：先用選取框（M）大概框住一個東西，按「框裡的物件」，
   就只在這個框（四周多留 8% 當背景參考）裡跑選取主體（shared/subject.js），結果只留框內，變成點陣選取範圍。畫面上有好幾個東西時，比整張選取主體準。 */
(function(){
  function selectObject(r,o){o=o||{};const W=S.doc.w,H=S.doc.h;r={x:Math.max(0,Math.round(r.x)),y:Math.max(0,Math.round(r.y)),w:Math.round(r.w),h:Math.round(r.h)};r.w=Math.min(W-r.x,r.w);r.h=Math.min(H-r.y,r.h);
    if(!(r.w>=8&&r.h>=8))throw new Error('框太小了，框大一點');const full=mk(W,H);renderDoc(full,1);
    const m=Math.round(Math.max(r.w,r.h)*.08),x0=Math.max(0,r.x-m),y0=Math.max(0,r.y-m),x1=Math.min(W,r.x+r.w+m),y1=Math.min(H,r.y+r.h+m);
    const crop=mk(x1-x0,y1-y0);crop.getContext('2d').drawImage(full,-x0,-y0);const res=rabySubject.mask(crop);
    const out=mk(W,H),ox=out.getContext('2d');if(o.add&&S.selA)ox.drawImage(selToCv(),0,0);
    const part=mk(W,H),px=part.getContext('2d');px.drawImage(res.cv,x0,y0);px.globalCompositeOperation='destination-in';px.fillRect(r.x,r.y,r.w,r.h);
    if(o.sub){ox.globalCompositeOperation='destination-out';}ox.drawImage(part,0,0);
    return setMaskSel(out,res.how==='alpha'?'已選取：照透明背景切出框裡的東西':'已選出框裡的東西（照顏色判斷，不是 AI）。不準的地方用快速選取刷：刷＝加、按住 Alt 刷＝減');}
  window.selectObject=selectObject;
  reg('select.object','選取框裡的物件：在一個框裡自動選出主要的東西（畫面上有好幾個東西時用）','x, y, w, h（框，畫布像素；不給＝用目前的矩形／橢圓選取框）, add, sub',a=>{let r;if(a.w!=null)r={x:+a.x||0,y:+a.y||0,w:+a.w,h:+a.h};else{const s=S.selA;if(!s||!(s.kind==='rect'||s.kind==='ellipse')||s.inv)throw new Error('先用選取框（M）框住要選的東西');r={x:s.x,y:s.y,w:s.w,h:s.h};}
    if(r.w<0){r.x+=r.w;r.w=-r.w;}if(r.h<0){r.y+=r.h;r.h=-r.h;}const ok=selectObject(r,a);if(!ok)throw new Error('框裡找不到明顯的東西');return true;});
  const orig=selTools;selTools=function(P){orig(P);const s=S.selA;if(!s||!(s.kind==='rect'||s.kind==='ellipse')||s.inv||(S.doc&&s.w>=S.doc.w-1&&s.h>=S.doc.h-1))return;const b=P.querySelector('.btns');if(!b)return;
    const x=uiBtn('框裡的物件',()=>{toast('正在框裡找…');setTimeout(()=>{try{runCmd('select.object',{});}catch(e){toast(e.message);}},30);},'先用選取框大概框住一個東西（框鬆一點沒關係），按這裡就只選出框裡的那個東西');x.classList.add('pri');b.prepend(x);};
})();
/* v176 圖層構圖（像 Photoshop 的「圖層構圖」，做法自己寫）：一份檔案存好幾個版本（例如 A／B 方案、中英文版、有沒有價錢），
   每個構圖記住每一層的「顯示／隱藏」「位置」「外觀（不透明度、混合模式、陰影描邊樣式）」，點一下就切換，可以一次匯出全部構圖。
   S.doc.comps=[{id,name,use:{v,p,a},L:{圖層id:{visible,x,y,opacity,blend,sh,ol,fx}}}]（每次換新陣列，跟著復原、專案檔、自動存檔）。之後才加的圖層不在構圖裡＝切換時不動它。 */
(function(){
  const list=()=>S.doc.comps||[];let cur=null;addEventListener('psdoc',()=>{cur=null;});
  const snap=(use)=>{const L={};S.layers.forEach(l=>{const o={};if(use.v)o.visible=l.visible;if(use.p){o.x=l.x;o.y=l.y;}if(use.a){o.opacity=l.opacity;o.blend=l.blend;o.sh=JSON.parse(JSON.stringify(l.sh||{}));o.ol=JSON.parse(JSON.stringify(l.ol||{}));o.fx=JSON.parse(JSON.stringify(l.fx||{}));}L[l.id]=o;});return L;};
  function save(name,use){use={v:true,p:true,a:true,...(use||{})};const id=(list().reduce((m,c)=>Math.max(m,c.id),0))+1;const c={id,name:String(name||('構圖 '+id)).slice(0,40),use,L:snap(use)};S.doc={...S.doc,comps:[...list(),c]};cur=id;S._lbl='新增圖層構圖';commit();return c;}
  function update(id){const c=list().find(x=>x.id===id);if(!c)throw new Error('沒有這個構圖');S.doc={...S.doc,comps:list().map(x=>x.id===id?{...x,L:snap(x.use)}:x)};cur=id;S._lbl='更新圖層構圖';commit();}
  function put(c){let n=0;S.layers.forEach(l=>{const o=c.L[l.id]||c.L[String(l.id)];if(!o)return;for(const k in o){const v=o[k];if(k==='sh'||k==='ol'||k==='fx')l[k]=JSON.parse(JSON.stringify(v));else l[k]=v;}n++;});return n;}
  function apply(id,noCommit){const c=list().find(x=>x.id===id||x.name===id);if(!c)throw new Error('沒有這個構圖：'+id);const n=put(c);cur=c.id;if(!noCommit){S._lbl='切換構圖：'+c.name;commit();buildProps&&buildProps();}return n;}
  function del(id){S.doc={...S.doc,comps:list().filter(x=>x.id!==id)};if(cur===id)cur=null;S._lbl='刪除圖層構圖';commit();}
  async function exportAll(o){o=o||{};const cs=list();if(!cs.length)throw new Error('還沒有圖層構圖');const fmt=(o.format||'png').toLowerCase(),mime=fmt==='jpg'||fmt==='jpeg'?'image/jpeg':fmt==='webp'?'image/webp':'image/png',ext=mime==='image/jpeg'?'jpg':mime==='image/webp'?'webp':'png';
    const keep=S.layers.map(l=>({l,v:{visible:l.visible,x:l.x,y:l.y,opacity:l.opacity,blend:l.blend,sh:l.sh,ol:l.ol,fx:l.fx}}));const files=[];
    try{for(const c of cs){put(c);const cv=mk(S.doc.w,S.doc.h);if(mime==='image/jpeg'){const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);}const tmp=mk(S.doc.w,S.doc.h);renderDoc(tmp,1);cv.getContext('2d').drawImage(tmp,0,0);
        const b=await new Promise(r=>cv.toBlob(r,mime,.92));files.push({name:(o.name||'構圖')+'-'+c.name.replace(/[\\/:*?"<>|]/g,'_')+'.'+ext,blob:b});}}
    finally{keep.forEach(({l,v})=>Object.assign(l,v));dirty();}
    if(o.noDownload)return files;if(files.length===1)download(files[0].blob,files[0].name);else download(await rabyZip(files),(o.name||'構圖')+'.zip');toast('已匯出 '+files.length+' 個構圖');return files.length;}
  window.psComps={list,save,update,apply,del,exportAll,cur:()=>cur};
  reg('comp.save','把目前的樣子存成圖層構圖（記住每層顯示、位置、外觀）','name, visibility, position, appearance（false＝不記這一項）',a=>save(a.name,{v:a.visibility!==false,p:a.position!==false,a:a.appearance!==false}).id);
  reg('comp.apply','切換到某個圖層構圖','comp（名字或 id）',a=>apply(a.comp));
  reg('comp.update','用目前的樣子更新某個構圖','comp（名字或 id，不給＝目前這個）',a=>{const c=list().find(x=>x.id===a.comp||x.name===a.comp)||list().find(x=>x.id===cur);if(!c)throw new Error('沒有這個構圖');update(c.id);return true;});
  reg('comp.delete','刪除圖層構圖','comp（名字或 id）',a=>{const c=list().find(x=>x.id===a.comp||x.name===a.comp);if(!c)throw new Error('沒有這個構圖');del(c.id);return true;});
  reg('comp.list','列出圖層構圖','',()=>list().map(c=>({id:c.id,name:c.name,current:c.id===cur})));
  reg('comp.export','每個構圖匯出一張（多張打包 ZIP）','format（png、jpg、webp）, name, noDownload',a=>exportAll(a));
  /* 面板 */
  let pan=null;
  function ui(){if(pan){pan.remove();pan=null;return;}pan=el('div','lcPan');pan.style.cssText='position:fixed;right:300px;top:120px;width:260px;max-height:70vh;overflow:auto;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;box-shadow:var(--sh3,0 8px 30px #0008);padding:10px;z-index:60;font-size:13px';document.body.append(pan);draw();}
  function draw(){if(!pan)return;pan.textContent='';const h=el('div');h.style.cssText='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:700';h.append(document.createTextNode('圖層構圖'));const x=el('button','','✕');x.onclick=ui;h.append(x);pan.append(h);
    const tip=el('div');tip.style.cssText='font-size:11px;opacity:.7;margin-bottom:6px';tip.textContent='一份檔案存好幾個版本：記住每層的顯示、位置、外觀。點一下切換，點兩下改名，右鍵刪除。';pan.append(tip);
    if(!list().length){const e=el('div');e.style.cssText='opacity:.6;padding:8px 0';e.textContent='還沒有構圖。先把畫面排好，按「＋ 存成構圖」。';pan.append(e);}
    list().forEach(c=>{const r=el('div');r.style.cssText=`padding:6px 8px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;gap:6px;${c.id===cur?'background:var(--acc,#2f6fed);color:var(--onacc,#fff)':'background:var(--panel2,#2a2a2a)'};margin-bottom:4px`;r.title='點一下切換、點兩下改名、右鍵刪除';
      const n=el('span');n.textContent=c.name;const u=el('span');u.style.cssText='font-size:11px;opacity:.75';u.textContent=[c.use.v?'顯示':'',c.use.p?'位置':'',c.use.a?'外觀':''].filter(Boolean).join('／');r.append(n,u);
      r.onclick=e=>{if(e.detail>1)return;try{apply(c.id);draw();}catch(er){toast(er.message);}};
      r.ondblclick=async()=>{const v=await rabyAsk('構圖名字',c.name);if(v==null||!String(v).trim())return;S.doc={...S.doc,comps:list().map(x=>x.id===c.id?{...x,name:String(v).trim().slice(0,40)}:x)};S._lbl='構圖改名';commit();draw();};
      r.oncontextmenu=async e=>{e.preventDefault();if(await rabyConfirm('刪除構圖「'+c.name+'」？（圖層不會被刪）')){del(c.id);draw();}};pan.append(r);});
    const bs=el('div');bs.style.cssText='display:flex;flex-wrap:wrap;gap:4px;margin-top:8px';const B=(t,ti,fn)=>{const b=el('button','',t);b.title=ti;b.onclick=fn;bs.append(b);return b;};
    B('＋ 存成構圖','把目前的樣子存成一個新構圖',async()=>{const v=await rabyChoose('要記住哪些？',[['all','顯示＋位置＋外觀','最常用'],['v','只記顯示／隱藏','同一個排版切換不同元素'],['vp','顯示＋位置','不記透明度和樣式']]);if(!v)return;const nm=await rabyAsk('構圖名字','構圖 '+(list().length+1));if(nm==null)return;save(nm,{v:true,p:v!=='v',a:v==='all'});draw();});
    B('更新','用目前的樣子更新選中的構圖',()=>{if(cur==null)return toast('先點一個構圖');update(cur);draw();toast('已更新');});
    B('◀','上一個構圖',()=>{const l=list();if(!l.length)return;const i=l.findIndex(x=>x.id===cur);apply(l[(i-1+l.length)%l.length].id);draw();});
    B('▶','下一個構圖',()=>{const l=list();if(!l.length)return;const i=l.findIndex(x=>x.id===cur);apply(l[(i+1)%l.length].id);draw();});
    B('全部匯出…','每個構圖匯出一張圖（多張打包 ZIP）',async()=>{const f=await rabyChoose('匯出格式',[['png','PNG','保留透明'],['jpg','JPG','檔案小'],['webp','WebP','網頁用']]);if(!f)return;toast('匯出中…');try{await exportAll({format:f});}catch(e){toast(e.message);}});pan.append(bs);}
  window.psCompsUI=ui;
  const box=$('#lbtns');if(box){const b=document.createElement('button');b.id='lComps';b.textContent='構圖';b.title='圖層構圖：一份檔案存好幾個版本（A／B 方案、中英文版），點一下切換、一次匯出';b.onclick=ui;box.append(b);}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(pan)draw();return r;};
})();
/* v177 格線＋參考線版面（像 Photoshop 的「格點」和「新增參考線版面」）：
   格線：Ctrl+' 開關，間距（畫布像素）＋細分，設定存在 localStorage `raby_ps_grid`={on,gs,sub,snap}；畫在畫面最上層（細線），開著時移動圖層會靠齊格線（包 rabyRulers.snapLines，只有 PS 頁面）。
   參考線版面：欄數、欄間距、列數、列間距、四邊留白 → 一次加好參考線（可選先清掉舊的），一步復原。 */
(function(){
  let G={on:false,gs:0,sub:4,snap:true};try{Object.assign(G,JSON.parse(localStorage.getItem('raby_ps_grid')||'{}'));}catch(e){}
  const save=()=>{try{localStorage.setItem('raby_ps_grid',JSON.stringify(G));}catch(e){}};
  const gsOf=()=>G.gs>0?G.gs:Math.max(8,Math.round(Math.max(S.doc.w,S.doc.h)/12/10)*10);
  function drawGrid(c){if(!G.on)return;const gs=gsOf(),sub=Math.max(1,G.sub|0),st=gs/sub,z=S.zoom;if(st*z<4&&gs*z<6)return;const W=c.canvas.width,H=c.canvas.height;
    const x0=Math.max(0,Math.floor((-S.panX/z)/st)*st),x1=Math.min(S.doc.w,(W-S.panX)/z),y0=Math.max(0,Math.floor((-S.panY/z)/st)*st),y1=Math.min(S.doc.h,(H-S.panY)/z);
    c.save();scrT(c);c.lineWidth=1;const line=(major)=>{c.strokeStyle=major?'rgba(120,160,255,.55)':'rgba(120,160,255,.2)';c.beginPath();
      if(st*z>=4||major){for(let x=x0;x<=x1+1e-6;x+=st){const m=Math.abs(x/gs-Math.round(x/gs))<1e-6;if(m!==major)continue;const X=Math.round(x*z+S.panX)+.5;c.moveTo(X,Math.max(0,S.panY));c.lineTo(X,Math.min(H,S.doc.h*z+S.panY));}
        for(let y=y0;y<=y1+1e-6;y+=st){const m=Math.abs(y/gs-Math.round(y/gs))<1e-6;if(m!==major)continue;const Y=Math.round(y*z+S.panY)+.5;c.moveTo(Math.max(0,S.panX),Y);c.lineTo(Math.min(W,S.doc.w*z+S.panX),Y);}}c.stroke();};
    line(false);line(true);c.restore();}
  const _dp=drawPatch;drawPatch=function(c){try{drawGrid(c);}catch(e){}return _dp.apply(this,arguments);};
  const hook=()=>{if(!window.rabyRulers)return setTimeout(hook,60);const _s=rabyRulers.snapLines;rabyRulers.snapLines=function(){const r=_s.apply(this,arguments);if(!G.on||!G.snap)return r;const gs=gsOf(),xs=[...r.xs],ys=[...r.ys];if(S.doc.w/gs<=400)for(let x=gs;x<S.doc.w;x+=gs)xs.push(x);if(S.doc.h/gs<=400)for(let y=gs;y<S.doc.h;y+=gs)ys.push(y);return{xs,ys};};};hook();
  function setGrid(o){if(o.on!=null)G.on=!!o.on;if(o.size!=null){const v=+o.size;G.gs=v>0?Math.max(2,Math.min(5000,v)):0;}if(o.sub!=null)G.sub=Math.max(1,Math.min(20,+o.sub|0));if(o.snap!=null)G.snap=!!o.snap;save();dirtyView=true;return{...G,size:gsOf()};}
  function layout(o){o=o||{};const W=S.doc.w,H=S.doc.h,n=v=>Math.max(0,+v||0),mt=n(o.top),mb=n(o.bottom),ml=n(o.left),mr=n(o.right),cols=Math.max(0,Math.min(48,o.columns|0)),rows=Math.max(0,Math.min(48,o.rows|0)),cg=n(o.gutter),rg=n(o.rowGutter!=null?o.rowGutter:o.gutter);
    const g=o.clear?[]:[...(S.doc.guides||[])],add=(or,p)=>{p=Math.round(p*100)/100;if(p<0||p>(or==='v'?W:H))return;if(!g.some(q=>q.o===or&&Math.abs(q.p-p)<.5))g.push({o:or,p});};
    if(ml||mr||mt||mb){add('v',ml);add('v',W-mr);add('h',mt);add('h',H-mb);}
    const iw=W-ml-mr,ih=H-mt-mb;if(cols>0){const cw=(iw-cg*(cols-1))/cols;if(cw<=0)throw new Error('欄間距太大，放不下');for(let i=0;i<cols;i++){const x=ml+i*(cw+cg);add('v',x);add('v',x+cw);}}
    if(rows>0){const rh=(ih-rg*(rows-1))/rows;if(rh<=0)throw new Error('列間距太大，放不下');for(let i=0;i<rows;i++){const y=mt+i*(rh+rg);add('h',y);add('h',y+rh);}}
    if(o.center){add('v',W/2);add('h',H/2);}
    S.doc={...S.doc,guides:g};S._lbl='參考線版面';if(window.rabyRulers)rabyRulers.toggleGuides(true);commit();return g.length;}
  async function layoutUI(){const d=document.createElement('dialog');d.className='glDlg';const L=JSON.parse(localStorage.getItem('raby_ps_glay')||'{"columns":12,"gutter":20,"rows":0,"rowGutter":20,"m":40,"clear":true}');
    d.innerHTML=`<h3 style="margin:0 0 8px">參考線版面</h3><p style="font-size:12px;opacity:.75;margin:0 0 8px">一次加好欄、列和留白的參考線（畫布 ${S.doc.w}×${S.doc.h} 像素）。</p>
      <div style="display:grid;grid-template-columns:auto 80px;gap:6px 10px;align-items:center">
      <label>欄數</label><input type=number min=0 max=48 data-k=columns value=${L.columns}><label>欄間距（像素）</label><input type=number min=0 data-k=gutter value=${L.gutter}>
      <label>列數</label><input type=number min=0 max=48 data-k=rows value=${L.rows}><label>列間距（像素）</label><input type=number min=0 data-k=rowGutter value=${L.rowGutter}>
      <label>四邊留白（像素）</label><input type=number min=0 data-k=m value=${L.m}></div>
      <label style="display:flex;gap:6px;margin-top:8px"><input type=checkbox data-k=clear ${L.clear?'checked':''}>先清掉原本的參考線</label><label style="display:flex;gap:6px"><input type=checkbox data-k=center ${L.center?'checked':''}>加中心線</label>
      <div style="display:flex;gap:6px;justify-content:flex-end;margin-top:10px"><button data-a=x>取消</button><button data-a=ok class=pri>建立</button></div>`;
    document.body.append(d);d.showModal();return new Promise(res=>{d.onclick=e=>{const a=e.target.dataset&&e.target.dataset.a;if(!a)return;if(a==='ok'){const v={};d.querySelectorAll('[data-k]').forEach(i=>v[i.dataset.k]=i.type==='checkbox'?i.checked:+i.value);try{localStorage.setItem('raby_ps_glay',JSON.stringify(v));}catch(e){}
          try{const n=layout({columns:v.columns,gutter:v.gutter,rows:v.rows,rowGutter:v.rowGutter,top:v.m,bottom:v.m,left:v.m,right:v.m,clear:v.clear,center:v.center});toast('已加好參考線（共 '+n+' 條）。Ctrl+; 可以隱藏');}catch(er){toast(er.message);return;}}d.close();d.remove();res(a==='ok');};d.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();d.close();d.remove();res(false);}};});}
  async function gridUI(){const v=await rabyAsk('格線間距（畫布像素，0＝自動）和細分，例如「100 4」',`${G.gs||0} ${G.sub}`);if(v==null)return;const m=String(v).trim().split(/[\s,，]+/);setGrid({on:true,size:+m[0]||0,sub:m[1]?+m[1]:G.sub});toast('格線每 '+gsOf()+' 像素，細分 '+G.sub+' 格（Ctrl+\' 開關）');}
  window.psGrid={setGrid,layout,G:()=>({...G,size:gsOf()})};
  reg('view.grid','顯示格線（移動時會靠齊）','on, size（間距畫布像素，0＝自動）, sub（細分）, snap',a=>{const r=setGrid({on:a.on!=null?a.on:!G.on,size:a.size,sub:a.sub,snap:a.snap});return{nocommit:true,result:r};});
  reg('guide.layout','新增參考線版面（欄、列、留白）','columns, gutter, rows, rowGutter, top, bottom, left, right（或 margin 四邊一樣）, center, clear',a=>{if(a.margin!=null)['top','bottom','left','right'].forEach(k=>{if(a[k]==null)a[k]=a.margin;});return layout(a);});
  addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==="'"||e.code==='Quote')){const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA/.test(ae.tagName))return;e.preventDefault();setGrid({on:!G.on});toast(G.on?'格線開（移動時會靠齊格線）':'格線關');}},true);
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);if(sel())return;const P=$('#props'),h=[...P.querySelectorAll('h4')].find(x=>x.textContent==='畫布');if(!h)return;const b=el('div','btns');
    const g=uiBtn(G.on?'關掉格線':'顯示格線',()=>{setGrid({on:!G.on});buildProps();},'Ctrl+\'：格線，移動圖層時會靠齊');const gs=uiBtn('格線設定…',gridUI,'格線間距和細分');const gl=uiBtn('參考線版面…',layoutUI,'一次加好欄、列、留白的參考線');b.append(g,gs,gl);
    const tip=P.querySelector('p');if(tip)P.insertBefore(b,tip);else P.append(b);};
  if(window.RABY_KEYS)RABY_KEYS.push(["Ctrl+'",'顯示／隱藏格線']);
})();
/* v185 智慧型物件（可以替換內容的圖層，做樣品圖 mockup 用）：圖層多一個 `l.so={src（原本內容的畫布，不會被改）,pts（扭曲／透視的四個角，文件座標）,box（做扭曲時的位置 {x,y,w,h}）}`，每次改都換新物件。
   扭曲／透視時改用 so.src 當來源（不會越扭越糊），角從上次的四個角開始（圖層之後移動、縮放、旋轉也跟著換算），套用後記住四個角。
   「替換內容…」＝新照片照原本內容的大小裁滿（或整張放進），再用同樣的四個角重新扭曲，所以手機螢幕、包裝盒這類樣品圖換一張圖就好。
   限制（照實講）：直接在智慧型物件上用筆刷、仿製等改像素的工具，換內容後那些筆畫會不見；圖層遮罩、濾鏡、樣式會留著（遮罩在扭曲後會拿掉，跟一般扭曲一樣）。 */
(function(){
  const box=l=>({x:l.x,y:l.y,w:l.w,h:l.h,rot:l.rot||0});
  function mapPts(l){const so=l.so;if(!so||!so.pts||!so.box)return null;const b=so.box;return so.pts.map(p=>{const u=(p.x-b.x)/b.w,v=(p.y-b.y)/b.h,q=rot({x:u*l.w,y:v*l.h},l.rot||0);return{x:l.x+q.x,y:l.y+q.y};});}
  const _wc=warpCorners;warpCorners=function(l){return mapPts(l)||_wc.apply(this,arguments);};
  const _ws=warpStart;warpStart=function(persp){const l=sel();if(l&&l.so&&l.type==='image'&&!l.locked){const pts=mapPts(l)||_wc(l);l.bmp=l.so.src;l.mask=null;
      /* 來源換成原本內容：位置先改成四個角的外框，畫面預覽才會從原本內容開始 */let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});
      const r=_ws.apply(this,arguments);if(S.warp&&S.warp.id===l.id)S.warp.pts=pts.map(p=>({...p}));dirty();return r;}return _ws.apply(this,arguments);};
  const _wa=warpApply;warpApply=function(){const w=S.warp,l=w&&S.layers.find(x=>x.id===w.id);if(l&&l.so){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;w.pts.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});
      l.so={...l.so,pts:w.pts.map(p=>({x:p.x,y:p.y})),box:{x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0,h:y1-y0}};}return _wa.apply(this,arguments);};
  function convert(l){if(!l)throw new Error('先選一個圖層');if(l.locked)throw new Error('這層鎖住了');if(l.so)return l;
    if(l.type==='text'||l.type==='shape'){const n=layerToImage(l);S.layers[idxOf(l)]=n;cache.delete(n.id);l=n;}if(l.type!=='image')throw new Error('只有圖片、文字、形狀可以變成智慧型物件');
    l.so={src:l.bmp,pts:null,box:null};S._lbl='轉成智慧型物件';commit();buildProps();buildLayers&&buildLayers();return l;}
  function rasterize(l){if(!l||!l.so)throw new Error('這層不是智慧型物件');delete l.so;S._lbl='智慧型物件轉成一般圖層';commit();buildProps();buildLayers&&buildLayers();}
  function fill(img,W,H,mode){const c=mk(W,H),g=c.getContext('2d'),iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,k=mode==='contain'?Math.min(W/iw,H/ih):Math.max(W/iw,H/ih);g.imageSmoothingQuality='high';g.drawImage(img,(W-iw*k)/2,(H-ih*k)/2,iw*k,ih*k);return c;}
  function replace(l,img,mode){if(!l||!l.so)throw new Error('先選一個智慧型物件');if(l.locked)throw new Error('這層鎖住了');const s=l.so.src,ns=fill(img,s.width,s.height,mode||'cover');
    if(l.so.pts){const pts=mapPts(l),r0=l.bmp.width/Math.max(1e-6,l.w),tmp={...l,bmp:ns,mask:null,w:ns.width/r0,h:ns.height/r0};const out=warpBitmap(tmp,pts);l.bmp=out;l.x=tmp.x;l.y=tmp.y;l.w=tmp.w;l.h=tmp.h;l.rot=0;l.flipX=false;l.flipY=false;l.mask=null;
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});l.so={src:ns,pts:pts.map(p=>({...p})),box:{x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0,h:y1-y0}};}
    else{l.bmp=ns;l.so={...l.so,src:ns};if(l.mask&&(l.mask.width!==ns.width||l.mask.height!==ns.height))l.mask=null;}
    if(l.sf)l.sf=l.sf.map(f=>f.m&&(f.m.width!==l.bmp.width||f.m.height!==l.bmp.height)?{...f,m:null}:f);cache.delete(l.id);S._lbl='替換內容';commit();buildProps();return{w:Math.round(l.w),h:Math.round(l.h),warped:!!l.so.pts};}
  async function imgFrom(a){if(a.image)return a.image;let b=a.file;if(!b&&a.url)b=await (await fetch(a.url)).blob();if(!b)throw new Error('要給 url 或 file');return await createImageBitmap(b);}
  window.psSmart={convert,rasterize,replace,mapPts};
  const tgt=a=>a&&a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.smartObject','轉成智慧型物件（之後可以替換內容、扭曲不會越來越糊），或轉回一般圖層','layer, off（true＝轉回一般圖層）',a=>{const l=tgt(a);if(a.off){rasterize(l);return{smart:false};}const n=convert(l);return{smart:true,layer:n.id};});
  reg('layer.replaceContents','替換智慧型物件的內容（新照片照原本大小裁滿，扭曲、透視會重新套用）','layer, url 或 file, fit（cover 裁滿、contain 整張放進）',async a=>{const l=tgt(a);const img=await imgFrom(a);return replace(l,img,a.fit);});
  const pick=()=>new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=()=>res(i.files[0]||null);i.click();});
  async function replaceUI(l){const f=await pick();if(!f)return;const m=await rabyChoose('新照片怎麼放？',[['cover','裁滿（建議）','照原本內容的比例裁切，不留白'],['contain','整張放進','照片完整，可能留透明邊']]);if(!m)return;
    try{const r=replace(l,await createImageBitmap(f),m);toast(r.warped?'已換好，扭曲／透視也重新套用了':'已換好內容');}catch(e){toast(e.message);}}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!['image','text','shape'].includes(l.type)||S.multi&&S.multi.size>1)return;const P=$('#props');
    P.append(el('h4','',l.so?'智慧型物件（可以替換內容）':'智慧型物件'));const b=el('div','btns');
    if(l.so){const r=uiBtn('替換內容…',()=>replaceUI(l),'換一張照片，位置、大小、扭曲透視、濾鏡、樣式都留著');r.className='pri';b.append(r,uiBtn('轉回一般圖層',()=>{try{rasterize(l);}catch(e){toast(e.message);}}));P.append(b);
      const t=el('div','hint');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:4px 0';t.textContent=(l.so.pts?'已記住扭曲的四個角，換內容會自動套上。':'')+'直接在上面用筆刷、仿製改的地方，換內容後會不見。';P.append(t);}
    else{b.append(uiBtn('轉成智慧型物件',()=>{try{convert(l);toast('已轉成智慧型物件：之後可以「替換內容」，扭曲也不會越來越糊');}catch(e){toast(e.message);}},'做樣品圖（手機螢幕、包裝盒）時用：先扭曲貼好，之後換照片就好'));P.append(b);}};
  const _lt=layerThumb;layerThumb=function(l){const c=_lt.apply(this,arguments);if(c&&l.so){c.style.boxShadow='0 0 0 1.5px #4da3ff';c.title='智慧型物件（可以替換內容）。'+(c.title||'');}return c;};
  /* 存檔：so.src 是畫布，要另外轉成圖片 */
  const _se=serialize;serialize=function(){const s=_se.apply(this,arguments);if(!S.layers.some(l=>l.so))return s;const d=JSON.parse(s);d.layers.forEach(o=>{const l=S.layers.find(x=>x.id===o.id);if(l&&l.so)o.so={pts:l.so.pts,box:l.so.box,ssrc:bmpURL(l.so.src)};});return JSON.stringify(d);};
  const _sa=serializeAuto;serializeAuto=async function(){const ls=S.layers,out=await _sa.apply(this,arguments);for(const o of out.layers){const l=ls.find(x=>x.id===o.id);if(l&&l.so)o.so={pts:l.so.pts,box:l.so.box,ssrc:await cvBlob(l.so.src)};}return out;};
  const _de=deserialize;deserialize=async function(txt){const d=typeof txt==='string'?JSON.parse(txt):txt;if(d&&Array.isArray(d.layers))for(const o of d.layers){if(o.so&&o.so.ssrc){o.so={pts:o.so.pts||null,box:o.so.box||null,src:await toCv(o.so.ssrc)};}else if(o.so&&!o.so.src)delete o.so;}return _de.call(this,d);};
})();
/* v191 圖樣（像影像軟體的「定義圖樣／圖樣填滿／圖樣覆蓋」，圖樣自己畫）：內建 10 種程式畫的圖樣（圓點、條紋、格線、棋盤格、斜線、波浪、十字、人字、菱格、紙紋）用前景／背景兩色，
   使用者可以把選取範圍（或目前圖層）定義成圖樣，存在文件 S.doc.pats=[{id,name,url}]（dataURL，跟著存檔、復原）。
   用法：填滿圖樣（目前圖層或新圖層，有選取只填裡面）、圖層樣式「圖樣覆蓋」（FXD.po，styled() 裡用 psPatPaint 做成 CanvasPattern，可縮放、旋轉、混合模式）。 */
(function(){
  const BUILT=[['dots','圓點'],['stripes','條紋'],['grid','格線'],['checker','棋盤格'],['diag','斜線'],['wave','波浪'],['cross','十字'],['herring','人字'],['diamond','菱格'],['paper','紙紋']];
  const BASE=24;/* 100% 時一格 24 畫布像素 */
  function tile(k,px,c1,c2){const n=Math.max(4,Math.round(px)),t=mk(n,n),x=t.getContext('2d');if(c2&&c2!=='transparent'){x.fillStyle=c2;x.fillRect(0,0,n,n);}x.fillStyle=c1;x.strokeStyle=c1;const u=n/24;
    if(k==='dots'){x.beginPath();x.arc(n/2,n/2,n*.2,0,7);x.fill();}
    else if(k==='stripes')x.fillRect(0,0,n/2,n);
    else if(k==='grid'){x.fillRect(0,0,n,Math.max(1,2*u));x.fillRect(0,0,Math.max(1,2*u),n);}
    else if(k==='checker'){x.fillRect(0,0,n/2,n/2);x.fillRect(n/2,n/2,n/2,n/2);}
    else if(k==='diag'){x.lineWidth=n*.22;x.beginPath();for(const o of[-n,0,n]){x.moveTo(o,n);x.lineTo(o+n,0);}x.stroke();}
    else if(k==='wave'){x.lineWidth=Math.max(1,3*u);x.beginPath();for(let i=0;i<=n;i++){const y=n/2+Math.sin(i/n*Math.PI*2)*n*.22;i?x.lineTo(i,y):x.moveTo(i,y);}x.stroke();}
    else if(k==='cross'){const w=Math.max(1,3*u);x.fillRect(n/2-w/2,n*.25,w,n*.5);x.fillRect(n*.25,n/2-w/2,n*.5,w);}
    else if(k==='herring'){x.lineWidth=n*.14;x.beginPath();x.moveTo(0,n*.75);x.lineTo(n/2,n*.25);x.lineTo(n,n*.75);x.moveTo(0,n*1.75);x.lineTo(n/2,n*1.25);x.moveTo(0,-n*.25);x.lineTo(n/2,-n*.75);x.stroke();}
    else if(k==='diamond'){x.beginPath();x.moveTo(n/2,0);x.lineTo(n,n/2);x.lineTo(n/2,n);x.lineTo(0,n/2);x.closePath();x.lineWidth=Math.max(1,2*u);x.stroke();}
    else if(k==='paper'){const id=x.getImageData(0,0,n,n),d=id.data;let sd=12345;const rnd=()=>(sd=(sd*1103515245+12345)&0x7fffffff)/0x7fffffff;const cc=hexRgb(c1);
      for(let i=0;i<d.length;i+=4){const a=rnd();if(a>.82){d[i]=cc[0];d[i+1]=cc[1];d[i+2]=cc[2];d[i+3]=Math.round((a-.82)/.18*120);}}x.putImageData(id,0,0);}
    return t;}
  const IMG=new Map();
  function userImg(p){let im=IMG.get(p.url);if(im)return im.complete&&im.naturalWidth?im:null;im=new Image();IMG.set(p.url,im);
    im.onload=()=>{S.layers.forEach(l=>{if(l.fx&&l.fx.po&&l.fx.po.pat===p.id)l.fx.po={...l.fx.po,_v:(l.fx.po._v||0)+1};});dirty();};im.src=p.url;return null;}
  const pats=()=>(S.doc&&S.doc.pats)||[];
  function find(id){if(!id)return null;const b=BUILT.find(x=>x[0]===id||x[1]===id);if(b)return{id:b[0],name:b[1],built:true};return pats().find(p=>p.id===id||p.name===id)||null;}
  /* 給 styled() 和填滿用：r＝輸出像素／畫布像素 */
  function paintOf(ctx,q,r,at){const P=find(q.pat||'dots');if(!P)return null;const sc=(q.scale||100)/100*r;let t;
    if(P.built)t=tile(P.id,BASE*sc,q.c1||'#000000',q.c2||'transparent');else{const im=userImg(P);if(!im)return null;const w=Math.max(1,Math.round(im.naturalWidth*sc)),h=Math.max(1,Math.round(im.naturalHeight*sc));t=mk(w,h);t.getContext('2d').drawImage(im,0,0,w,h);}
    const pat=ctx.createPattern(t,'repeat');if(q.angle||at)pat.setTransform(new DOMMatrix().translate(at?at[0]:0,at?at[1]:0).rotate(q.angle||0));return pat;}
  /* 存 PSD 用：這個圖樣一格的畫布和大小（%） */
  async function forPsd(q,K){const P=find(q.pat||'dots');if(!P||q.angle%360)return null;const h=s=>{let a=2166136261,o='';for(let k=0;k<4;k++){for(let i=0;i<s.length;i++)a=Math.imul(a^s.charCodeAt(i)^k*31,16777619)>>>0;o+=a.toString(16).padStart(8,'0');}return o.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/,'$1-$2-$3-$4-$5');};
    if(P.built){const n=BASE*(q.scale||100)/100*K;return{id:h([P.id,n.toFixed(2),q.c1,q.c2].join('|')),name:P.name,scale:100,cv:tile(P.id,n,q.c1||'#000000',q.c2||'transparent')};}
    let im=userImg(P);if(!im){im=IMG.get(P.url);await im.decode().catch(()=>{});if(!im.naturalWidth)return null;}const cv=mk(im.naturalWidth,im.naturalHeight);cv.getContext('2d').drawImage(im,0,0);return{id:/^u[0-9a-f]{8}-/i.test(P.id)?P.id.slice(1):h(P.id+P.url.length),name:P.name,scale:Math.max(1,(q.scale||100)*K),cv};}
  window.psPatPaint=paintOf;
  FXD.po={on:false,pat:'dots',scale:100,angle:0,c1:'#000000',c2:'transparent',alpha:1,mode:'source-over'};
  const PLIST=[];const refreshList=()=>{PLIST.length=0;BUILT.forEach(b=>PLIST.push([b[0],b[1]]));pats().forEach(p=>PLIST.push([p.id,'我的：'+p.name]));};refreshList();
  FXUI.push(['po','圖樣覆蓋',[['pat','圖樣',PLIST],['c1','圖樣色（內建圖樣）'],['scale','大小（%）',10,800,1],['angle','角度',0,360,1],['mode','混合模式',BLENDS],['alpha','強度',0,100,100]]]);
  const _fs=fxSection;fxSection=function(){refreshList();return _fs.apply(this,arguments);};
  const _ss=setStyle;setStyle=function(l,name,on,params){if(name==='patternOverlay'||name==='po'){const o=fxGet(l,'po');o.on=on!==false;Object.assign(o,params||{});if(params&&params.pattern){const P=find(params.pattern);if(!P)throw new Error('沒有這個圖樣：'+params.pattern);o.pat=P.id;delete o.pattern;}return;}return _ss.apply(this,arguments);};
  /* 定義圖樣：選取範圍的外框（看得到的合成畫面），沒有選取＝目前圖層 */
  function define(name){let cv;if(S.selA){const m=selToCv(),b=alphaBox(m);if(!b)throw new Error('選取範圍是空的');const full=mk(S.doc.w,S.doc.h);renderDoc(full,1);cv=mk(b.w,b.h);const c=cv.getContext('2d');c.drawImage(full,-b.x,-b.y);c.globalCompositeOperation='destination-in';c.drawImage(m,-b.x,-b.y);}
    else{const l=sel();if(!l||l.type!=='image')throw new Error('先圈一塊選取範圍，或選一個圖片圖層');cv=mk(Math.max(1,Math.round(l.w)),Math.max(1,Math.round(l.h)));cv.getContext('2d').drawImage(l.bmp,0,0,cv.width,cv.height);}
    const k=Math.min(1,1024/Math.max(cv.width,cv.height));if(k<1){const c2=mk(Math.round(cv.width*k),Math.round(cv.height*k));c2.getContext('2d').drawImage(cv,0,0,c2.width,c2.height);cv=c2;}
    const id='u'+Date.now().toString(36),nm=String(name||('圖樣 '+(pats().length+1))).slice(0,40);S.doc={...S.doc,pats:[...pats(),{id,name:nm,url:cv.toDataURL('image/png'),w:cv.width,h:cv.height}]};refreshList();S._lbl='定義圖樣';return{id,name:nm,w:cv.width,h:cv.height};}
  function alphaBox(m){const w=m.width,h=m.height,d=m.getContext('2d').getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};}
  async function fill(a){const P=find(a.pattern||'dots');if(!P)throw new Error('沒有這個圖樣：'+a.pattern);const q={pat:P.id,scale:+a.scale||100,angle:+a.angle||0,c1:a.c1||S.brush.color,c2:a.c2||(a.transparent===false?S.brush.color2:'transparent')};
    if(!P.built){const im=userImg(P);if(!im)await new Promise(r=>{const i=IMG.get(P.url);i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true});});}
    let l;if(a.newLayer){const cv=mk(S.doc.w,S.doc.h);l=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,x:S.doc.w/2,y:S.doc.h/2,name:'圖樣 '+P.name});addAbove(l);S.sel=l.id;S.multi=[];}
    else{if(!S.layers.length||canPix(sel())||pixelFallback())l=pixelTarget(true);else needPix();}
    const k=l.bmp.width/l.w;editPixels(l,(c,cv)=>{const pp=paintOf(c,q,k);if(!pp)throw new Error('圖樣還沒讀好，再試一次');c.fillStyle=pp;c.fillRect(0,0,cv.width,cv.height);});S._lbl='填滿圖樣';return l.id;}
  function remove(id){const P=find(id);if(!P||P.built)throw new Error('只能刪自己定義的圖樣');S.doc={...S.doc,pats:pats().filter(p=>p.id!==P.id)};refreshList();S._lbl='刪除圖樣';}
  /* 介面：填滿圖樣對話框（縮圖格子） */
  function ui(){refreshList();const st=Object.assign({pattern:'dots',scale:100,angle:0,c1:S.brush.color,c2:S.brush.color2,transparent:true},JSON.parse(localStorage.getItem('raby_ps_pat')||'{}'),{newLayer:false});
    const dl=document.createElement('dialog');dl.className='patDlg';dl.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;padding:16px;width:420px';
    dl.innerHTML=`<h3 style="margin:0 0 10px">填滿圖樣</h3><div class="pg" style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;max-height:200px;overflow:auto"></div>
      <div style="display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;margin-top:10px">
      <span>大小</span><input type="range" data-k="scale" min="10" max="800" value="${st.scale}"><span>角度</span><input type="range" data-k="angle" min="0" max="360" value="${st.angle}">
      <span>顏色</span><span><input type="color" data-k="c1" value="${st.c1}"> 圖樣 <input type="color" data-k="c2" value="${st.c2}"> 底色 <label><input type="checkbox" data-k="transparent"${st.transparent?' checked':''}> 底透明</label></span>
      <span>放在</span><label><input type="checkbox" data-k="newLayer"${st.newLayer?' checked':''}> 新圖層（不改原圖）</label></div>
      <p style="font-size:11px;opacity:.7;margin:8px 0">${S.selA?'只會填在選取範圍裡。':''}內建圖樣用上面兩個顏色；自己定義的圖樣照原本的顏色。</p>
      <div style="display:flex;gap:8px;justify-content:space-between"><button data-def>把${S.selA?'選取範圍':'這個圖層'}定義成圖樣</button><span><button data-x>取消</button> <button data-ok class="pri">填滿</button></span></div>`;
    document.body.append(dl);const g=dl.querySelector('.pg');
    const draw=()=>{g.innerHTML='';PLIST.forEach(([id,nm])=>{const c=document.createElement('canvas');c.width=c.height=52;c.title=nm;c.style.cssText='width:52px;height:52px;border-radius:8px;cursor:pointer;background:#fff;outline:'+(id===st.pattern?'2px solid var(--acc,#4da3ff)':'1px solid #555');
      const x=c.getContext('2d');const pp=paintOf(x,{pat:id,scale:60,c1:st.c1,c2:st.transparent?'transparent':st.c2},1);if(pp){x.fillStyle=pp;x.fillRect(0,0,52,52);}c.onclick=()=>{st.pattern=id;draw();};
      if(id[0]==='u')c.oncontextmenu=e=>{e.preventDefault();rabyConfirm('刪除圖樣「'+nm.replace('我的：','')+'」？').then(ok=>{if(ok){try{remove(id);commit();if(st.pattern===id)st.pattern='dots';draw();}catch(er){toast(er.message);}}});};g.append(c);});};
    const rd=()=>dl.querySelectorAll('[data-k]').forEach(e=>{st[e.dataset.k]=e.type==='checkbox'?e.checked:e.type==='range'?+e.value:e.value;});
    dl.addEventListener('input',()=>{rd();draw();});draw();setTimeout(draw,300);
    dl.querySelector('[data-x]').onclick=()=>{dl.close();dl.remove();};
    dl.querySelector('[data-def]').onclick=async()=>{const nm=await rabyAsk('圖樣名字',(S.selA?'選取':'圖層')+' 圖樣');if(nm==null)return;try{const r=define(nm);commit();st.pattern=r.id;draw();toast('已定義圖樣「'+r.name+'」（'+r.w+'×'+r.h+'）');}catch(e){toast(e.message);}};
    dl.querySelector('[data-ok]').onclick=async()=>{rd();localStorage.setItem('raby_ps_pat',JSON.stringify(st));try{await fill(st);commit();buildLayers&&buildLayers();buildProps();toast('已填滿圖樣');}catch(e){toast(e.message);}dl.close();dl.remove();};
    dl.addEventListener('keydown',e=>e.stopPropagation());dl.showModal();}
  window.psPattern={forPsd,refresh:refreshList,ui,fill,define,remove,list:()=>PLIST.map(([id,name])=>({id,name}))};
  /* 按鈕：選取工具區（有選取時）＋沒選圖層時的畫布區＋圖片圖層屬性 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const P=$('#props');if(!P)return;const l=sel();if(l&&!['image'].includes(l.type))return;
    const b=el('div','btns');b.append(uiBtn('填滿圖樣…',ui,'用圓點、條紋、格線等圖樣（或自己定義的）填滿，有選取範圍只填裡面'));P.append(el('h4','','圖樣'),b);};
  reg('pattern.fill','填滿圖樣（有選取範圍只填裡面）','pattern（dots、stripes、grid、checker、diag、wave、cross、herring、diamond、paper 或自己定義的名字）, scale（%）, angle, c1, c2, transparent（底透明，預設 true）, newLayer（true＝放在新圖層，預設畫在目前圖層）',a=>fill(a||{}).then(id=>{commit();buildLayers&&buildLayers();buildProps();return id;}));
  reg('pattern.define','把選取範圍（沒有就目前圖層）定義成圖樣','name',a=>define(a&&a.name));
  reg('pattern.delete','刪除自己定義的圖樣','pattern（名字或 id）',a=>remove(a.pattern));
  reg('pattern.list','列出圖樣','',()=>window.psPattern.list());
})();
/* v197 多色漸層＋漸層預設＋角度／菱形（像影像軟體的漸層編輯器，做法自己寫）：GR.mode='stops' 時用 GR.stops=[[位置0-1,色碼,不透明0-1]]。
   上方漸層選項多「顏色」預設（日落、海洋、金屬…，自己調的色）＋自訂多色，色條編輯器：點色條加色標、拖色標改位置、點兩下改顏色、拖出色條或右鍵刪；可存成自己的預設（localStorage raby-ps-grads）。
   形狀多「角度」（繞起點一圈，createConicGradient）和「菱形」（|dx|+|dy|，在畫布大小的暫存上算再貼）。遮罩上畫漸層照舊（只用前景／透明）。 */
(function(){
  const PRE=[['日落',[[0,'#2b1055',1],[.45,'#d53369',1],[1,'#ffcc70',1]]],['海洋',[[0,'#0b3866',1],[.5,'#1d8fbd',1],[1,'#a8f0e8',1]]],['金屬金',[[0,'#7a5a1e',1],[.3,'#f6e27a',1],[.5,'#c9a14a',1],[.75,'#fff3b0',1],[1,'#8a6420',1]]],
    ['銀色',[[0,'#6d6f73',1],[.35,'#f2f3f5',1],[.55,'#a9acb2',1],[.8,'#ffffff',1],[1,'#7b7e84',1]]],['彩虹',[[0,'#ff3b3b',1],[.2,'#ffb02e',1],[.4,'#ffee3b',1],[.6,'#36d66b',1],[.8,'#2f8cff',1],[1,'#9b4dff',1]]],
    ['霓虹',[[0,'#ff2bd6',1],[.5,'#7b2bff',1],[1,'#00e5ff',1]]],['粉霧',[[0,'#fde2e4',1],[.5,'#fad2e1',1],[1,'#e2ece9',1]]],['森林',[[0,'#0f2f1f',1],[.55,'#3a7d44',1],[1,'#cde77f',1]]],
    ['黑到透明',[[0,'#000000',1],[1,'#000000',0]]],['白光暈',[[0,'#ffffff',1],[.4,'#ffffff',.6],[1,'#ffffff',0]]]];
  const user=()=>{try{return JSON.parse(localStorage.getItem('raby-ps-grads')||'[]');}catch(e){return[];}};
  const allPre=()=>PRE.concat(user().map(u=>[u.name,u.stops,1]));
  GR.stops=GR.stops||PRE[0][1].map(s=>s.slice());
  const norm=st=>{const a=(st||[]).map(s=>[Math.max(0,Math.min(1,+s[0]||0)),/^#[0-9a-f]{6}$/i.test(s[1])?s[1]:'#000000',s[2]==null?1:Math.max(0,Math.min(1,+s[2]))]).sort((x,y)=>x[0]-y[0]);if(a.length<2)throw new Error('至少要 2 個色標');return a;};
  function lutOf(st,smooth){const L=[];for(let i=0;i<256;i++){const t=i/255;let j=0;while(j<st.length-1&&st[j+1][0]<t)j++;const A=st[Math.min(j,st.length-1)],B=st[Math.min(j+1,st.length-1)];
      let u=B[0]>A[0]?Math.max(0,Math.min(1,(t-A[0])/(B[0]-A[0]))):t<=A[0]?0:1;if(smooth!==false)u=u*u*(3-2*u);const a=hexRgb(A[1]),b=hexRgb(B[1]);L.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u,A[2]+(B[2]-A[2])*u]);}return L;}
  const css=q=>`rgba(${q[0]|0},${q[1]|0},${q[2]|0},${q[3].toFixed(3)})`;
  const fill=(g,L,rev)=>{for(let i=0;i<=32;i++){const t=i/32;g.addColorStop(t,css(L[Math.round((rev?1-t:t)*255)]));}};
  const _ag=applyGradient;applyGradient=function(p0,p1,o){o=Object.assign({},GR,o||{});const l0=sel(),onMask=!!(S.maskEdit&&l0&&psMask.of(l0));
    const multi=o.mode==='stops'||Array.isArray(o.stops)&&o.useStops,special=o.type==='angle'||o.type==='diamond';if(onMask||(!multi&&!special))return _ag.apply(this,arguments);
    const l=pixelTarget(true);if(!l)return;let st;if(multi)st=norm(o.stops);else{const c1=o.c1||S.brush.color,c2=o.mode==='clear'?c1:(o.c2||S.brush.color2);st=[[0,c1,1],[1,c2,o.mode==='clear'?0:1]];}
    const L=lutOf(st,o.smooth),r=Math.hypot(p1.x-p0.x,p1.y-p0.y)||1;
    editPixels(l,c=>{docT(c,l);c.globalAlpha=clamp((o.op==null?100:o.op)/100,0,1);let g;
      if(o.type==='diamond'){const W=S.doc.w,H=S.doc.h,k=Math.min(1,2000/Math.max(W,H)),w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k)),t=mk(w,h),x=t.getContext('2d'),id=x.createImageData(w,h),d=id.data;
        const ang=Math.atan2(p1.y-p0.y,p1.x-p0.x),ca=Math.cos(-ang),sa=Math.sin(-ang);for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++){const dx=xx/k-p0.x,dy=y/k-p0.y,u=dx*ca-dy*sa,v=dx*sa+dy*ca,q=Math.min(255,Math.round((Math.abs(u)+Math.abs(v))/r*255)),e=L[q],i=(y*w+xx)*4;d[i]=e[0];d[i+1]=e[1];d[i+2]=e[2];d[i+3]=e[3]*255;}
        x.putImageData(id,0,0);c.imageSmoothingQuality='high';c.drawImage(t,0,0,W,H);return;}
      if(o.type==='angle'){g=c.createConicGradient(Math.atan2(p1.y-p0.y,p1.x-p0.x),p0.x,p0.y);fill(g,L);}
      else if(o.type==='radial'){g=c.createRadialGradient(p0.x,p0.y,0,p0.x,p0.y,r);fill(g,L);}
      else if(o.type==='reflect'){g=c.createLinearGradient(2*p0.x-p1.x,2*p0.y-p1.y,p1.x,p1.y);for(let i=0;i<=32;i++){const t=i/32;g.addColorStop(t,css(L[Math.round(Math.abs(t*2-1)*255)]));}}
      else{g=c.createLinearGradient(p0.x,p0.y,p1.x,p1.y);fill(g,L);}c.fillStyle=g;c.fillRect(-1e5,-1e5,2e5,2e5);});
    S._lbl=multi?'多色漸層':'漸層';commit();buildProps();};
  /* 上方選項：形狀多兩種、顏色多預設和自訂 */
  const gt=$('#grType'),gm=$('#grMode');if(gt){gt.append(new Option('角度（繞一圈）','angle'),new Option('菱形','diamond'));}
  const bar=document.createElement('canvas');bar.width=180;bar.height=18;bar.id='grBar';bar.title='點色條加色標；拖色標移動；點兩下改顏色；拖出去或右鍵刪掉';bar.style.cssText='display:none;border-radius:6px;cursor:copy;vertical-align:middle;border:1px solid var(--line,#555)';
  const saveB=el('button','','存');saveB.title='把目前的多色漸層存成預設';saveB.style.display='none';
  function fillMode(){if(!gm)return;const v=GR.mode==='stops'?'stops:'+(GR.pre||''):GR.mode;gm.innerHTML='';gm.append(new Option('前景色 → 背景色','fgbg'),new Option('前景色 → 透明','clear'));const og=document.createElement('optgroup');og.label='多色預設';allPre().forEach(([n])=>og.append(new Option(n,'stops:'+n)));gm.append(og,new Option('自訂多色…','stops:'));
    gm.value=[...gm.options].some(o=>o.value===v)?v:GR.mode==='stops'?'stops:':GR.mode;bar.style.display=GR.mode==='stops'?'inline-block':'none';saveB.style.display=GR.mode==='stops'?'inline-block':'none';drawBar();}
  function drawBar(){const x=bar.getContext('2d'),W=bar.width,H=bar.height;x.clearRect(0,0,W,H);for(let i=0;i<W;i+=6)for(let j=0;j<H;j+=6){x.fillStyle=((i+j)/6)%2?'#bbb':'#fff';x.fillRect(i,j,6,6);}
    let st;try{st=norm(GR.stops);}catch(e){return;}const L=lutOf(st,GR.smooth);for(let i=0;i<W;i++){x.fillStyle=css(L[Math.round(i/(W-1)*255)]);x.fillRect(i,0,1,H-6);}
    st.forEach(s=>{const px=s[0]*(W-1);x.fillStyle=s[1];x.strokeStyle='#000';x.beginPath();x.moveTo(px,H-8);x.lineTo(px-5,H);x.lineTo(px+5,H);x.closePath();x.fill();x.stroke();});}
  if(gm){gm.onchange=e=>{const v=e.target.value;e.target.blur();if(v.startsWith('stops:')){GR.mode='stops';const n=v.slice(6);const p=allPre().find(q=>q[0]===n);if(p){GR.stops=p[1].map(s=>s.slice());GR.pre=n;}else GR.pre='';}else{GR.mode=v;GR.pre='';}fillMode();};
    gm.after(bar,saveB);fillMode();}
  const posOf=e=>{const r=bar.getBoundingClientRect();return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));};
  bar.addEventListener('pointerdown',e=>{e.preventDefault();const t=posOf(e),W=bar.getBoundingClientRect().width;let i=GR.stops.findIndex(s=>Math.abs(s[0]-t)*W<6);
    if(e.button===2){if(i>=0&&GR.stops.length>2){GR.stops.splice(i,1);GR.pre='';fillMode();}return;}
    if(i<0){const L=lutOf(norm(GR.stops),GR.smooth),q=L[Math.round(t*255)];const hx='#'+[q[0],q[1],q[2]].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');GR.stops.push([t,hx,q[3]]);GR.stops.sort((a,b)=>a[0]-b[0]);i=GR.stops.findIndex(s=>s[0]===t);GR.pre='';fillMode();}
    const s=GR.stops[i];bar.setPointerCapture(e.pointerId);const y0=e.clientY;
    const mv=ev=>{s[0]=posOf(ev);if(Math.abs(ev.clientY-y0)>30&&GR.stops.length>2){bar.style.opacity=.5;}else bar.style.opacity=1;GR.pre='';drawBar();};
    const up=ev=>{bar.removeEventListener('pointermove',mv);bar.removeEventListener('pointerup',up);bar.style.opacity=1;if(Math.abs(ev.clientY-y0)>30&&GR.stops.length>2)GR.stops.splice(GR.stops.indexOf(s),1);GR.stops.sort((a,b)=>a[0]-b[0]);fillMode();};
    bar.addEventListener('pointermove',mv);bar.addEventListener('pointerup',up);});
  bar.addEventListener('contextmenu',e=>e.preventDefault());
  bar.addEventListener('dblclick',e=>{const t=posOf(e),W=bar.getBoundingClientRect().width;const s=GR.stops.find(q=>Math.abs(q[0]-t)*W<8);if(!s)return;const inp=document.createElement('input');inp.type='color';inp.value=s[1];inp.style.cssText='position:fixed;left:-99px;top:0;opacity:0';document.body.append(inp);
    inp.addEventListener('input',()=>{s[1]=inp.value;GR.pre='';drawBar();});inp.addEventListener('change',()=>{inp.remove();fillMode();});inp.click();});
  saveB.onclick=async()=>{const n=await rabyAsk('漸層預設名字','我的漸層');if(!n)return;const u=user().filter(x=>x.name!==n);u.push({name:n,stops:norm(GR.stops)});localStorage.setItem('raby-ps-grads',JSON.stringify(u));GR.pre=n;fillMode();toast('已存成漸層預設「'+n+'」');};
  /* 漸層工具時把不相關的選項（筆刷大小、硬度、魔術棒）藏起來，色條才放得下 */
  const hideFor=()=>{const on=S.tool==='grad';['oSize','oOp','oHard','oTol','oCont'].forEach(id=>{const e=$('#'+id),lb=e&&e.closest('label');if(lb)lb.style.display=on?'none':'';});const sp=$('#opt .sep');if(sp)sp.style.display=on?'none':'';};
  const _st2=setTool;setTool=function(t){_st2.apply(this,arguments);hideFor();};
  window.psGrad={presets:()=>allPre().map(p=>p[0]),lutOf};
  reg('gradient.stops','設定漸層工具的顏色（多色預設或自訂色標）','preset（日落、海洋、金屬金、銀色、彩虹、霓虹、粉霧、森林、黑到透明、白光暈或自己存的）, stops（[[位置0-1,"#色碼",不透明0-1]…]）, type（linear radial reflect angle diamond）, mode（fgbg clear 回到兩色）',a=>{a=a||{};
    if(a.preset){const p=allPre().find(q=>q[0]===a.preset);if(!p)throw new Error('沒有這個漸層預設：'+a.preset);GR.stops=p[1].map(s=>s.slice());GR.mode='stops';GR.pre=a.preset;}
    if(a.stops){GR.stops=norm(a.stops);GR.mode='stops';GR.pre='';}if(a.mode==='fgbg'||a.mode==='clear')GR.mode=a.mode;if(a.type){GR.type=a.type;if(gt)gt.value=a.type;}fillMode();return{mode:GR.mode,type:GR.type,stops:GR.stops};});
})();
/* v203 曲線編輯器（像影像軟體的曲線面板，做法自己寫）：曲線調整圖層原本只有 5 個滑桿，現在是可以自由加點的曲線圖。
   資料用原本 PSD 曲線的格式 p.pts={0:RGB,1:紅,2:綠,3:藍：[[輸入,輸出]…]}（adjustCanvas 已經會算：自然三次樣條，先各色再 RGB），第一次動就把 5 個滑桿換成點。
   圖上：點線＝加點並拖、拖點＝移動（不能越過左右的點）、往外拖出去＝刪點（兩端不能刪）、點兩下＝刪點；後面是下面圖層的明暗分佈（直方圖）。
   「在畫面上點」：按了之後在照片上按住上下拖＝那個亮度的點往上（變亮）往下（變暗），跟專業軟體的目標調整工具一樣。現成：加對比、柔和對比、提亮、壓暗、褪色、反相、交叉沖印。 */
(function(){
  const CH=[['0','RGB'],['1','紅'],['2','綠'],['3','藍']],COL={0:'#e8e8e8',1:'#ff5b5b',2:'#4fdc6a',3:'#5aa0ff'};
  const PRE={S:['加對比',{0:[[0,0],[64,48],[192,208],[255,255]]}],soft:['柔和對比',{0:[[0,0],[64,58],[192,198],[255,255]]}],lift:['提亮',{0:[[0,0],[128,160],[255,255]]}],dark:['壓暗',{0:[[0,0],[128,98],[255,255]]}],
    fade:['褪色（黑色變灰）',{0:[[0,34],[96,104],[255,240]]}],inv:['反相',{0:[[0,255],[255,0]]}],xpro:['交叉沖印',{1:[[0,0],[70,50],[190,215],[255,255]],2:[[0,0],[70,55],[190,205],[255,255]],3:[[0,40],[128,128],[255,210]]}]};
  S.cvCh=S.cvCh||'0';let pick=false;
  const fromSliders=p=>({0:[[0,p.y0],[64,p.y1],[128,p.y2],[192,p.y3],[255,p.y4]]});
  const ptsOf=l=>{const p=l.adj.p;return p.pts&&Object.keys(p.pts).length?p.pts:fromSliders(p);};
  const chArr=(pts,ch)=>(pts[ch]&&pts[ch].length>=2?pts[ch]:[[0,0],[255,255]]).map(q=>q.slice()).sort((a,b)=>a[0]-b[0]);
  function setPts(l,pts,live){const clean={};for(const k in pts){const a=pts[k];if(!(a.length===2&&a[0][0]===0&&a[0][1]===0&&a[1][0]===255&&a[1][1]===255))clean[k]=a.map(q=>[Math.round(q[0]),Math.round(q[1])]);}
    if(!Object.keys(clean).length)clean[0]=[[0,0],[255,255]];l.adj.p={...l.adj.p,pts:clean};dirty();if(!live){S._lbl='曲線';commit();}}
  const evalCh=(a,x)=>{const s=natSpline(a.map(q=>q[0]/255),a.map(q=>q[1]/255));return Math.max(0,Math.min(255,s(x/255)*255));};
  function histOf(l){try{const v=l.visible;l.visible=false;const k=Math.min(1,320/Math.max(S.doc.w,S.doc.h)),w=Math.max(1,Math.round(S.doc.w*k)),h=Math.max(1,Math.round(S.doc.h*k)),s=mk(w,h);renderDoc(s,k);l.visible=v;
      const d=s.getContext('2d').getImageData(0,0,w,h).data,H=[new Float32Array(256),new Float32Array(256),new Float32Array(256),new Float32Array(256)];
      for(let i=0;i<d.length;i+=4){if(d[i+3]<8)continue;H[1][d[i]]++;H[2][d[i+1]]++;H[3][d[i+2]]++;H[0][Math.round(d[i]*.299+d[i+1]*.587+d[i+2]*.114)]++;}return{H,small:s};}catch(e){return null;}}
  function editor(l){const box=el('div','cvEd');box.style.cssText='margin:6px 0 8px';const top=el('div');top.style.cssText='display:flex;gap:4px;margin-bottom:6px;align-items:center';
    CH.forEach(([k,n])=>{const b=el('button','',n);b.style.cssText='padding:2px 8px;'+(S.cvCh===k?'outline:2px solid '+COL[k]:'');b.onclick=()=>{S.cvCh=k;buildProps();};top.append(b);});
    const pk=el('button','',pick?'● 在畫面上拖':'在畫面上點');pk.title='按了之後在照片上按住上下拖：那個亮度往上＝變亮、往下＝變暗';pk.style.cssText='margin-left:auto;padding:2px 8px;'+(pick?'background:var(--acc,#4da3ff);color:var(--onacc,#fff)':'');pk.onclick=()=>{pick=!pick;buildProps();toast(pick?'在照片上按住上下拖，調整那裡的亮度':'已關掉在畫面上調');};top.append(pk);box.append(top);
    const SZ=232,cv=el('canvas');cv.width=SZ*2;cv.height=SZ*2;cv.style.cssText=`width:${SZ}px;height:${SZ}px;border-radius:10px;background:#161616;touch-action:none;cursor:crosshair;display:block`;box.append(cv);
    const hi=histOf(l),x=cv.getContext('2d'),K=2,P=8,G=SZ-P*2,px=v=>(P+v/255*G)*K,py=v=>(P+(1-v/255)*G)*K,inv=(X,Y)=>[(X/K-P)/G*255,(1-(Y/K-P)/G)*255];
    function draw(){x.clearRect(0,0,cv.width,cv.height);x.strokeStyle='#333';x.lineWidth=1;for(let i=0;i<=4;i++){x.beginPath();x.moveTo(px(i*63.75),py(0));x.lineTo(px(i*63.75),py(255));x.stroke();x.beginPath();x.moveTo(px(0),py(i*63.75));x.lineTo(px(255),py(i*63.75));x.stroke();}
      if(hi){const h=hi.H[+S.cvCh];let mx=0;for(let i=2;i<254;i++)mx=Math.max(mx,h[i]);x.fillStyle=S.cvCh==='0'?'#ffffff22':COL[S.cvCh]+'33';for(let i=0;i<256;i++){const v=Math.min(1,h[i]/(mx||1));x.fillRect(px(i),py(v*255),G*K/256+1,py(0)-py(v*255));}}
      x.strokeStyle='#555';x.setLineDash([4,4]);x.beginPath();x.moveTo(px(0),py(0));x.lineTo(px(255),py(255));x.stroke();x.setLineDash([]);
      const pts=ptsOf(l);for(const [k] of CH){if(k===S.cvCh||!pts[k])continue;const a=chArr(pts,k);x.strokeStyle=COL[k]+'66';x.lineWidth=2;x.beginPath();for(let i=0;i<=255;i+=3){const yy=evalCh(a,i);i?x.lineTo(px(i),py(yy)):x.moveTo(px(i),py(yy));}x.stroke();}
      const a=chArr(pts,S.cvCh);x.strokeStyle=COL[S.cvCh];x.lineWidth=3;x.beginPath();for(let i=0;i<=255;i++){const yy=evalCh(a,i);i?x.lineTo(px(i),py(yy)):x.moveTo(px(i),py(yy));}x.stroke();
      a.forEach(q=>{x.fillStyle='#111';x.strokeStyle=COL[S.cvCh];x.lineWidth=3;x.beginPath();x.rect(px(q[0])-7,py(q[1])-7,14,14);x.fill();x.stroke();});}
    draw();
    const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*K,(e.clientY-r.top)*K];};
    cv.addEventListener('pointerdown',e=>{e.preventDefault();const[X,Y]=at(e);let a=chArr(ptsOf(l),S.cvCh),i=a.findIndex(q=>Math.hypot(px(q[0])-X,py(q[1])-Y)<16);
      if(i<0){const[vx]=inv(X,Y);if(vx<=0||vx>=255)return;const vy=evalCh(a,vx);a.push([vx,vy]);a.sort((p,q)=>p[0]-q[0]);i=a.findIndex(q=>q[0]===vx);}
      cv.setPointerCapture(e.pointerId);const end=i===0||i===a.length-1;let gone=false;
      const mv=ev=>{const[X2,Y2]=at(ev);let[vx,vy]=inv(X2,Y2);const out=!end&&(vy<-30||vy>285||vx<-30||vx>285);gone=out;const lo=i>0?a[i-1][0]+1:0,hiX=i<a.length-1?a[i+1][0]-1:255;
        const b=a.map(q=>q.slice());if(out)b.splice(i,1);else b[i]=[Math.max(lo,Math.min(hiX,vx)),Math.max(0,Math.min(255,vy))];const pts={...ptsOf(l),[S.cvCh]:b};setPts(l,pts,true);draw();};
      const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);S._lbl=gone?'曲線刪點':'曲線';commit();draw();};
      cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);mv(e);});
    cv.addEventListener('dblclick',e=>{const[X,Y]=at(e);const a=chArr(ptsOf(l),S.cvCh),i=a.findIndex(q=>Math.hypot(px(q[0])-X,py(q[1])-Y)<16);if(i>0&&i<a.length-1){a.splice(i,1);setPts(l,{...ptsOf(l),[S.cvCh]:a});draw();}});
    const pr=el('select');pr.append(new Option('現成曲線…',''));Object.entries(PRE).forEach(([k,v])=>pr.append(new Option(v[0],k)));pr.onchange=()=>{const v=PRE[pr.value];pr.blur();if(!v)return;S._lbl='曲線：'+v[0];setPts(l,JSON.parse(JSON.stringify(v[1])));buildProps();};
    const rs=uiBtn('這個顏色歸零',()=>{const p={...ptsOf(l)};delete p[S.cvCh];setPts(l,p);buildProps();}),ra=uiBtn('全部歸零',()=>{setPts(l,{0:[[0,0],[255,255]]});buildProps();});
    const row=el('div');row.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:6px';row.append(pr,rs,ra);box.append(row);
    const t=el('p','','點線加點、拖點調整、拖出框外或點兩下刪點。往上＝變亮，往下＝變暗；S 形＝加對比。');t.style.cssText='color:var(--mut);font-size:11px;margin:4px 0 0';box.append(t);box._hi=hi;return box;}
  const _as=adjSection;adjSection=function(P,l){const n0=P.children.length;const r=_as.apply(this,arguments);if(l.adj.k!=='cv')return r;
    const added=[...P.children].slice(n0);const NAMES=['最暗','暗部','中間','亮部','最亮'];
    for(const e of added){const lb=e.querySelector&&e.querySelector(':scope>label');if(e.classList&&e.classList.contains('row')&&lb&&NAMES.includes(lb.textContent))e.style.display='none';if(e.tagName==='P'&&/從 PSD 帶進來/.test(e.textContent))e.style.display='none';if(e.tagName==='BUTTON'&&/改用簡易曲線/.test(e.textContent))e.style.display='none';}
    const tip=added.find(e=>e.tagName==='P');const ed=editor(l);if(tip)tip.after(ed);else P.append(ed);return r;};
  /* 在畫面上拖 */
  view.parentNode.addEventListener('pointerdown',e=>{if(!pick||e.button!==0||e.target!==view)return;const l=sel();if(!l||l.type!=='adjust'||l.adj.k!=='cv'){pick=false;return;}e.stopPropagation();e.preventDefault();
    const d=toDoc(e),hi=document.querySelector('.cvEd')&&document.querySelector('.cvEd')._hi;let v=128;if(hi){const s=hi.small,sx=Math.max(0,Math.min(s.width-1,Math.floor(d.x/S.doc.w*s.width))),sy=Math.max(0,Math.min(s.height-1,Math.floor(d.y/S.doc.h*s.height))),q=s.getContext('2d').getImageData(sx,sy,1,1).data;v=S.cvCh==='0'?q[0]*.299+q[1]*.587+q[2]*.114:q[+S.cvCh-1];}
    v=Math.max(2,Math.min(253,v));const a0=chArr(ptsOf(l),S.cvCh);let i=a0.findIndex(q=>Math.abs(q[0]-v)<6);if(i<0){a0.push([v,evalCh(a0,v)]);a0.sort((p,q)=>p[0]-q[0]);i=a0.findIndex(q=>q[0]===v);}const y0=a0[i][1],cy=e.clientY;
    const mv=ev=>{const b=a0.map(q=>q.slice());b[i]=[b[i][0],Math.max(0,Math.min(255,y0+(cy-ev.clientY)*.6))];setPts(l,{...ptsOf(l),[S.cvCh]:b},true);};
    const up=()=>{window.removeEventListener('pointermove',mv,true);window.removeEventListener('pointerup',up,true);S._lbl='曲線（在畫面上調）';commit();buildProps();};window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);},true);
  reg('adjustLayer.curve','設定曲線調整圖層的點','layer（不給＝選取的曲線圖層）, channel（rgb、red、green、blue）, points（[[輸入,輸出]…] 0-255）, preset（S、soft、lift、dark、fade、inv、xpro）, reset（true）',a=>{a=a||{};const l=a.layer!=null?S.layers.find(q=>q.id===a.layer||q.name===a.layer):sel();if(!l||l.type!=='adjust'||l.adj.k!=='cv')throw new Error('先選一個曲線調整圖層（adjustLayer.add kind:"cv"）');
    if(a.reset){setPts(l,{0:[[0,0],[255,255]]});return ptsOf(l);}if(a.preset){const v=PRE[a.preset];if(!v)throw new Error('沒有這個現成曲線');S._lbl='曲線：'+v[0];setPts(l,JSON.parse(JSON.stringify(v[1])));return ptsOf(l);}
    const ch={rgb:'0',red:'1',green:'2',blue:'3','0':'0','1':'1','2':'2','3':'3'}[String(a.channel||'rgb')];if(!ch)throw new Error('channel 要 rgb、red、green、blue');if(!Array.isArray(a.points)||a.points.length<2)throw new Error('points 至少 2 個點');
    setPts(l,{...ptsOf(l),[ch]:a.points.map(q=>[Math.max(0,Math.min(255,+q[0])),Math.max(0,Math.min(255,+q[1]))]).sort((p,q)=>p[0]-q[0])});buildProps();return ptsOf(l);});
})();

/* v209 PS 裁切工具升級（學 Photoshop 裁切的做法）：選裁切工具就出現整張大小的框，8 個控制點拖曳改大小、框裡拖曳移動、框外拖曳旋轉（拉正歪的照片），
   比例（自由、原比例、1:1、4:5、3:4、2:3、16:9、9:16、自訂寬高），三分線，Enter 套用、Esc 取消。
   S.crop={x,y,w,h,a}（a＝框的角度，度）。有角度時：所有圖層照框中心反轉 a 度（位置、rot、調整圖層的 amask），再照框切，畫布外的地方是空的（背景色）。 */
var drawCrop;
(function(){
  const RAT=[['free','自由'],['orig','原比例'],['1:1','1:1 正方'],['4:5','4:5 直式貼文'],['3:4','3:4'],['2:3','2:3'],['9:16','9:16 限動'],['16:9','16:9 橫幅'],['3:2','3:2'],['custom','自訂寬高（像素）']];
  S.cropR=S.cropR||'free';let custom={w:1080,h:1350};
  const ratio=()=>{const r=S.cropR;if(r==='free')return null;if(r==='orig')return S.doc.w/S.doc.h;if(r==='custom')return custom.w/custom.h;const[a,b]=r.split(':').map(Number);return a/b;};
  const D2R=Math.PI/180;
  function local(c,p){const cx=c.x+c.w/2,cy=c.y+c.h/2,a=-(c.a||0)*D2R,dx=p.x-cx,dy=p.y-cy;return{x:dx*Math.cos(a)-dy*Math.sin(a),y:dx*Math.sin(a)+dy*Math.cos(a)};}
  function world(c,u,v){const cx=c.x+c.w/2,cy=c.y+c.h/2,a=(c.a||0)*D2R;return{x:cx+u*Math.cos(a)-v*Math.sin(a),y:cy+u*Math.sin(a)+v*Math.cos(a)};}
  const HS=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
  function fitRatio(c,anchorU,anchorV){const R=ratio();if(!R)return c;let w=c.w,h=c.h;if(w/h>R)w=h*R;else h=w/R;return resizeAround(c,w,h,anchorU,anchorV);}
  function resizeAround(c,w,h,au,av){/* au/av＝固定的那一點（框內座標 -1..1） */const fx=world(c,au*c.w/2,av*c.h/2),n={...c,w,h};const nf=world({...n,x:0,y:0},au*w/2,av*h/2),cx0=w/2,cy0=h/2;
    /* 讓固定點不動：新中心＝固定點－(固定點相對中心的位移) */const a=(c.a||0)*D2R,ox=au*w/2,oy=av*h/2,ccx=fx.x-(ox*Math.cos(a)-oy*Math.sin(a)),ccy=fx.y-(ox*Math.sin(a)+oy*Math.cos(a));n.x=ccx-w/2;n.y=ccy-h/2;return n;}
  function initCrop(){const R=ratio();let w=S.doc.w,h=S.doc.h;if(R){if(w/h>R)w=h*R;else h=w/R;}S.crop={x:(S.doc.w-w)/2,y:(S.doc.h-h)/2,w,h,a:0};$('#cropBar').style.display='';syncBar();dirtyView=true;}
  drawCrop=function(c,W,H){const C=S.crop;const P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>toScr(world(C,u*C.w/2,v*C.h/2)));
    c.save();c.fillStyle='#000a';c.beginPath();c.rect(0,0,W,H);c.moveTo(P[0].x,P[0].y);for(let i=3;i>=1;i--)c.lineTo(P[i].x,P[i].y);c.closePath();c.fill('evenodd');
    c.strokeStyle='#fff';c.lineWidth=1.5;c.beginPath();P.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();
    c.strokeStyle='rgba(255,255,255,.45)';c.lineWidth=1;c.beginPath();for(const t of[-1/3,1/3]){let a=toScr(world(C,t*C.w,-C.h/2)),b=toScr(world(C,t*C.w,C.h/2));c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);a=toScr(world(C,-C.w/2,t*C.h));b=toScr(world(C,C.w/2,t*C.h));c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);}c.stroke();
    c.fillStyle='#fff';c.strokeStyle='#222';for(const[u,v]of HS){const p=toScr(world(C,u*C.w/2,v*C.h/2));c.fillRect(p.x-4,p.y-4,8,8);c.strokeRect(p.x-4,p.y-4,8,8);}
    c.font='12px sans-serif';c.fillStyle='#fff';const t=toScr(world(C,-C.w/2,-C.h/2));c.fillText(`${Math.round(C.w)} × ${Math.round(C.h)}`+(C.a?`　${(+C.a).toFixed(1)}°`:''),t.x+6,t.y-8);c.restore();};
  function syncBar(){const r=$('#cropRat');if(r)r.value=S.cropR;const a=$('#cropAng');if(a&&S.crop)a.value=(+(S.crop.a||0)).toFixed(1);const cw=$('#cropCW'),ch=$('#cropCH');if(cw){cw.hidden=ch.hidden=S.cropR!=='custom';$('#cropX').hidden=S.cropR!=='custom';cw.value=custom.w;ch.value=custom.h;}}
  // 上方選項
  const bar=$('#cropBar');if(bar&&!$('#cropRat')){const sel=document.createElement('select');sel.id='cropRat';sel.title='裁切比例';RAT.forEach(([v,t])=>sel.append(new Option(t,v)));
    const sw=document.createElement('button');sw.id='cropSwap';sw.textContent='⇄';sw.title='直橫對調';
    const cw=Object.assign(document.createElement('input'),{id:'cropCW',type:'number',min:1,max:20000,title:'寬（像素）'}),ch=Object.assign(document.createElement('input'),{id:'cropCH',type:'number',min:1,max:20000,title:'高（像素）'}),x=Object.assign(document.createElement('span'),{id:'cropX',textContent:'×'});cw.style.width=ch.style.width='70px';
    const al=Object.assign(document.createElement('label'),{textContent:' 角度 '}),ang=Object.assign(document.createElement('input'),{id:'cropAng',type:'number',step:.1,min:-45,max:45,title:'旋轉角度（拉正照片），也可以在框外拖曳'});ang.style.width='60px';
    const rs=Object.assign(document.createElement('button'),{id:'cropReset',textContent:'重設',title:'回到整張'});
    sel.onchange=()=>{S.cropR=sel.value;syncBar();if(S.crop)S.crop=fitRatio(S.crop,0,0);dirtyView=true;sel.blur();};
    sw.onclick=()=>{if(S.cropR==='custom'){custom={w:custom.h,h:custom.w};}else if(S.cropR.includes(':')){const[a,b]=S.cropR.split(':');const k=b+':'+a;if(!RAT.some(r=>r[0]===k)){const o=new Option(k,k);sel.add(o);RAT.push([k,k]);}S.cropR=k;}if(S.crop){const c=S.crop;S.crop=fitRatio(resizeAround(c,c.h,c.w,0,0),0,0);}syncBar();dirtyView=true;};
    const cust=()=>{custom={w:Math.max(1,+cw.value||1),h:Math.max(1,+ch.value||1)};if(S.crop)S.crop=fitRatio(S.crop,0,0);dirtyView=true;};cw.onchange=cust;ch.onchange=cust;
    ang.onchange=()=>{if(S.crop){S.crop={...S.crop,a:clamp(+ang.value||0,-45,45)};dirtyView=true;}ang.blur();};rs.onclick=()=>initCrop();
    bar.prepend(sel,sw,cw,x,ch,al,ang,rs);const css=document.createElement('style');css.textContent='#cropBar{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;flex-wrap:nowrap}#cropBar>*{flex:none;margin:0}#cropBar label{display:inline}#cropBar select{width:auto}';document.head.append(css);syncBar();}
  // 選裁切工具＝出現整張的框
  /* 裁切時上方只留裁切的選項（不然比例、角度被擠到看不到） */
  const optHide=on=>{const o=$('#opt');if(!o)return;for(const ch of o.children){if(ch.id==='cropBar')continue;if(on&&!ch.dataset.cropHid){ch.dataset.cropHid='1';ch.dataset.prevD=ch.style.display;ch.style.display='none';}else if(!on&&ch.dataset.cropHid){ch.style.display=ch.dataset.prevD||'';delete ch.dataset.cropHid;delete ch.dataset.prevD;}}};
  const _st=setTool;setTool=function(t){if(t!=='crop')optHide(false);_st.apply(this,arguments);if(t==='crop'&&!S.crop&&S.layers.length)initCrop();if(t==='crop'){optHide(true);if($('#cropBar'))$('#cropBar').style.display=S.crop?'':'none';}};
  // 拖曳
  view.addEventListener('pointerdown',e=>{if(S.tool!=='crop'||!S.crop||e.button!==0)return;const C0={...S.crop},p0=toDoc(e),L0=local(C0,p0),tol=(window.rabyTch?clamp(Math.min(C0.w,C0.h)*S.zoom/4,10,30):10)/S.zoom;
    let mode=null,hu=0,hv=0;for(const[u,v]of HS){if(Math.abs(L0.x-u*C0.w/2)<tol&&Math.abs(L0.y-v*C0.h/2)<tol){mode='size';hu=u;hv=v;break;}}
    if(!mode)mode=(Math.abs(L0.x)<=C0.w/2&&Math.abs(L0.y)<=C0.h/2)?'move':'rot';
    e.preventDefault();e.stopImmediatePropagation();view.setPointerCapture&&view.setPointerCapture(e.pointerId);const a0=Math.atan2(p0.y-(C0.y+C0.h/2),p0.x-(C0.x+C0.w/2));
    const mv=ev=>{const p=toDoc(ev);if(mode==='move'){S.crop={...C0,x:C0.x+p.x-p0.x,y:C0.y+p.y-p0.y};}
      else if(mode==='rot'){let d=(Math.atan2(p.y-(C0.y+C0.h/2),p.x-(C0.x+C0.w/2))-a0)/D2R;let a=(C0.a||0)+d;if(ev.shiftKey)a=Math.round(a/15)*15;a=clamp(a,-45,45);S.crop={...C0,a:Math.round(a*10)/10};}
      else{const L=local(C0,p);let w=C0.w,h=C0.h;if(hu)w=Math.max(4,hu*L.x+C0.w/2);if(hv)h=Math.max(4,hv*L.y+C0.h/2);
        let R=ratio();if(!R&&ev.shiftKey)R=C0.w/C0.h;if(R){if(hu&&hv){if(w/h>R)h=w/R;else w=h*R;}else if(hu)h=w/R;else w=h*R;}
        S.crop=resizeAround(C0,w,h,-hu,-hv);}
      syncBar();dirtyView=true;};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);S.crop={...S.crop,x:Math.round(S.crop.x),y:Math.round(S.crop.y),w:Math.max(1,Math.round(S.crop.w)),h:Math.max(1,Math.round(S.crop.h))};dirtyView=true;};
    addEventListener('pointermove',mv);addEventListener('pointerup',up);},true);
  view.addEventListener('pointermove',e=>{if(S.tool!=='crop'||!S.crop||e.buttons)return;const L=local(S.crop,toDoc(e)),tol=10/S.zoom;let cur='crosshair';
    for(const[u,v]of HS)if(Math.abs(L.x-u*S.crop.w/2)<tol&&Math.abs(L.y-v*S.crop.h/2)<tol){cur=(u*v>0?'nwse':u*v<0?'nesw':u?'ew':'ns')+'-resize';break;}
    if(cur==='crosshair')cur=(Math.abs(L.x)<=S.crop.w/2&&Math.abs(L.y)<=S.crop.h/2)?'move':(typeof ROT_CUR!=='undefined'?ROT_CUR:'alias');view.style.cursor=cur;});
  // 套用：有角度先把所有圖層反轉
  function rotateAll(cx,cy,deg){const a=-deg*D2R,ca=Math.cos(a),sa=Math.sin(a),W=S.doc.w,H=S.doc.h;
    const rcv=cv=>{if(!cv)return cv;const o=mk(cv.width,cv.height),g=o.getContext('2d'),k=cv.width/W;g.translate(cx*k,cy*k);g.rotate(a);g.translate(-cx*k,-cy*k);g.drawImage(cv,0,0);return o;};
    for(const l of S.layers){if(l.type==='group')continue;if(l.type==='adjust'){if(l.amask)l.amask=rcv(l.amask);continue;}const dx=l.x-cx,dy=l.y-cy;l.x=cx+dx*ca-dy*sa;l.y=cy+dx*sa+dy*ca;let r=(l.rot||0)+a;while(r>Math.PI)r-=2*Math.PI;while(r<=-Math.PI)r+=2*Math.PI;l.rot=r;}
    S.doc={...S.doc,guides:[]};S.selA=null;cache&&cache.clear&&cache.clear();}
  applyCrop=function(){const c=S.crop;if(!c)return;const cx=c.x+c.w/2,cy=c.y+c.h/2;if(c.a)rotateAll(cx,cy,c.a);
    const C={x:Math.round(cx-c.w/2),y:Math.round(cy-c.h/2),w:Math.max(1,Math.round(c.w)),h:Math.max(1,Math.round(c.h))};
    S.layers.forEach(l=>{if(l.amask){const m=mk(C.w,C.h);m.getContext('2d').drawImage(l.amask,-C.x,-C.y);l.amask=m;}l.x-=C.x;l.y-=C.y;});
    S.doc={...S.doc,w:C.w,h:C.h,guides:(S.doc.guides||[]).filter(()=>!c.a).map(g=>({...g,p:g.p-(g.o==='v'?C.x:C.y)}))};S.crop=null;
    let lb=c.a?'裁切並拉正':'裁切';if(S.cropR==='custom'&&(C.w!==custom.w||C.h!==custom.h)){scaleDoc(custom.w/C.w);S.doc={...S.doc,w:custom.w,h:custom.h};if(outK()>1)S.doc.ppi=S.doc.outPpi;lb='裁切成 '+custom.w+'×'+custom.h;}
    S._lbl=lb;setTool('move');commit();buildProps();fit();};
  reg('crop.apply','裁切（可旋轉拉正、可超出畫布）','x, y, w, h（像素，不給＝整張）, angle（度，正＝順時針轉框）, ratio（"1:1"、"4:5"…只給 ratio 時框照比例置中）',a=>{a=a||{};if(a.ratio){S.cropR=String(a.ratio);}
    if(a.w==null){S.crop=null;initCrop();}else{if(!a.ratio)S.cropR='free';syncBar();}if(a.w!=null)S.crop={x:+a.x||0,y:+a.y||0,w:+a.w,h:+a.h,a:0};if(a.angle!=null)S.crop.a=clamp(+a.angle,-45,45);applyCrop();return{w:S.doc.w,h:S.doc.h};});
  window.psCrop={init:initCrop,ratio,apply:()=>applyCrop()};
})();

/* v215 PS 模糊收藏館的「移軸模糊」和「光圈模糊」（學 Photoshop 模糊收藏館的做法）：智慧型濾鏡 tilt／iris，可改可關。
   位置用圖片的 %（跟著圖片走）。算法：先做兩層模糊（r/3、r），每點照「離清楚範圍多遠」的權重 t（smoothstep）在原圖→輕模糊→重模糊之間混，邊界是漸變的。
   濾鏡視窗開著時畫面上有控制線：移軸＝中心點（拖＝移動）、實線＝清楚範圍（拖＝變寬窄）、虛線＝漸變範圍；光圈＝中心點、外圈橢圓（拖＝改大小）、內圈虛線（拖＝清楚範圍）。 */
(function(){
  FILTERS.tilt={n:'移軸模糊（模型感，上下模糊、中間清楚）',g:'模糊',p:[['r','模糊強度（像素）',1,200,24,.5],['cx','中心 X（%）',0,100,50],['cy','中心 Y（%）',0,100,55],['ang','角度',-90,90,0],['focus','清楚範圍（高度 %）',0,80,10],['trans','漸變範圍（高度 %）',1,80,18]]};
  FILTERS.iris={n:'光圈模糊（中間清楚、四周模糊）',g:'模糊',p:[['r','模糊強度（像素）',1,200,24,.5],['cx','中心 X（%）',0,100,50],['cy','中心 Y（%）',0,100,50],['rx','寬（%）',2,150,40],['ry','高（%）',2,150,40],['ang','角度',-90,90,0],['focus','清楚範圍（%）',0,95,50]]};
  let EDIT=new WeakSet(),TT=0;const ss=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
  function weight(k,p,W,H){const cx=p.cx/100*W,cy=p.cy/100*H,a=(p.ang||0)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
    if(k==='tilt'){const f=p.focus/100*H,tr=Math.max(1,p.trans/100*H);return(x,y)=>{const d=Math.abs(-(x-cx)*sa+(y-cy)*ca);return ss((d-f)/tr);};}
    const rx=Math.max(1,p.rx/100*W/2),ry=Math.max(1,p.ry/100*H/2),fo=Math.min(.95,p.focus/100);return(x,y)=>{const u=(x-cx)*ca+(y-cy)*sa,v=-(x-cx)*sa+(y-cy)*ca,d=Math.sqrt((u/rx)**2+(v/ry)**2);return ss((d-fo)/(1-fo||.05));};}
  const _rf=runFilter;runFilter=function(src,k,p,res){if(k!=='tilt'&&k!=='iris')return _rf.apply(this,arguments);const W=src.width,H=src.height,r=Math.max(.5,p.r*res);
    const b1=blurCvF(src,r/3),b2=blurCvF(src,r),a0=(p.ang||0)*Math.PI/180,gu=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'tilt',tex:[b1,b2],u:{cc:[p.cx/100*W,p.cy/100*H,0],cs:[Math.cos(a0),Math.sin(a0),0],ir:k==='iris'?1:0,q:k==='tilt'?[p.focus/100*H,Math.max(1,p.trans/100*H),0,0]:[Math.min(.95,p.focus/100),1-Math.min(.95,p.focus/100)||.05,Math.max(1,p.rx/100*W/2),Math.max(1,p.ry/100*H/2)]}});if(gu)return gu;
    const get=c=>c.getContext('2d').getImageData(0,0,W,H).data,O=src.getContext('2d').getImageData(0,0,W,H),o=O.data,B1=get(b1),B2=get(b2),wf=weight(k,p,W,H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const t=wf(x+.5,y+.5);if(t<=0)continue;const i=(y*W+x)*4;let a,b,m;if(t<.5){a=o;b=B1;m=t*2;}else{a=B1;b=B2;m=(t-.5)*2;}
      for(let c=0;c<4;c++)o[i+c]=a[i+c]+(b[i+c]-a[i+c])*m;}
    const out=mk(W,H);out.getContext('2d').putImageData(O,0,0);return out;};
  // 濾鏡視窗開著時的畫面控制線
  const act=()=>{if(!fdlg)return null;const l=sel();if(!l||l.type!=='image'||!l.sf)return null;const f=l.sf.find(f=>EDIT.has(f));return f&&(f.k==='tilt'||f.k==='iris')?{l,f}:null;};
  const _fd=filterDialog;filterDialog=function(l,i,isNew){EDIT=new WeakSet();if(l.sf&&l.sf[i])EDIT.add(l.sf[i]);const r=_fd.apply(this,arguments);dirtyView=true;return r;};
  const B2S=(l,u,v)=>toScr(bmpToDoc(l,u/100*l.bmp.width,v/100*l.bmp.height));
  function shapes(A){const{l,f}=A,p=f.p,W=l.bmp.width,H=l.bmp.height,a=(p.ang||0)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),cx=p.cx/100*W,cy=p.cy/100*H,P=(x,y)=>toScr(bmpToDoc(l,x,y));
    if(f.k==='tilt'){const L=Math.hypot(W,H),seg=off=>{const ox=-sa*off,oy=ca*off;return[P(cx+ox-ca*L,cy+oy-sa*L),P(cx+ox+ca*L,cy+oy+sa*L)];};const fo=p.focus/100*H,tr=p.trans/100*H;
      return{c:P(cx,cy),lines:[{s:seg(0),k:'mid',dash:false,w:1},{s:seg(fo),k:'focus',sg:1},{s:seg(-fo),k:'focus',sg:-1},{s:seg(fo+tr),k:'trans',sg:1,dash:true},{s:seg(-fo-tr),k:'trans',sg:-1,dash:true}],n:{x:-sa,y:ca}};}
    const rx=p.rx/100*W/2,ry=p.ry/100*H/2,fo=p.focus/100,ell=(k)=>{const pts=[];for(let i=0;i<=64;i++){const t=i/64*Math.PI*2,u=Math.cos(t)*rx*k,v=Math.sin(t)*ry*k;pts.push(P(cx+u*ca-v*sa,cy+u*sa+v*ca));}return pts;};
    return{c:P(cx,cy),ells:[{pts:ell(1),k:'outer'},{pts:ell(fo),k:'inner',dash:true}]};}
  const _dp=drawPatch;drawPatch=function(c){try{const A=act();if(A){const sh=shapes(A);c.save();scrT(c);c.lineWidth=1.5;
      const st=(pts,dash)=>{c.setLineDash(dash?[6,5]:[]);c.strokeStyle='#000a';c.lineWidth=3;c.beginPath();pts.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));c.stroke();c.strokeStyle='#fff';c.lineWidth=1.5;c.stroke();};
      (sh.lines||[]).forEach(L=>st(L.s,L.dash));(sh.ells||[]).forEach(E=>st(E.pts,E.dash));c.setLineDash([]);c.fillStyle='#fff';c.strokeStyle='#000';c.beginPath();c.arc(sh.c.x,sh.c.y,7,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='#4da3ff';c.beginPath();c.arc(sh.c.x,sh.c.y,3,0,Math.PI*2);c.fill();c.restore();}}catch(e){}
    return _dp.apply(this,arguments);};
  function syncDlg(f){if(!fdlg)return;const def=FILTERS[f.k];fdlg.querySelectorAll('.row').forEach(r=>{const lb=r.querySelector('label');const a=lb&&def.p.find(x=>x[1]===lb.textContent);if(!a)return;r.querySelectorAll('input').forEach(i=>{if(i.type==='range'||i.type==='number')i.value=Math.round(f.p[a[0]]*10)/10;});});}
  const distSeg=(q,s)=>{const[a,b]=s,dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/L));return Math.hypot(q.x-a.x-t*dx,q.y-a.y-t*dy);};
  view.addEventListener('pointerdown',e=>{const A=act();if(!A||e.button)return;const r=view.getBoundingClientRect(),k=view.width/r.width,q={x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*k},sh=shapes(A);let hit=null;
    if(Math.hypot(q.x-sh.c.x,q.y-sh.c.y)<12*k)hit={k:'c'};
    else if(sh.lines){let best=9*k;for(const L of sh.lines){if(L.k==='mid')continue;const d=distSeg(q,L.s);if(d<best){best=d;hit=L;}}}
    else{let best=9*k;for(const E of sh.ells){for(let i=1;i<E.pts.length;i++){const d=distSeg(q,[E.pts[i-1],E.pts[i]]);if(d<best){best=d;hit=E;}}}}
    if(!hit)return;e.preventDefault();e.stopImmediatePropagation();const{l,f}=A,p0={...f.p},W=l.bmp.width,H=l.bmp.height;
    const toB=ev=>docToBmp(l,toDoc(ev));const s0=toB(e);
    const mv=ev=>{const b=toB(ev),dx=b.x-s0.x,dy=b.y-s0.y,a=(p0.ang||0)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
      if(hit.k==='c'){f.p.cx=clamp(p0.cx+dx/W*100,0,100);f.p.cy=clamp(p0.cy+dy/H*100,0,100);}
      else if(f.k==='tilt'){const cx=p0.cx/100*W,cy=p0.cy/100*H,d=Math.abs(-(b.x-cx)*sa+(b.y-cy)*ca)/H*100;if(hit.k==='focus')f.p.focus=clamp(d,0,80);else f.p.trans=clamp(d-p0.focus,1,80);}
      else{const cx=p0.cx/100*W,cy=p0.cy/100*H,u=(b.x-cx)*ca+(b.y-cy)*sa,v=-(b.x-cx)*sa+(b.y-cy)*ca;
        if(hit.k==='outer'){const u0=(s0.x-cx)*ca+(s0.y-cy)*sa,v0=-(s0.x-cx)*sa+(s0.y-cy)*ca,ku=Math.abs(u0)>1?Math.abs(u)/Math.abs(u0):1,kv=Math.abs(v0)>1?Math.abs(v)/Math.abs(v0):1;
          if(Math.abs(u0)>Math.abs(v0)*.4)f.p.rx=clamp(p0.rx*ku,2,150);if(Math.abs(v0)>Math.abs(u0)*.4)f.p.ry=clamp(p0.ry*kv,2,150);if(ev.shiftKey){const m=Math.max(f.p.rx/100*W,f.p.ry/100*H);f.p.rx=clamp(m/W*100,2,150);f.p.ry=clamp(m/H*100,2,150);}}
        else{const d=Math.sqrt((u/(p0.rx/100*W/2))**2+(v/(p0.ry/100*H/2))**2);f.p.focus=clamp(d*100,0,95);}}
      syncDlg(f);clearTimeout(TT);TT=setTimeout(()=>dirty(),40);dirtyView=true;};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);dirty();};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  window.psBlurGallery={weight,shapes};
})();

/* v221 PS 頻率分離＋加亮加深灰色圖層（人像修圖師的標準做法）＋線性光源混合模式
   頻率分離：把照片拆成兩層：「低頻」＝模糊後的顏色和明暗（修膚色不均、暗沉），「高頻」＝原圖減掉模糊（毛孔、髮絲紋理），高頻用「線性光源」疊在低頻上，
   兩層合起來跟原圖一樣（8 位元進位差 1 以內）。之後在低頻用模糊／仿製修顏色、在高頻用仿製／修復修紋理，互不影響。
   線性光源（canvas 沒有）：drawLayer 包一層，這層畫到暫存，跟畫好的下面逐點算 下面＋2×上面−255，再照這層透明度和不透明混回去。
   加亮加深圖層：滿版 50% 灰、覆蓋模式（灰色＝沒變化），用白色／黑色低不透明筆刷畫＝局部加亮／加深，不破壞原圖，可以隨時擦掉。 */
(function(){
  if(!BLENDS.some(b=>b[0]==='linear-light'))BLENDS.splice(BLENDS.findIndex(b=>b[0]==='soft-light')+1,0,['linear-light','線性光源'],['lighter','線性加亮（增加）']);
  const _dl=drawLayer;drawLayer=function(c,l,k){if(!l||l.blend!=='linear-light'||l.type==='adjust'||l.type==='group')return _dl.apply(this,arguments);
    const[t,tc]=subCv(c.canvas,k);_dl.call(this,tc,{...l,opacity:1,blend:'source-over'},k);const W=t.width,H=t.height;if(!W||!H)return;
    const[ox,oy]=cvO(c.canvas),dx=t.__ox-ox,dy=t.__oy-oy,td=tc.getImageData(0,0,W,H).data;let bi;try{bi=c.getImageData(dx,dy,W,H);}catch(e){return putSub(c,t,l.opacity,'overlay');}
    const bd=bi.data,op=l.opacity==null?1:l.opacity;
    for(let i=0;i<td.length;i+=4){const ta=td[i+3];if(!ta)continue;const a=ta/255*op;if(!bd[i+3]){bd[i]=td[i];bd[i+1]=td[i+1];bd[i+2]=td[i+2];bd[i+3]=Math.round(ta*op);continue;}
      for(let j=0;j<3;j++){let v=bd[i+j]+2*td[i+j]-255;v=v<0?0:v>255?255:v;bd[i+j]=Math.round(bd[i+j]+(v-bd[i+j])*a);}}
    c.putImageData(bi,dx,dy);};
  function freqSep(l,o){o=o||{};if(!l||l.type!=='image')throw new Error('先選一個圖片圖層（照片）');const src=(l.sf&&l.sf.length&&typeof filtered==='function')?filtered(l):l.bmp,W=src.width,H=src.height;
    const res=W/Math.max(1,l.w),r=Math.max(.5,(o.radius!=null?+o.radius:Math.max(2,Math.round(Math.min(S.doc.w,S.doc.h)/300)))*res),pad=Math.ceil(r*3)+2;
    const p=padEdge(src,pad),b=mk(p.width,p.height),bx=b.getContext('2d');bx.filter=`blur(${r}px)`;bx.drawImage(p,0,0);bx.filter='none';
    const low=mk(W,H),lx=low.getContext('2d',{willReadFrequently:true});lx.drawImage(b,pad,pad,W,H,0,0,W,H);
    const sx=src.getContext?src.getContext('2d',{willReadFrequently:true}):null;let sd;if(sx)sd=sx.getImageData(0,0,W,H);else{const t=mk(W,H),tx=t.getContext('2d',{willReadFrequently:true});tx.drawImage(src,0,0);sd=tx.getImageData(0,0,W,H);}
    const ld=lx.getImageData(0,0,W,H),hi=mk(W,H),hx=hi.getContext('2d'),hd=new ImageData(W,H),s=sd.data,L=ld.data,h=hd.data;
    for(let i=0;i<s.length;i+=4){for(let j=0;j<3;j++){const v=Math.round((s[i+j]-L[i+j])/2+127.5);h[i+j]=v<0?0:v>255?255:v;}h[i+3]=s[i+3];L[i+3]=s[i+3];}
    lx.putImageData(ld,0,0);hx.putImageData(hd,0,0);
    const base={...cp(l),sf:[],__live:false};const lo={...base,id:uid++,bmp:low,name:'低頻（顏色、明暗）',blend:'source-over',opacity:1,visible:true},hl={...base,id:uid++,bmp:hi,name:'高頻（紋理）',blend:'linear-light',opacity:1,visible:true};
    delete lo.so;delete hl.so;const i0=idxOf(l);S.layers.splice(i0+1,0,lo,hl);if(o.hide!==false)l.visible=false;S.sel=hl.id;S.multi=[];return{low:lo.id,high:hl.id,radius:Math.round(r/res*10)/10};}
  reg('image.frequencySeparation','頻率分離：拆成「低頻（顏色明暗）」和「高頻（紋理）」兩層，修膚色不會把毛孔修掉','layer, radius（模糊半徑，畫布像素，預設照片短邊 /300；人像全身 3-5、半身 6-10、特寫 10-20）, hide（false＝原圖不藏）',a=>{const l=a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();const r=freqSep(l,a);S._lbl='頻率分離';commit();buildProps();return r;});
  function dodgeBurn(){const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');c.fillStyle='#808080';c.fillRect(0,0,cv.width,cv.height);const l=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,name:'加亮加深（白筆＝亮、黑筆＝暗）',blend:'overlay'});addAbove(l);S.sel=l.id;S.multi=[];return l;}
  reg('layer.dodgeBurn','加亮加深灰色圖層：滿版 50% 灰、覆蓋模式，用白色／黑色低不透明筆刷畫＝局部加亮／加深（不破壞原圖）','',a=>{const l=dodgeBurn();S._lbl='加亮加深圖層';commit();buildProps();return l.id;});
  /* 介面：圖片圖層屬性面板加「修圖專用」 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||l.type!=='image')return;if(P.querySelector('.fsBox'))return;
    const box=el('div','fsBox'),h=el('h4','','人像修圖專用');box.append(h);
    const b1=el('button','','頻率分離…');b1.id='bFreq';b1.title='拆成顏色明暗（低頻）和紋理（高頻）兩層：修膚色不均時毛孔還在';
    b1.onclick=async()=>{const d0=Math.max(2,Math.round(Math.min(S.doc.w,S.doc.h)/300));const v=await rabyAsk('頻率分離：模糊半徑（像素）。全身照 3-5、半身 6-10、臉部特寫 10-20。數字越大，越多細節算「紋理」',String(d0));if(v==null)return;
      toast('拆開中…');setTimeout(()=>{try{const r=CMDS['image.frequencySeparation'].run({radius:+v||d0});toast('已拆成兩層：在「低頻」用模糊、仿製修顏色；在「高頻」用仿製、修復修紋理');}catch(e){toast(e.message);}},30);};
    const b2=el('button','','加亮加深圖層');b2.id='bDB';b2.title='加一層 50% 灰（覆蓋模式），用白色／黑色、不透明 5-15% 的筆刷畫，局部提亮、壓暗';
    b2.onclick=()=>{CMDS['layer.dodgeBurn'].run({});toast('已加加亮加深圖層：選筆刷，白色＝提亮、黑色＝壓暗，不透明度 5-15% 慢慢刷');};
    const r=el('div','btns');r.append(b1,b2);box.append(r);box.append(el('p','hint','頻率分離後兩層合起來跟原圖一樣。高頻那層是「線性光源」模式，不要改它的混合模式。'));P.append(box);};
  window.psFreq={freqSep,dodgeBurn};
})();
/* v227 色版面板＋亮度選取（像色版面板、Ctrl 點色版、亮度遮色片）*/
(function(){
  const CH={rgb:['RGB（彩色）',null],red:['紅',0],green:['綠',1],blue:['藍',2]},ALIAS={r:'red',g:'green',b:'blue',R:'red',G:'green',B:'blue','紅':'red','綠':'green','藍':'blue',composite:'rgb'};
  let view='rgb',pan=null,tag=null;
  const NS='http://www.w3.org/2000/svg';
  function ensureFilters(){if(document.getElementById('rabyChFx'))return;const s=document.createElementNS(NS,'svg');s.id='rabyChFx';s.setAttribute('width','0');s.setAttribute('height','0');s.style.cssText='position:absolute;width:0;height:0';
    [['red','1 0 0'],['green','0 1 0'],['blue','0 0 1']].forEach(([k,v])=>{const f=document.createElementNS(NS,'filter');f.id='rabyCh_'+k;f.setAttribute('color-interpolation-filters','sRGB');const m=document.createElementNS(NS,'feColorMatrix');m.setAttribute('type','matrix');m.setAttribute('values',(v+' 0 0 ').repeat(3)+'0 0 0 1 0');f.append(m);s.append(f);});document.body.append(s);}
  function norm(c){c=c==null?'rgb':String(c);c=ALIAS[c]||c;if(!CH[c])throw new Error('色版要是 rgb、red、green、blue');return c;}
  function setView(c){c=norm(c);view=c;ensureFilters();const v=$('#view');if(v)v.style.filter=c==='rgb'?'':'url(#rabyCh_'+c+')';
    if(c==='rgb'){if(tag){tag.remove();tag=null;}}else{if(!tag){tag=el('div','chTag');tag.style.cssText='position:absolute;left:10px;top:10px;z-index:5;background:#000a;color:#fff;font-size:12px;padding:4px 10px;border-radius:10px;pointer-events:none';const st=$('#stage');st&&st.append(tag);}tag.textContent='正在看「'+CH[c][0]+'」色版（黑白顯示）．Ctrl+2 回到彩色';}
    draw();return c;}
  function docData(){const W=S.doc.w,H=S.doc.h,cv=mk(W,H);renderDoc(cv,1,false);return {W,H,d:cv.getContext('2d').getImageData(0,0,W,H).data};}
  function maskFrom(fn,name,mode,inv){const {W,H,d}=docData(),out=mk(W,H),c=out.getContext('2d'),id=c.createImageData(W,H),o=id.data;let mx=0;
    for(let i=0;i<d.length;i+=4){let v=fn(d[i]/255,d[i+1]/255,d[i+2]/255);if(inv)v=1-v;const a=Math.round(Math.max(0,Math.min(1,v))*d[i+3]);o[i]=o[i+1]=o[i+2]=255;o[i+3]=a;if(a>mx)mx=a;}
    c.putImageData(id,0,0);
    if(mode&&mode!=='new'&&S.selA){const old=selToCv(),k=old.getContext('2d');k.globalCompositeOperation=mode==='add'?'source-over':mode==='sub'?'destination-out':'destination-in';k.drawImage(out,0,0);return put(old,name);}
    if(mx<8){S.selA=null;dirtyView=true;buildProps();toast('這個範圍幾乎沒有東西被選到');return false;}
    return put(out,name);}
  function put(cv,name){S.selA={kind:'mask',m:cv,inv:false};dirtyView=true;buildProps();toast('已選取：'+name+'（顏色越亮選得越多，Ctrl+D 取消）');return true;}
  function selChannel(c,mode,inv){c=norm(c);const k=CH[c][1];return maskFrom(k==null?(r,g,b)=>.299*r+.587*g+.114*b:(r,g,b)=>[r,g,b][k],(c==='rgb'?'整體亮度':CH[c][0]+'色版')+(inv?'（反過來）':''),mode,inv);}
  const LUM={lights:['亮部',L=>L],lights2:['更亮的亮部',L=>L*L],lights3:['最亮的亮部',L=>L*L*L],darks:['暗部',L=>1-L],darks2:['更暗的暗部',L=>(1-L)*(1-L)],darks3:['最暗的暗部',L=>Math.pow(1-L,3)],mid:['中間調',L=>4*L*(1-L)],mid2:['窄一點的中間調',L=>Math.pow(4*L*(1-L),2)]};
  function selLum(r,mode){const v=LUM[r];if(!v)throw new Error('range 要是 '+Object.keys(LUM).join('、'));return maskFrom((a,b,c)=>v[1](.299*a+.587*b+.114*c),v[0],mode,false);}
  function thumbs(){const W=S.doc.w,H=S.doc.h,k=Math.min(1,120/Math.max(W,H)),w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k)),cv=mk(w,h);try{renderDoc(cv,k,true);}catch(e){}const d=cv.getContext('2d').getImageData(0,0,w,h);
    const r={rgb:cv};[['red',0],['green',1],['blue',2]].forEach(([n,j])=>{const t=mk(w,h),c=t.getContext('2d'),id=c.createImageData(w,h);for(let i=0;i<id.data.length;i+=4){const v=d.data[i+j];id.data[i]=id.data[i+1]=id.data[i+2]=v;id.data[i+3]=255;}c.putImageData(id,0,0);r[n]=t;});return r;}
  function ui(){if(pan){pan.remove();pan=null;return;}pan=el('div','chPan');pan.style.cssText='position:fixed;right:300px;top:120px;width:250px;max-height:75vh;overflow:auto;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:12px;box-shadow:var(--sh3,0 8px 30px #0008);padding:10px;z-index:60;font-size:13px';document.body.append(pan);draw();}
  function draw(){if(!pan)return;pan.textContent='';const h=el('div');h.style.cssText='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-weight:700';h.append(document.createTextNode('色版'));const x=el('button','','✕');x.onclick=ui;h.append(x);pan.append(h);
    const tip=el('div');tip.style.cssText='font-size:11px;opacity:.7;margin-bottom:6px';tip.textContent='點一下＝只看這個色版（找頭髮、天空邊緣最清楚的那個）。Ctrl 點＝把它的亮暗變成選取範圍（Shift 加入、Alt 減去）。';pan.append(tip);
    const T=thumbs();Object.keys(CH).forEach((c,i)=>{const r=el('div','chRow');r.dataset.ch=c;r.style.cssText='display:flex;align-items:center;gap:8px;padding:4px;border-radius:8px;cursor:pointer;margin-bottom:2px;'+(view===c?'background:var(--acc,#2f7cf6);color:var(--onacc,#fff)':'');
      const im=T[c];im.style.cssText='width:48px;height:auto;max-height:40px;object-fit:contain;border:1px solid #0006;border-radius:4px;background:#000';r.append(im,document.createTextNode(CH[c][0]));const k=el('span','','Ctrl+'+(i+2));k.style.cssText='margin-left:auto;opacity:.55;font-size:11px';r.append(k);
      r.onclick=e=>{try{if(e.ctrlKey||e.metaKey){selChannel(c,e.shiftKey&&e.altKey?'and':e.shiftKey?'add':e.altKey?'sub':'new');}else setView(c);}catch(er){toast(er.message);}};pan.append(r);});
    const h2=el('div');h2.style.cssText='font-weight:700;margin:10px 0 4px';h2.textContent='亮度選取（亮度遮色片）';pan.append(h2);
    const t2=el('div');t2.style.cssText='font-size:11px;opacity:.7;margin-bottom:6px';t2.textContent='照亮暗選一塊，邊緣自然漸變。選好後加調整圖層，只會改到那個亮度（例如只壓亮部、只提暗部）。Shift 點＝加入、Alt 點＝減去。';pan.append(t2);
    const g=el('div');g.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:4px';Object.keys(LUM).forEach(k=>{const b=el('button','',LUM[k][0]);b.dataset.lum=k;b.onclick=e=>{try{selLum(k,e.shiftKey?'add':e.altKey?'sub':'new');}catch(er){toast(er.message);}};g.append(b);});pan.append(g);
    const sv=el('div');sv.style.cssText='font-size:11px;opacity:.6;margin-top:8px';sv.textContent='選取範圍要留著以後用：選取區「存選取範圍」。';pan.append(sv);}
  const box=$('#lbtns');if(box){const b=document.createElement('button');b.id='lChan';b.textContent='色版';b.title='色版：分開看紅綠藍、用色版或亮度做選取（Ctrl+2～5）';b.onclick=ui;box.append(b);}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(pan)setTimeout(draw,0);return r;};
  document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.shiftKey)return;const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;if(!/^[2-5]$/.test(e.key))return;e.preventDefault();e.stopImmediatePropagation();
    try{if(e.altKey){if(e.key==='2')selLum('lights','new');return;}setView(['rgb','red','green','blue'][+e.key-2]);}catch(er){toast(er.message);}},true);
  reg('view.channel','只看一個色版（黑白顯示），rgb＝回到彩色','ch（rgb／red／green／blue）',a=>({nocommit:true,result:setView(a.ch)}));
  reg('select.channel','把色版的亮暗變成選取範圍（像 Ctrl 點色版）','ch（rgb＝整體亮度／red／green／blue）, mode（new／add／sub／and）, invert',a=>({nocommit:true,result:selChannel(a.ch,a.mode,!!a.invert)}));
  reg('select.luminosity','亮度選取（亮度遮色片）','range（lights／lights2／lights3／darks／darks2／darks3／mid／mid2）, mode（new／add／sub／and）',a=>({nocommit:true,result:selLum(a.range||'lights',a.mode)}));
  window.RABY_KEYS&&window.RABY_KEYS.push(['Ctrl+2／3／4／5','看彩色／紅／綠／藍色版'],['Ctrl+Alt+2','選取亮部（亮度選取）']);
  window.psChannels={setView,selChannel,selLum,ui};
})();
/* v233 直排文字（像直式文字工具）：文字圖層 l.vt=true。每一行變成一欄，由右往左排；中文字一個一個往下，
   括號、破折號、刪節號、英文數字轉 90°（英數 1-2 個字的數字直立放＝縱中橫），，。、這類標點放在字格右上。
   l.w＝欄數×字級×行高，l.h＝最長那欄的高度；align left／center／right＝靠上／置中／靠下。 */
(function(){
  const ROT='（）()「」『』【】《》〈〉〔〕［］｛｝[]{}<>—–-─ー～~…⋯‥_＿=＝|｜→←',CORNER='，。、．,.';
  const isAsc=ch=>ch.charCodeAt(0)<0x2E80&&!ROT.includes(ch)&&!CORNER.includes(ch);
  function cols(l){return String(l.text||'').split('\n').map(s=>{const out=[];const a=[...s];for(let i=0;i<a.length;i++){const ch=a[i];
      if(/[0-9]/.test(ch)){let j=i;while(j<a.length&&/[0-9]/.test(a[j]))j++;const run=a.slice(i,j).join('');if(run.length<=2){out.push({t:run,k:'up'});i=j-1;continue;}}
      if(isAsc(ch)&&ch!==' '){let j=i;while(j<a.length&&isAsc(a[j])&&!/[\s]/.test(a[j]))j++;out.push({t:a.slice(i,j).join(''),k:'rot'});i=j-1;continue;}
      out.push({t:ch,k:ch===' '?'sp':ROT.includes(ch)?'rot':CORNER.includes(ch)?'corner':'up'});}return out;});}
  function adv(c,g,l){const ls=l.ls||0;if(g.k==='rot'){return c.measureText(g.t).width+ls;}if(g.k==='sp')return l.size*.5+ls;return l.size+ls;}
  function layout(l){mctx.font=fontStr(l);try{mctx.letterSpacing='0px';}catch(e){}const C=cols(l),H=C.map(col=>col.reduce((s,g)=>s+adv(mctx,g,l),0));return{C,H,colW:l.size*(l.lh||1.2),maxH:Math.max(l.size,...H)};}
  const _mt=measureText;measureText=function(l){if(!l||!l.vt)return _mt.apply(this,arguments);if(typeof fitText==='function')try{fitText(l);}catch(e){}
    const L=layout(l),ow=l.w,oh=l.h;l.w=Math.ceil(L.C.length*L.colW);l.h=Math.ceil(L.maxH);
    /* 改字時固定右上角（直排從右上開始寫） */
    if(ow>0&&oh>0&&(l.w!==ow||l.h!==oh)){const dx=-(l.w-ow)/2,dy=(l.h-oh)/2,r=l.rot||0;l.x+=dx*Math.cos(r)-dy*Math.sin(r);l.y+=dx*Math.sin(r)+dy*Math.cos(r);}};
  const VC=new Map();
  const _src=source;source=function(l){if(!l||l.type!=='text'||!l.vt)return _src.apply(this,arguments);
    const pad=Math.ceil((l.strokeW||0)+l.size*.25),key=JSON.stringify([l.text,l.font,l.size,l.weight,l.italic,l.color,l.stroke,l.strokeW,l.align,l.lh,l.ls,l.w,l.h,'vt'])+'|'+RS;let c=VC.get(l.id);
    if(!c||c.key!==key){const q=RS,cv=mk((l.w+pad*2)*q,(l.h+pad*2)*q),x=cv.getContext('2d');x.scale(q,q);x.font=fontStr(l);try{x.letterSpacing='0px';}catch(e){}x.textBaseline='middle';x.textAlign='center';x.lineJoin='round';
      const L=layout(l);
      const pass=(stroke)=>{L.C.forEach((col,i)=>{const cx=pad+l.w-(i+.5)*L.colW,colH=L.H[i];let y=pad+(l.align==='right'?l.h-colH:l.align==='center'?(l.h-colH)/2:0);
          for(const g of col){const a=adv(x,g,l);if(g.k!=='sp'){x.save();
              if(g.k==='rot'){x.translate(cx,y+a/2);x.rotate(Math.PI/2);}else if(g.k==='corner'){x.translate(cx+l.size*.32,y+a/2-l.size*.3);}else{x.translate(cx,y+a/2);if(g.t.length===2){x.scale(.6,1);}}
              if(stroke)x.strokeText(g.t,0,0);else x.fillText(g.t,0,0);x.restore();}y+=a;}});};
      if(l.strokeW>0){x.lineWidth=l.strokeW*2;x.strokeStyle=l.stroke;pass(true);}x.fillStyle=l.color;pass(false);
      c={key,cv,pad};VC.set(l.id,c);}
    return{cv:c.cv,dw:l.w+c.pad*2,dh:l.h+c.pad*2};};
  /* 直排時在畫面上直接打字的透明框是橫的，改成在屬性面板打字 */
  const _ie=inlineEdit;inlineEdit=function(l){if(l&&l.vt){const p=$('#pText');if(p){p.focus();p.setSelectionRange(p.value.length,p.value.length);toast('直排文字請在右邊的文字框打字');}return;}return _ie.apply(this,arguments);};
  function setVt(l,on){on=!!on;if(!!l.vt===on)return l;const cx=l.x,cy=l.y;if(on){l.vt=true;if(!l.align||l.align==='center')l.align='left';}else delete l.vt;delete l.bw;measureText(l);l.x=cx;l.y=cy;return l;}
  const _at=aiTextRow;aiTextRow=function(P,l){if(l&&l.type==='text'){P.append(uiRow('排列',uiSelect(l,()=>l.vt?'v':'h',v=>{setVt(l,v==='v');commit();buildProps();},[['h','橫排'],['v','直排（由右往左）']])));}return _at.apply(this,arguments);};
  reg('text.vertical','文字改成直排（由右往左，一行變一欄）或橫排','layer, on（true＝直排、false＝橫排）',a=>{const l=a.layer!=null?S.layers.find(k=>k.id===+a.layer||k.name===a.layer):sel();if(!l||l.type!=='text')throw new Error('請選文字圖層');setVt(l,a.on!==false);dirty();return{vertical:!!l.vt,w:Math.round(l.w),h:Math.round(l.h)};});
  window.psVertical={cols,setVt};
})();
/* v239 步驟記錄筆刷＋快照（像修圖師常用的「把某一步之前的樣子刷回來」）：工具 hbr（Y，在修飾筆刷後面）。
   來源＝某一個步驟記錄（物件參照，不是編號，所以記錄往前丟掉也不會跑掉）：預設＝打開／開新文件時的樣子（commit 包一層：hist 只有一筆時記成 HB.start），也可以選最近的步驟或快照。
   刷的時候：來源裡同一個 id 的圖層、bmp 一樣大才行；一筆之內每點覆蓋量取最大（st.cov），像素＝刷之前（base）往來源內插，所以不會越刷越重。柔邊用 S.brush.hard，強度用 S.brush.op，有選取範圍只刷裡面。
   快照 S.snaps=[{id,name,h}]（最多 8 個，只在這次編輯期間，不存檔）。 */
(function(){
  const HB={start:null,src:null};S.snaps=S.snaps||[];let sid=1;
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(hist.length===1)HB.start=hist[0];if(!HB.start&&hist.length)HB.start=hist[0];refreshSrc();return r;};
  if(hist.length)HB.start=hist[0];
  addEventListener('psdoc',e=>{HB.src=null;HB.start=e.detail.start||hist[0]||null;refreshSrc();});
  const srcObj=()=>HB.src||HB.start||hist[0];
  function srcLayer(l){let h=srcObj();if(!HB.src&&h&&!h.layers.some(x=>x.id===l.id&&x.bmp&&x.bmp.width===l.bmp.width&&x.bmp.height===l.bmp.height)){const f=hist.find(e=>e.layers.some(x=>x.id===l.id&&x.bmp&&x.bmp.width===l.bmp.width&&x.bmp.height===l.bmp.height));if(f)h=f;}if(!h)throw new Error('還沒有步驟記錄');const o=h.layers.find(x=>x.id===l.id);if(!o||!o.bmp)throw new Error('選的那個步驟裡沒有這個圖層（這層是後來才加的）');if(o.bmp.width!==l.bmp.width||o.bmp.height!==l.bmp.height)throw new Error('這層在那個步驟的大小不一樣（縮放、裁切過），刷不回去');return o.bmp;}
  function begin(l){const s=srcLayer(l);const W=l.bmp.width,H=l.bmp.height;const base=l.bmp;l.bmp=cloneCv(base);
    const st={l,base,src:s,W,H,cov:new Uint8Array(W*H),last:null,k:l.bmp.width/l.w};if(S.selA){const sc=selSoftIn(l);st.sel=sc.getContext('2d').getImageData(0,0,sc.width,sc.height).data;}
    st.bctx=base.getContext('2d',{willReadFrequently:true});st.sctx=s.getContext('2d',{willReadFrequently:true});st.tctx=l.bmp.getContext('2d');return st;}
  function dab(st,c,r,hard,op){const x0=Math.max(0,Math.floor(c.x-r)),y0=Math.max(0,Math.floor(c.y-r)),x1=Math.min(st.W,Math.ceil(c.x+r)),y1=Math.min(st.H,Math.ceil(c.y+r)),w=x1-x0,h=y1-y0;if(w<1||h<1)return;
    const B=st.bctx.getImageData(x0,y0,w,h),Sd=st.sctx.getImageData(x0,y0,w,h).data,b=B.data,in0=r*Math.min(.99,hard);let any=false;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const d=Math.hypot(x0+x+.5-c.x,y0+y+.5-c.y);if(d>r)continue;let m=d<=in0?1:1-(d-in0)/(r-in0);m=m*m*(3-2*m);const gi=(y0+y)*st.W+x0+x;let v=Math.round(m*op*255);if(st.sel)v=Math.round(v*st.sel[gi*4+3]/255);if(v>st.cov[gi]){st.cov[gi]=v;any=true;}}
    if(!any)return;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const gi=(y0+y)*st.W+x0+x,a=st.cov[gi]/255;if(!a)continue;const i=(y*w+x)*4;for(let k=0;k<4;k++)b[i+k]=b[i+k]+(Sd[i+k]-b[i+k])*a;}
    st.tctx.putImageData(B,x0,y0);if(typeof markBox==='function')try{markBox(st.l.bmp,st.base,x0,y0,x1,y1);}catch(e){}}
  function dabs(st,q,r){const sp=Math.max(1,r*.35),out=[];const p=st.last;if(!p){st.last=q;return[q];}const d=Math.hypot(q.x-p.x,q.y-p.y);if(d<sp)return out;const n=Math.floor(d/sp);for(let i=1;i<=n;i++)out.push({x:p.x+(q.x-p.x)*i/n,y:p.y+(q.y-p.y)*i/n});st.last=out[out.length-1];return out;}
  /* 工具按鈕 */
  const ic='<path d="M4 10a6 6 0 1 0 2-4.5"/><path d="M4 3v3h3"/><path d="M10 6.5V10l2.5 1.5"/>';const tip='步驟記錄筆刷 (Y)',hint='把選的那一步（預設＝剛打開的樣子；這層是後來放進來的就用它剛放進來的樣子）刷回來；上方選來源、存快照';
  TOOLS.push(['hbr','',tip]);ICON.hbr=ic;LABEL.hbr='記錄筆刷';if(typeof HINTS!=='undefined')HINTS.hbr=hint;
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="dodge"]')||tb.querySelector('button[data-t="eraser"]'));if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>記錄筆刷</span>';b.dataset.t='hbr';b.title=tip+'：'+hint;b.append(el('i','kb','Y'));b.onclick=()=>{setTool('hbr');toast(hint);};after?after.after(b):tb.append(b);}
  const opt=$('#opt'),box=el('span');box.id='hbOpt';box.style.cssText='display:none;gap:8px;align-items:center';box.innerHTML='<label>來源 <select id="hbSrc" style="max-width:220px"></select></label><button id="hbSnap" title="把現在的樣子存成快照，之後可以刷回來">＋快照</button>';if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  function refreshSrc(){const s=$('#hbSrc');if(!s||S.tool!=='hbr')return;const items=[];if(HB.start)items.push([HB.start,'打開時的樣子']);S.snaps.forEach(x=>items.push([x.h,'📷 '+x.name]));for(let i=hist.length-1;i>=Math.max(0,hist.length-25);i--){if(hist[i]===HB.start)continue;items.push([hist[i],(i===hi?'（目前）':'')+'步驟 '+(i+1)+'：'+(hist[i].label||'')]);}
    s.textContent='';const cur=srcObj();items.forEach(([h,n],j)=>{const o=new Option(n,String(j));o._h=h;if(h===cur)o.selected=true;s.append(o);});s.onchange=()=>{const o=s.options[s.selectedIndex];HB.src=o&&o._h!==HB.start?o._h:null;s.blur();toast('來源：'+(o?o.text:''));};}
  $('#hbSnap')&&($('#hbSnap').onclick=async()=>{const n=await rabyAsk('快照名字','快照 '+sid);if(n==null)return;snapshot(n);});
  function snapshot(name){if(!hist[hi])throw new Error('還沒有步驟記錄');const s={id:sid++,name:String(name||('快照 '+sid)).slice(0,30),h:hist[hi]};S.snaps=[...S.snaps,s].slice(-8);refreshSrc();toast('已存快照「'+s.name+'」');return s;}
  const _st=setTool;setTool=function(t){_st(t);box.style.display=t==='hbr'?'inline-flex':'none';if(t==='hbr'){view.style.cursor='none';refreshSrc();$('#sHint')&&($('#sHint').textContent=hint+'；[ ] 改大小');}};
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;if(e.key.toLowerCase()!=='y')return;e.preventDefault();e.stopImmediatePropagation();setTool('hbr');toast(hint);},true);
  let st=null;
  view.addEventListener('pointerdown',e=>{if(S.tool!=='hbr'||e.button||spaceDown)return;e.preventDefault();e.stopImmediatePropagation();const l=sel();
    if(!l||l.type!=='image'||l.locked){toast(!l?'先在圖層面板選一張圖片':l.locked?'這層鎖住了':'這層不是圖片');return;}
    try{st=begin(l);}catch(er){toast(er.message);st=null;return;}st.r=Math.max(1,S.brush.size*st.k/2);st.hard=S.brush.hard??1;st.op=S.brush.op??1;try{view.setPointerCapture(e.pointerId);}catch(er){}
    const q=docToBmp(l,toDoc(e));for(const c of dabs(st,q,st.r))dab(st,c,st.r,st.hard,st.op);dirty();},true);
  view.addEventListener('pointermove',e=>{if(!st)return;e.stopImmediatePropagation();const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];for(const ev of (evs.length?evs:[e])){const q=docToBmp(st.l,toDoc(ev));for(const c of dabs(st,q,st.r))dab(st,c,st.r,st.hard,st.op);}dirty();},true);
  view.addEventListener('pointerup',e=>{if(!st)return;e.stopImmediatePropagation();st=null;S._lbl='步驟記錄筆刷';commit();},true);
  reg('image.historyBrush','步驟記錄筆刷：把某一步（預設＝打開時）的樣子刷回來','layer, points:[[x,y]…]（畫布像素）, size, hardness（0-1）, opacity（0-1）, source（"start"、快照名字、或步驟編號 1 起）',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('要是圖片圖層');
    const keep=HB.src;if(a.source!=null){const s=String(a.source);if(s==='start')HB.src=null;else{const sn=S.snaps.find(x=>x.name===s);if(sn)HB.src=sn.h;else if(/^\d+$/.test(s)&&hist[+s-1])HB.src=hist[+s-1];else throw new Error('找不到這個來源');}}
    try{const s=begin(l);const r=Math.max(1,(+a.size||S.brush.size)*s.k/2),hd=a.hardness!=null?+a.hardness:.5,op=a.opacity!=null?+a.opacity:1;const pts=(a.points||[]).map(p=>docToBmp(l,{x:+p[0],y:+p[1]}));if(!pts.length)throw new Error('要給 points');
      pts.forEach(q=>{for(const c of dabs(s,q,r))dab(s,c,r,hd,op);});}finally{if(a.source!=null)HB.src=keep;}S._lbl='步驟記錄筆刷';});
  reg('history.snapshot','把現在的樣子存成快照（給步驟記錄筆刷當來源）','name',a=>{const s=snapshot(a.name);return{nocommit:true,result:{name:s.name,count:S.snaps.length}};});
  reg('history.brushSource','設定步驟記錄筆刷的來源','source（"start"、快照名字、或步驟編號 1 起）',a=>{const s=String(a.source??'start');if(s==='start')HB.src=null;else{const sn=S.snaps.find(x=>x.name===s);if(sn)HB.src=sn.h;else if(/^\d+$/.test(s)&&hist[+s-1])HB.src=hist[+s-1];else throw new Error('找不到這個來源');}refreshSrc();return{nocommit:true,result:s};});
  window.psHistBrush={HB,snapshot};
})();
/* v245 透視裁切（像修圖軟體的「透視裁切工具」，Shift+C）：拖四個角對準斜拍的海報、螢幕、文件、招牌，Enter 就把那塊拉成正面的長方形。
   `S.pc={pts:[左上,右上,右下,左下]（畫布座標）}`。套用 `pcropApply({w,h})`：輸出寬高預設＝上下邊平均長、左右邊平均長；
   每個圖片／文字／形狀圖層先照位置旋轉（含濾鏡、遮罩、外框、樣式，跟「轉成圖片」一樣）畫到畫布大小，再用投影變換（`homog()`）反算每個輸出像素（預乘透明的雙線性），
   所以圖層還是分開的（文字、形狀會變成圖片，濾鏡、遮罩會合併進去）；調整圖層的範圍（amask）一起轉；參考線、選取清掉；一步復原「透視裁切」。 */
(function(){
  const HAND=12;let drag=null;
  const quadOk=q=>q&&q.length===4&&q.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
  function initQuad(){const W=S.doc.w,H=S.doc.h,m=.1;return[{x:W*m,y:H*m},{x:W*(1-m),y:H*m},{x:W*(1-m),y:H*(1-m)},{x:W*m,y:H*(1-m)}];}
  const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function autoSize(q){return{w:Math.max(1,Math.round((D(q[0],q[1])+D(q[3],q[2]))/2)),h:Math.max(1,Math.round((D(q[0],q[3])+D(q[1],q[2]))/2))};}
  function warpTo(src,q,W2,H2){/* src：畫布大小的畫布；回傳 W2×H2 */const sw=src.width,sh=src.height,sd=src.getContext('2d',{willReadFrequently:true}).getImageData(0,0,sw,sh).data,M=homog(q);
    const o=mk(W2,H2),oc=o.getContext('2d'),od=oc.createImageData(W2,H2),d=od.data;
    for(let v=0;v<H2;v++){const tv=(v+.5)/H2;for(let u=0;u<W2;u++){const tu=(u+.5)/W2,w=M[6]*tu+M[7]*tv+M[8],x=(M[0]*tu+M[1]*tv+M[2])/w-.5,y=(M[3]*tu+M[4]*tv+M[5])/w-.5;
      if(x<-1||y<-1||x>sw||y>sh)continue;const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;let r=0,g=0,b=0,a=0;
      for(let k=0;k<4;k++){const xx=x0+(k&1),yy=y0+(k>>1);if(xx<0||yy<0||xx>=sw||yy>=sh)continue;const wt=((k&1)?fx:1-fx)*((k>>1)?fy:1-fy),i=(yy*sw+xx)*4,al=sd[i+3]*wt;r+=sd[i]*al;g+=sd[i+1]*al;b+=sd[i+2]*al;a+=al;}
      if(a>0){const i=(v*W2+u)*4;d[i]=r/a;d[i+1]=g/a;d[i+2]=b/a;d[i+3]=a;}}}oc.putImageData(od,0,0);return o;}
  function layerFull(l){const W=S.doc.w,H=S.doc.h,cv=mk(W,H),c=cv.getContext('2d');let s0;try{s0=source(l);if(l.ol&&l.ol.on&&l.ol.w>0)s0=outlined(l,s0);if(fxOn(l))s0=styled(l,s0);}catch(e){return cv;}
    if(!s0||!s0.cv||!s0.cv.width)return cv;c.save();c.translate(l.x,l.y);c.rotate(l.rot||0);c.scale(l.flipX?-1:1,l.flipY?-1:1);c.drawImage(s0.cv,-s0.dw/2,-s0.dh/2,s0.dw,s0.dh);c.restore();return cv;}
  function apply(o={}){const q=o.pts||(S.pc&&S.pc.pts);if(!quadOk(q))throw new Error('先拉好四個角');const a=Math.abs((q[1].x-q[0].x)*(q[3].y-q[0].y)-(q[3].x-q[0].x)*(q[1].y-q[0].y));if(a<16)throw new Error('框太小了');
    let {w,h}=autoSize(q);if(+o.w>0&&+o.h>0){w=Math.round(+o.w);h=Math.round(+o.h);}else if(+o.w>0){h=Math.round(h*(+o.w)/w);w=Math.round(+o.w);}else if(+o.h>0){w=Math.round(w*(+o.h)/h);h=Math.round(+o.h);}
    if(w*h>8192*8192)throw new Error('輸出太大了（最多 8192×8192）');
    const out=S.layers.map(l=>{if(l.type==='group')return l;if(l.type==='adjust'){if(!l.amask)return l;return{...l,amask:warpTo(l.amask,q,w,h)};}
      const full=layerFull(l),bm=warpTo(full,q,w,h),n=newLayer('image',{bmp:bm,w,h,x:w/2,y:h/2,rot:0,opacity:l.opacity,blend:l.blend,visible:l.visible,parent:l.parent,clip:l.clip,locked:l.locked,f:{...l.f},sh:{...l.sh},name:l.name});n.id=l.id;if(l.bif)n.bif={...l.bif};return n;});
    S.layers=out;S.doc={...S.doc,w,h,guides:[]};S.selA=null;S.pc=null;if(typeof cache!=='undefined')cache.clear();S._lbl='透視裁切';commit();setTool('move');if(typeof fit==='function')fit();dirty();buildProps&&buildProps();return{w,h};}
  window.pcropApply=apply;
  /* 畫面上的框 */
  const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);try{if(S.tool==='pcrop'&&S.pc&&quadOk(S.pc.pts)){const P=S.pc.pts.map(toScr);c.save();scrT(c);
      c.fillStyle='#0009';c.beginPath();c.rect(0,0,c.canvas.width,c.canvas.height);c.moveTo(P[0].x,P[0].y);for(let i=3;i>=0;i--)c.lineTo(P[i].x,P[i].y);c.closePath();c.fill('evenodd');
      const M=homog(S.pc.pts),at=(u,v)=>{const w=M[6]*u+M[7]*v+M[8];return toScr({x:(M[0]*u+M[1]*v+M[2])/w,y:(M[3]*u+M[4]*v+M[5])/w});};
      c.strokeStyle='#ffffff99';c.lineWidth=1;c.beginPath();for(let i=1;i<3;i++){let a=at(i/3,0),b=at(i/3,1);c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);a=at(0,i/3);b=at(1,i/3);c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);}c.stroke();
      c.strokeStyle='#4da3ff';c.lineWidth=2;c.beginPath();P.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();
      P.forEach(p=>{c.fillStyle='#fff';c.strokeStyle='#4da3ff';c.lineWidth=2;c.fillRect(p.x-6,p.y-6,12,12);c.strokeRect(p.x-6,p.y-6,12,12);});
      const s=autoSize(S.pc.pts);c.fillStyle='#fff';c.font='12px sans-serif';c.fillText(`輸出約 ${s.w} × ${s.h}（Enter 套用，Esc 取消）`,P[0].x+8,P[0].y-10);c.restore();}}catch(e){}return r;};
  const inQuad=(q,p)=>{let ins=false;for(let i=0,j=3;i<4;j=i++){if(((q[i].y>p.y)!==(q[j].y>p.y))&&(p.x<(q[j].x-q[i].x)*(p.y-q[i].y)/(q[j].y-q[i].y)+q[i].x))ins=!ins;}return ins;};
  view.addEventListener('pointerdown',e=>{if(S.tool!=='pcrop'||e.button||(typeof spaceDown!=='undefined'&&spaceDown))return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);if(!S.pc)S.pc={pts:initQuad()};
    const q=S.pc.pts,tol=HAND/S.zoom;let k=q.findIndex(c=>D(c,p)<=tol);view.setPointerCapture(e.pointerId);
    if(k>=0)drag={k,p0:p,q0:q.map(c=>({...c}))};else if(inQuad(q,p))drag={k:-1,p0:p,q0:q.map(c=>({...c}))};else{/* 框外拖＝重新拉一個長方形 */drag={k:-2,p0:p};}
    const mv=ev=>{const m=toDoc(ev);if(drag.k>=0){S.pc.pts=drag.q0.map((c,i)=>i===drag.k?{x:m.x,y:m.y}:c);}else if(drag.k===-1){const dx=m.x-drag.p0.x,dy=m.y-drag.p0.y;S.pc.pts=drag.q0.map(c=>({x:c.x+dx,y:c.y+dy}));}
      else{const a=drag.p0;if(Math.abs(m.x-a.x)<3/S.zoom&&Math.abs(m.y-a.y)<3/S.zoom)return;S.pc.pts=[{x:a.x,y:a.y},{x:m.x,y:a.y},{x:m.x,y:m.y},{x:a.x,y:m.y}];}dirty();};
    const up=()=>{view.removeEventListener('pointermove',mv);view.removeEventListener('pointerup',up);drag=null;sync();};view.addEventListener('pointermove',mv);view.addEventListener('pointerup',up);},true);
  /* 工具按鈕、選項列 */
  const ic='<path d="M5 4l10 1.5L16 16 4 15z"/><path d="M2 4h3M15 16v2M4 15H2"/>';const tip='透視裁切 (Shift+C)',hint='拖四個角對準斜拍的海報、文件、螢幕，Enter 拉成正面長方形';
  TOOLS.push(['pcrop','',tip]);ICON.pcrop=ic;LABEL.pcrop='透視裁切';if(typeof HINTS!=='undefined')HINTS.pcrop=hint;
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="crop"]');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>透視裁切</span>';b.dataset.t='pcrop';b.title=tip+'：'+hint;b.append(el('i','kb','⇧C'));b.onclick=()=>{setTool('pcrop');toast(hint);};after?after.after(b):tb.append(b);}
  const opt=$('#opt'),box=el('span');box.id='pcOpt';box.style.cssText='display:none;gap:8px;align-items:center';box.innerHTML='<label>寬 <input id="pcW" type="number" min="0" placeholder="自動" style="width:70px"></label><label>高 <input id="pcH" type="number" min="0" placeholder="自動" style="width:70px"></label><button id="pcOk">套用（Enter）</button><button id="pcReset">重設</button><button id="pcCancel">取消</button>';if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  function sync(){const s=S.pc&&quadOk(S.pc.pts)?autoSize(S.pc.pts):null;const w=$('#pcW'),h=$('#pcH');if(s&&w&&h){w.placeholder=s.w;h.placeholder=s.h;}}
  const go=()=>{try{const r=apply({w:+$('#pcW').value||0,h:+$('#pcH').value||0});toast(`已拉正：${r.w} × ${r.h}`);}catch(e){toast(e.message);}};
  $('#pcOk').onclick=go;$('#pcReset').onclick=()=>{S.pc={pts:initQuad()};sync();dirty();};$('#pcCancel').onclick=()=>{S.pc=null;setTool('move');dirty();};
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);box.style.display=t==='pcrop'?'inline-flex':'none';if(t==='pcrop'){if(!S.pc)S.pc={pts:initQuad()};sync();view.style.cursor='crosshair';$('#sHint')&&($('#sHint').textContent=hint);dirty();}};
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(S.tool==='pcrop'&&e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();go();return;}if(S.tool==='pcrop'&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();S.pc=null;setTool('move');dirty();return;}
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='c'){e.preventDefault();e.stopImmediatePropagation();setTool('pcrop');toast(hint);}},true);
  reg('crop.perspective','透視裁切：把四個角圍起來的地方拉成正面長方形（斜拍的海報、文件、螢幕）','pts（[[x,y]×4] 畫布座標：左上、右上、右下、左下）, w, h（輸出像素，不給＝自動；只給一個＝照比例）',a=>{
    const pts=Array.isArray(a.pts)?a.pts.map(p=>Array.isArray(p)?{x:+p[0],y:+p[1]}:{x:+p.x,y:+p.y}):null;return apply({pts,w:a.w,h:a.h});});
})();
/* v251 鏡頭校正、位移、極座標（學 Photoshop「濾鏡 › 扭曲／其他」的做法，名字自己取）：都是智慧型濾鏡，可改可關。
   鏡頭校正 lcor：變形（正＝修桶狀、負＝修枕狀）、紅／青色邊、藍／黃色邊（紅、藍色版各自縮放一點點）、暈影（正＝四角變亮，中點決定從哪裡開始）、
   垂直／水平透視（投影變換，直線還是直的）、角度、縮放；邊緣：延伸、透明，或「自動縮放」放大到剛好看不到邊。
   位移 offset：整張往右下推（%），推出去的從另一邊繞回來（做無縫拼貼圖樣時用來檢查接縫）。極座標 polar：直角→極座標（把一條街變成小星球）或反過來。 */
(function(){
  FILTERS.lcor={n:'鏡頭校正（變形、色邊、暈影、透視）',g:'扭曲',p:[['dist','變形（正＝修桶狀、負＝修枕狀）',-100,100,0],['ca','紅／青色邊',-100,100,0],['cb','藍／黃色邊',-100,100,0],['vig','暈影（正＝四角變亮）',-100,100,0],['vmid','暈影中點',0,100,50],
    ['pv','垂直透視',-100,100,0],['ph','水平透視',-100,100,0],['ang','角度',-20,20,0,.1],['sc','縮放（%）',50,150,100],['edge','邊緣','sel','auto',[['auto','自動縮放（看不到邊）'],['ext','延伸邊緣'],['clear','透明']]]]};
  FILTERS.offset={n:'位移（拼貼圖樣檢查接縫）',g:'其他',p:[['dx','往右（%）',-100,100,50],['dy','往下（%）',-100,100,50]]};
  FILTERS.polar={n:'極座標（小星球）',g:'扭曲',p:[['mode','方向','sel','r2p',[['r2p','直角 → 極座標（小星球）'],['p2r','極座標 → 直角']]]]};
  /* 輸出 (x,y) → 來源座標；ch：0 紅、1 綠、2 藍（色邊用） */
  function lensMap(p,W,H){const cx=W/2,cy=H/2,Rn=Math.hypot(cx,cy),k=(p.dist||0)/100*.35,a=(p.pv||0)/100*.6,b=(p.ph||0)/100*.6,an=-(p.ang||0)*Math.PI/180,ca=Math.cos(an),sa=Math.sin(an);
    const cs=[1+(p.ca||0)/100*.006,1,1+(p.cb||0)/100*.006];
    const f=(x,y,s,ch,q)=>{let u=(x-cx)/Rn/s,v=(y-cy)/Rn/s;const u1=u*ca-v*sa,v1=u*sa+v*ca;u=u1;v=v1;const w=1+a*v+b*u;u/=w;v/=w;const r2=u*u+v*v,m=(1-k*r2)*cs[ch];q.x=cx+u*m*Rn;q.y=cy+v*m*Rn;};
    return f;}
  function autoScale(p,W,H){const f=lensMap(p,W,H),q={x:0,y:0},pts=[];for(let i=0;i<=16;i++){const t=i/16;pts.push([t*W,0],[t*W,H],[0,t*H],[W,t*H]);}
    const ok=s=>pts.every(([x,y])=>[0,1,2].every(ch=>{f(x,y,s,ch,q);return q.x>=-.5&&q.x<=W+.5&&q.y>=-.5&&q.y<=H+.5;}));if(ok(1))return 1;let lo=1,hi=3;if(!ok(hi))return hi;for(let i=0;i<30;i++){const m=(lo+hi)/2;if(ok(m))hi=m;else lo=m;}return hi;}
  function lcor(src,p){const W=src.width,H=src.height,f=lensMap(p,W,H);let s=(p.sc||100)/100;if(p.edge==='auto')s*=autoScale(p,W,H);
    const cx=W/2,cy=H/2,Rn=Math.hypot(cx,cy),vg=(p.vig||0)/100,mid=Math.max(.02,(p.vmid==null?50:p.vmid)/100),clear=p.edge==='clear',an=-(p.ang||0)*Math.PI/180;
    const g=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'lcor',u:{k:(p.dist||0)/100*.35,a:(p.pv||0)/100*.6,b:(p.ph||0)/100*.6,ca:Math.cos(an),sa:Math.sin(an),s,vg,mid,clr:clear?1:0,cs:[1+(p.ca||0)/100*.006,1,1+(p.cb||0)/100*.006]}});if(g)return g;
    return pix(src,(A,B)=>{const q={x:0,y:0};for(let y=0;y<H;y++)for(let x=0;x<W;x++){const o=(y*W+x)*4;let alpha=0;
      for(let ch=0;ch<3;ch++){f(x+.5,y+.5,s,ch,q);let fx=q.x-.5,fy=q.y-.5;const out=fx<-.5||fy<-.5||fx>W-.5||fy>H-.5;if(clear&&out){if(ch===1)alpha=0;B[o+ch]=0;continue;}
        fx=Math.max(0,Math.min(W-1.001,fx));fy=Math.max(0,Math.min(H-1.001,fy));const ix=fx|0,iy=fy|0,ax=fx-ix,ay=fy-iy,i0=(iy*W+ix)*4,i1=i0+4,i2=i0+W*4,i3=i2+4;
        B[o+ch]=(A[i0+ch]*(1-ax)+A[i1+ch]*ax)*(1-ay)+(A[i2+ch]*(1-ax)+A[i3+ch]*ax)*ay;if(ch===1)alpha=(A[i0+3]*(1-ax)+A[i1+3]*ax)*(1-ay)+(A[i2+3]*(1-ax)+A[i3+3]*ax)*ay;}
      B[o+3]=alpha;if(vg){const r=Math.hypot(x+.5-cx,y+.5-cy)/Rn,t=Math.max(0,Math.min(1,(r-mid*.7)/(1.02-mid*.7))),w=t*t*(3-2*t),m=1+vg*w*(vg>0?.9:.75);for(let ch=0;ch<3;ch++)B[o+ch]=vg>0?B[o+ch]+(255-B[o+ch])*vg*w*.75:B[o+ch]*m;}}});}
  function offset(src,p){const W=src.width,H=src.height,c=mk(W,H),x=c.getContext('2d');let dx=Math.round((p.dx||0)/100*W)%W,dy=Math.round((p.dy||0)/100*H)%H;if(dx<0)dx+=W;if(dy<0)dy+=H;
    for(const ox of[dx-W,dx])for(const oy of[dy-H,dy])x.drawImage(src,ox,oy);return c;}
  function polar(src,p){const W=src.width,H=src.height,cx=W/2,cy=H/2,R=Math.min(W,H)/2,g=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'polar',u:{inv:p.mode==='p2r'?1:0}});if(g)return g;
    if(p.mode==='p2r')return warpPix(src,(x,y,q)=>{const th=x/W*2*Math.PI-Math.PI/2,r=(1-y/H)*R;q.x=cx+Math.cos(th)*r*W/Math.min(W,H);q.y=cy+Math.sin(th)*r*H/Math.min(W,H);});
    return warpPix(src,(x,y,q)=>{const dx=(x-cx)/(W/2),dy=(y-cy)/(H/2),r=Math.hypot(dx,dy);let th=Math.atan2(dy,dx)+Math.PI/2;if(th<0)th+=2*Math.PI;q.x=th/(2*Math.PI)*W;q.y=(1-Math.min(1,r))*H;});}
  const _rf=runFilter;runFilter=function(src,k,p,res){if(k==='lcor')return lcor(src,p);if(k==='offset')return offset(src,p);if(k==='polar')return polar(src,p);return _rf.apply(this,arguments);};
  window.psLens={lensMap,autoScale};
})();

/* ---------- v257 筆刷樣式（筆尖形狀、間距、散佈、大小角度抖動、顏色抖動、流量、筆壓） ---------- */
(function(){
  const BD={on:false,tip:'round',sp:25,sj:0,aj:0,ang:0,dir:false,rnd:100,sc:0,cnt:1,oj:0,flow:100,cj:0,pr:'size',name:'round',tex:null,dual:null};
  const PRE={round:['一般圓頭',null],
    air:['噴槍柔邊',{tip:'round',hard:0,sp:8,flow:12,pr:'op'}],
    ink:['沾水筆（筆壓粗細）',{tip:'round',hard:.9,sp:4,pr:'size',flow:100}],
    flat:['扁筆（書法）',{tip:'flat',sp:4,ang:40,rnd:28,pr:'size'}],
    marker:['麥克筆（同一筆不會越疊越深）',{tip:'square',rnd:45,sp:4,flow:35,hard:.8,ang:30}],
    chalk:['粉筆',{tip:'chalk',sp:14,aj:180,sj:8,flow:90}],
    spray:['噴漆',{tip:'spray',sp:25,aj:180,sc:15,flow:80}],
    dots:['圓點散佈',{tip:'round',hard:1,sp:170,sj:55,sc:110,flow:100}],
    star:['星星散佈',{tip:'star',sp:150,sj:60,aj:180,sc:180,oj:50}],
    leaf:['葉子散佈（前景↔第二色）',{tip:'leaf',sp:110,sj:45,aj:180,sc:140,cnt:2,cj:60}],
    grass:['草',{tip:'grass',sp:30,sj:40,aj:18,dir:false,sc:70,cnt:3,cj:45}],
    rough:['乾筆（毛邊）',{tip:'bristle',sp:6,dir:true,ang:90,rnd:100,aj:4,pr:'size'}],
    crayon:['蠟筆（紙紋）',{tip:'round',hard:.7,sp:8,flow:70,pr:'op',tex:{k:'paper',sc:100,d:85,m:'sub'}}],
    canvas:['油彩（帆布紋）',{tip:'bristle',sp:6,dir:true,ang:90,flow:90,pr:'size',tex:{k:'canvas',sc:100,d:60,m:'mul'}}],
    splat:['水彩斑駁（雙重筆刷）',{tip:'round',hard:.6,sp:10,flow:80,pr:'size',dual:{tip:'spray',s:90,sp:35,sc:60,cnt:2,aj:180,m:'mul'},tex:{k:'paper',sc:140,d:45,m:'mul'}}]};
  /* 紋理（v505）：BD.tex={k 名稱,sc 大小%,d 深度%,m 混合,inv,br 亮度,ct 對比}，灰階的無縫圖，照畫布位置貼住不跟著筆畫跑；BD.dual＝第二個筆尖 {tip,s 大小（主筆刷的 %）,sp,sc,cnt,aj,ang,rnd,m}，跟主筆刷的濃淡混合 */
  const TEXN={paper:'水彩紙',canvas:'帆布',grain:'細砂',wood:'木紋',cloth:'亞麻布'},TEXS=new Map(),MIX={mul:'相乘',sub:'減去',dark:'變暗',over:'覆蓋',burn:'加深',dodge:'加亮',lburn:'線性加深',hard:'強烈',height:'高低'};
  function tex(k){if(TEXS.has(k))return TEXS.get(k);if(!TEXN[k])return null;const N=256,g=new Uint8Array(N*N),lat=(n,sd)=>{const G=new Float32Array(n*n);for(let i=0;i<n*n;i++)G[i]=hsh(i,sd);return(x,y)=>{x=x/N*n;y=y/N*n;const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,s=t=>t*t*(3-2*t),q=(i,j)=>G[((j%n+n)%n)*n+(i%n+n)%n];return(q(a,b)*(1-s(u))+q(a+1,b)*s(u))*(1-s(v))+(q(a,b+1)*(1-s(u))+q(a+1,b+1)*s(u))*s(v);};};
    const A=lat(64,21),B=lat(128,22),C=lat(24,23),W=lat(16,24);for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v;if(k==='paper')v=(A(x,y)*.5+B(x,y)*.35+C(x,y)*.15-.5)*2.1+.5;else if(k==='grain')v=(B(x,y)*.4+hsh(y*N+x,25)*.6-.5)*1.5+.5;
        else if(k==='canvas'){const p=8,o=((x/p|0)+(y/p|0))&1,u=(x%p+.5)/p,w=(y%p+.5)/p;v=(o?Math.sin(u*Math.PI):Math.sin(w*Math.PI))*.75+.12+(hsh(y*N+x,26)-.5)*.2;}
        else if(k==='cloth'){v=.5+.28*Math.sin(x*Math.PI/2+W(x,y)*2)+.28*Math.sin(y*Math.PI/2+W(y,x)*2)+(hsh(y*N+x,27)-.5)*.3;}
        else{const t=y+W(x,y)*26;v=.5+.38*Math.sin(t*Math.PI*2/16)*(.5+C(x,y))+(hsh((y*N)+(x>>4),28)-.5)*.35;}
        g[y*N+x]=Math.max(0,Math.min(255,v*255));}
    const T={w:N,h:N,g};TEXS.set(k,T);return T;}
  /* 兩個濃淡怎麼合在一起（0-1） */
  const mixA=(m,a,b)=>{switch(m){case'sub':return a-(1-b);case'dark':return Math.min(a,b);case'over':return a<.5?2*a*b:1-2*(1-a)*(1-b);case'burn':return b<=0?0:1-(1-a)/b;case'dodge':return b>=1?a>0?1:0:a/(1-b);case'lburn':return a+b-1;case'hard':return a+b>=1?a:0;case'height':return(a-(1-b)*1.15)*3;default:return a*b;}};
  /* 主筆畫畫好後（T 是這一塊的暫存畫布，左上角是圖片的 x0,y0），套上第二個筆尖和紋理 */
  function post(T,x0,y0,st,k){const D=BD.dual,X=BD.tex&&tex(BD.tex.k);if(!D&&!X)return;const w=T.width,h=T.height,x=T.getContext('2d',{willReadFrequently:true}),I=x.getImageData(0,0,w,h),d=I.data;let A=null;
    if(D){const U=mk(w,h),u=U.getContext('2d',{willReadFrequently:true});u.translate(-x0,-y0);const im=tinted(D.tip,D.hard!=null?D.hard:.8,'#000000');for(const q of st.d2||[]){if(q.x+q.r<x0||q.x-q.r>x0+w||q.y+q.r<y0||q.y-q.r>y0+h)continue;u.save();u.translate(q.x,q.y);u.rotate(q.a);u.scale(q.D/im.width,q.D/im.width*(D.rnd||100)/100);u.drawImage(im,-im.width/2,-im.height/2);u.restore();}A=u.getImageData(0,0,w,h).data;}
    const t=BD.tex,z=X?100/(t.sc||100)/k:1,dp=X?Math.max(0,Math.min(1,(t.d==null?100:t.d)/100)):0,br=X?(t.br||0)/255:0,ct=X?1+(t.ct||0)/100:1;
    for(let j=0,o=3;j<h;j++){const ty=X?((Math.floor((j+y0)*z)%X.h)+X.h)%X.h*X.w:0;for(let i=0;i<w;i++,o+=4){let a=d[o];if(!a)continue;a/=255;if(A)a=mixA(D.m,a,A[o]/255);if(X){let g=X.g[ty+Math.floor((i+x0)*z)%X.w]/255;g=(g-.5)*ct+.5+br;if(t.inv)g=1-g;g=g<0?0:g>1?1:g;a=mixA(t.m,a,1-dp*(1-g));}d[o]=a<=0?0:a>=1?255:a*255+.5;}}
    x.putImageData(I,0,0);}
  /* 第二個筆尖自己的落點 */
  function gen2(st,k){const D=BD.dual,P=st.pts,s0=Math.max(1,S.brush.size*k*(D.s||100)/100),step=Math.max(.5,s0*(D.sp||25)/100);st.d2=st.d2||[];let j=st.dj2||0,acc=st.acc2==null?step:st.acc2;const emit=(x,y)=>{const i=st.d2.length;for(let c=0;c<(D.cnt||1);c++){const n=i*11+c*37+5000,q=(D.sc||0)/100*s0;const Z=s0*(1-(D.sj||0)/100*hsh(n,31));st.d2.push({x:x+q*(hsh(n,32)*2-1),y:y+q*(hsh(n,33)*2-1),D:Z,a:((D.ang||0)+(D.aj||0)*(hsh(n,34)*2-1))*Math.PI/180,r:Z*.71+2});}};
    if(!j){emit(P[0].x,P[0].y);j=1;acc=0;}for(;j<P.length;j++){const A=P[j-1],B=P[j],dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy);if(L<1e-6)continue;let t=step-acc;while(t<=L){emit(A.x+dx*t/L,A.y+dy*t/L);t+=step;}acc=L-(t-step);}st.dj2=j;st.acc2=acc;}
  const TIPS={round:'圓形',square:'方形',flat:'扁圓',chalk:'粉筆顆粒',spray:'噴點',star:'星星',leaf:'葉子',grass:'草葉',bristle:'毛刷'};
  window.psBrushDyn={BD,PRE,TIPS,TEXN,MIX,putTex:(k,name,t)=>{TEXS.set(k,t);TEXN[k]='◆ '+name;},hasTex:k=>!!tex(k),setPre:n=>setPre(n),syncUI:()=>syncUI(),save:()=>save()};
  const hsh=(i,s)=>{let h=Math.imul(i^0x9e3779b9,0x85ebca6b)^Math.imul(s+1,0xc2b2ae35);h^=h>>>15;h=Math.imul(h,0x27d4eb2f);h^=h>>>13;return(h>>>0)/4294967296;};
  /* 筆尖（白色＋透明度），R×R */
  const TC=new Map();
  function tipCv(tip,hard){if(/^[ua]_/.test(String(tip))){const u=window.psBrushTips&&psBrushTips.cv(tip);return u||tipCv('round',hard);}const key=tip+'|'+(tip==='round'?Math.round(hard*20):0);if(TC.has(key))return TC.get(key);const R=128,c=mk(R,R),x=c.getContext('2d'),h=R/2;x.fillStyle='#fff';
    if(tip==='round'){const g=x.createRadialGradient(h,h,0,h,h,h),hd=Math.min(.98,hard);g.addColorStop(0,'#fff');g.addColorStop(hd,'#fff');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.beginPath();x.arc(h,h,h,0,7);x.fill();}
    else if(tip==='square')x.fillRect(4,4,R-8,R-8);
    else if(tip==='flat'){x.beginPath();x.ellipse(h,h,h-2,h-2,0,0,7);x.fill();}
    else if(tip==='chalk'||tip==='spray'||tip==='bristle'){const id=x.createImageData(R,R),d=id.data;for(let y=0;y<R;y++)for(let X=0;X<R;X++){const dx=(X-h)/h,dy=(y-h)/h,r=Math.hypot(dx,dy);if(r>=1)continue;let a=0;
        if(tip==='chalk'){const n=hsh(y*R+X,7),n2=hsh((y>>2)*R+(X>>2),11);a=(n*.55+n2*.45)>(.35+r*.45)?255:0;}
        else if(tip==='spray'){a=hsh(y*R+X,3)>.86+r*.1?255:0;}
        else{const lane=hsh(X>>1,5),lane2=hsh((X>>3),9);a=(lane*.7+lane2*.3)>.32?Math.round(255*(1-Math.pow(Math.abs(dy),6))):0;if(Math.abs(dx)>.92)a=0;}
        const o=(y*R+X)*4;d[o]=d[o+1]=d[o+2]=255;d[o+3]=a;}x.putImageData(id,0,0);}
    else if(tip==='star'){x.beginPath();for(let i=0;i<10;i++){const r=i%2?h*.42:h-2,a=-Math.PI/2+i*Math.PI/5;x.lineTo(h+r*Math.cos(a),h+r*Math.sin(a));}x.closePath();x.fill();}
    else if(tip==='leaf'){x.beginPath();x.moveTo(h,4);x.quadraticCurveTo(R-14,h,h,R-4);x.quadraticCurveTo(14,h,h,4);x.fill();x.globalCompositeOperation='destination-out';x.strokeStyle='#000';x.lineWidth=3;x.beginPath();x.moveTo(h,14);x.lineTo(h,R-10);x.stroke();}
    else if(tip==='grass'){x.beginPath();x.moveTo(h-9,R-2);x.quadraticCurveTo(h-4,h,h+3,2);x.quadraticCurveTo(h+1,h,h+9,R-2);x.closePath();x.fill();}
    TC.set(key,c);return c;}
  const TT=new Map();
  function tinted(tip,hard,col){const key=tip+'|'+Math.round(hard*20)+'|'+col;let c=TT.get(key);if(c)return c;const t=tipCv(tip,hard);c=mk(t.width,t.height);const x=c.getContext('2d');x.drawImage(t,0,0);x.globalCompositeOperation='source-in';x.fillStyle=col;x.fillRect(0,0,c.width,c.height);
    while(TT.size>(t.width>500?14:120))TT.delete(TT.keys().next().value);TT.set(key,c);return c;}
  const mixHex=(a,b,t)=>{const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16),f=s=>Math.round(((A>>s)&255)*(1-t)+((B>>s)&255)*t);return'#'+((1<<24)|(f(16)<<16)|(f(8)<<8)|f(0)).toString(16).slice(1);};
  /* 筆壓：記住最近一次的壓力 */
  let lastPr=.5,hasPen=false;
  addEventListener('pointermove',e=>{if(e.pointerType==='pen'){hasPen=true;lastPr=e.pressure||lastPr;}},true);addEventListener('pointerdown',e=>{hasPen=e.pointerType==='pen';if(hasPen)lastPr=e.pressure||.5;},true);
  function genDabs(st){const l=st.l,k=l.bmp.width/l.w,b=S.brush,P=st.pts,D0=Math.max(1,b.size*k),step=Math.max(.5,D0*BD.sp/100);
    st.dabs=st.dabs||[];let j=st.dj||0,acc=st.dacc==null?step:st.dacc;const col=st.key==='mask'?'#ffffff':b.color,col2=b.color2||'#ffffff',hard=BD.hard!=null?BD.hard:b.hard;
    for(const q of P)if(q.pr==null)q.pr=st.pen?lastPr:1;
    const emit=(x,y,pr,seg)=>{const i=st.dabs.length;for(let c=0;c<BD.cnt;c++){const n=i*7+c*131,r1=hsh(n,1),r2=hsh(n,2),r3=hsh(n,3),r4=hsh(n,4),r5=hsh(n,5),r6=hsh(n,6);
        let D=D0*(1-BD.sj/100*r1);if(BD.pr==='size')D*=Math.max(.05,pr);let al=BD.flow/100*(1-BD.oj/100*r2);if(BD.pr==='op')al*=pr;
        const a=(BD.ang+(BD.dir?seg*180/Math.PI:0)+BD.aj*(r3*2-1))*Math.PI/180,sc=BD.sc/100*D0;const xx=x+sc*(r4*2-1),yy=y+sc*(r5*2-1);
        const cc=st.erase?'#000000':BD.cj>0?mixHex(col,col2,Math.round(BD.cj/100*r6*8)/8):col;
        st.dabs.push({x:xx,y:yy,D,a,al,col:cc,r:D/2*1.42+2});}};
    if(j===0&&!st.dabs.length){emit(P[0].x,P[0].y,P[0].pr,0);j=1;acc=0;}
    for(;j<P.length;j++){const A=P[j-1],B=P[j],dx=B.x-A.x,dy=B.y-A.y,L=Math.hypot(dx,dy),seg=Math.atan2(dy,dx);if(L<1e-6)continue;let t=step-acc;
      while(t<=L){const u=t/L;emit(A.x+dx*u,A.y+dy*u,A.pr+(B.pr-A.pr)*u,seg);t+=step;}acc=L-(t-step);}
    st.dj=j;st.dacc=acc;return hard;}
  function dabStroke(st){const l=st.l,cv=l[st.key||'bmp'],c=cv.getContext('2d'),b=S.brush,W=cv.width,H=cv.height,first=st.dabs==null;const n0=st.dabs?st.dabs.length:0,hard=genDabs(st),ds=st.dabs,kk=l.bmp.width/l.w;if(BD.dual)gen2(st,kk);
    if(ds.length===n0&&!first)return;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=n0;i<ds.length;i++){const d=ds[i];x0=Math.min(x0,d.x-d.r);y0=Math.min(y0,d.y-d.r);x1=Math.max(x1,d.x+d.r);y1=Math.max(y1,d.y+d.r);}
    x0=clamp(Math.floor(x0),0,W);y0=clamp(Math.floor(y0),0,H);x1=clamp(Math.ceil(x1),0,W);y1=clamp(Math.ceil(y1),0,H);if(x1<=x0||y1<=y0)return;
    if(!st.key||st.key==='bmp')markBox(cv,st.base,x0,y0,x1,y1);
    const w=x1-x0,h=y1-y0,T=mk(w,h),tx=T.getContext('2d');tx.translate(-x0,-y0);const tip=BD.tip;
    for(const d of ds){if(d.x+d.r<x0||d.x-d.r>x1||d.y+d.r<y0||d.y-d.r>y1)continue;const im=tinted(tip,hard,d.col);tx.save();tx.globalAlpha=Math.max(0,Math.min(1,d.al));tx.translate(d.x,d.y);tx.rotate(d.a);tx.scale(d.D/im.width,d.D/im.width*BD.rnd/100);tx.drawImage(im,-im.width/2,-im.height/2);tx.restore();}
    if(BD.tex||BD.dual)post(T,x0,y0,st,kk);
    c.save();c.setTransform(1,0,0,1,0,0);c.beginPath();c.rect(x0,y0,w,h);c.clip();c.clearRect(x0,y0,w,h);c.drawImage(st.base,x0,y0,w,h,x0,y0,w,h);clipSel(c,l);
    c.globalCompositeOperation=st.erase?'destination-out':'source-over';c.globalAlpha=b.op;const mg_=st.key==='mask'&&!st.erase?psMaskGray(b.color):1;if(mg_<.996){c.globalCompositeOperation='destination-out';if(mg_>=.004){c.drawImage(T,x0,y0);c.globalCompositeOperation='lighter';c.globalAlpha=b.op*mg_;}}c.drawImage(T,x0,y0);c.restore();
    if(first&&((l.sf&&l.sf.some(f=>f.on!==false))||(l.ol&&l.ol.on)||fxSig(l).length))dirty();else layerDirty(l,x0,y0,x1,y1);}
  const _ps=paintStroke;paintStroke=function(st){if(BD.on&&(S.tool==='brush'||S.tool==='eraser'||st.dyn)){if(st.pen==null)st.pen=hasPen;return dabStroke(st);}return _ps(st);};
  function setPre(name){const p=PRE[name];if(!p)throw new Error('沒有這個筆刷樣式：'+name+'（可用：'+Object.keys(PRE).join('、')+'）');
    Object.assign(BD,{on:false,tip:'round',sp:25,sj:0,aj:0,ang:0,dir:false,rnd:100,sc:0,cnt:1,oj:0,flow:100,cj:0,pr:'size',hard:undefined,tex:null,dual:null,name});if(p[1]){Object.assign(BD,p[1]);BD.on=true;if(p[1].hard!=null){S.brush.hard=p[1].hard;const h=$('#oHard');if(h){h.value=Math.round(S.brush.hard*100);$('#oHardV').textContent=h.value;}}}delete BD.hard;
    save();syncUI();}
  function save(){try{localStorage.setItem('raby_ps_brushdyn',JSON.stringify(BD));}catch(e){}}
  try{const s=JSON.parse(localStorage.getItem('raby_ps_brushdyn')||'null');if(s)Object.assign(BD,s);}catch(e){}
  /* 介面 */
  const opt=$('#opt'),box=el('span');box.id='bdOpt';box.style.cssText='display:none;gap:6px;align-items:center';
  box.innerHTML='<label>筆刷樣式 <select id="bdPre">'+Object.entries(PRE).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('')+'<option value="custom">自訂</option></select></label><button id="bdMore" title="筆尖形狀、間距、散佈、抖動、筆壓">設定…</button>';
  if(opt){const hd=$('#oHard');const lab=hd&&hd.closest('label');(lab?lab.after(box):opt.append(box));}
  function syncUI(){const s=$('#bdPre');if(s)s.value=BD.on?(PRE[BD.name]?BD.name:'custom'):'round';const p=document.querySelector('.bdPan');if(p)fill(p);}
  const showFor=t=>t==='brush'||t==='eraser';
  const _st=setTool;setTool=function(t){_st(t);box.style.display=showFor(t)?'inline-flex':'none';if(!showFor(t)){const p=document.querySelector('.bdPan');if(p)p.remove();}};
  if(box.isConnected){$('#bdPre').onchange=e=>{setPre(e.target.value==='custom'?'round':e.target.value);e.target.blur();toast(BD.on?'筆刷樣式：'+PRE[BD.name][0]:'一般圓頭筆刷');};$('#bdMore').onclick=()=>panel();}
  const ROWS=[['sp','間距（筆刷大小的 %）',1,300],['sj','大小抖動 %',0,100],['ang','角度',-180,180],['aj','角度抖動 ±',0,180],['rnd','圓度 %',5,100],['sc','散佈 %',0,400],['cnt','每次幾個',1,8],['oj','透明抖動 %',0,100],['flow','流量（每一點的濃度）%',1,100],['cj','前景↔第二色 混色 %',0,100]];
  function fill(p){p.querySelector('#bdTip').value=BD.tip;p.querySelector('#bdPr').value=BD.pr;p.querySelector('#bdDir').checked=!!BD.dir;p.querySelector('#bdOn').checked=!!BD.on;ROWS.forEach(([k])=>{const i=p.querySelector('[data-k="'+k+'"]');i.value=BD[k];i.nextElementSibling.textContent=BD[k];});
    const op=(e,L,v)=>{e.textContent='';L.forEach(([k,n])=>e.append(new Option(n,k)));e.value=v;};op(p.querySelector('#bdTex'),[['','不用'],...Object.entries(TEXN)],BD.tex?BD.tex.k:'');op(p.querySelector('#bdDu'),[['','不用'],...Object.entries(TIPS)],BD.dual?BD.dual.tip:'');for(const[i,g]of[['#bdTexM','tex'],['#bdDuM','dual']]){const e=p.querySelector(i);op(e,Object.entries(MIX),BD[g]?BD[g].m||'mul':'mul');e.style.visibility=BD[g]?'':'hidden';}
    p.querySelectorAll('.bd2').forEach(e=>{const i=e.querySelector('input'),o=BD[i.dataset.g];e.style.display=o?'flex':'none';if(o){i.value=o[i.dataset.q]==null?100:o[i.dataset.q];i.nextElementSibling.textContent=Math.round(i.value);}});prev(p);}
  function prev(p){const cv=p.querySelector('canvas'),x=cv.getContext('2d');x.clearRect(0,0,cv.width,cv.height);x.fillStyle='#2a2a2e';x.fillRect(0,0,cv.width,cv.height);
    const fake={l:{bmp:{width:1},w:1},key:'bmp',pts:[],erase:false,pen:true};for(let i=0;i<=60;i++){const u=i/60;fake.pts.push({x:20+u*(cv.width-40),y:cv.height/2+Math.sin(u*Math.PI*2)*cv.height*.22,pr:Math.sin(u*Math.PI)*.9+.1});}
    const sz=S.brush.size;S.brush.size=Math.min(28,Math.max(10,sz));const T=mk(cv.width,cv.height);try{genDabs(fake);if(BD.dual)gen2(fake,1);}finally{S.brush.size=sz;}const X0=x;{const x=T.getContext('2d');
    for(const d of fake.dabs){const im=tinted(BD.tip,S.brush.hard,d.col);x.save();x.globalAlpha=Math.max(0,Math.min(1,d.al))*S.brush.op;x.translate(d.x,d.y);x.rotate(d.a);x.scale(d.D/im.width,d.D/im.width*BD.rnd/100);x.drawImage(im,-im.width/2,-im.height/2);x.restore();}}
    post(T,0,0,fake,1);X0.drawImage(T,0,0);}
  function panel(){let p=document.querySelector('.bdPan');if(p){p.remove();return;}p=el('div','bdPan');p.style.cssText='position:fixed;right:330px;top:96px;z-index:60;width:300px;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:14px;padding:12px;box-shadow:0 10px 30px #0008;font-size:12px';
    p.innerHTML='<b>筆刷設定</b><label style="float:right"><input type="checkbox" id="bdOn"> 使用</label><canvas width="276" height="70" style="display:block;margin:8px 0;border-radius:8px"></canvas>'+
      '<div style="display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center"><span>筆尖</span><select id="bdTip">'+Object.entries(TIPS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')+'</select>'+
      '<span>筆壓控制</span><select id="bdPr"><option value="size">粗細</option><option value="op">濃淡</option><option value="none">不用</option></select></div>'+
      ROWS.map(([k,n,a,b])=>`<label style="display:flex;gap:6px;align-items:center;margin-top:4px"><span style="flex:0 0 118px">${n}</span><input type="range" min="${a}" max="${b}" data-k="${k}" style="flex:1"><span style="width:30px;text-align:right"></span></label>`).join('')+
      '<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px;display:grid;grid-template-columns:auto 1fr auto;gap:5px 8px;align-items:center"><span style="white-space:nowrap">紋理</span><select id="bdTex"></select><select id="bdTexM"></select><span style="white-space:nowrap">第二筆尖</span><select id="bdDu"></select><select id="bdDuM"></select></div>'+
      [['tex','sc','紋理大小 %',10,400],['tex','d','紋理深度 %',0,100],['dual','s','第二筆尖大小 %',5,300],['dual','sp','第二筆尖間距 %',1,300],['dual','sc','第二筆尖散佈 %',0,400]].map(([g,k,n,a,b])=>`<label class="bd2 bd2-${g}" style="display:flex;gap:6px;align-items:center;margin-top:4px"><span style="flex:0 0 118px">${n}</span><input type="range" min="${a}" max="${b}" data-g="${g}" data-q="${k}" style="flex:1"><span style="width:30px;text-align:right"></span></label>`).join('')+
      '<label style="display:block;margin-top:6px"><input type="checkbox" id="bdDir"> 角度跟著筆畫方向</label><div style="color:var(--mut);margin-top:6px">沒有繪圖板時「筆壓」不作用。</div><div style="text-align:right;margin-top:8px"><button id="bdClose">關閉</button></div>';
    document.body.append(p);const ch=()=>{BD.on=true;BD.name='custom';p.querySelector('#bdOn').checked=true;save();const s=$('#bdPre');if(s)s.value='custom';prev(p);};
    p.querySelector('#bdTip').onchange=e=>{BD.tip=e.target.value;ch();};p.querySelector('#bdPr').onchange=e=>{BD.pr=e.target.value;ch();};p.querySelector('#bdDir').onchange=e=>{BD.dir=e.target.checked;ch();};
    p.querySelector('#bdOn').onchange=e=>{BD.on=e.target.checked;save();syncUI();};
    p.style.maxHeight='calc(100vh - 120px)';p.style.overflow='auto';p.querySelector('#bdTex').onchange=e=>{BD.tex=e.target.value?{sc:100,d:80,m:'mul',...(BD.tex||{}),k:e.target.value}:null;ch();fill(p);};p.querySelector('#bdDu').onchange=e=>{BD.dual=e.target.value?{s:80,sp:40,sc:30,cnt:1,aj:180,m:'mul',...(BD.dual||{}),tip:e.target.value}:null;ch();fill(p);};p.querySelector('#bdTexM').onchange=e=>{BD.tex={...BD.tex,m:e.target.value};ch();};p.querySelector('#bdDuM').onchange=e=>{BD.dual={...BD.dual,m:e.target.value};ch();};
    p.querySelectorAll('input[data-q]').forEach(i=>i.oninput=()=>{const g=i.dataset.g;BD[g]={...BD[g],[i.dataset.q]:+i.value};i.nextElementSibling.textContent=i.value;ch();});
    p.querySelectorAll('input[data-k]').forEach(i=>i.oninput=()=>{BD[i.dataset.k]=+i.value;i.nextElementSibling.textContent=i.value;ch();});
    p.querySelector('#bdClose').onclick=()=>p.remove();fill(p);}
  syncUI();
  /* 指令 */
  reg('brush.style','筆刷樣式（筆尖、間距、散佈、抖動、筆壓）','preset（'+Object.keys(PRE).join('/')+'）或 tip（'+Object.keys(TIPS).join('/')+'）、spacing、sizeJitter、angle、angleJitter、roundness、scatter、count、opacityJitter、flow、colorJitter、follow、pressure size/op/none、texture（'+Object.keys(TEXN).join('/')+' 或 {k,sc 大小%,d 深度%,m '+Object.keys(MIX).join('/')+',inv}；false＝不用）、dual（第二個筆尖 {tip,s,sp,sc,cnt,m}；false＝不用）、off',a=>{
    if(a.off){BD.on=false;save();syncUI();return{nocommit:true,result:{on:false}};}if(a.preset)setPre(a.preset);
    const M={tip:'tip',spacing:'sp',sizeJitter:'sj',angle:'ang',angleJitter:'aj',roundness:'rnd',scatter:'sc',count:'cnt',opacityJitter:'oj',flow:'flow',colorJitter:'cj',follow:'dir',pressure:'pr'};let any=false;
    for(const[k,v]of Object.entries(M))if(a[k]!=null){BD[v]=v==='tip'||v==='pr'?String(a[k]):v==='dir'?!!a[k]:+a[k];any=true;}if(a.texture!=null){const t=a.texture===false?null:typeof a.texture==='string'?{k:a.texture}:a.texture;if(t&&!tex(t.k))throw new Error('沒有這種紋理：'+t.k);BD.tex=t?{sc:100,d:80,m:'mul',...t}:null;any=true;}if(a.dual!=null){if(a.dual&&!TIPS[a.dual.tip])throw new Error('沒有這種筆尖：'+a.dual.tip);BD.dual=a.dual?{s:80,sp:40,sc:30,cnt:1,aj:180,m:'mul',...a.dual}:null;any=true;}if(BD.tip&&!TIPS[BD.tip])throw new Error('沒有這種筆尖：'+BD.tip);
    if(any){BD.on=true;if(!a.preset)BD.name='custom';}save();syncUI();return{nocommit:true,result:{...BD}};});
  reg('brush.paint','用目前的筆刷在圖片圖層上畫一筆','layer, points:[[x,y]…] 或 [[x,y,筆壓]…]（畫布像素）, size, color, opacity（0-1）, erase',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('要是圖片圖層');if(l.locked)throw new Error('這層鎖住了');
    const pts=(a.points||[]).map(p=>Array.isArray(p)?{x:+p[0],y:+p[1],pr:p[2]}:{x:+p.x,y:+p.y,pr:p.pressure});if(!pts.length)throw new Error('要給 points');
    const s0=S.brush.size,c0=S.brush.color,o0=S.brush.op;if(a.size)S.brush.size=+a.size;if(a.color)S.brush.color=a.color;if(a.opacity!=null)S.brush.op=+a.opacity;
    try{const key=(S.maskEdit&&l.mask)?'mask':'bmp',base=l[key];l[key]=cloneCv(base);const st={l,key,base,erase:!!a.erase,dyn:true,pen:pts.some(q=>q.pr!=null),pts:[]};
      for(const q of pts){const b=docToBmp(l,q);b.pr=q.pr==null?1:+q.pr;st.pts.push(b);(BD.on?dabStroke:_ps)(st);}}
    finally{S.brush.size=s0;S.brush.color=c0;S.brush.op=o0;}S._lbl='筆刷';return true;});
})();

/* 遮罩段落（每種圖層都有，做法在後面的 psMask，v510）；要放在精簡介面那段前面，才會變成可以收合的段落 */
{const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments),l=sel(),P=$('#props');if(l&&P&&!l.qm&&!l.tmpAdj&&window.psMask)psMask.section(P,l);return r;};}

/* v263 資料組（像 Photoshop 的「變數／資料組」）：用 CSV（或從 Excel 複製貼上）一列做一張圖。欄位名稱＝圖層名稱：
   文字圖層換字、圖片圖層換成同名的圖（cover 填滿原本的框；智慧型物件照原本扭曲）、形狀圖層填 #色碼 換顏色；欄位名稱加「（顯示）」＝控制那層顯示（顯示／隱藏）。「檔名」欄＝輸出的檔名。 */
(function(){
  const IMGS=new Map();let LAST='';
  function parseCSV(t){t=String(t||'').replace(/^\uFEFF/,'');const first=t.split(/\r?\n/)[0]||'',sep=first.includes('\t')?'\t':(first.split(';').length>first.split(',').length?';':',');const rows=[];let row=[],f='',q=false;
    for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}else if(c==='"'&&f==='')q=true;else if(c===sep){row.push(f);f='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x!==''))rows.push(row);row=[];}else f+=c;}
    row.push(f);if(row.some(x=>x!==''))rows.push(row);if(rows.length<2)throw new Error('至少要有標題列＋一列資料（第一列寫圖層名稱）');const head=rows[0].map(h=>h.trim());return{head,rows:rows.slice(1).map(r=>head.map((_,j)=>r[j]!=null?r[j]:''))};}
  const VIS=/[（(](顯示|visible)[)）]$/i,isFile=h=>/^(檔名|檔案名稱|filename|file)$/i.test(h);
  function plan(head){const cols=[],unknown=[];head.forEach((h,j)=>{if(isFile(h))return;const vis=VIS.test(h),nm=h.replace(VIS,'').trim(),ls=S.layers.filter(l=>(l.name||'').trim()===nm);if(!ls.length){unknown.push(h);return;}cols.push({j,h,vis,ls});});return{cols,unknown,fileCol:head.findIndex(isFile)};}
  const keyOf=s=>String(s||'').trim().toLowerCase().replace(/^.*[\\/]/,'');
  function findImg(v){const k=keyOf(v);if(!k)return null;if(IMGS.has(k))return IMGS.get(k);const b=k.replace(/\.[a-z0-9]+$/,'');for(const[n,f]of IMGS)if(n.replace(/\.[a-z0-9]+$/,'')===b)return f;return null;}
  const IC=new Map();async function loadImg(v){const f=findImg(v);let src=f;if(!f){if(!/^(https?:|data:image\/)/i.test(String(v).trim()))return null;src=String(v).trim();}if(IC.has(src))return IC.get(src);
    let bm=null;try{if(src instanceof Blob)bm=await createImageBitmap(src);else{const r=await fetch(src);if(r.ok)bm=await createImageBitmap(await r.blob());}}catch(e){bm=null;}IC.set(src,bm);return bm;}
  const cover=(img,W,H)=>{const c=mk(W,H),g=c.getContext('2d'),iw=img.width,ih=img.height,k=Math.max(W/iw,H/ih);g.imageSmoothingQuality='high';g.drawImage(img,(W-iw*k)/2,(H-ih*k)/2,iw*k,ih*k);return c;};
  const TRUE=/^(顯示|是|有|true|yes|show|1|v|✓|o)$/i,FALSE=/^(隱藏|否|無|false|no|hide|0|x|✗)$/i;
  async function applyRow(P,r,notes){for(const c of P.cols){const v=r[c.j];for(const l of c.ls){if(c.vis){if(TRUE.test(v.trim()))l.visible=true;else if(FALSE.test(v.trim()))l.visible=false;continue;}if(v==='')continue;
      if(l.type==='text'){l.text=v.replace(/\\n/g,'\n');measureText(l);}
      else if(l.type==='image'){const img=await loadImg(v);if(!img){notes.add('找不到圖片「'+v+'」（請一起選這些圖片檔）');continue;}if(l.so&&window.psSmart)psSmart.replace(l,img,'cover');else{const nb=cover(img,l.bmp.width,l.bmp.height);l.bmp=nb;if(l.mask&&(l.mask.width!==nb.width||l.mask.height!==nb.height))l.mask=null;}}
      else if(l.type==='shape'){if(/^#?[0-9a-f]{6}$/i.test(v.trim())){l.fill=(v.trim()[0]==='#'?'':'#')+v.trim();l.fillOn=true;}else notes.add('「'+c.h+'」是形狀圖層，要填 #色碼');}
      else notes.add('「'+c.h+'」這種圖層不能換內容（可以用「（顯示）」欄控制顯示）');}}}
  const snapL=()=>S.layers.map(l=>[l,{...l}]),undo=s=>{s.forEach(([l,o])=>{for(const k of Object.keys(l))if(!(k in o))delete l[k];Object.assign(l,o);});};
  function rowsOf(spec,n){if(!spec)return[...Array(n).keys()];const out=new Set();String(spec).split(/[,，、\s]+/).forEach(p=>{const m=p.match(/^(\d+)(?:-(\d+|end))?$/);if(!m)return;const a=+m[1],b=m[2]?(m[2]==='end'?n:+m[2]):a;for(let i=a;i<=Math.min(b,n);i++)if(i>=1)out.add(i-1);});return[...out].sort((x,y)=>x-y);}
  function check(a){const d=parseCSV(a.csv!=null?a.csv:LAST),P=plan(d.head);const miss=new Set();P.cols.forEach(c=>{if(c.vis||!c.ls.some(l=>l.type==='image'))return;d.rows.forEach(r=>{const v=r[c.j];if(v&&!findImg(v)&&!/^(https?:|data:image\/)/i.test(v.trim()))miss.add(v);});});
    return{rows:d.rows.length,columns:P.cols.map(c=>({column:c.h,layers:c.ls.length,type:c.vis?'顯示':c.ls[0].type})),unknown:P.unknown,fileColumn:P.fileCol>=0?d.head[P.fileCol]:null,missingImages:[...miss]};}
  async function preview(a){const d=parseCSV(a.csv!=null?a.csv:LAST),P=plan(d.head);if(!P.cols.length)throw new Error('沒有一欄的名稱跟圖層名稱一樣（第一列要寫圖層名稱）');const i=Math.max(1,Math.min(d.rows.length,Math.round(+a.row||1)));const notes=new Set();await applyRow(P,d.rows[i-1],notes);S._lbl='套用資料第 '+i+' 列';dirty();commit();buildProps&&buildProps();return{row:i,notes:[...notes]};}
  async function run(a,onP){a=a||{};const d=parseCSV(a.csv!=null?a.csv:LAST),P=plan(d.head);if(!P.cols.length)throw new Error('沒有一欄的名稱跟圖層名稱一樣（第一列要寫圖層名稱）');const idx=rowsOf(a.rows,d.rows.length);if(!idx.length)throw new Error('沒有要做的列');if(idx.length>500)throw new Error('一次最多 500 列');
    const fmt=a.format==='png'?'image/png':a.format==='webp'?'image/webp':'image/jpeg',ext={'image/png':'png','image/webp':'webp','image/jpeg':'jpg'}[fmt],q=Math.max(.3,Math.min(1,(+a.quality||90)/100)),sc=Math.max(.1,Math.min(4,+a.scale||1)),W=Math.round(S.doc.w*sc),H=Math.round(S.doc.h*sc);
    const files=[],used=new Set(),notes=new Set(),s0=snapL();try{for(let k=0;k<idx.length;k++){const r=d.rows[idx[k]];undo(s0);await applyRow(P,r,notes);
        const cv=mk(W,H),g=cv.getContext('2d');if(fmt==='image/jpeg'){g.fillStyle='#fff';g.fillRect(0,0,W,H);}renderDoc(cv,sc,true);let c2=cv;if(fmt==='image/jpeg'){c2=mk(W,H);const x=c2.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,H);x.drawImage(cv,0,0);}
        const blob=await new Promise(res=>c2.toBlob(res,fmt,q));if(!blob)throw new Error('圖片太大做不出來');
        let base=(P.fileCol>=0?r[P.fileCol]:'')||((a.name||'raby')+'-'+String(idx[k]+1).padStart(String(d.rows.length).length,'0'));base=base.replace(/\.(jpe?g|png|webp)$/i,'').replace(/[\\/:*?"<>|\r\n]+/g,'_').slice(0,80)||'圖';let nm=base,n2=2;while(used.has(nm.toLowerCase()))nm=base+'-'+n2++;used.add(nm.toLowerCase());
        files.push({name:nm+'.'+ext,blob});onP&&onP(k+1,idx.length);if(k%3===2)await new Promise(res=>setTimeout(res,0));}}
    finally{undo(s0);dirty();}
    if(!a.noDownload){if(files.length>1&&a.zip!==false&&window.rabyZip)download(await rabyZip(files),(a.name||'資料組')+'-'+files.length+'張.zip');else for(const f of files){download(f.blob,f.name);await new Promise(r=>setTimeout(r,350));}}
    return{count:files.length,files:a.noDownload?files:files.map(f=>f.name),notes:[...notes],unknown:P.unknown};}
  window.psData={parseCSV,check,preview,run,images:IMGS,setCSV:t=>{LAST=t;}};
  reg('data.check','檢查資料（CSV）：哪些欄位對到哪些圖層、缺哪些圖片','csv（文字，第一列＝圖層名稱）',a=>check(a));
  reg('data.preview','把資料的某一列套到目前文件看看（可以復原）','csv, row（第幾列資料，從 1 開始）',a=>preview(a));
  reg('data.export','資料組批次匯出：每一列做一張圖','csv, rows（"1-3, 5"，不給＝全部）, format（jpg／png／webp）, quality, scale（倍數）, name, zip, noDownload, images（圖片網址請直接寫在格子裡）',a=>run(a));
  reg('data.images','（給指令用）加入資料組要用的圖片','urls（網址陣列）',async a=>{for(const u of (a.urls||[])){const b=await (await fetch(u)).blob();IMGS.set(keyOf(decodeURIComponent(u.split('?')[0])),b);}return{images:IMGS.size};});
  /* 介面 */
  function ui(){if(!S.layers.length)return toast('先做好一張版面（要換的文字、圖片圖層取好名字）');$('#dExp')&&$('#dExp').open&&$('#dExp').close();const d=document.createElement('dialog');d.className='dsDlg';
    d.innerHTML=`<h3>資料組：一列做一張圖</h3><p class="mut" style="margin:0 0 8px;font-size:12px;line-height:1.6">第一列寫<b>圖層名稱</b>，下面每一列＝一張圖。文字圖層換字、圖片圖層換成同名的圖、形狀圖層填 #色碼；「名稱（顯示）」欄填 顯示／隱藏；「檔名」欄＝輸出檔名。可以從 Excel／Google 試算表直接複製貼上。</p>
      <textarea id="dsCsv" rows="7" style="width:100%;font:12px monospace" placeholder="檔名,標題,價錢,商品圖&#10;A款,春季新品,NT$ 590,a.jpg"></textarea>
      <div class="row" style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"><button id="dsFile">選 CSV 檔…</button><button id="dsImg">選圖片…</button><button id="dsTpl">從目前圖層做範例</button><span id="dsImgN" class="mut" style="font-size:12px;align-self:center"></span></div>
      <div id="dsRep" style="font-size:12px;line-height:1.6;max-height:130px;overflow:auto;margin:4px 0"></div>
      <div class="row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span>看第</span><input id="dsRow" type="number" min="1" value="1" style="width:56px"><span>列</span><button id="dsPrev">套到畫面看看</button>
        <span style="margin-left:auto">格式</span><select id="dsFmt"><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select><select id="dsSc"><option value="1">原尺寸</option><option value="2">2 倍</option><option value="0.5">一半</option></select></div>
      <div id="dsProg" class="mut" style="font-size:12px;min-height:18px;margin-top:6px"></div>
      <div class="foot"><button data-x>關閉</button><button class="pri" id="dsGo">全部匯出（ZIP）</button></div>`;
    document.body.append(d);d.showModal();const ta=d.querySelector('#dsCsv');ta.value=LAST;const rep=d.querySelector('#dsRep');
    const upd=()=>{LAST=ta.value;d.querySelector('#dsImgN').textContent=IMGS.size?'已選 '+IMGS.size+' 張圖':'';if(!ta.value.trim()){rep.textContent='';return;}try{const c=check({});rep.innerHTML='';const add=(t,col)=>{const p=document.createElement('div');p.textContent=t;if(col)p.style.color=col;rep.append(p);};
        add(c.rows+' 列資料'+(c.fileColumn?'，檔名用「'+c.fileColumn+'」欄':''));c.columns.forEach(x=>add('✓ 「'+x.column+'」→ '+x.layers+' 個'+({text:'文字',image:'圖片',shape:'形狀',顯示:'顯示控制'}[x.type]||'')+'圖層','#22a06b'));
        c.unknown.forEach(x=>add('✗ 「'+x+'」沒有同名的圖層（會跳過）','#d97706'));if(c.missingImages.length)add('缺圖片：'+c.missingImages.slice(0,6).join('、')+(c.missingImages.length>6?' 等 '+c.missingImages.length+' 張':''),'#dc2626');d.querySelector('#dsRow').max=c.rows;}catch(e){rep.textContent=e.message;rep.style.color='#d97706';}};
    ta.oninput=upd;upd();
    const pick=(acc,multi,cb)=>{const f=document.createElement('input');f.type='file';f.accept=acc;f.multiple=multi;f.onchange=()=>cb([...f.files]);f.click();};
    d.querySelector('#dsFile').onclick=()=>pick('.csv,.tsv,.txt',false,async fs=>{if(!fs[0])return;let buf=await fs[0].arrayBuffer(),t=new TextDecoder('utf-8').decode(buf);if(t.includes('\uFFFD'))try{t=new TextDecoder('big5').decode(buf);}catch(e){}ta.value=t;upd();});
    d.querySelector('#dsImg').onclick=()=>pick('image/*',true,fs=>{fs.forEach(f=>IMGS.set(keyOf(f.name),f));upd();});
    d.querySelector('#dsTpl').onclick=()=>{const ls=S.layers.filter(l=>l.type==='text'||l.type==='image').slice().reverse().slice(0,8);const q=v=>/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;ta.value=['檔名',...ls.map(l=>l.name)].map(q).join(',')+'\n'+['第1張',...ls.map(l=>l.type==='text'?String(l.text||'').replace(/\n/g,'\\n'):'圖片檔名.jpg')].map(q).join(',')+'\n';upd();toast('已依目前圖層做好標題列，照格式往下加資料（圖層名稱可以在圖層面板點兩下改）');};
    d.querySelector('#dsPrev').onclick=async()=>{try{const r=await preview({row:d.querySelector('#dsRow').value});toast('已套用第 '+r.row+' 列（不滿意按復原）'+(r.notes.length?'。'+r.notes[0]:''));}catch(e){toast(e.message);}};
    d.querySelector('[data-x]').onclick=()=>{d.close();d.remove();};
    d.querySelector('#dsGo').onclick=async()=>{const pg=d.querySelector('#dsProg');try{const r=await run({format:d.querySelector('#dsFmt').value,scale:+d.querySelector('#dsSc').value},(i,n)=>{pg.textContent='做第 '+i+'／'+n+' 張…';});pg.textContent='完成：'+r.count+' 張'+(r.notes.length?'。'+r.notes.slice(0,2).join('；'):'');toast('已匯出 '+r.count+' 張');}catch(e){pg.textContent=e.message;}};}
  window.psDataUI=ui;const ref=$('#eMulti');if(ref){const b=document.createElement('button');b.id='eData';b.textContent='資料組（一列一張）…';b.title='用 CSV／Excel 資料批次換字換圖，一列做一張（例如 50 個商品的價格卡）';b.onclick=ui;ref.after(b);}
})();
/* v269 逐格動畫（像影像軟體的「時間軸」影格動畫，做 GIF 橫幅、閃爍標語、輪播小動畫）：
   S.doc.anim={frames:[{id,d（秒）,L:{圖層id:{visible,x,y,opacity}}}],loop（0＝一直重播）}（換新物件，跟著復原、專案檔、自動存檔）。
   點一格＝圖層變成那一格的樣子；之後改圖層（顯示、位置、不透明度）會自動記進目前這一格（跟原本軟體一樣），沒記到的圖層（之後才加的）切換時不動。
   「過渡」＝在兩格之間補 N 格，位置和不透明度慢慢變（一邊隱藏＝從透明淡入）。播放只是預覽（不記步驟），停下來回到目前這一格。匯出 GIF（每格自己的秒數，shared/gif.js）。 */
(function(){
  const A0=()=>S.doc.anim||{frames:[],loop:0};let cur=-1,inAnim=false,play=null,P=null;addEventListener('psleave',()=>{if(play)stopPlay();});addEventListener('psdoc',()=>{cur=-1;if(P)setTimeout(draw,0);});
  const snap=()=>{const L={};S.layers.forEach(l=>{L[l.id]={visible:l.visible!==false,x:l.x,y:l.y,opacity:l.opacity==null?1:l.opacity};});return L;};
  const put=L=>{S.layers.forEach(l=>{const o=L[l.id]||L[String(l.id)];if(!o)return;l.visible=o.visible;l.x=o.x;l.y=o.y;l.opacity=o.opacity;});};
  const setA=a=>{S.doc={...S.doc,anim:a};};
  const nid=()=>A0().frames.reduce((m,f)=>Math.max(m,f.id),0)+1;
  const doCommit=lbl=>{inAnim=true;try{S._lbl=lbl;commit();}finally{inAnim=false;}};
  /* 改圖層時自動記進目前這一格 */
  const _cm=commit;commit=function(){const a=S.doc.anim;if(!inAnim&&!play&&a&&a.frames[cur]){const L=snap(),f=a.frames[cur];if(JSON.stringify(L)!==JSON.stringify(f.L))S.doc={...S.doc,anim:{...a,frames:a.frames.map((x,i)=>i===cur?{...x,L}:x)}};}const r=_cm.apply(this,arguments);if(P&&!play)draw();return r;};
  const _rs=window.restore;if(typeof restore==='function'){restore=function(){const r=_rs.apply(this,arguments);const n=A0().frames.length;if(cur>=n)cur=n-1;if(P)draw();return r;};}
  function addFrame(after,dl){const a=A0(),fr=a.frames.slice(),i=after==null?(cur>=0?cur:fr.length-1):after;const f={id:nid(),d:dl||(fr[i]&&fr[i].d)||.5,L:snap()};fr.splice(i+1,0,f);setA({...a,frames:fr});cur=i+1;doCommit('新增影格');return cur;}
  function select(i,noCommit){const a=A0(),f=a.frames[i];if(!f)throw new Error('沒有第 '+(i+1)+' 格');put(f.L);cur=i;if(noCommit){dirty();return;}doCommit('切換到第 '+(i+1)+' 格');buildLayers&&buildLayers();buildProps&&buildProps();}
  function setDelay(i,d){const a=A0();if(!a.frames[i])throw new Error('沒有這一格');d=Math.max(.02,Math.min(60,+d||.5));setA({...a,frames:a.frames.map((x,j)=>(i==='all'||j===i)?{...x,d}:x)});doCommit('影格秒數');}
  function setAll(d){const a=A0();d=Math.max(.02,Math.min(60,+d||.5));setA({...a,frames:a.frames.map(x=>({...x,d}))});doCommit('影格秒數');}
  function del(i){const a=A0();if(!a.frames[i])throw new Error('沒有這一格');const fr=a.frames.filter((x,j)=>j!==i);setA({...a,frames:fr});cur=Math.min(cur,fr.length-1);if(cur>=0)put(fr[cur].L);doCommit('刪除影格');}
  function move(i,to){const a=A0(),fr=a.frames.slice();if(!fr[i])throw new Error('沒有這一格');to=Math.max(0,Math.min(fr.length-1,to));const [f]=fr.splice(i,1);fr.splice(to,0,f);setA({...a,frames:fr});cur=to;doCommit('移動影格');}
  function tween(i,n){const a=A0(),A=a.frames[i],B=a.frames[i+1];if(!A||!B)throw new Error('過渡要在兩格之間：選前面那一格（後面還要有一格）');n=Math.max(1,Math.min(30,Math.round(+n||3)));const add=[];
    for(let k=1;k<=n;k++){const t=k/(n+1),L={};const ids=new Set([...Object.keys(A.L),...Object.keys(B.L)]);
      ids.forEach(id=>{const p=A.L[id],q=B.L[id];if(!p||!q){L[id]=(p||q);return;}const pv=p.visible?p.opacity:0,qv=q.visible?q.opacity:0;const vis=p.visible||q.visible;
        const px=p.visible||!q.visible?p.x:q.x,py=p.visible||!q.visible?p.y:q.y,qx=q.visible||!p.visible?q.x:p.x,qy=q.visible||!p.visible?q.y:p.y;
        L[id]={visible:vis,x:px+(qx-px)*t,y:py+(qy-py)*t,opacity:vis?pv+(qv-pv)*t:p.opacity};});
      add.push({id:nid()+k-1,d:A.d,L});}
    const fr=a.frames.slice();fr.splice(i+1,0,...add);setA({...a,frames:fr});doCommit('過渡 '+n+' 格');return n;}
  function setLoop(n){const a=A0();setA({...a,loop:Math.max(0,Math.round(+n||0))});doCommit('重播次數');}
  async function renderFrames(scale,cb){const a=A0();if(!a.frames.length)throw new Error('還沒有影格');const keep=snap(),k=Math.max(.05,Math.min(2,+scale||1)),w=Math.max(1,Math.round(S.doc.w*k)),h=Math.max(1,Math.round(S.doc.h*k));
    try{for(let i=0;i<a.frames.length;i++){put(a.frames[i].L);const cv=mk(w,h),x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);const t=mk(w,h);renderDoc(t,k);x.drawImage(t,0,0);await cb(cv,a.frames[i],i);if(i%3===2)await new Promise(r=>setTimeout(r,0));}}
    finally{put(keep);dirty();}return{w,h};}
  async function exportGif(o){o=o||{};if(!window.rabyGif)throw new Error('GIF 工具沒有載入，請重新整理');const a=A0();let k=o.scale;if(!k){const L=Math.max(S.doc.w,S.doc.h);k=L>1080?1080/L:1;}
    let g=null;const r=await renderFrames(k,(cv,f)=>{if(!g)g=rabyGif.create(cv.width,cv.height,{loop:a.loop||0});g.addFrame(cv.getContext('2d').getImageData(0,0,cv.width,cv.height),Math.max(2,Math.round(f.d*100)));o.onProgress&&o.onProgress();});
    const b=g.finish();if(!o.noDownload)download(b,(o.name||(S.doc.name||'動畫'))+'.gif');return{frames:a.frames.length,w:r.w,h:r.h,size:b.size,seconds:+a.frames.reduce((s,f)=>s+f.d,0).toFixed(2),blob:o.noDownload?b:undefined};}
  function startPlay(){if(play)return stopPlay();const a=A0();if(a.frames.length<2)return toast('至少要 2 格才能播放');const keep=cur;let i=0,loops=0;
    const step=()=>{const fr=A0().frames;if(!play)return;if(i>=fr.length){i=0;loops++;if(a.loop&&loops>=a.loop){stopPlay();return;}}select(i,true);if(P)P.querySelectorAll('.faF').forEach((d,j)=>d.classList.toggle('on',j===i));play.t=setTimeout(step,fr[i].d*1000);i++;};
    play={t:0,keep};if(P)P.querySelector('.faPlay').textContent='■ 停止';step();}
  function stopPlay(){if(!play)return;clearTimeout(play.t);const k=play.keep;play=null;const f=A0().frames[k];if(f){put(f.L);cur=k;}dirty();if(P){P.querySelector('.faPlay').textContent='▶ 播放';draw();}}
  /* 面板 */
  const thumbs=new Map();
  function thumbOf(f){const key=JSON.stringify(f.L)+'|'+S.doc.w+'x'+S.doc.h+'|'+(window.cvId?S.layers.map(l=>l.bmp?cvId(l.bmp):0).join(','):'');const t=thumbs.get(f.id);if(t&&t.key===key)return t.url;
    const keep=snap(),k=Math.min(96/S.doc.w,64/S.doc.h),cv=mk(Math.max(1,Math.round(S.doc.w*k)),Math.max(1,Math.round(S.doc.h*k)));put(f.L);try{renderDoc(cv,k);}finally{put(keep);}const url=cv.toDataURL('image/jpeg',.7);thumbs.set(f.id,{key,url});return url;}
  function draw(){if(!P)return;const a=A0(),row=P.querySelector('.faRow');row.textContent='';
    a.frames.forEach((f,i)=>{const d=document.createElement('div');d.className='faF'+(i===cur?' on':'');d.style.cssText='flex:none;width:104px;border-radius:10px;padding:4px;background:var(--panel2,#2a2a2e);cursor:pointer;text-align:center;font-size:11px;border:2px solid '+(i===cur?'var(--acc,#31a8ff)':'transparent');
      const im=new Image();im.src=thumbOf(f);im.style.cssText='width:96px;height:64px;object-fit:contain;background:#fff;border-radius:6px;display:block';const lb=document.createElement('div');lb.style.cssText='display:flex;gap:2px;align-items:center;justify-content:space-between;margin-top:2px';
      const n=document.createElement('span');n.textContent=(i+1);const s=document.createElement('select');s.style.cssText='font-size:10px;max-width:64px';[.05,.1,.2,.3,.5,.75,1,1.5,2,3,5].forEach(v=>s.append(new Option(v+' 秒',v)));if(![...s.options].some(o=>+o.value===f.d))s.append(new Option(f.d+' 秒',f.d));s.value=f.d;s.title='這一格停多久';
      s.onclick=e=>e.stopPropagation();s.onchange=()=>{s.blur();setDelay(i,+s.value);};lb.append(n,s);d.append(im,lb);d.onclick=()=>{if(play)stopPlay();select(i);};d.draggable=true;
      d.ondragstart=e=>{e.dataTransfer.setData('text/fa',String(i));};d.ondragover=e=>e.preventDefault();d.ondrop=e=>{e.preventDefault();const j=+e.dataTransfer.getData('text/fa');if(!isNaN(j)&&j!==i)move(j,i);};row.append(d);});
    const add=document.createElement('button');add.textContent='＋';add.title='新增一格（複製目前圖層的樣子）';add.style.cssText='flex:none;width:48px;height:84px;font-size:20px';add.onclick=()=>{addFrame();};row.append(add);
    P.querySelector('.faInfo').textContent=a.frames.length?`${a.frames.length} 格，共 ${a.frames.reduce((s,f)=>s+f.d,0).toFixed(2)} 秒`:'按「＋」把現在的樣子存成第 1 格';P.querySelector('.faLoop').value=String(a.loop||0);}
  function ui(){if(P){stopPlay();P.remove();P=null;return;}P=document.createElement('div');P.className='faPan';P.style.cssText='position:fixed;left:84px;right:340px;bottom:12px;z-index:55;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.45);padding:8px 10px;font-size:12px';
    P.innerHTML='<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><b style="font-size:13px">逐格動畫</b><span class="faInfo" style="color:var(--mut,#999);flex:1"></span><button class="faPlay">▶ 播放</button><button class="faTw" title="在目前這格和下一格之間補幾格，位置和不透明度慢慢變">過渡…</button><button class="faDel">刪這格</button><button class="faAll">全部秒數…</button><select class="faLoop" title="匯出的 GIF 重播幾次"><option value="0">一直重播</option><option value="1">播 1 次</option><option value="3">播 3 次</option></select><button class="faGif" style="background:var(--acc,#31a8ff);color:var(--onacc,#fff)">匯出 GIF</button><button class="faX">✕</button></div><div class="faRow" style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px"></div><div style="color:var(--mut,#999);font-size:11px;margin-top:2px">點一格＝圖層變成那格的樣子；之後改圖層的顯示、位置、不透明度會記進目前這格。拖格子可以換順序。</div>';
    document.body.append(P);const q=s=>P.querySelector(s);q('.faX').onclick=ui;q('.faPlay').onclick=startPlay;q('.faDel').onclick=()=>{if(cur<0)return toast('先點一格');del(cur);};
    q('.faTw').onclick=async()=>{if(cur<0||cur>=A0().frames.length-1)return toast('選前面那一格（後面還要有一格）');const v=await rabyAsk('中間補幾格？（位置和不透明度會慢慢變）','5');if(v){try{tween(cur,+v);}catch(e){toast(e.message);}}};
    q('.faAll').onclick=async()=>{const v=await rabyAsk('每一格都停幾秒？','0.5');if(v)setAll(+v);};q('.faLoop').onchange=()=>{q('.faLoop').blur();setLoop(+q('.faLoop').value);};
    q('.faGif').onclick=async()=>{try{toast('正在做 GIF…');const r=await exportGif({});toast(`已匯出 GIF：${r.frames} 格、${r.seconds} 秒、${Math.round(r.size/1024)}KB`);}catch(e){toast(e.message);}};
    if(cur<0&&A0().frames.length)cur=0;draw();}
  window.psAnim={addFrame,select,setDelay,del,move,tween,exportGif,startPlay,stopPlay,ui,cur:()=>cur};
  const box=$('#lbtns');if(box){const b=document.createElement('button');b.id='lAnim';b.textContent='動畫';b.title='逐格動畫：一格一格排圖層的樣子，做成會動的 GIF（像橫幅廣告、閃爍標語）';b.onclick=ui;box.append(b);}
  const ix=i=>{const n=Math.round(+i);if(!(n>=1))throw new Error('格數從 1 開始');return n-1;};
  reg('animation.addFrame','逐格動畫：把現在圖層的樣子存成新的一格（放在目前這格後面）','after（放在第幾格後面）, delay（秒）',a=>addFrame(a.after!=null?ix(a.after):null,+a.delay||null)+1);
  reg('animation.select','逐格動畫：切到第幾格（圖層變成那格的樣子）','index（從 1）',a=>{select(ix(a.index));return true;});
  reg('animation.set','逐格動畫：改某一格（或全部）停幾秒、重播次數','index（從 1，"all"＝全部）, delay（秒）, loop（0＝一直重播）',a=>{if(a.delay!=null){if(a.index==='all')setAll(a.delay);else setDelay(ix(a.index??(cur+1)),a.delay);}if(a.loop!=null)setLoop(a.loop);return A0().frames.map(f=>f.d);});
  reg('animation.tween','逐格動畫：在第 index 格和下一格之間補幾格（位置、不透明度慢慢變）','index（從 1）, frames（1-30）',a=>tween(ix(a.index??(cur+1)),a.frames));
  reg('animation.delete','逐格動畫：刪掉第幾格','index',a=>{del(ix(a.index??(cur+1)));return A0().frames.length;});
  reg('animation.move','逐格動畫：把第 index 格移到第 to 格','index, to',a=>{move(ix(a.index),ix(a.to));return true;});
  reg('animation.list','逐格動畫：列出每一格','',()=>({frames:A0().frames.map((f,i)=>({index:i+1,delay:f.d,visible:S.layers.filter(l=>{const o=f.L[l.id];return o&&o.visible;}).map(l=>l.name)})),loop:A0().loop||0,current:cur+1}));
  reg('animation.exportGif','逐格動畫：匯出 GIF','scale（大小倍數，預設長邊最多 1080）, name, noDownload',async a=>{const r=await exportGif({scale:+a.scale||0,name:a.name,noDownload:a.noDownload});return r;});
})();
/* v275 文字沿路徑（圓形徽章字、沿著鋼筆畫的線排字）：文字圖層 l.tp={k:'circle'|'path',r（圓半徑，畫布像素）,flip（圓的下半圈、由左往右讀）,off（圓：角度位移度數；路徑：位置 %）,pts（路徑點，相對圖層中心）,closed}（每次換新物件）。
   measureText 包一層：l.w／l.h＝圓或路徑的外框（中心 l.x,l.y 不動）；source 包一層：每個字量寬度，沿著路徑（取樣成折線）放在對應長度、轉到切線方向，字距 ls 加在每個字後面。
   字還能改（屬性面板打字）；畫面上直接打字改成在右邊文字框打。 */
(function(){
  const TC=new Map();
  function bez(a,b,t){const c1=a.o||a,c2=b.i||b,u=1-t;return{x:u*u*u*a.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*b.y};}
  function polyOf(l){const T=l.tp,P=[];if(T.k==='circle'){const fl=!!T.flip,r=T.r+(fl?l.size*.75:0),c=((fl?90:-90)+(T.off||0))*Math.PI/180,N=240;
      for(let i=0;i<=N;i++){const a=fl?c+Math.PI-i/N*2*Math.PI:c-Math.PI+i/N*2*Math.PI;P.push({x:Math.cos(a)*r,y:Math.sin(a)*r});}return{P,closed:true};}
    const pts=T.pts||[];for(let i=1;i<pts.length;i++)for(let k=0;k<=24;k++){if(k===0&&i>1)continue;P.push(bez(pts[i-1],pts[i],k/24));}
    if(T.closed&&pts.length>2)for(let k=1;k<=24;k++)P.push(bez(pts[pts.length-1],pts[0],k/24));return{P,closed:!!T.closed};}
  function cum(P){const L=[0];for(let i=1;i<P.length;i++)L.push(L[i-1]+Math.hypot(P[i].x-P[i-1].x,P[i].y-P[i-1].y));return L;}
  function at(P,L,s,closed){const tot=L[L.length-1];if(closed){s=((s%tot)+tot)%tot;}
    if(s<0){const a=Math.atan2(P[1].y-P[0].y,P[1].x-P[0].x);return{x:P[0].x+Math.cos(a)*s,y:P[0].y+Math.sin(a)*s,a};}
    if(s>tot){const n=P.length,a=Math.atan2(P[n-1].y-P[n-2].y,P[n-1].x-P[n-2].x);return{x:P[n-1].x+Math.cos(a)*(s-tot),y:P[n-1].y+Math.sin(a)*(s-tot),a};}
    let lo=0,hi=L.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(L[m]<=s)lo=m;else hi=m;}const seg=L[hi]-L[lo]||1,t=(s-L[lo])/seg,a=Math.atan2(P[hi].y-P[lo].y,P[hi].x-P[lo].x);return{x:P[lo].x+(P[hi].x-P[lo].x)*t,y:P[lo].y+(P[hi].y-P[lo].y)*t,a};}
  function box(l){const T=l.tp;if(T.k==='circle'){const R=T.r+l.size*1.05;return{w:R*2,h:R*2};}const{P}=polyOf(l);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;P.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});
    return{w:Math.max(2,2*Math.max(Math.abs(x0),Math.abs(x1))+l.size*2),h:Math.max(2,2*Math.max(Math.abs(y0),Math.abs(y1))+l.size*2)};}
  /* 每個字的位置（相對圖層中心）：[{ch,x,y,a}] */
  function glyphs(l){mctx.font=fontStr(l);try{mctx.letterSpacing='0px';}catch(e){}const chars=[...String(l.text||'').replace(/\n/g,' ')],ws=chars.map(c=>mctx.measureText(c).width),ls=l.ls||0;
    const tot=ws.reduce((a,b)=>a+b,0)+ls*Math.max(0,chars.length-1);const{P,closed}=polyOf(l),L=cum(P),len=L[L.length-1];if(len<1)return[];
    let s0;if(l.tp.k==='circle')s0=len/2-tot/2;else{const c=len*((l.tp.off??50)/100);s0=l.align==='left'?c:l.align==='right'?c-tot:c-tot/2;}
    const out=[];let acc=0;chars.forEach((ch,i)=>{const m=s0+acc+ws[i]/2,p=at(P,L,m,closed);out.push({ch,x:p.x,y:p.y,a:p.a,w:ws[i]});acc+=ws[i]+ls;});return out;}
  const _mt=measureText;measureText=function(l){if(!l||l.type!=='text'||!l.tp)return _mt.apply(this,arguments);const b=box(l);l.w=Math.ceil(b.w);l.h=Math.ceil(b.h);};
  const _src=source;source=function(l){if(!l||l.type!=='text'||!l.tp)return _src.apply(this,arguments);const pad=Math.ceil(l.strokeW+l.size*.3),key=JSON.stringify([l.text,l.font,l.size,l.weight,l.italic,l.color,l.stroke,l.strokeW,l.align,l.ls,l.tp,l.w,l.h,RS]);
    let c=TC.get(l.id);if(!c||c.key!==key){const q=RS,cv=mk((l.w+pad*2)*q,(l.h+pad*2)*q),x=cv.getContext('2d');x.scale(q,q);x.translate(pad+l.w/2,pad+l.h/2);x.font=fontStr(l);x.textAlign='center';x.textBaseline='alphabetic';x.lineJoin='round';
      const G=glyphs(l);const put=f=>G.forEach(g=>{x.save();x.translate(g.x,g.y);x.rotate(g.a);f(g.ch);x.restore();});
      if(l.strokeW>0){x.lineWidth=l.strokeW*2;x.strokeStyle=l.stroke;put(ch=>x.strokeText(ch,0,0));}x.fillStyle=l.color;put(ch=>x.fillText(ch,0,0));c={key,cv,pad};TC.set(l.id,c);if(TC.size>60)TC.delete(TC.keys().next().value);}
    return{cv:c.cv,dw:l.w+c.pad*2,dh:l.h+c.pad*2};};
  LKEYS.unshift([l=>l.tp?JSON.stringify(l.tp):'','文字沿路徑']);
  const _ie=inlineEdit;inlineEdit=function(l){if(l&&l.tp){const p=$('#pText');if(p){p.focus();p.setSelectionRange(p.value.length,p.value.length);}toast('沿路徑的文字請在右邊的文字框打字');return;}return _ie.apply(this,arguments);};
  function setTP(l,a){if(!l||l.type!=='text')throw new Error('請先選文字圖層');if(a.path==='none'||a.off===true){l.tp=null;delete l.tp;measureText(l);dirty();return{off:true};}
    if(l.vt)throw new Error('直排文字不能沿路徑');if(l.tw)l.tw=null;
    let T=l.tp?{...l.tp}:null;const kind=a.path||(T?T.k:'circle');
    if(kind==='circle'||kind==='top'||kind==='bottom'){const r0=T&&T.k==='circle'?T.r:Math.max(l.size*1.5,Math.round(Math.max(l.w,l.size*4)/2));T={k:'circle',r:a.radius!=null?Math.max(4,+a.radius):r0,flip:a.flip!=null?!!a.flip:kind==='bottom'?true:kind==='top'?false:!!(T&&T.flip),off:a.offset!=null?+a.offset:(T&&T.k==='circle'?T.off||0:0)};}
    else if(kind==='path'||kind==='pen'){let src=null;const ps=S.doc.paths||[];if(a.points){src={pts:a.points.map(p=>Array.isArray(p)?{x:+p[0],y:+p[1]}:p),closed:!!a.closed};}
      else if(a.pathId!=null||a.pathName){src=ps.find(p=>p.id===+a.pathId||p.name===a.pathName);}else if(S.pen&&S.pen.pts&&S.pen.pts.length>1)src={pts:S.pen.pts,closed:!!S.pen.closed};else src=ps[ps.length-1];
      if(!src&&T&&T.k==='path'){T={...T,off:a.offset!=null?+a.offset:T.off};}
      else{if(!src||!src.pts||src.pts.length<2)throw new Error('先用鋼筆（P）畫一條路徑');let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const all=[];src.pts.forEach(p=>{all.push(p);if(p.i)all.push(p.i);if(p.o)all.push(p.o);});all.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});
        const cx=(x0+x1)/2,cy=(y0+y1)/2,rel=p=>p?{x:p.x-cx,y:p.y-cy}:null;T={k:'path',pts:src.pts.map(p=>({x:p.x-cx,y:p.y-cy,i:rel(p.i),o:rel(p.o)})),closed:!!src.closed,off:a.offset!=null?+a.offset:50};l.x=cx;l.y=cy;l.rot=0;}}
    else throw new Error('沒有這種路徑：circle、top、bottom、path');
    l.tp=T;measureText(l);dirty();return{kind:T.k,w:l.w,h:l.h};}
  window.psTextPath={setTP,glyphs};
  reg('text.path','文字沿路徑：排成圓形（徽章字）或沿著鋼筆畫的路徑','layer, path（top 圓的上半圈／bottom 下半圈由左往右讀／circle／path 沿鋼筆路徑／none 取消）, radius（圓半徑，畫布像素）, offset（圓：轉幾度；路徑：位置 %）, flip, pathId 或 pathName（不給＝目前鋼筆畫的或最後一條路徑）, points（[[x,y]…] 畫布座標，直接給點）, closed',a=>{const l=a.layer!=null?S.layers.find(k=>k.id===+a.layer||k.name===a.layer):sel();S._lbl='文字沿路徑';return setTP(l,a);});
  const _at=aiTextRow;aiTextRow=function(P,l){if(l&&l.type==='text'&&!l.vt){const cur=()=>!l.tp?'none':l.tp.k==='circle'?(l.tp.flip?'bottom':'top'):'path';
      const s=uiSelect(l,cur,v=>{try{setTP(l,{path:v});}catch(e){toast(e.message);}buildProps();},[['none','不要（一般排法）'],['top','圓形上半圈（徽章）'],['bottom','圓形下半圈（由左往右讀）'],['path','沿著鋼筆畫的路徑']]);s.id='psTp';P.append(uiRow('沿路徑',s));
      if(l.tp&&l.tp.k==='circle'){P.append(uiRow('半徑',uiRange(l,()=>(l.tp||{}).r||0,v=>{if(l.tp){l.tp={...l.tp,r:v};measureText(l);}},10,Math.max(800,Math.round(Math.max(S.doc.w,S.doc.h)/2)),1)));P.append(uiRow('轉動',uiRange(l,()=>(l.tp||{}).off||0,v=>{if(l.tp)l.tp={...l.tp,off:v};},-180,180,1)));}
      if(l.tp&&l.tp.k==='path')P.append(uiRow('位置 %',uiRange(l,()=>(l.tp||{}).off??50,v=>{if(l.tp)l.tp={...l.tp,off:v};},0,100,1)));}
    return _at.apply(this,arguments);};
})();
/* v280：框架工具（K）。拖一個矩形或橢圓的「照片框」，把照片放進去會自動填滿裁進框裡；拖框＝框和照片一起動；
   點兩下框裡的照片＝只移照片（調整裁切位置）；把照片檔拖到框上＝直接放進那個框。框＝形狀圖層 ph:true，照片＝剪裁在它上面的圖片圖層。 */
(function(){
  const FR={shape:'rect'};let pre=null,mk=null;
  const isFrame=l=>l&&l.type==='shape'&&l.ph;
  function contents(f){const out=[];let i=idxOf(f)+1;while(i<S.layers.length&&S.layers[i].clip&&S.layers[i].type!=='group'){out.push(S.layers[i]);i++;}return out;}
  function frameOf(l){if(!l||!l.clip)return null;let i=idxOf(l)-1;while(i>=0&&S.layers[i].clip&&S.layers[i].type!=='group')i--;const b=S.layers[i];return isFrame(b)?b:null;}
  function natSize(l){const b=l.bmp||(l.so&&l.so.src);return b?{w:b.width,h:b.height}:{w:l.w,h:l.h};}
  function fitIn(f,mode){contents(f).filter(c=>c.type==='image').forEach(c=>{const n=natSize(c);if(mode!=='center'){const s=(mode==='fit'?Math.min:Math.max)(f.w/n.w,f.h/n.h);c.w=n.w*s;c.h=n.h*s;}c.x=f.x;c.y=f.y;c.rot=f.rot;});}
  function clear(f){contents(f).forEach(c=>{S.layers.splice(idxOf(c),1);if(typeof cache!=='undefined'&&cache.delete)cache.delete(c.id);});}
  function makeFrame(x,y,w,h,shape){const n=S.layers.filter(isFrame).length+1;const l=newLayer('shape',{kind:shape==='ellipse'?'ellipse':'rect',fill:'#d5d6dc',fillOn:true,stroke:'#000000',strokeW:0,radius:0,x,y,w:Math.max(2,w),h:Math.max(2,h)});l.ph=true;l.name='框 '+n;addAbove(l);return l;}
  /* 放照片：選到框裡的照片也算選到框；框裡原本的照片先拿掉（換照片） */
  const _ai=addImage;addImage=function(img,name){let s=sel();const f=isFrame(s)?s:frameOf(s);if(f){if(S.sel!==f.id){S.sel=f.id;S.multi=[];}clear(f);}const r=_ai.apply(this,arguments);if(f){const c=contents(f);fitIn(f,'fill');if(c.length){buildLayers();dirty();}}return r;};
  async function imgFrom(a){if(a.file)return{im:await decodeFile(a.file),name:a.file.name.replace(/\.[^.]+$/,'')};if(!a.url)throw new Error('要給 url 或 file');const b=await (await fetch(a.url)).blob();const im=await createImageBitmap(b);return{im,name:String(a.name||a.url.split('/').pop().replace(/\.[^.]+$/,''))};}
  function findFrame(v){if(v==null||v==='selected'){const s=sel();const f=isFrame(s)?s:frameOf(s);if(!f)throw new Error('沒有選到照片框');return f;}const f=S.layers.find(x=>isFrame(x)&&(x.id===+v||x.name===v));if(!f)throw new Error('找不到照片框：'+v);return f;}
  function frameAt(p){for(let i=S.layers.length-1;i>=0;i--){const l=S.layers[i];if(!isFrame(l)||!l.visible||l.locked)continue;const q=rot({x:p.x-l.x,y:p.y-l.y},-l.rot);if(l.kind==='ellipse'?(q.x*q.x)/(l.w*l.w/4)+(q.y*q.y)/(l.h*l.h/4)<=1:Math.abs(q.x)<=l.w/2&&Math.abs(q.y)<=l.h/2)return l;}return null;}
  /* 畫面：拖曳中的框、空框的叉叉 */
  const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);try{c.save();scrT(c);
      if(mk){const a=toScr({x:mk.x0,y:mk.y0}),b=toScr({x:mk.x1,y:mk.y1});c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.setLineDash([5,4]);c.beginPath();if(FR.shape==='ellipse')c.ellipse((a.x+b.x)/2,(a.y+b.y)/2,Math.abs(b.x-a.x)/2,Math.abs(b.y-a.y)/2,0,0,7);else c.rect(a.x,a.y,b.x-a.x,b.y-a.y);c.stroke();}
      S.layers.forEach(l=>{if(!isFrame(l)||!l.visible||contents(l).length)return;const P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{const q=rot({x:u*l.w/2,y:v*l.h/2},l.rot);return toScr({x:l.x+q.x,y:l.y+q.y});});c.strokeStyle='#8a8d99';c.lineWidth=1;c.setLineDash([]);c.beginPath();c.moveTo(P[0].x,P[0].y);c.lineTo(P[2].x,P[2].y);c.moveTo(P[1].x,P[1].y);c.lineTo(P[3].x,P[3].y);c.stroke();});
      c.restore();}catch(e){}return r;};
  const tip='照片框 (K)',hint='拖曳畫一個照片框（Shift＝正方／正圓），再把照片拖進框裡或點兩下框選照片';
  const ic='<rect x="3.5" y="3.5" width="13" height="13" rx="1"/><path d="M3.5 3.5l13 13M16.5 3.5l-13 13" stroke-width="1"/>';
  TOOLS.push(['frame','',tip]);ICON.frame=ic;LABEL.frame='照片框';if(typeof HINTS!=='undefined')HINTS.frame=hint;
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="line"]')||tb.querySelector('button[data-t="ellipse"]'));if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>照片框</span>';b.dataset.t='frame';b.title=tip+'：'+hint;b.append(el('i','kb','K'));b.onclick=()=>{setTool('frame');toast(hint);};after?after.after(b):tb.append(b);}
  const opt=$('#opt'),box=el('span');box.id='frOpt';box.style.cssText='display:none;gap:8px;align-items:center';box.innerHTML='<label>形狀 <select id="frShape"><option value="rect">矩形</option><option value="ellipse">橢圓</option></select></label>';if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  box.querySelector('#frShape').onchange=e=>{FR.shape=e.target.value;e.target.blur();};
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);box.style.display=t==='frame'?'inline-flex':'none';if(t==='frame'){view.style.cursor='crosshair';$('#sHint')&&($('#sHint').textContent=hint);}};
  view.addEventListener('pointerdown',e=>{if(S.tool!=='frame'||e.button||(typeof spaceDown!=='undefined'&&spaceDown))return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);mk={x0:p.x,y0:p.y,x1:p.x,y1:p.y};
    const mv=ev=>{const q=toDoc(ev);let dx=q.x-mk.x0,dy=q.y-mk.y0;if(ev.shiftKey){const m=Math.max(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx||1)*m;dy=Math.sign(dy||1)*m;}mk.x1=mk.x0+dx;mk.y1=mk.y0+dy;dirty();};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);const m=mk;mk=null;let w=Math.abs(m.x1-m.x0),h=Math.abs(m.y1-m.y0);let cx=(m.x0+m.x1)/2,cy=(m.y0+m.y1)/2;
      if(w*S.zoom<6||h*S.zoom<6){w=Math.min(S.doc.w,S.doc.h)*.3;h=w;cx=m.x0;cy=m.y0;}const f=makeFrame(cx,cy,w,h,FR.shape);S._lbl='新增照片框';commit();buildProps();dirty();};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;if(e.key.toLowerCase()!=='k')return;e.preventDefault();e.stopImmediatePropagation();setTool('frame');toast(hint);},true);
  /* 移動工具：點框裡的照片＝框和照片一起移（除非已經點兩下選到那張照片）；點框也一樣帶著照片 */
  let before=null;view.addEventListener('pointerdown',()=>{before=S.sel;},true);
  view.addEventListener('pointerdown',e=>{if(S.tool!=='move'||!drag||drag.mode!=='move')return;const l=sel();if(!l)return;let f=isFrame(l)?l:null;
    if(!f){const ff=frameOf(l);if(ff&&before!==l.id&&!ff.locked){f=ff;S.sel=f.id;S.multi=[];buildLayers();buildProps();}}if(!f)return;
    const have=new Set((drag.others||[]).map(r=>r.o));drag.l0={x:f.x,y:f.y};drag.others=(drag.others||[]).concat(contents(f).filter(c=>!have.has(c)&&!c.locked).map(o=>({o,x:o.x,y:o.y})));drag.dup=false;});
  view.addEventListener('dblclick',e=>{if(S.tool!=='move')return;const s=sel();const f=frameAt(toDoc(e));if(!f)return;const c=contents(f).filter(x=>x.type==='image');if(!c.length)return;e.stopImmediatePropagation();select(c[c.length-1].id);toast('現在拖曳只會移動框裡的照片（調整裁切位置），點框外面回到整個框');},true);
  /* 把照片檔拖到框上 */
  addEventListener('drop',e=>{const fs=e.dataTransfer&&[...e.dataTransfer.files].filter(f=>f.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));if(!fs||!fs.length)return;const r=view.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;
    const f=frameAt(toDoc(e));if(!f)return;e.preventDefault();e.stopImmediatePropagation();if(typeof dragN!=='undefined')dragN=0;const d=$('#drop');if(d)d.style.display='none';S.sel=f.id;S.multi=[];loadImageFile(fs[0]);},true);
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const l=sel();const f=isFrame(l)?l:frameOf(l);if(!f)return r;const P=$('#props');if(!P)return r;const c=contents(f);
      const h=el('h4','','照片框');const b=el('div','btns');const go=(m,lab)=>{fitIn(f,m);S._lbl=lab;commit();};
      if(c.length){b.append(uiBtn('填滿框',()=>go('fill','照片填滿框'),'照片放大到蓋滿框，多的裁掉'),uiBtn('整張放進框',()=>go('fit','照片整張放進框'),'整張照片都看得到，旁邊可能留空'),uiBtn('置中',()=>go('center','照片置中'),'照片大小不變，移到框的中間'));
        b.append(uiBtn(isFrame(l)?'只移照片':'選整個框',()=>{select(isFrame(l)?c[c.length-1].id:f.id);},'切換：拖曳時只移照片，或框和照片一起移'),uiBtn('拿掉照片',()=>{clear(f);S.sel=f.id;S._lbl='拿掉框裡的照片';commit();buildProps();},'框留著，照片拿掉'));}
      if(!isFrame(l)){const pb=uiBtn('換照片…',()=>$('#fImg').click(),'選一張照片換掉框裡這張');b.prepend(pb);}
      const hint=el('div','hint',c.length?'拖曳＝框和照片一起移；點兩下照片＝只移照片。':'把照片檔拖到框上，或點兩下框選照片。');hint.style.cssText='font-size:12px;opacity:.7;margin:4px 0';
      const first=P.querySelector('h4');if(isFrame(l)){const old=[...P.querySelectorAll('h4')].find(x=>x.textContent==='照片位置');if(old){old.after(b,hint);old.textContent='照片框';}else P.prepend(h,b,hint);}else{first?first.before(h,b,hint):P.append(h,b,hint);}}catch(e){console.warn(e);}return r;};
  reg('frame.add','新增照片框','x, y, w, h（畫布像素，x y 是中心；不給＝畫面中間 30%）, shape（rect／ellipse）, url（順便放照片）, fit（fill／fit）',async a=>{const W=S.doc.w,H=S.doc.h,w=+a.w||Math.min(W,H)*.3,h=+a.h||w;const f=makeFrame(a.x!=null?+a.x:W/2,a.y!=null?+a.y:H/2,w,h,a.shape);S.sel=f.id;S.multi=[];
    if(a.url||a.file){const {im,name}=await imgFrom(a);addImage(im,name);if(a.fit)fitIn(f,a.fit);}S._lbl='新增照片框';commit();buildProps();return{id:f.id,name:f.name};});
  reg('frame.place','把照片放進框','frame（id 或名字，不給＝選取的）, url 或 file, fit（fill 預設／fit）',async a=>{const f=findFrame(a.frame);S.sel=f.id;S.multi=[];const {im,name}=await imgFrom(a);addImage(im,name);if(a.fit&&a.fit!=='fill'){fitIn(f,a.fit);}S._lbl='放照片進框';commit();buildProps();return{frame:f.id,content:contents(f).map(c=>c.id)};});
  reg('frame.fit','照片在框裡的大小','frame, mode（fill 填滿／fit 整張放進／center 置中）',a=>{const f=findFrame(a.frame);if(!contents(f).length)throw new Error('這個框還沒有照片');fitIn(f,a.mode||'fill');S._lbl='調整框裡的照片';});
  reg('frame.clear','拿掉框裡的照片','frame',a=>{const f=findFrame(a.frame);clear(f);S.sel=f.id;S._lbl='拿掉框裡的照片';});
  reg('frame.list','列出照片框','',()=>({nocommit:true,result:S.layers.filter(isFrame).map(f=>({id:f.id,name:f.name,shape:f.kind,x:Math.round(f.x),y:Math.round(f.y),w:Math.round(f.w),h:Math.round(f.h),content:contents(f).map(c=>c.id)}))}));
  window.psFrame={contents,frameOf,fitIn,frameAt,makeFrame};
})();
/* v286 色階編輯器（學影像軟體的色階面板，做法自己寫）：色階調整圖層原本只有 5 個滑桿，現在有直方圖＋可拖的三角形（暗部／中間調／亮部、輸出最暗／最亮）、
   RGB／紅／綠／藍分開調（存在 p.chs，adjustCanvas 原本就會算：先各色再 RGB）、自動（每個顏色各自拉滿＝順便去偏色／只拉明暗）、黑點／灰點／白點吸管（在畫面上點）。 */
(function(){
  const CH=[['0','RGB'],['1','紅'],['2','綠'],['3','藍']],COL={0:'#e8e8e8',1:'#ff5b5b',2:'#4fdc6a',3:'#5aa0ff'},DEF={bk:0,ga:100,wh:255,ol:0,oh:255};
  S.lvCh=S.lvCh||'0';let pick=null;
  const lvOf=l=>l&&l.type==='adjust'&&l.adj.k==='lv';
  const getC=(p,ch)=>ch==='0'?{bk:p.bk,ga:p.ga,wh:p.wh,ol:p.ol==null?0:p.ol,oh:p.oh==null?255:p.oh}:{...DEF,...((p.chs||[])[+ch-1]||{})};
  function setC(l,ch,v,live,lbl){const p={...l.adj.p};if(ch==='0')Object.assign(p,v);else{const a=(p.chs||[{...DEF},{...DEF},{...DEF}]).map(q=>({...DEF,...q}));a[+ch-1]={...a[+ch-1],...v};p.chs=a.every(q=>q.bk===0&&q.wh===255&&q.ga===100&&q.ol===0&&q.oh===255)?undefined:a;if(!p.chs)delete p.chs;}
    const c=p;c.bk=clamp(Math.round(c.bk),0,253);c.wh=clamp(Math.round(c.wh),c.bk+2,255);c.ga=clamp(Math.round(c.ga),10,999);if(p.chs)p.chs.forEach(q=>{q.bk=clamp(Math.round(q.bk),0,253);q.wh=clamp(Math.round(q.wh),q.bk+2,255);q.ga=clamp(Math.round(q.ga),10,999);q.ol=clamp(Math.round(q.ol),0,255);q.oh=clamp(Math.round(q.oh),0,255);});
    l.adj.p=p;dirty();if(!live){S._lbl=lbl||'色階';commit();}}
  const midOf=c=>c.bk+(c.wh-c.bk)*Math.pow(.5,c.ga/100),gaOf=(c,m)=>{const t=clamp((m-c.bk)/(c.wh-c.bk),.002,.998);return clamp(Math.log(t)/Math.log(.5)*100,10,999);};
  function sample(){/* 下面圖層合起來的樣子（不含這一層），小圖 */const l=sel();try{const v=l.visible;l.visible=false;const k=Math.min(1,480/Math.max(S.doc.w,S.doc.h)),w=Math.max(1,Math.round(S.doc.w*k)),h=Math.max(1,Math.round(S.doc.h*k)),s=mk(w,h);renderDoc(s,k);l.visible=v;return{s,k,d:s.getContext('2d').getImageData(0,0,w,h).data};}catch(e){return null;}}
  function hist(sm){const H=[new Float64Array(256),new Float64Array(256),new Float64Array(256),new Float64Array(256)];if(!sm)return H;const d=sm.d;for(let i=0;i<d.length;i+=4){if(d[i+3]<8)continue;H[1][d[i]]++;H[2][d[i+1]]++;H[3][d[i+2]]++;H[0][Math.round(d[i]*.299+d[i+1]*.587+d[i+2]*.114)]++;}return H;}
  const pct=(h,q)=>{let n=0;for(let i=0;i<256;i++)n+=h[i];let a=0;const t=n*q;for(let i=0;i<256;i++){a+=h[i];if(a>t)return i;}return 255;};
  function auto(l,mode){const H=hist(sample()),cl=.001;if(mode==='mono'){const lo=pct(H[0],cl),hi=Math.max(lo+8,pct(H[0],1-cl));const p={...l.adj.p,bk:lo,wh:hi,ga:100};delete p.chs;l.adj.p=p;dirty();S._lbl='色階：自動（只拉明暗）';commit();return;}
    const a=[1,2,3].map(c=>{const lo=pct(H[c],cl),hi=Math.max(lo+8,pct(H[c],1-cl));return{...DEF,bk:lo,wh:hi};});
    /* 中間調平衡：讓三色的中間值一樣（去偏色），用 gamma 拉 */const med=[1,2,3].map(c=>pct(H[c],.5)),tgt=med.reduce((s,v,i)=>s+(v-a[i].bk)/(a[i].wh-a[i].bk),0)/3;
    a.forEach((q,i)=>{const t=clamp((med[i]-q.bk)/(q.wh-q.bk),.02,.98);q.ga=clamp(Math.round(Math.log(t)/Math.log(clamp(tgt,.05,.95))*100),40,250);});
    l.adj.p={...l.adj.p,chs:a,bk:0,wh:255,ga:100};dirty();S._lbl='色階：自動';commit();}
  function pickAt(l,kind,x,y){const sm=sample();if(!sm)return;const W=sm.s.width,H=sm.s.height,cx=clamp(Math.floor(x*sm.k),0,W-1),cy=clamp(Math.floor(y*sm.k),0,H-1);let r=0,g=0,b=0,n=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const xx=clamp(cx+i,0,W-1),yy=clamp(cy+j,0,H-1),o=(yy*W+xx)*4;r+=sm.d[o];g+=sm.d[o+1];b+=sm.d[o+2];n++;}const v=[r/n,g/n,b/n];
    const p={...l.adj.p},a=(p.chs||[{...DEF},{...DEF},{...DEF}]).map(q=>({...DEF,...q}));
    if(kind==='black')a.forEach((q,i)=>{q.bk=clamp(Math.round(v[i]),0,Math.min(250,q.wh-3));});
    else if(kind==='white')a.forEach((q,i)=>{q.wh=clamp(Math.round(v[i]),q.bk+3,255);});
    else{const cur=a.map((q,i)=>Math.pow(clamp((v[i]-q.bk)/(q.wh-q.bk),0,1),100/q.ga)),L=cur[0]*.299+cur[1]*.587+cur[2]*.114;
      a.forEach((q,i)=>{const t=clamp((v[i]-q.bk)/(q.wh-q.bk),.01,.99);q.ga=clamp(Math.round(Math.log(t)/Math.log(clamp(L,.02,.98))*100),10,999);});}
    p.chs=a;l.adj.p=p;dirty();S._lbl={black:'色階：設定黑點',gray:'色階：設定灰點（去偏色）',white:'色階：設定白點'}[kind];commit();return v.map(Math.round);}
  function editor(l){const box=el('div','lvEd');box.style.cssText='margin:6px 0 8px';const top=el('div');top.style.cssText='display:flex;gap:4px;margin-bottom:6px;align-items:center;flex-wrap:wrap';const p=l.adj.p;
    CH.forEach(([k,n])=>{const has=k!=='0'&&p.chs&&JSON.stringify({...DEF,...p.chs[+k-1]})!==JSON.stringify(DEF);const b=el('button','',n+(has?' •':''));b.style.cssText='padding:2px 8px;'+(S.lvCh===k?'outline:2px solid '+COL[k]:'');b.onclick=()=>{S.lvCh=k;buildProps();};top.append(b);});box.append(top);
    const SZ=232,HH=110,TT=146,cv=el('canvas');cv.width=SZ*2;cv.height=(TT+30)*2;cv.style.cssText=`width:${SZ}px;height:${TT+30}px;border-radius:10px;background:#161616;touch-action:none;display:block`;box.append(cv);
    const sm=sample(),H=hist(sm),x=cv.getContext('2d'),K=2,P=8,G=SZ-P*2,px=v=>(P+v/255*G)*K;
    const tri=(X,Y,fill,up)=>{x.fillStyle=fill;x.strokeStyle='#888';x.lineWidth=2;x.beginPath();x.moveTo(X,Y);x.lineTo(X-9,Y+(up?16:-16));x.lineTo(X+9,Y+(up?16:-16));x.closePath();x.fill();x.stroke();};
    function draw(){const c=getC(l.adj.p,S.lvCh);x.clearRect(0,0,cv.width,cv.height);const h=H[+S.lvCh];let mx=0;for(let i=2;i<254;i++)mx=Math.max(mx,h[i]);x.fillStyle=S.lvCh==='0'?'#cfcfcf':COL[S.lvCh];
      for(let i=0;i<256;i++){const v=Math.min(1,h[i]/(mx||1))*HH;x.fillRect(px(i),(P+HH-v)*K,G*K/256+1,v*K);}
      x.fillStyle='#ffffff10';x.fillRect(px(0),P*K,px(c.bk)-px(0),HH*K);x.fillRect(px(c.wh),P*K,px(255)-px(c.wh),HH*K);
      const ty=(P+HH+2)*K;tri(px(c.bk),ty,'#000',true);tri(px(midOf(c)),ty,'#888',true);tri(px(c.wh),ty,'#fff',true);
      const gy=(TT)*K,gr=x.createLinearGradient(px(0),0,px(255),0);gr.addColorStop(0,'#000');gr.addColorStop(1,S.lvCh==='0'?'#fff':COL[S.lvCh]);x.fillStyle=gr;x.fillRect(px(0),gy-16,G*K,12);
      tri(px(c.ol),gy+2,'#000',true);tri(px(c.oh),gy+2,'#fff',true);
      ins.forEach(([k,i])=>{if(document.activeElement!==i)i.value=k==='ga'?(c.ga/100).toFixed(2):c[k];});}
    const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left),(e.clientY-r.top)];},val=X=>clamp((X-P)/G*255,0,255);
    cv.addEventListener('pointerdown',e=>{e.preventDefault();const[X,Y]=at(e),c=getC(l.adj.p,S.lvCh);let opts;if(Y>P+HH+19)opts=[['ol',c.ol],['oh',c.oh]];else opts=[['bk',c.bk],['mid',midOf(c)],['wh',c.wh]];
      let best=null,bd=1e9;for(const[k,v]of opts){const d=Math.abs(P+v/255*G-X);if(d<bd){bd=d;best=k;}}if(bd>22&&Y<P+HH)return;cv.setPointerCapture(e.pointerId);
      const mv=ev=>{const v=val(at(ev)[0]),c2=getC(l.adj.p,S.lvCh);let o;if(best==='mid')o={ga:gaOf(c2,v)};else if(best==='bk')o={bk:Math.min(v,c2.wh-2)};else if(best==='wh')o={wh:Math.max(v,c2.bk+2)};else o={[best]:v};
        if(best==='bk'||best==='wh'){/* 拖暗部亮部時中間三角形跟著比例走（gamma 不變） */}setC(l,S.lvCh,o,true);draw();};
      const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);S._lbl='色階';commit();draw();};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);mv(e);});
    const ins=[];const num=(k,lab,w)=>{const i=el('input');i.type='number';i.style.cssText=`width:${w||64}px`;i.title=lab;i.onchange=()=>{let v=+i.value;if(isNaN(v))return;if(k==='ga')v=v*100;setC(l,S.lvCh,{[k]:v});draw();i.blur();};ins.push([k,i]);return i;};
    const r1=el('div');r1.style.cssText='display:flex;gap:6px;align-items:center;margin-top:6px;font-size:12px';r1.append('輸入',num('bk','暗部'),num('ga','中間調（1＝不變，大於 1 變亮）',68),num('wh','亮部'));
    const r2=el('div');r2.style.cssText='display:flex;gap:6px;align-items:center;margin-top:4px;font-size:12px';r2.append('輸出',num('ol','輸出最暗'),num('oh','輸出最亮'));box.append(r1,r2);draw();
    const r3=el('div');r3.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:8px';
    [['black','黑點','點畫面上應該是全黑的地方'],['gray','灰點','點畫面上應該是灰色（白牆、灰卡、柏油路）的地方＝去掉偏色'],['white','白點','點畫面上應該是全白的地方']].forEach(([k,n,t])=>{const b=el('button','',(pick===k?'● ':'')+n);b.title=t;b.dataset.lvpick=k;if(pick===k)b.style.cssText='background:var(--acc,#4da3ff);color:var(--onacc,#fff)';b.onclick=()=>{pick=pick===k?null:k;buildProps();if(pick)toast('在畫面上點'+t.replace(/^點畫面上/,''));};r3.append(b);});
    r3.append(uiBtn('自動',()=>{auto(l,'color');buildProps();},'每個顏色各自拉滿，順便去掉偏色'),uiBtn('自動（只拉明暗）',()=>{auto(l,'mono');buildProps();},'只拉黑白兩端，不改顏色'),uiBtn('這個顏色歸零',()=>{setC(l,S.lvCh,{...DEF});buildProps();}),uiBtn('全部歸零',()=>{const p={...l.adj.p,...DEF};delete p.chs;l.adj.p=p;dirty();S._lbl='色階歸零';commit();buildProps();}));box.append(r3);
    const t=el('p','','拖上面的三角形：黑的往右＝暗部更黑、白的往左＝亮部更亮、灰的＝中間變亮變暗。下面兩個是輸出範圍（往中間拉＝褪色感）。');t.style.cssText='color:var(--mut);font-size:11px;margin:6px 0 0';box.append(t);return box;}
  const _as=adjSection;adjSection=function(P,l){const n0=P.children.length;const r=_as.apply(this,arguments);if(l.adj.k!=='lv')return r;
    const added=[...P.children].slice(n0),NAMES=ADJ.lv.p.map(q=>q[1]);
    for(const e of added){const lb=e.querySelector&&e.querySelector(':scope>label');if(e.classList&&e.classList.contains('row')&&lb&&NAMES.includes(lb.textContent))e.style.display='none';if(e.tagName==='P'&&/從 PSD 帶進來/.test(e.textContent))e.style.display='none';if(e.tagName==='BUTTON'&&/清掉紅綠藍各自/.test(e.textContent))e.style.display='none';}
    const tip=added.find(e=>e.tagName==='P');const ed=editor(l);if(tip)tip.after(ed);else P.append(ed);return r;};
  view.parentNode.addEventListener('pointerdown',e=>{if(!pick||e.button!==0||e.target!==view)return;const l=sel();if(!lvOf(l)){pick=null;return;}e.stopPropagation();e.preventDefault();const d=toDoc(e);pickAt(l,pick,d.x,d.y);buildProps();},true);
  reg('adjustLayer.levels','設定色階調整圖層','layer（不給＝選取的色階圖層）, channel（rgb、red、green、blue）, black, gamma（1＝不變）, white, outBlack, outWhite, auto（"color" 各色拉滿去偏色／"mono" 只拉明暗）, pick（"black"／"gray"／"white"）＋x、y（畫布座標）, reset（true）',a=>{a=a||{};
    const l=a.layer!=null?S.layers.find(q=>q.id===a.layer||q.name===a.layer):sel();if(!lvOf(l))throw new Error('先選一個色階調整圖層（adjustLayer.add kind:"lv"）');
    if(a.reset){const p={...l.adj.p,...DEF};delete p.chs;l.adj.p=p;dirty();S._lbl='色階歸零';commit();}
    else if(a.auto){auto(l,a.auto==='mono'?'mono':'color');}
    else if(a.pick){if(!['black','gray','white'].includes(a.pick))throw new Error('pick 要 black、gray、white');if(a.x==null||a.y==null)throw new Error('要給 x、y（畫布座標）');const v=pickAt(l,a.pick,+a.x,+a.y);buildProps();return{sampled:v,p:l.adj.p};}
    else{const ch={rgb:'0',red:'1',green:'2',blue:'3'}[String(a.channel||'rgb')];if(!ch)throw new Error('channel 要 rgb、red、green、blue');const o={};if(a.black!=null)o.bk=+a.black;if(a.white!=null)o.wh=+a.white;if(a.gamma!=null)o.ga=+a.gamma*100;if(a.outBlack!=null)o.ol=+a.outBlack;if(a.outWhite!=null)o.oh=+a.outWhite;setC(l,ch,o);}
    buildProps();return{p:l.adj.p};});
  window.psLevels={auto,pickAt,getC};
})();
/* v292 顏色取樣點＋資訊面板（修圖師看膚色、中性灰用）：工具「取樣點」（Shift+I，吸管後面）在畫面上點＝加一個取樣點（最多 10 個），拖＝移動，Alt 點＝刪。
   取樣點存在 S.doc.samplers=[{x,y}]（換新陣列，跟著文件存檔；跟原本軟體一樣不算一個步驟）。資訊面板（F8 或上方「資訊」）：游標位置、RGB、HSB、Lab、約略 CMYK，每個取樣點的數值；
   取樣大小 1 點／3×3／5×5／11×11 平均（localStorage raby_ps_infosz）。數值讀「合起來的畫面」（renderDoc 原尺寸，畫面有變動才重算，0.35 秒內最多一次）。 */
(function(){
  const MAXN=10,SZ=[1,3,5,11];let sz=+localStorage.getItem('raby_ps_infosz')||1;if(!SZ.includes(sz))sz=1;
  let cc=null,ccT=-1,ccAt=0,cur=null,pan=null,drag=null,pend=0;
  const samps=()=>Array.isArray(S.doc.samplers)?S.doc.samplers:[];
  function comp(force){if(cc&&ccT===chgT&&cc.width===S.doc.w&&cc.height===S.doc.h)return cc;const now=performance.now();if(!force&&cc&&now-ccAt<350){if(!pend)pend=setTimeout(()=>{pend=0;comp(true);refresh();},360);return cc;}
    const c=cc&&cc.width===S.doc.w&&cc.height===S.doc.h?cc:mk(S.doc.w,S.doc.h);c.getContext('2d').clearRect(0,0,c.width,c.height);renderDoc(c,1,false);cc=c;ccT=chgT;ccAt=performance.now();return c;}
  function read(x,y,n,force){n=n||sz;x=Math.floor(x);y=Math.floor(y);if(x<0||y<0||x>=S.doc.w||y>=S.doc.h)return null;const c=comp(force),h=n>>1,x0=Math.max(0,x-h),y0=Math.max(0,y-h),x1=Math.min(S.doc.w,x+h+1),y1=Math.min(S.doc.h,y+h+1);
    const d=c.getContext('2d',{willReadFrequently:true}).getImageData(x0,y0,x1-x0,y1-y0).data;let r=0,g=0,b=0,a=0,k=0;for(let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];a+=d[i+3];k++;}
    r=Math.round(r/k);g=Math.round(g/k);b=Math.round(b/k);a=Math.round(a/k);const hex='#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('');
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b),dd=mx-mn;let H=0;if(dd){if(mx===r)H=((g-b)/dd)%6;else if(mx===g)H=(b-r)/dd+2;else H=(r-g)/dd+4;H=Math.round((H*60+360)%360);}
    const lab=(window.rabyColor&&rabyColor.toLab(hex)||[0,0,0]).map(v=>Math.round(v)),cm=window.rabyColor&&rabyColor.cmyk?rabyColor.cmyk(hex):null;
    return{x,y,r,g,b,a,hex,hsb:[H,mx?Math.round(dd/mx*100):0,Math.round(mx/2.55)],lab,cmyk:cm?(Array.isArray(cm)?cm:[cm.c,cm.m,cm.y,cm.k]).map(v=>Math.round(v)):null};}
  const fmt=v=>v?`<div class="ifR"><span style="background:${v.hex}"></span><b>R</b>${v.r} <b>G</b>${v.g} <b>B</b>${v.b}</div><div class="ifS">H ${v.hsb[0]}° S ${v.hsb[1]}% B ${v.hsb[2]}%　L ${v.lab[0]} a ${v.lab[1]} b ${v.lab[2]}${v.cmyk?`<br>約 C${v.cmyk[0]} M${v.cmyk[1]} Y${v.cmyk[2]} K${v.cmyk[3]}`:''}${v.a<255?`　透明 ${Math.round(100-v.a/2.55)}%`:''}</div>`:'<div class="ifS">（在畫布外面）</div>';
  function refresh(){if(!pan||pan.hidden)return;const top=pan.querySelector('.ifCur'),L=pan.querySelector('.ifList');top.innerHTML=cur?`<div class="ifS">X ${Math.floor(cur.x)}　Y ${Math.floor(cur.y)}</div>`+fmt(read(cur.x,cur.y)):'<div class="ifS">把滑鼠移到畫面上</div>';
    const ss=samps();L.innerHTML=ss.length?'':'<div class="ifS">用「取樣點」工具（Shift+I）在畫面上點，最多 10 個，數值會一直顯示在這裡。</div>';
    ss.forEach((s,i)=>{const v=read(s.x,s.y);const d=document.createElement('div');d.className='ifI';d.innerHTML=`<div class="ifH">#${i+1}　（${Math.floor(s.x)}, ${Math.floor(s.y)}）<button title="刪掉這個取樣點">✕</button></div>`+fmt(v);d.querySelector('button').onclick=()=>{del(i);};L.append(d);});}
  function ui(){if(pan)return pan;pan=document.createElement('div');pan.className='infoPan';pan.hidden=true;
    pan.innerHTML='<div class="ifT">資訊<select class="ifSz" title="取幾點的平均">'+SZ.map(n=>`<option value="${n}">${n===1?'1 點':n+'×'+n+' 平均'}</option>`).join('')+'</select><button class="ifX" title="關閉 (F8)">✕</button></div><div class="ifCur"></div><div class="ifList"></div><div class="ifF"><button class="ifTool">＋ 取樣點工具</button><button class="ifClr">全部清掉</button></div>';
    const st=document.createElement('style');st.textContent='.infoPan{position:fixed;right:300px;top:90px;width:250px;max-height:72vh;overflow:auto;z-index:60;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:var(--r3,12px);box-shadow:var(--sh2,0 8px 24px #0008);padding:8px 10px;font-size:12px;color:var(--tx,#eee)}.infoPan .ifT{display:flex;gap:6px;align-items:center;font-weight:600;margin-bottom:6px;cursor:move}.infoPan .ifSz{margin-left:auto;font-size:11px}.infoPan .ifR span{display:inline-block;width:12px;height:12px;border:1px solid #fff6;border-radius:3px;margin-right:6px;vertical-align:-2px}.infoPan .ifR b{color:var(--mut,#aaa);font-weight:400;margin:0 2px 0 6px}.infoPan .ifS{color:var(--mut,#aaa);line-height:1.5}.infoPan .ifI{border-top:1px solid var(--line,#444);padding-top:5px;margin-top:5px}.infoPan .ifH{display:flex;color:#ffd166}.infoPan .ifH button{margin-left:auto;font-size:10px;padding:0 6px}.infoPan .ifF{display:flex;gap:6px;margin-top:8px}.infoPan .ifF button{font-size:11px}';
    document.head.append(st);document.body.append(pan);const sel=pan.querySelector('.ifSz');sel.value=sz;sel.onchange=()=>{sz=+sel.value;localStorage.setItem('raby_ps_infosz',sz);refresh();dirty();};
    pan.querySelector('.ifX').onclick=()=>show(false);pan.querySelector('.ifTool').onclick=()=>setTool('csamp');pan.querySelector('.ifClr').onclick=()=>{del('all');};
    const T=pan.querySelector('.ifT');T.onpointerdown=e=>{if(e.target!==T)return;const r=pan.getBoundingClientRect(),ox=e.clientX-r.left,oy=e.clientY-r.top;const mv=ev=>{pan.style.left=(ev.clientX-ox)+'px';pan.style.top=(ev.clientY-oy)+'px';pan.style.right='auto';};const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);};addEventListener('pointermove',mv);addEventListener('pointerup',up);};return pan;}
  function show(on){ui();pan.hidden=on===undefined?!pan.hidden:!on;if(!pan.hidden)refresh();return!pan.hidden;}
  function add(x,y){const ss=samps();if(ss.length>=MAXN)throw new Error('最多 10 個取樣點（Alt 點可以刪掉）');x=clamp(Math.round(x),0,S.doc.w-1);y=clamp(Math.round(y),0,S.doc.h-1);S.doc.samplers=[...ss,{x,y}];if(!pan||pan.hidden)show(true);else refresh();dirty();return S.doc.samplers.length;}
  function move(i,x,y){const ss=samps();if(!ss[i])throw new Error('沒有第 '+(i+1)+' 個取樣點');S.doc.samplers=ss.map((s,j)=>j===i?{x:clamp(Math.round(x),0,S.doc.w-1),y:clamp(Math.round(y),0,S.doc.h-1)}:s);refresh();dirty();}
  function del(i){S.doc.samplers=i==='all'?[]:samps().filter((s,j)=>j!==i);refresh();dirty();}
  const hit=p=>{const t=10/S.zoom;return samps().findIndex(s=>Math.abs(s.x+.5-p.x)<=t&&Math.abs(s.y+.5-p.y)<=t);};
  /* 畫面上的取樣點（匯出不會有） */
  const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);try{const ss=samps();if(ss.length&&(S.tool==='csamp'||S.tool==='pick'||(pan&&!pan.hidden))){c.save();scrT(c);c.font='bold 11px sans-serif';
      ss.forEach((s,i)=>{const p=toScr({x:s.x+.5,y:s.y+.5});c.lineWidth=3;c.strokeStyle='#000a';c.beginPath();c.moveTo(p.x-9,p.y);c.lineTo(p.x+9,p.y);c.moveTo(p.x,p.y-9);c.lineTo(p.x,p.y+9);c.stroke();c.lineWidth=1.2;c.strokeStyle='#fff';c.stroke();
        c.beginPath();c.arc(p.x,p.y,4,0,7);c.stroke();c.fillStyle='#000a';c.fillRect(p.x+6,p.y+5,14,13);c.fillStyle='#ffd166';c.fillText(String(i+1),p.x+9,p.y+15);});c.restore();}}catch(e){}return r;};
  view.addEventListener('pointermove',e=>{cur=toDoc(e);if(pan&&!pan.hidden&&!e.buttons)refresh();});view.addEventListener('pointerleave',()=>{cur=null;if(pan&&!pan.hidden)refresh();});
  view.addEventListener('pointerdown',e=>{if(S.tool!=='csamp'||e.button||(typeof spaceDown!=='undefined'&&spaceDown))return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e),k=hit(p);
    if(e.altKey){if(k>=0)del(k);return;}if(k<0){if(p.x<0||p.y<0||p.x>=S.doc.w||p.y>=S.doc.h)return;try{add(p.x,p.y);}catch(er){toast(er.message);}return;}
    view.setPointerCapture(e.pointerId);drag=k;const mv=ev=>{const m=toDoc(ev);move(drag,m.x,m.y);};const up=()=>{view.removeEventListener('pointermove',mv);view.removeEventListener('pointerup',up);drag=null;refresh();};view.addEventListener('pointermove',mv);view.addEventListener('pointerup',up);},true);
  /* 工具按鈕 */
  const ic='<path d="M4 16l6-6"/><circle cx="12.5" cy="7.5" r="3.5"/><path d="M12.5 2v2M12.5 11v2M7 7.5h2M16 7.5h2"/>',tip='取樣點 (Shift+I)',hint='點畫面＝加取樣點（最多 10 個），拖＝移動，Alt 點＝刪；數值看「資訊」面板（F8）';
  TOOLS.push(['csamp','',tip]);ICON.csamp=ic;LABEL.csamp='取樣點';if(typeof HINTS!=='undefined')HINTS.csamp=hint;
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="pick"]');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>取樣點</span>';b.dataset.t='csamp';b.title=tip+'：'+hint;b.append(el('i','kb','⇧I'));b.onclick=()=>{setTool('csamp');};after?after.after(b):tb.append(b);}
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);if(t==='csamp'){view.style.cursor='crosshair';$('#sHint')&&($('#sHint').textContent=hint);show(true);toast(hint);}dirty();};
  const top=$('#bHelp');if(top){const b=el('button');b.id='bInfo';b.textContent='資訊';b.title='資訊面板：顏色數值、取樣點 (F8)';b.onclick=()=>show();top.before(b);}
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(e.key==='F8'){e.preventDefault();e.stopImmediatePropagation();show();return;}
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='i'){e.preventDefault();e.stopImmediatePropagation();setTool('csamp');}},true);
  const _cm=commit;commit=function(){const r=_cm.apply(this,arguments);if(pan&&!pan.hidden)setTimeout(refresh,60);return r;};
  /* 跟原本軟體一樣：復原／重做不會動到取樣點 */
  const _rs=restore;restore=function(){const keep=samps();const r=_rs.apply(this,arguments);if(S.doc&&(keep.length||S.doc.samplers))S.doc.samplers=keep;if(pan&&!pan.hidden)setTimeout(refresh,60);return r;};
  window.psInfo={read:(x,y,n)=>read(x,y,n,true),add,move,del,show,samplers:samps};
  reg('sampler.add','加一個顏色取樣點（數值一直顯示在資訊面板）','x, y（畫布像素）',a=>({nocommit:true,result:{count:add(+a.x,+a.y)}}));
  reg('sampler.move','移動取樣點','index（從 1 算）, x, y',a=>{move((+a.index||1)-1,+a.x,+a.y);return{nocommit:true,result:true};});
  reg('sampler.delete','刪掉取樣點','index（從 1 算）或 all:true',a=>{if(a.all)del('all');else{const i=(+a.index||1)-1;if(!samps()[i])throw new Error('沒有這個取樣點');del(i);}return{nocommit:true,result:samps().length};});
  reg('sampler.list','列出取樣點和它們的顏色數值','size（1、3、5、11 點平均，不給＝面板設定）',a=>({nocommit:true,result:samps().map((s,i)=>({index:i+1,...read(s.x,s.y,+a.size||sz,true)}))}));
  reg('info.read','讀畫面上一點合起來的顏色（RGB、HSB、Lab、約略 CMYK）','x, y, size（1、3、5、11）',a=>({nocommit:true,result:read(+a.x,+a.y,+a.size||sz,true)}));
  reg('view.info','打開／關掉資訊面板','on（true／false，不給＝切換）, size',a=>{if(a.size&&SZ.includes(+a.size)){sz=+a.size;localStorage.setItem('raby_ps_infosz',sz);if(pan)pan.querySelector('.ifSz').value=sz;}return{nocommit:true,result:show(a.on===undefined?undefined:!!a.on)};});
})();

/* v298 向量形狀：鋼筆路徑變成可改顏色、可縮放的形狀圖層（kind:'path'），自訂形狀庫（自己畫的 14 款），
   形狀變回路徑改錨點。l.vp=[{c 封閉,p:[{x,y,i,o}]}]，座標是形狀框裡的 0-1。 */
(function(){
  LKEYS.unshift([l=>l.type==='shape'?l.kind+(l.vp?JSON.stringify(l.vp):''):'','改形狀']);
  const D={
    '愛心':'M50 88C20 66 4 50 4 30C4 14 16 4 29 4C39 4 46 10 50 18C54 10 61 4 71 4C84 4 96 14 96 30C96 50 80 66 50 88Z',
    '箭頭':'M4 36L58 36L58 14L96 50L58 86L58 64L4 64Z',
    '對話框':'M14 6L86 6C92 6 96 10 96 16L96 60C96 66 92 70 86 70L44 70L22 94L26 70L14 70C8 70 4 66 4 60L4 16C4 10 8 6 14 6Z',
    '打勾':'M6 54L20 40L40 60L80 14L94 28L40 88Z',
    '定位點':'M50 96C34 72 16 56 16 36C16 16 32 4 50 4C68 4 84 16 84 36C84 56 66 72 50 96ZM50 22C42 22 36 28 36 36C36 44 42 50 50 50C58 50 64 44 64 36C64 28 58 22 50 22Z',
    '閃電':'M58 4L18 56L46 56L38 96L84 40L54 40Z',
    '水滴':'M50 4C62 26 82 44 82 64C82 82 68 96 50 96C32 96 18 82 18 64C18 44 38 26 50 4Z',
    '葉子':'M8 92C8 40 40 8 94 6C92 60 60 92 8 92Z',
    '雲':'M24 80C10 80 4 70 4 60C4 48 14 40 26 42C28 26 40 16 54 16C68 16 78 26 80 38C90 38 96 48 96 58C96 70 88 80 76 80Z',
    '吊牌':'M4 30L30 4L96 4L96 96L30 96L4 70ZM26 44C22 44 20 47 20 50C20 53 22 56 26 56C30 56 32 53 32 50C32 47 30 44 26 44Z',
    '緞帶標題':'M4 20L96 20L84 50L96 80L4 80L16 50Z',
    '加號':'M38 4L62 4L62 38L96 38L96 62L62 62L62 96L38 96L38 62L4 62L4 38L38 38Z',
    '箭頭標籤':'M4 4L60 4L96 50L60 96L4 96L40 50Z',
    '爆炸貼紙':(()=>{let d='';for(let i=0;i<32;i++){const a=i/32*Math.PI*2-Math.PI/2,r=i%2?38:48;d+=(i?'L':'M')+(50+r*Math.cos(a)).toFixed(1)+' '+(50+r*Math.sin(a)).toFixed(1);}return d+'Z';})()};
  function parse(d){const t=String(d).match(/[MLCZmlcz]|-?\d*\.?\d+(?:e-?\d+)?/g)||[];const subs=[];let cur=null,i=0,cmd='';const num=()=>+t[i++];
    while(i<t.length){if(/[A-Za-z]/.test(t[i]))cmd=t[i++].toUpperCase();
      if(cmd==='M'){cur={c:false,p:[{x:num(),y:num(),i:null,o:null}]};subs.push(cur);cmd='L';}
      else if(cmd==='L'){cur.p.push({x:num(),y:num(),i:null,o:null});}
      else if(cmd==='C'){const a={x:num(),y:num()},b={x:num(),y:num()},e={x:num(),y:num()};cur.p[cur.p.length-1].o=a;cur.p.push({x:e.x,y:e.y,i:b,o:null});}
      else if(cmd==='Z'){cur.c=true;const f=cur.p[0],l=cur.p[cur.p.length-1];if(cur.p.length>1&&Math.abs(f.x-l.x)<1e-6&&Math.abs(f.y-l.y)<1e-6){f.i=l.i;cur.p.pop();}cmd='';}
      else i++;}
    return subs;}
  /* 取樣算外框（含曲線），把文件座標的子路徑變成 0-1 */
  function bez(a,b,t){const c1=a.o||a,c2=b.i||b,u=1-t;return{x:u*u*u*a.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*b.y};}
  function bbox(subs){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const add=q=>{x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);};
    subs.forEach(s=>{const P=s.p,n=P.length;P.forEach(add);const segs=s.c?n:n-1;for(let k=0;k<segs;k++){const a=P[k],b=P[(k+1)%n];if(a.o||b.i)for(let j=1;j<16;j++)add(bez(a,b,j/16));}});return{x0,y0,x1,y1};}
  function normalize(subs){const b=bbox(subs),w=Math.max(1e-6,b.x1-b.x0),h=Math.max(1e-6,b.y1-b.y0),f=q=>q&&{x:(q.x-b.x0)/w,y:(q.y-b.y0)/h};
    return{vp:subs.map(s=>({c:!!s.c,p:s.p.map(q=>({x:(q.x-b.x0)/w,y:(q.y-b.y0)/h,i:f(q.i),o:f(q.o)}))})),box:b,w,h};}
  window.psVecTrace=(x,l,pad)=>{const W=l.w,H=l.h,X=q=>pad+q.x*W,Y=q=>pad+q.y*H;(l.vp||[]).forEach(s=>{const P=s.p,n=P.length;if(!n)return;x.moveTo(X(P[0]),Y(P[0]));
    const seg=(a,b)=>{const c1=a.o||a,c2=b.i||b;if(c1===a&&c2===b)x.lineTo(X(b),Y(b));else x.bezierCurveTo(X(c1),Y(c1),X(c2),Y(c2),X(b),Y(b));};
    for(let k=1;k<n;k++)seg(P[k-1],P[k]);if(s.c){seg(P[n-1],P[0]);x.closePath();}});};
  /* AI 版面的插圖（v463）：shapes 畫在 100×100 的格子，放到文件的 bx 框裡，每塊一個向量形狀，兩塊以上包成一組 */
  window.psVecArt=(shapes,bx,col,name)=>{const ls=shapes.map(q=>{let l;const c=hexOk(col[q[1]],'#888888');
      if(q[0]==='p'){const N=normalize(parse(q[2]).map(s=>({c:s.c,p:s.p.map(t=>{const f=z=>z&&{x:bx.x+z.x/100*bx.w,y:bx.y+z.y/100*bx.h};return{...f(t),i:f(t.i),o:f(t.o)};})})));l=newLayer('shape',{kind:'path',vp:N.vp,x:N.box.x0+N.w/2,y:N.box.y0+N.h/2,w:Math.max(1,N.w),h:Math.max(1,N.h)});}
      else{const e=q[0]==='e',w=q[4]/100*bx.w*(e?2:1),h=q[5]/100*bx.h*(e?2:1);l=newLayer('shape',{kind:e?'ellipse':'rect',x:bx.x+q[2]/100*bx.w+(e?0:w/2),y:bx.y+q[3]/100*bx.h+(e?0:h/2),w:Math.max(1,w),h:Math.max(1,h)});}
      Object.assign(l,{fill:c,fillOn:true,stroke:'#000000',strokeW:0,radius:q[0]==='r'?(q[6]||0)/100*bx.w:0,name});addLayer(l);return l;});
    if(ls.length>1){const g=makeGroup(ls.map(l=>l.id));g.name=name;g.open=false;}};
  const shapeN=()=>S.layers.filter(l=>l.type==='shape'&&l.kind==='path').length+1;
  function makeVec(subs,o){o=o||{};const N=normalize(subs),closed=N.vp.some(s=>s.c);if(N.w<1&&N.h<1)throw new Error('路徑太小');
    const l=newLayer('shape',{kind:'path',vp:N.vp,fill:o.fill||S.brush.color||'#ff4d8d',fillOn:closed,stroke:o.stroke||'#000000',strokeW:closed?(+o.strokeW||0):Math.max(1,+o.strokeW||4),radius:0,x:N.box.x0+N.w/2,y:N.box.y0+N.h/2,w:Math.max(1,N.w),h:Math.max(1,N.h)});
    l.name=o.name||('形狀 '+shapeN());addAbove(l);S.sel=l.id;S.multi=[];return l;}
  function fromPen(o){o=o||{};let P=null;if(o.points){P={pts:o.points.map(q=>({x:+q[0],y:+q[1],i:q.length>=4?{x:+q[2],y:+q[3]}:null,o:q.length>=6?{x:+q[4],y:+q[5]}:null})),closed:o.closed!==false};}
    else if(o.path!=null){const ps=S.doc.paths||[];P=ps.find(p=>p.id===+o.path||p.name===o.path);if(!P)throw new Error('找不到路徑：'+o.path);}
    else if(S.pen&&S.pen.pts&&S.pen.pts.length>=2)P=S.pen;else{const ps=S.doc.paths||[];P=ps[ps.length-1];}
    if(!P||!P.pts||P.pts.length<2)throw new Error('先用鋼筆畫一條路徑（至少 2 個點）');
    const subs=[{c:!!P.closed&&P.pts.length>2,p:P.pts.map(q=>({x:q.x,y:q.y,i:q.i?{x:q.i.x,y:q.i.y}:null,o:q.o?{x:q.o.x,y:q.o.y}:null}))}];
    const l=makeVec(subs,o);if(S.pen&&P===S.pen){S.pen=null;}S._lbl='路徑變成形狀';return l;}
  function custom(name,o){o=o||{};const d=D[name]||D[Object.keys(D).find(k=>k.includes(String(name||'')))];if(!d)throw new Error('沒有這個自訂形狀：'+name+'（有：'+Object.keys(D).join('、')+'）');
    const subs=parse(d),W=S.doc.w,H=S.doc.h,w=+o.w||Math.min(W,H)*.3,h=+o.h||w,cx=o.x!=null?+o.x:W/2,cy=o.y!=null?+o.y:H/2;
    const N=normalize(subs);const l=makeVec(subs.map(s=>({c:s.c,p:s.p.map(q=>({x:q.x,y:q.y,i:q.i,o:q.o}))})),{...o,name:o.name||name});l.w=w;l.h=h;l.x=cx;l.y=cy;if(o.fill)l.fill=o.fill;S._lbl='自訂形狀：'+name;return l;}
  /* 形狀變回路徑（文件座標，含旋轉翻轉），存進路徑面板並載入，之後可以 Ctrl 拖錨點 */
  function toPath(l){l=l||sel();if(!l||l.type!=='shape')throw new Error('先選一個形狀圖層');let vp=l.vp;
    if(l.kind!=='path'){const r=l.kind==='ellipse'?null:0;if(l.kind==='ellipse'){const k=.5523;vp=[{c:true,p:[{x:.5,y:0,i:{x:.5-k/2,y:0},o:{x:.5+k/2,y:0}},{x:1,y:.5,i:{x:1,y:.5-k/2},o:{x:1,y:.5+k/2}},{x:.5,y:1,i:{x:.5+k/2,y:1},o:{x:.5-k/2,y:1}},{x:0,y:.5,i:{x:0,y:.5+k/2},o:{x:0,y:.5-k/2}}]}];}
      else if(l.kind==='polygon'&&typeof polyPts==='function'){vp=[{c:true,p:polyPts(l).map(([a,b])=>({x:a/l.w,y:b/l.h,i:null,o:null}))}];}else vp=[{c:true,p:[[0,0],[1,0],[1,1],[0,1]].map(([a,b])=>({x:a,y:b,i:null,o:null}))}];}
    const c=Math.cos(l.rot||0),s=Math.sin(l.rot||0),T=q=>{if(!q)return null;let u=(q.x-.5)*l.w,v=(q.y-.5)*l.h;if(l.flipX)u=-u;if(l.flipY)v=-v;return{x:l.x+u*c-v*s,y:l.y+u*s+v*c};};
    const sub=vp[0];const pts=sub.p.map(q=>({x:T(q).x,y:T(q).y,i:T(q.i),o:T(q.o)}));const arr=pts.map(q=>[q.x,q.y,(q.i||q).x,(q.i||q).y,(q.o||q).x,(q.o||q).y]);
    const id=CMDS['path.add'].run({pts:arr,name:(l.name||'形狀')+' 的路徑',closed:sub.c});try{CMDS['path.load'].run({path:id});}catch(e){}setTool('pen');return{path:id,subpaths:vp.length};}
  function replaceWith(l,subs){const N=normalize(subs),n={...l,kind:'path',vp:N.vp};if(!N.vp.some(s=>s.c)){n.fillOn=false;if(!(n.strokeW>0))n.strokeW=4;}const k=S.layers.indexOf(l);if(k>=0)S.layers[k]=n;return n;}
  window.psVector={parse,custom,fromPen,toPath,names:()=>Object.keys(D),D};
  /* 自訂形狀工具 */
  const CS={name:localStorage.getItem('raby_ps_csh')||'愛心'};let mk=null;
  const tip='自訂形狀',hint='選一個形狀，在畫面上拖曳畫出來（Shift＝保持原本比例），顏色用前景色';
  const ic='<path d="M10 16.5C5 13 2.5 10.5 2.5 7.5C2.5 5 4.3 3.5 6.3 3.5C7.8 3.5 9.2 4.4 10 5.8C10.8 4.4 12.2 3.5 13.7 3.5C15.7 3.5 17.5 5 17.5 7.5C17.5 10.5 15 13 10 16.5Z"/>';
  TOOLS.push(['csh','',tip]);ICON.csh=ic;LABEL.csh='自訂形狀';if(typeof HINTS!=='undefined')HINTS.csh=hint;
  const tb=$('#tools'),after=tb&&(tb.querySelector('button[data-t="frame"]')||tb.querySelector('button[data-t="line"]'));if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>自訂形狀</span>';b.dataset.t='csh';b.title=tip+'：'+hint;b.onclick=()=>{setTool('csh');toast(hint);};after?after.after(b):tb.append(b);}
  const opt=$('#opt'),box=el('span');box.id='cshOpt';box.style.cssText='display:none;gap:8px;align-items:center';const ss=document.createElement('select');ss.id='cshSel';Object.keys(D).forEach(k=>ss.append(new Option(k,k)));ss.value=CS.name;box.append(document.createTextNode('形狀 '),ss);if(opt){const g=opt.querySelector('.grow');opt.insertBefore(box,g||null);}
  ss.onchange=()=>{CS.name=ss.value;try{localStorage.setItem('raby_ps_csh',CS.name);}catch(e){}ss.blur();};
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);box.style.display=t==='csh'?'inline-flex':'none';if(t==='csh'){view.style.cursor='crosshair';$('#sHint')&&($('#sHint').textContent=hint);}};
  const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);if(mk){try{c.save();scrT(c);const a=toScr({x:Math.min(mk.x0,mk.x1),y:Math.min(mk.y0,mk.y1)}),b=toScr({x:Math.max(mk.x0,mk.x1),y:Math.max(mk.y0,mk.y1)});
      c.setTransform(1,0,0,1,a.x,a.y);c.strokeStyle='#4da3ff';c.lineWidth=1.5;c.setLineDash([5,4]);c.beginPath();psVecTrace(c,{w:b.x-a.x,h:b.y-a.y,vp:normalize(parse(D[CS.name])).vp},0);c.stroke();c.restore();}catch(e){}}return r;};
  view.addEventListener('pointerdown',e=>{if(S.tool!=='csh'||e.button||(typeof spaceDown!=='undefined'&&spaceDown))return;e.preventDefault();e.stopImmediatePropagation();const p=toDoc(e);mk={x0:p.x,y0:p.y,x1:p.x,y1:p.y};const N=normalize(parse(D[CS.name])),ar=N.w/N.h;
    const mv=ev=>{const q=toDoc(ev);let dx=q.x-mk.x0,dy=q.y-mk.y0;if(ev.shiftKey){const m=Math.max(Math.abs(dx),Math.abs(dy)*ar);dx=Math.sign(dx||1)*m;dy=Math.sign(dy||1)*m/ar;}mk.x1=mk.x0+dx;mk.y1=mk.y0+dy;dirty();};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);const m=mk;mk=null;let w=Math.abs(m.x1-m.x0),h=Math.abs(m.y1-m.y0),cx=(m.x0+m.x1)/2,cy=(m.y0+m.y1)/2;
      if(w*S.zoom<6||h*S.zoom<6){w=Math.min(S.doc.w,S.doc.h)*.3;h=w/ar;cx=m.x0;cy=m.y0;}custom(CS.name,{x:cx,y:cy,w,h,fill:S.brush.color});commit();buildLayers&&buildLayers();buildProps();dirty();};
    addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  /* 鋼筆選項列：變成形狀 */
  const po=$('#penOpt');if(po){const b=el('button');b.id='penShape';b.textContent='變成形狀圖層';b.title='把這條路徑變成可以改顏色、外框、放大不會糊的形狀圖層';b.onclick=()=>{try{fromPen({});commit();buildLayers&&buildLayers();buildProps();setTool('move');toast('已變成形狀圖層，可在右邊改填色和外框');}catch(er){toast(er.message);}};po.append(b);}
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);try{const l=sel();if(!l||l.type!=='shape'||l.ph)return r;const P=$('#props');if(!P)return r;
      const h=el('h4','','向量形狀');const row=el('div','btns');const s2=document.createElement('select');s2.append(new Option(l.kind==='path'?'換成自訂形狀…':'換成自訂形狀…',''));Object.keys(D).forEach(k=>s2.append(new Option(k,k)));
      s2.onchange=()=>{const v=s2.value;s2.blur();if(!v)return;replaceWith(sel()||l,parse(D[v]));S._lbl='換成自訂形狀：'+v;commit();buildProps();dirty();};
      row.append(s2,uiBtn('變成路徑（改錨點）',()=>{try{const r2=toPath(l);toast('已變成路徑'+(r2.subpaths>1?'（只取第一段，有洞的部分不會帶過去）':'')+'，用鋼筆按住 Ctrl 拖錨點，改好按「變成形狀圖層」');}catch(er){toast(er.message);}},'把形狀變成鋼筆路徑，可以拖錨點和把手修改'));
      const hint=el('div','hint',l.kind==='path'?'這是向量形狀：放大縮小不會糊，填色、外框在上面改。':'可以換成自訂形狀，或變成路徑自己改錨點。');hint.style.cssText='font-size:12px;opacity:.7;margin:4px 0';P.append(h,row,hint);}catch(e){console.warn(e);}return r;};
  reg('shape.custom','新增自訂形狀（愛心、箭頭、對話框、打勾、定位點、閃電、水滴、葉子、雲、吊牌、緞帶標題、加號、箭頭標籤、爆炸貼紙）','name, x, y（中心，畫布像素）, w, h, fill, stroke, strokeW',a=>{const l=custom(a.name,a||{});return{id:l.id,name:l.name};});
  reg('shape.fromPath','把鋼筆路徑變成形狀圖層（可以改顏色、放大不糊）','path（路徑 id 或名字，不給＝正在畫的或最後一條）, points（[[x,y]…或[x,y,入x,入y,出x,出y]…]）, closed, fill, stroke, strokeW, name',a=>{const l=fromPen(a||{});return{id:l.id,name:l.name,w:Math.round(l.w),h:Math.round(l.h),closed:l.vp.some(s=>s.c)};});
  reg('shape.toPath','把形狀圖層變成鋼筆路徑（之後可以改錨點）','layer（不給＝選取的）',a=>{const l=a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();return{nocommit:true,result:toPath(l)};});
  reg('shape.list','列出自訂形狀的名字','',()=>({nocommit:true,result:Object.keys(D)}));
})();

/* v304 PS 套用影像＋運算（修圖師做頻率分離、亮度遮色片、調皮膚明暗用的色版計算），做法自己寫：
   來源＝合併的畫面或某一層（照位置畫成畫布大小），取 RGB／紅／綠／藍／灰色版（可反相），用混合模式疊到目前圖片圖層（或它的遮罩）上；
   相加／相減有「縮放」「位移」（例如高頻＝目前－模糊，縮放 2、位移 128）。運算＝兩個色版混合，結果變選取範圍或新的灰階圖層。 */
(function(){
  const CH={rgb:'RGB（彩色）',red:'紅',green:'綠',blue:'藍',gray:'灰（亮度）'};
  const BL={normal:'一般',multiply:'色彩增值',screen:'濾色',overlay:'覆蓋',soft:'柔光',hard:'實光',linear:'線性光源',add:'相加',subtract:'相減',difference:'差異化',lighten:'變亮',darken:'變暗'};
  const clamp=v=>v<0?0:v>255?255:v;
  function blendF(m,sc,of){sc=sc||1;of=of||0;switch(m){
    case 'multiply':return(a,b)=>a*b/255;case 'screen':return(a,b)=>255-(255-a)*(255-b)/255;
    case 'overlay':return(a,b)=>a<128?2*a*b/255:255-2*(255-a)*(255-b)/255;case 'hard':return(a,b)=>b<128?2*a*b/255:255-2*(255-a)*(255-b)/255;
    case 'soft':return(a,b)=>{a/=255;b/=255;const d=a<=.25?((16*a-12)*a+4)*a:Math.sqrt(a);return 255*(b<=.5?a-(1-2*b)*a*(1-a):a+(2*b-1)*(d-a));};
    case 'linear':return(a,b)=>a+2*b-255;case 'add':return(a,b)=>(a+b)/sc+of;case 'subtract':return(a,b)=>(a-b)/sc+of;
    case 'difference':return(a,b)=>Math.abs(a-b);case 'lighten':return(a,b)=>Math.max(a,b);case 'darken':return(a,b)=>Math.min(a,b);default:return(a,b)=>b;}}
  function findL(v){if(v==null||v==='merged')return null;const l=S.layers.find(x=>x.id===+v||x.name===v);if(!l)throw new Error('找不到來源圖層：'+v);return l;}
  /* 來源畫成畫布大小（文件座標） */
  function srcDoc(src){const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');const l=findL(src);if(!l)renderDoc(cv,1);else drawLayer(c,{...l,opacity:1,blend:'source-over',visible:true},1);return cv;}
  /* 文件座標的畫布→圖層 bmp 座標 */
  function toBmp(cv,l,w,h){const o=mk(w,h),c=o.getContext('2d');c.save();docT(c,l);c.imageSmoothingEnabled=true;c.drawImage(cv,0,0);c.restore();return o;}
  function chan(d,i,ch){return ch==='red'?d[i]:ch==='green'?d[i+1]:ch==='blue'?d[i+2]:.299*d[i]+.587*d[i+1]+.114*d[i+2];}
  /* 套用影像：回傳新的畫布（不改原本的） */
  function applyCv(base,src,o){const w=base.width,h=base.height,bd=base.getContext('2d').getImageData(0,0,w,h),sd=src.getContext('2d').getImageData(0,0,w,h).data,d=bd.data;
    const f=blendF(o.blend||'multiply',+o.scale||1,+o.offset||0),op=o.opacity==null?1:Math.max(0,Math.min(1,o.opacity>1?o.opacity/100:+o.opacity)),ch=o.channel||'rgb',inv=!!o.invert,gm=!!o.gray;
    for(let i=0;i<d.length;i+=4){const sa=sd[i+3]/255*op;if(!sa)continue;
      if(ch==='rgb'&&!gm){for(let k=0;k<3;k++){let b=sd[i+k];if(inv)b=255-b;const a=d[i+k];d[i+k]=clamp(a+(clamp(f(a,b))-a)*sa);}}
      else{let b=chan(sd,i,ch);if(inv)b=255-b;if(gm){const a=d[i];const r=a+(clamp(f(a,b))-a)*sa;d[i]=d[i+1]=d[i+2]=clamp(r);}else for(let k=0;k<3;k++){const a=d[i+k];d[i+k]=clamp(a+(clamp(f(a,b))-a)*sa);}}}
    const out=mk(w,h);out.getContext('2d').putImageData(bd,0,0);return out;}
  function target(a){const l=a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l||l.type!=='image')throw new Error('請選一個圖片圖層（文字、形狀先點陣化）');if(l.locked)throw new Error('這層鎖住了');return l;}
  /* 遮罩的灰階（R＝顯示程度）：遮罩畫布是「不透明＝顯示」，轉成灰階畫布再轉回去 */
  const maskToGray=m=>{const w=m.width,h=m.height,id=m.getContext('2d').getImageData(0,0,w,h),d=id.data;for(let i=0;i<d.length;i+=4){d[i]=d[i+1]=d[i+2]=d[i+3];d[i+3]=255;}const o=mk(w,h);o.getContext('2d').putImageData(id,0,0);return o;};
  const grayToMask=g=>{const w=g.width,h=g.height,id=g.getContext('2d').getImageData(0,0,w,h),d=id.data;for(let i=0;i<d.length;i+=4){d[i+3]=d[i];d[i]=d[i+1]=d[i+2]=255;}const o=mk(w,h);o.getContext('2d').putImageData(id,0,0);return o;};
  function applyImage(a){a=a||{};const l=target(a);const toMask=a.to==='mask';if(toMask&&!l.mask)throw new Error('這層沒有遮罩');
    const ref=toMask?l.mask:l.bmp,w=ref.width,h=ref.height,src=toBmp(srcDoc(a.source),l,w,h);
    if(toMask){const g=applyCv(maskToGray(l.mask),src,{...a,gray:true});l.mask=grayToMask(g);}
    else{const res=applyCv(l.bmp,src,a);editPixels(l,(c,cv)=>{c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='copy';c.drawImage(res,0,0);});}
    return l;}
  /* 運算：兩個色版混合成一張灰階（畫布大小） */
  function calcCv(a){const A=srcDoc(a.source1),B=srcDoc(a.source2==null?a.source1:a.source2),w=A.width,h=A.height,ad=A.getContext('2d').getImageData(0,0,w,h).data,bd=B.getContext('2d').getImageData(0,0,w,h).data;
    const f=blendF(a.blend||'multiply',+a.scale||1,+a.offset||0),op=a.opacity==null?1:Math.max(0,Math.min(1,a.opacity>1?a.opacity/100:+a.opacity)),c1=a.channel1||'gray',c2=a.channel2||c1;
    const out=mk(w,h),oc=out.getContext('2d'),id=oc.createImageData(w,h),d=id.data;
    for(let i=0;i<d.length;i+=4){let x=chan(ad,i,c1),y=chan(bd,i,c2);if(a.invert1)x=255-x;if(a.invert2)y=255-y;const r=clamp(y+(clamp(f(y,x))-y)*op);d[i]=d[i+1]=d[i+2]=r;d[i+3]=255;}
    oc.putImageData(id,0,0);return out;}
  function calc(a){a=a||{};const g=calcCv(a);const out=a.output||'selection';
    if(out==='layer'){const n=newLayer('image',{bmp:g,w:S.doc.w,h:S.doc.h,name:a.name||'運算結果'});addAbove(n);return{layer:n.id};}
    const m=grayToMask(g);if(!setMaskSel(m,'已把運算結果變成選取範圍（亮的地方選得多）'))throw new Error('運算結果幾乎全黑，沒有選到東西');return{selection:true};}
  window.psApplyImage={applyImage,calc,BL,CH};
  reg('image.applyImage','套用影像：把某一層或合併畫面的某個色版，用混合模式疊到目前圖片圖層（或它的遮罩）上','layer, source（"merged"＝合併畫面，或圖層名稱／id）, channel（rgb／red／green／blue／gray）, invert, blend（'+Object.keys(BL).join('/')+'）, opacity（0-1 或 0-100）, scale, offset（相加、相減用）, to（"mask"＝作用在遮罩上）',a=>{applyImage(a);S._lbl='套用影像';return{ok:true};});
  reg('channels.calculate','運算：兩個色版用混合模式算成一張灰階，變成選取範圍或新圖層','source1, channel1, invert1, source2, channel2, invert2（來源同上，色版 red／green／blue／gray）, blend, opacity, scale, offset, output（selection／layer）, name',a=>{const r=calc(a);if(r.layer){S._lbl='運算（新圖層）';return r;}return{nocommit:true,result:r};});
  /* 介面：對話框＋即時預覽 */
  function srcOpts(){return [['merged','合併的畫面'],...S.layers.filter(x=>x.type==='image'||x.type==='text'||x.type==='shape').slice().reverse().map(x=>[String(x.id),x.name])];}
  function opts(list,v){return list.map(([k,n])=>`<option value="${k}"${String(k)===String(v)?' selected':''}>${String(n).replace(/[<&"]/g,c=>({'<':'&lt;','&':'&amp;','"':'&quot;'}[c]))}</option>`).join('');}
  const ent=o=>Object.entries(o);
  function dlg(mode){const l=sel();if(mode==='apply'&&(!l||l.type!=='image'))return toast('請先選一個圖片圖層（文字、形狀先點陣化）');
    const K=mode==='apply'?'raby_ps_applyimg':'raby_ps_calc';let st={};try{st=JSON.parse(localStorage.getItem(K)||'{}');}catch(e){}
    const d=document.createElement('dialog');d.className='aiDlg';d.style.cssText='background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:16px;padding:14px 18px;min-width:380px';
    const sel1=`<select data-k="source">${opts(srcOpts(),st.source||'merged')}</select>`;
    d.innerHTML=mode==='apply'?`<h3 style="margin:0 0 6px">套用影像</h3><p class="hint" style="margin:0 0 8px">把來源的色版疊到「${l.name.replace(/[<&]/g,'')}」上（會直接改這層的像素，可以復原）。</p>
      <div class="row">來源 ${sel1} 色版 <select data-k="channel">${opts(ent(CH),st.channel||'rgb')}</select> <label class="chk"><input type="checkbox" data-k="invert"> 反相</label></div>
      <div class="row">混合 <select data-k="blend">${opts(ent(BL),st.blend||'multiply')}</select> 不透明 <input type="number" data-k="opacity" min="0" max="100" value="${st.opacity??100}" style="width:56px">%</div>
      <div class="row" data-sc>縮放 <input type="number" data-k="scale" min="1" max="2" step="0.1" value="${st.scale??1}" style="width:56px"> 位移 <input type="number" data-k="offset" min="-255" max="255" value="${st.offset??0}" style="width:60px"></div>
      ${l.mask?`<div class="row">作用在 <select data-k="to"><option value="layer">圖層本身</option><option value="mask">圖層遮罩</option></select></div>`:''}
      <div class="row"><button data-p="fs">高頻（頻率分離用）</button><button data-p="lm">變成亮度對比</button></div>`
     :`<h3 style="margin:0 0 6px">運算（兩個色版變成選取範圍）</h3><p class="hint" style="margin:0 0 8px">常用：藍色版×藍色版（色彩增值）＝把皮膚、天空分開；紅色版反相＝選出暗沉的地方。</p>
      <div class="row">來源 1 <select data-k="source1">${opts(srcOpts(),st.source1||'merged')}</select> <select data-k="channel1">${opts(ent(CH).filter(x=>x[0]!=='rgb'),st.channel1||'blue')}</select> <label class="chk"><input type="checkbox" data-k="invert1"> 反相</label></div>
      <div class="row">來源 2 <select data-k="source2">${opts(srcOpts(),st.source2||'merged')}</select> <select data-k="channel2">${opts(ent(CH).filter(x=>x[0]!=='rgb'),st.channel2||'blue')}</select> <label class="chk"><input type="checkbox" data-k="invert2"> 反相</label></div>
      <div class="row">混合 <select data-k="blend">${opts(ent(BL),st.blend||'multiply')}</select> 不透明 <input type="number" data-k="opacity" min="0" max="100" value="${st.opacity??100}" style="width:56px">%</div>
      <div class="row" data-sc>縮放 <input type="number" data-k="scale" min="1" max="2" step="0.1" value="${st.scale??1}" style="width:56px"> 位移 <input type="number" data-k="offset" min="-255" max="255" value="${st.offset??0}" style="width:60px"></div>
      <div class="row">結果 <select data-k="output"><option value="selection">選取範圍</option><option value="layer">新的灰階圖層</option></select></div>
      <canvas data-pv style="display:block;margin:6px auto;max-width:340px;border-radius:8px"></canvas>`;
    d.insertAdjacentHTML('beforeend','<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button data-x>取消</button><button data-ok class="pri">確定</button></div>');
    d.querySelectorAll('input[type=checkbox][data-k]').forEach(e=>e.checked=!!st[e.dataset.k]);
    const get=()=>{const o={};d.querySelectorAll('[data-k]').forEach(e=>{const k=e.dataset.k;o[k]=e.type==='checkbox'?e.checked:e.type==='number'?+e.value:e.value;});if(o.source&&o.source!=='merged')o.source=+o.source;if(o.source1&&o.source1!=='merged')o.source1=+o.source1;if(o.source2&&o.source2!=='merged')o.source2=+o.source2;return o;};
    const scRow=d.querySelector('[data-sc]');const orig=l&&{bmp:l.bmp,mask:l.mask};let T=0;
    const pv=()=>{const o=get();scRow.style.opacity=(o.blend==='add'||o.blend==='subtract')?1:.4;clearTimeout(T);T=setTimeout(()=>{try{
      if(mode==='apply'){l.bmp=orig.bmp;l.mask=orig.mask;applyImage({...o,layer:l.id});dirty();}
      else{const g=calcCv(o),c=d.querySelector('[data-pv]'),k=Math.min(1,340/g.width);c.width=Math.round(g.width*k);c.height=Math.round(g.height*k);c.getContext('2d').drawImage(g,0,0,c.width,c.height);}}catch(e){toast(e.message);}},120);};
    d.addEventListener('input',pv);d.addEventListener('change',pv);
    d.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const set=(k,v)=>{const e=d.querySelector(`[data-k="${k}"]`);if(e){if(e.type==='checkbox')e.checked=v;else e.value=v;}};
      if(b.dataset.p==='fs'){set('channel','rgb');set('invert',false);set('blend','subtract');set('scale',2);set('offset',128);set('opacity',100);}else{set('channel','gray');set('invert',false);set('blend','overlay');set('opacity',100);}pv();});
    let done=false;d.querySelector('[data-x]').onclick=()=>d.close();
    d.addEventListener('close',()=>{if(!done&&mode==='apply'){l.bmp=orig.bmp;l.mask=orig.mask;dirty();}d.remove();});
    d.querySelector('[data-ok]').onclick=()=>{const o=get();try{localStorage.setItem(K,JSON.stringify(o));}catch(e){}
      try{if(mode==='apply'){l.bmp=orig.bmp;l.mask=orig.mask;CMDS['image.applyImage'].run({...o,layer:l.id});S._lbl='套用影像';commit();buildProps();}
        else{const r=CMDS['channels.calculate'].run(o);if(r&&r.result===undefined){commit();buildProps();}}done=true;d.close();}catch(e){toast(e.message);}};
    document.body.append(d);d.showModal();pv();}
  window.psApplyImage.ui=dlg;
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const P=$('#props');if(!P||P.querySelector('.aiBox'))return;const l=sel();
    const box=el('div','aiBox');box.append(el('h4','','色版運算'));const r=el('div','btns');
    if(l&&l.type==='image'){const b=el('button','','套用影像…');b.id='bApplyImg';b.title='把某一層或合併畫面的色版，用混合模式疊到這層（頻率分離、亮度對比）';b.onclick=()=>dlg('apply');r.append(b);}
    const c=el('button','','運算…');c.id='bCalc';c.title='兩個色版混合成選取範圍（修膚、分開天空）';c.onclick=()=>dlg('calc');r.append(c);box.append(r);P.append(box);};
})();
/* v310 Alpha 色版（存起來的選取範圍＝色版，像色版面板下面那幾個 Alpha）*/
(function(){
  const list=()=>S.savedSels;
  function find(n){const L=list();let i=typeof n==='number'?n:(/^\d+$/.test(String(n))?+n-1:L.findIndex(s=>s.name===n));if(typeof n==='number')i=n;const it=L[i];if(!it)throw new Error('找不到這個色版：'+n);return {it,i};}
  function full(it){const cv=mk(S.doc.w,S.doc.h);cv.getContext('2d').drawImage(it.cv,0,0,cv.width,cv.height);return cv;}
  function load(n,mode){const {it}=find(n),cv=full(it);mode=mode||'new';
    if(mode!=='new'&&S.selA){const b=selToCv(),c=b.getContext('2d');c.globalCompositeOperation=mode==='add'?'source-over':mode==='sub'?'destination-out':'destination-in';c.drawImage(cv,0,0);return setMaskSel(b,(mode==='add'?'已加入：':mode==='sub'?'已減去：':'已交集：')+it.name);}
    return setMaskSel(cv,'已載入色版：'+it.name);}
  function uniq(base){const L=list();let n=base,k=2;while(L.some(s=>s.name===n))n=base+' '+(k++);return n;}
  function add(name){if(!S.selA)throw new Error('請先選一塊（或用「色版」Ctrl 點紅綠藍、亮度選取）再存成色版');const n=name?String(name).slice(0,20):uniq('Alpha '+(list().length+1));selSave(n);redraw();return n;}
  function del(n){const {i,it}=find(n);list().splice(i,1);buildProps();redraw();toast('已刪除色版：'+it.name);return it.name;}
  function ren(n,to){const {it}=find(n);to=String(to||'').trim().slice(0,20);if(!to)throw new Error('名字不能空白');if(list().some(s=>s!==it&&s.name===to))throw new Error('已經有叫「'+to+'」的色版');it.name=to;buildProps();redraw();return to;}
  function inv(n){const {it}=find(n),w=it.cv.width,h=it.cv.height,o=mk(w,h),c=o.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,w,h);c.globalCompositeOperation='destination-out';c.drawImage(it.cv,0,0);it.cv=o;redraw();toast('已反轉色版：'+it.name);return it.name;}
  function dup(n){const {it}=find(n),o=mk(it.cv.width,it.cv.height);o.getContext('2d').drawImage(it.cv,0,0);const nm=uniq(it.name+' 拷貝');list().push({name:nm,cv:o});buildProps();redraw();return nm;}
  function coverage(cv){const k=Math.min(1,96/Math.max(cv.width,cv.height)),w=Math.max(1,Math.round(cv.width*k)),h=Math.max(1,Math.round(cv.height*k)),t=mk(w,h),c=t.getContext('2d');c.drawImage(cv,0,0,w,h);const d=c.getImageData(0,0,w,h).data;let s=0;for(let i=3;i<d.length;i+=4)s+=d[i];return Math.round(s/(w*h*255)*100);}
  /* 編輯色版：載入成快速遮色片，再按 Q 寫回這個色版 */
  let editing=null;
  function edit(n){const {it}=find(n);if(S.layers.find(l=>l.qm))throw new Error('已經在快速遮色片裡，先按 Q 結束');const empty=coverage(it.cv)===0;if(empty)S.selA=null;else _sm(full(it),'已載入色版：'+it.name);editing=it;raby.run('select.quickMask');
    const q=S.layers.find(l=>l.qm);if(q&&empty){const c=q.bmp.getContext('2d');c.fillStyle='#ff2a2a';c.fillRect(0,0,q.bmp.width,q.bmp.height);dirty();}toast('正在編輯色版「'+it.name+'」：筆刷塗紅＝不選、橡皮擦擦掉＝選進來，好了按 Q 存回色版');return it.name;}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(document.querySelector('.chPan'))setTimeout(redraw,0);return r;};
  /* qmOff 在 commit 之後才 setMaskSel，所以用 setMaskSel 包一層抓結果 */
  const _sm=setMaskSel;setMaskSel=function(cv,msg){const qmGone=editing&&!S.layers.some(l=>l.qm)&&/快速遮色片|選取範圍/.test(msg||'');
    if(qmGone){const it=editing;editing=null;const o=mk(cv.width,cv.height);o.getContext('2d').drawImage(cv,0,0);it.cv=o;const r=_sm.call(this,cv,'已存回色版：'+it.name);if(r===false||!S.selA){/* 全部擦成紅色＝空的色版 */}buildProps();redraw();return r;}
    return _sm.apply(this,arguments);};
  /* 面板：接在「色版」面板裡 */
  let pan=null;
  function redraw(){pan=document.querySelector('.chPan');if(!pan)return;let sec=pan.querySelector('.alphaSec');if(sec)sec.remove();sec=el('div','alphaSec');
    const h=el('div');h.style.cssText='font-weight:700;margin:10px 0 4px';h.textContent='Alpha 色版（存起來的選取範圍）';sec.append(h);
    const t=el('div');t.style.cssText='font-size:11px;opacity:.7;margin-bottom:6px';t.textContent='白＝選、黑＝不選。點一下＝載入成選取（Shift 加入、Alt 減去、Shift+Alt 交集），點兩下改名。存在檔案裡（專案檔、自動存檔），但不算在復原步驟裡。';sec.append(t);
    list().forEach((s,i)=>{const r=el('div','alRow');r.dataset.i=i;r.style.cssText='display:flex;align-items:center;gap:6px;padding:4px;border-radius:8px;cursor:pointer;margin-bottom:2px'+(editing===s?';outline:1px solid #ff5a5a':'');
      const k=Math.min(1,48/Math.max(s.cv.width,s.cv.height)),w=Math.max(1,Math.round(s.cv.width*k)),hh=Math.max(1,Math.round(s.cv.height*k)),th=mk(w,hh),c=th.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,w,hh);
      const m=mk(w,hh),mc=m.getContext('2d');mc.fillStyle='#fff';mc.fillRect(0,0,w,hh);mc.globalCompositeOperation='destination-in';mc.drawImage(s.cv,0,0,w,hh);c.drawImage(m,0,0);th.style.cssText='width:48px;height:auto;border:1px solid #0006;border-radius:4px';
      const nm=el('span','',s.name);nm.style.cssText='flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';const pc=el('span','',coverage(s.cv)+'%');pc.style.cssText='font-size:10px;opacity:.6';
      const bt=(txt,tip,fn)=>{const b=el('button','',txt);b.title=tip;b.style.cssText='padding:1px 5px;font-size:11px';b.onclick=e=>{e.stopPropagation();try{fn();}catch(er){toast(er.message);}};return b;};
      r.append(th,nm,pc,bt('✎','編輯（快速遮色片）',()=>edit(i)),bt('◐','反轉',()=>inv(i)),bt('⧉','拷貝',()=>dup(i)),bt('✕','刪除',()=>del(i)));
      r.onclick=e=>{if(e.detail>1)return;try{load(i,e.shiftKey&&e.altKey?'and':e.shiftKey?'add':e.altKey?'sub':'new');}catch(er){toast(er.message);}};
      r.ondblclick=async e=>{e.stopPropagation();const v=await rabyAsk('色版名稱',s.name);if(v!=null)try{ren(i,v);}catch(er){toast(er.message);}};sec.append(r);});
    const b=el('div','btns');b.style.cssText='display:flex;gap:4px;margin-top:4px';const nb=el('button','','＋ 選取範圍存成色版');nb.id='alNew';nb.onclick=()=>{try{add();}catch(er){toast(er.message);}};b.append(nb);sec.append(b);
    pan.append(sec);}
  new MutationObserver(()=>{const p=document.querySelector('.chPan');if(p&&!p.querySelector('.alphaSec'))redraw();}).observe(document.body,{childList:true,subtree:true});
  window.psAlpha={list:()=>list().map((s,i)=>({index:i+1,name:s.name,coverage:coverage(s.cv)})),add,load,del,ren,inv,dup,edit,editing:()=>editing&&editing.name};
  const R=(a)=>a.name!=null?a.name:a.index!=null?(+a.index-1):a.channel;
  reg('channel.alpha.list','列出 Alpha 色版（存起來的選取範圍）','',()=>({nocommit:true,result:psAlpha.list()}));
  reg('channel.alpha.new','把目前的選取範圍存成新的 Alpha 色版','name',a=>({nocommit:true,result:add(a.name)}));
  reg('channel.alpha.load','把 Alpha 色版載入成選取範圍','name 或 index（從 1）, mode（new／add／sub／and）',a=>({nocommit:true,result:load(R(a),a.mode)}));
  reg('channel.alpha.delete','刪除 Alpha 色版','name 或 index',a=>({nocommit:true,result:del(R(a))}));
  reg('channel.alpha.rename','改 Alpha 色版名稱','name 或 index, to',a=>({nocommit:true,result:ren(R(a),a.to)}));
  reg('channel.alpha.invert','反轉 Alpha 色版（選的變不選）','name 或 index',a=>({nocommit:true,result:inv(R(a))}));
  reg('channel.alpha.duplicate','拷貝 Alpha 色版','name 或 index',a=>({nocommit:true,result:dup(R(a))}));
  reg('channel.alpha.edit','用快速遮色片編輯 Alpha 色版（按 Q 存回去）','name 或 index',a=>({nocommit:true,result:edit(R(a))}));
})();

/* ===== v316 部分鎖定：透明像素、影像像素、位置（像 Photoshop 圖層面板的四個鎖） ===== */
(function(){
  const lkSet=(l,k,v)=>{if(!l)throw new Error('先選一個圖層');if(k==='all'){l.locked=!!v;return;}const f={alpha:'lockA',pixels:'lockPx',position:'lockPos'}[k];if(!f)throw new Error('鎖定要 alpha／pixels／position／all');if(v)l[f]=true;else delete l[f];};
  /* commit 前檢查：鎖住的東西被改到就改回來（大部分工具畫的時候就擋住了，這裡是保險） */
  const _c=commit;let told=0;
  commit=function(){const prev=hist[hi];if(prev){const same=prev.doc&&prev.doc.w===S.doc.w&&prev.doc.h===S.doc.h;const msgs=new Set();
      for(const l of S.layers){if(!(l.lockA||l.lockPx||l.lockPos))continue;const o=prev.layers.find(x=>x.id===l.id);if(!o)continue;
        if(l.bmp&&o.bmp&&l.bmp!==o.bmp&&l.bmp.width===o.bmp.width&&l.bmp.height===o.bmp.height&&same){
          if(l.lockPx){l.bmp=o.bmp;msgs.add('影像像素');}
          else if(l.lockA){const c=cloneCv(o.bmp),x=c.getContext('2d');x.globalCompositeOperation='source-atop';x.drawImage(l.bmp,0,0);l.bmp=c;}}
        if(l.lockPos&&same&&(l.x!==o.x||l.y!==o.y||l.w!==o.w||l.h!==o.h||l.rot!==o.rot)){Object.assign(l,{x:o.x,y:o.y,w:o.w,h:o.h,rot:o.rot});msgs.add('位置');}}
      if(msgs.size&&Date.now()-told>1500){told=Date.now();toast('這一層的'+[...msgs].join('、')+'鎖住了，沒有改到（屬性面板「鎖定」可以解開）');}}
    return _c.apply(this,arguments);};
  /* 屬性面板：圖層段落最上面加一列 */
  const _bp=buildProps;
  buildProps=function(){const r=_bp.apply(this,arguments);const l=sel();if(!l||l.type==='group'&&!l.locked&&false)return r;if(!l)return r;const P=$('#props');if(!P||P.querySelector('.lkRow'))return r;
    const row=el('div','row lkRow');row.style.cssText='flex-wrap:wrap;gap:4px 10px';row.append(el('label','','鎖定'));
    const ck=(t,k,tip,get)=>{const lb=el('label','chk');lb.title=tip;const i=el('input');i.type='checkbox';i.checked=get();i.onchange=()=>{lkSet(l,k,i.checked);S._lbl='鎖定';commit();buildProps();};lb.append(i,document.createTextNode(' '+t));row.append(lb);};
    if(l.type==='image'){ck('透明像素','alpha','只能畫在已經有東西的地方，透明的地方畫不上去（快捷鍵 /）',()=>!!l.lockA);ck('影像像素','pixels','不能用筆刷、橡皮擦、濾鏡改這一層，可以移動',()=>!!l.lockPx);}
    ck('位置','position','不能移動、縮放、旋轉，可以畫',()=>!!l.lockPos);ck('全部','all','什麼都不能改，點畫面也選不到',()=>!!l.locked);
    P.prepend(row);return r;};
  addEventListener('keydown',e=>{if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey)return;const t=document.activeElement;if(t&&(t.tagName==='INPUT'&&t.type!=='checkbox'&&t.type!=='range'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
    const l=sel();if(!l||l.type!=='image')return;e.preventDefault();lkSet(l,'alpha',!l.lockA);S._lbl='鎖定';commit();buildProps();toast(l.lockA?'鎖定透明像素：只會畫在有東西的地方':'解開透明像素鎖定');},true);
  window.psLocks={set:lkSet};
  reg('layer.lock','圖層部分鎖定：透明像素（只畫在有東西的地方）、影像像素（不能畫）、位置（不能移動）、全部','layer, alpha, pixels, position, all（true／false）',a=>{a=a||{};const l=a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l)throw new Error('找不到圖層');
    for(const k of['alpha','pixels','position','all'])if(a[k]!=null)lkSet(l,k,!!a[k]);S._lbl='鎖定';return{layer:l.id,alpha:!!l.lockA,pixels:!!l.lockPx,position:!!l.lockPos,all:!!l.locked};});
})();
/* v322 修整、全部顯示、畫布尺寸可選位置（像 Photoshop 影像選單的「修整」「全部顯示」「版面尺寸」的錨點，做法自己寫）：
   `reframe(x,y,w,h)`＝畫布改成文件座標 (x,y) 開始的 w×h（可以比原本大或在外面），所有圖層位置、調整圖層 amask、參考線、取樣點、路徑、智慧型物件扭曲點、
   動畫每格、圖層構圖記的位置一起平移（以前「改畫布尺寸」沒動 amask，調整圖層的範圍會錯位，一起修）。 */
(function(){
  const MAXS=8192;
  function shiftPts(p,dx,dy){return p&&{...p,x:p.x-dx,y:p.y-dy,i:p.i&&{...p.i,x:p.i.x-dx,y:p.i.y-dy},o:p.o&&{...p.o,x:p.o.x-dx,y:p.o.y-dy}};}
  function shiftL(map,dx,dy){if(!map)return map;const o={};for(const[k,v]of Object.entries(map))o[k]=v&&v.x!=null?{...v,x:v.x-dx,y:v.y-dy}:v;return o;}
  function reframe(x,y,w,h){x=Math.round(x);y=Math.round(y);w=Math.round(w);h=Math.round(h);if(w<1||h<1)throw new Error('畫布太小');if(w>MAXS||h>MAXS)throw new Error('畫布最大 '+MAXS+' 像素');
    S.layers=S.layers.map(l=>{const n={...l,x:l.x-x,y:l.y-y};if(l.amask){const m=mk(w,h);m.getContext('2d').drawImage(l.amask,-x,-y);n.amask=m;}
      if(l.so&&l.so.pts)n.so={...l.so,pts:l.so.pts.map(p=>Array.isArray(p)?[p[0]-x,p[1]-y]:{...p,x:p.x-x,y:p.y-y}),box:l.so.box&&{...l.so.box,x:l.so.box.x-x,y:l.so.box.y-y}};return n;});
    const d={...S.doc,w,h};if(d.guides)d.guides=d.guides.map(g=>({...g,p:g.p-(g.o==='v'?x:y)}));if(Array.isArray(d.samplers))d.samplers=d.samplers.map(s=>({...s,x:s.x-x,y:s.y-y}));
    if(Array.isArray(d.paths))d.paths=d.paths.map(p=>({...p,pts:(p.pts||[]).map(q=>shiftPts(q,x,y))}));
    if(d.anim&&d.anim.frames)d.anim={...d.anim,frames:d.anim.frames.map(f=>({...f,L:shiftL(f.L,x,y)}))};if(Array.isArray(d.comps))d.comps=d.comps.map(c=>({...c,L:shiftL(c.L,x,y)}));
    S.doc=d;S.selA=null;S.crop=null;if(S.pen&&S.pen.pts)S.pen={...S.pen,pts:S.pen.pts.map(q=>shiftPts(q,x,y))};if(typeof dirty==='function')dirty();return{w,h,dx:-x,dy:-y};}
  function composite(noBg){const c=mk(S.doc.w,S.doc.h),ob=S.doc.bgOn;if(noBg)S.doc.bgOn=false;try{renderDoc(c,1);}finally{S.doc.bgOn=ob;}return c;}
  function trimBox(o){o=o||{};const mode=o.mode||'transparent',tol=Math.max(0,Math.min(255,o.tolerance==null?8:+o.tolerance));const c=composite(mode==='transparent');const W=c.width,H=c.height,d=c.getContext('2d').getImageData(0,0,W,H).data;
    let ref=null;if(mode!=='transparent'){const i=mode==='bottomright'?((H-1)*W+W-1)*4:0;ref=[d[i],d[i+1],d[i+2],d[i+3]];}
    const keep=mode==='transparent'?(i=>d[i+3]>tol):(i=>Math.abs(d[i]-ref[0])>tol||Math.abs(d[i+1]-ref[1])>tol||Math.abs(d[i+2]-ref[2])>tol||Math.abs(d[i+3]-ref[3])>tol);
    let x0=W,y0=H,x1=-1,y1=-1;for(let y=0;y<H;y++){let r=y*W*4,any=false;for(let x=0;x<W;x++,r+=4)if(keep(r)){any=true;if(x<x0)x0=x;if(x>x1)x1=x;}if(any){if(y<y0)y0=y;y1=y;}}
    if(x1<0)throw new Error(mode==='transparent'?'整張都是透明的，沒有東西可以留':'整張都是同一個顏色');
    const side=k=>o[k]!==false;return{x:side('left')?x0:0,y:side('top')?y0:0,x2:side('right')?x1+1:W,y2:side('bottom')?y1+1:H};}
  function trim(o){const b=trimBox(o);if(b.x===0&&b.y===0&&b.x2===S.doc.w&&b.y2===S.doc.h)return{changed:false,w:S.doc.w,h:S.doc.h};const r=reframe(b.x,b.y,b.x2-b.x,b.y2-b.y);S._lbl='修整';return{changed:true,...r};}
  function revealBox(){let x0=0,y0=0,x1=S.doc.w,y1=S.doc.h;for(const l of S.layers){if(!l.visible||l.type==='adjust'||l.type==='group'||l.qm)continue;const b=contentBox(l);x0=Math.min(x0,b.x0);y0=Math.min(y0,b.y0);x1=Math.max(x1,b.x1);y1=Math.max(y1,b.y1);}
    return{x:Math.floor(x0),y:Math.floor(y0),w:Math.ceil(x1)-Math.floor(x0),h:Math.ceil(y1)-Math.floor(y0)};}
  function revealAll(){const b=revealBox();if(b.x===0&&b.y===0&&b.w===S.doc.w&&b.h===S.doc.h)return{changed:false,w:S.doc.w,h:S.doc.h};const r=reframe(b.x,b.y,b.w,b.h);S._lbl='全部顯示';return{changed:true,...r};}
  const ANC={tl:[0,0],t:[.5,0],tr:[1,0],l:[0,.5],c:[.5,.5],r:[1,.5],bl:[0,1],b:[.5,1],br:[1,1]};
  function canvasSize(o){o=o||{};const rel=!!o.relative;let w=o.w==null||o.w===''?S.doc.w:+o.w,h=o.h==null||o.h===''?S.doc.h:+o.h;if(rel){w=S.doc.w+(o.w==null||o.w===''?0:+o.w);h=S.doc.h+(o.h==null||o.h===''?0:+o.h);}
    if(!isFinite(w)||!isFinite(h))throw new Error('寬高要是數字');const A=ANC[o.anchor||'c'];if(!A)throw new Error('anchor 要是 tl t tr l c r bl b br');
    const x=(S.doc.w-w)*A[0],y=(S.doc.h-h)*A[1];const r=reframe(x,y,w,h);if(o.color){S.doc={...S.doc,bg:hexOk(o.color,S.doc.bg),bgOn:true};}S._lbl='畫布尺寸 '+Math.round(w)+'×'+Math.round(h);return r;}
  window.psCanvasOps={reframe,trim,trimBox,revealAll,revealBox,canvasSize};
  reg('image.trim','修整：把四邊透明或同一個顏色的地方裁掉','mode（transparent 透明／topleft 左上角的顏色／bottomright 右下角的顏色）, tolerance（0-255，預設 8）, top, bottom, left, right（false＝那一邊不裁）',a=>trim(a||{}));
  reg('image.revealAll','全部顯示：畫布放大到包住所有圖層（拖到畫面外的部分也看得到）','',()=>revealAll());
  reg('canvas.size','改畫布尺寸（可選原本的東西放在哪個位置）','w, h（像素）, relative（true＝在原本上面加減）, anchor（tl t tr l c r bl b br，預設 c 中間）, color（新的地方的底色，不給＝照目前背景）',a=>canvasSize(a||{}));
  function trimUI(){rabyChoose('修整：裁掉四邊的…',[['transparent','透明的地方','去背後留下剛好包住東西的大小'],['topleft','跟左上角一樣的顏色','例如白底的產品圖，把多的白邊裁掉'],['bottomright','跟右下角一樣的顏色','']]).then(m=>{if(!m)return;try{const r=trim({mode:m});if(!r.changed){toast('四邊沒有可以裁的地方');return;}commit();buildProps();fit();toast('已修整成 '+r.w+'×'+r.h);}catch(e){toast(e.message);}});}
  function sizeUI(){const d=el('dialog','csDlg');d.style.cssText='padding:18px;border-radius:14px;min-width:300px';const st=JSON.parse(localStorage.getItem('raby_ps_csz')||'{}');let anc=st.anchor||'c';
    d.innerHTML='<h3 style="margin:0 0 10px">畫布尺寸</h3><div style="color:var(--mut);font-size:12px;margin-bottom:8px">目前 '+dimOf().join('×')+'。圖層大小不變，只改畫布（加大＝四周多出空白，變小＝裁掉）</div>'+
      '<label style="display:flex;gap:8px;align-items:center;margin:6px 0">寬 <input id="csW" type="number" style="width:90px"> 高 <input id="csH" type="number" style="width:90px"></label>'+
      '<label style="display:flex;gap:6px;align-items:center;margin:6px 0"><input id="csRel" type="checkbox">在原本的大小上加減（例如寬 200＝左右共多 200）</label><div style="margin:8px 0 4px">原本的東西放在</div><div id="csAnc" style="display:grid;grid-template-columns:repeat(3,34px);gap:4px"></div>'+
      '<div id="csInfo" style="color:var(--mut);font-size:12px;margin-top:8px"></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button id="csNo">取消</button><button id="csOk" class="pri">確定</button></div>';
    document.body.append(d);const W=d.querySelector('#csW'),H=d.querySelector('#csH'),R=d.querySelector('#csRel'),G=d.querySelector('#csAnc'),I=d.querySelector('#csInfo');R.checked=!!st.rel;
    const[DW,DH]=dimOf(),DK=outK();const setV=()=>{W.value=R.checked?0:DW;H.value=R.checked?0:DH;};setV();
    const info=()=>{const w=R.checked?DW+(+W.value||0):+W.value,h=R.checked?DH+(+H.value||0):+H.value;I.textContent='新的大小 '+w+'×'+h+(w<DW||h<DH?'（會裁掉一部分）':'');};
    const drawA=()=>{G.textContent='';Object.keys(ANC).forEach(k=>{const b=el('button','',k===anc?'●':'');b.dataset.a=k;b.style.cssText='width:34px;height:34px;padding:0';b.onclick=()=>{anc=k;drawA();};G.append(b);});};drawA();info();
    W.oninput=H.oninput=info;R.onchange=()=>{setV();info();};const close=()=>{d.close();d.remove();};d.querySelector('#csNo').onclick=close;d.addEventListener('cancel',close);
    d.querySelector('#csOk').onclick=()=>{try{const wk=v=>v===''||DK===1?v:v/DK,r=canvasSize({w:wk(W.value),h:wk(H.value),relative:R.checked,anchor:anc});if(DK>1)S.doc={...S.doc,oz:{w:Math.round(R.checked?DW+(+W.value||0):+W.value||DW),h:Math.round(R.checked?DH+(+H.value||0):+H.value||DH),sw:S.doc.w,sh:S.doc.h}};localStorage.setItem('raby_ps_csz',JSON.stringify({anchor:anc,rel:R.checked}));close();commit();buildProps();fit();toast('畫布 '+dimOf().join('×'));}catch(e){toast(e.message);}};d.showModal();}
  window.psCanvasOps.trimUI=trimUI;window.psCanvasOps.sizeUI=sizeUI;
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);if(sel())return;const P=$('#props'),h=[...P.querySelectorAll('h4')].find(x=>x.textContent==='畫布');if(!h)return;const b=el('div','btns');
    b.append(uiBtn('畫布尺寸…',sizeUI,'Ctrl+Alt+C：改畫布大小，可選原本的東西靠哪邊'),uiBtn('修整…',trimUI,'裁掉四邊透明或同色的地方'),uiBtn('全部顯示',()=>{try{const r=revealAll();if(!r.changed){toast('所有圖層都已經在畫布裡');return;}commit();buildProps();fit();toast('畫布變成 '+r.w+'×'+r.h);}catch(e){toast(e.message);}},'畫布放大到包住所有圖層'));
    const tip=P.querySelector('p');if(tip)P.insertBefore(b,tip);else P.append(b);};
  addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.altKey&&!e.shiftKey&&(e.key==='c'||e.key==='C'||e.code==='KeyC')){const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA/.test(ae.tagName))return;e.preventDefault();e.stopImmediatePropagation();sizeUI();}},true);
})();
/* v328 漸層對應升級（像影像軟體的漸層對應面板，做法自己寫）：原本只有暗／中／亮三個顏色，現在是可以自由加色標的漸層條＋現成調色＋反轉。
   資料 l.adj.p.st=[[位置0-1,'#色碼']…]（有 st 時不看 lo/mid/hi）、p.rev（反轉）、p.sm（平滑：色標之間用 smoothstep，否則直線）。運算＝亮度（.299/.587/.114）查 256 色表，透明度不動。
   攝影修圖常用法：漸層對應＋柔光／覆蓋＋強度 20-40%＝整張統一色調，所以有「淡淡調色」一鍵（柔光 35%）。 */
(function(){
  const PRE={
    sepia:['棕褐老照片',[[0,'#1e130a'],[.45,'#7a5434'],[.8,'#d9b98c'],[1,'#fbf2e1']]],
    teal:['青橙電影',[[0,'#08222b'],[.35,'#235a63'],[.65,'#d08a52'],[1,'#fff0dc']]],
    gold:['金色時刻',[[0,'#1d0f14'],[.4,'#8a3f2a'],[.75,'#f0a64b'],[1,'#fff6d6']]],
    cool:['冷調藍',[[0,'#05101f'],[.5,'#3c6390'],[1,'#e8f3ff']]],
    duo:['雙色調（藍＋粉）',[[0,'#1b1f5e'],[1,'#ff9ec4']]],
    neon:['霓虹紫粉',[[0,'#12002b'],[.4,'#7a1fa2'],[.7,'#ff4fa0'],[1,'#ffe3f1']]],
    forest:['森林綠',[[0,'#07140c'],[.5,'#4b6b3c'],[1,'#eef3d8']]],
    fade:['復古褪色',[[0,'#3a3340'],[.5,'#9b8f86'],[1,'#f2e9dc']]],
    poster:['紅黑海報',[[0,'#0d0d0d'],[.5,'#c4161c'],[1,'#fff4ef']]],
    bw:['黑白（高反差）',[[0,'#000000'],[.15,'#000000'],[.85,'#ffffff'],[1,'#ffffff']]],
    bwsoft:['黑白（柔和）',[[0,'#1a1a1a'],[1,'#f2f2f2']]],
    orig:['原本的三色',[[0,'#1b1464'],[.5,'#ff4d8d'],[1,'#fff3b0']]]};
  const hx=h=>{h=String(h||'#000').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return[n>>16&255,n>>8&255,n&255];};
  const toHex=c=>'#'+c.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
  const stopsOf=p=>(p.st&&p.st.length>=2?p.st:[[0,p.lo||'#1b1464'],[.5,p.mid||'#ff4d8d'],[1,p.hi||'#fff3b0']]).map(s=>[+s[0],s[1]]).sort((a,b)=>a[0]-b[0]);
  function lut(p){const st=stopsOf(p),T=new Uint8ClampedArray(256*3),C=st.map(s=>hx(s[1]));for(let i=0;i<256;i++){let u=i/255;if(p.rev)u=1-u;let j=0;while(j<st.length-2&&u>st[j+1][0])j++;
      const a=st[j][0],b=st[j+1][0];let f=b>a?(u-a)/(b-a):0;f=Math.max(0,Math.min(1,f));if(p.sm)f=f*f*(3-2*f);for(let c=0;c<3;c++)T[i*3+c]=C[j][c]+(C[j+1][c]-C[j][c])*f;}return T;}
  function colorAt(p,u){const T=lut({...p,rev:false});const i=Math.round(Math.max(0,Math.min(1,u))*255);return toHex([T[i*3],T[i*3+1],T[i*3+2]]);}
  const _ac=adjustCanvas;adjustCanvas=function(snap,adj){if(!adj||adj.k!=='gm'||!(adj.p.st||adj.p.rev||adj.p.sm))return _ac.apply(this,arguments);
    const W=snap.width,H=snap.height,T=lut(adj.p),g=window.rabyGpuAdj&&rabyGpuAdj.run(snap,{m:'map',lut:T,u:{w:[.299,.587,.114]}});if(g)return g;const o=mk(W,H),x=o.getContext('2d');x.drawImage(snap,0,0);if(!W||!H)return o;const im=x.getImageData(0,0,W,H),d=im.data,N=d.length;
    for(let i=0;i<N;i+=4){const v=(d[i]*.299+d[i+1]*.587+d[i+2]*.114+.5)|0;d[i]=T[v*3];d[i+1]=T[v*3+1];d[i+2]=T[v*3+2];}x.putImageData(im,0,0);return o;};
  function setSt(l,st,o,live){const p={...l.adj.p,st:st.map(s=>[+(+s[0]).toFixed(4),s[1]]).sort((a,b)=>a[0]-b[0])};if(o)Object.assign(p,o);l.adj.p=p;dirty();if(!live){S._lbl='漸層對應';commit();}}
  function editor(l){const box=el('div','gmEd');box.style.cssText='margin:4px 0 8px';const p=l.adj.p;
    const pr=el('select');pr.append(new Option('現成調色…',''));Object.entries(PRE).forEach(([k,v])=>pr.append(new Option(v[0],k)));pr.onchange=()=>{const v=PRE[pr.value];pr.blur();if(!v)return;S._lbl='漸層對應：'+v[0];setSt(l,v[1]);buildProps();};
    const W=232,Hb=22,cv=el('canvas');cv.width=W*2;cv.height=(Hb+16)*2;cv.style.cssText=`width:${W}px;height:${Hb+16}px;display:block;margin:6px 0 2px;cursor:copy;touch-action:none`;let selI=-1;
    const draw=()=>{const g=cv.getContext('2d'),T=lut({...l.adj.p,rev:false});g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,W,Hb+16);for(let x=0;x<W;x++){const i=Math.round(x/(W-1)*255);g.fillStyle=`rgb(${T[i*3]},${T[i*3+1]},${T[i*3+2]})`;g.fillRect(x,0,1,Hb);}
      g.strokeStyle='#666';g.strokeRect(.5,.5,W-1,Hb-1);stopsOf(l.adj.p).forEach((s,i)=>{const x=s[0]*(W-1);g.beginPath();g.moveTo(x,Hb+1);g.lineTo(x-6,Hb+12);g.lineTo(x+6,Hb+12);g.closePath();g.fillStyle=s[1];g.fill();g.lineWidth=i===selI?2:1;g.strokeStyle=i===selI?'#4da3ff':'#ddd';g.stroke();});};
    const at=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*(Hb+16)];};
    cv.addEventListener('pointerdown',e=>{e.preventDefault();const[X,Y]=at(e),st=stopsOf(l.adj.p);let i=st.findIndex(s=>Math.abs(s[0]*(W-1)-X)<7&&Y>Hb-4);
      if(i<0){const u=Math.max(0,Math.min(1,X/(W-1)));st.push([u,colorAt(l.adj.p,u)]);st.sort((a,b)=>a[0]-b[0]);i=st.findIndex(s=>s[0]===u);setSt(l,st,null,true);}
      selI=i;draw();let gone=false;const b0=stopsOf(l.adj.p);cv.setPointerCapture(e.pointerId);
      const mv=ev=>{const[x,y]=at(ev);gone=y>Hb+40&&b0.length>2;const u=Math.max(0,Math.min(1,x/(W-1)));const b=b0.map(q=>q.slice());b[selI][0]=u;setSt(l,gone?b.filter((_,k)=>k!==selI):b,null,true);draw();};
      const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(gone)selI=-1;S._lbl=gone?'漸層對應刪色標':'漸層對應';commit();draw();};
      cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);});
    cv.addEventListener('dblclick',e=>{const[X]=at(e),st=stopsOf(l.adj.p),i=st.findIndex(s=>Math.abs(s[0]*(W-1)-X)<8);if(i<0)return;const inp=document.createElement('input');inp.type='color';inp.value=st[i][1];inp.style.cssText='position:fixed;left:-99px;top:0';document.body.append(inp);
      inp.addEventListener('input',()=>{const b=stopsOf(l.adj.p);b[i]=[b[i][0],inp.value];setSt(l,b,null,true);draw();});inp.addEventListener('change',()=>{S._lbl='漸層對應';commit();inp.remove();draw();});inp.click();});
    cv.addEventListener('contextmenu',e=>{e.preventDefault();const[X]=at(e),st=stopsOf(l.adj.p),i=st.findIndex(s=>Math.abs(s[0]*(W-1)-X)<8);if(i>=0&&st.length>2){st.splice(i,1);setSt(l,st);selI=-1;draw();}});
    const tip=el('p','','點色條下面加色標、拖色標移動、往下拖出去或右鍵刪掉、點兩下改顏色。左邊＝照片暗的地方，右邊＝亮的地方。');tip.style.cssText='color:var(--mut);font-size:11px;margin:2px 0 6px';
    const rv=uiCheck(l,()=>!!l.adj.p.rev,v=>{l.adj.p={...l.adj.p,rev:v,st:stopsOf(l.adj.p)};},'反轉（暗↔亮對調）'),sm=uiCheck(l,()=>!!l.adj.p.sm,v=>{l.adj.p={...l.adj.p,sm:v,st:stopsOf(l.adj.p)};},'平滑過渡');
    const soft=uiBtn('淡淡調色（柔光 35%）',()=>{l.blend='soft-light';l.opacity=.35;if(!l.adj.p.st)l.adj.p={...l.adj.p,st:stopsOf(l.adj.p)};S._lbl='漸層對應：淡淡調色';commit();buildProps();},'攝影師常用：漸層對應改成柔光、強度降低，只留下色調');
    box.append(uiRow('現成',pr),cv,tip,uiRow('',rv),uiRow('',sm),soft);requestAnimationFrame(draw);draw();return box;}
  const _as=adjSection;adjSection=function(P,l){const n0=P.children.length;const r=_as.apply(this,arguments);if(l.adj.k!=='gm')return r;const added=[...P.children].slice(n0),NM=['暗部顏色','中間顏色','亮部顏色'];
    for(const e of added){const lb=e.querySelector&&e.querySelector(':scope>label');if(e.classList&&e.classList.contains('row')&&lb&&NM.includes(lb.textContent))e.style.display='none';}
    const tip=added.find(e=>e.tagName==='P');const ed=editor(l);if(tip)tip.after(ed);else P.append(ed);return r;};
  window.psGradMap={PRE,lut,stopsOf};
  reg('adjustLayer.gradientMap','設定漸層對應調整圖層（色標、現成調色、反轉）；沒選漸層對應時會新加一個','layer（調整圖層 id，不給＝目前選的；不是漸層對應就新加）, preset（sepia 棕褐、teal 青橙電影、gold 金色時刻、cool 冷調藍、duo 雙色調、neon 霓虹紫粉、forest 森林綠、fade 復古褪色、poster 紅黑海報、bw 黑白高反差、bwsoft 黑白柔和、orig 原本三色，或中文名）, stops（[[位置0-1,"#色碼"]…]）, reverse, smooth, soft（true＝柔光 35%）, opacity（0-100）',a=>{
    let l=a.layer!=null?S.layers.find(x=>x.id===+a.layer):sel();if(!l||l.type!=='adjust'||l.adj.k!=='gm'){if(a.layer!=null&&l)throw new Error('這一層不是漸層對應');runCmd('adjustLayer.add',{kind:'gm'});l=sel();}
    let st=null,nm='';if(a.preset){const k=PRE[a.preset]?a.preset:Object.keys(PRE).find(k=>PRE[k][0]===a.preset||PRE[k][0].includes(a.preset));if(!k)throw new Error('沒有這個現成調色：'+Object.values(PRE).map(v=>v[0]).join('、'));st=PRE[k][1];nm=PRE[k][0];}
    if(a.stops){if(!Array.isArray(a.stops)||a.stops.length<2)throw new Error('stops 至少要 2 個 [位置,色碼]');st=a.stops.map(s=>[Math.max(0,Math.min(1,+s[0])),String(s[1])]);}
    const o={};if(a.reverse!=null)o.rev=!!a.reverse;if(a.smooth!=null)o.sm=!!a.smooth;setSt(l,st||stopsOf(l.adj.p),o,true);
    if(a.soft){l.blend='soft-light';l.opacity=.35;}if(a.opacity!=null)l.opacity=Math.max(0,Math.min(100,+a.opacity))/100;S._lbl='漸層對應'+(nm?'：'+nm:'');commit();buildProps();
    return{nocommit:true,result:{layer:l.id,stops:stopsOf(l.adj.p),reverse:!!l.adj.p.rev,blend:l.blend,opacity:l.opacity}};});
})();
/* v334 影像尺寸對話框（像 Photoshop 的影像尺寸：單位、解析度、重新取樣）：
   文件多 `S.doc.ppi`（解析度，預設 72，跟著存檔、復原；匯出 PDF 沒給 ppi 時用它，所以「印出來多大」照這裡）。
   單位 px／%／cm／mm／in，寬高永遠等比例（圖層是照比例縮放的）。「重新取樣」勾起來＝像素數變（scaleDoc）；不勾＝像素不變，只改解析度（印出來的大小跟著變）。
   現成：長邊 1080／2048／3840、一半、兩倍、A4 印刷 300ppi（長邊 297mm）、A3。顯示新的像素、印出尺寸、大約記憶體。
   圖片圖層本身的像素一直留著原本的（縮小再放大不會變糊，跟 Photoshop 不一樣，比較好）；放大超過原圖時只是拉大，不會長出細節（照實講）。 */
(function(){
  const U={px:'像素',pct:'百分比',cm:'公分',mm:'公釐',in:'英吋'};
  const ppiOf=()=>outK()>1?S.doc.outPpi:S.doc.ppi||72;
  function toPx(v,u,base,ppi){v=+v;if(!(v>0))return NaN;return u==='px'?v:u==='pct'?base*v/100:u==='in'?v*ppi:u==='cm'?v/2.54*ppi:v/25.4*ppi;}
  function fromPx(px,u,base,ppi){return u==='px'?Math.round(px):u==='pct'?+(px/base*100).toFixed(2):u==='in'?+(px/ppi).toFixed(3):u==='cm'?+(px/ppi*2.54).toFixed(2):+(px/ppi*25.4).toFixed(1);}
  function apply(a){a=a||{};const K0=outK(),[W,H]=dimOf(),ppi0=ppiOf();const setP=(o,wk)=>{if(wk<.995){S.doc.outPpi=o;S.doc.ppi=o*wk;}else{S.doc.ppi=o;delete S.doc.outPpi;}};let ppi=a.ppi!=null?+a.ppi:ppi0;if(!(ppi>=1&&ppi<=2400))throw new Error('解析度要在 1-2400 之間');
    const re=a.resample!==false;let k=1;
    if(a.long)k=+a.long/Math.max(W,H);else if(a.short)k=+a.short/Math.min(W,H);else if(a.percent)k=+a.percent/100;
    else if(a.width!=null){const u=a.unit||'px';k=toPx(a.width,u,W,ppi)/W;}else if(a.height!=null){const u=a.unit||'px';k=toPx(a.height,u,H,ppi)/H;}
    if(!(k>0)||!isFinite(k))throw new Error('寬高不對');
    if(!re){/* 不重新取樣：像素不變，給的是印出大小時反算解析度 */if(a.width!=null&&a.unit&&!/px|pct/.test(a.unit)){ppi=W/(toPx(a.width,a.unit,W,1));}else if(a.height!=null&&a.unit&&!/px|pct/.test(a.unit)){ppi=H/(toPx(a.height,a.unit,H,1));}
      ppi=Math.round(ppi*100)/100;if(ppi===ppi0)return{w:W,h:H,ppi,changed:false};if(K0>1)setP(ppi,1/K0);else S.doc.ppi=ppi;S._lbl='解析度 '+ppi+' ppi';commit();buildProps();return{w:W,h:H,ppi,cm:[+(W/ppi*2.54).toFixed(2),+(H/ppi*2.54).toFixed(2)],changed:true};}
    const nw=Math.max(1,Math.round(W*k)),nh=Math.max(1,Math.round(H*k));if(Math.max(nw,nh)>40000)throw new Error('最大 40000 像素（現在會變成 '+nw+'×'+nh+'）');
    if(nw===W&&nh===H&&ppi===ppi0)return{w:W,h:H,ppi,changed:false};
    const wk=workOf(nw,nh);if(nw!==W||nh!==H){const tw=Math.round(nw*wk);if(tw!==S.doc.w)scaleDoc(tw/S.doc.w);}if(nw!==W||nh!==H||K0===1)setP(ppi,Math.max(nw,nh)>BIGL?S.doc.w/nw:1);else setP(ppi,1/K0);if(outK()>1)S.doc.oz={w:nw,h:nh,sw:S.doc.w,sh:S.doc.h};else delete S.doc.oz;S._lbl='影像尺寸 '+nw+'×'+nh;commit();buildProps();if(typeof fit==='function')fit();
    const up=k>1.01&&S.layers.some(l=>l.type==='image'&&l.bmp&&l.bmp.width<l.w*1.01);
    return{w:nw,h:nh,ppi,cm:[+(nw/ppi*2.54).toFixed(2),+(nh/ppi*2.54).toFixed(2)],changed:true,upscaled:up};}
  function dlg(){let d=document.querySelector('dialog.isDlg');if(d)d.remove();d=el('dialog','isDlg');d.style.cssText='min-width:400px';
    const[W,H]=dimOf();let st={w:W,h:H,ppi:ppiOf(),u:'px',re:true};
    const h3=el('h3','','影像尺寸');const info=el('div','hint');info.id='isInfo';info.style.cssText='margin:4px 0 10px;line-height:1.6';
    const row=(lab,...k)=>{const r=el('div');r.style.cssText='display:flex;gap:8px;align-items:center;margin:6px 0';const l=el('span','',lab);l.style.cssText='width:70px';r.append(l,...k);return r;};
    const iw=el('input');iw.type='number';iw.id='isW';iw.step='any';const ih=el('input');ih.type='number';ih.id='isH';ih.step='any';[iw,ih].forEach(i=>i.style.width='110px');
    const us=el('select');us.id='isUnit';Object.entries(U).forEach(([k,v])=>us.append(new Option(v,k)));const ip=el('input');ip.type='number';ip.id='isPpi';ip.style.width='110px';ip.step='any';
    const rc=el('input');rc.type='checkbox';rc.id='isRe';rc.checked=true;const rl=el('label');rl.style.cssText='display:flex;gap:6px;align-items:center';rl.append(rc,document.createTextNode('重新取樣（像素數會變；不勾＝只改印出來的大小）'));
    const pre=el('select');pre.id='isPre';[['','現成尺寸…'],['l1080','長邊 1080（社群）'],['l2048','長邊 2048（網頁、作品集）'],['l3840','長邊 3840（4K）'],['p50','一半'],['p200','兩倍'],['a4','A4 印刷 300ppi'],['a3','A3 印刷 300ppi'],['r300','只改成 300ppi（像素不變）']].forEach(([v,t])=>pre.append(new Option(t,v)));
    const show=()=>{const u=st.u;iw.value=fromPx(st.w,u,W,st.ppi);ih.value=fromPx(st.h,u,H,st.ppi);ip.value=st.ppi;const mb=(st.w*st.h*4/1048576).toFixed(1);
      info.innerHTML='';const t=`現在 ${W}×${H} 像素、${ppiOf()} ppi → 變成 <b>${st.w}×${st.h}</b> 像素、${st.ppi} ppi<br>印出來約 ${(st.w/st.ppi*2.54).toFixed(1)} × ${(st.h/st.ppi*2.54).toFixed(1)} 公分（每層約 ${mb} MB）`+(st.w>W*1.01?'<br><span style="color:#f5b041">放大：只是拉大，不會長出原本沒有的細節</span>':'')+(Math.max(st.w,st.h)>40000?'<br><span style="color:#f55">超過 40000 像素</span>':'');info.innerHTML=t;};
    const setW=px=>{if(!(px>0))return;st.w=Math.round(px);st.h=Math.round(px*H/W);};const setH=px=>{if(!(px>0))return;st.h=Math.round(px);st.w=Math.round(px*W/H);};
    iw.oninput=()=>{const px=toPx(iw.value,st.u,W,st.ppi);if(st.re)setW(px);else if(!/px|pct/.test(st.u)){st.ppi=+(W/toPx(iw.value,st.u,W,1)).toFixed(2);}show();iw.focus();};
    ih.oninput=()=>{const px=toPx(ih.value,st.u,H,st.ppi);if(st.re)setH(px);else if(!/px|pct/.test(st.u)){st.ppi=+(H/toPx(ih.value,st.u,H,1)).toFixed(2);}show();ih.focus();};
    us.onchange=()=>{st.u=us.value;show();};
    ip.oninput=()=>{const v=+ip.value;if(!(v>0))return;if(st.re&&!/px|pct/.test(st.u)){/* 印出大小不變，像素跟著變 */const pw=st.w/st.ppi;st.ppi=v;setW(pw*v);}else st.ppi=v;show();ip.focus();};
    rc.onchange=()=>{st.re=rc.checked;if(!st.re){st.w=W;st.h=H;}iw.disabled=ih.disabled=false;show();};
    pre.onchange=()=>{const v=pre.value;pre.value='';if(!v)return;if(v[0]==='l'){st.re=rc.checked=true;const L=+v.slice(1),k=L/Math.max(W,H);st.w=Math.round(W*k);st.h=Math.round(H*k);}
      else if(v[0]==='p'){st.re=rc.checked=true;const k=+v.slice(1)/100;st.w=Math.round(W*k);st.h=Math.round(H*k);}
      else if(v==='r300'){st.re=rc.checked=false;st.w=W;st.h=H;st.ppi=300;}
      else{st.re=rc.checked=true;st.ppi=300;const L=(v==='a4'?297:420)/25.4*300,k=L/Math.max(W,H);st.w=Math.round(W*k);st.h=Math.round(H*k);}show();};
    const ok=el('button','pri','套用');ok.id='isOk';const ca=el('button','','取消');ca.onclick=()=>d.close();
    ok.onclick=()=>{try{const r=st.re?apply({width:st.w,unit:'px',ppi:st.ppi}):apply({resample:false,ppi:st.ppi});d.close();toast(r.changed?`影像尺寸：${r.w}×${r.h} 像素、${r.ppi} ppi（印出約 ${r.cm?r.cm.join(' × '):''} 公分）`+(r.upscaled?'。放大只是拉大，不會長出細節':''):'沒有改變');}catch(e){toast(e.message);}};
    const bt=el('div','btns');bt.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:10px';bt.append(ca,ok);
    d.append(h3,info,row('現成',pre),row('寬',iw,us),row('高',ih,el('span','hint','（等比例）')),row('解析度',ip,el('span','','ppi')),rl,bt);document.body.append(d);d.addEventListener('close',()=>setTimeout(()=>d.remove(),0));show();d.showModal();iw.select();}
  const _on=openNew;openNew=function(keep){if(keep==='scale')return dlg();return _on.apply(this,arguments);};
  const _ep=exportPdf;exportPdf=function(o){o={...(o||{})};if(o.ppi==null&&S.doc.ppi)o.ppi=S.doc.ppi;return _ep.call(this,o);};
  reg('image.size','影像尺寸：改像素或解析度（像 Photoshop 的影像尺寸）','width 或 height（配 unit px／pct／cm／mm／in）、long、short、percent, ppi, resample（false＝像素不變只改解析度）',a=>({nocommit:true,result:apply(a||{})}));
  window.psImageSize={apply,dlg,toPx};
})();

/* ---------- v340 風格化濾鏡：彩色網點、油畫、浮雕、曝光過度 ---------- */
/* 都是智慧型濾鏡（FILTERS「風格化」組），可改可關。
   halftone 網點：size＝網點格子大小（畫布像素，照 res 換算），mode color＝四色網點（青洋紅黃黑各自角度 15／75／0／45 度，每格照那一色的油墨量畫圓，色彩增值疊在白紙上）、
   mono＝黑白網點（角度 ang）、dot＝原色網點（每格用那裡的平均顏色畫圓，背景 bg 白或黑）；取樣用縮成「一格一點」的小圖。
   oil 油畫：Kuwahara 四塊取變異最小那塊的平均（積分圖，O(N)），r 筆觸大小，超過 600 萬像素先縮小算再放大；shine＝照亮度梯度加一點筆觸光澤。
   emboss 浮雕：沿角度取 h 像素外的亮度差，amt 強度；keep＝保留顏色（差值加在原圖上），否則灰底。solarize 曝光過度：亮度超過門檻的反相（th）。 */
(function(){
  FILTERS.halftone={n:'彩色網點（印刷網點感）',g:'風格化',p:[['mode','種類','sel','color',[['color','四色網點（青洋紅黃黑）'],['mono','黑白網點'],['dot','原色圓點']]],['size','網點大小（像素）',3,80,10],['ang','角度（黑白／原色）',0,90,45],['bg','原色圓點的底色','sel','white',[['white','白色'],['black','黑色']]]]};
  FILTERS.oil={n:'油畫',g:'風格化',p:[['r','筆觸大小（像素）',1,30,5],['shine','筆觸光澤',0,100,30]]};
  FILTERS.emboss={n:'浮雕',g:'風格化',p:[['ang','光線角度',0,360,135],['h','高度（像素）',1,20,3],['amt','強度',10,500,100],['keep','保留顏色','chk',false]]};
  FILTERS.solarize={n:'曝光過度（亮的反過來）',g:'風格化',p:[['th','從多亮開始反過來',0,255,128]]};
  function halftone(src,p,res){const W=src.width,H=src.height,s=Math.max(2,(p.size||10)*res),mode=p.mode||'color';
    const out=mk(W,H),x=out.getContext('2d');const sm=mk(Math.max(1,Math.ceil(W/s*2)),Math.max(1,Math.ceil(H/s*2))),sx=sm.getContext('2d',{willReadFrequently:true});sx.imageSmoothingQuality='high';sx.drawImage(src,0,0,sm.width,sm.height);const D=sx.getImageData(0,0,sm.width,sm.height).data,kx=sm.width/W,ky=sm.height/H;
    const at=(px,py)=>{const ix=Math.max(0,Math.min(sm.width-1,Math.floor(px*kx))),iy=Math.max(0,Math.min(sm.height-1,Math.floor(py*ky))),o=(iy*sm.width+ix)*4,a=D[o+3]/255;return[D[o]*a+255*(1-a),D[o+1]*a+255*(1-a),D[o+2]*a+255*(1-a)];},cmyk=q=>{const r=q[0]/255,g=q[1]/255,b=q[2]/255,k=1-Math.max(r,g,b);if(k>=.999)return[0,0,0,1];return[(1-r-k)/(1-k),(1-g-k)/(1-k),(1-b-k)/(1-k),k];};
    /* 顯示卡版＝shared/gpuadj.js 的 halftone，下面是一般算法，兩邊的圓心、大小、邊緣都一樣 */
    const G=mode==='dot'?[[p.ang||0]]:mode==='mono'?[[p.ang==null?45:p.ang,q=>1-(.299*q[0]+.587*q[1]+.114*q[2])/255,[0,0,0]]]:[[15,q=>cmyk(q)[0],[0,174,239]],[75,q=>cmyk(q)[1],[236,0,140]],[0,q=>cmyk(q)[2],[255,242,0]],[45,q=>cmyk(q)[3]*.9,[35,31,32]]],black=p.bg==='black';
    const g=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'halftone',tex:[sm],u:{s,md:mode==='dot'?2:mode==='mono'?1:0,blk:black?1:0,cs:[0,1,2,3].flatMap(i=>{const t=(G[i]||G[0])[0]*Math.PI/180;return[Math.cos(t),Math.sin(t),0];})}});if(g)return g;
    const cells=(deg,fn)=>{const t=deg*Math.PI/180,c=Math.cos(t),si=Math.sin(t),R=Math.hypot(W,H)/2+s,cx=W/2,cy=H/2;for(let j=0,m=Math.floor(2*R/s);j<=m;j++)for(let i=0;i<=m;i++){const v=j*s-R,u=i*s-R,px=cx+u*c-v*si,py=cy+u*si+v*c;if(px<-s||py<-s||px>W+s||py>H+s)continue;fn(px,py,at(px,py));}};
    /* 一顆圓：每點蓋住多少（邊緣一像素漸層） */const disc=(px,py,r,put)=>{const e=r+.5,n=Math.max(0,r-.5),n2=n*n;for(let y=Math.max(0,Math.ceil(py-e-.5)),y1=Math.min(H-1,Math.floor(py+e-.5));y<=y1;y++){const dy=y+.5-py,h=Math.sqrt(Math.max(0,e*e-dy*dy));for(let q=Math.max(0,Math.ceil(px-h-.5)),x1=Math.min(W-1,Math.floor(px+h-.5));q<=x1;q++){const dx=q+.5-px,d2=dx*dx+dy*dy,k=d2<=n2?1:Math.min(1,e-Math.sqrt(d2));if(k>0)put(y*W+q,k);}}};
    const id=src.getContext('2d').getImageData(0,0,W,H),B=id.data,N=W*H;
    if(mode==='dot'){const bg=black?0:255;for(let i=0;i<N;i++)B[i*4]=B[i*4+1]=B[i*4+2]=bg;
      cells(G[0][0],(px,py,q)=>{const L=(.299*q[0]+.587*q[1]+.114*q[2])/255,k=black?L:1-L*.85,r=Math.max(.3,s*.5*Math.sqrt(Math.max(.05,k))*1.1),a=q[0]|0,b=q[1]|0,c=q[2]|0;disc(px,py,r,(i,k)=>{i*=4;B[i]+=(a-B[i])*k;B[i+1]+=(b-B[i+1])*k;B[i+2]+=(c-B[i+2])*k;});});}
    else{for(let i=0;i<N;i++)B[i*4]=B[i*4+1]=B[i*4+2]=255;const C=new Uint8Array(N);
      for(const[deg,val,col]of G){C.fill(0);cells(deg,(px,py,q)=>{const k=val(q);if(k<=.01)return;disc(px,py,Math.min(s*.75,s*Math.sqrt(k/Math.PI)*1.05),(i,k)=>{const v=k*255;if(v>C[i])C[i]=v;});});
        const T=col.map(c=>Float32Array.from({length:256},(_,i)=>1-(1-c/255)*i/255));for(let i=0,j=0;i<N;i++,j+=4){const v=C[i];if(v){B[j]*=T[0][v];B[j+1]*=T[1][v];B[j+2]*=T[2][v];}}}}
    x.putImageData(id,0,0);return out;}
  function oil(src,p,res){let W=src.width,H=src.height,r=Math.max(1,Math.round((p.r||5)*res));const big=W*H>6e6,k=big?Math.sqrt(6e6/(W*H)):1;let s=src;
    if(big){s=mk(W*k,H*k);s.getContext('2d').drawImage(src,0,0,s.width,s.height);r=Math.max(1,Math.round(r*k));}
    const w=s.width,h=s.height,A=s.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,W1=w+1;
    const I=[0,1,2,3].map(()=>new Float64Array(W1*(h+1)));for(let y=0;y<h;y++){let a=0,b=0,c=0,d=0;for(let x=0;x<w;x++){const o=(y*w+x)*4,L=.299*A[o]+.587*A[o+1]+.114*A[o+2];a+=A[o];b+=A[o+1];c+=A[o+2];d+=L*L;const j=(y+1)*W1+x+1,j0=y*W1+x+1;I[0][j]=I[0][j0]+a;I[1][j]=I[1][j0]+b;I[2][j]=I[2][j0]+c;I[3][j]=I[3][j0]+d;}}
    const sum=(T,x0,y0,x1,y1)=>T[y1*W1+x1]-T[y0*W1+x1]-T[y1*W1+x0]+T[y0*W1+x0];
    const o2=mk(w,h),oc=o2.getContext('2d'),B=oc.createImageData(w,h),Bd=B.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let best=1e18,br=0,bg=0,bb=0;
      for(const [qx,qy] of [[-1,-1],[1,-1],[-1,1],[1,1]]){const x0=Math.max(0,qx<0?x-r:x),x1=Math.min(w,qx<0?x+1:x+r+1),y0=Math.max(0,qy<0?y-r:y),y1=Math.min(h,qy<0?y+1:y+r+1),n=(x1-x0)*(y1-y0);
        const R0=sum(I[0],x0,y0,x1,y1)/n,G0=sum(I[1],x0,y0,x1,y1)/n,B0=sum(I[2],x0,y0,x1,y1)/n,L=.299*R0+.587*G0+.114*B0,v=sum(I[3],x0,y0,x1,y1)/n-L*L;if(v<best){best=v;br=R0;bg=G0;bb=B0;}}
      const o=(y*w+x)*4;Bd[o]=br;Bd[o+1]=bg;Bd[o+2]=bb;Bd[o+3]=A[o+3];}
    const sh=(p.shine==null?30:p.shine)/100;if(sh>0){const Lm=new Float32Array(w*h);for(let i=0;i<w*h;i++)Lm[i]=.299*Bd[i*4]+.587*Bd[i*4+1]+.114*Bd[i*4+2];
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,g=(Lm[i-w-1]-Lm[i+w+1])*.5,o=i*4,d=Math.max(-40,Math.min(40,g*sh*.8));Bd[o]+=d;Bd[o+1]+=d;Bd[o+2]+=d;}}
    oc.putImageData(B,0,0);if(!big)return o2;const out=mk(W,H),ox=out.getContext('2d');ox.imageSmoothingQuality='high';ox.drawImage(o2,0,0,W,H);return out;}
  function emboss(src,p,res){const a=(p.ang==null?135:p.ang)*Math.PI/180,hh=Math.max(.5,(p.h||3)*res),dx=Math.round(Math.cos(a)*hh),dy=Math.round(-Math.sin(a)*hh),amt=(p.amt||100)/100,keep=!!p.keep,g=window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'emboss',u:{d:[dx,dy,0],amt,kp:keep?1:0}});if(g)return g;
    return pix(src,(A,B,W,H)=>{const L=i=>.299*A[i]+.587*A[i+1]+.114*A[i+2];for(let y=0;y<H;y++)for(let x=0;x<W;x++){const o=(y*W+x)*4,x1=Math.max(0,Math.min(W-1,x+dx)),y1=Math.max(0,Math.min(H-1,y+dy)),x2=Math.max(0,Math.min(W-1,x-dx)),y2=Math.max(0,Math.min(H-1,y-dy));
      const d=(L((y1*W+x1)*4)-L((y2*W+x2)*4))*amt*.5;if(keep){B[o]=A[o]+d;B[o+1]=A[o+1]+d;B[o+2]=A[o+2]+d;}else{B[o]=B[o+1]=B[o+2]=128+d;}B[o+3]=A[o+3];}});}
  function solarize(src,p){const th=p.th==null?128:p.th;return window.rabyGpuAdj&&rabyGpuAdj.run(src,{m:'sola',u:{th}})||pix(src,(A,B)=>{for(let i=0;i<A.length;i+=4){const L=.299*A[i]+.587*A[i+1]+.114*A[i+2];const inv=L>th;for(let c=0;c<3;c++)B[i+c]=inv?255-A[i+c]:A[i+c];B[i+3]=A[i+3];}});}
  const _rf=runFilter;runFilter=function(src,k,p,res){res=res||1;if(k==='halftone')return halftone(src,p,res);if(k==='oil')return oil(src,p,res);if(k==='emboss')return emboss(src,p,res);if(k==='solarize')return solarize(src,p);return _rf.apply(this,arguments);};
  window.psStylize={halftone,oil,emboss,solarize};
})();
/* ---------- v346 背景橡皮擦＋去除邊緣色 ----------
   背景橡皮擦（工具 bger，Shift+E 在橡皮擦／背景橡皮擦之間切換）：刷過的地方，只擦掉跟「取樣顏色」相近的像素。
   取樣 cont＝一直取筆刷中心底下的顏色、once＝只取按下那一點、swatch＝用第二色（背景色）；限制 adj＝只擦跟中心相連的、any＝筆刷裡全部相近的；
   容差 BG.tol（0-100％）；保護前景色（跟前景色很像的不擦）。一筆之內透明度＝min(目前, 原本×(1−權重))，不會越刷越多；照選取範圍；鎖透明像素時不擦。
   去除邊緣色（去光暈）：defringe＝離透明處 width 像素以內的邊緣像素，顏色換成往裡面的實心顏色；white／black＝把白底、黑底混進來的顏色算回去。 */
(function(){
  const BG=Object.assign({samp:'cont',lim:'adj',tol:40,prot:false},JSON.parse(localStorage.getItem('raby_ps_bger')||'{}'));
  const save=()=>localStorage.setItem('raby_ps_bger',JSON.stringify(BG));
  const hexRgb3=h=>{const n=parseInt(String(h||'#000').slice(1),16);return[n>>16&255,n>>8&255,n&255];};
  /* 核心：在圖層 l 上照 bmp 座標的點擦一筆 */
  function begin(l,o){const w=l.bmp.width,h=l.bmp.height,cv=cloneCv(l.bmp),c=cv.getContext('2d',{willReadFrequently:true}),id=c.getImageData(0,0,w,h);
    let sm=null;if(S.selA){sm=selSoftIn(l).getContext('2d').getImageData(0,0,w,h).data;}
    l.bmp=cv;const k=w/l.w;return{l,cv,c,id,orig:new Uint8ClampedArray(id.data),w,h,sm,o,r:Math.max(1,(o.size||S.brush.size)*k/2),hard:o.hard==null?S.brush.hard:o.hard,samp:null,last:null,n:0,
      fg:o.protect?hexRgb3(o.fg||S.brush.color):null};}
  function sampleAt(st,x,y){const{orig,w,h}=st;let r=0,g=0,b=0,n=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=Math.round(x)+i,Y=Math.round(y)+j;if(X<0||Y<0||X>=w||Y>=h)continue;const p=(Y*w+X)*4;if(orig[p+3]<16)continue;r+=orig[p];g+=orig[p+1];b+=orig[p+2];n++;}return n?[r/n,g/n,b/n]:null;}
  function dab(st,x,y){const{w,h,id,orig,sm,r}=st,d=id.data,o=st.o;
    if(o.sampling==='swatch'){if(!st.samp)st.samp=hexRgb3(o.color||S.brush.color2);}
    else if(o.sampling==='once'){if(!st.samp)st.samp=sampleAt(st,x,y);}
    else{const s=sampleAt(st,x,y);if(s)st.samp=s;}
    if(!st.samp)return null;const[sr,sg,sb]=st.samp,T=Math.max(1,(o.tolerance==null?BG.tol:o.tolerance)*2.55),T0=T*.7,inner=r*Math.min(.98,Math.max(.05,st.hard));
    const x0=Math.max(0,Math.floor(x-r)),y0=Math.max(0,Math.floor(y-r)),x1=Math.min(w,Math.ceil(x+r+1)),y1=Math.min(h,Math.ceil(y+r+1));if(x1<=x0||y1<=y0)return null;
    const bw=x1-x0,bh=y1-y0,W=new Float32Array(bw*bh),fg=st.fg;
    for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const dd=Math.hypot(i+.5-x,j+.5-y);if(dd>r)continue;const p=(j*w+i)*4;if(orig[p+3]===0)continue;
      const dr=orig[p]-sr,dg=orig[p+1]-sg,db=orig[p+2]-sb,cd=Math.sqrt((dr*dr+dg*dg+db*db)/3);if(cd>=T)continue;
      if(fg){const fr=orig[p]-fg[0],fgg=orig[p+1]-fg[1],fb=orig[p+2]-fg[2];if(Math.sqrt((fr*fr+fgg*fgg+fb*fb)/3)<Math.max(12,T*.5))continue;}
      const cw=cd<=T0?1:1-(cd-T0)/(T-T0),fw=dd<=inner?1:Math.max(0,1-(dd-inner)/Math.max(.5,r-inner));W[(j-y0)*bw+i-x0]=cw*fw;}
    if((o.limits||BG.lim)==='adj'){const cx=Math.min(bw-1,Math.max(0,Math.floor(x)-x0)),cy=Math.min(bh-1,Math.max(0,Math.floor(y)-y0)),keep=new Uint8Array(bw*bh),q=[];
      /* 從中心附近最近一個有權重的點開始長 */let s0=-1;if(W[cy*bw+cx]>0)s0=cy*bw+cx;else{let best=1e9;for(let j=Math.max(0,cy-2);j<=Math.min(bh-1,cy+2);j++)for(let i=Math.max(0,cx-2);i<=Math.min(bw-1,cx+2);i++)if(W[j*bw+i]>0){const e=(i-cx)**2+(j-cy)**2;if(e<best){best=e;s0=j*bw+i;}}}
      if(s0<0)return null;keep[s0]=1;q.push(s0);while(q.length){const p=q.pop(),px=p%bw,py=(p-px)/bw;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=px+dx,ny=py+dy;if(nx<0||ny<0||nx>=bw||ny>=bh)continue;const nn=ny*bw+nx;if(!keep[nn]&&W[nn]>0){keep[nn]=1;q.push(nn);}}}
      for(let i=0;i<W.length;i++)if(!keep[i])W[i]=0;}
    let cnt=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){let k=W[(j-y0)*bw+i-x0];if(!(k>0))continue;const p=j*w+i;if(sm)k*=sm[p*4+3]/255;if(k<=0)continue;const na=Math.round(orig[p*4+3]*(1-k));if(na<d[p*4+3]){d[p*4+3]=na;cnt++;}}
    st.n+=cnt;return[x0,y0,x1,y1];}
  function stroke(st,pts){let box=null;const step=Math.max(1,st.r*.25);
    for(const q of pts){if(!st.last){const b=dab(st,q.x,q.y);if(b)box=b;st.last=q;continue;}const L=Math.hypot(q.x-st.last.x,q.y-st.last.y),n=Math.max(1,Math.ceil(L/step));
      for(let i=1;i<=n;i++){const t=i/n,b=dab(st,st.last.x+(q.x-st.last.x)*t,st.last.y+(q.y-st.last.y)*t);if(b)box=box?[Math.min(box[0],b[0]),Math.min(box[1],b[1]),Math.max(box[2],b[2]),Math.max(box[3],b[3])]:b;}st.last=q;}
    if(box){st.c.putImageData(st.id,0,0,box[0],box[1],box[2]-box[0],box[3]-box[1]);try{markBox(st.cv,st.base||st.cv,box[0],box[1],box[2],box[3]);}catch(e){}layerDirty(st.l,box[0],box[1],box[2],box[3]);}return box;}
  function check(l){if(!l)throw new Error('請先選一個圖片圖層');if(l.type!=='image')throw new Error('背景橡皮擦只能用在圖片圖層（文字、形狀請先點陣化）');if(l.locked||l.lockPx)throw new Error('這一層鎖住了');if(l.lockA)throw new Error('這一層鎖了透明像素，擦不掉（屬性面板「鎖定」可以解開）');}
  /* 滑鼠 */let cur=null,live=null;
  view.addEventListener('pointerdown',e=>{if(S.tool!=='bger'||e.button||(typeof spaceDown!=='undefined'&&spaceDown)||e.ctrlKey||e.metaKey)return;e.preventDefault();e.stopImmediatePropagation();
    const l=sel();try{check(l);}catch(er){toast(er.message);return;}
    live=begin(l,{sampling:BG.samp,limits:BG.lim,tolerance:BG.tol,protect:BG.prot});view.setPointerCapture(e.pointerId);stroke(live,[docToBmp(l,toDoc(e))]);
    const mv=ev=>{cur=toDoc(ev);if(live)stroke(live,[docToBmp(l,cur)]);};
    const up=()=>{view.removeEventListener('pointermove',mv);view.removeEventListener('pointerup',up);const st=live;live=null;if(st&&st.n){S._lbl='背景橡皮擦';commit();}else if(st){toast('沒有擦到：筆刷中心要放在想擦掉的顏色上（或把容差調大）');}};
    view.addEventListener('pointermove',mv);view.addEventListener('pointerup',up);},true);
  view.addEventListener('pointermove',e=>{if(S.tool==='bger'){cur=toDoc(e);dirtyView=true;}});view.addEventListener('pointerleave',()=>{if(S.tool==='bger'){cur=null;dirtyView=true;}});
  /* 游標：圓圈＋中心十字（十字＝取樣的地方） */
  const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);try{if(S.tool==='bger'&&cur){const p=toScr(cur),R=Math.max(2,S.brush.size*S.zoom/2);c.save();scrT(c);
      c.lineWidth=3;c.strokeStyle='#0009';c.beginPath();c.arc(p.x,p.y,R,0,7);c.moveTo(p.x-5,p.y);c.lineTo(p.x+5,p.y);c.moveTo(p.x,p.y-5);c.lineTo(p.x,p.y+5);c.stroke();c.lineWidth=1.2;c.strokeStyle='#fff';c.stroke();c.restore();}}catch(e){}return r;};
  /* 上方選項 */const opt=$('#opt');let bar=null;
  function ui(){if(bar||!opt)return;bar=el('span');bar.id='bgeOpt';bar.style.cssText='display:none;gap:8px;align-items:center;flex-wrap:wrap';
    bar.innerHTML='<label>取樣 <select id="bgeSamp"><option value="cont">一直取筆刷中心的顏色</option><option value="once">只取按下那一點</option><option value="swatch">用第二色（背景色）</option></select></label><label>範圍 <select id="bgeLim"><option value="adj">只擦相連的</option><option value="any">筆刷裡相近的都擦</option></select></label><label>容差 <input type="range" id="bgeTol" min="1" max="100"><span id="bgeTolV"></span>%</label><label><input type="checkbox" id="bgeProt"> 保護前景色</label>';
    const g=opt.querySelector('.grow');g?g.before(bar):opt.append(bar);
    const sa=bar.querySelector('#bgeSamp'),li=bar.querySelector('#bgeLim'),to=bar.querySelector('#bgeTol'),tv=bar.querySelector('#bgeTolV'),pr=bar.querySelector('#bgeProt');
    const sync=()=>{sa.value=BG.samp;li.value=BG.lim;to.value=BG.tol;tv.textContent=BG.tol;pr.checked=BG.prot;};sync();bar._sync=sync;
    sa.onchange=()=>{BG.samp=sa.value;save();sa.blur();};li.onchange=()=>{BG.lim=li.value;save();li.blur();};to.oninput=()=>{BG.tol=+to.value;tv.textContent=BG.tol;save();};pr.onchange=()=>{BG.prot=pr.checked;save();};}
  const HIDE=['oColor','oOp','oTol','oCont'];
  function showBar(on){ui();if(!bar)return;bar.style.display=on?'inline-flex':'none';bar._sync&&bar._sync();
    HIDE.forEach(id=>{const i=$('#'+id),lb=i&&i.closest('label');if(!lb)return;if(on){if(lb.dataset.bgeH==null){lb.dataset.bgeH=lb.style.display;lb.style.display='none';}}else if(lb.dataset.bgeH!=null){lb.style.display=lb.dataset.bgeH;delete lb.dataset.bgeH;}});}
  /* 工具按鈕 */
  const ic='<path d="M6 15l-2.5-2.5a1.5 1.5 0 010-2.1L10 3.9a1.5 1.5 0 012.1 0l3 3a1.5 1.5 0 010 2.1L9 15z"/><path d="M4 17h12" stroke-dasharray="1.5 2"/><circle cx="15.5" cy="15" r="1.4"/>',tip='背景橡皮擦 (Shift+E)',hint='刷過的地方只擦掉跟筆刷中心十字底下相近的顏色（頭髮、樹枝旁邊的背景）；[ ] 改大小；上方選取樣、範圍、容差';
  TOOLS.push(['bger','',tip]);ICON.bger=ic;LABEL.bger='背景橡皮擦';if(typeof HINTS!=='undefined')HINTS.bger=hint;
  const tb=$('#tools'),after=tb&&tb.querySelector('button[data-t="eraser"]');if(tb){const b=el('button');b.innerHTML='<svg viewBox="0 0 20 20" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+ic+'</svg><span>背景擦</span>';b.dataset.t='bger';b.title=tip+'：'+hint;b.append(el('i','kb','⇧E'));b.onclick=()=>setTool('bger');after?after.after(b):tb.append(b);}
  const _st=setTool;setTool=function(t){_st.apply(this,arguments);showBar(t==='bger');if(t==='bger'){view.style.cursor='none';$('#sHint')&&($('#sHint').textContent=hint);}dirtyView=true;};
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='e'){e.preventDefault();e.stopImmediatePropagation();setTool(S.tool==='bger'?'eraser':'bger');toast(S.tool==='bger'?'背景橡皮擦':'橡皮擦');}},true);
  /* 去除邊緣色 */
  function defringe(l,o){o=o||{};if(!l||l.type!=='image')throw new Error('請先選一個圖片圖層');if(l.locked||l.lockPx)throw new Error('這一層鎖住了');
    const mode=o.mode||'defringe',wd=Math.max(1,Math.min(20,Math.round(o.width||1))),w=l.bmp.width,h=l.bmp.height,src=l.bmp.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h),d=src.data;let n=0;
    if(mode==='white'||mode==='black'){const m=mode==='white'?255:0;for(let i=0;i<d.length;i+=4){const a=d[i+3];if(a===0||a===255)continue;const A=a/255;for(let c=0;c<3;c++)d[i+c]=Math.max(0,Math.min(255,(d[i+c]-m*(1-A))/A));n++;}}
    else{const N=w*h,good=new Uint8Array(N);for(let p=0;p<N;p++)good[p]=d[p*4+3]>=250?1:0;
      /* 離透明處 wd 以內的實心像素也算邊緣 */for(let k=0;k<wd;k++){const g2=good.slice();for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(!good[p])continue;if(x===0||y===0||x===w-1||y===h-1)continue;if(!good[p-1]||!good[p+1]||!good[p-w]||!good[p+w])g2[p]=0;}good.set(g2);}
      for(let k=0;k<wd+3;k++){const add=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(good[p]||d[p*4+3]===0)continue;let r=0,g=0,b=0,c=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const X=x+i,Y=y+j;if(X<0||Y<0||X>=w||Y>=h)continue;const q=Y*w+X;if(good[q]){r+=d[q*4];g+=d[q*4+1];b+=d[q*4+2];c++;}}if(c)add.push(p,r/c,g/c,b/c);}
        if(!add.length)break;for(let i=0;i<add.length;i+=4){const p=add[i];d[p*4]=add[i+1];d[p*4+1]=add[i+2];d[p*4+2]=add[i+3];good[p]=1;n++;}}}
    const cv=mk(w,h);cv.getContext('2d').putImageData(src,0,0);if(S.selA)editPixels(l,(c,v)=>{c.clearRect(0,0,v.width,v.height);c.drawImage(cv,0,0);});else l.bmp=cv;return n;}
  function cmdL(a){const l=a.layer!=null?S.layers.find(x=>x.id===a.layer||x.name===a.layer):sel();if(!l)throw new Error('找不到圖層');return l;}
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type!=='image'||P.querySelector('.dfBox'))return;
    const box=el('div','dfBox');box.append(el('h4','','去背的邊緣'));const r=el('div','btns');
    const mkb=(t,id,ti,fn)=>{const b=el('button','',t);b.id=id;b.title=ti;b.onclick=fn;r.append(b);};
    mkb('去除邊緣色…','bDefringe','邊緣一圈（去背後殘留的背景色、光暈）換成往裡面的顏色',async()=>{const v=await rabyAsk('去除邊緣色：處理邊緣幾像素（1-20，頭髮細的用 1-2）','2');if(v==null)return;try{const n=CMDS['image.defringe'].run({width:+v||2});toast(n?'已處理邊緣':'沒有半透明或邊緣像素');}catch(e){toast(e.message);}});
    mkb('去白邊','bDeWhite','從白底去背的：把邊緣混進來的白色算回去',()=>{try{CMDS['image.defringe'].run({mode:'white'});toast('已去掉白邊');}catch(e){toast(e.message);}});
    mkb('去黑邊','bDeBlack','從黑底去背的：把邊緣混進來的黑色算回去',()=>{try{CMDS['image.defringe'].run({mode:'black'});toast('已去掉黑邊');}catch(e){toast(e.message);}});
    mkb('背景橡皮擦','bBgEr','切到背景橡皮擦（Shift+E）',()=>setTool('bger'));
    box.append(r);P.append(box);};
  window.psBgErase={BG,begin,stroke,defringe};
  reg('image.bgErase','背景橡皮擦：只擦掉跟取樣顏色相近的像素','layer, points [[x,y]]（畫布像素）, size, tolerance 0-100, sampling cont/once/swatch, limits adj/any, protect, color（swatch 用）, hardness 0-1',a=>{
    const l=cmdL(a);check(l);const pts=(a.points||[]).map(p=>docToBmp(l,{x:+p[0],y:+p[1]}));if(!pts.length)throw new Error('要給 points');
    const st=begin(l,{size:a.size?+a.size:S.brush.size,hard:a.hardness!=null?+a.hardness:S.brush.hard,sampling:a.sampling||BG.samp,limits:a.limits||BG.lim,tolerance:a.tolerance!=null?+a.tolerance:BG.tol,protect:a.protect!=null?!!a.protect:BG.prot,color:a.color,fg:a.fg});
    stroke(st,pts);if(!st.n)return{nocommit:true,result:{erased:0}};S._lbl='背景橡皮擦';commit();return{nocommit:true,result:{erased:st.n}};});
  reg('image.defringe','去除邊緣色（去背後的光暈、白邊、黑邊）','layer, mode defringe/white/black, width（像素）',a=>{const l=cmdL(a);const n=defringe(l,a);S._lbl=a.mode==='white'?'去白邊':a.mode==='black'?'去黑邊':'去除邊緣色';commit();buildProps();return n;});
  reg('eraser.bgOptions','背景橡皮擦的設定','sampling, limits, tolerance, protect',a=>{if(a.sampling)BG.samp=a.sampling;if(a.limits)BG.lim=a.limits;if(a.tolerance!=null)BG.tol=Math.max(1,Math.min(100,+a.tolerance));if(a.protect!=null)BG.prot=!!a.protect;save();bar&&bar._sync&&bar._sync();return{nocommit:true,result:{...BG}};});
})();
/* v352 圖層樣式「緞面」（像 Photoshop 的緞面）：把圖層形狀沿光線角度往兩邊各推 dist、各自模糊 size，兩張相減取絕對值（中間交疊的地方暗、邊緣附近亮，像布料的光澤波紋），
   inv＝反過來；結果當透明度乘上顏色，只留在圖層形狀裡，用指定的混合模式疊上去。樣式在 FXD.sa（styled() 裡 bv 前面呼叫 psSatin）。 */
(function(){
  function satin(b,shape,W,H,q,r){const a=q.angle*Math.PI/180,dx=Math.cos(a)*q.dist*r,dy=-Math.sin(a)*q.dist*r,bl=Math.max(0,q.size*r/2);
    /* 模糊大時整段在縮小圖上做（結果本來就很柔），最後再放大 */const f=blurF(bl),w=Math.ceil(W/f),h=Math.ceil(H/f),sm=mk(w,h),sc=sm.getContext('2d');sc.fillStyle='#000';sc.fillRect(0,0,w,h);
    const wh=mk(w,h),wc=wh.getContext('2d');wc.imageSmoothingQuality='high';wc.drawImage(shape,0,0,W/f,H/f);wc.globalCompositeOperation='source-in';wc.fillStyle='#fff';wc.fillRect(0,0,w,h);
    sc.filter=bl>0?`blur(${f>1?Math.sqrt(bl*bl/f/f-.3):bl}px)`:'none';sc.drawImage(wh,dx/f,dy/f);sc.globalCompositeOperation='difference';sc.drawImage(wh,-dx/f,-dy/f);sc.filter='none';
    const id=sc.getImageData(0,0,w,h),d=new Uint32Array(id.data.buffer),[R,G,B]=hexRGB(q.color),rgb=B<<16|G<<8|R,nv=q.inv===true||q.inv==='true'?255:0;for(let i=0;i<d.length;i++)d[i]=(((d[i]&255)^nv)<<24|rgb)>>>0;
    const m=mk(W,H),c=m.getContext('2d');sc.globalCompositeOperation='source-over';sc.putImageData(id,0,0);c.imageSmoothingQuality='high';c.drawImage(sm,0,0,w*f,h*f);
    c.globalCompositeOperation='destination-in';c.drawImage(shape,0,0);
    const t=mk(W,H),tc=t.getContext('2d');tc.drawImage(b.canvas,0,0);tc.globalCompositeOperation=q.mode||'multiply';tc.drawImage(m,0,0);tc.globalCompositeOperation='destination-in';tc.drawImage(m,0,0);
    b.save();b.globalCompositeOperation='source-atop';b.globalAlpha=q.alpha;b.drawImage(t,0,0);b.restore();}
  window.psSatin=satin;
  const i=FXUI.findIndex(x=>x[0]==='bv');FXUI.splice(i<0?FXUI.length:i,0,['sa','緞面（布料光澤）',[['color','顏色'],['mode','混合模式',BLENDS],['alpha','強度',0,100,100],['angle','角度',0,360,1],['dist','距離',0,100,1],['size','大小（模糊）',0,100,1],['inv','反轉',[['true','是（邊緣亮、中間暗）'],['false','否（中間亮）']]]]]);
  const _ss=setStyle;setStyle=function(l,name,on,params){if(name==='satin'||name==='sa'){const o=fxGet(l,'sa');o.on=on!==false;Object.assign(o,params||{});if(params&&'inv' in params)o.inv=params.inv===true||params.inv==='true';return;}return _ss.apply(this,arguments);};
})();
/* v358 取代顏色調整圖層（像影像軟體的「取代顏色」，做法自己寫）：在畫面上點要換的顏色（可點好幾個），範圍＝顏色多接近才算，
   被選到的地方改色相／飽和度／明暗，或直接指定「換成這個顏色」（用第一個取樣色算出要轉多少）。可看黑白範圍、可用遮罩限制。 */
ADJ.rc={n:'取代顏色',p:[['fz','範圍（顏色多接近才算）',1,200,40],['hue','色相',-180,180,0],['sa','飽和度',-100,100,0],['li','明暗',-100,100,0],['show','只看範圍（黑白）','chk',false]]};
(function(){
  let pick=null;
  const rcOf=l=>l&&l.type==='adjust'&&l.adj.k==='rc';
  const toHex=c=>'#'+c.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
  function rgb2hsl(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;let h=0,s=0;if(mx!==mn){const d=mx-mn;s=l>.5?d/(2-mx-mn):d/(mx+mn);h=mx===r?((g-b)/d+(g<b?6:0)):mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;}return[h,s,l];}
  function hsl2rgb(h,s,l){h=((h%360)+360)%360/360;if(!s){const v=l*255;return[v,v,v];}const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q,f=t=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};return[f(h+1/3)*255,f(h)*255,f(h-1/3)*255];}
  /* 每個像素要怎麼改：有 to（換成這個顏色）時照第一個取樣色到 to 的差算 */
  function shiftOf(p){const c=(p.cols||[])[0];if(p.to&&c){const a=rgb2hsl(c[0],c[1],c[2]),t=hexRGB(p.to),b=rgb2hsl(t[0],t[1],t[2]);return{dh:b[0]-a[0],ks:a[1]>.02?b[1]/a[1]:null,s0:b[1],dl:b[2]-a[2]};}
    return{dh:+p.hue||0,sa:(+p.sa||0)/100,li:(+p.li||0)/100};}
  function apply(d,n,p){if(!p.cols||!p.cols.length)return;const W=crWeights(d,n,{k:'sample',samples:p.cols,fuzz:+p.fz||40}),sh=shiftOf(p);
    for(let i=0,q=0;q<n;q++,i+=4){const w=W[q]/255;if(p.show){const v=d[i+3]?Math.round(w*255):0;d[i]=d[i+1]=d[i+2]=v;if(d[i+3])d[i+3]=255;continue;}if(w<=0)continue;
      let[h,s,l]=rgb2hsl(d[i],d[i+1],d[i+2]);h+=sh.dh;
      if(sh.ks!=null||sh.s0!=null){s=sh.ks!=null?clamp(s*sh.ks,0,1):sh.s0;l=clamp(l+sh.dl,0,1);}
      else{s=sh.sa>=0?s+(1-s)*sh.sa*s:s*(1+sh.sa);s=clamp(s,0,1);l=sh.li>=0?l+(1-l)*sh.li:l*(1+sh.li);}
      const o=hsl2rgb(h,s,l);d[i]+= (o[0]-d[i])*w;d[i+1]+=(o[1]-d[i+1])*w;d[i+2]+=(o[2]-d[i+2])*w;}}
  const _ac=adjustCanvas;adjustCanvas=function(snap,adj){if(!adj||adj.k!=='rc')return _ac.apply(this,arguments);const W=snap.width,H=snap.height,o=mk(W,H),x=o.getContext('2d');x.drawImage(snap,0,0);
    const p=adj.p||{};if(!W||!H||!p.cols||!p.cols.length)return o;const im=x.getImageData(0,0,W,H);apply(im.data,W*H,p);x.putImageData(im,0,0);return o;};
  function sample(l){const v=l.visible;l.visible=false;try{const k=Math.min(1,1200/Math.max(S.doc.w,S.doc.h)),w=Math.max(1,Math.round(S.doc.w*k)),h=Math.max(1,Math.round(S.doc.h*k)),s=mk(w,h);renderDoc(s,k);return{s,k,d:s.getContext('2d').getImageData(0,0,w,h).data};}finally{l.visible=v;}}
  function colorAt(l,x,y){const sm=sample(l),W=sm.s.width,H=sm.s.height,cx=clamp(Math.floor(x*sm.k),0,W-1),cy=clamp(Math.floor(y*sm.k),0,H-1);let r=0,g=0,b=0,n=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const o=(clamp(cy+j,0,H-1)*W+clamp(cx+i,0,W-1))*4;if(sm.d[o+3]<8)continue;r+=sm.d[o];g+=sm.d[o+1];b+=sm.d[o+2];n++;}if(!n)throw new Error('這裡是透明的，請點有顏色的地方');return[r/n,g/n,b/n].map(Math.round);}
  function setP(l,o,lbl){l.adj.p={...l.adj.p,...o};dirty();S._lbl=lbl||'取代顏色';commit();}
  function pickAt(l,mode,x,y){const c=colorAt(l,x,y);let cols=(l.adj.p.cols||[]).slice();
    if(mode==='sub'){if(!cols.length)return c;let bi=0,bd=1e9;cols.forEach((q,i)=>{const dd=Math.hypot(q[0]-c[0],q[1]-c[1],q[2]-c[2]);if(dd<bd){bd=dd;bi=i;}});cols.splice(bi,1);}
    else if(mode==='add')cols.push(c);else cols=[c];if(cols.length>8)cols=cols.slice(-8);setP(l,{cols},mode==='sub'?'取代顏色：拿掉取樣':'取代顏色：取樣');return c;}
  function coverage(l){const sm=sample(l),p=l.adj.p;if(!p.cols||!p.cols.length)return 0;const n=sm.s.width*sm.s.height,W=crWeights(sm.d,n,{k:'sample',samples:p.cols,fuzz:+p.fz||40});let s=0,m=0;for(let i=0;i<n;i++){if(sm.d[i*4+3]<8)continue;m++;s+=W[i];}return m?s/255/m:0;}
  const _as=adjSection;adjSection=function(P,l){const r=_as.apply(this,arguments);if(!rcOf(l))return r;const p=l.adj.p,box=el('div','rcEd');box.style.cssText='margin:4px 0 8px';
    const sw=el('div');sw.style.cssText='display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin-bottom:6px';
    (p.cols||[]).forEach((c,i)=>{const s=el('span');s.title='取樣 '+(i+1)+'：'+toHex(c)+'（點一下拿掉）';s.style.cssText=`width:22px;height:22px;border-radius:6px;border:1px solid #888;cursor:pointer;background:${toHex(c)}`;s.onclick=()=>{const cols=p.cols.slice();cols.splice(i,1);setP(l,{cols},'取代顏色：拿掉取樣');buildProps();};sw.append(s);});
    if(!(p.cols||[]).length)sw.append(el('span','','還沒取樣：按下面「在畫面上點顏色」'));box.append(sw);
    const r2=el('div');r2.style.cssText='display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px';
    [['new','在畫面上點顏色','點畫面上要換的顏色（換掉原本的取樣）'],['add','＋再加一個顏色','再點一個也要換的顏色（Shift 點也可以）'],['sub','－拿掉一個','點畫面上不要換的顏色，拿掉最接近的取樣（Alt 點也可以）']].forEach(([k,n,t])=>{const b=el('button','',(pick===k?'● ':'')+n);b.title=t;b.dataset.rcpick=k;if(pick===k)b.style.cssText='background:var(--acc,#4da3ff);color:var(--onacc,#fff)';b.onclick=()=>{pick=pick===k?null:k;buildProps();if(pick)toast(t);};r2.append(b);});box.append(r2);
    const to=el('input');to.type='color';to.value=p.to||'#ff4d8d';const useTo=uiCheck(l,()=>!!l.adj.p.to,v=>{l.adj.p={...l.adj.p,to:v?to.value:undefined};S._lbl='取代顏色：換成指定顏色';},'直接換成這個顏色（用第一個取樣色算）');
    to.addEventListener('change',()=>{if(l.adj.p.to){setP(l,{to:to.value},'取代顏色：換成指定顏色');buildProps();}});
    box.append(uiRow('',useTo),uiRow('換成',to));
    const cov=el('p','','');cov.style.cssText='color:var(--mut);font-size:11px;margin:2px 0 6px';if((p.cols||[]).length){try{cov.textContent='大約選到畫面的 '+Math.round(coverage(l)*100)+'%（勾「只看範圍」可以看黑白圖：白＝會換的地方）';}catch(e){}}
    const tip=el('p','','照顏色判斷，不是 AI：同樣顏色的別的東西也會一起換（用遮罩擦掉，或加「－拿掉一個」）。有指定顏色時，色相／飽和度／明暗滑桿不作用。');tip.style.cssText='color:var(--mut);font-size:11px;margin:2px 0 6px';
    box.append(cov,tip);const h=[...P.querySelectorAll('h4')].pop();if(h&&h.nextSibling)P.insertBefore(box,h.nextSibling.nextSibling||null);else P.append(box);return r;};
  view.parentNode.addEventListener('pointerdown',e=>{if(!pick||e.button!==0||e.target!==view)return;const l=sel();if(!rcOf(l)){pick=null;return;}e.stopPropagation();e.preventDefault();const d=toDoc(e);
    const m=e.altKey?'sub':e.shiftKey?'add':pick;try{pickAt(l,m,d.x,d.y);if(pick==='new')pick='add';}catch(er){toast(er.message);}buildProps();},true);
  window.psReplaceColor={pickAt,coverage,shiftOf};
  reg('adjustLayer.replaceColor','取代顏色：選一種（或幾種）顏色，改它的色相／飽和度／明暗，或直接換成指定顏色；沒選取代顏色圖層時新加一個','layer, colors（[[r,g,b]] 或 ["#色碼"]）, pick（"new"／"add"／"sub"＋x、y 畫布座標）, fuzziness（1-200）, hue（-180～180）, sat, light（-100～100）, to（"#色碼"，null＝拿掉）, show（只看範圍）',a=>{a=a||{};
    let l=a.layer!=null?S.layers.find(x=>x.id===+a.layer):sel();if(!rcOf(l)){if(a.layer!=null&&l)throw new Error('這一層不是取代顏色');addAdjust('rc');l=sel();}
    const o={};if(a.colors){if(!Array.isArray(a.colors))throw new Error('colors 要是顏色陣列（[]＝清掉）');o.cols=a.colors.map(c=>typeof c==='string'?hexRGB(c.length===4?'#'+c.slice(1).split('').map(x=>x+x).join(''):c):c.map(v=>clamp(Math.round(+v),0,255))).slice(0,8);}
    if(a.fuzziness!=null)o.fz=clamp(+a.fuzziness,1,200);if(a.hue!=null)o.hue=clamp(+a.hue,-180,180);if(a.sat!=null)o.sa=clamp(+a.sat,-100,100);if(a.light!=null)o.li=clamp(+a.light,-100,100);
    if(a.to!==undefined){if(a.to&&!/^#[0-9a-f]{6}$/i.test(a.to))throw new Error('to 要是 #RRGGBB');o.to=a.to||undefined;}if(a.show!=null)o.show=!!a.show;
    l.adj.p={...l.adj.p,...o};let sampled=null;if(a.pick){if(!['new','add','sub'].includes(a.pick))throw new Error('pick 要 new、add、sub');if(a.x==null||a.y==null)throw new Error('要給 x、y');sampled=pickAt(l,a.pick,+a.x,+a.y);}
    else{dirty();S._lbl='取代顏色';commit();}buildProps();
    return{nocommit:true,result:{layer:l.id,cols:l.adj.p.cols||[],coverage:+coverage(l).toFixed(3),sampled}};});
})();

/* v363 PS 演算上色濾鏡（像 Photoshop 濾鏡 > 演算上色 的雲彩、鏡頭光暈、光源效果）：都是智慧型濾鏡，可改可關，位置用圖片 %（跟著圖片走）。
   鏡頭光暈 flare：光源（核心＋柔光＋光環），沿「光源→畫面中心」那條線放彩色鬼影光圈（光源移動時反方向跑），種類 zoom 變焦鏡頭、prime 定焦（多星芒）、movie 電影（水平藍色光條）；
   用濾色（screen）疊在照片上，只亮在有像素的地方。光源效果 light：spot 聚光燈（照角度拉長的橢圓、光源偏一邊）／omni 全方向，環境光＝光照不到的地方剩多亮，
   強度可超過 100（變亮），顏色白／暖／冷／紅／藍／綠，在原圖上逐點乘「光照圖」（光照圖用 canvas 漸層畫，0-2 倍）。雲彩 clouds：值雜訊 fBm（固定亂數，seed），
   在小圖算再放大，配色 黑白／藍天／暖色／霧，取代原圖或用柔光／濾色疊上去，有強度。濾鏡視窗開著時畫面上的圓點可以拖（光源位置；光源效果多一個外圈改範圍）。 */
(function(){
  const COLS=[['w','白光'],['warm','暖光（鎢絲燈）'],['cool','冷光（日光）'],['red','紅'],['blue','藍'],['green','綠'],['pink','粉紅']];
  const CV={w:[255,255,255],warm:[255,196,130],cool:[200,222,255],red:[255,70,60],blue:[80,140,255],green:[90,230,130],pink:[255,130,200]};
  FILTERS.flare={n:'鏡頭光暈',g:'演算上色',p:[['cx','光源 X（%）',0,100,25],['cy','光源 Y（%）',0,100,25],['br','亮度（%）',10,300,100],['sz','大小（%）',20,300,100],['type','鏡頭種類','sel','zoom',[['zoom','變焦鏡頭（彩色光圈）'],['prime','定焦鏡頭（星芒）'],['movie','電影鏡頭（藍色橫光條）']]]]};
  FILTERS.light={n:'光源效果（打燈）',g:'演算上色',p:[['type','燈的種類','sel','spot',[['spot','聚光燈（一個方向）'],['omni','全方向燈']]],['cx','燈的位置 X（%）',0,100,50],['cy','燈的位置 Y（%）',0,100,40],['rad','照到的範圍（%）',5,200,55],['ang','聚光燈方向（度）',-180,180,90],['int','強度（%）',0,200,110],['amb','環境光（照不到的地方剩多亮 %）',0,100,30],['col','燈的顏色','sel','w',COLS]]};
  FILTERS.clouds={n:'雲彩',g:'演算上色',p:[['mode','用法','sel','soft',[['replace','整張換成雲'],['soft','柔光疊上去（加質感）'],['screen','濾色疊上去（像霧）']]],['pal','顏色','sel','bw',[['bw','黑白'],['sky','藍天白雲'],['warm','暖色'],['mist','淡霧']]],['sc','雲的大小（%）',3,100,30],['det','細節',1,8,5],['amt','強度（%）',0,100,60],['seed','換一組（亂數）',1,999,1]]};
  const ss=x=>x<=0?0:x>=1?1:x*x*(3-2*x),h2=(x,y,s)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(s,1442695041);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
  function noise(x,y,s){const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),a=h2(X,Y,s),b=h2(X+1,Y,s),c=h2(X,Y+1,s),d=h2(X+1,Y+1,s);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;}
  function flare(src,p){const W=src.width,H=src.height,out=mk(W,H),c=out.getContext('2d');c.drawImage(src,0,0);const L=mk(W,H),g=L.getContext('2d'),S=Math.min(W,H)*(p.sz/100),B=p.br/100;
    const x=p.cx/100*W,y=p.cy/100*H,mx=W/2,my=H/2,rad=(cx,cy,r,stops)=>{const gr=g.createRadialGradient(cx,cy,0,cx,cy,Math.max(1,r));stops.forEach(([o,col])=>gr.addColorStop(o,col));g.fillStyle=gr;g.fillRect(cx-r,cy-r,2*r,2*r);};
    g.globalCompositeOperation='lighter';const a=v=>Math.min(1,v*B).toFixed(3);
    rad(x,y,S*.9,[[0,`rgba(255,240,210,${a(.55)})`],[.25,`rgba(255,200,140,${a(.18)})`],[1,'rgba(255,160,90,0)']]);
    rad(x,y,S*.09,[[0,`rgba(255,255,255,${a(1)})`],[.5,`rgba(255,250,235,${a(.8)})`],[1,'rgba(255,240,210,0)']]);
    if(p.type==='movie'){g.save();g.translate(x,y);g.scale(1,.012);rad(0,0,Math.max(W,H)*.9*(p.sz/100),[[0,`rgba(170,210,255,${a(.9)})`],[.3,`rgba(90,150,255,${a(.35)})`],[1,'rgba(60,110,255,0)']]);g.restore();}
    if(p.type==='prime'){for(let i=0;i<6;i++){const an=i*Math.PI/3+.3;g.save();g.translate(x,y);g.rotate(an);const gr=g.createLinearGradient(0,0,S*.75,0);gr.addColorStop(0,`rgba(255,250,235,${a(.55)})`);gr.addColorStop(1,'rgba(255,240,220,0)');g.fillStyle=gr;g.beginPath();g.moveTo(0,-S*.008);g.lineTo(S*.75,0);g.lineTo(0,S*.008);g.fill();g.restore();}}
    // 光環
    g.lineWidth=S*.012;g.strokeStyle=`rgba(255,210,170,${a(.12)})`;g.beginPath();g.arc(x,y,S*.32,0,Math.PI*2);g.stroke();
    // 鬼影：沿光源→中心那條線
    const GH=[[.35,.05,[255,190,110],.22],[.55,.025,[140,255,170],.25],[.8,.07,[120,170,255],.16],[1.15,.04,[255,120,200],.2],[1.4,.11,[170,140,255],.1],[1.7,.03,[255,230,120],.26],[1.95,.16,[110,200,255],.08]];
    for(const[t,r,col,al]of GH){const gx=x+(mx-x)*t*1.0,gy=y+(my-y)*t*1.0,R=S*r*(p.type==='movie'?.8:1);rad(gx,gy,R,[[0,`rgba(${col},${a(al*.5)})`],[.75,`rgba(${col},${a(al)})`],[.92,`rgba(${col},${a(al*.6)})`],[1,`rgba(${col},0)`]]);}
    c.globalCompositeOperation='screen';c.drawImage(L,0,0);c.globalCompositeOperation='destination-in';c.drawImage(src,0,0);return out;}
  function lightMap(W,H,p){const M=mk(W,H),g=M.getContext('2d'),amb=p.amb/100,I=p.int/100,col=CV[p.col]||CV.w,sh=Math.min(W,H),r=Math.max(2,sh*p.rad/100),x=p.cx/100*W,y=p.cy/100*H;
    // 值＝0-255 對應 0-2 倍
    const v=k=>Math.round(Math.min(255,k*127.5));g.fillStyle=`rgb(${v(amb)},${v(amb)},${v(amb)})`;g.fillRect(0,0,W,H);g.globalCompositeOperation='lighter';
    const add=I*(1-amb*.35),cs=col.map(q=>v(add*q/255));g.save();g.translate(x,y);
    if(p.type==='spot'){const an=p.ang*Math.PI/180;g.rotate(an);g.translate(r*.55,0);g.scale(1.7,1);}
    const gr=g.createRadialGradient(0,0,0,0,0,r);[[0,1],[.35,.85],[.7,.4],[1,0]].forEach(([o,k])=>gr.addColorStop(o,`rgba(${cs.join(',')},${k})`));g.fillStyle=gr;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();g.restore();return M;}
  function light(src,p){const W=src.width,H=src.height,O=src.getContext('2d').getImageData(0,0,W,H),o=O.data,m=lightMap(W,H,p).getContext('2d').getImageData(0,0,W,H).data,k=1/127.5;
    for(let i=0;i<o.length;i+=4){o[i]=o[i]*m[i]*k;o[i+1]=o[i+1]*m[i+1]*k;o[i+2]=o[i+2]*m[i+2]*k;}const out=mk(W,H);out.getContext('2d').putImageData(O,0,0);return out;}
  const PAL={bw:[[0,0,0],[255,255,255]],sky:[[70,130,215],[255,255,255]],warm:[[120,50,30],[255,215,160]],mist:[[175,185,195],[250,250,252]]};
  function cloudCv(W,H,p){const sw=Math.min(320,W),sh=Math.max(1,Math.round(sw*H/W)),c=mk(sw,sh),D=c.getContext('2d').createImageData(sw,sh),d=D.data,base=Math.max(2,Math.min(W,H)*p.sc/100)*sw/W,P=PAL[p.pal]||PAL.bw,s=p.seed|0;
    for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){let v=0,a=.5,f=1/base,n=0;for(let o=0;o<p.det;o++){v+=a*noise(x*f,y*f,s+o*31);n+=a;a*=.5;f*=2;}v=ss(Math.min(1,Math.max(0,(v/n-.5)*1.6+.5)));
      const i=(y*sw+x)*4;for(let k=0;k<3;k++)d[i+k]=P[0][k]+(P[1][k]-P[0][k])*v;d[i+3]=255;}
    c.getContext('2d').putImageData(D,0,0);const out=mk(W,H),g=out.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,W,H);return out;}
  function clouds(src,p){const W=src.width,H=src.height,cl=cloudCv(W,H,p),out=mk(W,H),c=out.getContext('2d');c.drawImage(src,0,0);
    c.globalAlpha=p.amt/100;c.globalCompositeOperation=p.mode==='replace'?'source-over':p.mode==='screen'?'screen':'soft-light';c.drawImage(cl,0,0);
    c.globalAlpha=1;c.globalCompositeOperation='destination-in';c.drawImage(src,0,0);return out;}
  const _rf=runFilter;runFilter=function(src,k,p,res){if(k==='flare')return flare(src,p);if(k==='light')return light(src,p);if(k==='clouds')return clouds(src,p);return _rf.apply(this,arguments);};
  // 濾鏡視窗開著時：拖圓點改光源位置（光源效果的外圈＝範圍）
  let EDIT=new WeakSet(),TT=0;const _fd=filterDialog;filterDialog=function(l,i,isNew){EDIT=new WeakSet();if(l.sf&&l.sf[i])EDIT.add(l.sf[i]);const r=_fd.apply(this,arguments);dirtyView=true;return r;};
  const act=()=>{if(typeof fdlg==='undefined'||!fdlg)return null;const l=sel();if(!l||l.type!=='image'||!l.sf)return null;const f=l.sf.find(f=>EDIT.has(f));return f&&(f.k==='flare'||f.k==='light')?{l,f}:null;};
  const P=(l,f)=>{const W=l.bmp.width,H=l.bmp.height;return{c:toScr(bmpToDoc(l,f.p.cx/100*W,f.p.cy/100*H)),r:f.k==='light'?toScr(bmpToDoc(l,f.p.cx/100*W+Math.min(W,H)*f.p.rad/100,f.p.cy/100*H)):null};};
  const _dp=drawPatch;drawPatch=function(c){try{const A=act();if(A){const q=P(A.l,A.f);c.save();scrT(c);
      if(q.r){const R=Math.hypot(q.r.x-q.c.x,q.r.y-q.c.y);c.setLineDash([6,5]);c.strokeStyle='#000a';c.lineWidth=3;c.beginPath();c.arc(q.c.x,q.c.y,R,0,Math.PI*2);c.stroke();c.strokeStyle='#fff';c.lineWidth=1.5;c.stroke();c.setLineDash([]);c.fillStyle='#ffd34d';c.beginPath();c.arc(q.r.x,q.r.y,6,0,Math.PI*2);c.fill();c.stroke();}
      c.fillStyle='#fff';c.strokeStyle='#000';c.lineWidth=1.5;c.beginPath();c.arc(q.c.x,q.c.y,8,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='#ffb020';c.beginPath();c.arc(q.c.x,q.c.y,4,0,Math.PI*2);c.fill();c.restore();}}catch(e){}
    return _dp.apply(this,arguments);};
  function syncDlg(f){if(!fdlg)return;const def=FILTERS[f.k];fdlg.querySelectorAll('.row').forEach(r=>{const lb=r.querySelector('label');const a=lb&&def.p.find(x=>x[1]===lb.textContent);if(!a)return;r.querySelectorAll('input').forEach(i=>{if(i.type==='range'||i.type==='number')i.value=Math.round(f.p[a[0]]*10)/10;});});}
  view.addEventListener('pointerdown',e=>{const A=act();if(!A||e.button)return;const r=view.getBoundingClientRect(),k=view.width/r.width,m={x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*k},q=P(A.l,A.f);let hit=null;
    if(Math.hypot(m.x-q.c.x,m.y-q.c.y)<14*k)hit='c';else if(q.r&&Math.abs(Math.hypot(m.x-q.c.x,m.y-q.c.y)-Math.hypot(q.r.x-q.c.x,q.r.y-q.c.y))<10*k)hit='r';
    if(!hit)return;e.preventDefault();e.stopImmediatePropagation();const{l,f}=A,W=l.bmp.width,H=l.bmp.height,toB=ev=>docToBmp(l,toDoc(ev));
    const mv=ev=>{const b=toB(ev);if(hit==='c'){f.p.cx=clamp(b.x/W*100,0,100);f.p.cy=clamp(b.y/H*100,0,100);}else{f.p.rad=clamp(Math.hypot(b.x-f.p.cx/100*W,b.y-f.p.cy/100*H)/Math.min(W,H)*100,5,200);}
      syncDlg(f);clearTimeout(TT);TT=setTimeout(()=>dirty(),40);dirtyView=true;};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);dirty();};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);},true);
  window.psRender={flare,light,clouds,lightMap};
})();

/* v369 內容感知填色（自己挑取樣範圍，像 Photoshop 內容感知填色工作區的「取樣區域」）：
   一般的「移除圈起來的東西」會從四周自動找紋理，常常把旁邊的人、商品的一角也拼進來。這裡先顯示綠色＝會拿來取樣的地方，
   用筆刷加減（Alt＝減），再按預覽；可以輸出到新圖層（原圖不動）。用的是 shared/inpaint.js 的 pmInpaint（多了 ex：不要取樣的地方），不是 AI。 */
(function(){
  const bb=(d,w,h,th)=>{let x0=w,y0=h,x1=-1,y1=-1,n=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>th){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return x1<0?null:{x0,y0,x1,y1,n};};
  const dataOf=c=>c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data;
  function holeOf(l){if(!l||l.type!=='image')throw new Error('請先點選一個圖片圖層（文字、形狀要先點陣化）');if(!S.selA)throw new Error('請先用框選、套索或選取主體，把要拿掉的東西圈起來');
    const m=selSoftIn(l),b=bb(dataOf(m),m.width,m.height,20);if(!b)throw new Error('選取範圍不在這個圖層上');return{m,b};}
  function marginOf(b){const hw=b.x1-b.x0+1,hh=b.y1-b.y0+1;return Math.round(clamp(Math.min(hw,hh)*.9+Math.max(hw,hh)*.2+16,24,2400));}
  /* 預設取樣範圍：auto＝四周（跟一般補洞一樣大）、ring＝只取緊貼的一圈、all＝整張圖 */
  function defaultAllow(l,H,mode,ringW){const w=l.bmp.width,h=l.bmp.height,a=mk(w,h),c=a.getContext('2d');c.fillStyle='#fff';
    if(mode==='all')c.fillRect(0,0,w,h);
    else if(mode==='ring'){const r=Math.max(6,ringW||Math.round(Math.max(H.b.x1-H.b.x0,H.b.y1-H.b.y0)*.35+8));for(const k of[.34,.67,1])for(let t=0;t<16;t++){const an=t/16*Math.PI*2;c.drawImage(H.m,Math.cos(an)*r*k,Math.sin(an)*r*k);}c.globalCompositeOperation='source-in';c.fillRect(0,0,w,h);c.globalCompositeOperation='source-over';}
    else{const g=marginOf(H.b);c.fillRect(H.b.x0-g,H.b.y0-g,H.b.x1-H.b.x0+1+2*g,H.b.y1-H.b.y0+1+2*g);}
    c.globalCompositeOperation='destination-out';c.drawImage(H.m,0,0);c.globalCompositeOperation='source-over';return a;}
  /* 補：回傳 {out（只有補的那塊、邊緣羽化）, x, y} */
  function run(l,H,allow,q){const w=l.bmp.width,h=l.bmp.height,ad=dataOf(allow),ab=bb(ad,w,h,20);if(!ab)throw new Error('綠色的取樣範圍是空的，請用筆刷塗一些要拿來補的地方');
    const b=H.b,rx0=Math.max(0,Math.min(b.x0,ab.x0)-4),ry0=Math.max(0,Math.min(b.y0,ab.y0)-4),rx1=Math.min(w-1,Math.max(b.x1,ab.x1)+4),ry1=Math.min(h-1,Math.max(b.y1,ab.y1)+4),rw=rx1-rx0+1,rh=ry1-ry0+1;
    const s=Math.min(1,(q||900)/Math.max(rw,rh)),sw=Math.max(8,Math.round(rw*s)),sh=Math.max(8,Math.round(rh*s));
    const sm=(src,smooth)=>{const c=mk(sw,sh),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=smooth;x.imageSmoothingQuality='high';x.drawImage(src,rx0,ry0,rw,rh,0,0,sw,sh);return c;};
    const small=sm(l.bmp,true),sc=small.getContext('2d',{willReadFrequently:true}),id=sc.getImageData(0,0,sw,sh),hd=dataOf(sm(H.m,true)),al=dataOf(sm(allow,true));
    const N=sw*sh,hole=new Uint8Array(N),ex=new Uint8Array(N);for(let i=0;i<N;i++)if(hd[i*4+3]>8)hole[i]=1;{const hb=hole.slice();for(let y=0;y<sh;y++)for(let x=0;x<sw;x++)if(hb[y*sw+x])for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<sw&&Y<sh)hole[Y*sw+X]=1;}}
    let okN=0;for(let i=0;i<N;i++){if(hole[i])continue;if(al[i*4+3]<128)ex[i]=1;else okN++;}if(okN<60)throw new Error('取樣範圍太小，請多塗一些綠色');
    const r=pmInpaint(id.data,sw,sh,hole,{ex});if(!r)throw new Error('綠色的取樣範圍太窄，找不到夠大的完整紋理，請塗寬一點');sc.putImageData(id,0,0);
    const big=mk(rw,rh),bc=big.getContext('2d');bc.imageSmoothingQuality='high';bc.drawImage(small,0,0,rw,rh);
    const fm=mk(rw,rh),fc=fm.getContext('2d');fc.filter='blur('+(s<1?1.5/s:1.2)+'px)';fc.drawImage(H.m,rx0,ry0,rw,rh,0,0,rw,rh);fc.filter='none';fc.globalCompositeOperation='lighter';fc.drawImage(H.m,rx0,ry0,rw,rh,0,0,rw,rh);
    bc.globalCompositeOperation='destination-in';bc.drawImage(fm,0,0);return{out:big,x:rx0,y:ry0};}
  function apply(l,R,output){if(output==='new'){const bm=mk(l.bmp.width,l.bmp.height);bm.getContext('2d').drawImage(R.out,R.x,R.y);
      const n=newLayer('image',{bmp:bm,x:l.x,y:l.y,w:l.w,h:l.h,rot:l.rot,flipX:l.flipX,flipY:l.flipY,name:'內容感知填色'});addAbove(n);return n;}
    const cv=cloneCv(l.bmp);cv.getContext('2d').drawImage(R.out,R.x,R.y);l.bmp=cv;return l;}
  /* ---- 對話框 ---- */
  let D=null;
  function close(){if(D){D.pan.remove();removeEventListener('keydown',D.key,true);D=null;}}
  function open(){let l=sel(),H;try{H=holeOf(l);}catch(e){return toast(e.message);}close();
    const cfg=(()=>{try{return JSON.parse(localStorage.getItem('raby_ps_caf')||'{}');}catch(e){return{};}})();
    const st={l,H,mode:cfg.mode||'auto',out:'cur',q:cfg.q||900,bs:cfg.bs||40,sub:false,res:null,show:true,timer:0};st.allow=defaultAllow(l,H,st.mode);
    const w=l.bmp.width,h=l.bmp.height,g=marginOf(H.b)*1.6;st.v={x:Math.max(0,H.b.x0-g),y:Math.max(0,H.b.y0-g)};st.v.w=Math.min(w,H.b.x1+g)-st.v.x;st.v.h=Math.min(h,H.b.y1+g)-st.v.y;
    const k=Math.min(560/st.v.w,440/st.v.h,4);st.k=k;
    const pan=el('div','cafPan');pan.style.cssText='position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:60;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:14px;padding:12px;box-shadow:0 12px 40px #0008;color:var(--tx,#eee);font-size:13px;max-width:96vw';
    pan.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>內容感知填色（自己挑取樣範圍）</b><span style="opacity:.7">綠色＝拿來補的地方，紅色＝要補掉的地方</span></div>
      <canvas class="cafCv" style="display:block;border-radius:8px;cursor:crosshair;touch-action:none;background:#000"></canvas>
      <div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:8px">
        <label>取樣範圍 <select class="cafMode"><option value="auto">自動（四周）</option><option value="ring">只取緊貼的一圈</option><option value="all">整張圖</option></select></label>
        <label><input type="radio" name="cafB" value="add" checked> 塗＝加取樣</label><label><input type="radio" name="cafB" value="sub"> 塗＝不要這裡（Alt）</label>
        <label>筆刷 <input type="range" class="cafBs" min="5" max="300" value="${st.bs}" style="width:90px"></label>
        <label><input type="checkbox" class="cafShow" checked> 顯示取樣範圍</label><label><input type="checkbox" class="cafRes" checked> 看補好的樣子</label>
      </div><div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:6px">
        <label>輸出 <select class="cafOut"><option value="new">新圖層（原圖不動）</option><option value="cur">直接改這個圖層</option></select></label>
        <label>品質 <select class="cafQ"><option value="900">標準</option><option value="1400">精細（比較慢）</option></select></label>
        <span class="cafInfo" style="opacity:.75;flex:1"></span>
        <button class="cafRun">重新預覽</button><button class="cafCancel">取消</button><button class="cafOk pri">確定</button></div>
      <div style="opacity:.6;margin-top:4px">從附近找相像的紋理拼上，不是 AI。拼到不要的東西時，用「不要這裡」把它塗掉再預覽。</div>`;
    document.body.append(pan);const $$=s=>pan.querySelector(s),cv=$$('.cafCv');cv.width=Math.round(st.v.w*k);cv.height=Math.round(st.v.h*k);
    $$('.cafMode').value=st.mode;$$('.cafOut').value=st.out;$$('.cafQ').value=String(st.q);
    const save=()=>{try{localStorage.setItem('raby_ps_caf',JSON.stringify({mode:st.mode,out:st.out,q:st.q,bs:st.bs}));}catch(e){}};
    const tint=(src,col)=>{const c=mk(cv.width,cv.height),x=c.getContext('2d');x.drawImage(src,st.v.x,st.v.y,st.v.w,st.v.h,0,0,c.width,c.height);x.globalCompositeOperation='source-in';x.fillStyle=col;x.fillRect(0,0,c.width,c.height);return c;};
    function draw(){const x=cv.getContext('2d');x.clearRect(0,0,cv.width,cv.height);x.drawImage(l.bmp,st.v.x,st.v.y,st.v.w,st.v.h,0,0,cv.width,cv.height);
      if(st.res&&$$('.cafRes').checked)x.drawImage(st.res.out,st.v.x-st.res.x,st.v.y-st.res.y,st.v.w,st.v.h,0,0,cv.width,cv.height);
      if($$('.cafShow').checked){x.globalAlpha=.38;x.drawImage(tint(st.allow,'#22c55e'),0,0);x.globalAlpha=st.res&&$$('.cafRes').checked?.0:.42;x.drawImage(tint(H.m,'#ef4444'),0,0);x.globalAlpha=1;}}
    st.draw=draw;
    async function preview(){const info=$$('.cafInfo');info.textContent='正在拼…';await new Promise(r=>setTimeout(r,20));const t=performance.now();
      try{st.res=run(l,H,st.allow,st.q);info.textContent='好了（'+((performance.now()-t)/1000).toFixed(1)+' 秒）';}catch(e){st.res=null;info.textContent=e.message;}draw();}
    st.preview=preview;const later=()=>{clearTimeout(st.timer);st.timer=setTimeout(preview,350);};
    $$('.cafMode').onchange=e=>{st.mode=e.target.value;st.allow=defaultAllow(l,H,st.mode);save();draw();later();};
    $$('.cafOut').onchange=e=>{st.out=e.target.value;save();};$$('.cafQ').onchange=e=>{st.q=+e.target.value;save();later();};$$('.cafBs').oninput=e=>{st.bs=+e.target.value;save();};
    $$('.cafShow').onchange=draw;$$('.cafRes').onchange=draw;$$('.cafRun').onclick=preview;$$('.cafCancel').onclick=close;
    $$('.cafOk').onclick=async()=>{if(!st.res)await preview();if(!st.res)return;apply(l,st.res,st.out);S._lbl='內容感知填色';commit();buildProps();close();toast(st.out==='new'?'已補在新圖層「內容感知填色」（原圖沒動，不滿意可以刪掉那層）':'已補上（不滿意按復原）');};
    let pd=null;const toB=e=>{const r=cv.getBoundingClientRect();return[st.v.x+(e.clientX-r.left)*cv.width/r.width/k,st.v.y+(e.clientY-r.top)*cv.height/r.height/k];};
    const dab=(p,q)=>{const c=st.allow.getContext('2d'),sub=pd.sub;c.save();c.globalCompositeOperation=sub?'destination-out':'source-over';c.strokeStyle='#fff';c.lineCap='round';c.lineWidth=st.bs/k;c.beginPath();c.moveTo(q[0],q[1]);c.lineTo(p[0],p[1]);c.stroke();c.restore();
      if(!sub){c.save();c.globalCompositeOperation='destination-out';c.drawImage(H.m,0,0);c.restore();}};
    cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);const p=toB(e);pd={sub:e.altKey||pan.querySelector('input[name=cafB]:checked').value==='sub',last:p};dab(p,p);draw();});
    cv.addEventListener('pointermove',e=>{if(!pd)return;const p=toB(e);dab(p,pd.last);pd.last=p;draw();});
    cv.addEventListener('pointerup',()=>{if(!pd)return;pd=null;later();});
    const key=e=>{if(!D)return;if(e.key==='Escape'){close();e.stopImmediatePropagation();e.preventDefault();}else if(e.key==='Enter'&&!/INPUT|SELECT/.test((e.target.tagName||''))){$$('.cafOk').click();e.stopImmediatePropagation();e.preventDefault();}};addEventListener('keydown',key,true);
    D={pan,key,st};draw();preview();}
  const _st=selTools;selTools=function(P){const v=_st.apply(this,arguments);const b=P.querySelector('.btns');if(b&&S.selA){const x=uiBtn('內容感知填色…',open,'像「移除圈起來的東西」，但可以自己用筆刷挑要從哪裡取樣（綠色），結果可以放在新圖層');const f=[...b.children].find(c=>c.textContent==='移除圈起來的東西');if(f)f.after(x);else b.append(x);}return v;};
  /* 指令：矩形都是畫布座標 */
  const rectB=(l,r)=>{const P=[[r[0],r[1]],[r[0]+r[2],r[1]],[r[0],r[1]+r[3]],[r[0]+r[2],r[1]+r[3]]].map(p=>docToBmp(l,{x:p[0],y:p[1]}));const xs=P.map(p=>p.x),ys=P.map(p=>p.y);return[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];};
  reg('image.contentFill','內容感知填色：補掉選取範圍，可以指定從哪裡取樣（不是 AI）','layer, sample（auto 四周／ring 緊貼一圈／all 整張）, include（[[x,y,w,h]] 畫布座標，加取樣）, exclude（[[x,y,w,h]] 不要從這裡取樣）, output（new 新圖層／cur 改這層，預設 cur）, quality（900／1400）',a=>{
    const l=a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();const H=holeOf(l);const allow=defaultAllow(l,H,a.sample||'auto'),c=allow.getContext('2d');
    for(const r of a.include||[]){const q=rectB(l,r);c.fillStyle='#fff';c.fillRect(...q);}for(const r of a.exclude||[]){const q=rectB(l,r);c.clearRect(...q);}c.globalCompositeOperation='destination-out';c.drawImage(H.m,0,0);
    const R=run(l,H,allow,+a.quality||900),n=apply(l,R,a.output==='new'?'new':'cur');S._lbl='內容感知填色';return{layer:n.id,output:a.output==='new'?'new':'cur'};});
  reg('image.contentFillPanel','打開內容感知填色視窗','',()=>{open();return{nocommit:true,result:!!D};});
  window.psContentFill={open,run,defaultAllow,holeOf,get state(){return D&&D.st;}};
})();
/* v375 拷貝／貼上圖層樣式＋選取範圍：邊框、選取相似、依顏色擴大（像選取選單的「修改＞邊框」「連續」「相似」）。
   圖層樣式＝陰影 sh、描邊 ol、其他效果 fx、混合範圍 bif、混合模式 blend、不透明度 opacity（跟 Photoshop 拷貝圖層樣式一樣含混合選項）。
   選取相似／依顏色擴大：合成畫面，把選到的顏色記在 64 階的顏色格子裡，照「魔術棒容差」往外擴，再挑整張（相似）或只挑跟選取連在一起的（擴大）。 */
(function(){
  if(typeof reg!=='function')return;let CLIP=null;
  const KEYS=['sh','ol','fx','bif','blend','opacity'];
  const jc=v=>v==null?v:JSON.parse(JSON.stringify(v));
  const hasStyle=l=>!!(l&&((l.sh&&l.sh.on)||(l.ol&&l.ol.on)||(l.fx&&Object.values(l.fx).some(o=>o&&o.on))||l.bif||(l.blend&&l.blend!=='source-over'&&l.blend!=='normal')||(l.opacity!=null&&l.opacity<1)));
  function lay(id){const l=id==null?S.layers.find(x=>x.id===S.sel):S.layers.find(x=>x.id===id||x.name===id);if(!l)throw new Error('找不到圖層');return l;}
  function copy(id){const l=lay(id);if(l.type==='adjust'||l.type==='group')throw new Error('調整圖層、群組沒有圖層樣式可以拷貝');CLIP={};for(const k of KEYS)CLIP[k]=jc(l[k]);CLIP.from=l.name;return{from:l.name,has:hasStyle(l)};}
  function targets(ids){const a=(ids&&ids.length?ids.map(i=>lay(i)):selLayers()).filter(l=>l&&l.type!=='adjust'&&l.type!=='group');if(!a.length)throw new Error('請先選要貼上的圖層（調整圖層、群組不行）');return a;}
  function paste(ids){if(!CLIP)throw new Error('還沒有拷貝圖層樣式（先在有樣式的圖層按「拷貝樣式」）');const a=targets(ids);for(const l of a){for(const k of KEYS){if(CLIP[k]===undefined)continue;if(CLIP[k]==null)delete l[k];else l[k]=jc(CLIP[k]);}if(!l.sh)l.sh={on:false,color:'#000000',alpha:.5,blur:16,x:0,y:8};if(!l.ol)l.ol={on:false,color:'#ffffff',w:8};if(!l.fx)l.fx={};}
    S._lbl='貼上圖層樣式';dirty();return{n:a.length,from:CLIP.from};}
  function clear(ids){const a=targets(ids);for(const l of a){l.sh={...l.sh,on:false};l.ol={...l.ol,on:false};l.fx={};delete l.bif;l.blend='source-over';l.opacity=1;}S._lbl='清除圖層樣式';dirty();return{n:a.length};}
  /* 選取 */
  function selA8(){if(!S.selA)throw new Error('請先選一塊');const cv=selToCv(),d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,n=cv.width*cv.height,m=new Uint8Array(n);for(let i=0;i<n;i++)m[i]=d[i*4+3];return m;}
  function maskCv(m,W,H){const cv=mk(W,H),c=cv.getContext('2d'),id=c.createImageData(W,H),d=id.data;for(let i=0;i<m.length;i++){d[i*4]=d[i*4+1]=d[i*4+2]=255;d[i*4+3]=m[i];}c.putImageData(id,0,0);return cv;}
  function border(w){if(!S.selA)throw new Error('請先選一塊');w=clamp(Math.round(+w||10),1,200);const src=selToCv(),W=src.width,H=src.height,c=mk(W,H).getContext('2d');c.filter='blur('+(w/2)+'px)';c.drawImage(src,0,0);c.filter='none';
    const d=c.getImageData(0,0,W,H).data,m=new Uint8Array(W*H);for(let i=0;i<m.length;i++){const a=d[i*4+3];m[i]=a>=6&&a<=249?255:0;}
    const o=mk(W,H),oc=o.getContext('2d');oc.filter='blur(1px)';oc.drawImage(maskCv(m,W,H),0,0);oc.filter='none';return setMaskSel(o,'已改成邊框 '+w+' 像素（只選邊上那一圈）');}
  function colorGrid(img,m,tol){const Q=4,N=64,g=new Uint8Array(N*N*N),d=img;let any=0;for(let i=0;i<m.length;i++)if(m[i]>127&&d[i*4+3]>0){g[(d[i*4]>>2)*N*N+(d[i*4+1]>>2)*N+(d[i*4+2]>>2)]=1;any=1;}if(!any)throw new Error('選取範圍裡沒有看得到的顏色');
    const r=Math.ceil(tol/Q);if(r>0){const t=new Uint8Array(g.length);const pass=(src,dst,stride,step)=>{for(let a=0;a<N;a++)for(let b=0;b<N;b++){const base=a*stride[0]+b*stride[1];/* 一維最大值擴張：往前往後 r 格 */for(let k=0;k<N;k++){let v=0;for(let j=Math.max(0,k-r);j<=Math.min(N-1,k+r);j++)if(src[base+j*step]){v=1;break;}dst[base+k*step]=v;}}};
      pass(g,t,[N*N,N],1);pass(t,g,[N*N,1],N);pass(g,t,[N,1],N*N);g.set(t);}return g;}
  function similar(o){o=o||{};const W=S.doc.w,H=S.doc.h;if(W*H>60e6)throw new Error('這張圖太大了，請先縮小再試');const tol=num(o.tol,0,255,S.tol),m=selA8(),cv=mk(W,H);renderDoc(cv,1,false);const d=cv.getContext('2d').getImageData(0,0,W,H).data,g=colorGrid(d,m,tol),N=64;
    const inG=i=>d[i*4+3]>0&&g[(d[i*4]>>2)*N*N+(d[i*4+1]>>2)*N+(d[i*4+2]>>2)];const out=new Uint8Array(W*H);
    if(o.contiguous){const q=new Int32Array(W*H);let h=0,t=0;for(let i=0;i<W*H;i++)if(m[i]>127){out[i]=255;q[t++]=i;}
      while(h<t){const i=q[h++],x=i%W,y=(i-x)/W;for(const j of[x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1])if(j>=0&&!out[j]&&inG(j)){out[j]=255;q[t++]=j;}}}
    else for(let i=0;i<W*H;i++)out[i]=m[i]>127||inG(i)?255:m[i];
    let n=0;for(let i=0;i<out.length;i++)if(out[i]>127)n++;setMaskSel(maskCv(out,W,H),(o.contiguous?'已依顏色擴大':'已選取整張圖裡相似的顏色')+'（容差 '+tol+'）');return{coverage:+(n/(W*H)*100).toFixed(2),tol};}
  reg('layer.copyStyle','拷貝圖層樣式（陰影、描邊、光暈、斜角、疊加、混合模式、不透明度、混合範圍）','layer（可省略＝目前圖層）',a=>({nocommit:true,result:copy(a&&a.layer)}));
  reg('layer.pasteStyle','把拷貝的圖層樣式貼到選取的圖層（可以一次選很多個）','layers（id 陣列，可省略＝選取的圖層）',a=>paste(a&&a.layers));
  reg('layer.clearStyle','清除圖層樣式（效果全部關掉，混合模式變一般、不透明度 100%）','layers（可省略＝選取的圖層）',a=>clear(a&&a.layers));
  reg('select.border','選取範圍改成邊框：只選邊上那一圈','width（像素，1-200）',a=>{border(a&&a.width);});
  reg('select.similar','選取相似：整張圖裡跟選取範圍裡顏色相近的地方都選起來（不管有沒有相連）','tol（容差 0-255，可省略＝魔術棒容差）',a=>similar({tol:a&&a.tol}));
  reg('select.growColor','依顏色擴大：往外選到相連、顏色相近的地方','tol（容差 0-255）',a=>similar({tol:a&&a.tol,contiguous:true}));
  /* 介面 */
  const _st=selTools;selTools=function(P){_st.apply(this,arguments);if(!S.selA)return;const b=el('div','btns');const go=f=>()=>{try{f();commit();}catch(e){toast(e.message);}};
    b.append(uiBtn('邊框',go(()=>border(S.modPx||5)),'只選邊上那一圈（寬度＝上面的像素）'),uiBtn('依顏色擴大',go(()=>similar({contiguous:true})),'往外選到相連、顏色相近的地方（容差＝魔術棒容差）'),uiBtn('選取相似',go(()=>similar({})),'整張圖裡跟選到的顏色相近的地方都選起來'));P.append(b);};
  const _fx=fxSection;fxSection=function(P,l){const b=el('div','btns');b.className='btns styClip';
    b.append(uiBtn('拷貝樣式',()=>{try{const r=copy(l.id);toast(r.has?'已拷貝「'+l.name+'」的圖層樣式':'這一層沒有樣式，貼上會把別層的樣式清掉');buildProps();}catch(e){toast(e.message);}},'拷貝陰影、描邊、光暈等效果和混合模式、不透明度'),
      uiBtn('貼上樣式',()=>{try{const r=paste();commit();buildProps();toast('已把「'+r.from+'」的樣式貼到 '+r.n+' 個圖層');}catch(e){toast(e.message);}},CLIP?'貼上「'+CLIP.from+'」的樣式（可以先選很多個圖層）':'先在有樣式的圖層按「拷貝樣式」'),
      uiBtn('清除樣式',()=>{try{const r=clear();commit();buildProps();toast('已清除 '+r.n+' 個圖層的樣式');}catch(e){toast(e.message);}},'效果全部關掉，混合模式變一般、不透明度 100%'));
    const res=_fx.apply(this,arguments);const h=[...P.querySelectorAll('h4')].reverse().find(x=>/圖層樣式/.test(x.textContent));if(h)h.after(b);else P.append(b);return res;};
  window.psStyleSel={copy,paste,clear,border,similar,get clip(){return CLIP;}};
})();
/* v381 色相／飽和度：只調某個顏色＋在畫面上拖（像影像軟體色相飽和度的「編輯範圍」和目標調整工具，做法自己寫）。
   資料沿用 PSD 讀進來的 p.bands：[開始漸變,完全作用開始,完全作用結束,結束漸變（色相度數）,色相,飽和度,明暗,顏色鍵]，運算是原本 adjustCanvas 的 bandW。 */
(()=>{
  const COLS=[['re','紅色',0],['ye','黃色',60],['gr','綠色',120],['cy','青色',180],['bl','藍色',240],['ma','洋紅',300]];
  const nameOf=k=>(COLS.find(c=>c[0]===k)||[,'自訂'])[1];
  const rangeOf=(c,w)=>{w=w==null?30:w;const h=c-15;return[(h-w+720)%360,(h+720)%360,(h+30+720)%360,(h+30+w+720)%360];};
  const keyOf=q=>{if(q[7])return q[7];const mid=((q[1]+((q[2]-q[1]+360)%360)/2)+360)%360;let best=null,bd=1e9;for(const c of COLS){const d=Math.min(Math.abs(mid-c[2]),360-Math.abs(mid-c[2]));if(d<bd){bd=d;best=c[0];}}return bd<=20?best:null;};
  const isHs=l=>l&&l.type==='adjust'&&l.adj&&l.adj.k==='hs';
  function bandOf(l,k){return (l.adj.p.bands||[]).find(q=>keyOf(q)===k)||null;}
  function setBand(l,k,v,live){const p=l.adj.p,B=(p.bands||[]).map(q=>q.slice());let i=B.findIndex(q=>keyOf(q)===k);
    const c=COLS.find(x=>x[0]===k);if(!c)throw new Error('顏色要 red、yellow、green、cyan、blue、magenta（或 紅色、黃色…）');
    let q=i>=0?B[i]:[...rangeOf(c[2]),0,0,0,k];q[7]=k;
    if(v.hue!=null)q[4]=Math.max(-180,Math.min(180,+v.hue));if(v.sat!=null)q[5]=Math.max(-100,Math.min(100,+v.sat));if(v.light!=null)q[6]=Math.max(-100,Math.min(100,+v.light));
    if(v.width!=null){const w=Math.max(5,Math.min(90,+v.width));const r=rangeOf(c[2],w);q[0]=r[0];q[3]=r[3];}
    if(i>=0)B[i]=q;else B.push(q);const B2=B.filter(q=>q[4]||q[5]||q[6]);
    const np={...p};if(B2.length)np.bands=B2;else delete np.bands;l.adj={...l.adj,p:np};
    if(typeof touch==='function')touch(l);else dirty();if(!live){S._lbl='色相／飽和度：'+c[1];commit();}}
  const K2={red:'re',yellow:'ye',green:'gr',cyan:'cy',blue:'bl',magenta:'ma','紅':'re','紅色':'re','黃':'ye','黃色':'ye','綠':'gr','綠色':'gr','青':'cy','青色':'cy','藍':'bl','藍色':'bl','洋紅':'ma',re:'re',ye:'ye',gr:'gr',cy:'cy',bl:'bl',ma:'ma'};
  /* 下面圖層合起來的小圖（取顏色用） */
  function below(l){const v=l.visible;l.visible=false;const k=Math.min(1,600/Math.max(S.doc.w,S.doc.h)),w=Math.max(1,Math.round(S.doc.w*k)),h=Math.max(1,Math.round(S.doc.h*k)),c=mk(w,h);try{renderDoc(c,k);}finally{l.visible=v;}c._k=k;return c;}
  function colorAt(c,x,y){const X=Math.max(0,Math.min(c.width-2,Math.floor(x*c._k)-1)),Y=Math.max(0,Math.min(c.height-2,Math.floor(y*c._k)-1)),d=c.getContext('2d').getImageData(X,Y,3,3).data;let r=0,g=0,b=0,n=0;for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;r+=d[i];g+=d[i+1];b+=d[i+2];n++;}return n?[r/n,g/n,b/n]:[128,128,128];}
  function pickKey(rgb){const[h,s]=rgb2hsl(rgb[0]/255,rgb[1]/255,rgb[2]/255);const H=h*360;let best='re',bd=1e9;for(const c of COLS){const d=Math.min(Math.abs(H-c[2]),360-Math.abs(H-c[2]));if(d<bd){bd=d;best=c[0];}}return{k:best,sat:s};}
  /* 兩條色條：上＝原本、下＝調過之後 */
  function strips(l){const cv=el('canvas');cv.width=464;cv.height=36;cv.style.cssText='width:232px;height:18px;display:block;border-radius:4px;margin:4px 0 2px';
    const x=cv.getContext('2d'),im=x.createImageData(464,36),d=im.data,p=l.adj.p,BD=p.bands&&p.bands.length?p.bands:null,k=S.hsCol;
    for(let X=0;X<464;X++){const h=X/464;const[r0,g0,b0]=hsl2rgb(h,1,.5);let hh=h+(p.hue||0)/360,ss=1,ll=.5;
      if(BD)for(const q of BD){const w=bandW(h,q);hh+=q[4]/360*w;}const[r1,g1,b1]=hsl2rgb(((hh%1)+1)%1,ss,ll);
      const sel=k&&k!=='all'&&bandOf(l,k)?bandW(h,bandOf(l,k)):k&&k!=='all'?bandW(h,[...rangeOf(COLS.find(c=>c[0]===k)[2])]):0;
      for(let Y=0;Y<36;Y++){const i=(Y*464+X)*4;const top=Y<16,mid=Y>=16&&Y<20;const[r,g,b]=top?[r0,g0,b0]:[r1,g1,b1];
        d[i]=mid?(sel?255*sel:40):r*255;d[i+1]=mid?(sel?220*sel:40):g*255;d[i+2]=mid?(sel?80*sel:40):b*255;d[i+3]=255;}}
    x.putImageData(im,0,0);return cv;}
  let pick=false;
  const _as=adjSection;adjSection=function(P,l){const n0=P.children.length;const r=_as.apply(this,arguments);if(!isHs(l)||l.adj.p.cz)return r;
    const added=[...P.children].slice(n0);S.hsCol=S.hsCol||'all';const k=S.hsCol;
    for(const e of added){const lb=e.querySelector&&e.querySelector(':scope>label');if(k!=='all'&&e.classList&&e.classList.contains('row')&&lb&&['色相','飽和度','明暗'].includes(lb.textContent))e.style.display='none';
      if(e.tagName==='P'&&/從 PSD 帶進來時，還有只調某些顏色/.test(e.textContent))e.style.display='none';if(e.tagName==='BUTTON'&&/清掉只調某些顏色/.test(e.textContent))e.style.display='none';}
    const box=el('div','hsEd');box.style.cssText='margin:6px 0 8px';
    const s=el('select');s.id='hsCol';const o0=el('option','','全圖');o0.value='all';s.append(o0);
    COLS.forEach(([kk,n])=>{const q=bandOf(l,kk),o=el('option','',n+(q&&(q[4]||q[5]||q[6])?' ●':''));o.value=kk;s.append(o);});
    const other=(l.adj.p.bands||[]).filter(q=>!keyOf(q));if(other.length){const o=el('option','','PSD 自訂範圍（'+other.length+'）');o.disabled=true;s.append(o);}
    s.value=k;s.onchange=()=>{S.hsCol=s.value;s.blur();buildProps();};box.append(uiRow('調整範圍',s));
    const pk=uiBtn(pick?'✓ 在畫面上拖（點顏色後左右拖）':'在畫面上拖（左右＝飽和度，Ctrl＝色相）',()=>{pick=!pick;toast(pick?'在畫面上按住要調的顏色左右拖：往右更鮮豔、往左更淡；按住 Ctrl 拖改色相':'已關掉在畫面上拖');buildProps();},'像目標調整工具：點畫面上的顏色，自動切到那個顏色的範圍');pk.id='hsPick';box.append(pk);
    box.append(strips(l));
    if(k!=='all'){const q=bandOf(l,k)||[0,0,0,0,0,0,0];const mkR=(lab,idx,min,max,key)=>{const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const i=el('input');i.type='range';i.min=min;i.max=max;i.value=q[idx]||0;i.dataset.hs=key;const v=el('span','val',String(q[idx]||0));
        i.oninput=()=>{v.textContent=i.value;setBand(l,k,{[key]:+i.value},true);};i.onchange=()=>{setBand(l,k,{[key]:+i.value});buildProps();};w.append(i,v);return uiRow(lab,w);};
      box.append(mkR('色相',4,-180,180,'hue'),mkR('飽和度',5,-100,100,'sat'),mkR('明暗',6,-100,100,'light'));
      const cur=bandOf(l,k),wd=cur?Math.round(((cur[1]-cur[0]+360)%360)):30;const w=el('span');w.style.cssText='display:flex;align-items:center;gap:6px';const wi=el('input');wi.type='range';wi.min=5;wi.max=90;wi.value=wd;wi.dataset.hs='width';const wv=el('span','val',wd+'°');
      wi.oninput=()=>{wv.textContent=wi.value+'°';if(bandOf(l,k))setBand(l,k,{width:+wi.value},true);};wi.onchange=()=>{if(bandOf(l,k)){setBand(l,k,{width:+wi.value});buildProps();}};w.append(wi,wv);box.append(uiRow('邊緣漸變',w));
      box.append(uiBtn('這個顏色歸零',()=>{setBand(l,k,{hue:0,sat:0,light:0});buildProps();}));}
    if((l.adj.p.bands||[]).length)box.append(uiBtn('全部顏色歸零',()=>{const np={...l.adj.p};delete np.bands;l.adj={...l.adj,p:np};S._lbl='色相／飽和度：顏色歸零';commit();buildProps();}));
    const tip=added.find(e=>e.tagName==='P');if(tip)tip.after(box);else P.append(box);return r;};
  view.parentNode.addEventListener('pointerdown',e=>{if(!pick||e.button!==0||e.target!==view)return;const l=sel();if(!isHs(l)){pick=false;return;}e.stopPropagation();e.preventDefault();
    const d=toDoc(e),c=below(l),rgb=colorAt(c,d.x,d.y),pk=pickKey(rgb);S.hsCol=pk.k;buildProps();const q=bandOf(l,pk.k)||[0,0,0,0,0,0,0],h0=q[4]||0,s0=q[5]||0,cx=e.clientX,ctrl=e.ctrlKey||e.metaKey;
    const mv=ev=>{const dx=ev.clientX-cx;if(ctrl)setBand(l,pk.k,{hue:Math.round(h0+dx*.5)},true);else setBand(l,pk.k,{sat:Math.round(s0+dx*.4)},true);};
    const up=()=>{window.removeEventListener('pointermove',mv,true);window.removeEventListener('pointerup',up,true);setBand(l,pk.k,{},false);buildProps();};
    window.addEventListener('pointermove',mv,true);window.addEventListener('pointerup',up,true);},true);
  reg('adjustLayer.hueColor','色相／飽和度只調某個顏色（例如只讓藍天更藍、只讓綠葉變黃）','layer（不給＝選取的色相／飽和度圖層；沒有就新加一個）, color（red、yellow、green、cyan、blue、magenta 或中文）, hue（-180～180）, sat（-100～100）, light（-100～100）, width（邊緣漸變 5-90 度）, pick（{x,y} 畫布座標＝照那一點的顏色決定 color）, reset（true＝這個顏色歸零；"all"＝全部）, list',a=>{a=a||{};
    let l=a.layer!=null?S.layers.find(q=>q.id===a.layer||q.name===a.layer):sel();
    if(a.list){if(!isHs(l))throw new Error('先選一個色相／飽和度調整圖層');return (l.adj.p.bands||[]).map(q=>({color:keyOf(q)||'custom',name:keyOf(q)?nameOf(keyOf(q)):'自訂',hue:q[4],sat:q[5],light:q[6],width:Math.round((q[1]-q[0]+360)%360)}));}
    if(!isHs(l)){if(a.layer!=null)throw new Error('這不是色相／飽和度調整圖層');l=addAdjust('hs');S.sel=l.id;}
    if(a.reset==='all'){const np={...l.adj.p};delete np.bands;l.adj={...l.adj,p:np};S._lbl='色相／飽和度：顏色歸零';commit();buildProps();return [];}
    let k;if(a.pick){const c=below(l);k=pickKey(colorAt(c,+a.pick.x,+a.pick.y)).k;}else k=K2[String(a.color||'').toLowerCase()]||K2[a.color];
    if(!k)throw new Error('color 要 red、yellow、green、cyan、blue、magenta（或 紅色、黃色…），或用 pick:{x,y}');
    if(a.reset)setBand(l,k,{hue:0,sat:0,light:0});else setBand(l,k,{hue:a.hue,sat:a.sat,light:a.light,width:a.width});
    S.hsCol=k;buildProps();const q=bandOf(l,k);return {layer:l.id,color:k,name:nameOf(k),hue:q?q[4]:0,sat:q?q[5]:0,light:q?q[6]:0};});
  window.psHueColor={setBand,bandOf,keyOf,get pick(){return pick;},set pick(v){pick=!!v;}};
})();
/* ===== v387 匯出圖層成檔案（每一層一個檔，裁掉透明邊，@1x @2x）＋快速匯出 PNG ===== */
(function(){
  const okL=l=>l&&!l.qm&&l.type!=='adjust';
  function targets(which){const top=S.layers.filter(l=>!l.parent);
    if(which==='selected'){const s=selLayers().filter(okL);if(!s.length)throw new Error('請先選要匯出的圖層（可以 Ctrl 點選很多個）');return s;}
    if(which==='all')return S.layers.filter(l=>okL(l)&&l.type!=='group'&&l.visible&&!hiddenByGroup(l)&&!l.clip);
    return top.filter(l=>okL(l)&&l.visible&&!l.clip);}
  /* 這一層要一起畫的：自己、群組的子孫、剪裁在它上面的、上層群組（要開著才畫得出來） */
  function setOf(l){const s=new Set([l.id]);if(l.type==='group')descOf(l).forEach(x=>s.add(x.id));
    const i=S.layers.indexOf(l);for(let j=i+1;j<S.layers.length&&S.layers[j].clip&&S.layers[j].parent===l.parent;j++)s.add(S.layers[j].id);
    let p=l.parent,n=0;while(p&&n++<20){s.add(p);const g=S.layers.find(x=>x.id===p);p=g&&g.parent;}return s;}
  function render(l,k,fmt){k*=outK();const keep=S.layers.map(x=>[x,x.visible]),ob=S.doc.bgOn,set=setOf(l);
    const W=Math.max(1,Math.round(S.doc.w*k)),H=Math.max(1,Math.round(S.doc.h*k));if(W*H>8e7)throw new Error('太大了（'+W+'×'+H+'），請用小一點的倍數');
    const cv=mk(W,H);try{S.layers.forEach(x=>{if(!set.has(x.id))x.visible=false;else if(x.id===l.id||x.type==='group')x.visible=true;});S.doc.bgOn=false;renderDoc(cv,k);}
    finally{keep.forEach(([x,v])=>x.visible=v);S.doc.bgOn=ob;}return cv;}
  function bbox(cv){const W=cv.width,H=cv.height,d=cv.getContext('2d').getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1;
    for(let y=0;y<H;y++){const r=y*W*4;let any=false;for(let x=0;x<W;x++)if(d[r+x*4+3]>2){any=true;if(x<x0)x0=x;if(x>x1)x1=x;}if(any){if(y<y0)y0=y;y1=y;}}
    return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};}
  const MIME={png:'image/png',jpg:'image/jpeg',webp:'image/webp'};
  async function exportLayers(o){o=o||{};const fmt=String(o.format||'png').toLowerCase().replace('jpeg','jpg');if(!MIME[fmt])throw new Error('format 要 png、jpg、webp');
    const which=o.layers?'ids':(o.which||'selected');if(!['selected','top','all','ids'].includes(which))throw new Error('which 要 selected（選取的）、top（最外層每一個）、all（每一層，群組拆開）');
    let ls=which==='ids'?[].concat(o.layers).map(v=>S.layers.find(l=>l.id===v||l.name===v)).filter(okL):targets(which);if(!ls.length)throw new Error('沒有可以匯出的圖層');
    const scales=[].concat(o.scales||o.scale||1).map(Number).filter(v=>v>0&&v<=4);if(!scales.length)throw new Error('scales 要 0.1-4，例如 [1,2]');
    const trim=o.trim!==false,pad=Math.max(0,Math.min(500,+o.pad||0)),used={},files=[],skipped=[],pre=(o.prefix||'').replace(/[\\/:*?"<>|]/g,'_');
    for(const l of ls){let base=pre+String(l.name||'圖層').replace(/[\\/:*?"<>|]/g,'_').slice(0,80);
      if(used[base]){used[base]++;base+='-'+used[base];}else used[base]=1;
      for(const k of scales){const cv=render(l,k,fmt);let r={x:0,y:0,w:cv.width,h:cv.height};
        if(trim){const b=bbox(cv);if(!b){skipped.push(l.name);break;}const p=Math.round(pad*k*outK());r={x:b.x-p,y:b.y-p,w:b.w+p*2,h:b.h+p*2};}
        const out=mk(r.w,r.h),x=out.getContext('2d');if(fmt==='jpg'){x.fillStyle=o.bg||'#ffffff';x.fillRect(0,0,r.w,r.h);}x.drawImage(cv,-r.x,-r.y);
        const q=Math.max(.3,Math.min(1,(o.quality||92)/100)),blob=await new Promise(res=>out.toBlob(res,MIME[fmt],q));
        files.push({name:base+(scales.length>1||k!==1?'@'+(Math.round(k*100)/100)+'x':'')+'.'+fmt,blob,w:r.w,h:r.h,layer:l.id});}}
    if(!files.length)throw new Error('選的圖層都是空的（沒有畫到東西）');
    const info={files:files.map(f=>({name:f.name,w:f.w,h:f.h})),skipped};
    if(o.noDownload){info.blobs=files;return info;}
    if(files.length===1&&o.zip!==true)download(files[0].blob,files[0].name);else download(await rabyZip(files.map(f=>({name:f.name,blob:f.blob}))),(o.name||'圖層')+'.zip');
    toast('已匯出 '+files.length+' 個檔'+(skipped.length?'（'+skipped.length+' 個空圖層跳過）':''));return info;}
  const ST=()=>{try{return Object.assign({which:'selected',fmt:'png',trim:true,pad:0,s:[1],zip:true},JSON.parse(localStorage.getItem('raby_ps_explayers')||'{}'));}catch(e){return{which:'selected',fmt:'png',trim:true,pad:0,s:[1],zip:true};}};
  function ui(){$('#dExp')&&$('#dExp').open&&$('#dExp').close();const st=ST(),d=document.createElement('dialog');d.className='elDlg';
    d.innerHTML='<h3 style="margin:0 0 8px">匯出圖層成檔案</h3><p style="margin:0 0 10px;color:var(--mut);font-size:13px">每一層（或每個群組）存成自己的圖檔，透明的邊會裁掉，給網頁、簡報、App 切圖用。</p>'+
      '<div style="display:grid;grid-template-columns:auto 1fr;gap:8px 12px;align-items:center">'+
      '<span>匯出哪些</span><select class="w"><option value="selected">選取的圖層</option><option value="top">最外層每一個（群組算一個）</option><option value="all">每一層（群組拆開）</option></select>'+
      '<span>格式</span><select class="f"><option value="png">PNG（透明）</option><option value="webp">WebP（透明、檔案小）</option><option value="jpg">JPG（白底）</option></select>'+
      '<span>大小</span><span class="sc">'+[.5,1,2,3].map(v=>'<label style="margin-right:10px"><input type="checkbox" value="'+v+'"> '+v+'x</label>').join('')+'</span>'+
      '<span>透明邊</span><label><input type="checkbox" class="t"> 裁掉（只留有東西的範圍）</label>'+
      '<span>四周留白</span><label><input type="number" class="p" min="0" max="500" style="width:70px"> 像素</label>'+
      '<span>打包</span><label><input type="checkbox" class="z"> 多個檔時打包成一個 ZIP</label></div>'+
      '<div class="ls" style="margin-top:10px;max-height:160px;overflow:auto;font-size:12px;color:var(--mut)"></div>'+
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="c">取消</button><button class="pri ok">匯出</button></div>';
    document.body.append(d);const q=s=>d.querySelector(s);q('.w').value=S.multi&&S.multi.size||S.sel!=null?st.which:'top';q('.f').value=st.fmt;q('.t').checked=st.trim;q('.p').value=st.pad;q('.z').checked=st.zip;
    d.querySelectorAll('.sc input').forEach(i=>i.checked=st.s.includes(+i.value));
    const list=()=>{let t='';try{const ls=targets(q('.w').value);t='會匯出 '+ls.length+' 個：'+ls.slice(0,40).map(l=>l.name).join('、')+(ls.length>40?'…':'');}catch(e){t=e.message;}q('.ls').textContent=t;};
    q('.w').onchange=list;list();q('.c').onclick=()=>{d.close();d.remove();};
    q('.ok').onclick=async()=>{const s=[...d.querySelectorAll('.sc input:checked')].map(i=>+i.value);const o={which:q('.w').value,format:q('.f').value,trim:q('.t').checked,pad:+q('.p').value||0,scales:s.length?s:[1],zip:q('.z').checked};
      localStorage.setItem('raby_ps_explayers',JSON.stringify({which:o.which,fmt:o.format,trim:o.trim,pad:o.pad,s:o.scales,zip:o.zip}));
      q('.ok').disabled=true;q('.ok').textContent='匯出中…';try{await exportLayers(o);d.close();d.remove();}catch(e){toast(e.message);q('.ok').disabled=false;q('.ok').textContent='匯出';}};
    d.addEventListener('close',()=>d.remove());d.showModal();}
  /* 快速匯出 PNG：選取的圖層，裁邊、1x */
  async function quick(){try{const s=selLayers().filter(okL);if(!s.length)return toast('先選一個圖層（快速匯出＝選取的圖層存成 PNG）');await exportLayers({which:'selected',format:'png',trim:true,scales:[1]});}catch(e){toast(e.message);}}
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.code==='Quote'&&!e.altKey){const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))return;e.preventDefault();e.stopPropagation();quick();}
    else if((e.ctrlKey||e.metaKey)&&e.shiftKey&&e.altKey&&e.code==='KeyW'){e.preventDefault();e.stopPropagation();ui();}},true);
  const ref=$('#eData')||$('#eMulti');if(ref){const b=document.createElement('button');b.id='eLayers';b.textContent='匯出圖層成檔案…';b.title='每一層存成自己的圖檔（裁掉透明邊、@2x），Ctrl+Alt+Shift+W；快速匯出選取的圖層 PNG：Ctrl+Shift+\'';b.onclick=ui;ref.after(b);}
  window.psExportLayers={exportLayers,ui,quick};
  reg('export.layers','匯出圖層成檔案（每層一個檔）','which（selected、top、all）或 layers（id／名稱陣列）, format（png、jpg、webp）, scales（例如 [1,2]）, trim（預設 true）, pad, prefix, quality, zip, name, noDownload',a=>exportLayers(a));
  reg('export.layersPanel','打開「匯出圖層成檔案」視窗','',()=>{ui();return{nocommit:true,result:true};});
})();

/* ============ v393 自己定義筆刷（像「定義筆刷預設集」：選一塊圖變成筆尖） ============
   筆尖存在 localStorage raby-ps-brushtips＝[{id:'u_…',name,s 邊長,a base64 透明度}]（192×192，最多 16 個，所有文件共用）。
   做法：有選取範圍＝合起來的畫面（含背景）裁選取外框、照選取遮住；沒有＝目前圖片圖層自己（不含背景）。
   mode auto：來源有明顯透明＝照透明度，否則照深淺（黑＝畫得最濃、白＝不畫，跟影像軟體一樣）；dark／alpha 可指定。 */
(function(){
  const KEY='raby-ps-brushtips',N=192,MAX=16,CV=new Map();let LIST=[];
  const D=window.psBrushDyn,TIPS=D.TIPS;
  const b64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);};
  const unb64=t=>{const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};
  function build(t){const n=t.s||N,a=unb64(t.a),c=mk(n,n),x=c.getContext('2d'),id=x.createImageData(n,n),d=id.data;for(let i=0;i<n*n;i++){d[i*4]=d[i*4+1]=d[i*4+2]=255;d[i*4+3]=a[i]||0;}x.putImageData(id,0,0);CV.set(t.id,c);TIPS[t.id]='★ '+t.name;}
  function load(){try{LIST=JSON.parse(localStorage.getItem(KEY)||'[]')||[];}catch(e){LIST=[];}LIST.forEach(t=>{try{build(t);}catch(e){}});}
  function persist(){try{localStorage.setItem(KEY,JSON.stringify(LIST));}catch(e){throw new Error('這台電腦的瀏覽器空間不夠，請先刪掉幾個自己的筆刷');}}
  load();
  function source(a){a=a||{};let cv,box;
    if(a.x!=null&&a.w!=null){box={x:Math.round(a.x),y:Math.round(a.y),w:Math.round(a.w),h:Math.round(a.h)};cv=mk(S.doc.w,S.doc.h);renderDoc(cv,1);return{cv,box,sel:false};}
    if(S.selA){const b=selBounds();box={x:Math.floor(b.x),y:Math.floor(b.y),w:Math.ceil(b.w),h:Math.ceil(b.h)};cv=mk(S.doc.w,S.doc.h);renderDoc(cv,1);const c=cv.getContext('2d');c.globalCompositeOperation='destination-in';c.drawImage(selToCv(),0,0);return{cv,box,sel:true};}
    const l=sel();if(!l||!boxy(l))throw new Error('請先框選一塊，或選一個圖片／文字／形狀圖層');
    cv=mk(S.doc.w,S.doc.h);drawLayer(cv.getContext('2d'),{...l,opacity:1,blend:'source-over'},1);return{cv,box:{x:0,y:0,w:S.doc.w,h:S.doc.h},sel:false,layer:l.name};}
  function define(a){a=a||{};const src=source(a);let{x,y,w,h}=src.box;x=Math.max(0,x);y=Math.max(0,y);w=Math.min(S.doc.w-x,w);h=Math.min(S.doc.h-y,h);if(w<2||h<2)throw new Error('範圍太小');
    let d=src.cv.getContext('2d').getImageData(x,y,w,h).data;{let ax0=w,ay0=h,ax1=-1,ay1=-1;for(let i=0;i<w*h;i++)if(d[i*4+3]>8){const X=i%w,Y=(i/w)|0;if(X<ax0)ax0=X;if(X>ax1)ax1=X;if(Y<ay0)ay0=Y;if(Y>ay1)ay1=Y;}
      if(ax1<0)throw new Error('這塊是透明的，畫不出東西');x+=ax0;y+=ay0;w=ax1-ax0+1;h=ay1-ay0+1;d=src.cv.getContext('2d').getImageData(x,y,w,h).data;}
    const n=w*h;let tr=0;for(let i=0;i<n;i++)if(d[i*4+3]<128)tr++;
    const mode=a.mode&&a.mode!=='auto'?a.mode:(tr/n>.08?'alpha':'dark');if(mode!=='alpha'&&mode!=='dark')throw new Error('mode 只能是 auto、dark、alpha');
    const al=new Uint8ClampedArray(n);let x0=w,y0=h,x1=-1,y1=-1;
    for(let i=0;i<n;i++){const A=d[i*4+3]/255;let v=mode==='alpha'?A:A*(1-(.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2])/255);v=Math.round(v*255);if(a.invert)v=Math.round(A*255)-v;al[i]=v;if(v>8){const X=i%w,Y=(i/w)|0;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;}}
    if(x1<0)throw new Error(mode==='dark'?'這塊幾乎是白的，畫不出東西（筆刷照深淺：黑＝最濃）':'這塊是透明的，畫不出東西');
    const cw=x1-x0+1,ch=y1-y0+1,t=mk(cw,ch),tc=t.getContext('2d'),id=tc.createImageData(cw,ch);
    for(let Y=0;Y<ch;Y++)for(let X=0;X<cw;X++){const o=(Y*cw+X)*4;id.data[o]=id.data[o+1]=id.data[o+2]=255;id.data[o+3]=al[(Y+y0)*w+X+x0];}tc.putImageData(id,0,0);
    const sq=mk(N,N),sx=sq.getContext('2d'),k=(N-8)/Math.max(cw,ch);sx.imageSmoothingQuality='high';sx.drawImage(t,(N-cw*k)/2,(N-ch*k)/2,cw*k,ch*k);
    const sd=sx.getImageData(0,0,N,N).data,A=new Uint8Array(N*N);for(let i=0;i<N*N;i++)A[i]=sd[i*4+3];
    let name=String(a.name||'').trim().slice(0,20);if(!name){let i=LIST.length+1;while(LIST.some(q=>q.name==='我的筆刷 '+i))i++;name='我的筆刷 '+i;}
    const old=LIST.find(q=>q.name===name);if(!old&&LIST.length>=MAX)throw new Error('自己的筆刷最多 '+MAX+' 個，請先刪掉幾個');
    const id2='u_'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36),rec={id:id2,name,s:N,a:b64(A)};
    const prev=LIST.slice();if(old)LIST[LIST.indexOf(old)]=rec;else LIST.push(rec);try{persist();}catch(e){LIST=prev;throw e;}
    if(old){CV.delete(old.id);delete TIPS[old.id];if(D.BD.tip===old.id){D.BD.tip=id2;D.save();}}build(rec);
    if(a.use!==false){const BD=D.BD;Object.assign(BD,{on:true,tip:id2,name:'custom',sp:a.spacing!=null?+a.spacing:BD.sp>60?BD.sp:25,dir:false,ang:0,rnd:100});D.save();D.syncUI();}
    return{id:id2,name,mode,size:[cw,ch],replaced:!!old,count:LIST.length};}
  function remove(name){const i=LIST.findIndex(q=>q.id===name||q.name===name);if(i<0)throw new Error('沒有這個自己的筆刷：'+name);const t=LIST[i];LIST.splice(i,1);persist();CV.delete(t.id);delete TIPS[t.id];const BD=D.BD;if(BD.tip===t.id){BD.tip='round';D.save();}D.syncUI();return{removed:t.name,count:LIST.length};}
  window.psBrushTips={put:(id,name,cv)=>{CV.set(id,cv);TIPS[id]='◆ '+name;},cv:id=>CV.get(id)||null,list:()=>LIST.map(t=>({id:t.id,name:t.name})),define,remove};
  /* 介面：上方筆刷選項「定義筆刷…」、設定面板裡的「＋ 從選取範圍做筆刷」「刪掉這個筆刷」 */
  async function defineUI(){const r=await rabyAsk('筆刷名字（有框選範圍＝用框住的畫面；沒有＝用目前這層。黑＝畫得最濃，透明的圖照形狀）','');if(r==null)return;
    try{const o=define({name:r});toast('已做好筆刷「'+o.name+'」並換上（'+(o.mode==='alpha'?'照形狀':'照深淺')+'），調間距、散佈在「設定…」');}catch(e){toast(e.message);}}
  const box=$('#bdOpt');if(box&&!$('#bdDef')){const bt=el('button');bt.id='bdDef';bt.textContent='定義筆刷…';bt.title='把框選的一塊（或目前這層）變成筆尖：黑＝最濃、白＝不畫';bt.onclick=defineUI;box.append(bt);}
  new MutationObserver(()=>{const p=document.querySelector('.bdPan');if(!p||p.querySelector('.bdUser'))return;const r=el('div','bdUser');r.style.cssText='display:flex;gap:6px;margin-top:6px;flex-wrap:wrap';
    r.innerHTML='<button class="bdUDef">＋ 從選取範圍做筆刷</button><button class="bdUDel">刪掉這個自己的筆刷</button>';const tip=p.querySelector('#bdTip');(tip.closest('div')||p).after(r);
    const sync=()=>{r.querySelector('.bdUDel').hidden=!String(D.BD.tip).startsWith('u_');};sync();tip.addEventListener('change',sync);
    r.querySelector('.bdUDef').onclick=async()=>{await defineUI();if(p.isConnected){const s=p.querySelector('#bdTip');s.innerHTML=Object.entries(TIPS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');s.value=D.BD.tip;sync();}};
    r.querySelector('.bdUDel').onclick=async()=>{const t=LIST.find(q=>q.id===D.BD.tip);if(!t)return;if(!await rabyConfirm('刪掉筆刷「'+t.name+'」？'))return;remove(t.id);const s=p.querySelector('#bdTip');s.innerHTML=Object.entries(TIPS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');s.value=D.BD.tip;sync();toast('已刪掉');};
  }).observe(document.body,{childList:true});
  reg('brush.define','把框選的一塊（或目前這層）變成筆尖（自己的筆刷，存在這台電腦）','name（同名＝取代）, mode（auto／dark 照深淺／alpha 照透明）, invert, x, y, w, h（不給＝目前選取範圍或目前圖層）, spacing, use（false＝做好不換上）',a=>({nocommit:true,result:define(a)}));
  reg('brush.tips','列出自己定義的筆刷','',()=>({nocommit:true,result:LIST.map(t=>({id:t.id,name:t.name}))}));
  reg('brush.deleteTip','刪掉一個自己定義的筆刷','name 或 id',a=>({nocommit:true,result:remove(a.name||a.id)}));
})();

/* v399 選取焦點區域（像「選取 > 焦點區域」）：清楚（有對焦）的地方細節多、亮度變化大，模糊的背景變化小。
   縮小圖（長邊 900）上算每點的拉普拉斯平方，附近平均（約長邊 1.2%）當清楚程度，log 後用 Otsu 切，range 往清楚／模糊那邊移，
   留大塊、補被包住的洞（臉頰、衣服這種平的地方雖然沒紋理也算進來），放大後用 rabySubject.refine 貼齊照片的邊。不是 AI。 */
(function(){
  function boxBlur(src,w,h,r){const tmp=new Float32Array(w*h),out=new Float32Array(w*h),n=2*r+1;
    for(let y=0;y<h;y++){let s=0;const o=y*w;for(let x=-r;x<=r;x++)s+=src[o+Math.min(w-1,Math.max(0,x))];for(let x=0;x<w;x++){tmp[o+x]=s/n;s+=src[o+Math.min(w-1,x+r+1)]-src[o+Math.max(0,x-r)];}}
    for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=tmp[Math.min(h-1,Math.max(0,y))*w+x];for(let y=0;y<h;y++){out[y*w+x]=s/n;s+=tmp[Math.min(h-1,y+r+1)*w+x]-tmp[Math.max(0,y-r)*w+x];}}return out;}
  function focusMask(full,o){o=o||{};const range=o.range!=null?+o.range:50,noise=o.noise!=null?+o.noise:20;
    const W=full.width,H=full.height,k=Math.min(1,900/Math.max(W,H)),w=Math.max(16,Math.round(W*k)),h=Math.max(16,Math.round(H*k)),N=w*h;
    const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingQuality='high';if(noise>0)x.filter=`blur(${(noise/100*1.6).toFixed(2)}px)`;x.drawImage(full,0,0,w,h);x.filter='none';
    const D=x.getImageData(0,0,w,h).data,g=new Float32Array(N);let opaque=0;for(let i=0;i<N;i++){g[i]=.299*D[i*4]+.587*D[i*4+1]+.114*D[i*4+2];if(D[i*4+3]>128)opaque++;}
    if(opaque<N*.05)throw new Error('畫面幾乎是空的');
    const L=new Float32Array(N);for(let yy=1;yy<h-1;yy++)for(let xx=1;xx<w-1;xx++){const i=yy*w+xx,v=4*g[i]-g[i-1]-g[i+1]-g[i-w]-g[i+w];L[i]=v*v;}
    const r=Math.max(2,Math.round(Math.max(w,h)*.012)),E=boxBlur(L,w,h,r),lg=new Float32Array(N);let mn=1e9,mx=-1e9;for(let i=0;i<N;i++){lg[i]=Math.log(E[i]+1);if(lg[i]<mn)mn=lg[i];if(lg[i]>mx)mx=lg[i];}
    if(mx-mn<.8)throw new Error('整張清楚程度都差不多，分不出焦點區域（全部都清楚或全部都糊）');
    /* Otsu */const B=128,hist=new Float64Array(B);for(let i=0;i<N;i++)hist[Math.min(B-1,((lg[i]-mn)/(mx-mn)*B)|0)]++;let sum=0;for(let i=0;i<B;i++)sum+=i*hist[i];let sb=0,wb=0,best=0,bi=B/2;
    for(let i=0;i<B;i++){wb+=hist[i];if(!wb)continue;const wf=N-wb;if(!wf)break;sb+=i*hist[i];const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf);if(v>best){best=v;bi=i;}}
    let thr=mn+(bi+.5)/B*(mx-mn);const span=(mx-mn)*.22;thr-=(range-50)/50*span;
    const lab=new Uint8Array(N);let fg=0;for(let i=0;i<N;i++)if(lg[i]>thr&&D[i*4+3]>128){lab[i]=1;fg++;}
    if(fg<N*.003)throw new Error('找不到清楚的地方，把「範圍」調大一點');
    /* 連通：留大塊、補包住的洞 */
    const comp=val=>{const id=new Int32Array(N).fill(-1),sz=[],tc=[],st=[];for(let i=0;i<N;i++){if(lab[i]!==val||id[i]>=0)continue;const cc=sz.length;let n=0,t=false;id[i]=cc;st.push(i);
      while(st.length){const p=st.pop();n++;const px=p%w,py=(p-px)/w;if(px===0||py===0||px===w-1||py===h-1)t=true;if(px>0&&lab[p-1]===val&&id[p-1]<0){id[p-1]=cc;st.push(p-1);}if(px<w-1&&lab[p+1]===val&&id[p+1]<0){id[p+1]=cc;st.push(p+1);}if(py>0&&lab[p-w]===val&&id[p-w]<0){id[p-w]=cc;st.push(p-w);}if(py<h-1&&lab[p+w]===val&&id[p+w]<0){id[p+w]=cc;st.push(p+w);}}sz.push(n);tc.push(t);}return{id,sz,tc};};
    const A=comp(1),big=Math.max(...A.sz);for(let i=0;i<N;i++)if(lab[i]&&A.sz[A.id[i]]<big*.04)lab[i]=0;
    if(o.fill!==false){const Bc=comp(0);for(let i=0;i<N;i++)if(!lab[i]&&!Bc.tc[Bc.id[i]])lab[i]=1;}
    let share=0;const m=document.createElement('canvas');m.width=w;m.height=h;const mc=m.getContext('2d'),mi=mc.createImageData(w,h);for(let i=0;i<N;i++){if(lab[i]){mi.data[i*4+3]=255;share++;}}mc.putImageData(mi,0,0);
    const out=document.createElement('canvas');out.width=W;out.height=H;const oc=out.getContext('2d');oc.imageSmoothingQuality='high';oc.filter=`blur(${Math.max(.8,1/k)}px)`;oc.drawImage(m,0,0,W,H);oc.filter='none';
    const od=oc.getImageData(0,0,W,H);for(let i=3;i<od.data.length;i+=4){const v=(od.data[i]-96)*255/64;od.data[i]=v<0?0:v>255?255:v;}oc.putImageData(od,0,0);
    if(o.refine!==false)try{rabySubject.refine(full,out,k);}catch(e){}
    return{cv:out,share:share/N};}
  function select(o){o=o||{};const full=mk(S.doc.w,S.doc.h);renderDoc(full,1);const r=focusMask(full,o);let cv=r.cv;
    if(o.invert){const c=mk(S.doc.w,S.doc.h),x=c.getContext('2d');x.fillRect(0,0,c.width,c.height);x.globalCompositeOperation='destination-out';x.drawImage(cv,0,0);cv=c;}
    if(o.add&&S.selA){const c=selToCv();c.getContext('2d').drawImage(cv,0,0);cv=c;}
    setMaskSel(cv,(o.invert?'已選取模糊的背景':'已選取清楚的焦點區域')+`（約 ${Math.round((o.invert?1-r.share:r.share)*100)}%，照清楚程度判斷，不是 AI）`);return{share:+(o.invert?1-r.share:r.share).toFixed(3)};}
  reg('select.focusArea','選取焦點區域：自動選出照片裡對焦清楚的地方（淺景深人像、商品），或反過來選模糊的背景','range（0-100，越大選越多，預設 50）, noise（0-100，雜訊多的照片調大，預設 20）, invert（true＝選模糊的背景）, add（加到目前選取）, fill（false＝不補平的洞）',a=>select(a));
  function ui(){const d=document.createElement('div');d.className='faPanPS';d.style.cssText='position:fixed;right:330px;top:90px;z-index:60;background:var(--panel,#222);color:var(--tx,#eee);border:1px solid var(--line,#444);border-radius:12px;padding:12px;width:250px;box-shadow:0 8px 30px #0008;font-size:13px';
    d.innerHTML='<b>焦點區域</b><div style="opacity:.7;margin:4px 0 8px">選出照片裡對焦清楚的地方（照清楚程度判斷，不是 AI）</div><label>範圍 <input type=range class=faR min=0 max=100 value=50 style="width:100%"></label><label>雜訊多 <input type=range class=faN min=0 max=100 value=20 style="width:100%"></label><label><input type=checkbox class=faI> 反過來（選模糊的背景）</label><div style="display:flex;gap:6px;margin-top:10px"><button class=faC>取消</button><button class=faOk style="flex:1">好</button></div>';
    document.body.append(d);let prev=S.selA?selToCv():null,t=0;const run=()=>{clearTimeout(t);t=setTimeout(()=>{try{select({range:+d.querySelector('.faR').value,noise:+d.querySelector('.faN').value,invert:d.querySelector('.faI').checked});}catch(e){toast(e.message);}},120);};
    d.querySelectorAll('input').forEach(i=>i.oninput=run);d.querySelector('.faOk').onclick=()=>{d.remove();commit();};d.querySelector('.faC').onclick=()=>{d.remove();if(prev)setMaskSel(prev,'回到原本的選取');else{try{CMDS['select.none'].run({});}catch(e){}}};run();}
  window.psFocusArea={mask:focusMask,select,ui};
  const orig=selTools;selTools=function(P){orig(P);const b=P.querySelector('.btns');if(!b)return;const x=uiBtn('焦點區域…',ui,'選出對焦清楚的地方（淺景深人像、商品照），可以反過來選模糊背景');const f=[...b.children].find(e=>e.textContent==='選取天空');if(f)f.after(x);else b.append(x);};
})();

/* v405 編輯智慧型物件內容（像影像軟體「點兩下智慧型物件縮圖＝打開內容」）：在同一個分頁暫時把畫布換成這個物件的內容（原本內容的大小），
   用所有工具改（加字、加圖層、調色、修圖都可以，有自己的復原記錄），上方黃條「完成」＝把內容合起來寫回去，扭曲／透視會用同樣的四個角重新套上；「取消」＝不改。
   內容的圖層會記在物件上（l.so.inner），下次打開還能分層改。編輯中不會自動存檔（避免把內容當成整個文件存掉），完成後才存。 */
(function(){
  let ST=null;const bar=document.createElement('div');bar.id='soBar';
  bar.style.cssText='position:fixed;left:50%;top:92px;transform:translateX(-50%);z-index:60;display:none;align-items:center;gap:10px;background:#3a2f00;color:#ffe066;border:1px solid #806600;border-radius:12px;padding:6px 12px;font-size:13px;box-shadow:0 4px 18px #0008';
  bar.innerHTML='<span class="t"></span><button class="ok pri">完成，寫回去</button><button class="no">取消</button>';document.body.append(bar);
  const _ss=scheduleSave;scheduleSave=function(){if(ST)return;return _ss.apply(this,arguments);};
  function open(l){if(ST)throw new Error('已經在編輯另一個智慧型物件的內容，先按「完成」或「取消」');if(!l)throw new Error('先選一個圖層');if(!l.so)throw new Error('這層不是智慧型物件（先「轉成智慧型物件」）');if(l.locked)throw new Error('這層鎖住了');
    if(S.warp||S.liq||S.pup)throw new Error('先結束目前的扭曲／液化／操控彎曲');
    ST={doc:S.doc,layers:S.layers,hist,hi,sel:S.sel,multi:S.multi,id:l.id,name:l.name,zoom:S.zoom,panX:S.panX,panY:S.panY,selA:S.selA};
    const src=l.so.src,inn=l.so.inner;
    if(inn&&inn.doc&&inn.layers&&inn.doc.w===src.width&&inn.doc.h===src.height){S.doc={...inn.doc};S.layers=inn.layers.map(cp);}
    else{S.doc={w:src.width,h:src.height,bg:'#ffffff',bgOn:false};const c=mk(src.width,src.height);c.getContext('2d').drawImage(src,0,0);
      const L0=newLayer('image',{name:l.name||'內容',bmp:c,x:src.width/2,y:src.height/2,w:src.width,h:src.height});S.layers=[L0];}
    S.doc._soEdit=true;S.sel=S.layers.length?S.layers[S.layers.length-1].id:null;if(S.multi&&S.multi.clear)S.multi.clear();S.selA=null;S.crop=null;
    hist=[];hi=-1;S._lbl='打開智慧型物件內容';commit();fit();dirty();buildLayers();buildProps();
    bar.querySelector('.t').textContent='正在編輯智慧型物件「'+(l.name||'')+'」的內容（'+src.width+'×'+src.height+'）';bar.style.display='flex';return{w:src.width,h:src.height,layers:S.layers.length};}
  function close(apply){if(!ST)throw new Error('現在沒有在編輯智慧型物件的內容');const st=ST;let out=null,inner=null;
    if(S.warp&&window.warpCancel)try{warpCancel();}catch(_){}
    if(apply){out=mk(S.doc.w,S.doc.h);const keepBg=S.doc.bgOn;renderDoc(out,1,keepBg);const d={...S.doc};delete d._soEdit;inner={doc:d,layers:S.layers.map(cp)};}
    ST=null;bar.style.display='none';S.doc=st.doc;S.layers=st.layers;hist=st.hist;hi=st.hi;S.sel=st.id;S.multi=st.multi;S.selA=st.selA;S.zoom=st.zoom;S.panX=st.panX;S.panY=st.panY;S.crop=null;cache.clear();
    const l=S.layers.find(x=>x.id===st.id);
    if(apply&&l&&l.so){const so=l.so,same=out.width===so.src.width&&out.height===so.src.height;
      if(so.pts){const pts=psSmart.mapPts(l),r0=l.bmp.width/Math.max(1e-6,l.w),tmp={...l,bmp:out,mask:null,w:out.width/r0,h:out.height/r0};const w=warpBitmap(tmp,pts);
        l.bmp=w;l.x=tmp.x;l.y=tmp.y;l.w=tmp.w;l.h=tmp.h;l.rot=0;l.flipX=false;l.flipY=false;l.mask=null;
        let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;pts.forEach(p=>{x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);});l.so={src:out,inner,pts:pts.map(p=>({...p})),box:{x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0,h:y1-y0}};}
      else{if(!same){/* 內容的畫布大小改了：照原本的「每單位像素」換算圖層大小 */const k=l.w/Math.max(1,l.bmp.width);l.w=out.width*k;l.h=out.height*k;}
        l.bmp=out;if(l.mask&&(l.mask.width!==out.width||l.mask.height!==out.height))l.mask=null;l.so={...so,src:out,inner};}
      if(l.sf)l.sf=l.sf.map(f=>f.m&&(f.m.width!==l.bmp.width||f.m.height!==l.bmp.height)?{...f,m:null}:f);
      cache.delete(l.id);S._lbl='編輯智慧型物件內容';commit();}
    else{dirty();buildLayers();refreshProps&&refreshProps();if(window.rabyHist)rabyHist.refresh();}
    buildProps();dirty();return{applied:!!(apply&&l),w:out&&out.width,h:out&&out.height};}
  bar.querySelector('.ok').onclick=()=>{try{close(true);toast('已寫回智慧型物件');}catch(e){toast(e.message);}};
  bar.querySelector('.no').onclick=async()=>{if(hi>0&&!(await rabyConfirm('不要剛才的修改？內容會回到打開前的樣子')))return;try{close(false);}catch(e){toast(e.message);}};
  addEventListener('keydown',e=>{if(!ST)return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();bar.querySelector('.ok').click();}},true);
  const _lt=layerThumb;layerThumb=function(l){const c=_lt.apply(this,arguments);if(c&&l&&l.so){c.dataset.soEdit='1';c.addEventListener('dblclick',e=>{e.stopPropagation();try{open(l);}catch(er){toast(er.message);}});}return c;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const P=$('#props');if(!P)return;
    if(ST){const h=el('div','hint');h.style.cssText='background:#3a2f00;color:#ffe066;border-radius:8px;padding:6px 8px;margin:6px 0;font-size:12px';h.textContent='正在編輯智慧型物件的內容：改好按上方「完成，寫回去」（Ctrl+Enter），會照原本的位置、扭曲套回去。';P.prepend(h);return;}
    const l=sel();if(!l||!l.so)return;const hs=[...P.querySelectorAll('h4')].find(h=>h.textContent.startsWith('智慧型物件'));if(!hs)return;const btns=hs.nextElementSibling;if(!btns)return;
    const b=uiBtn('編輯內容…',()=>{try{open(l);}catch(e){toast(e.message);}},'打開這個物件原本的內容（可以加字、加圖層、修圖），改完寫回去；也可以在圖層縮圖點兩下');b.id='bSoEdit';btns.prepend(b);};
  /* 存檔：內容的圖層只在這次編輯期間（重新整理後會變成一張合起來的圖），記在物件上不另外存 */
  window.psSmartEdit={open,close,editing:()=>!!ST};
  const tgt=a=>a&&a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.editContents','打開智慧型物件的內容來改（在同一個畫面，改完用 smartObject.close 寫回去）','layer',a=>open(tgt(a)));
  reg('smartObject.close','結束編輯智慧型物件的內容','apply（true＝寫回去、false＝不要剛才的修改）',a=>{const r=close(!a||a.apply!==false);return{nocommit:true,result:r};});
})();

/* v410 印刷尺寸模式（大圖不 LAG）：畫布照「成品大小」設定，但工作時只用輕量解析度（S.doc.ppi＝工作 ppi），輸出時才照印刷 ppi 重新算：
   字、形狀、鋼筆圖形照大尺寸重新畫（source() 的 RS 跟著倍率，單一圖層暫存最多 4000 萬像素），照片用原檔像素（bmp 一直保留原解析度）。
   超大輸出分塊算（每塊 4096），PDF 用一塊一張 JPG 拼在同一頁（不會一次吃光記憶體）；JPG／PNG 單張只到 16000 像素。輸出前列出解析度不夠的照片。 */
(function(){
  const SIZES=[['A4（21×29.7cm）',210,297],['A3（29.7×42cm）',297,420],['A2（42×59.4cm）',420,594],['A1（59.4×84.1cm）',594,841],['A0（84.1×118.9cm）',841,1189],
    ['海報 60×90cm',600,900],['易拉展 85×200cm',850,2000],['X 展架 60×160cm',600,1600],['展場背板 300×200cm',3000,2000],['帆布 400×300cm',4000,3000],['戶外看板 600×300cm',6000,3000],['名片 9×5.4cm',90,54],['明信片 14.8×10cm',148,100]];
  const docPpi=()=>S.doc.ppi||72,outPpi=()=>S.doc.outPpi||(S.doc.ppi&&S.doc.ppi>=150?S.doc.ppi:150);
  const mmOf=px=>px/docPpi()*25.4;
  /* 工作解析度：長邊至少 2400、最多 8000，而且輸出倍率不超過 4（字和形狀才能照大尺寸畫清楚）*/
  function workLong(longMM,ppi){const out=longMM/25.4*ppi;return Math.round(Math.min(8000,Math.max(2400,out/4,Math.min(out,3000))));}
  function newPrintDoc(a){const w=+a.wmm,h=+a.hmm,ppi=Math.round(+a.ppi||150);if(!(w>=10&&h>=10&&w<=20000&&h<=20000))throw new Error('寬高要在 1～2000 公分之間');if(!(ppi>=50&&ppi<=600))throw new Error('輸出 ppi 要在 50～600 之間');
    const L=Math.max(w,h),wl=a.work?Math.max(800,Math.min(8000,+a.work)):workLong(L,ppi),k=wl/L,W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k));
    if(window.psTabs)psTabs.fresh();S.layers=[];S.sel=null;S.selA=null;S.crop=null;cache.clear();S.noWelcome=true;
    S.doc={w:W,h:H,bg:a.bg||'#ffffff',bgOn:a.transparent?false:true,user:true,ppi:Math.round(W/(w/25.4)*1000)/1000,outPpi:ppi};S._lbl='新增印刷尺寸畫布';commit();buildProps();fit();
    return{w:W,h:H,workPpi:S.doc.ppi,outPpi:ppi,outW:Math.round(w/25.4*ppi),outH:Math.round(h/25.4*ppi)};}
  function setPrint(a){let ppi=docPpi();if(a.wmm||a.hmm){const wm=+a.wmm||(+a.hmm*S.doc.w/S.doc.h);if(!(wm>=10&&wm<=20000))throw new Error('寬高要在 1～2000 公分之間');ppi=S.doc.w/(wm/25.4);}
    const o=a.ppi!=null?Math.round(+a.ppi):outPpi();if(!(o>=50&&o<=600))throw new Error('輸出 ppi 要在 50～600 之間');S.doc={...S.doc,ppi:Math.round(ppi*1000)/1000,outPpi:o};S._lbl='設定印刷尺寸';commit();buildProps();return info(o);}
  function info(o){o=o||outPpi();const k=o/docPpi(),[W,H]=outWH(k);return{wmm:Math.round(mmOf(S.doc.w)*10)/10,hmm:Math.round(mmOf(S.doc.h)*10)/10,workPpi:Math.round(docPpi()*10)/10,outPpi:o,outW:W,outH:H,scale:Math.round(k*1000)/1000,mp:Math.round(W*H/1e5)/10};}
  /* 照片放在畫面上、印出來的解析度 */
  function photoCheck(o){o=o||outPpi();const out=[];const vis=l=>l.visible!==false&&!(typeof hiddenByGroup==='function'&&hiddenByGroup(l));
    for(const l of S.layers){if(l.type!=='image'||!l.bmp||!vis(l))continue;const inch=Math.max(1e-6,l.w/docPpi()),eff=l.bmp.width/inch;out.push({layer:l.id,name:l.name,ppi:Math.round(eff),ok:eff>=o*.75,low:eff<o*.5});}
    return out.sort((a,b)=>a.ppi-b.ppi);}
  /* 用倍率 k 畫一塊（輸出像素座標 tx,ty 開始的 tw×th）*/
  function tile(k,tx,ty,tw,th,white){const cv=mk(tw,th);cv.__ox=tx;cv.__oy=ty;const old=RS;RS=Math.min(8,Math.max(1,Math.round(k*4)/4));
    try{renderDoc0(cv,k,white);}finally{RS=old;}
    if(white){const c=cv.getContext('2d');c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='destination-over';c.fillStyle='#ffffff';c.fillRect(0,0,tw,th);c.globalCompositeOperation='source-over';}return cv;}
  const blobOf=(cv,type,q)=>new Promise(r=>cv.toBlob(r,type,q));
  async function pdfOf(o,prog){const k=o.ppi/docPpi(),[W,H]=outWH(k),T=4096,pw=W/o.ppi*72,ph=H/o.ppi*72;
    const enc=new TextEncoder(),parts=[],offs=[];let len=0;const push=b=>{const u=typeof b==='string'?enc.encode(b):b;parts.push(u);len+=u.length;};
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');const obj=(n,body,bin)=>{offs[n]=len;push(n+' 0 obj\n');push(body);if(bin){push(bin);push('\nendstream');}push('\nendobj\n');};
    const tiles=[];for(let ty=0;ty<H;ty+=T)for(let tx=0;tx<W;tx+=T)tiles.push([tx,ty,Math.min(T,W-tx),Math.min(T,H-ty)]);
    let n=5,cs='';const xo=[];for(let i=0;i<tiles.length;i++){const[tx,ty,tw,th]=tiles[i];const cv=tile(k,tx,ty,tw,th,true);const b=new Uint8Array(await (await blobOf(cv,'image/jpeg',o.quality||.92)).arrayBuffer());cv.width=cv.height=1;
      obj(n,`<< /Type /XObject /Subtype /Image /Width ${tw} /Height ${th} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.length} >>\nstream\n`,b);xo.push(`/T${i} ${n} 0 R`);
      const x=tx/o.ppi*72,y=ph-(ty+th)/o.ppi*72;cs+=`q ${(tw/o.ppi*72).toFixed(4)} 0 0 ${(th/o.ppi*72).toFixed(4)} ${x.toFixed(4)} ${y.toFixed(4)} cm /T${i} Do Q\n`;n++;if(prog)prog(i+1,tiles.length);await new Promise(r=>setTimeout(r,0));}
    const cb=enc.encode(cs);obj(4,`<< /Length ${cb.length} >>\nstream\n`,cb);
    obj(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw.toFixed(3)} ${ph.toFixed(3)}] /Resources << /XObject << ${xo.join(' ')} >> >> /Contents 4 0 R >>`);
    obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
    const xr=len;let s='xref\n0 '+n+'\n0000000000 65535 f \n';for(let i=1;i<n;i++)s+=String(offs[i]).padStart(10,'0')+' 00000 n \n';push(s+`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`);
    const out=new Uint8Array(len);let p=0;for(const u of parts){out.set(u,p);p+=u.length;}const blob=new Blob([out],{type:'application/pdf'});blob.tiles=tiles.length;blob.W=W;blob.H=H;return blob;}
  async function exportPrint(a){a=a||{};const ppi=Math.round(+(a.ppi||outPpi()));if(!(ppi>=30&&ppi<=1200))throw new Error('ppi 要在 30～1200 之間');if(!S.layers.length&&!S.doc.bgOn)throw new Error('畫布上還沒有東西');
    const fmt=a.format||'pdf',k=ppi/docPpi(),[W,H]=outWH(k),name=(a.name||($('#eName')&&$('#eName').value)||'raby-ps')+'-印刷'+ppi+'ppi';
    if(W*H>2.2e9)throw new Error('輸出 '+W+'×'+H+' 太大了（超過 22 億像素），請降低 ppi');let blob,ext;
    if(fmt==='pdf'){blob=await pdfOf({ppi,quality:a.quality},a.onProgress);ext='pdf';}
    else{if(W>16000||H>16000||W*H>1.6e8)throw new Error('輸出 '+W+'×'+H+' 超過單張圖片的上限（16000 像素），請改用 PDF');const type=fmt==='png'?'image/png':'image/jpeg';
      const cv=tile(k,0,0,W,H,type==='image/jpeg');blob=await blobOf(cv,type,a.quality||.92);cv.width=cv.height=1;if(!blob)throw new Error('記憶體不夠，請改用 PDF 或降低 ppi');
      if(type==='image/jpeg'&&window.psSetJpgDpi)blob=await psSetJpgDpi(blob,ppi);ext=fmt==='png'?'png':'jpg';}
    cache.clear();dirty();const r={w:W,h:H,ppi,format:ext,bytes:blob.size,tiles:blob.tiles||1,wmm:Math.round(W/ppi*254)/10,hmm:Math.round(H/ppi*254)/10,lowPhotos:photoCheck(ppi).filter(p=>!p.ok)};
    window.__psPrintLast=blob;if(!a.noDownload)download(blob,name+'.'+ext);return r;}
  /* JPG 寫上 dpi（JFIF 密度），印刷廠打開才是對的尺寸 */
  window.psSetJpgDpi=async(blob,ppi)=>{const b=new Uint8Array(await blob.arrayBuffer());if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF&&b[3]===0xE0&&b[6]===0x4A&&b[7]===0x46){b[13]=1;b[14]=ppi>>8;b[15]=ppi&255;b[16]=ppi>>8;b[17]=ppi&255;}return new Blob([b],{type:'image/jpeg'});};
  window.psPrint={tile,newPrintDoc,workLong,setPrint,info,photoCheck,exportPrint,SIZES};
  reg('doc.newPrint','新增印刷尺寸的畫布（照成品公分設定，工作時用輕量解析度，輸出時才放大）','wmm、hmm（公釐）或 size（現成名稱開頭，例如 A1、展場背板）、ppi（輸出，預設 150）、work（工作長邊像素，不給＝自動）、bg、transparent',
    a=>{a=a||{};if(a.size){const s=SIZES.find(x=>x[0].startsWith(a.size));if(!s)throw new Error('找不到尺寸：'+a.size);a.wmm=a.landscape?Math.max(s[1],s[2]):s[1];a.hmm=a.landscape?Math.min(s[1],s[2]):s[2];}return{nocommit:true,result:newPrintDoc(a)};});
  reg('doc.printSize','設定這張畫布印出來多大、輸出幾 ppi（像素不變）','wmm 或 hmm（公釐）、ppi（輸出）',a=>({nocommit:true,result:setPrint(a||{})}));
  reg('doc.printInfo','看印刷尺寸、輸出像素、照片解析度夠不夠','ppi',a=>({nocommit:true,result:{...info(a&&a.ppi),photos:photoCheck(a&&a.ppi)}}));
  reg('export.print','印刷輸出（照印刷 ppi 重新算，字、形狀放大不糊；超大用 PDF 分塊）','ppi、format（pdf／jpg／png）、quality、name、noDownload',async a=>({nocommit:true,result:await exportPrint(a||{})}));
  /* 介面：新增畫布、匯出視窗都有入口；對話框 */
  function ui(mode){let d=document.querySelector('dialog.prDlg');if(!d){d=document.createElement('dialog');d.className='prDlg';d.style.cssText='width:min(520px,94vw)';document.body.append(d);}
    const cur=info();const isNew=mode==='new';
    d.innerHTML='<h3 style="margin:0 0 8px">'+(isNew?'新增印刷尺寸畫布（大圖）':'印刷大尺寸輸出')+'</h3>'+
      (isNew?'<div class="row"><label>成品大小</label><select class="prS" style="flex:1"><option value="">自訂</option>'+SIZES.map((s,i)=>'<option value="'+i+'">'+s[0]+'</option>').join('')+'</select></div>':'')+
      '<div class="row"><label>寬 × 高</label><input class="prW" type="number" step="0.1" style="width:90px" value="'+(cur.wmm/10)+'"> × <input class="prH" type="number" step="0.1" style="width:90px" value="'+(cur.hmm/10)+'"> 公分'+(isNew?' <button class="prRot" title="直橫對調">⇄</button>':'')+'</div>'+
      '<div class="row"><label>輸出解析度</label><select class="prP"><option value="100">100 ppi（戶外大看板、遠看）</option><option value="150">150 ppi（海報、背板，建議）</option><option value="200">200 ppi</option><option value="300">300 ppi（近看的印刷品、名片）</option></select></div>'+
      (isNew?'':'<div class="row"><label>格式</label><select class="prF"><option value="pdf">PDF（大圖分塊，建議）</option><option value="jpg">JPG</option><option value="png">PNG</option></select></div>')+
      '<div class="prI" style="font-size:12px;line-height:1.6;color:var(--mut,#aaa);margin:8px 0"></div><div class="prBar" style="height:6px;border-radius:3px;background:var(--field,#333);overflow:hidden;display:none"><i style="display:block;height:100%;width:0;background:var(--acc,#ff4d8d)"></i></div>'+
      '<div class="foot" style="display:flex;justify-content:flex-end;gap:6px;margin-top:10px"><button class="prX">取消</button><button class="pri prOk">'+(isNew?'建立':'輸出')+'</button></div>';
    const $$=s=>d.querySelector(s),P=$$('.prP');P.value=isNew?'150':String(outPpi()>=300?300:outPpi()>=200?200:outPpi()<=100?100:150);
    const upd=()=>{const w=+$$('.prW').value*10,h=+$$('.prH').value*10,ppi=+P.value;if(!(w>0&&h>0)){$$('.prI').textContent='請輸入寬高';return;}
      const ow=Math.round(w/25.4*ppi),oh=Math.round(h/25.4*ppi),wl=isNew?workLong(Math.max(w,h),ppi):Math.max(S.doc.w,S.doc.h),ws=isNew?[Math.round(w/Math.max(w,h)*wl),Math.round(h/Math.max(w,h)*wl)]:[S.doc.w,S.doc.h];
      let t='輸出：'+ow+' × '+oh+' 像素（'+Math.round(ow*oh/1e5)/10+' 百萬像素）<br>工作時的畫布：'+ws[0]+' × '+ws[1]+' 像素（操作順，輸出時才放大 '+(ow/ws[0]).toFixed(2)+' 倍）';
      if(!isNew){const low=photoCheck(ppi).filter(p=>!p.ok);if(low.length)t+='<br><b style="color:#f59f00">解析度不夠的照片：</b>'+low.map(p=>p.name+' 約 '+p.ppi+' ppi').join('、')+'（印出來會比較糊，可以換大一點的原圖）';else t+='<br>照片解析度都夠。';
        const f=$$('.prF');if(f&&f.value!=='pdf'&&(ow>16000||oh>16000||ow*oh>1.6e8))t+='<br><b style="color:#ff6b6b">這麼大只能用 PDF</b>';}
      $$('.prI').innerHTML=t;};
    if(isNew){$$('.prS').onchange=()=>{const s=SIZES[+$$('.prS').value];if(s){$$('.prW').value=s[1]/10;$$('.prH').value=s[2]/10;}upd();};$$('.prRot').onclick=()=>{const a=$$('.prW').value;$$('.prW').value=$$('.prH').value;$$('.prH').value=a;upd();};}
    d.querySelectorAll('input,select').forEach(e=>e.addEventListener('input',upd));upd();
    $$('.prX').onclick=()=>d.close();
    $$('.prOk').onclick=async()=>{const w=+$$('.prW').value*10,h=+$$('.prH').value*10,ppi=+P.value;try{
      if(isNew){const r=newPrintDoc({wmm:w,hmm:h,ppi});d.close();if($('#dNew').open)$('#dNew').close();toast('已建立 '+(w/10)+'×'+(h/10)+' 公分的畫布，工作用 '+r.w+'×'+r.h+'，輸出時用 '+ppi+' ppi 放大');return;}
      if(Math.abs(w-cur.wmm)>.5||Math.abs(h-cur.hmm)>.5)setPrint({wmm:w,ppi});else if(ppi!==outPpi())setPrint({ppi});
      const bar=$$('.prBar'),bi=bar.firstChild;bar.style.display='block';$$('.prOk').disabled=true;
      const r=await exportPrint({ppi,format:$$('.prF').value,onProgress:(i,n)=>{bi.style.width=(i/n*100)+'%';}});d.close();
      toast('已輸出 '+r.w+'×'+r.h+'（'+(r.wmm/10)+'×'+(r.hmm/10)+' 公分，'+ppi+' ppi）'+(r.lowPhotos.length?'；有 '+r.lowPhotos.length+' 張照片解析度不夠':''));}catch(e){toast(e.message);$$('.prOk').disabled=false;}};
    if(!d.open)d.showModal();}
  window.psPrint.ui=ui;
  const nf=$('#dNew')&&$('#dNew').querySelector('.foot');if(nf){const b=el('button','','印刷尺寸（大圖）…');b.id='nPrint';b.title='海報、背板、帆布：照公分設定，工作用輕量畫布、輸出時才放大，不會 LAG';b.onclick=()=>ui('new');nf.prepend(b);}
  const ef=$('#dExp')&&$('#dExp').querySelector('.foot');if(ef){const b=el('button','','印刷大尺寸輸出…');b.id='ePrint';b.title='照印刷 ppi 重新算，字和形狀放大不糊；超大用 PDF 分塊';b.onclick=()=>{$('#dExp').close();ui('export');};ef.prepend(b);}
  /* 畫布屬性（沒選圖層）：顯示印刷大小 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);if(S.sel!=null&&S.layers.some(l=>l.id===S.sel))return;const P=$('#props');if(!P||P.querySelector('.prBox'))return;const i=info();
    const box=el('div','prBox');box.style.cssText='margin-top:8px';box.append(el('h4','','印刷尺寸'));const t=el('div','hint');t.style.cssText='font-size:12px;color:var(--mut,#999);margin:2px 0 6px';
    t.textContent='印出來 '+(i.wmm/10)+' × '+(i.hmm/10)+' 公分，輸出 '+i.outPpi+' ppi＝'+i.outW+' × '+i.outH+' 像素';box.append(t);
    const bb=el('div','btns');bb.append(uiBtn('印刷大尺寸輸出…',()=>ui('export'),'照印刷 ppi 重新算'));box.append(bb);P.append(box);};
})();

/* v411 向量智慧型物件（AI 的圖放進 PS 保持向量）：圖片圖層多 `l.vec={svg,w0,h0}`（SVG 原始文字和原本大小）。
   畫面、輸出放大時（RS>1）直接用 SVG 照需要的大小重新畫（source() 包一層），所以放大、印刷大尺寸輸出都不糊；bmp 留一張高解析的點陣當備用（縮圖、濾鏡、遮罩）。
   在上面用筆刷、扭曲等改了像素（bmp 換掉了）就變回一般圖片（會提示）。「在 AI 中編輯…」＝送到 AI 新分頁，AI 按「完成，送回 PS」用 BroadcastChannel 更新這一層（位置、縮放照留）。 */
(function(){
  const VI=new Map(),VB=new Map(),VC=new Map();
  const url=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  function sizeOf(svg){const d=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;if(!d||d.nodeName!=='svg')throw new Error('不是有效的 SVG');
    const vb=(d.getAttribute('viewBox')||'').split(/[\s,]+/).map(Number);let w=parseFloat(d.getAttribute('width')),h=parseFloat(d.getAttribute('height'));
    if(!(w>0))w=vb.length===4&&vb[2]>0?vb[2]:1000;if(!(h>0))h=vb.length===4&&vb[3]>0?vb[3]:1000;return[w,h];}
  function loadImg(svg){let v=VI.get(svg);if(v)return v.p;const img=new Image();v={img,ok:false};v.p=new Promise((res,rej)=>{img.onload=()=>{v.ok=true;res(img);if(typeof dirty==='function')dirty();};img.onerror=()=>rej(new Error('SVG 讀不出來'));});img.src=url(svg);VI.set(svg,v);if(VI.size>60){const k=VI.keys().next().value;VI.delete(k);}return v.p;}
  /* 備用點陣：長邊最多 4096、至少原本大小 */
  function raster(img,w0,h0,maxL){const k=Math.min(4,(maxL||4096)/Math.max(w0,h0));const c=mk(w0*Math.max(1,k),h0*Math.max(1,k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c;}
  const setB=(l,b)=>Object.defineProperty(l.vec,'_b',{value:b,writable:true,configurable:true,enumerable:false});
  const isVec=l=>l&&l.type==='image'&&l.vec&&l.vec.svg;
  const _src=source;source=function(l){if(isVec(l)&&RS>1&&!l.mask&&!(l.sf&&l.sf.some(f=>f.on!==false))&&!paintingL(l)){const v=VI.get(l.vec.svg);
      if(v&&v.ok){const q=Math.min(RS,Math.sqrt(4e7/Math.max(1,l.w*l.h))),W=Math.max(1,Math.round(l.w*q)),H=Math.max(1,Math.round(l.h*q));
        if(W>l.bmp.width*1.05){let c=VC.get(l.id);if(!c||c.svg!==l.vec.svg||c.W!==W||c.H!==H){const cv=mk(W,H);cv.getContext('2d').drawImage(v.img,0,0,W,H);c={svg:l.vec.svg,W,H,cv};VC.set(l.id,c);}return{cv:c.cv,dw:l.w,dh:l.h};}}
      else if(!v)loadImg(l.vec.svg).catch(()=>{});}
    return _src.apply(this,arguments);};
  /* 加進來：SVG 檔、AI 送過來的 */
  async function addVector(svg,name){const[w0,h0]=sizeOf(svg),img=await loadImg(svg);const base=mk(w0,h0);base.getContext('2d').drawImage(img,0,0,w0,h0);addImage(base,name||'向量');
    const l=sel();if(!l||l.type!=='image')return null;const hi=raster(img,w0,h0);l.bmp=hi;l.vec={svg,w0,h0};setB(l,hi);cache.delete(l.id);S._lbl='加入向量物件';commit();buildProps();return l;}
  const _imp=importFiles;importFiles=async function(files){const rest=[];for(const f of files){if(/\.svg$/i.test(f.name)||f.type==='image/svg+xml'){try{await addVector(await f.text(),f.name.replace(/\.[^.]+$/,''));toast('已加入向量物件：放大、輸出大圖都不會糊');}catch(e){toast(e.message);}}else rest.push(f);}
    if(rest.length)return _imp.call(this,rest);};
  /* 改了像素＝不再是向量 */
  const _cm=commit;commit=function(){let lost=0;for(const l of S.layers){if(!isVec(l))continue;const b=l.vec._b;if(!b){setB(l,l.bmp);continue;}if(l.bmp!==b){delete l.vec;lost++;}}
    const r=_cm.apply(this,arguments);if(lost)toast('改了向量物件的像素，它變成一般圖片了（放大會糊）');return r;};
  /* 從 AI 更新 */
  async function update(l,svg){if(!isVec(l))throw new Error('這層不是向量物件');const[w0,h0]=sizeOf(svg),img=await loadImg(svg),k=l.w/l.vec.w0,hi=raster(img,w0,h0);
    l.bmp=hi;l.w=w0*k;l.h=h0*k;l.vec={svg,w0,h0};setB(l,hi);if(l.mask&&(l.mask.width!==hi.width||l.mask.height!==hi.height))l.mask=null;cache.delete(l.id);VC.delete(l.id);S._lbl='從 AI 更新向量';commit();buildProps();return{w:Math.round(l.w),h:Math.round(l.h)};}
  let ch=null;try{ch=new BroadcastChannel('raby-rt');ch.onmessage=async e=>{const m=e.data||{};if(m.t!=='svg'||m.to!=='ps')return;if(m.tab&&window.psTabs&&psTabs.cur()!==m.tab)try{await psTabs.go(m.tab);}catch(_){}const l=S.layers.find(x=>x.id===m.layer&&isVec(x));if(!l)return;
      try{await update(l,m.svg);ch.postMessage({t:'ack',id:m.id});toast('已從 AI 更新「'+(l.name||'向量')+'」');}catch(er){toast(er.message);}};}catch(_){}
  function editInAI(l){if(!isVec(l))throw new Error('這層不是向量物件');if(!window.rabyHandoff)throw new Error('這個版本沒有工具互傳');
    return rabyHandoff.send('ai.html',new Blob([l.vec.svg],{type:'image/svg+xml'}),(l.name||'向量')+'.svg',{rt:{layer:l.id,tab:window.psTabs?psTabs.cur():0,name:l.name||'向量',from:'ps'}});}
  function rasterize(l){if(!isVec(l))throw new Error('這層不是向量物件');delete l.vec;VC.delete(l.id);S._lbl='向量物件轉成一般圖片';commit();buildProps();}
  /* 存檔：svg 是字串會跟著存；打開時先載入圖片 */
  const _de=deserialize;deserialize=async function(){const r=await _de.apply(this,arguments);for(const l of S.layers)if(isVec(l)){setB(l,l.bmp);loadImg(l.vec.svg).catch(()=>{});}return r;};
  const _lt=layerThumb;layerThumb=function(l){const c=_lt.apply(this,arguments);if(c&&isVec(l)){c.style.boxShadow='0 0 0 1.5px #ff9f43';c.dataset.vec='1';c.addEventListener('dblclick',e=>{e.stopPropagation();try{editInAI(l);}catch(er){toast(er.message);}});}return c;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!isVec(l))return;const P=$('#props');if(!P)return;
    const box=el('div','vecBox');box.append(el('h4','','向量物件（從 AI 來，放大不糊）'));const b=el('div','btns');
    const e=uiBtn('在 AI 中編輯…',()=>{try{editInAI(l);toast('已在新分頁用 AI 打開，改好按上方「完成，送回 PS」');}catch(er){toast(er.message);}},'在 AI 改形狀、顏色、字，改好送回來會自動更新這一層');e.id='bVecEdit';e.className='pri';
    b.append(e,uiBtn('轉成一般圖片',()=>{try{rasterize(l);}catch(er){toast(er.message);}},'之後可以用筆刷、仿製改像素，但放大會糊'));box.append(b);
    const t=el('div','hint');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:4px 0';t.textContent='可以移動、縮放、旋轉、加陰影；用筆刷、仿製、扭曲改像素會變成一般圖片。圖層縮圖點兩下也能回 AI 改。';box.append(t);P.prepend(box);};
  window.psVecObj={addVector,update,editInAI,rasterize,isVec};
  const tgt=a=>a&&a.layer!=null?S.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.addVector','加入向量物件（SVG，放大、輸出大圖都不糊）','svg（文字）或 url、name',async a=>{a=a||{};let svg=a.svg;if(!svg&&a.url)svg=await (await fetch(a.url)).text();if(!svg)throw new Error('要給 svg 或 url');const l=await addVector(svg,a.name);return{nocommit:true,result:{layer:l&&l.id,w:l&&Math.round(l.w),h:l&&Math.round(l.h)}};});
  reg('layer.updateVector','用新的 SVG 更新向量物件（位置、縮放照留）','layer、svg',async a=>({nocommit:true,result:await update(tgt(a),a.svg)}));
  reg('layer.editInAI','在 AI 中編輯這個向量物件（開新分頁）','layer',a=>{editInAI(tgt(a));return{nocommit:true,result:true};});
  reg('layer.vectorToPixels','向量物件轉成一般圖片','layer',a=>{rasterize(tgt(a));return{nocommit:true,result:true};});
})();

/* v412 從 AI 送來修的照片：PS 開成這張照片的文件，修完「完成，送回 AI」 */
(function(){
  let ch=null;try{ch=new BroadcastChannel('raby-rt');}catch(_){}
  let RT=null;
  const _ss=scheduleSave;scheduleSave=function(){if(RT)return;return _ss.apply(this,arguments);};
  const bar=document.createElement('div');bar.id='psRtBar';bar.style.cssText='position:fixed;left:50%;top:92px;transform:translateX(-50%);z-index:60;display:none;align-items:center;gap:10px;background:#3a2400;color:#ffc078;border:1px solid #8a5a00;border-radius:12px;padding:6px 12px;font-size:13px;box-shadow:0 4px 18px #0008';
  bar.innerHTML='<span class="t"></span><button class="ok pri">完成，送回 AI</button><button class="no">不送了</button>';document.body.append(bar);
  function loadImg(f){return new Promise((res,rej)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('讀不到圖片'));i.src=u;});}
  async function open(f,rt){const img=await loadImg(f),w=img.naturalWidth,h=img.naturalHeight;RT=rt;if(window.psTabs)psTabs.fresh(rt.name||'AI 的照片');
    S.noWelcome=true;S.savedSels=[];S.doc={w,h,bg:'#ffffff',bgOn:false,user:true};S.layers=[];S.sel=null;S.selA=null;S.crop=null;cache.clear();hist=[];hi=-1;
    addImage(img,rt.name||'照片');S.doc={...S.doc,w,h};const l=sel();if(l){l.x=w/2;l.y=h/2;l.w=w;l.h=h;}S._lbl='開啟 AI 的照片';commit();showWelcome();buildProps();fit();
    bar.querySelector('.t').textContent='正在修 AI 的照片「'+(rt.name||'')+'」（這個分頁不會自動存檔）';bar.style.display='flex';return{w,h};}
  function hasAlpha(c){const k=Math.min(1,400/Math.max(c.width,c.height)),t=mk(Math.max(1,c.width*k|0),Math.max(1,c.height*k|0));t.getContext('2d').drawImage(c,0,0,t.width,t.height);const d=t.getContext('2d').getImageData(0,0,t.width,t.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<250)return true;return false;}
  async function sendBack(){if(!RT)throw new Error('這個分頁不是從 AI 打開的');if(!ch)throw new Error('瀏覽器不支援分頁之間傳送');
    const c=mk(S.doc.w,S.doc.h);renderDoc(c,1);const a=hasAlpha(c)||/png/.test(RT.type||'');const href=c.toDataURL(a?'image/png':'image/jpeg',.93),id=Date.now()+'_'+Math.random();
    return new Promise((res,rej)=>{const t=setTimeout(()=>{ch.removeEventListener('message',on);rej(new Error('AI 的分頁沒有回應（是不是關掉了？）'));},4000);
      const on=e=>{const d=e.data||{};if(d.id!==id)return;clearTimeout(t);ch.removeEventListener('message',on);if(d.t==='ack')res({png:a,w:c.width,h:c.height});else rej(new Error(d.msg||'AI 沒有收下'));};
      ch.addEventListener('message',on);ch.postMessage({t:'img',to:'ai',obj:RT.obj,href,id});});}
  bar.querySelector('.ok').onclick=async()=>{try{await sendBack();toast('已送回 AI');RT=null;bar.style.display='none';setTimeout(()=>{try{window.close();}catch(_){}},600);}catch(e){toast(e.message);}};
  bar.querySelector('.no').onclick=async()=>{if(!(await rabyConfirm('不送回 AI？這裡修的不會保留')))return;RT=null;bar.style.display='none';try{window.close();}catch(_){}};
  const _im=window.RABY_IMPORT;window.RABY_IMPORT=function(f,meta){if(meta&&meta.rt&&meta.rt.from==='ai')return open(f,meta.rt);return _im.apply(this,arguments);};
  window.psPhotoRT={open,sendBack,get rt(){return RT;}};
  reg('roundtrip.sendToAI','把修好的照片送回 AI（只有從 AI「送到 PS 修圖」打開時能用）','',async()=>({nocommit:true,result:await sendBack()}));
})();

/* v435 收 AI 整份送來的東西：照片＝圖片圖層（原本的像素，直接能用仿製印章），字和形狀＝向量物件，上下順序、位置照 AI 的。
   工作畫布最長 4000 像素：AI 那邊是 300ppi 的大稿時自動縮小來做（S.doc.outPpi 記住原本解析度），輸出用「印刷大尺寸輸出」照原本 ppi 重畫，所以不用在 300dpi 的大畫布上操作。 */
(function(){
  const load=u=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('讀不到 AI 送來的照片'));i.src=u;});
  async function openLayers(D){if(!D||!Array.isArray(D.layers)||!D.layers.length)throw new Error('沒有收到東西');const L=Math.max(D.w,D.h),k=L>4000?Math.max(4000/L,D.ppi>=150&&psPrint&&psPrint.workLong?Math.min(1,psPrint.workLong(L/D.ppi*25.4,D.ppi)/L):0):1,W=Math.max(1,Math.round(D.w*k)),H=Math.max(1,Math.round(D.h*k));
    if(window.psTabs)psTabs.fresh('AI 的稿');S.noWelcome=true;S.savedSels=[];S.doc={w:W,h:H,bg:D.bg||'#ffffff',bgOn:!!D.bgOn,user:true};if(D.ppi>=150){S.doc.ppi=D.ppi*k;S.doc.outPpi=D.ppi;}S.layers=[];S.sel=null;S.multi=[];S.selA=null;S.crop=null;cache.clear();hist=[];hi=-1;
    const ok=new Set(BLENDS.map(b=>b[0]));let photos=0;for(const q of D.layers){S.sel=S.layers.length?S.layers[S.layers.length-1].id:null;let l;if(q.t==='img'){addImage(await load(q.href),q.name||'照片');l=sel();photos++;}else l=await psVecObj.addVector(q.svg,q.name||'形狀');if(!l)continue;
      l.w=q.w*k;l.h=q.h*k;l.x=(q.x+q.w/2)*k;l.y=(q.y+q.h/2)*k;l.rot=(q.rot||0)*Math.PI/180;l.opacity=q.op==null?1:q.op;if(q.bl&&ok.has(q.bl))l.blend=q.bl;l.name=q.name||l.name;}
    const ph=S.layers.filter(l=>l.type==='image'&&!l.vec).pop();if(ph)select(ph.id);hist=[];hi=-1;S._lbl='從 AI 送來';commit();showWelcome();buildLayers();buildProps();fit();
    setTimeout(()=>toast('AI 送來 '+S.layers.length+' 個圖層：照片可以直接用仿製印章（S）修，字和形狀點兩下縮圖能回 AI 改'+(k<1?'。畫布先用 '+W+'×'+H+' 做比較順，輸出請用「匯出 → 印刷大尺寸輸出」，會照 '+D.ppi+'ppi 重畫':''),9000),900);return{layers:S.layers.length,photos,w:W,h:H,work:+k.toFixed(3)};}
  const _im=window.RABY_IMPORT;window.RABY_IMPORT=function(f,meta){if(meta&&meta.layers&&!(meta.rt))return openLayers(meta.layers).catch(e=>{console.warn(e);return _im.call(this,f,null);});return _im.apply(this,arguments);};
  window.psOpenLayers=openLayers;
})();

/* v451 沒有顯示卡可用時，直接調整的大圖在背景分好幾條一起算（跟 adjustCanvas 結果一樣）：調的時候只要停一下就先算好，按「確定」馬上換上去，畫面不會停住。
   want(畫布,adj)＝開始算（回傳 Promise）、take(畫布,adj)＝算好了就拿走，沒算好回 null（呼叫的人自己當場算）。有顯示卡、圖小、LUT／取代顏色這類不走這裡。 */
var psAdjBg=(function(){let ws=null,bad=false,no=0,J=null;const KIND=new Set(['bc','vib','cb','pf','sc','cm','hs','bw','lv','cv','ex','tm','th','po','gm']);
  function pool(){if(ws||bad)return ws;try{const src=['var mk=(w,h)=>new OffscreenCanvas(Math.max(1,Math.round(w)),Math.max(1,Math.round(h))),window=self,DEF='+JSON.stringify({bw:adjDefaults('bw')})+',adjDefaults=k=>DEF[k],SATG='+JSON.stringify(SATG)+',SC_COLS='+JSON.stringify(SC_COLS)+';','const clamp='+clamp+',lutOf='+lutOf+',lightOf='+lightOf+';',...[bcLut,lvLut,natSpline,monoCurve,hsFast,rgb2hsl,hsl2rgb,bandW,satMix,hexRgb,hexRGB].map(String),'const run='+adjCore+';','onmessage=e=>{const m=e.data;try{const c=mk(m.b.width,m.b.height);c.getContext("2d",{willReadFrequently:true}).drawImage(m.b,0,0);m.b.close();const o=run(c,m.adj).transferToImageBitmap();postMessage({no:m.no,i:m.i,o},[o]);}catch(x){postMessage({no:m.no,i:m.i,err:String(x)});}};'].join('\n');
      const u=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));ws=Array.from({length:Math.max(2,Math.min(6,(navigator.hardwareConcurrency||4)-1))},()=>{const w=new Worker(u);w.onmessage=got;w.onerror=()=>fail();return w;});}catch(e){bad=true;ws=null;}return ws;}
  function fail(){bad=true;if(ws)ws.forEach(w=>w.terminate());ws=null;const j=J;J=null;if(j)j.ok(false);}
  function got(e){const m=e.data,j=J;if(!j||m.no!==j.no){if(m.o)m.o.close();return;}if(m.err)return fail();j.x.drawImage(m.o,0,j.ys[m.i]);m.o.close();if(--j.left===0){j.done=true;j.ok(true);}}
  const slow=(bmp,adj)=>!bad&&!!window.OffscreenCanvas&&bmp.width*bmp.height>3e6&&KIND.has(adj.k)&&!(adj.k==='gm'&&(adj.p.st||adj.p.rev||adj.p.sm))&&!(window.rabyGpuAdj&&!window.RABY_NO_GPU&&rabyGpuAdj.ok()&&gpuSpec(adj)),same=(j,bmp,key)=>j&&j.bmp===bmp&&j.key===key;
  function want(bmp,adj){const key=JSON.stringify(adj);if(same(J,bmp,key))return J.p;const w=pool();if(!w)return Promise.resolve(false);if(J)J.ok(false);const n=w.length,H=bmp.height,out=mk(bmp.width,H),j={no:++no,bmp,key,out,x:out.getContext('2d'),left:n,ys:[],done:false};j.p=new Promise(r=>j.ok=r);J=j;const h=Math.ceil(H/n);
    for(let i=0;i<n;i++){const y=i*h,c=Math.min(h,H-y);j.ys.push(y);if(c<1){j.left--;continue;}createImageBitmap(bmp,0,y,bmp.width,c).then(b=>{if(J===j&&ws)ws[i].postMessage({no:j.no,i,b,adj:JSON.parse(key)},[b]);else b.close();}).catch(fail);}return j.p;}
  function take(bmp,adj){const j=J;if(!same(j,bmp,JSON.stringify(adj))||!j.done)return null;J=null;return j.out;}
  return{slow,want,take,drop(){if(J){J.ok(false);J=null;}}};})();
/* v419 直接調整（像影像 > 調整）：Ctrl+L 色階、Ctrl+M 曲線、Ctrl+U 色相飽和度、Ctrl+B 色溫、Ctrl+I 反相、Ctrl+Shift+U 去色，直接改目前這張圖片，不會多一個圖層（以前每按一次就多一個調整圖層）。
   調的時候借用一個暫時的調整圖層（tmpAdj，圖層面板不顯示、不存檔），所以原本的色階／曲線編輯器都能用；按「確定」算進圖片並拿掉它，只記一步復原；「取消」回到原樣。要另外一層的請按圖層面板「＋調整」。 */
(function(){
  let AD=null;const bar=document.createElement('div');bar.id='adjBar';
  bar.style.cssText='position:fixed;left:50%;top:92px;transform:translateX(-50%);z-index:60;display:none;align-items:center;gap:10px;padding:8px 12px;border-radius:12px;background:var(--panel2,#2a2a2a);color:var(--tx,#eee);border:1px solid var(--line,#444);box-shadow:0 8px 24px rgba(0,0,0,.4);font-size:13px';
  const txt=document.createElement('span'),no=document.createElement('button'),ok=document.createElement('button');no.textContent='取消';no.title='Esc';ok.textContent='確定';ok.title='Enter';ok.className='pri';no.onclick=()=>finish(false);ok.onclick=()=>apply();bar.append(txt,no,ok);document.body.append(bar);
  const by=id=>S.layers.find(x=>x.id===id),show=()=>{bar.style.display=AD?'flex':'none';if(AD)txt.textContent=ADJ[AD.k].n+'：直接調整「'+((by(AD.t)||{}).name||'')+'」'+(AD.sel?'的選取範圍':'');};
  /* 把調整算進圖片的像素（amask＝畫布大小的選取範圍，op＝強度） */
  function bake(t,adj,amask,op){const out=psAdjBg.take(t.bmp,adj)||adjustCanvas(t.bmp,adj);if(!amask&&op>=1){t.bmp=out;return;}
    if(amask){const m=mk(t.bmp.width,t.bmp.height),mc=m.getContext('2d');docT(mc,t);mc.drawImage(amask,0,0,S.doc.w,S.doc.h);const oc=out.getContext('2d');oc.globalCompositeOperation='destination-in';oc.setTransform(1,0,0,1,0,0);oc.drawImage(m,0,0);}
    const cv=cloneCv(t.bmp),c=cv.getContext('2d');c.globalCompositeOperation='source-atop';c.globalAlpha=op;c.drawImage(out,0,0);t.bmp=cv;}
  function direct(t,k,params,op){if(!ADJ[k])throw new Error('沒有這種調整：'+k);if(t.lockPx)throw new Error('這一層的影像像素鎖住了');bake(t,{k,p:Object.assign(adjDefaults(k),params||{})},S.selA?selToCv():null,op==null?1:op);S._lbl=ADJ[k].n;}
  /* 按「確定」：大圖沒有顯示卡時等背景算好再換（這段時間畫面已經是調好的樣子）；中途做別的事就當場算完 */
  function apply(){const a=AD,l=a&&by(a.id),t=a&&by(a.t);if(l&&t&&psAdjBg.slow(t.bmp,l.adj)){if(a.wait)return;a.wait=true;txt.textContent='正在套用…';psAdjBg.want(t.bmp,l.adj).then(()=>{if(AD===a)finish(true);});return;}finish(true);}
  let lastA='';setInterval(()=>{const a=AD;if(!a||sliderDown||a.wait)return;const l=by(a.id),t=by(a.t);if(!l||!t)return;const k=JSON.stringify(l.adj);if(k===lastA){if(psAdjBg.slow(t.bmp,l.adj))psAdjBg.want(t.bmp,l.adj);}lastA=k;},350);
  function finish(apply){const a=AD;if(!a)return;AD=null;show();const l=by(a.id),t=by(a.t);S.layers=S.layers.filter(x=>x!==l);hist=a.H;hi=a.i;
    if(!apply||!l||!t){psAdjBg.drop();restore(a.i);return;}
    bake(t,l.adj,l.amask,l.visible===false?0:l.opacity);S.sel=t.id;S.multi=[];S._lbl=ADJ[l.adj.k].n;commit();buildProps();toast('已調整「'+t.name+'」（Ctrl+Z 可以復原）');}
  async function askAdj(l,k){const t=l.type==='text'?'文字':l.type==='shape'?'形狀':l.type==='group'?'群組':'調整圖層',it=[['adj','新增一個調整圖層','下面的圖層會一起變，隨時可以改或刪']];if(l.type==='text'||l.type==='shape')it.push(['ras','把這一層變成圖片再調',l.type==='text'?'之後就不能再改字了':'之後就不能再改形狀了']);
    const v=await rabyChoose('這一層是'+t+'，不能直接調「'+ADJ[k].n+'」，要怎麼做？',it,{hint:'也可以先取消，在圖層面板點你要調的那張圖片。'});if(!S.layers.includes(l))return;
    if(v==='adj'){addAdjust(k);commit();buildLayers();buildProps();}else if(v==='ras'){select(l.id);rasterize();quickAdjust(k);}}
  quickAdjust=function(k,ui){if(AD)finish(true);let t=sel()||pixelFallback();if(!t)return toast('請先在圖層面板點一張圖片');if(t.locked||t.lockPx)return toast('這一層鎖住了，先解鎖');if(t.type!=='image'){askAdj(t,k);return;}if(S.sel!==t.id)select(t.id);
    if(!ui&&(k==='inv'||k==='bw')){try{direct(t,k);commit();buildProps();toast('已套用「'+ADJ[k].n+'」（Ctrl+Z 可以復原）');}catch(e){toast(e.message);}return;}
    const a={k,t:t.id,H:hist,i:hi,sel:!!S.selA},l=addAdjust(k);l.clip=true;l.tmpAdj=true;if(S.selA)l.amask=selToCv();S.sel=l.id;S.multi=[];a.id=l.id;AD=a;commit();buildLayers();buildProps();show();};
  const _lr=layerRows;layerRows=function(){return _lr().filter(r=>!r[0].tmpAdj&&!r[0].qm);};
  const _bl=buildLayers;buildLayers=function(){const r=_bl.apply(this,arguments);if(S.layers.some(l=>l.tmpAdj||l.qm))$('#lcount').textContent=S.layers.filter(l=>!l.tmpAdj&&!l.qm).length+' 層';return r;};
  const _sel=select;select=function(id){if(AD&&id!==AD.id)finish(true);return _sel.apply(this,arguments);};
  const gone=()=>{if(AD&&!by(AD.id)){AD=null;show();hist=hist.slice(0,hi+1);}};
  const _cm=commit;commit=function(){const r=_cm.apply(this,arguments);gone();return r;};
  const _rs=restore;restore=function(){const r=_rs.apply(this,arguments);gone();return r;};
  const _ss=scheduleSave;scheduleSave=function(){if(AD)return;return _ss.apply(this,arguments);};
  const _as=adjSection;adjSection=function(P,l){const n=P.children.length,r=_as.apply(this,arguments);if(l.tmpAdj){const h=P.children[n],p=P.children[n+1];if(h&&h.tagName==='H4')h.textContent=ADJ[l.adj.k].n;if(p&&p.tagName==='P')p.textContent='直接調整這張圖片，不會多一個圖層。調好按上面的「確定」。';}return r;};
  addEventListener('keydown',e=>{if(!AD||document.querySelector('dialog[open]')||e.isComposing)return;const inp=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&e.target.type!=='range';if(e.key==='Escape'||(e.key==='Enter'&&!inp)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Enter')apply();else finish(false);}},true);
  window.psDirectAdjust={apply:(l,k,p)=>direct(l,k,p,1),start:k=>quickAdjust(k),finish,active:()=>!!AD};
  reg('image.adjust','直接調整目前圖片的顏色（不會多一個圖層，有選取範圍只改裡面）','layer, kind（lv 色階、cv 曲線、hs 色相飽和度、tm 色溫、inv 反相、bw 黑白…跟 adjustLayer.add 一樣）, params（物件）, strength（0到1）',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('要是圖片圖層（文字、形狀先點陣化）');if(l.locked)throw new Error('這層鎖住了');direct(l,a.kind,a.params,a.strength==null?1:clamp(+a.strength,0,1));});
})();

/* v421 照 RA 桌面上的 Photoshop 補快捷鍵和剪貼簿：
   拷貝 copyClip（有選取範圍＝只拿裡面的像素、原地貼上；merged＝看到的整張）、cutClip、pasteClip；合併看得到的 mergeVisible（藏起來的圖層留著）；自動色調／對比／色彩 psAuto（照各色最亮最暗 0.1% 拉開，色彩再讓中間調變中性灰）。 */
function copyClip(merged){const l=sel();if(!merged&&!l)return toast('先點一個圖層');
  if(merged||S.selA&&boxy(l)){const cv=mk(S.doc.w,S.doc.h),c=cv.getContext('2d');if(merged)renderDoc(cv,1,false);else drawLayer(c,{...l,opacity:1,blend:'source-over'},1);if(S.selA){c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='destination-in';c.drawImage(selToCv(),0,0);c.globalCompositeOperation='source-over';}
    const n=newLayer('image',{bmp:cv,w:S.doc.w,h:S.doc.h,name:merged?'合併拷貝':l.name+' 拷貝'});const b=trimmed(n);if(!b)return toast('選取範圍裡面沒有東西可以拷貝');clip=b;clip._same=true;toast(merged?'已拷貝看到的畫面，Ctrl+V 貼上':'已拷貝選取範圍裡的東西，Ctrl+V 貼上');}
  else{if(l.type==='group')return toast('群組請用 Ctrl+J 複製');clip=cp(l);clip._same=false;toast('已拷貝「'+l.name+'」，Ctrl+V 貼上');}
  return clip;}
function trimmed(n){const d=n.bmp.getContext('2d').getImageData(0,0,n.bmp.width,n.bmp.height).data,W=n.bmp.width,H=n.bmp.height;let x0=W,y0=H,x1=-1,y1=-1;for(let y=0,i=3;y<H;y++)for(let x=0;x<W;x++,i+=4)if(d[i]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;y1=y;}if(x1<0)return null;const w=x1-x0+1,h=y1-y0+1,cv=mk(w,h);cv.getContext('2d').drawImage(n.bmp,-x0,-y0);n.bmp=cv;n.w=w;n.h=h;n.x=x0+w/2;n.y=y0+h/2;return n;}
function cutClip(){const l=sel();if(!l)return toast('先點一個圖層');if(l.locked||l.lockPx)return toast('這一層鎖住了');if(!copyClip())return;S._lbl='剪下';if(S.selA&&l.type==='image'){editPixels(l,(c,cv)=>c.clearRect(0,0,cv.width,cv.height));commit();buildProps();}else if(!S.selA)delLayer();else toast('文字和形狀不能只剪一塊，已改成拷貝');}
function pasteClip(){if(!clip)return toast('還沒有拷貝東西');const n=cp(clip),same=clip._same;delete n._same;n.id=uid++;n.parent=null;n.clip=false;n.locked=false;if(!same){n.x+=24;n.y+=24;}addAbove(n);S.sel=n.id;S.multi=[];if(same)S.selA=null;S._lbl='貼上';commit();buildLayers();buildProps();}
function mergeVisible(){const hid=l=>{for(let x=l;x;x=S.layers.find(y=>y.id===x.parent))if(x.visible===false)return true;return false;},vs=S.layers.filter(l=>!hid(l));if(vs.filter(l=>l.type!=='group').length<2)return toast('要有兩個以上看得到的圖層才能合併');
  const top=idxOf(vs[vs.length-1]),n=flattenLayers(S.layers.filter(l=>!l.parent));n.name='合併圖層';const keep=S.layers.filter(l=>hid(l)),ids=new Set(keep.map(l=>l.id));keep.forEach(l=>{if(l.parent&&!ids.has(l.parent))l.parent=null;});const at=keep.filter(l=>idxOf(l)<top).length;S.layers=keep;S.layers.splice(at,0,n);S.sel=n.id;S.multi=[];S._lbl='合併看得到的圖層';commit();buildLayers();buildProps();toast('已合併看得到的圖層'+(keep.length?'（藏起來的 '+keep.length+' 層留著）':''));}
function psAuto(l,kind){if(!l||l.type!=='image')throw new Error('要先點一張圖片');if(l.locked||l.lockPx)throw new Error('這一層鎖住了');const k=Math.min(1,700/Math.max(l.bmp.width,l.bmp.height)),t=mk(Math.max(1,Math.round(l.bmp.width*k)),Math.max(1,Math.round(l.bmp.height*k))),c=t.getContext('2d',{willReadFrequently:true});c.drawImage(l.bmp,0,0,t.width,t.height);const d=c.getImageData(0,0,t.width,t.height).data,h=[0,1,2,3].map(()=>new Uint32Array(256));let n=0;
  for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;n++;h[0][d[i]]++;h[1][d[i+1]]++;h[2][d[i+2]]++;h[3][Math.round(d[i]*.299+d[i+1]*.587+d[i+2]*.114)]++;}if(!n)throw new Error('這一層是空的');
  const q=(a,p)=>{let s=0;for(let i=0;i<256;i++){s+=a[i];if(s>=n*p)return i;}return 255;},rng=a=>{let b=q(a,.001),w=q(a,.999);if(w-b<8){b=0;w=255;}return[b,w];};
  if(kind==='contrast'){const r=[0,1,2].map(i=>rng(h[i])),bk=Math.min(...r.map(x=>x[0])),wh=Math.max(...r.map(x=>x[1]));return{bk,wh};}
  const r=[0,1,2].map(i=>rng(h[i])),m=[0,1,2].map(i=>clamp((q(h[i],.5)-r[i][0])/(r[i][1]-r[i][0]),.05,.95)),tg=(m[0]+m[1]+m[2])/3;return{chs:r.map((x,i)=>({bk:x[0],wh:x[1],ga:kind==='color'?clamp(Math.round(100*Math.log(m[i])/Math.log(tg)),40,250):100,ol:0,oh:255}))};}
(function(){
  reg('image.auto','自動色調／對比／色彩（直接調整目前圖片）','layer, kind（tone 色調＝每個顏色各自拉開、contrast 對比＝只拉亮暗不改顏色、color 色彩＝拉開並去掉偏色）',a=>{const kd=a.kind||'tone';if(!['tone','contrast','color'].includes(kd))throw new Error('kind 要是 tone、contrast 或 color');const l=a.layer!=null?cmdLayer(a):sel()||pixelFallback();if(l&&S.sel!==l.id)select(l.id);const p=psAuto(l,kd);psDirectAdjust.apply(l,'lv',p);S._lbl={tone:'自動色調',contrast:'自動對比',color:'自動色彩'}[kd];});
  reg('layer.mergeVisible','合併看得到的圖層（藏起來的留著）','',()=>{mergeVisible();return{nocommit:true};});
  reg('edit.copy','拷貝（有選取範圍只拿裡面）','merged（true＝看到的整張畫面）',a=>{if(!copyClip(!!a.merged))throw new Error('沒有東西可以拷貝');return{nocommit:true};});
  reg('edit.paste','貼上剛才拷貝的','',()=>{if(!clip)throw new Error('還沒有拷貝東西');pasteClip();return{nocommit:true};});
  reg('select.mode','框選、套索的方式','mode（new 新的、add 增加、sub 減去、int 只留重疊）',a=>{if(!['new','add','sub','int'].includes(a.mode))throw new Error('mode 要是 new、add、sub 或 int');S.selMode=a.mode;if(window.psOptSync)psOptSync();return{nocommit:true};});
  /* 在工具裡拷貝後，把系統剪貼簿裡舊的圖片蓋掉，不然 Ctrl+V 會貼到很久以前在別的地方複製的圖 */
  addEventListener('copy',e=>{const t=document.activeElement;if(t&&/^(INPUT|TEXTAREA)$/.test(t.tagName)&&t.type!=='range'||!clip||String(getSelection()))return;e.clipboardData.setData('text/plain','RiDEA PS 圖層');e.preventDefault();});
  addEventListener('cut',e=>{const t=document.activeElement;if(t&&/^(INPUT|TEXTAREA)$/.test(t.tagName)&&t.type!=='range'||!clip)return;e.clipboardData.setData('text/plain','RiDEA PS 圖層');e.preventDefault();});
  addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||document.querySelector('dialog[open]'))return;const t=document.activeElement;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='range'&&t.type!=='checkbox'))return;
    const k=e.key.toLowerCase(),c=(e.shiftKey?'s':'')+(e.altKey?'a':'')+':'+(/^Key/.test(e.code)?e.code.slice(3).toLowerCase():k),run=f=>{e.preventDefault();e.stopImmediatePropagation();try{f();}catch(x){toast(x.message);}},auto=kind=>()=>{raby.run('image.auto',{kind});};
    const M={'s:l':auto('tone'),'sa:l':auto('contrast'),'s:b':auto('color'),'sa:b':()=>quickAdjust('bw',true),
      's:g':()=>{const l=sel(),g=l&&(l.type==='group'?l:S.layers.find(x=>x.id===l.parent));if(!g)throw new Error('先點一個群組');ungroup(g);S.multi=[];S._lbl='解散群組';commit();buildLayers();buildProps();toast('已解散群組');},
      ':,':()=>{const L=selLayers();if(!L.length)throw new Error('先點一個圖層');const v=L.some(l=>l.visible!==false);L.forEach(l=>l.visible=!v);S._lbl=v?'隱藏圖層':'顯示圖層';dirty();commit();buildLayers();buildProps();},
      ':/':()=>{const L=selLayers();if(!L.length)throw new Error('先點一個圖層');const v=!L.some(l=>l.locked);L.forEach(l=>l.locked=v);S._lbl=v?'鎖定圖層':'解除鎖定';commit();buildLayers();buildProps();toast(v?'已鎖定':'已解除鎖定');},
      'a:a':()=>{selectMany(S.layers.filter(l=>!l.locked&&!l.tmpAdj&&!l.qm).map(l=>l.id));toast('已選取 '+selIds().length+' 個圖層');},
      'a:r':()=>{const b=[...$('#props').querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('調整邊緣'));if(!S.selA||!b)throw new Error('先圈一個選取範圍');b.click();},
      'sa:f':()=>{const q=$('#lfind input');if(q)q.focus();}};
    if(M[c])run(M[c]);},true);
})();

/* v420 整排選單（照 Photoshop 的分法：檔案、編輯、影像、圖層、文字、選取、濾鏡、檢視），以前攤在右邊屬性面板的文字按鈕都收進來。
   功能只有一份：選單直接按原本的按鈕（panel()：屬性面板裡的按鈕，就算被收起來也按得到；id()：有 id 的按鈕；cmd()：指令；key()：快捷鍵）。
   目前不能用的（例如選到文字時的「液化」要圖片）會變灰，滑過寫原因。新功能放這裡，不要再往屬性面板加一整排文字按鈕。 */
function psMenus(C,before){
  const txt=b=>(b.getAttribute('aria-label')||b.textContent).replace(/^[＋▸▾]\s*/,'').trim(),find=t=>[...$('#props').querySelectorAll('button')].find(b=>txt(b).startsWith(t));
  const doc=t=>{const s=S.sel,m=S.multi;let b;S.sel=null;S.multi=[];try{buildProps();b=find(t);}finally{S.sel=s;S.multi=m;buildProps();}if(b)b.click();else toast('找不到「'+t+'」');};
  const why=()=>{const l=sel();return l&&l.type!=='image'?'要先在圖層面板點一張圖片':!l?'要先在圖層面板點一個圖層':'要先圈一個選取範圍';};
  const panel=(n,t,k)=>{const h=!!find(t);return{n,k,on:h,why:h?'':why(),f:()=>{const b=find(t);if(b)b.click();}};};
  const id=(n,i,k,o)=>Object.assign({n,k,on:!!document.getElementById(i),f:()=>document.getElementById(i).click()},o||{});
  const err=e=>toast((e&&e.message)||String(e)),cmd=(n,c,a,k,o)=>Object.assign({n,k,f:()=>{try{const r=raby.run(c,a||{});if(r&&r.catch)r.catch(err);}catch(e){err(e);}}},o||{});
  const press=(k,m)=>{m=m||'';document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:/^[a-z]$/i.test(k)?'Key'+k.toUpperCase():k,ctrlKey:m.includes('c'),shiftKey:m.includes('s'),altKey:m.includes('a'),bubbles:true,cancelable:true}));};
  const key=(n,k,m,s,o)=>Object.assign({n,k:s,f:()=>press(k,m)},o||{}),D=(n,t)=>({n,f:()=>doc(t||n)}),need=c=>c?{}:{on:false,why:'要先在圖層面板點一個圖層'},needSel=()=>S.selA?{}:{on:false,why:'要先圈一個選取範圍'};
  const short=n=>n.replace(/（.*$/,'');
  const ORD=['bc','lv','cv','ex','-','vib','hs','cb','bw','pf','cm','lut','-','inv','po','th','gm','sc','-','rc','tm'],AK={lv:'Ctrl+L',cv:'Ctrl+M',hs:'Ctrl+U',cb:'Ctrl+B',bw:'Ctrl+Alt+Shift+B',inv:'Ctrl+I'};
  const adj=f=>{const it=[...ORD,...Object.keys(ADJ).filter(k=>!ORD.includes(k))].filter(k=>k==='-'||ADJ[k]).map(k=>k==='-'?k:{n:short(ADJ[k].n)+(k==='inv'?'':'…'),k:f?'':AK[k],f:()=>f?f(k):quickAdjust(k,true)});
    if(!f)it.push('-',{n:'陰影／亮部…',f:()=>flt('shl')},{n:'配合顏色…',f:()=>flt('mcol')},{n:'去除飽和度',k:'Ctrl+Shift+U',f:()=>quickAdjust('bw')});return it;};
  const flt=k=>{if(!sel()){const t=pixelFallback();if(!t)return toast('請先在圖層面板點一張圖片');select(t.id);}filterUI(k);};
  const vis=q=>{const e=document.querySelector(q);return!!e&&getComputedStyle(e).display!=='none';};
  const filters=()=>{const g={};Object.entries(FILTERS).forEach(([k,f])=>(g[f.g]=g[f.g]||[]).push({n:short(f.n)+'…',f:()=>{if(!sel()){const t=pixelFallback();if(!t)return toast('請先在圖層面板點一張圖片');select(t.id);}filterUI(k);}}));return Object.entries(g).map(([n,sub])=>({n,sub}));};
  const fxMenu=(l,n)=>{const ok=!!l&&['image','text','shape'].includes(l.type),any=ok&&PSFX().some(([k])=>psFxOn(l,k)||(l.fxOff||[]).includes(k)),on=ok&&PSFX().some(([k])=>psFxOn(l,k));return{n:'圖層樣式',sub:[...PSFX().map(([k,t])=>({n:t+'…',ck:ok&&psFxOn(l,k),on:ok,why:'先點一個圖片、文字或形狀圖層',f:()=>psFxPick(l,k,t)})),'-',panel('拷貝圖層樣式','拷貝樣式'),panel('貼上圖層樣式','貼上樣式'),panel('清除圖層樣式','清除樣式'),'-',{n:on||!any?'隱藏全部效果':'顯示全部效果',on:any,why:'這一層沒有效果',f:()=>{psFxEye(l,'all',!on);commit();buildLayers();buildProps();}}]};};
  const aiAsk=()=>{const t=$('#top');t.classList.toggle('aiOn');if(t.classList.contains('aiOn'))$('#aiCmd').focus();};
  return C.bar([
    ['檔案',()=>[id('新增…','bNew','Ctrl+Alt+N',{k:''}),id('新增印刷尺寸（公分）…','nPrint'),id('開啟圖片／PSD…','bOpen'),{n:'放進目前這份…',k:'',f:()=>{psTabs.place=true;$('#fImg').click();}},id('開啟專案…','bLoad'),{n:'素材庫（筆刷、漸層、圖樣、樣式檔）…',f:()=>psAssets.open()},'-',{n:'關閉這份',k:'Ctrl+Alt+W',f:()=>psTabs.close()},id('儲存專案','bSave','Ctrl+S'),{n:'存成 PSD（舊版 Photoshop 也能開）…',f:()=>psSavePsd().catch(e=>toast(e.message))},id('匯出…','bExport','Ctrl+Alt+Shift+S'),{n:'匯出更多',sub:[id('一次匯出多種尺寸…','eMulti'),id('匯出圖層成檔案…','eLayers'),id('資料組（一列一張）…','eData'),id('印刷大尺寸輸出…','ePrint')]}]],
    ['編輯',()=>[id('復原','bUndo','Ctrl+Z'),id('重做','bRedo','Ctrl+Shift+Z'),id('步驟記錄','bHist','F9'),'-',{n:'剪下',k:'Ctrl+X',f:cutClip},{n:'拷貝',k:'Ctrl+C',f:()=>copyClip()},{n:'拷貝合併的畫面',k:'Ctrl+Shift+C',f:()=>copyClip(true)},{n:'貼上',k:'Ctrl+V',on:!!clip,why:'還沒有拷貝東西；外面複製的圖片請按 Ctrl+V',f:pasteClip},panel('清除內容','清除內容','Delete'),'-',panel('複製成新圖層','複製成新圖層'),panel('剪下成新圖層','剪下成新圖層'),key('填滿…','F5','s','Shift+F5'),panel('內容感知填色…','內容感知填色'),Object.assign(panel('移除圈起來的東西','移除圈起來的東西'),needSel()),panel('選取範圍描邊…','描邊'),'-',key('任意變形','t','c','Ctrl+T'),{n:'變形',sub:[panel('扭曲（拖四個角）','扭曲'),panel('透視','透視'),panel('操控彎曲（釘子）','操控彎曲'),panel('內容感知縮放…','內容感知縮放'),'-',panel('水平翻轉','水平翻轉'),panel('垂直翻轉','垂直翻轉'),panel('填滿畫布','填滿畫布')]},panel('內容感知移動','內容感知移動'),panel('修補…','修補'),'-',id('定義筆刷…','bdDef'),{n:'填滿圖樣…',on:!sel()||!!find('填滿圖樣'),f:()=>{const b=find('填滿圖樣');b?b.click():doc('填滿圖樣');}},id('動作…','bAct','Alt+F9')]],
    ['影像',()=>[{n:'調整',sub:adj()},'-',cmd('自動色調','image.auto',{kind:'tone'},'Ctrl+Shift+L'),cmd('自動對比','image.auto',{kind:'contrast'},'Ctrl+Alt+Shift+L'),cmd('自動色彩','image.auto',{kind:'color'},'Ctrl+Shift+B'),panel('一鍵變好看','一鍵變好看'),panel('色調配成下面那層','色調配成下面那層'),'-',Object.assign(D('影像尺寸…','影像尺寸'),{k:'Ctrl+Alt+I'}),Object.assign(D('畫布尺寸…','畫布尺寸…'),{k:'Ctrl+Alt+C'}),panel('裁切到選取範圍','裁切到選取'),D('修整…'),D('全部顯示'),panel('畫布改成這張圖大小','畫布改成這張圖'),D('改尺寸並重排…','改尺寸並重排'),{n:'旋轉畫布',sub:[D('順時針 90°','旋轉 90°'),D('逆時針 90°','逆轉 90°'),D('轉 180°'),'-',D('左右翻轉'),D('上下翻轉')]},'-',{n:'去背',sub:[panel('純色背景一鍵去背','純色背景'),panel('AI 去背（API）','AI 去背'),'-',panel('去除邊緣色…','去除邊緣色'),panel('去白邊','去白邊'),panel('去黑邊','去黑邊')]},{n:'人像和棚拍',sub:[panel('頻率分離…','頻率分離'),panel('加亮加深圖層','加亮加深圖層'),'-',panel('棚拍背景變乾淨…','棚拍背景變乾淨'),panel('選取棚拍背景','選取棚拍背景')]},{n:'換天空…',f:()=>{const b=find('換天空');if(b)b.click();}},panel('套用影像…','套用影像'),panel('運算…','運算')]],
    ['圖層',()=>{const l=sel(),n=need(l);return[{n:'新增',sub:[id('空白圖層','lAdd','Ctrl+Shift+N'),id('純色圖層','lFill'),id('群組','lGrp','Ctrl+G',n)]},{n:'新增調整圖層',sub:adj(k=>{addAdjust(k);commit();buildLayers();buildProps();})},id('複製圖層','lDup','Ctrl+J',n),{n:'複製到另一份文件',on:!!l&&psTabs.list().length>1,why:l?'要先開兩份文件':'要先在圖層面板點一個圖層',sub:psTabs.list().filter(t=>!t.current).map(t=>({n:t.name,f:()=>psTabs.copyTo(t.id)}))},id('刪除圖層','lDel','Delete',n),'-',fxMenu(l,n),'-',{n:'圖層遮罩',on:!!l,why:'要先在圖層面板點一個圖層',sub:psMask.menu(l)},key('剪裁到下面那層','g','ca','Ctrl+Alt+G',Object.assign({ck:!!(l&&l.clip)},n)),panel(l&&l.so?'替換智慧型物件內容…':'轉成智慧型物件',l&&l.so?'替換內容':'轉成智慧型物件'),id('變成圖片（點陣化）','lRas','',l&&(l.type==='text'||l.type==='shape')?{}:{on:false,why:'選文字或形狀圖層才能用'}),'-',key('解散群組','g','cs','Ctrl+Shift+G',l&&(l.type==='group'||l.parent)?{}:{on:false,why:'要先點一個群組'}),Object.assign({n:l&&l.visible===false?'顯示圖層':'隱藏圖層',k:'Ctrl+,',f:()=>press(',','c')},n),Object.assign({n:l&&l.locked?'解除鎖定圖層':'鎖定圖層',k:'Ctrl+/',f:()=>press('/','c')},n),{n:'排列順序',sub:[key('移到最前','}','cs','Ctrl+Shift+]',n),id('往上一層','lUp','Ctrl+]',n),id('往下一層','lDown','Ctrl+[',n),key('移到最後','{','cs','Ctrl+Shift+[',n)]},{n:'對齊畫布',sub:['靠左','水平置中','靠右','靠上','垂直置中','靠下'].map(t=>panel(t,t))},'-',id('向下合併','lMerge','Ctrl+E',n),{n:'合併看得到的圖層',k:'Ctrl+Shift+E',f:()=>mergeVisible()},key('蓋印看得到的圖層','e','csa','Ctrl+Shift+Alt+E'),cmd('全部合併成一層','layers.flatten')];}],
    ['文字',()=>{const l=sel(),t=l&&l.type==='text',n=t?{}:{on:false,why:'要先點一個文字圖層'};return[{n:'文字工具',k:'T',f:()=>setTool('text')},'-',cmd(t&&l.vt?'改成橫排':'改成直排','text.vertical',{on:!(t&&l.vt)},'',n),Object.assign({n:'段落、直排、彎曲、沿路徑…',f:()=>{C.open($('#props'),'文字');$('#props').classList.add('adv');buildProps();}},n),panel('載入這台電腦的字型','載入這台'),id('變成圖片（點陣化）','lRas','',n)];}],
    ['選取',()=>{const h=needSel();return[{n:'全選',k:'Ctrl+A',f:selAll},Object.assign({n:'取消選取',k:'Ctrl+D',f:selNone},h),Object.assign({n:'變形選取範圍',f:()=>psSelTf.start()},h),key('重新選取','d','cs','Ctrl+Shift+D'),key('反轉選取','i','cs','Ctrl+Shift+I',h),'-',{n:'全部圖層',k:'Ctrl+Alt+A',on:S.layers.length>0,f:()=>press('a','ca')},{n:'取消選取圖層',on:!!sel(),f:()=>select(null)},{n:'找圖層',k:'Ctrl+Alt+Shift+F',f:()=>press('f','csa')},'-',panel('選取主體','選取主體'),panel('選取天空','選取天空'),panel('框裡的物件','框裡的物件'),panel('色彩範圍…','色彩範圍'),panel('焦點區域…','焦點區域'),'-',panel('調整邊緣（頭髮）…','調整邊緣','Ctrl+Alt+R'),{n:'修改',sub:['擴大','縮小','羽化','平滑','邊框'].map(t=>panel(t,t))},panel('依顏色擴大','依顏色擴大'),panel('選取相似','選取相似'),'-',key('快速遮色片','q','','Q'),panel('把選取範圍存起來','存起來')];}],
    ['濾鏡',()=>[key('再套一次上次的濾鏡','f','ca','Ctrl+Alt+F',S.lastFilter?{}:{on:false,why:'還沒用過濾鏡'}),'-',{n:'一次調好光線顏色…',k:'Ctrl+Shift+A',f:()=>flt('raw')},{n:'鏡頭校正…',f:()=>flt('lcor')},panel('液化…','液化','Ctrl+Shift+X'),'-',...filters()]],
    ['檢視',()=>[key('放大','=','c','Ctrl++'),key('縮小','-','c','Ctrl+-'),id('符合視窗','bFit','Ctrl+0'),id('100%','b100','Ctrl+1'),cmd('200%','view.zoom',{zoom:2}),'-',cmd('尺標','view.rulers',{},'Ctrl+R'),Object.assign(D('顯示格線'),{k:"Ctrl+'"}),D('格線設定…'),D('參考線版面…'),cmd('清掉參考線','guide.clear'),'-',{n:'顯示文字說明',ck:C.text.get(),f:()=>{C.text.set(!C.text.get());if(window.rabyTopFit)rabyTopFit();}},'-',id('快捷鍵','bHelp')]],
    ['視窗',()=>[...rabyDock.items(),'-',{n:'屬性',k:'F5',ck:vis('#props'),f:()=>press('F5')},{n:'圖層',k:'F7',ck:vis('#layersWrap'),f:()=>press('F7')},id('色版…','lChan','',{ck:vis('.chPan')}),id('圖層構圖…','lComps','',{ck:vis('.lcPan')}),id('步驟記錄','bHist','F9',{ck:document.getElementById('bHist')&&$('#bHist').classList.contains('on')}),id('動作','bAct','Alt+F9'),id('資訊','bInfo','F8',{ck:vis('.infoPan')}),{n:'筆刷設定…',ck:vis('.bdPan'),f:()=>{setTool('brush');$('#bdMore').click();}},id('逐格動畫（時間軸）…','lAnim','',{ck:vis('.faPan')}),'-',key('藏起左右面板','Tab','','Tab',{ck:document.body.classList.contains('noPanels')}),'-',...psTabs.list().map(t=>({n:t.name,ck:t.current,f:()=>psTabs.go(t.id)}))]],
    ['AI',()=>[{n:'打字叫 AI 改圖',ck:$('#top').classList.contains('aiOn'),f:aiAsk},id('AI 生圖…','bGen'),{n:'改寫這段文字',sub:['更吸睛','更短','更口語'].map(t=>Object.assign(panel(t,t),sel()&&sel().type==='text'?{}:{on:false,why:'要先點一個文字圖層'}))},'-',id('連接 AI…','bAI'),id('去背 API…','bApi')]]
  ],{before});}
/* 圖層面板最上面：混合模式、不透明、鎖定（從屬性面板搬過來，是同一顆控制項） */
function psHead(P){let h=$('#lhead');if(!h){h=el('div');h.id='lhead';$('#layers').before(h);}h.textContent='';const l=sel();h.classList.toggle('none',!l);
  const r1=el('div','lh1');h.append(r1);if(!l){r1.append(uiRow('正常',el('span','','')),uiRow('不透明',el('span','','100')));h.append(uiRow('鎖定',el('span','','')));return;}
  const rows=[...P.querySelectorAll('.row')],lab=r=>((r.querySelector('label')||{}).textContent||'').trim(),bl=rows.find(r=>lab(r)==='混合模式'),op=rows.find(r=>lab(r)==='不透明')||(l.type==='adjust'&&!l.tmpAdj?rows.filter(r=>lab(r)==='強度').pop():null),lk=P.querySelector('.lkRow');
  const C=window.rabyCompact,nm=(row,t)=>{const r=row.querySelector('input[type=range]');row.querySelector('label').textContent=t;if(r&&C&&C.num)C.num(r,r.nextElementSibling,{unit:'%'});return row;};
  if(bl){bl.querySelector('label').remove();bl.title='混合模式';r1.append(bl);}if(op)r1.append(nm(op,'不透明'));const r2=el('div','lh1');h.append(r2);if(lk)r2.append(lk);
  if(['image','text','shape'].includes(l.type)){const f=nm(uiRow('填滿',uiRange(l,()=>Math.round((l.fillO==null?1:l.fillO)*100),v=>{if(v>=100)delete l.fillO;else l.fillO=v/100;},0,100,1)),'填滿');f.title='填滿：只讓圖層內容變透明，陰影、描邊、光暈留著（填滿 0%＋描邊＝空心字）';r2.append(f);refreshProps();}}
/* v421 照 RA 桌面上的 Photoshop 圖層面板整理：
   - 圖層下面一行一行列出它的效果（陰影、描邊…）和濾鏡，每個都有眼睛；點兩下改數值；右邊 fx 旁的箭頭收合。關掉的效果記在 l.fxOff（留在清單、變淡，不是刪掉）。
   - 上面一排找圖層：照種類（圖片、調整、文字、形狀、智慧型物件）或名字，只看符合的（群組打平）。
   - 填滿 l.fillO（0-1，沒有＝100%）：只有內容變透明，陰影、描邊、外光暈留著。做法：有效果時整層畫好後，用「沒有效果的內容」挖掉 (1−填滿)。內部效果（疊加、內陰影、內光暈）會跟內容一起變淡，這點跟 Photoshop 不同。
   - 下面的 fx 圖示＝選一種效果直接打開（psFxMenu）。 */
const PSFX=()=>[['sh','陰影'],['ol','外框描邊'],...FXUI.map(f=>[f[0],f[1]])];
function psFxOn(l,k){return k==='sh'?!!(l.sh&&l.sh.on):k==='ol'?!!(l.ol&&l.ol.on):!!(l.fx&&l.fx[k]&&l.fx[k].on);}
function psFxSet(l,k,v){if(k==='sh'||k==='ol')l[k]={...l[k],on:v};else l.fx={...(l.fx||{}),[k]:{...fxGet(l,k),on:v}};}
function psFxOpen(l,k){if(S.sel!==l.id)select(l.id);const C=window.rabyCompact,P=$('#props'),n=k==='sh'?'陰影':k==='ol'?'外框描邊':'圖層樣式';buildProps();if(C)C.open(P,n);const t=(PSFX().find(x=>x[0]===k)||[])[1],r=[...P.querySelectorAll('.row')].find(r=>r.firstElementChild&&r.firstElementChild.textContent.trim()===t&&r.offsetParent)||[...P.querySelectorAll('h4')].find(h=>(h._full||h.textContent).startsWith(n));if(r)r.scrollIntoView({block:'start'});}
function psFxMenu(p){p.textContent='';const l=sel(),ok=l&&['image','text','shape'].includes(l.type);PSFX().forEach(([k,n])=>{const b=el('button'),c=el('span','ck',ok&&psFxOn(l,k)?'✓':'');b.type='button';b.append(c,document.createTextNode(n));b.disabled=!ok;if(!ok)b.title='先點一個圖片、文字或形狀圖層';b.onclick=()=>psFxPick(l,k,n);p.append(b);});}
function psFxPick(l,k,n){if(!psFxOn(l,k)){psFxSet(l,k,true);if(l.fxOff)l.fxOff=l.fxOff.filter(x=>x!==k);S._lbl='加效果：'+n;commit();}psFxOpen(l,k);}
(function(){
  LKEYS.unshift([l=>l.fillO==null?1:l.fillO,'改填滿'],[l=>(l.fxOff||[]).join(),'顯示／隱藏效果']);
  const _dl=drawLayer;drawLayer=function(c,l,k){const f=l&&l.fillO;if(f==null||f>=1||l.type==='adjust'||l.type==='group')return _dl.apply(this,arguments);
    if(!fxOn(l)&&!l.sh.on&&!(l.ol&&l.ol.on))return _dl.call(this,c,{...l,opacity:l.opacity*f,fillO:null},k);
    const[t,tc]=subCv(c.canvas,k),[m,mc]=subCv(c.canvas,k);_dl.call(this,tc,{...l,opacity:1,blend:'source-over',fillO:null},k);
    _dl.call(this,mc,{...l,opacity:1,blend:'source-over',fillO:null,fx:{},sh:{...l.sh,on:false},ol:{...(l.ol||{}),on:false}},k);
    tc.save();tc.setTransform(1,0,0,1,0,0);tc.globalAlpha=1-f;tc.globalCompositeOperation='destination-out';tc.drawImage(m,0,0);tc.restore();putSub(c,t,l.opacity,l.blend||'source-over');};
  reg('layer.fillOpacity','填滿：只讓圖層內容變透明，陰影、描邊、外光暈留著','layer, percent（0到100）',a=>{const l=cmdLayer(a);if(l.type==='adjust'||l.type==='group')throw new Error('調整圖層、群組沒有填滿');const v=+a.percent;if(!isFinite(v)||v<0||v>100)throw new Error('percent 要 0 到 100');if(v>=100)delete l.fillO;else l.fillO=v/100;S._lbl='改填滿';});
  reg('layer.effectVisible','顯示／隱藏圖層的某個效果（留在清單裡，不是刪掉）','layer, effect（sh 陰影、ol 描邊、co、go、og、ig、is、bv、sa、po；all＝全部）, on',a=>{const l=cmdLayer(a);psFxEye(l,a.effect||'all',a.on);});
})();
function psFxEye(l,k,v){const all=PSFX().map(x=>x[0]).filter(x=>psFxOn(l,x)||(l.fxOff||[]).includes(x)),ks=k==='all'?all:[k];if(!ks.length||ks.some(x=>!all.includes(x)))throw new Error('這一層沒有這個效果');if(v==null)v=!ks.some(x=>psFxOn(l,x));const off=new Set(l.fxOff||[]);ks.forEach(x=>{psFxSet(l,x,!!v);v?off.delete(x):off.add(x);});if(off.size)l.fxOff=[...off];else delete l.fxOff;S._lbl='顯示／隱藏效果';}
function psLayerUI(C){
  const css=el('style');css.textContent='#layers .fxr{display:flex;align-items:center;gap:6px;height:22px;font-size:12px;color:var(--mut);cursor:default;user-select:none}#layers .fxr:hover{background:#ffffff0a}#layers .fxr .ey{width:18px;height:20px;display:grid;place-items:center;cursor:pointer}#layers .fxr .ey.no svg{opacity:.18}#layers .fxB{display:inline-flex;align-items:center;color:var(--mut);font:italic 600 12px Georgia,serif;cursor:pointer;padding:0 2px;flex:none}#layers .fxB i{font:normal 9px sans-serif;margin-left:4px}#layers .layer .tp svg{display:block;margin:auto}#layers .grp{display:inline-flex;align-items:center;gap:3px}#lfind{display:flex;align-items:center;gap:1px;padding:5px 8px 0}#lfind input{flex:1;min-width:0;height:26px;padding:0 8px 0 26px;font-size:12px;user-select:text}#lfind .ic{position:absolute;margin:0 0 0 6px;pointer-events:none;color:var(--mut)}#lfind .ic svg{display:block}#lfind button{width:26px!important;height:26px!important;flex:none}#lfind button.on{background:var(--acc)!important;color:#fff!important}#lhead{padding-top:5px!important}#lhead .lh1{justify-content:space-between}#lhead .lh1 .lkRow{margin:0!important}#lhead .lh1 .lkRow label.chk{width:25px!important}#lhead .cmpNum input{width:43px}';document.head.append(css);
  const F={q:'',k:''},KIND={img:['圖片',l=>l.type==='image'&&!l.so&&!l.vec],adjust:['調整圖層',l=>l.type==='adjust'],type:['文字',l=>l.type==='text'],shape:['形狀',l=>l.type==='shape'],smart:['智慧型物件',l=>!!(l.so||l.vec)]},on=()=>!!(F.q||F.k);
  const bar=el('div');bar.id='lfind';const ic=el('span','ic');ic.innerHTML=C.svg('search',15);const q=el('input');q.type='text';q.placeholder='找圖層';q.oninput=()=>{F.q=q.value.trim().toLowerCase();buildLayers();};q.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){q.value='';F.q='';buildLayers();q.blur();}};bar.append(ic,q);
  Object.entries(KIND).forEach(([k,v])=>{const b=el('button','icB');b.type='button';b.innerHTML=C.svg(k,16);b.title='只看'+v[0]+'圖層：再按一次看全部';b.dataset.k=k;b.onclick=()=>{F.k=F.k===k?'':k;bar.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.k===F.k));buildLayers();};bar.append(b);});$('#layers').before(bar);
  const _lr=layerRows;layerRows=function(){if(!on())return _lr();return[...S.layers].reverse().filter(l=>!l.tmpAdj&&!l.qm&&(!F.k||KIND[F.k][1](l))&&(!F.q||String(l.name).toLowerCase().includes(F.q)||l.type==='text'&&String(l.text).toLowerCase().includes(F.q))).map(l=>[l,0]);};
  const shut=new Set();
  const _bl=buildLayers;buildLayers=function(){const r=_bl.apply(this,arguments),box=$('#layers'),rows=layerRows(),els=[...box.querySelectorAll('.layer')];if(els.length!==rows.length)return r;
    if(on()&&!rows.length){const n=el('div','','沒有符合的圖層');n.style.cssText='padding:14px;color:var(--mut);font-size:12px;text-align:center';box.append(n);}
    rows.forEach(([l,lv],i)=>{const R=els[i],nm=R.querySelector('.nm'),tp=R.querySelector('.tp');if(tp){if(l.type==='group'){const o=l.open;tp.classList.add('grp');tp.innerHTML='<i style="font:normal 9px sans-serif">'+(o?'▾':'▸')+'</i>'+C.svg('folder',16);tp.style.width='auto';}else if(l.type==='text'||l.type==='adjust')tp.innerHTML=C.svg(l.type==='text'?'type':'adjust',17);}
      const fx=PSFX().filter(([k])=>psFxOn(l,k)||(l.fxOff||[]).includes(k)),sf=l.sf||[];if(!fx.length&&!sf.length)return;if(nm)for(const n of nm.childNodes)if(n.nodeType===3)n.textContent=n.textContent.replace(/\s*ƒx$/,'');
      const b=el('span','fxB'),cl=shut.has(l.id);b.innerHTML='fx<i>'+(cl?'▾':'▴')+'</i>';b.title=(cl?'展開':'收起')+'效果';b.onclick=e=>{e.stopPropagation();cl?shut.delete(l.id):shut.add(l.id);buildLayers();};(R.querySelector('.lock')||R).before(b);if(cl)return;let at=R;
      const add=(n,show,eye,dbl,ind)=>{const d=el('div','fxr'),e=el('span','ey'+(show?'':' no'));d.style.paddingLeft=(30+lv*14+ind)+'px';e.innerHTML=C.svg('eye',14);e.title='顯示／隱藏';e.onclick=x=>{x.stopPropagation();eye();};d.append(e,el('span','',n));if(dbl){d.title='點兩下改數值';d.ondblclick=dbl;}d.onclick=()=>{if(S.sel!==l.id)select(l.id);};at.after(d);at=d;};
      if(fx.length){const any=fx.some(([k])=>psFxOn(l,k));add('效果',any,()=>{psFxEye(l,'all',!any);commit();buildProps();},null,0);fx.forEach(([k,n])=>add(n,psFxOn(l,k),()=>{psFxEye(l,k);commit();buildProps();},()=>psFxOpen(l,k),14));}
      if(sf.length){const any=sf.some(f=>f.on!==false);add('濾鏡',any,()=>{l.sf=l.sf.map(f=>({...f,on:!any}));S._lbl='顯示／隱藏濾鏡';commit();buildProps();},null,0);sf.forEach((f,j)=>add((FILTERS[f.k]?FILTERS[f.k].n:f.k).replace(/（.*$/,''),f.on!==false,()=>{l.sf=l.sf.map((g,x)=>x===j?{...g,on:g.on===false}:g);S._lbl='顯示／隱藏濾鏡';commit();buildProps();},()=>{if(S.sel!==l.id)select(l.id);filterDialog(l,j,false);},14));}});
    return r;};
  window.psLayerFind={set:(q0,k)=>{F.q=(q0||'').toLowerCase();F.k=k||'';q.value=q0||'';bar.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x.dataset.k===F.k));buildLayers();}};
  reg('layer.filter','圖層面板只看某些圖層（空白＝全部）','text（名字）, kind（img、adjust、type、shape、smart）',a=>{if(a.kind&&!KIND[a.kind])throw new Error('kind 要是 '+Object.keys(KIND).join('、'));psLayerFind.set(a.text,a.kind);return{nocommit:true,result:layerRows().map(r=>r[0].name)};});}
/* v421 上方選項列（照 Photoshop）：筆刷＝一顆「圓點＋大小」，按了才出現大小、硬度、樣式；不透明、容差＝數字欄＋下拉滑桿；移動＝對齊圖示；文字＝字型、粗細、大小、對齊、顏色（改目前選的文字圖層）。 */
function psOptBar(C,opt,USE){
  const css=el('style');css.textContent='#opt{gap:10px}#brTip{display:inline-flex;align-items:center;gap:7px;height:28px;padding:0 9px!important}#brTip i{display:grid;place-items:center;width:22px;height:22px}#brTip i b{display:block;border-radius:50%;background:var(--tx)}.brPop{padding:12px 14px!important;gap:10px!important;min-width:250px}.brPop label{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--mut);white-space:nowrap}.brPop label input[type=range]{flex:1}.brPop #bdOpt{flex-wrap:wrap}.brPop #bdOpt label{flex:1 1 100%}.brPop #bdOpt select{flex:1;min-width:0;width:140px}.brPop button{width:auto!important;border:1px solid var(--line)!important;background:var(--panel3)!important}#optSel,#optZm,#optTx,#optMv{display:none;align-items:center;gap:6px}#optTx select{height:28px;max-width:150px}#optTx input[type=color]{width:26px;height:26px;padding:0;border:1.5px solid #ffffff55}#props label.chk{white-space:normal}#optSel .icB.on,#optTx .icB.on{background:#ffffff24!important;color:var(--tx)}#optTx.off,#optMv.off{opacity:.4;pointer-events:none}';document.head.append(css);
  const L=i=>$('#'+i).closest('label'),bt=el('button'),pop=C.mkPop(true);bt.id='brTip';bt.type='button';bt.title='筆刷大小、硬度、樣式（[ ] 也能改大小）';pop.classList.add('brPop');const ls=L('oSize');ls.before(bt);C.opener(bt,pop);pop.append(ls,L('oHard'));const bd=$('#bdOpt');if(bd)pop.append(bd);
  const tip=()=>{const v=+$('#oSize').value,h=+$('#oHard').value,d=Math.max(4,Math.min(20,4+Math.sqrt(v)*1.1));bt.innerHTML='<i><b style="width:'+d+'px;height:'+d+'px;filter:blur('+((100-h)/100*3)+'px)"></b></i>'+v+' ▾';};new MutationObserver(tip).observe($('#oSizeV'),{childList:true,characterData:true,subtree:true});new MutationObserver(tip).observe($('#oHardV'),{childList:true,characterData:true,subtree:true});['oSize','oHard'].forEach(i=>$('#'+i).addEventListener('input',()=>setTimeout(tip,0)));tip();
  C.num($('#oOp'),$('#oOpV'),{unit:'%'});const lt=L('oTol');C.num($('#oTol'),$('#oTolV'));if(lt)[...lt.childNodes].forEach(n=>{if(n.nodeType===3&&n.textContent.trim())n.textContent='容差 ';});
  const mv=el('span');mv.id='optMv';[['靠左','aL'],['水平置中','aC'],['靠右','aR'],['靠上','aT'],['垂直置中','aM'],['靠下','aB']].forEach(([t,i])=>{const b=el('button','',t);b.type='button';b.title='對齊畫布：'+t;C.icon(b,i);b.onclick=()=>{const x=[...$('#props').querySelectorAll('button')].find(z=>(z.getAttribute('aria-label')||z.textContent).trim()===t);if(x)x.click();};mv.append(b);});
  const sm=el('span');sm.id='optSel';[['new','selN','新的選取範圍'],['add','selA','加進選取範圍（Shift）'],['sub','selS','從選取範圍減掉（Alt）'],['int','selI','只留重疊的地方（Shift+Alt）']].forEach(([m,i,t])=>{const b=el('button','',t);b.type='button';b.title=t;C.icon(b,i);b.title=t;b.dataset.m=m;b.onclick=()=>{S.selMode=m;opt();};sm.append(b);});
  const re=el('button','','調整邊緣…');re.type='button';re.title='頭髮、毛邊（Ctrl+Alt+R）';re.onclick=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'r',code:'KeyR',ctrlKey:true,altKey:true,bubbles:true}));sm.append(re);
  const zm=el('span');zm.id='optZm';[['100%','b100'],['符合視窗','bFit']].forEach(([t,i])=>{const b=el('button','',t);b.type='button';b.onclick=()=>document.getElementById(i).click();zm.append(b);});
  const tx=el('span');tx.id='optTx';const cur=()=>{const l=sel();return l&&l.type==='text'?l:null;},put=f=>{const l=cur();if(!l)return;f(l);measureText(l);touch(l);commit();buildProps();more();};
  const ff=el('select'),fw=el('select'),fs=el('input'),fc=el('input');ff.title='字型';fw.title='粗細';fs.title='大小';fc.title='文字顏色';fc.type='color';[['400','一般'],['700','粗體'],['900','特粗']].forEach(([v,n])=>fw.append(new Option(n,v)));fs.type='text';fs.inputMode='decimal';const fsw=el('span','cmpNum');fsw.append(fs);fs.style.width='48px';
  ff.onchange=()=>put(l=>l.font=ff.value);fw.onchange=()=>put(l=>l.weight=fw.value);fs.onchange=()=>{const v=parseFloat(fs.value);if(v>0)put(l=>{l.size=clamp(v,4,2000);});};fs.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')fs.blur();};fc.onchange=()=>put(l=>l.color=fc.value);tx.append(ff,fw,fsw);
  const al=[['left','taL','文字靠左'],['center','taC','文字置中'],['right','taR','文字靠右']].map(([v,i,t])=>{const b=el('button','',t);b.type='button';C.icon(b,i);b.dataset.v=v;b.onclick=()=>put(l=>l.align=v);tx.append(b);return b;});tx.append(fc);
  $('#opt .optN').after(mv,sm,zm,tx);window.psOptSync=()=>opt();
  function more(){const t=S.tool,l=sel(),brush=USE.oSize.includes(t);bt.style.display=brush?'':'none';mv.style.display=t==='move'?'inline-flex':'none';sm.style.display=t==='marq'||t==='lasso'?'inline-flex':'none';zm.style.display=t==='zoom'||t==='hand'?'inline-flex':'none';sm.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===(S.selMode||'new')));mv.classList.toggle('off',!(l&&['image','text','shape'].includes(l.type)));const ed=t==='text'||!!inl;tx.style.display=ed?'inline-flex':'none';if(ed){mv.style.display=sm.style.display=zm.style.display='none';}const c=cur();tx.classList.toggle('off',!c);
    if(ed){if(ff.options.length!==FONTS.length){ff.textContent='';FONTS.forEach(([n,v])=>ff.append(new Option(n,v)));}if(c){ff.value=c.font;fw.value=String(c.weight);fs.value=Math.round(c.size*10)/10;fc.value=c.color;al.forEach(b=>b.classList.toggle('on',b.dataset.v===c.align));}}}
  opt.more=more;const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);more();return r;};}
/* v419 精簡介面（PS 的設定；共用做法在 shared/compact.js）：常用的放外面、少用的收進選單或收合、說明滑過才出現。 */
(function(){const C=window.rabyCompact;if(!C)return;
  /* 左邊工具：31 個疊成 15 格 */
  const tl=C.tools({box:$('#tools'),current:()=>S.tool,set:t=>setTool(t),groups:[['move'],['marq','lasso'],['qsel','wand'],['crop','pcrop'],['pick','csamp'],['spot','heal'],['brush','hbr'],['clone'],['eraser','bger'],['grad','bucket'],['focus','smudge','dodge'],['pen'],['text'],['rect','ellipse','poly','line','csh'],['frame'],['hand'],['zoom']]});
  /* 上方選項列：只顯示目前工具用得到的 */
  const css=document.createElement('style');css.textContent='#app{grid-template-columns:50px 1fr 300px!important}body.showTxt #app{grid-template-columns:66px 1fr 300px!important}body.noPanels #app{grid-template-columns:0 1fr 0!important}.cHide{display:none!important}#lbtns{flex-wrap:nowrap;justify-content:flex-end;gap:2px;padding:5px 8px}#lbtns button.icB{flex:none;width:32px;height:30px}#layers .eye svg{display:block;margin:auto}#layers .eye.no{opacity:.18}#layers .lock{opacity:0}#layers .layer:hover .lock,#layers .lock.y{opacity:1}#layers .lock svg{display:block;margin:auto}.lkRow{gap:2px!important;margin:0 0 8px!important}.lkRow>label:first-child{width:auto;margin-right:6px}.lkRow label.chk{width:28px;height:26px;display:grid!important;place-items:center;border-radius:7px;cursor:pointer;color:var(--mut)}.lkRow label.chk:hover{background:#ffffff14}.lkRow label.chk input{position:absolute;opacity:0;pointer-events:none}.lkRow label.chk:has(input:checked){background:var(--acc);color:#fff}#swatch{position:relative;display:block!important;flex:none;width:36px;height:36px;margin:8px 0 6px}#swatch input{position:absolute;width:23px;height:23px;padding:0;border-radius:6px;border:1.5px solid #fff9;cursor:pointer}#swatch #oColor{left:1px;top:1px;z-index:1}#swatch #oColor2{right:0;bottom:0}#lhead{padding:7px 10px 3px;border-bottom:1px solid var(--line);min-height:66px;box-sizing:border-box}#lhead .row{margin:0 0 5px!important;gap:6px}#lhead .lh1{display:flex;align-items:center;gap:8px}#lhead .lh1 .row{flex:0 1 auto;min-width:0}#lhead .lh1 select{width:104px;min-width:0}#lhead .lh1 input[type=range]{width:64px;min-width:0}#lhead .row>label:first-child:not(.chk){width:auto!important;white-space:nowrap;margin-right:2px}#lhead.none{opacity:.35;pointer-events:none}#layersWrap{flex:1 1 56%!important}#aiCmd,#aiCmdGo{display:none}#top.aiOn #aiCmd,#top.aiOn #aiCmdGo{display:inline-block}#status{gap:14px}.cmpA2{display:none!important}#props.adv2 .cmpA2:not(.cmpZ){display:flex!important}#props .row>label:first-child:not(.chk){width:72px;white-space:nowrap}.cmpA{display:none!important}#props.adv .cmpA:not(.cmpZ){display:flex!important}.cmpAdvB{border:0!important;background:none!important;box-shadow:none!important;color:var(--mut)!important;font-size:12px;padding:4px 0!important;text-align:left}.cmpAdvB:hover{color:var(--tx)!important}.optN{color:var(--tx)!important;font-weight:600;min-width:52px}';document.head.append(css);
  psLayerUI(C);
  const lab=id=>{const e=$('#'+id);return e&&e.closest('label');},name=el('span','optN','');$('#opt').prepend(name);
  const PAINT=['brush','eraser','bger','clone','heal','spot','focus','smudge','dodge','hbr','qsel'],USE={oSize:[...PAINT,'pen'],oOp:['brush','eraser','clone','heal','hbr'],oHard:PAINT.filter(t=>t!=='qsel'),oTol:['wand','bucket'],oCont:['wand']};
  function opt(){const t=S.tool,b=document.querySelector('#tools button[data-t="'+t+'"] span');name.textContent=b?b.textContent:'';for(const k in USE){const l=lab(k);if(l)l.classList.toggle('cHide',!USE[k].includes(t));}document.querySelectorAll('#opt>.sep').forEach(s=>s.classList.add('cHide'));tl.sync();if(opt.more)opt.more();}
  const _st=setTool;setTool=function(){const r=_st.apply(this,arguments);opt();return r;};opt();
  psOptBar(C,opt,USE);opt();
  /* 上方按鈕：檔案、檢視、AI 三個選單，其餘留圖示 */
  const top=$('#top'),tpl=$('#bTpl');
  const mb=psMenus(C,tpl);
  C.icon($('#bUndo'),'undo');C.icon($('#bRedo'),'redo');const g=el('span','grow');g.style.alignSelf='stretch';mb.buttons[mb.buttons.length-1].after(g);g.after($('#bUndo'),$('#bRedo'));tpl.classList.remove('pri');tpl.childNodes[0].textContent='範本';$('#bExport').classList.add('pri');top.append(tpl,$('#bExport'));
  top.querySelectorAll('.sep').forEach(s=>s.remove());
  /* 選單裡會用到的原本按鈕放進看不見的盒子（id、功能都不變，選單直接按它） */
  const box=el('div');box.id='menuBox';box.hidden=true;document.body.append(box);const MB=['bNew','bOpen','bLoad','bSave','bFit','b100','bHist','bAct','bInfo','bHelp','bGen','bAI','bApi'],stow=()=>MB.forEach(i=>{const e=document.getElementById(i);if(e&&e.parentNode!==box)box.append(e);});stow();let tk=0;new MutationObserver(()=>{if(!tk&&MB.some(i=>{const e=document.getElementById(i);return e&&e.parentNode===top;}))tk=setTimeout(()=>{tk=0;stow();},0);}).observe(top,{childList:true});
  /* 前景色／背景色放在工具列最下面（X 對調） */
  {const l=$('#oColor').closest('label');[...l.childNodes].forEach(x=>{if(x.nodeType===3)x.remove();});l.id='swatch';$('#oColor').title='前景色（X 跟背景色對調）';$('#oColor2').title='背景色、漸層終點';$('#tools').append(l);}
  /* 圖層面板下面：一排圖示，其他收進 ⋯ */
  const lb=$('#lbtns'),IC={lFx:'fx',lMask:'mask',lAdj:'adjust',lGrp:'folder',lAdd:'add',lDel:'trash'};const mp=C.mkPop();['lDup','lUp','lDown','lMerge','lRas','lFill','lComps','lChan','lAnim'].forEach(i=>{const b=document.getElementById(i);if(b){if(b.childNodes[0])b.childNodes[0].textContent=b.childNodes[0].textContent.replace('＋純色','新增純色圖層').replace(/^構圖$/,'圖層構圖…').replace(/^色版$/,'色版…').replace(/^動畫$/,'逐格動畫…').replace(/^複製$/,'複製圖層').replace(/^點陣化$/,'變成圖片（點陣化）');mp.append(b);}});
  Object.keys(IC).forEach(i=>{const b=document.getElementById(i);C.icon(b,IC[i]);if(b)lb.append(b);});const dots=document.createElement('button');dots.id='lMore';dots.type='button';dots.textContent='更多圖層功能';C.icon(dots,'dots');C.opener(dots,mp,'up');lb.prepend(dots);dots.style.marginRight='auto';
  {const fx=$('#lFx');if(fx){const mp=C.mkPop();C.opener(fx,mp,'up');fx.onclick=null;fx.addEventListener('click',()=>psFxMenu(mp),true);}}
  /* 圖層列：眼睛、鎖頭用圖示，沒鎖時滑過才出現 */
  const _bl=buildLayers;buildLayers=function(){const r=_bl.apply(this,arguments);document.querySelectorAll('#layers .eye').forEach(e=>{if(e.textContent==='○')e.classList.add('no');e.innerHTML=C.svg('eye',16);});document.querySelectorAll('#layers .lock').forEach(e=>{if(e.textContent!=='·')e.classList.add('y');e.innerHTML=C.svg('lock',14);});return r;};
  /* 屬性面板：只打開這種圖層最常用的段落 */
  const _bp=buildProps;let n=0;buildProps=function(){n++;let r;try{r=_bp.apply(this,arguments);}finally{n--;}if(n)return r;const P=$('#props');
    P.querySelectorAll('label').forEach(l=>{const t=l.lastChild;if(t&&t.nodeType===3&&t.textContent.trim()==='啟用')t.textContent='';});
    P.querySelectorAll('.lkRow label.chk').forEach(l=>{const t=l.textContent.trim(),k={透明像素:'alpha',影像像素:'pixels',位置:'pos',全部:'lock'}[t];if(!k)return;l.title='鎖定'+t+'：'+(l.title||'');[...l.childNodes].forEach(x=>{if(x.nodeType===3)x.remove();});l.insertAdjacentHTML('beforeend',C.svg(k,16));});
    /* 文字段落：不常用的列（載入字型、段落框、沿路徑、直排、變形）收進「進階」 */
    const l0=sel();if(l0&&l0.type==='text'){const adv=/^(載入這台|段落文字框|沿路徑|排列|文字變形|彎曲|半徑|轉動|位置 ?%|沿路徑位置|自動縮小|字太長|文字變長)/;let on=false,last=null,any=false;for(const k of [...P.children]){if(k.tagName==='H4'){on=k.textContent.startsWith('文字');continue;}if(!on)continue;last=k;if(adv.test(k.textContent.trim())){k.classList.add('cmpA');any=true;}}
      if(any&&last){const b=el('button','cmpAdvB','');const t=()=>b.textContent=P.classList.contains('adv')?'▾ 收起進階':'▸ 進階（段落、直排、彎曲、字型）';b.type='button';b.onclick=()=>{P.classList.toggle('adv');t();};t();last.after(b);}}
    /* 位置與大小：對齊、翻轉用圖示，變形和棚拍背景收進「變形」 */
    {const ic={靠左:'aL',水平置中:'aC',靠右:'aR',靠上:'aT',垂直置中:'aM',靠下:'aB',水平翻轉:'fH',垂直翻轉:'fV'};let on=false,last=null,any=false;for(const k of [...P.children]){if(k.tagName==='H4'){on=k.textContent.startsWith('位置與大小');continue;}if(!on)continue;last=k;
        const bs=k.tagName==='BUTTON'?[k]:[...k.querySelectorAll('button')];if(bs.some(b=>/^(扭曲|透視|液化|操控彎曲|內容感知縮放|棚拍|選取棚拍|填滿畫布|靠左|水平置中)/.test(b.textContent.trim()))){k.classList.add('cmpA2');any=true;}bs.forEach(b=>{const n=ic[b.textContent.trim()];if(n){C.icon(b,n);const L=k.querySelector('label');if(L&&/^旋轉/.test(L.textContent)&&n==='fH')k.style.flexWrap='nowrap';}});}
      if(any&&last){const b=el('button','cmpAdvB','');const t=()=>b.textContent=P.classList.contains('adv2')?'▾ 收起變形':'▸ 變形（扭曲、透視、液化、棚拍背景）';b.type='button';b.classList.add('cmpX');b.onclick=()=>{P.classList.toggle('adv2');t();};t();last.after(b);}}
    /* 圖片：最常用的兩個放外面；文字的 AI 改寫、畫布的一排按鈕收進選單 */
    if(l0&&l0.type==='image'){const b=el('div','btns'),go=(t,k,tip)=>{const x=uiBtn(t,()=>{const y=[...P.querySelectorAll('button')].find(z=>z!==x&&z.textContent.startsWith(k));if(y)y.click();},tip);b.append(x);};go('移除背景','純色背景','純色背景一鍵去背（複雜背景請用「選取主體」）');go('選取主體','選取主體','自動圈出主角');const h=el('h4','','快速動作'),pos=[...P.children].find(k=>k.tagName==='H4'&&k.textContent.startsWith('濾鏡'));if(pos)pos.before(h,b);else P.append(h,b);}
    if(l0)P.querySelectorAll('button').forEach(b=>{if(/^(更吸睛|更短|更口語)$/.test(b.textContent.trim()))(b.closest('.row')||b).classList.add('cmpX');});
    else{let on=false;for(const k of [...P.children]){if(k.tagName==='H4'){on=k.textContent.startsWith('畫布');continue;}if(on)k.querySelectorAll('button').forEach(b=>{if(!/^(影像尺寸|畫布尺寸…)$/.test(b.textContent.trim()))b.classList.add('cmpX');});}}
    P.querySelectorAll('select').forEach(x=>{if(x.options[0]&&x.options[0].text.startsWith('＋ 加濾鏡'))(x.closest('.row')||x).classList.add('cmpX');});
    P.querySelectorAll('.row>label:first-child').forEach(l=>{const m=/^(緞面)（(.+)）$/.exec(l.textContent);if(m){l.textContent=m[1];l.title=m[2];}});
    psHead(P);
    C.sections(P,{key:'raby_ps_secs2',moreName:'效果（陰影、描邊、光暈、斜角）',hide:n=>!(n.startsWith('遮罩')&&sel()&&psMask.of(sel()))&&/^(選取工具|去背|快速修圖|遮罩|濾鏡$|外觀|圖樣|人像修圖|色版運算|印刷尺寸)/.test(n)&&!(n==='濾鏡'&&sel()&&sel().sf&&sel().sf.length)||n.startsWith('智慧型物件')&&!(sel()&&sel().so)||n.startsWith('向量物件')&&!(sel()&&sel().vec),kind:()=>{const l=sel();return(l?l.type:'doc')+(S.selA?'+':'');},main:k=>(k.endsWith('+')?['選取']:[]).concat(S.maskEdit?['遮罩']:[],{text:['文字'],shape:['形狀','向量形狀'],image:['位置與大小','快速動作'].concat(sel()&&sel().sf&&sel().sf.length?['濾鏡']:[]),group:['群組'],adjust:[sel()&&sel().adj?ADJ[sel().adj.k].n:'調整'],doc:['畫布']}[k.replace('+','')]||[]),more:['圖層樣式','陰影','外框描邊','混合範圍']});return r;};
  C.hint($('#sHint'));buildLayers();buildProps();if(window.rabyTopFit)rabyTopFit();
})();

/* v440 大圖省記憶體、筆刷不停頓：
   1. 復原記錄：以前每畫一筆就多留一整張（8000×6000 一張 192MB）。記錄超過 KEEP 之後，趁空檔把離現在最遠的步驟跟隔壁那一步逐點比，
      只留「不一樣的那幾小塊」，整張放掉；復原到那一步時再拼回來（逐點一樣）。差太多的（整張調色）照舊留整張。
      步驟裡的 l.bmp／l.mask 變成 getter（d.get.V＝這個版本），讀了才拼，所以別的程式照常用；不想觸發的要先看 getOwnPropertyDescriptor。
   2. 備用畫布 spare：用筆刷類工具時，存檔後在空檔先把這一層一條一條複製好，下一筆按下去直接拿來用（cloneCv 會自己看），以前每一筆開頭要停下來複製整張。
   3. 畫布上的 __chg（改了哪一塊）用完就清，不然會一直抓住上一張不放。 */
(()=>{
  const LOW=(navigator.deviceMemory||8)<=4,KEEP=window.rabyMob?1.2e8:LOW?2.5e8:7e8,T=512,PAINT=new Set(['brush','eraser','clone','heal','spot','focus','smudge','dodge','hbr','bger']),NO=new WeakMap();
  const VER=new WeakMap(),verOf=cv=>{let v=VER.get(cv);if(!v)VER.set(cv,v={cv,link:null});return v;};let act=0;
  for(const t of['pointerdown','pointermove','pointerup','wheel','keydown'])addEventListener(t,e=>{if(t!=='pointermove'||e.buttons)act=performance.now();},{capture:true,passive:true});
  const busy=()=>drag||ptrDown||performance.now()-act<220;
  const idle=()=>new Promise(r=>{const f=()=>busy()?setTimeout(f,90):window.requestIdleCallback?requestIdleCallback(()=>busy()?f():r(),{timeout:400}):setTimeout(r,12);f();});
  function getV(v){if(v.cv)return v.cv;const L=[];let u=v;while(!u.cv){L.push(u);u=u.link.to;}const c=cloneCv(u.cv),x=c.getContext('2d');let b=null;while(L.length)for(const p of L.pop().link.t){x.putImageData(new ImageData(p.d,p.w,p.h),p.x,p.y);b=b?[Math.min(b[0],p.x),Math.min(b[1],p.y),Math.max(b[2],p.x+p.w),Math.max(b[3],p.y+p.h)]:[p.x,p.y,p.x+p.w,p.y+p.h];}
    if(b)c.__chg={base:u.cv,box:b};v.cv=c;v.link=null;VER.set(c,v);later();return c;}
  const raw=(l,k)=>{const d=Object.getOwnPropertyDescriptor(l,k);return d?d.get?d.get.V:d.value?verOf(d.value):null:null;};
  function lazy(l,k,v){const g=()=>getV(v);g.V=v;Object.defineProperty(l,k,{enumerable:true,configurable:true,get:g,set(x){Object.defineProperty(l,k,{value:x,writable:true,enumerable:true,configurable:true});}});}
  const sa=mk(T,T).getContext('2d',{willReadFrequently:true}),sb=mk(T,T).getContext('2d',{willReadFrequently:true});sa.globalCompositeOperation=sb.globalCompositeOperation='copy';
  /* A 跟 B 不一樣的小塊（留 A 的像素）；差太多回傳 null */
  async function diff(A,B){const W=A.width,H=A.height,out=[],max=W*H*4*.5;let n=0,t0=0;for(let y=0;y<H;y+=T)for(let x=0;x<W;x+=T){if(performance.now()-t0>7){await idle();t0=performance.now();}
      const w=Math.min(T,W-x),h=Math.min(T,H-y);sa.drawImage(A,x,y,w,h,0,0,w,h);sb.drawImage(B,x,y,w,h,0,0,w,h);const p=new Uint32Array(sa.getImageData(0,0,w,h).data.buffer),q=new Uint32Array(sb.getImageData(0,0,w,h).data.buffer);
      let x0=w,x1=-1,y0=-1,y1=-1;for(let j=0;j<h;j++){const o=j*w;let a=0;while(a<w&&p[o+a]===q[o+a])a++;if(a===w)continue;let b=w-1;while(p[o+b]===q[o+b])b--;if(y0<0)y0=j;y1=j;if(a<x0)x0=a;if(b>x1)x1=b;}
      if(x1<0)continue;const d=sa.getImageData(x0,y0,x1-x0+1,y1-y0+1);out.push({x:x+x0,y:y+y0,w:d.width,h:d.height,d:d.data});n+=d.data.length;if(n>max)return null;}
    return{t:out,n};}
  const steps=()=>hist.map((h,i)=>[Math.abs(i-hi),i,h]).sort((a,b)=>b[0]-a[0]);
  function total(cur){const seen=new Set();let n=0;for(const h of hist)for(const l of h.layers)for(const k of['bmp','mask']){const v=raw(l,k);if(v&&v.cv&&!cur.has(v.cv)&&!seen.has(v.cv)){seen.add(v.cv);n+=v.cv.width*v.cv.height*4;}}return n;}
  const curSet=()=>{const s=new Set();for(const l of S.layers){s.add(l.bmp);s.add(l.mask);if(l.so)s.add(l.so.src);}return s;};
  /* 找下一個可以壓的：[這個版本, 隔壁版本] */
  function next(cur){for(const[far,i,h]of steps()){if(far<2)break;const st=i<hi?1:-1;for(const l of h.layers)for(const k of['bmp','mask']){const v=raw(l,k);if(!v||!v.cv||cur.has(v.cv)||v.cv.width*v.cv.height<1e6)continue;
        for(let j=i+st;j>=0&&j<hist.length;j+=st){const q=hist[j].layers.find(z=>z.id===l.id),u=q&&raw(q,k);if(!u)break;if(u!==v){if(u.cv&&u.cv.width===v.cv.width&&u.cv.height===v.cv.height&&NO.get(v)!==u)return[v,u];break;}if(j===hi)break;}}}return null;}
  function put(v,link){const A=v.cv;if(curSet().has(A))return;v.link=link;v.cv=null;VER.delete(A);for(const h of hist)for(const l of h.layers)for(const k of['bmp','mask'])if(Object.getOwnPropertyDescriptor(l,k)?.value===A)lazy(l,k,v);}
  let run=false,again=false,tm=0;
  async function pass(){if(run){again=true;return;}run=true;try{await idle();
      for(const h of[...hist,{layers:S.layers}])for(const l of h.layers)for(const k of['bmp','mask']){const d=Object.getOwnPropertyDescriptor(l,k),c=d&&(d.get?d.get.V.cv:d.value);if(c&&c.__chg&&!l.__live)c.__chg=null;}
      await prep();for(let g=0;g<60;g++){const cur=curSet();if(total(cur)<=KEEP)break;const nx=next(cur);if(!nx)break;const[v,u]=nx;const A=v.cv,B=u.cv,d=await diff(A,B);if(!d||v.cv!==A||u.cv!==B){NO.set(v,u);continue;}put(v,{to:u,t:d.t,n:d.n});}
    }catch(e){console.warn('整理復原記錄',e);}finally{run=false;if(again){again=false;later();}}}
  const later=()=>{clearTimeout(tm);tm=setTimeout(pass,260);};
  async function prep(){const l=sel(),c=l&&l.type==='image'&&(S.maskEdit&&l.mask?l.mask:l.bmp);if(LOW||!c||l.qm||l.locked||!PAINT.has(S.tool)||c.width*c.height<6e6){if(spare)spare=null;return;}if(spare&&spare.of===c)return;
    const H=c.height,cv=mk(c.width,H),x=cv.getContext('2d'),st=Math.max(64,Math.ceil(2.5e6/c.width));let y=0;const s={of:c,cv,fin(){if(y<H){x.drawImage(c,0,y,c.width,H-y,0,y,c.width,H-y);y=H;}}};spare=s;
    while(y<H&&spare===s){const h=Math.min(st,H-y);x.drawImage(c,0,y,c.width,h,0,y,c.width,h);y+=h;await idle();}}
  const _c=commit;commit=function(){spare=null;const r=_c.apply(this,arguments);later();return r;};
  const _r=restore;restore=function(){const r=_r.apply(this,arguments);spare=null;later();return r;};
  const _t=setTool;setTool=function(){const r=_t.apply(this,arguments);later();return r;};
  const _s=select;select=function(){const r=_s.apply(this,arguments);later();return r;};
  window.psLite={raw,total:()=>total(curSet()),pass,spare:()=>spare,stat:()=>{let k=0,n=0;for(const h of hist)for(const l of h.layers){const v=raw(l,'bmp');if(v&&!v.cv){k++;n+=v.link.n;}}return{steps:hist.length,real:total(curSet()),packed:k,bytes:n};},busy:()=>run};
})();

/* ===== v441 大圖全自動（規則在 exportImage 上面的 outK／lightDoc）：匯出視窗的倍率直接寫出像素；「印刷尺寸」不用先選，畫布多大都一樣操作 ===== */
(function(){const d=$('#dExp'),sc=$('#eScale');if(!d||!sc)return;new MutationObserver(()=>{if(!d.open)return;const[w,h]=dimOf();for(const o of sc.options){const k=+o.value;o.textContent=(k===1?'原尺寸':k+' 倍')+'（'+Math.round(w*k)+' × '+Math.round(h*k)+'）';o.hidden=o.disabled=k>1&&Math.max(w,h)*k>16000;}if(sc.selectedOptions[0].disabled)sc.value='1';}).observe(d,{attributes:true,attributeFilter:['open']});
  reg('export.image','匯出圖片（大圖自動用原尺寸）','format（png／jpg／webp）, scale（倍率，預設 1＝原尺寸）, quality（0-1）, name, noDownload',async a=>{a=a||{};const f=({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'})[a.format||'png'];if(!f)throw new Error('format 要 png、jpg 或 webp');const r=await exportOut({type:f,scale:+a.scale||1,quality:a.quality});if(!r)throw new Error('太大了，單張圖片裝不下，請用 export.print 存成 PDF');window.__psOutLast=r.blob;if(!a.noDownload)download(r.blob,(a.name||'raby-ps')+'.'+(a.format||'png'));return{nocommit:true,result:{w:r.w,h:r.h,bytes:r.blob.size}};});
  reg('doc.new','新增畫布（像素；太大自動用輕的畫布做，匯出是原尺寸）','w, h, bg, transparent',a=>{const w=Math.round(+a.w),h=Math.round(+a.h);if(!(w>0&&h>0&&w<=40000&&h<=40000))throw new Error('寬高要 1～40000');if(window.psTabs)psTabs.fresh(a.name);S.layers=[];S.sel=null;S.selA=null;S.crop=null;cache.clear();S.noWelcome=true;S.doc={...lightDoc(w,h),bg:a.bg||'#ffffff',bgOn:!a.transparent,user:true};S._lbl='新增畫布';fit();return{w,h,workW:S.doc.w,workH:S.doc.h};});
})();

/* ===== v447 同時開好幾份文件（分頁，像影像軟體畫面上面那一排）=====
   現在編輯的那份照舊放在 S.doc／S.layers／hist／hi…；其他的收在 T[i].st。換分頁＝把這些欄位整組換掉（KEYS），復原記錄、縮放、選取各自分開。
   新增、開圖片、開 PSD、開專案、從別的工具送來都走 psTabs.fresh(名字)：目前這份是空的就直接用，不然收起來、換一份新的（之後的程式照舊寫 S.doc）。要放進目前這份＝拖到畫面上、貼上、檔案選單「放進目前這份」。
   新加的「跟著文件走」的狀態：放在 S 上的加進 KEYS，模組自己的變數聽 window 的 psdoc 事件重設。
   自動存檔（IndexedDB raby-ps）：'auto'＝目前這份（多了 tab、name、ts，首頁照舊讀它），'doc:編號'＝其他份，'tabs'＝{cur,list}。重開時其他份先不解開（raw），點到才讀。 */
window.psTabs=(function(){
  const KEYS=['doc','layers','sel','multi','selA','zoom','panX','panY','savedSels','snaps','cloneSrc','cloneOff','lastPaint','solo','noWelcome','maskEdit'];
  let T=[],cur=null,no=1,ready=false,ld=null,ph=false;const box=el('div');box.id='docTabs';$('#stage').before(box);
  const rec=n=>({id:no++,name:n||'',st:null,raw:null,saved:null});
  cur=rec();T.push(cur);
  const nameOf=t=>{if(t.name)return t.name;if(!t.n){let n=1;while(T.some(x=>x!==t&&!x.name&&x.n===n))n++;t.n=n;}return'未命名'+(t.n>1?' '+t.n:'');};
  const blank=()=>!S.layers.length&&!S.doc.user&&hist.length<2&&!cur.name;
  function busy(){if(window.psSmartEdit&&psSmartEdit.editing())return'先按上面的「完成」或「取消」，結束智慧型物件的內容';if(window.psPhotoRT&&psPhotoRT.rt)return'這個視窗正在修 AI 的照片，先送回去或按「不送了」';return'';}
  /* 收起目前這份：先把做到一半的事結束 */
  function leave(){const w=busy();if(w)throw new Error(w);dispatchEvent(new Event('psleave'));if(typeof inlineEnd==='function')inlineEnd();if(window.psDirectAdjust&&psDirectAdjust.active())psDirectAdjust.finish(true);psSpotBg.flush();
    if(S.pup)pupCancel();if(S.warp)warpCancel();if(S.liq)restore(hi);S.cmv=null;S.pc=null;const t=S.tool;if(S.pen||S.crop||t==='pcrop')setTool('move');drag=null;S.crop=null;S.pen=null;return t;}
  function stash(){const st={hist,hi,start:hist[0]};KEYS.forEach(k=>st[k]=S[k]);cur.st=st;cur.ename=$('#eName').value;keep(cur);trim();}
  /* 收起來的那份馬上存一次（serializeAuto 開頭就把圖層抄好了，之後換掉 S 沒關係） */
  function keep(t){if(!db||!ready)return;clearTimeout(saveT);serializeAuto().then(v=>put(v,'doc:'+v.tab)).catch(()=>{});}
  /* 沒在看的分頁只留一點復原步驟：全部加起來超過預算時，從最久沒看的丟最舊的步驟 */
  function trim(){const seen=new Set();let tot=0;const o=T.filter(t=>t!==cur||t.st).filter(t=>t.st).sort((a,b)=>(b.t||0)-(a.t||0));for(const t of o){t._b=[];for(let i=t.st.hist.length-1;i>=0;i--){t._b[i]=histBytes(t.st.hist[i],seen);tot+=t._b[i];}}
    for(const t of o.reverse())while(tot>HIST_BUDGET*.6&&t.st.hi>0&&t.st.hist.length>1){tot-=t._b.shift()||0;t.st.hist.shift();t.st.hi--;}}
  const put=(v,k)=>new Promise(res=>{if(!db)return res();try{const x=db.transaction('kv','readwrite');if(v===undefined)x.objectStore('kv').delete(k);else x.objectStore('kv').put(v,k);x.oncomplete=()=>res(true);x.onerror=x.onabort=()=>res(false);}catch(e){res(false);}});
  const index=()=>{if(ready)put({cur:cur.id,list:T.map(t=>({id:t.id,name:t.name}))},'tabs');};
  function blankState(){S.doc={w:1080,h:1080,bg:'#ffffff',bgOn:true};S.layers=[];S.sel=null;S.multi=[];S.selA=null;S.savedSels=[];S.snaps=[];S.cloneSrc=S.cloneOff=S.lastPaint=S.solo=null;S.maskEdit=false;hist=[];hi=-1;}
  function swapped(tool){cache.clear();guides=[];lowC=null;viewK=0;kT=panT=0;compPart=null;cur.t=performance.now();dispatchEvent(new CustomEvent('psdoc',{detail:{id:cur.id,start:cur.st&&cur.st.start}}));$('#eName').value=cur.ename||cur.name||'raby-ps';if(tool)setTool(tool);}
  function fresh(name,raw){if(ld){/* 正在打開收著的那份：讀好了才把目前這份換掉 */const t=ld;ld=null;const tl=leave();stash();cur=t;t.raw=null;blankState();swapped(tl);t.st=null;draw();return;}
    if(!ready&&raw){return;}
    name=String(name||'').slice(0,60);if(blank()){leave();cur.name=name;hist=[];hi=-1;$('#eName').value=name||'raby-ps';}
    else{const tl=leave();stash();cur=rec(name);T.push(cur);blankState();swapped(tl);}index();draw();}
  async function go(id){const t=T.find(x=>x.id===id);if(!t)throw new Error('找不到這份文件');if(t===cur)return;const w=busy();if(w)throw new Error(w);
    if(t.raw){if(ld)return;ld=t;box.classList.add('wait');try{await deserialize(t.raw);}finally{ld=null;box.classList.remove('wait');}}
    else{const tl=leave();stash();cur=t;const st=t.st;KEYS.forEach(k=>S[k]=st[k]);hist=st.hist;hi=st.hi;swapped(tl);t.st=null;S.crop=S.crop||null;dirty();buildLayers();buildProps();showWelcome();if(window.rabyHist)rabyHist.refresh();}
    scheduleSave();index();draw();}
  const changed=t=>{const h=t===cur?hist:t.st?t.st.hist:null,i=t===cur?hi:t.st?t.st.hi:0;return h?h.length>1&&t.saved!==h[i]:!!t.raw;};
  async function close(id,force){const was=cur,t=id==null?cur:T.find(x=>x.id===id);if(!t)throw new Error('找不到這份文件');if(t===cur){const w=busy();if(w)throw new Error(w);}
    if(!force&&changed(t)){if(t!==cur)await go(t.id);if(S.layers.length){const a=await rabyChoose('要關掉「'+nameOf(t)+'」嗎？',[['save','存成專案檔再關','之後打開還能分圖層修改'],['drop','不存，直接關','這份的內容會不見']]);if(!a){if(was!==t)await go(was.id);return false;}if(a==='save')saveProject();}}
    const i=T.indexOf(t);if(t===cur){const n=was!==t?was:T[i+1]||T[i-1];if(n)await go(n.id);else{leave();cur=rec();T.push(cur);blankState();S.noWelcome=false;swapped('move');commit();buildProps();fit();}}
    T.splice(T.indexOf(t),1);t.st=t.raw=null;t.gone=true;put(undefined,'doc:'+t.id);index();scheduleSave();draw();return true;}
  /* 把選到的圖層（群組連裡面的）複製到另一份，放在最上面；兩份大小不一樣時照中心對齊 */
  async function copyTo(id){const t=T.find(x=>x.id===id);if(!t||t===cur)throw new Error('要選另一份文件');const want=new Set();selLayers().forEach(l=>{want.add(l.id);if(l.type==='group')descOf(l).forEach(k=>want.add(k.id));});const ls=S.layers.filter(l=>want.has(l.id)&&!l.tmpAdj&&!l.qm).map(cp),W=S.doc.w,H=S.doc.h;if(!ls.length)throw new Error('先在圖層面板點要複製的圖層');
    await go(id);const m=new Map(),dx=(S.doc.w-W)/2,dy=(S.doc.h-H)/2;ls.forEach(l=>m.set(l.id,uid++));ls.forEach(l=>{l.id=m.get(l.id);l.parent=m.get(l.parent)||null;if(l.amask&&(dx||dy)){const c=mk(S.doc.w,S.doc.h);c.getContext('2d').drawImage(l.amask,0,0,l.amask.width,l.amask.height,dx,dy,W,H);l.amask=c;}if(boxy(l)){l.x+=dx;l.y+=dy;}else{l.w=S.doc.w;l.h=S.doc.h;}if(l.so&&l.so.pts)l.so={...l.so,pts:l.so.pts.map(p=>({x:p.x+dx,y:p.y+dy})),box:{...l.so.box,x:l.so.box.x+dx,y:l.so.box.y+dy}};});
    ls[0].clip=ls.length>1?ls[0].clip:false;S.layers.push(...ls);S.noWelcome=true;S.sel=ls[ls.length-1].id;S.multi=[];S._lbl='從另一份複製圖層';commit();buildProps();return ls.map(l=>l.id);}
  const base=f=>f.name.replace(/\.[^.]+$/,'');
  async function open(files){await started;for(const f of files){if(/\.(json)$/i.test(f.name)){try{await deserialize(await f.text());setName(cur,base(f));}catch(e){toast('開啟失敗：'+e.message);}continue;}if(!/\.ps[bd]$/i.test(f.name)){fresh(base(f));S.noWelcome=true;showWelcome();}await importFiles([f]);if(!S.layers.length&&!hist.length){commit();buildProps();fit();}}}
  function picked(files){const f=files||[];if(!f.length)return;const p=api.place;api.place=false;return p?importFiles(f):open(f);}
  function setName(t,n){t.name=String(n||'').trim().slice(0,60);if(t===cur)$('#eName').value=t.name||'raby-ps';index();draw();}
  const cross='<svg viewBox="0 0 12 12" width="10" height="10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>';
  const err=e=>toast((e&&e.message)||String(e));
  function draw(){box.textContent='';document.body.classList.toggle('manyDocs',T.length>1);T.forEach(t=>{const b=el('div','dt'+(t===cur?' on':'')),n=el('span','',nameOf(t)),x=el('button');b.dataset.id=t.id;b.title=nameOf(t)+'：點兩下改名字；圖層可以直接拖過來';n.dataset.rid='tab'+t.id;x.type='button';x.innerHTML=cross;x.title='關閉這份';x.setAttribute('aria-label','關閉這份');b.append(n,x);
      b.onclick=()=>{if(t!==cur)go(t.id).catch(err);};b.onauxclick=e=>{if(e.button===1){e.preventDefault();close(t.id).catch(err);}};n.ondblclick=e=>{e.stopPropagation();rabyRename(n,nameOf(t),v=>setName(t,v));};x.onclick=e=>{e.stopPropagation();close(t.id).catch(err);};
      b.ondragover=e=>{if(t!==cur&&[...e.dataTransfer.types].includes('text/plain')&&!ph){e.preventDefault();b.classList.add('drop');}};b.ondragleave=()=>b.classList.remove('drop');b.ondrop=e=>{const id=+e.dataTransfer.getData('text/plain');b.classList.remove('drop');if(!id||e.dataTransfer.files.length)return;e.preventDefault();e.stopPropagation();if(!selIds().includes(id)){S.sel=id;S.multi=[];}copyTo(t.id).then(()=>toast('已複製到「'+nameOf(t)+'」')).catch(err);};box.append(b);});
    const p=el('button','add');p.type='button';p.textContent='＋';p.title='新增（Ctrl+Alt+N）：再開一份新的，原本的還在。照片檔拖到這一排＝開成新的一份';p.onclick=()=>openNew(false);box.append(p);const on=box.querySelector('.on');if(on)on.scrollIntoView({block:'nearest',inline:'nearest'});}
  /* 照片拖到分頁這一排＝另外開一份（拖到畫面上＝放進目前這份，照舊） */
  box.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)return;e.preventDefault();e.stopPropagation();dragN=0;$('#drop').style.display='none';open([...e.dataTransfer.files]);});
  box.addEventListener('wheel',e=>{box.scrollLeft+=e.deltaY||e.deltaX;},{passive:true});
  const css=el('style');css.textContent=`#docTabs{display:none}
@media(min-width:821px){body:not(.ph) #app{grid-template-rows:auto 38px 30px 1fr 24px}body:not(.ph) #tools{grid-column:1;grid-row:3/5}body:not(.ph) #side{grid-column:3;grid-row:3/5}body:not(.ph) #stage{grid-column:2;grid-row:4}body:not(.ph) #docTabs{grid-column:2;grid-row:3;display:flex}}
body.ph.manyDocs #docTabs{display:flex;order:2;height:34px}body.ph #docTabs .add{display:none}
#docTabs{min-width:0;overflow-x:auto;scrollbar-width:none;align-items:stretch;background:#151517;border-bottom:1px solid var(--line)}#docTabs::-webkit-scrollbar{display:none}
#docTabs .dt{display:flex;align-items:center;gap:4px;flex:none;max-width:220px;padding:0 5px 0 12px;font-size:12px;color:var(--mut);border-right:1px solid var(--line);cursor:default;user-select:none}#docTabs .dt:hover{color:var(--tx)}#docTabs .dt.on{background:var(--panel2);color:var(--tx);box-shadow:inset 0 2px 0 var(--acc)}#docTabs .dt.drop{background:#ffffff22;color:#fff}
#docTabs .dt span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#docTabs .dt button,#docTabs .add{flex:none;display:grid;place-items:center;width:20px;height:20px;align-self:center;padding:0;border:0;background:none;box-shadow:none;color:inherit;opacity:.5;border-radius:6px}#docTabs .dt button:hover,#docTabs .add:hover{opacity:1;background:#ffffff1c}#docTabs .add{width:28px;height:24px;margin:0 4px;font-size:15px}#docTabs.wait{opacity:.6;pointer-events:none}`;document.head.append(css);
  const _sa=serializeAuto;serializeAuto=async function(){const t=cur,v=await _sa.apply(this,arguments);v.tab=t.id;v.name=t.name;v.ts=Date.now();return v;};
  async function store(v){const t=T.find(x=>x.id===v.tab);if(!t||t.gone)return;await put(v,t===cur?'auto':'doc:'+t.id);if(t===cur)index();}
  const _ss=scheduleSave;scheduleSave=function(){if(ld)return;return _ss.apply(this,arguments);};
  const _sz=serialize;serialize=function(){const d=JSON.parse(_sz.apply(this,arguments));if(cur.name)d.name=cur.name;return JSON.stringify(d);};
  saveProject=function(){download(new Blob([serialize()],{type:'application/json'}),(cur.name||'raby-ps-'+stamp())+'.json');cur.saved=hist[hi];toast('專案已下載');};$('#bSave').onclick=()=>saveProject();
  /* 空白文件放進第一張照片：分頁名字跟著照片 */
  const _im=importFiles;importFiles=async function(files){const t=cur,b=!S.layers.length&&!t.name&&files[0]&&!/\.ps[bd]$/i.test(files[0].name),r=await _im.apply(this,arguments);if(b&&t===cur&&S.layers.length&&!t.name)setName(t,base(files[0]));return r;};
  async function boot(auto){const all=await new Promise(res=>{if(!db)return res([]);const o=[];try{const q=db.transaction('kv').objectStore('kv').openCursor();q.onsuccess=()=>{const c=q.result;if(!c)return res(o);if(c.key==='tabs'||/^doc:/.test(c.key))o.push([c.key,c.value]);c.continue();};q.onerror=()=>res(o);}catch(e){res(o);}});
    const ix=(all.find(x=>x[0]==='tabs')||[])[1],docs=new Map();all.forEach(([k,v])=>{if(k!=='tabs'&&v&&v.layers)docs.set(+k.slice(4),v);});if(auto&&auto.tab){const o=docs.get(auto.tab);if(!o||(o.ts||0)<=(auto.ts||0))docs.set(auto.tab,auto);}
    let first=auto;if(ix&&ix.list&&docs.size){const L=ix.list.filter(t=>docs.has(t.id));if(L.length){T=L.map(t=>({id:t.id,name:t.name||'',st:null,raw:docs.get(t.id),saved:null}));no=Math.max(...T.map(t=>t.id))+1;cur=T.find(t=>t.id===ix.cur)||T[0];first=cur.raw;cur.raw=null;}}
    else if(auto&&auto.name)cur.name=auto.name;$('#eName').value=cur.name||'raby-ps';draw();junk=all.map(x=>x[0]).filter(k=>k!=='tabs'&&!T.some(t=>'doc:'+t.id===k));return first;}
  let junk=[],go1;const started=new Promise(r=>go1=r);function start(){ready=true;index();junk.forEach(k=>put(undefined,k));go1();}
  addEventListener('keydown',e=>{if(!(e.ctrlKey&&e.altKey)||e.shiftKey||document.querySelector('dialog[open]'))return;const k=e.key.toLowerCase();if(k==='w'){e.preventDefault();e.stopImmediatePropagation();close().catch(err);}else if((k==='arrowright'||k==='arrowleft')&&T.length>1){e.preventDefault();e.stopImmediatePropagation();const i=T.indexOf(cur)+(k==='arrowright'?1:-1);go(T[(i+T.length)%T.length].id).catch(err);}},true);
  const list=()=>T.map(t=>({id:t.id,name:nameOf(t),current:t===cur})),find=a=>{const v=a&&(a.id!=null?a.id:a.name),t=T.find(x=>x.id===+v)||T.find(x=>nameOf(x)===v);if(!t)throw new Error('找不到這份文件（用 document.list 看有哪些）');return t;};
  const N=async p=>({nocommit:true,result:await p});
  reg('document.list','列出開著的文件','',()=>({nocommit:true,result:list()}));
  reg('document.switch','換到另一份文件','id 或 name',a=>N(go(find(a).id).then(()=>nameOf(cur))));
  reg('document.close','關閉文件（不問，直接關）','id 或 name（不給＝目前這份）',a=>N(close(a&&(a.id!=null||a.name)?find(a).id:null,true)));
  reg('document.rename','改文件名字','to, id 或 name（不給＝目前這份）',a=>{const t=a.id!=null||a.name?find(a):cur;setName(t,a.to);return{nocommit:true,result:nameOf(t)};});
  reg('document.copyLayers','把選到的圖層複製到另一份文件','id 或 name',a=>N(copyTo(find(a).id)));
  window.RABY_KEYS&&RABY_KEYS.push(['Ctrl+Alt+→／←','換到下一份／上一份文件'],['Ctrl+Alt+W','關閉這份文件']);
  const api={fresh,go,close,open,picked,copyTo,list,store,boot,start,cur:()=>cur.id,place:false};draw();return api;
})();

/* v448 面板浮動、拉大小、存工作區（shared/dock.js） */
if(window.rabyDock)rabyDock.init({tool:'ps',flex:1,col:2,panels:[['props','#props','屬性',{h:520}],['layers','#layersWrap','圖層',{own:'#layersWrap .ptitle',h:460}]],split:['#props','#layersWrap'],vis:['#props','#layersWrap'],cls:[['body','noPanels']],toast,reg});

/* ===== v460 存成 PSD（給 Photoshop 用，2012 年的 CS6 也開得起來；寫檔在 shared/psdsave.js）=====
   圖層、巢狀群組、遮罩、剪裁、混合模式、透明度、隱藏、混合範圍、調整圖層照樣存；v479 起文字、純色形狀、圖層樣式、參考線、路徑、色版存成 Photoshop 還能改的（shared/psdlive.js、psLive），向量、智慧型物件、換不了的畫成像素。
   Photoshop 沒有、或算出來顏色差很多的調整（取代顏色、LUT、自然飽和度、色彩平衡、相片濾鏡…）改放一張「到這裡為止的畫面」，看起來一樣。換不了的一定要寫進 notes。 */
(function(){
  const plain=(c,l,k)=>drawLayer(c,{...l,opacity:1,blend:'source-over',bif:null},k);
  const isAdj=l=>l.type==='adjust',isGrp=l=>l.type==='group';
  function trim(cv){const w=cv.width,h=cv.height,d=new Uint32Array(cv.getContext('2d').getImageData(0,0,w,h).data.buffer);let x0=w,x1=-1,y0=-1,y1=-1;
    for(let y=0;y<h;y++){let a=y*w,b=a+w-1;const e=b;while(a<=e&&!(d[a]>>>24))a++;if(a>e)continue;while(!(d[b]>>>24))b--;if(y0<0)y0=y;y1=y;if(a-y*w<x0)x0=a-y*w;if(b-y*w>x1)x1=b-y*w;}
    if(y0<0)return null;const t=mk(x1-x0+1,y1-y0+1);t.getContext('2d').drawImage(cv,-x0,-y0);t.__x=x0;t.__y=y0;return t;}
  /* 這層會畫到哪裡（輸出像素）：圖層拉到畫布外面的部分也一起存，太大才只留畫布裡面 */
  function boxOf(l,K,W,H){const s=source(l),a=l.rot||0,co=Math.abs(Math.cos(a)),si=Math.abs(Math.sin(a)),sh=l.sh&&l.sh.on?l.sh:null,num=v=>+v||0;let p=4+num(l.f&&l.f.blur)*3+(l.ol&&l.ol.on&&l.ol.pos!=='in'?num(l.ol.w):0)+(sh?num(sh.blur)*2+Math.max(Math.abs(num(sh.x)),Math.abs(num(sh.y))):0);
    if(fxOn(l))p+=num(l.fx.og&&l.fx.og.on&&l.fx.og.size)*3+num(l.fx.bv&&l.fx.bv.on&&l.fx.bv.size)*2+20;
    const hw=(s.dw*co+s.dh*si)/2+p,hh=(s.dw*si+s.dh*co)/2+p,x0=Math.floor((l.x-hw)*K),y0=Math.floor((l.y-hh)*K),x1=Math.ceil((l.x+hw)*K),y1=Math.ceil((l.y+hh)*K);
    if((x1-x0)*(y1-y0)<=Math.max(4e6,W*H*2)&&x1-x0<=16000&&y1-y0<=16000)return[x0,y0,x1,y1];
    return[Math.max(0,x0),Math.max(0,y0),Math.min(W,x1),Math.min(H,y1)];}
  function on(box,K,fn){const[x0,y0,x1,y1]=box,cv=mk(Math.max(1,x1-x0),Math.max(1,y1-y0));cv.__ox=x0;cv.__oy=y0;cv.__fw=S.doc.w*K;cv.__fh=S.doc.h*K;const c=cv.getContext('2d',{willReadFrequently:true});c.setTransform(K,0,0,K,-x0,-y0);const oR=RS,oG=REG;RS=Math.min(4,Math.max(1,K));REG=null;try{fn(c,cv);}finally{RS=oR;REG=oG;}return cv;}
  const useful=l=>!!(l.mask&&!l.maskOff&&!l.vt&&l.type==='image')&&!fxOn(l)&&!(l.sh&&l.sh.on)&&!(l.ol&&l.ol.on)&&!(l.f&&l.f.blur);
  async function build(o){o=o||{};if(!window.rabyPsd||!rabyPsd.write)throw new Error('PSD 存檔程式沒載入，請重新整理');if(!S.layers.length&&!S.doc.bgOn)throw new Error('畫布上還沒有東西');
    const[fw,fh]=dimOf(),want=clamp(+o.scale||1,.05,8),lim=window.rabyMob?rabyMob.out:1.6e8,side=window.rabyMob&&rabyMob.old?4096:16000;
    const fit=Math.min(want,side/Math.max(fw,fh),Math.sqrt(lim/(fw*fh))),K=outK()*fit,W=Math.max(1,Math.round(fw*fit)),H=Math.max(1,Math.round(fh*fit)),notes=[];
    if(fit<want-1e-6)notes.push('這份太大，已縮成 '+W+'×'+H+' 像素存檔');
    const LV=await psLive.prep(S.layers,K);let baked=[],live=0,liveS=0;const TYPE={text:0,shape:0,vec:0,fx:0};
    const adjLut=l=>{const c=mk(256,1),x=c.getContext('2d'),im=x.createImageData(256,1);for(let i=0;i<256;i++){im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=i;im.data[i*4+3]=255;}x.putImageData(im,0,0);const d=adjustCanvas(c,l.adj).getContext('2d').getImageData(0,0,256,1).data;return Array.from({length:256},(_,i)=>d[i*4]);};
    /* 畫出「從這個獨立群組（或最底下）到這一層為止」的樣子 */
    const upTo=l=>{const chain=[l];let g=l;while(g.parent){const q=S.layers.find(x=>x.id===g.parent);if(!q)break;if(q.iso||q.opacity<1||q.blend!=='source-over')break;chain.unshift(q);g=q;}
      const root=g.parent&&S.layers.find(x=>x.id===g.parent);let L=root?kidsOf(root):S.layers.filter(x=>!x.parent);
      return on([0,0,W,H],K,(c,cv)=>{if(!root&&S.doc.bgOn){c.fillStyle=S.doc.bg;c.fillRect(0,0,S.doc.w,S.doc.h);}for(const q of chain){renderList(c,cv,K,L.slice(0,L.indexOf(q)));if(q===l)applyAdjust(c,l);else L=kidsOf(q);}});};
    const upToClip=(l,base,mem)=>{const cv=on([0,0,W,H],K,c=>clipStack(c,K,{...base,opacity:1,blend:'source-over'},mem.slice(0,mem.indexOf(l)+1).map(q=>q===l?{...q,visible:true}:q)));
      const x=cv.getContext('2d'),im=x.getImageData(0,0,W,H),d=im.data;for(let i=3;i<d.length;i+=4)if(d[i])d[i]=255;x.putImageData(im,0,0);return cv;};
    const maskCv=m=>{const c=mk(W,H);c.getContext('2d').drawImage(m,0,0,W,H);return c;};
    async function one(l,base,mem){const r={name:l.name,opacity:l.opacity,visible:l.visible!==false,blend:l.blend,clip:!!base};
      if(isAdj(l)){let a=null;try{a=rabyPsd.adj(l.adj.k,Object.assign(ADJ[l.adj.k]?adjDefaults(l.adj.k):{},l.adj.p),l.adj.k==='cv'?adjLut(l):null);}catch(e){}
        r.blend='source-over';
        if(a){r.kind='adjust';r.adj=a;if(l.amask)r.mask={left:0,top:0,canvas:maskCv(l.amask),def:0,flags:l.maskOff?2:0};return r;}
        const v=trim(base?upToClip(l,base,mem):upTo(l));baked.push(l.name);r.kind='pixel';r.opacity=1;if(v){r.canvas=v;r.left=v.__x;r.top=v.__y;}return r;}
      r.kind='pixel';const hasFx=fxOn(l)||(l.sh&&l.sh.on)||(l.ol&&l.ol.on),Q=psLive.of(l,K,W,H,LV),bare=Q?{...l,fillO:null,fx:{},sh:{...l.sh,on:false},ol:{...(l.ol||{}),on:false},...(Q.kind==='image'?{}:{strokeW:0,fillOn:true})}:l;
      if(Q){r.tags=Q.tags;if(l.fillO!=null)r.fill=l.fillO;if(l.type==='shape'&&!l.fillOn)r.fill=0;if(Q.kind==='text')live++;else if(Q.kind==='shape')liveS++;}
      else{if(l.type==='text')TYPE.text++;else if(l.type==='shape')TYPE.shape++;if(hasFx)TYPE.fx++;}if(l.type==='image'&&(l.so||l.vec)&&!(Q&&Q.smart))TYPE.vec++;
      const box=boxOf(l,K,W,H);if(box[2]<=box[0]||box[3]<=box[1])return r;
      const docM=l.mask&&(l.type==='image'?l.maskOff:Q)?psMask.doc(l,W,H):null,m=Q?!!l.mask&&l.type==='image'&&!l.maskOff:useful(l),L0=Q?{...bare,id:l.id*1e6+7,...(docM?{mask:null}:{})}:l,cv=on(box,K,c=>plain(c,m?{...L0,id:-9,mask:null}:L0,K)),v=trim(cv);cache.delete(l.id*1e6+7);if(!v)return r;r.canvas=v;r.left=box[0]+v.__x;r.top=box[1]+v.__y;if(docM)r.mask={left:0,top:0,canvas:docM,def:0,flags:l.maskOff?2:0};
      if(Q&&Q.kind==='shape'){/* 形狀：整塊顏色＋照路徑畫好的遮罩，跟 Photoshop 自己存的一樣 */
        const f=mk(v.width,v.height),x=f.getContext('2d');x.fillStyle=l.fill;x.fillRect(0,0,f.width,f.height);if(!docM)r.mask={left:r.left,top:r.top,canvas:v,def:0,flags:8};r.canvas=f;return r;}
      if(m){/* 遮罩另外存成 Photoshop 的圖層遮罩，藏起來的地方還救得回來：有遮罩 ÷ 沒遮罩＝遮罩本身 */
        const full=on([r.left,r.top,r.left+v.width,r.top+v.height],K,c=>plain(c,Q?L0:l,K)),x=full.getContext('2d'),a=x.getImageData(0,0,v.width,v.height),b=v.getContext('2d').getImageData(0,0,v.width,v.height).data,d=a.data;let any=false;
        for(let i=3;i<d.length;i+=4){const q=b[i]?Math.min(255,Math.round(d[i]/b[i]*255)):255;if(q<255)any=true;d[i]=q;}x.putImageData(a,0,0);if(any)r.mask={left:r.left,top:r.top,canvas:full,def:255};}
      const f=l.bif;if(f&&(f.tl>0||f.th<255||f.ul>0||f.uh<255)){const s=Math.max(0,+f.soft||0)*1.275,two=(lo,hi)=>[lo>0?lo-s:0,lo>0?lo+s:0,hi<255?hi-s:255,hi<255?hi+s:255];r.range=[...two(f.tl||0,f.th??255),...two(f.ul||0,f.uh??255)];}
      return r;}
    let n=0;const tot=S.layers.length,tick=async()=>{n++;if(o.step)o.step(n,tot);await new Promise(r=>setTimeout(r,0));};
    async function list(L){const out=[],G=async(l,clip)=>{const iso=clip||l.iso||l.opacity<1||l.blend!=='source-over'||!!(L[L.indexOf(l)+1]||{}).clip;return{kind:'group',...(l.amask?{mask:{left:0,top:0,canvas:maskCv(l.amask),def:0,flags:l.maskOff?2:0}}:{}),clip:!!clip,name:l.name,opacity:l.opacity,visible:l.visible!==false,blend:l.blend,pass:!iso,kids:await list(kidsOf(l))};};
      for(let i=0;i<L.length;i++){const l=L[i];await tick();
        if(isGrp(l))out.push(await G(l));else{out.push(await one(l));if(isAdj(l))continue;}
        const mem=clipOn(L,i);for(const q of mem){await tick();out.push(isGrp(q)?await G(q,true):await one(q,l,mem));}i+=mem.length;}return out;}
    const layers=await list(S.layers.filter(l=>!l.parent));
    if(S.doc.bgOn){const c=mk(W,H),x=c.getContext('2d');x.fillStyle=S.doc.bg;x.fillRect(0,0,W,H);layers.unshift({kind:'pixel',name:'背景',canvas:c,left:0,top:0,opacity:1,blend:'source-over',visible:true});}
    const merged=mk(W,H),oG=REG;REG=null;try{renderDoc(merged,K,false);}finally{REG=oG;}
    const blob=await rabyPsd.write({psb:!!o.psb,links:LV.links.size?rabyPsd.live.links([...LV.links.values()]):null,w:W,h:H,ppi:(S.doc.outPpi||S.doc.ppi||72)*fit,layers,merged,res:psLive.res(K,W,H),patt:LV.pats.size?rabyPsd.live.patterns([...LV.pats.values()]):null,step:()=>new Promise(r=>setTimeout(r,0))});
    if(LV.miss.size)notes.push('文字在 Photoshop 會用這些字型：'+[...LV.miss].slice(0,5).join('、')+'。那台電腦沒有的話，改字時 Photoshop 會請你換一個');
    if(TYPE.text)notes.push(TYPE.text+' 個文字圖層變成圖片（有彎曲、沿路徑或顏色調整的字，Photoshop 沒有一樣的做法）');
    if(TYPE.shape+TYPE.vec)notes.push((TYPE.shape+TYPE.vec)+' 個線條、向量或智慧型物件變成圖片（在上面畫過、加了濾鏡或顏色調整的）');
    if(TYPE.fx)notes.push(TYPE.fx+' 個圖層的樣式裡有 Photoshop 換不了的（圖樣覆蓋、兩層描邊…），已經畫在圖片上');
    if(baked.length)notes.push('調整圖層「'+baked.slice(0,3).join('、')+'」'+(baked.length>3?'等 '+baked.length+' 個':'')+'在 Photoshop 算出來的顏色會不一樣，改成一張調好的圖片；要改它下面的圖層時，請先把那張關掉');
    return{blob,w:W,h:H,layers:layers.length,notes,tree:layers};}
  let busy=false;
  async function save(o){o=o||{};if(busy)throw new Error('正在存 PSD，請等一下');busy=true;
    /* 存檔時先擋住操作，免得存到一半圖層被改掉 */
    const cover=el('div');cover.id='psdSaving';cover.style.cssText='position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#0006;cursor:progress';const t=el('div','','正在存 PSD…');t.style.cssText='background:#2b2b33;color:#fff;border-radius:12px;padding:14px 22px;font-size:14px;box-shadow:0 8px 30px #0008';cover.append(t);document.body.append(cover);
    const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};addEventListener('keydown',stop,true);
    try{await new Promise(r=>setTimeout(r,30));const r=await build({...o,step:(i,n)=>{t.textContent='正在存 PSD… '+Math.min(i,n)+'／'+n+' 層';}});
      const nm=String(o.name||(window.psTabs&&(psTabs.list().find(q=>q.current)||{}).name)||'raby-ps').replace(/\.ps[db]$/i,'').replace(/[\\/:*?"<>|]/g,'_').trim()||'raby-ps';
      const ex=r.blob.psb?'.psb':'.psd';if(!o.noDownload){download(r.blob,nm+ex);toast(r.blob.psb?'檔案太大，超過 PSD 的上限，已存成大型文件格式 '+nm+'.psb（Photoshop CS 以後都能開）':'已存成 '+nm+'.psd（'+r.w+'×'+r.h+'，舊版 Photoshop 也能開）');if(r.notes.length)psdNotes(r.notes,'PSD 存好了，有幾件事先知道：','要完整保留，請另外按「儲存專案」留一份。');}
      return{...r,name:nm+ex};}
    finally{busy=false;removeEventListener('keydown',stop,true);cover.remove();cache.clear();dirty();}}
  window.psSavePsd=save;
  reg('file.savePsd','存成 PSD（Photoshop 圖層檔，2012 年的舊版也能開）','name（檔名）, scale（倍率，預設 1＝原尺寸）, psb（true＝大型文件格式，太大時會自動用）, noDownload',async a=>{const r=await save(a||{});window.__psPsdLast=r.blob;return{nocommit:true,result:{name:r.name,w:r.w,h:r.h,bytes:r.blob.size,notes:r.notes}};});
  const sel=$('#eFmt');if(sel)sel.append(new Option('PSD（Photoshop，保留圖層，舊版也能開）','psd'));
  const ok=$('#eOk'),old=ok&&ok.onclick;if(ok)ok.onclick=function(){if($('#eFmt').value!=='psd')return old.apply(this,arguments);const o={name:$('#eName').value,scale:parseFloat($('#eScale').value)};$('#dExp').close();save(o).catch(e=>toast(e.message));};
})();

/* v493 存成 TIFF（shared/tiffsave.js）：RGB（可透明）或印刷四色，大圖用原尺寸，解析度照文件寫進檔案 */
(function(){
  async function save(o){o=o||{};const cm=!!o.cmyk,k=clamp(+o.scale||1,.1,8),cv=outCanvas(k,cm||!!o.white);if(!cv)throw new Error('太大了，單張圖片裝不下，請改存 PDF 或「印刷大尺寸輸出」');const ppi=Math.round((S.doc.outPpi||S.doc.ppi||300)*k),w=cv.width,h=cv.height,b=await rabyTiff.save(cv,{ppi:+o.ppi||ppi,cmyk:cm,alpha:!cm&&!o.white});cv.width=cv.height=1;cache.clear();dirty();if(!o.noDownload)download(b,(o.name||'raby-ps')+'.tif');return{blob:b,w,h,ppi:+o.ppi||ppi};}
  window.psSaveTiff=save;
  reg('export.tiff','存成 TIFF（印刷、無損）','cmyk（true＝印刷四色）, scale（倍率）, ppi, white（true＝不留透明）, name, noDownload',async a=>{const r=await save(a);window.__psOutLast=r.blob;return{nocommit:true,result:{w:r.w,h:r.h,ppi:r.ppi,bytes:r.blob.size}};});
  const sel=$('#eFmt');if(sel)sel.append(new Option('TIFF（印刷、無損）','tiff'),new Option('TIFF（印刷四色 CMYK）','tiff-cmyk'));
  const ok=$('#eOk'),old=ok&&ok.onclick;if(ok)ok.onclick=function(){const f=$('#eFmt').value;if(!/^tiff/.test(f))return old.apply(this,arguments);const o={name:$('#eName').value,scale:parseFloat($('#eScale').value),cmyk:f==='tiff-cmyk'};$('#dExp').close();toast('正在存 TIFF…');setTimeout(()=>save(o).then(r=>toast('已存成 TIFF：'+r.w+'×'+r.h+'，'+r.ppi+' ppi'+(o.cmyk?'，印刷四色（照一般銅版紙換算，顏色以印刷廠打樣為準）':''))).catch(e=>toast(e.message)),60);};
})();

/* ===== v478 打開 PSD：文字、形狀、樣式、智慧型物件、參考線、路徑、色版都還能改（讀檔在 shared/psd.js、psdx.js）=====
   文字圖層 `l.tc={cv,k,ps}`：cv＝Photoshop 自己畫好的樣子，字沒改過就一直用它（跟原檔一模一樣，電腦沒有那個字型也沒關係）；k＝當時的文字設定（tcKey），改了字、字型、大小、顏色就自動換成我們重新排的字。
   字型用 PostScript 名稱找這台電腦的（@font-face local()），css 名字是「psf 名稱」，每次打開頁面用 psFace() 重新登記；找不到就用黑體／明體代替並說一聲。
   群組的 amask＝群組遮罩（跟畫布同尺寸，renderList 用）。 */
/* 路徑有 op（Photoshop 的 1 合併、2 減去、3 交集、0 排除、-1 跟上一條同一組）時一組一組疊著填；沒有 op 的照舊「重疊挖空」 */
function psVecFill(x,l,pad){const G=[];l.vp.forEach(s=>{if(s.op===-1&&G.length)G[G.length-1].s.push(s);else G.push({op:s.op,s:[s]});});x.save();if(G.length&&G[0].op===2)x.fillRect(pad,pad,l.w,l.h);
  for(const g of G){x.globalCompositeOperation=g.op===2?'destination-out':g.op===3?'destination-in':g.op===0?'xor':'source-over';x.beginPath();psVecTrace(x,{...l,vp:g.s},pad);x.fill('evenodd');}
  x.restore();x.beginPath();psVecTrace(x,l,pad);}
const psPsdIn=(function(){
  const tcKey=l=>JSON.stringify([l.text,l.font,l.size,l.weight,l.italic,l.color,l.stroke,l.strokeW,l.align,l.lh,l.ls,l.bw||0,!!l.vt,l.tw||0,l.tp?1:0,l.rich?l.rich.r:0]);
  const faces={};/* PostScript 名稱 → true 有、false 沒有 */
  async function psFace(n){if(!n||n in faces)return faces[n];const m=n.replace(/["\\]/g,'');try{const f=new FontFace('psf '+m,'local("'+m+'")');await f.load();document.fonts.add(f);faces[n]=true;}catch(e){faces[n]=false;}return faces[n];}
  const weightOf=n=>/black|heavy|ultra/i.test(n)?'900':/semi|demi/i.test(n)?'700':/bold/i.test(n)?'700':/light|thin/i.test(n)?'300':'400';
  const fallback=n=>/kai|標楷|楷/i.test(n)?FONTS[2][1]:/serif|ming|song|mincho|times|georgia|garamond|playfair|bodoni|didot|caslon|baskerville|roman/i.test(n)&&!/sans/i.test(n)?FONTS[1][1]:/courier|mono/i.test(n)?'"Courier New",monospace':FONTS[0][1];
  const nice=n=>n.replace(/-/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/ (Regular|Roman)$/,'');
  const cssOf=n=>'"psf '+n.replace(/["\\]/g,'')+'",'+fallback(n);
  function addFont(n){const css=cssOf(n);if(!FONTS.some(f=>f[1]===css))FONTS.push([nice(n)+(faces[n]?'':'（這台電腦沒有）'),css]);return css;}
  const common=L=>({name:L.name.slice(0,60),opacity:L.opacity,blend:L.blend,visible:L.visible,clip:L.clip});
  function shape(L){const q=L.shape,b=rabyPsdX.basic(q.subs),st=q.stroke&&q.stroke.w>0?q.stroke:null,o={...common(L),fill:q.fill,fillOn:q.fillOn,stroke:st?st.color:'#000000',strokeW:st?st.w:0,radius:0,rot:0};
    if(b){/* 我們的外框線畫在邊上（一半裡一半外），裡面／外面的線把形狀縮或放半條線就一樣 */
      const g=!st||st.al==='strokeStyleAlignCenter'?0:st.al==='strokeStyleAlignOutside'?st.w/2:-st.w/2;return newLayer('shape',{...o,kind:b.k,x:b.x+b.w/2,y:b.y+b.h/2,w:Math.max(1,b.w+g*2),h:Math.max(1,b.h+g*2),radius:b.r?Math.max(0,b.r+g):0});}
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const c=document.createElement('canvas').getContext('2d');
    /* 外框要照曲線實際的範圍算（把手會跑到外面） */
    q.subs.forEach(s=>{const P=s.p,n=P.length,add=(x,y)=>{x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);};P.forEach((a,i)=>{add(a.x,a.y);if(i===n-1&&!s.c)return;const d=P[(i+1)%n];if(!a.o&&!d.i)return;const b=a.o||a,e=d.i||d;for(let t=.05;t<1;t+=.05){const u=1-t;add(u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*e.x+t*t*t*d.x,u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*e.y+t*t*t*d.y);}});});
    const w=Math.max(1,x1-x0),h=Math.max(1,y1-y0),f=q=>q&&{x:(q.x-x0)/w,y:(q.y-y0)/h};
    return newLayer('shape',{...o,kind:'path',vp:q.subs.map(s=>({c:s.c,...(q.ops?{op:s.op}:{}),p:s.p.map(a=>({x:(a.x-x0)/w,y:(a.y-y0)/h,i:f(a.i),o:f(a.o)}))})),x:x0+w/2,y:y0+h/2,w,h});}
  function text(L){const t=L.text,has=faces[t.ps],m=t.m,rot=Math.atan2(m[1],m[0]),l=newLayer('text',{...common(L),text:t.text,font:t.ps?addFont(t.ps):FONTS[0][1],size:Math.max(1,Math.round(t.size*100)/100),weight:has?(t.bold?'700':'400'):t.bold?'700':weightOf(t.ps),italic:t.italic||(!has&&/italic|oblique/i.test(t.ps)),color:t.color,stroke:'#ffffff',strokeW:0,align:t.align,lh:Math.round(t.lead/t.size*1000)/1000||1.2,ls:Math.round(t.ls*100)/100,rot,w:0,h:0});
    const sc=Math.hypot(m[0],m[1])||1;if(t.box&&t.box.w>0&&!t.vt)l.bw=t.box.w*sc;if(t.vt)l.vt=true;
    if(t.runs&&!t.vt)l.rich={t:l.text,r:t.runs.map(q=>{const h=faces[q.ps],o={n:q.n};if(q.color!==t.color)o.c=q.color;if(Math.abs(q.size/t.size-1)>.002)o.s=Math.round(q.size/t.size*1e4)/1e4;if(q.ps!==t.ps)o.f=q.ps?addFont(q.ps):l.font;const w=h?(q.bold?'700':'400'):q.bold?'700':weightOf(q.ps),i=q.italic||(!h&&/italic|oblique/i.test(q.ps));if(w!==l.weight)o.w=w;if(i!==l.italic)o.i=i;const k=Math.round(q.ls/q.size*1e4)/1e4;if(Math.abs(k-t.ls/t.size)>.0005)o.k=k;return o;})};
    if(t.warp&&t.warp.k&&!t.vt){const w=t.warp;l.tw={k:w.k,b:w.b};if(w.h)l.tw.h=w.h;if(w.v)l.tw.v=w.v;if(w.o)l.tw.o=1;}
    measureText(l);
    /* 位置：第一行的基準線（矩陣的位移）對到同一點 */
    mctx.font=fontStr(l);mctx.textBaseline='middle';const base=l.rich?psRich.layout(l).L[0].base:l.size*l.lh/2-(mctx.measureText('國Hx').alphabeticBaseline||-l.size*.35);mctx.textBaseline='alphabetic';
    let x=l.align==='left'?l.w/2:l.align==='right'?-l.w/2:0,y=l.h/2-base;if(t.vt){x=l.size*l.lh/2-l.w/2;y=l.align==='left'?l.h/2:l.align==='right'?-l.h/2:0;}
    else if(t.box){x=t.box.x*sc+l.w/2;const z=l.rich?psRich.layout(l).L[0].size:l.size;mctx.font=fontStr({...l,size:z});const a=mctx.measureText('國').fontBoundingBoxAscent||z*.88;y=t.box.y*sc+Math.min(a,z*.9)-base+l.h/2;}
    const co=Math.cos(rot),si=Math.sin(rot);l.x=m[4]+x*co-y*si;l.y=m[5]+x*si+y*co;
    if(L.canvas){let cv=L.canvas;if(L.mask&&!L.umask){cv=cloneCv(cv);const x=cv.getContext('2d');x.globalCompositeOperation='destination-in';x.drawImage(L.mask,0,0);}
      /* 換成以圖層中心為準、沒有旋轉的座標 */
      const q=rot?2:1,ps=[[L.left,L.top],[L.left+L.w,L.top],[L.left,L.top+L.h],[L.left+L.w,L.top+L.h]].map(([X,Y])=>{const a=X-l.x,b=Y-l.y;return[a*co+b*si,-a*si+b*co];}),hw=Math.ceil(Math.max(...ps.map(p=>Math.abs(p[0]))))+1,hh=Math.ceil(Math.max(...ps.map(p=>Math.abs(p[1]))))+1;
      /* 沒旋轉時像素要對齊，中心的小數補回來 */
      const fx=rot?0:l.x-hw-Math.floor(l.x-hw),fy=rot?0:l.y-hh-Math.floor(l.y-hh);l.x-=fx;l.y-=fy;const c=mk(hw*2*q,hh*2*q),x2=c.getContext('2d');x2.scale(q,q);x2.translate(hw,hh);x2.rotate(-rot);x2.translate(-l.x,-l.y);x2.drawImage(cv,L.left,L.top);l.tc={cv:c,w:hw*2,h:hh*2,k:tcKey(l),ps:has?'':t.ps,mixed:t.mixed&&t.vt,warp:!!t.warp&&!l.tw,raw:t.raw&&t.raw.length<4e5?btoa(Array.from(t.raw,b=>String.fromCharCode(b)).join('')):'',at:[l.x,l.y,rot]};}
    return l;}
  /* 圖層樣式、填滿、鎖定 */
  function look(l,L){if(l.type==='group'||l.type==='adjust')return;const f=L.fx;if(L.fill!=null&&L.fill<1){if(f)l.fillO=L.fill;else l.opacity*=L.fill;}
    if(l.type==='shape'&&f&&f.ol&&f.ol.pos==='mid'&&f.ol.op===1&&!l.strokeW&&!f.ol.odd){/* 形狀中間的描邊＝我們形狀自己的外框線 */l.strokeW=f.ol.w;l.stroke=f.ol.color;if(l.fillO===0){l.fillOn=false;delete l.fillO;}f.ol=null;}
    if(f){if(f.sh)l.sh=f.sh;if(f.ol)l.ol=f.ol;for(const k in f.fx)l.fx[k]=Object.assign({},FXD[k],f.fx[k]);}
    const k=L.lock|0;if(k&(1<<31))l.locked=true;else{if(k&1&&l.type==='image')l.lockA=true;if(k&2&&l.type==='image')l.lockPx=true;if(k&4)l.lockPos=true;}}
  async function smart(l){const q=l._smart;delete l._smart;if(!q)return;const b=q.bytes;let src=null;
    if(b[0]===0x38&&b[1]===0x42&&b[2]===0x50&&b[3]===0x53){const r=await rabyPsd.parse(b.slice().buffer);src=r.merged;}
    else{const t=b[0]===0x89?'image/png':b[0]===0xff?'image/jpeg':b[0]===0x47?'image/gif':b[0]===0x52?'image/webp':'';if(t){const bm=await createImageBitmap(new Blob([b],{type:t}));src=mk(bm.width,bm.height);src.getContext('2d').drawImage(bm,0,0);}}
    let vec=null;if(!src&&window.rabyVecFile&&(b[0]===0x25&&b[1]===0x50||b[0]===0xc5&&b[1]===0xd0)){/* 內容是 .ai、PDF、EPS：畫成高解析的圖；跟 Photoshop 存的樣子一樣而且沒有扭曲，就直接當向量物件 */
      const f=(await rabyVecFile.convert(new File([b],b[1]===0x50&&b[2]===0x44?'a.pdf':'a.eps'),{pages:'1'}))[0];if(f){vec=await f.text();const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(vec);await im.decode();const k=Math.min(4,3000/Math.max(im.naturalWidth,im.naturalHeight));src=mk(im.naturalWidth*k,im.naturalHeight*k);src.getContext('2d').drawImage(im,0,0,src.width,src.height);}}
    if(!src)return false;psLive.SOF.set(src,{name:q.name||'content',type:vec?'PDF ':b[0]===0x89?'png ':b[0]===0xff?'JPEG':b[0]===0x38?'8BPB':'    ',bytes:b.slice(),vec:!!vec,w:q.w||src.width,h:q.h||src.height,ppi:q.ppi||72});psLive.BOK.add(l.bmp);
    const p=[0,2,4,6].map(i=>({x:q.quad[i],y:q.quad[i+1]})),xs=p.map(a=>a.x),ys=p.map(a=>a.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);if(!(x1-x0>.5&&y1-y0>.5))return false;
    if(x1-x0<3&&y1-y0<3&&l.w>20){/* 有些軟體沒寫位置：照圖層目前的範圍 */l.so={src,pts:null,box:null};return true;}
    const e=[p[1].x-p[0].x,p[1].y-p[0].y,p[3].x-p[0].x,p[3].y-p[0].y],par=Math.hypot(p[0].x+p[2].x-p[1].x-p[3].x,p[0].y+p[2].y-p[1].y-p[3].y),W0=Math.hypot(e[0],e[1]),H0=Math.hypot(e[2],e[3]);
    if(vec&&!l.mask&&par<.5&&Math.abs(e[0]*e[2]+e[1]*e[3])<W0*H0*.002&&e[0]*e[3]-e[1]*e[2]>0){const n={type:'image',bmp:src,mask:null,w:W0,h:H0,x:(x0+x1)/2,y:(y0+y1)/2,rot:Math.atan2(e[1],e[0])},pic=t=>{const c=mk(S.doc.w*.25,S.doc.h*.25),g=c.getContext('2d');g.scale(.25,.25);g.translate(t.x,t.y);g.rotate(t.rot||0);g.drawImage(t.bmp,-t.w/2,-t.h/2,t.w,t.h);const X=Math.max(0,x0*.25),Y=Math.max(0,y0*.25),q=mk(Math.max(1,Math.min(c.width,x1*.25)-X),Math.max(1,Math.min(c.height,y1*.25)-Y));q.getContext('2d').drawImage(c,-X,-Y);return q;};
      if(psLive.near(pic(l),pic(n))){Object.assign(l,{w:n.w,h:n.h,x:n.x,y:n.y,rot:n.rot,bmp:src});const D=new DOMParser().parseFromString(vec,'image/svg+xml').documentElement;l.vec={svg:vec,w0:parseFloat(D.getAttribute('width'))||src.width,h0:parseFloat(D.getAttribute('height'))||src.height};return true;}}
    /* box＝圖層目前的範圍（圖片邊緣會多出半個像素），角才不會越存越大 */l.so={src,pts:p,box:{x:l.x,y:l.y,w:l.w,h:l.h}};return true;}
  async function doc(r){if(r.ppi>1&&Math.abs(r.ppi-72)>.5)S.doc.ppi=Math.round(r.ppi*100)/100;if(r.guides&&r.guides.length)S.doc.guides=r.guides.slice();
    if(r.paths&&r.paths.length)S.doc.paths=r.paths.flatMap(p=>p.subs.map((s,i)=>({id:uid++,name:p.name+(p.subs.length>1?' '+(i+1):''),closed:s.c,pts:s.p})));
    (r.sels||[]).forEach(q=>S.savedSels.push({name:q.name,cv:q.cv}));let bad=0;for(const l of S.layers)if(l._smart){let ok=false;try{ok=await smart(l);}catch(e){}if(!ok)bad++;}
    if(bad)r.notes.push(bad+' 個智慧型物件的原檔格式讀不到，只能換掉、不能編輯內容');
    const T=r.layers.filter(L=>L.text),miss=[...new Set(T.flatMap(L=>L.text.fonts).filter(n=>n&&faces[n]===false))];
    if(miss.length)r.notes.push('這台電腦沒有字型：'+miss.slice(0,6).map(nice).join('、')+(miss.length>6?'…':'')+'。沒改字時看起來一樣，一改字就會換成相近的字型');
    const mx=T.filter(L=>L.text.mixed&&L.text.vt).length;if(mx)r.notes.push(mx+' 段直排文字裡面有好幾種樣式：沒改字時看起來一樣，一改字就會變成同一種樣式');
    if(r.patterns&&r.patterns.length){S.doc.pats=[...(S.doc.pats||[]),...r.patterns.map(p=>({id:'u'+p.id,name:p.name.slice(0,40),url:p.cv.toDataURL('image/png'),w:p.w,h:p.h}))];if(window.psPattern)psPattern.refresh();}
    const w=T.filter(L=>L.text.warp).length;if(w)r.notes.push(w+' 段文字有彎曲變形：改字後照樣彎，弧度可能差一點點');}
  async function prep(r){await Promise.all([...new Set(r.layers.filter(L=>L.text).flatMap(L=>L.text.fonts))].map(psFace));}
  const _so=source;source=function(l){const t=l.tc;if(t&&l.type==='text'){if(t.k===tcKey(l))return{cv:t.cv,dw:t.w,dh:t.h};
      delete l.tc;if(t.ps||t.mixed||t.warp){const why=t.ps?'這台電腦沒有「'+nice(t.ps)+'」這個字型，改過以後用相近的字型代替':t.warp?'這段字原本有彎曲，改過以後變回平的':'這段字原本有好幾種樣式，改過以後變成同一種';setTimeout(()=>toast(why),60);}}return _so.apply(this,arguments);};
  /* 存檔、重開 */
  const _se=serialize;serialize=function(){const s=_se.apply(this,arguments);if(!S.layers.some(l=>l.tc))return s;const d=JSON.parse(s);d.layers.forEach(o=>{const l=S.layers.find(x=>x.id===o.id);if(l&&l.tc){o.tc={...l.tc,src:bmpURL(l.tc.cv)};delete o.tc.cv;}});return JSON.stringify(d);};
  const _sa=serializeAuto;serializeAuto=async function(){const ls=S.layers,out=await _sa.apply(this,arguments);for(const o of out.layers){const l=ls.find(x=>x.id===o.id);if(l&&l.tc){o.tc={...l.tc,src:await cvBlob(l.tc.cv)};delete o.tc.cv;}}return out;};
  const _de=deserialize;deserialize=async function(txt){const d=typeof txt==='string'?JSON.parse(txt):txt;if(d&&Array.isArray(d.layers))for(const o of d.layers){if(o.tc){if(o.tc.src){const{src,...t}=o.tc;o.tc={...t,cv:await toCv(src)};}else if(!o.tc.cv)delete o.tc;}const m=/^"psf ([^"]+)"/.exec(o.font||'');if(m){await psFace(m[1]);addFont(m[1]);}}return _de.call(this,d);};
  return{layer:L=>{const l=L.kind==='shape'?shape(L):text(L);if(l&&L.umask){l.mask=L.umask;l.mg=psMask.geo(l);if(L.maskOff)l.maskOff=true;}return l;},look,doc,prep,tcKey,psFace,faces};
})();

/* ===== v479 存成 PSD 時還能改的部分（位元組在 shared/psdlive.js）=====
   of(l,K,W,H,LV)：這層能不能用 Photoshop 還能改的方式存 → {kind:'text'|'shape'|'image',tags}；不行回傳 null（照舊畫成圖片）。
   字型：css 清單裡第一個這台電腦真的有的，換成 PostScript 名稱（NAMES 或試 local()）；從 PSD 打開沒改過的文字直接把原本的文字資料寫回去（位置照移動換算），所以好幾種樣式、彎曲都不會掉。 */
const psLive=(function(){
  const NAMES={'Noto Sans TC':{300:'NotoSansTC-Light',400:'NotoSansTC-Regular',700:'NotoSansTC-Bold',900:'NotoSansTC-Black'},'Microsoft JhengHei':{300:'MicrosoftJhengHeiLight',400:'MicrosoftJhengHeiRegular',700:'MicrosoftJhengHeiBold',900:'MicrosoftJhengHeiBold'},'PingFang TC':{300:'PingFangTC-Light',400:'PingFangTC-Regular',700:'PingFangTC-Semibold',900:'PingFangTC-Semibold'},
    'Noto Serif TC':{400:'NotoSerifTC-Regular',700:'NotoSerifTC-Bold',900:'NotoSerifTC-Black'},'PMingLiU':{400:'PMingLiU'},'Songti TC':{400:'STSongti-TC-Regular',700:'STSongti-TC-Bold'},'DFKai-SB':{400:'DFKaiShu-SB-Estd-BF'},'Kaiti TC':{400:'STKaitiTC-Regular',700:'STKaitiTC-Bold'},
    'Arial':{400:'ArialMT',700:'Arial-BoldMT','400i':'Arial-ItalicMT','700i':'Arial-BoldItalicMT'},'Arial Black':{900:'Arial-Black',400:'Arial-Black'},'Impact':{400:'Impact'},'Georgia':{400:'Georgia',700:'Georgia-Bold','400i':'Georgia-Italic','700i':'Georgia-BoldItalic'},'Courier New':{400:'CourierNewPSMT',700:'CourierNewPS-BoldMT'}};
  const fam=css=>(String(css).match(/"[^"]+"|[^,]+/g)||[]).map(s=>s.trim().replace(/"/g,'')).filter(s=>s&&!/^(sans-serif|serif|monospace|system-ui|cursive)$/.test(s)),memo={};
  async function find(l){const key=l.font+'|'+l.weight+'|'+!!l.italic;if(memo[key])return memo[key];const w=+l.weight>=800?900:+l.weight>=600?700:+l.weight<=300?300:400,F=fam(l.font);let first=null;
    for(const f of F){if(f.startsWith('psf ')){const n=f.slice(4);if(!first)first={ps:n,bold:+l.weight>=700&&psPsdIn.faces[n]===true,italic:!!l.italic&&!/italic|oblique/i.test(n)};if(psPsdIn.faces[n])return memo[key]=first;continue;}
      const T=NAMES[f]||{},g=f.replace(/\s+/g,''),c=[];if(l.italic&&T[w+'i'])c.push([T[w+'i'],0,0]);if(T[w])c.push([T[w],0,1]);if(w===900&&T[700])c.push([T[700],0,1]);if(!NAMES[f]&&w>=700)c.push([g+(w===900?'-Black':'-Bold'),0,1],[g+'-Bold',0,1],[g+'-BoldMT',0,1]);if(!NAMES[f]&&w===300)c.push([g+'-Light',0,1]);c.push([T[400]||g+'-Regular',w>=700,1],[g,w>=700,1],[f,w>=700,1]);
      for(const[n,b,i]of c)if(n&&await psPsdIn.psFace(n))return memo[key]={ps:n===f?g:n,bold:!!b,italic:!!(l.italic&&i)};
      if(!first){const n=T[w]||T[400]||(w>=700?g+'-Bold':g+'-Regular');first={ps:n,bold:w>=700&&n===T[400],italic:!!l.italic};}}
    return memo[key]=first||{ps:'ArialMT',bold:w>=700,italic:!!l.italic};}
  const pkey=q=>[q.pat,q.scale,q.angle,q.c1,q.c2].join('|');
  /* 智慧型物件、向量物件：內容另外存成檔案放在 PSD 裡（lnk2），在 Photoshop 點兩下可以打開內容、換掉。畫過、有濾鏡、調過顏色的不行（一打開內容那些就不見了）。
     SOF：內容畫布 → 從 PSD 讀進來的原檔，沒換過內容就原封寫回 */
  const SOF=new WeakMap(),BOK=new WeakSet(),uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
  function near(a,b){const n=96,g=q=>{const c=mk(n,n),x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#808080';x.fillRect(0,0,n,n);x.imageSmoothingQuality='high';let s=q;if(Math.max(q.width,q.height)>400){s=mk(q.width*300/Math.max(q.width,q.height),q.height*300/Math.max(q.width,q.height));const y=s.getContext('2d');y.imageSmoothingQuality='high';y.drawImage(q,0,0,s.width,s.height);}x.drawImage(s,0,0,n,n);return x.getImageData(0,0,n,n).data;},p=g(a),q=g(b);let t=0,bad=0;for(let i=0;i<p.length;i+=4){const d=Math.abs(p[i]-q[i])+Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+2]-q[i+2]);t+=d;if(d>110)bad++;}return t/(n*n*3)<7&&bad/(n*n)<.012;}
  /* 圖層上的樣子還是原本內容嗎（沒有另外用筆刷、仿製改過） */
  function clean(l){const so=l.so;if(BOK.has(l.bmp)||l.bmp===so.src)return true;let ok;try{if(!so.pts)ok=near(l.bmp,so.src);else{const m=Math.min(1,500/Math.max(so.src.width,so.src.height)),s=mk(so.src.width*m,so.src.height*m);s.getContext('2d').drawImage(so.src,0,0,s.width,s.height);const b=so.box,t={type:'image',bmp:s,mask:null,w:b.w,h:b.h*1,x:b.x,y:b.y,rot:0};ok=near(l.bmp,warpBitmap(t,so.pts));}}catch(e){ok=false;}if(ok)BOK.add(l.bmp);return ok;}
  async function smarts(L,K,LV){const by=new Map();for(const l of L){if(l.type!=='image'||!(l.so||l.vec)||!plainF(l)||(l.sf||[]).some(f=>f.on!==false))continue;
      const key=l.so?l.so.src:l.vec.svg;if(l.so&&!clean(l))continue;let f=by.get(key);
      if(!f){const nm=String(l.name||'內容').replace(/[\\/:*?"<>|]/g,'_').slice(0,40);try{
          if(l.so){const g=SOF.get(l.so.src),w=l.so.src.width,h=l.so.src.height;if(g)f={...g,w:g.w||w,h:g.h||h};else{const opaque=w*h>8e6&&(d=>{for(let i=3;i<d.length;i+=4)if(d[i]<255)return false;return true;})(l.so.src.getContext('2d').getImageData(0,0,w,h).data),b=await new Promise(r=>l.so.src.toBlob(r,opaque?'image/jpeg':'image/png',.96));f={name:nm+(opaque?'.jpg':'.png'),type:opaque?'JPEG':'png ',bytes:new Uint8Array(await b.arrayBuffer()),w,h};}}
          else{let b=null;try{b=await rabySvgPdf.make(l.vec.svg,{ppi:72});}catch(e){}if(b)f={name:nm+'.pdf',type:'PDF ',vec:true,bytes:new Uint8Array(await b.arrayBuffer()),w:l.vec.w0,h:l.vec.h0};else{b=await new Promise(r=>l.bmp.toBlob(r,'image/png'));f={name:nm+'.png',type:'png ',bytes:new Uint8Array(await b.arrayBuffer()),w:l.bmp.width,h:l.bmp.height};}}
        }catch(e){continue;}f.id=uuid();by.set(key,f);LV.links.set(f.id,f);}
      LV.smart.set(l.id,rabyPsd.live.smart({id:f.id,uid:uuid(),w:f.w,h:f.h,ppi:f.ppi||72,vec:f.vec,quad:warpCorners(l).flatMap(p=>[p.x*K,p.y*K])}));}}
  async function prep(L,K){const LV={smart:new Map(),links:new Map(),rich:new Map(),map:new Map(),miss:new Set(),n:0,pats:new Map(),pk:new Map()};LV.pat=q=>{const p=LV.pk.get(pkey(q));if(p)LV.pats.set(p.id,p);return p;};for(const l of L)if(l.fx&&l.fx.po&&l.fx.po.on){const q=Object.assign({},FXD.po,l.fx.po),k=pkey(q);if(!LV.pk.has(k))LV.pk.set(k,await psPattern.forPsd(q,K||1));}for(const l of L)if(l.type==='text'){const f=await find(l);LV.map.set(l.id,f);const raw=l.tc&&l.tc.raw;if(!raw)LV.miss.add(f.ps);if(l.rich){psRich.sync(l);const a=[];for(const q of psRich.runsOf(l)){const st=psRich.styl(l,q),g=await find(st);a.push({n:q.n,st,f:g});if(!raw)LV.miss.add(g.ps);}LV.rich.set(l.id,a);}}await smarts(L,K,LV);return LV;}
  const plainF=l=>{const f=l.f||{};return f.br===100&&f.ct===100&&f.sa===100&&!f.hue&&!f.blur&&!f.gray&&!f.sep&&!f.inv;};
  const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
  function text(l,K,LV){if(l.tp||l.tw&&l.vt||l.flipX||l.flipY||l.ish||!String(l.text||'').trim())return null;const r=l.rot||0,co=Math.cos(r),si=Math.sin(r),L=rabyPsd.live;
    if(l.tc&&l.tc.raw&&l.tc.k===psPsdIn.tcKey(l)){/* 沒改過：原本的文字資料照抄，只換位置 */
      const b=Uint8Array.from(atob(l.tc.raw),c=>c.charCodeAt(0)),d=new DataView(b.buffer),m=[0,1,2,3,4,5].map(i=>d.getFloat64(2+i*8)),a=l.tc.at,c0=Math.cos(-a[2]),s0=Math.sin(-a[2]),n=mul([co*K,si*K,-si*K,co*K,l.x*K,l.y*K],mul([c0,s0,-s0,c0,0,0],mul([1,0,0,1,-a[0],-a[1]],m)));n.forEach((v,i)=>d.setFloat64(2+i*8,v));return[['TySh',b]];}
    const f=LV.map.get(l.id),lead=l.size*l.lh;mctx.font=fontStr(l);mctx.textBaseline='middle';const base=l.rich?psRich.layout(l).L[0].base:lead/2-(mctx.measureText('國Hx').alphabeticBaseline||-l.size*.35);mctx.textBaseline='alphabetic';
    let x=l.align==='left'?-l.w/2:l.align==='right'?l.w/2:0,y=-l.h/2+base,box=null;if(l.vt){x=l.w/2-lead/2;y=l.align==='left'?-l.h/2:l.align==='right'?l.h/2:0;}
    else if(l.bw>0){const z=l.rich?psRich.layout(l).L[0].size:l.size;mctx.font=fontStr({...l,size:z});const a=Math.min(mctx.measureText('國').fontBoundingBoxAscent||z*.88,z*.9);x=-l.w/2;y=-l.h/2+base-a;box=[l.bw*K+1,(l.h+l.size)*K];}
    const X=v=>v*K,p=[X(l.x+x*co-y*si),X(l.y+x*si+y*co)],tl=box?[0,0]:[X(-l.w/2-x),X(-l.h/2-y)];
    return[['TySh',L.text({text:l.text,runs:(LV.rich.get(l.id)||[{n:String(l.text).length+1,st:l,f}]).map(q=>({n:q.n,ps:q.f.ps,size:q.st.size*K,color:hexOk(q.st.color,'#000000'),ls:(q.st.ls||0)*K,lead:q.st.size*l.lh*K,bold:q.f.bold,italic:q.f.italic})),align:l.align,vt:!!l.vt,box,warp:l.tw&&l.tw.k!=='none'?l.tw:null,m:[co,si,-si,co,p[0],p[1]],bounds:[tl[0],tl[1],tl[0]+X(l.w),tl[1]+X(l.h)],index:LV.n++})]];}
  /* 形狀 → 輸出像素座標的路徑 */
  function subsOf(l,K){const w=l.w,h=l.h,k=.5522847;let S0=null;const q=(x,y,i,o)=>({x,y,i:i&&{x:i[0],y:i[1]},o:o&&{x:o[0],y:o[1]}});
    if(l.kind==='rect'){const r=clamp(l.radius||0,0,Math.min(w,h)/2),e=r*(1-k);S0=[{c:true,p:r<.01?[q(0,0),q(w,0),q(w,h),q(0,h)]:[q(r,0,[e,0]),q(w-r,0,null,[w-e,0]),q(w,r,[w,e]),q(w,h-r,null,[w,h-e]),q(w-r,h,[w-e,h]),q(r,h,null,[e,h]),q(0,h-r,[0,h-e]),q(0,r,null,[0,e])]}];}
    else if(l.kind==='ellipse'){const a=w/2,b=h/2;S0=[{c:true,p:[q(a,0,[a-a*k,0],[a+a*k,0]),q(w,b,[w,b-b*k],[w,b+b*k]),q(a,h,[a+a*k,h],[a-a*k,h]),q(0,b,[0,b+b*k],[0,b-b*k])]}];}
    else if(l.kind==='polygon')S0=[{c:true,p:polyPts(l).map(([x,y])=>q(x,y))}];
    else if(l.kind==='path'&&l.vp&&l.vp.length&&l.vp.every(s=>s.c)){const f=a=>a&&{x:a.x*w,y:a.y*h};S0=l.vp.map((s,i)=>({c:true,op:s.op!=null?s.op:i?-1:1,p:s.p.map(a=>({...f(a),i:f(a.i),o:f(a.o)}))}));}
    if(!S0)return null;const r=l.rot||0,co=Math.cos(r),si=Math.sin(r),T=a=>{if(!a)return null;const x=(a.x-w/2)*(l.flipX?-1:1),y=(a.y-h/2)*(l.flipY?-1:1);return{x:(l.x+x*co-y*si)*K,y:(l.y+x*si+y*co)*K};};
    return S0.map(s=>({c:s.c,op:s.op==null?1:s.op,p:s.p.map(a=>({...T(a),i:T(a.i),o:T(a.o)}))}));}
  function of(l,K,W,H,LV){if(!plainF(l)||!rabyPsd.live)return null;const fx=rabyPsd.live.effects(l,K,FXD,LV.pat);if(!fx)return null;const E=fx.length?[['lfx2',fx]]:[];
    if(l.type==='text'){const t=text(l,K,LV);return t&&{kind:'text',tags:[...E,...t]};}
    if(l.type==='shape'){if(!l.fillOn&&!(l.strokeW>0))return null;const s=subsOf(l,K);if(!s)return null;return{kind:'shape',tags:[...rabyPsd.live.shape(s,hexOk(l.fill,'#000000'),W,H),...E]};}
    const sm=LV.smart.get(l.id);return E.length||sm?{kind:'image',smart:!!sm,tags:[...(sm||[]),...E]}:null;}
  function res(K,W,H){const L=rabyPsd.live,out=[],g=S.doc.guides||[];if(g.length)out.push([1032,L.guides(g,K)]);const sc=a=>a&&{x:a.x*K,y:a.y*K};
    (S.doc.paths||[]).slice(0,900).forEach((p,i)=>out.push([2000+i,L.path([{c:!!p.closed,op:1,p:p.pts.map(a=>({...sc(a),i:sc(a.i),o:sc(a.o)}))}],W,H,false),p.name||'路徑 '+(i+1)]));return out;}
  return{prep,of,res,subsOf,find,SOF,BOK,near};
})();

/* ===== v480 一段文字裡可以有好幾種樣式（像 Photoshop：選幾個字，只改那幾個字的顏色、大小、字型、粗細、斜體、字距）=====
   資料：l.rich={t 對應的文字,b 當時的整段樣式,r:[{n 幾個字,c 顏色,s 大小倍數,f 字型,w 粗細,i 斜體,k 字距（字高的倍數）}]}，沒寫的欄位＝跟整段一樣；每次改換新物件。
   大小和字距記倍數，所以整段放大縮小、改尺寸重排都不用另外處理。文字被別的地方改了（右邊的框、指令、資料組），sync() 比對前後相同的部分，新打的字跟著前一個字的樣式。
   改選到的字：R＝目前選到的範圍（畫面上打字或右邊文字框）。右邊面板、上方選項列的控制項事件進來時，先把那幾個字的樣式放到圖層上（SW），控制項照原本的程式改圖層，改完 settle() 再把差別記到那幾個字、圖層還原。所以控制項不用另外寫一套。
   有好幾種樣式或自動換行的字，畫面上的游標和反白自己畫（#inlOv），看不見的 textarea 只收鍵盤和輸入法。直排、沿路徑不支援。 */
const psRich=(function(){
  const KEYS=['color','size','font','weight','italic','ls'];let R=null,SW=null;const memo=new WeakMap();
  const styl=(l,o)=>{const size=l.size*(o.s||1);return{font:o.f||l.font,size,weight:o.w||l.weight,italic:o.i!=null?o.i:l.italic,color:o.c||l.color,ls:o.k!=null?o.k*size:(l.ls||0)*(o.s||1)};};
  const runsOf=l=>l.rich?l.rich.r:[{n:String(l.text).length}];
  const same=(a,b)=>a.c===b.c&&a.s===b.s&&a.f===b.f&&a.w===b.w&&a.i===b.i&&a.k===b.k,bare=o=>o.c==null&&o.s==null&&o.f==null&&o.w==null&&o.i==null&&o.k==null;
  const base=l=>({color:l.color,font:l.font,weight:String(l.weight),italic:!!l.italic,k:Math.round((l.ls||0)/l.size*1e4)});
  function put(l,r){const o=[];for(const q of r){if(q.n<=0)continue;const p=o[o.length-1];if(p&&same(p,q))p.n+=q.n;else o.push({...q});}if(!o.length||o.every(bare))delete l.rich;else l.rich={t:l.text,b:base(l),r:o};}
  function sync(l){const h=l.rich;if(!h||SW&&SW.l===l)return;const b=base(l),d=h.b||b;if(h.t===l.text&&b.color===d.color&&b.font===d.font&&b.weight===d.weight&&b.italic===d.italic&&b.k===d.k)return;
    let r=h.r.map(q=>{const o={...q};if(b.color!==d.color)delete o.c;if(b.font!==d.font)delete o.f;if(b.weight!==d.weight)delete o.w;if(b.italic!==d.italic)delete o.i;if(b.k!==d.k)delete o.k;return o;});
    if(h.t!==l.text){const A=h.t,B=l.text;let i=0,j=0;const m=Math.min(A.length,B.length);while(i<m&&A[i]===B[i])i++;while(j<m-i&&A[A.length-1-j]===B[B.length-1-j])j++;const del=A.length-i-j,ins=B.length-i-j,at=styleAt(r,del>0?i:Math.max(0,i-1));
      const cut=(r,a,b)=>{const o=[];let p=0;for(const q of r){const e=p+q.n,x=Math.max(p,a),y=Math.min(e,b);if(y>x)o.push({...q,n:y-x});p=e;}return o;};r=[...cut(r,0,i),{...at,n:ins},...cut(r,i+del,A.length)];}
    put(l,r);}
  function styleAt(r,i){let p=0;for(const q of r){p+=q.n;if(i<p)return q;}return r[r.length-1]||{n:0};}
  function apply(l,a,b,ch){const n=String(l.text).length;a=clamp(a,0,n);b=clamp(b,0,n);if(b<=a)return;sync(l);
    if(a===0&&b===n){/* 整段都選了＝改整段 */const h=runsOf(l).map(q=>({...q}));for(const k in ch){const m={color:'c',size:'s',font:'f',weight:'w',italic:'i',ls:'k'}[k];h.forEach(q=>delete q[m]);l[k]=ch[k];}l.rich={t:l.text,b:base(l),r:h};put(l,h);return;}
    const o=[];let p=0;for(const q of runsOf(l)){const e=p+q.n,x=Math.max(p,a),y=Math.min(e,b);if(y<=x){o.push({...q});p=e;continue;}if(x>p)o.push({...q,n:x-p});const t={...q,n:y-x};
        if('color'in ch){if(ch.color===l.color)delete t.c;else t.c=ch.color;}if('font'in ch){if(ch.font===l.font)delete t.f;else t.f=ch.font;}if('weight'in ch){if(String(ch.weight)===String(l.weight))delete t.w;else t.w=String(ch.weight);}if('italic'in ch){if(!!ch.italic===!!l.italic)delete t.i;else t.i=!!ch.italic;}
        if('size'in ch){const v=Math.round(ch.size/l.size*1e4)/1e4;if(Math.abs(v-1)<.001)delete t.s;else t.s=v;}if('ls'in ch){const v=Math.round(ch.ls/(l.size*(t.s||1))*1e4)/1e4;if(Math.abs(v-(l.ls||0)/l.size)<.0005)delete t.k;else t.k=v;}
        o.push(t);if(y<e)o.push({...q,n:e-y});p=e;}put(l,o);}
  /* ---------- 排版 ---------- */
  const HEAD='，。、；：！？）」』】》〉,.;:!?)]}%';
  function layout(l){const key=JSON.stringify([l.text,l.rich&&l.rich.r,l.font,l.size,l.weight,l.italic,l.ls,l.lh,l.bw||0,l.color]);const c=memo.get(l);if(c&&c.key===key)return c;
    const T=String(l.text||''),rs=[];let p=0;for(const q of runsOf(l)){rs.push({a:p,b:p+q.n,st:styl(l,q)});p+=q.n;}if(!rs.length)rs.push({a:0,b:0,st:styl(l,{})});
    const segs=(a,b)=>{const o=[];for(const r of rs){const x=Math.max(a,r.a),y=Math.min(b,r.b);if(y>x)o.push({a:x,b:y,st:r.st});}return o;},font=st=>{mctx.font=fontStr(st);setLS(mctx,st);},wd=(a,b)=>{let w=0;for(const s of segs(a,b)){font(s.st);w+=mctx.measureText(T.slice(s.a,s.b)).width;}return w;};
    const trim=(a,b)=>{while(b>a&&/\s/.test(T[b-1]))b--;return b;},L=[],add=(a,b,e)=>L.push({a,b,e});let at=0;
    for(const para of T.split('\n')){const end=at+para.length;if(!(l.bw>0)||!para)add(at,end,end);else{const re=/[A-Za-z0-9\u00C0-\u024F'’\-]+\s*|\s+|./gu;let m,s=at,e=at;
          while((m=re.exec(para))){const x=at+m.index,y=x+m[0].length;if(e===s||wd(s,trim(s,y))<=l.bw||HEAD.includes(m[0][0])){if(e===s&&wd(x,trim(x,y))>l.bw&&m[0].length>1){for(let k=x;k<y;k++){if(k>s&&wd(s,k+1)>l.bw){add(s,k,k);s=k;}e=k+1;}continue;}e=y;continue;}
            add(s,trim(s,e),e);s=x;while(s<y&&/\s/.test(T[s]))s++;e=s;if(s<y){if(wd(s,trim(s,y))>l.bw){for(let k=s;k<y;k++){if(k>s&&wd(s,k+1)>l.bw){add(s,k,k);s=k;}e=k+1;}}else e=y;}}
          add(s,trim(s,e),end);}at=end+1;}
    let y=0,W=1;for(const q of L){q.s=segs(q.a,q.b);if(!q.s.length){const st=(rs.find(r=>q.a<r.b)||rs[rs.length-1]).st;q.st=st;}let big=null,x=0;for(const s of q.s){font(s.st);s.x=x;s.w=mctx.measureText(T.slice(s.a,s.b)).width;x+=s.w;if(!big||s.st.size>big.size)big=s.st;}big=big||q.st;q.w=x;q.size=big.size;q.h=big.size*l.lh;q.y=y;y+=q.h;font(big);mctx.textBaseline='middle';q.base=q.y+q.h/2-(mctx.measureText('國Hx').alphabeticBaseline||-big.size*.35);mctx.textBaseline='alphabetic';W=Math.max(W,x);}
    const r={key,L,w:W,h:y,T,wd};memo.set(l,r);return r;}
  const x0=(l,q)=>l.align==='center'?(l.w-q.w)/2:l.align==='right'?l.w-q.w:0;
  function draw(x,l,pad){const G=layout(l);x.textAlign='left';x.textBaseline='alphabetic';const each=f=>{for(const q of G.L)for(const s of q.s){x.font=fontStr(s.st);setLS(x,s.st);f(G.T.slice(s.a,s.b),pad+x0(l,q)+s.x,pad+q.base,s.st);}};
    if(l.strokeW>0){x.lineWidth=l.strokeW*2;x.strokeStyle=l.stroke;x.lineJoin='round';each((t,a,b)=>x.strokeText(t,a,b));}each((t,a,b,st)=>{x.fillStyle=st.color;x.fillText(t,a,b);});}
  /* 第幾個字 ↔ 位置（以文字框左上角為原點） */
  function spot(l,i){const G=layout(l);let q=G.L[0];for(const z of G.L)if(i>=z.a)q=z;const k=Math.min(i,q.b);return{x:x0(l,q)+(k>q.a?G.wd(q.a,k):0),y:q.y,h:q.h,q};}
  function hit(l,px,py){const G=layout(l);let q=G.L[0];for(const z of G.L)if(py>=z.y)q=z;let best=q.a,bd=1e9;for(let i=q.a;i<=q.b;i++){if(i>q.a&&i<q.b&&/[\uDC00-\uDFFF]/.test(G.T[i]))continue;const d=Math.abs(x0(l,q)+(i>q.a?G.wd(q.a,i):0)-px);if(d<bd){bd=d;best=i;}}return best;}
  function rects(l,a,b){const o=[];for(const q of layout(l).L){const x=Math.max(a,q.a),y=Math.min(b,q.b);if(y<x||(y===x&&!(a<=q.b&&b>q.e)))continue;const G=layout(l),u=x0(l,q)+(x>q.a?G.wd(q.a,x):0),v=x0(l,q)+(y>q.a?G.wd(q.a,y):0);o.push([u,q.y,Math.max(v-u,b>q.b&&y===q.b?q.size*.25:0),q.h]);}return o;}
  /* ---------- 選到的字 ---------- */
  const lay=()=>R&&S.layers.find(l=>l.id===R.id&&l.type==='text'),act=()=>{const l=lay();return l&&R.b>R.a&&!l.vt&&!l.tp&&S.sel===l.id?l:null;};
  const zone=t=>t&&t.closest&&t.closest('#props,#opt,.cmpPop,#rabyColorPop')&&!t.closest('#pText');
  const keep=e=>!!(e.target.closest&&(e.target.closest('#inlHit')||act()&&zone(e.target)));
  const view1=l=>{const o=styl(l,styleAt(runsOf(l),R.a));return{color:o.color,size:Math.round(o.size*100)/100,font:o.font,weight:String(o.weight),italic:!!o.italic,ls:Math.round(o.ls*100)/100};};
  function swap(){const l=act();if(!l||SW)return;sync(l);const B={};[...KEYS,'fitSize','_fs','x','y','w','h'].forEach(k=>B[k]=l[k]);const V=view1(l);Object.assign(l,V);SW={l,B,V,a:R.a,b:R.b};}
  function settle(drop){if(!SW)return;const{l,B,V,a,b}=SW;SW=null;const ch={};if(!drop)for(const k of KEYS)if(l[k]!==V[k]&&!(k==='ls'&&!l[k]&&!V[k]))ch[k]=l[k];const n=Object.keys(ch).length;if(drop||n)Object.assign(l,B);else for(const k of[...KEYS,'fitSize','_fs'])l[k]=B[k];for(const k in B)if(B[k]===undefined)delete l[k];
    if(n)apply(l,a,b,ch);if(!drop){measureText(l);dirty();}}
  for(const ev of['input','change']){window.addEventListener(ev,e=>{const t=e.target;if(!act()||!zone(t)||!/^(INPUT|SELECT)$/.test(t.tagName))return;swap();setTimeout(settle,0);},true);window.addEventListener(ev,()=>settle());}
  const _cm=commit;commit=function(){settle();return _cm.apply(this,arguments);};
  const around=f=>function(){if(SW)return f.apply(this,arguments);swap();try{return f.apply(this,arguments);}finally{if(SW)settle(true);}};
  refreshProps=around(refreshProps);
  const _bp=around(buildProps);buildProps=function(){const r=_bp.apply(this,arguments),l=sel(),ta=$('#pText');if(l&&ta&&l.type==='text'&&!l.vt&&!l.tp){ta.title='選幾個字，就能只改那幾個字的顏色、大小、字型';const row=el('div','btns');row.id='richRow';
      if(act())row.append(el('span','hint','正在改選到的 '+(R.b-R.a)+' 個字'));if(l.rich)row.append(uiBtn('整段變成同一種樣式',()=>{delete l.rich;measureText(l);S._lbl='整段同一種樣式';commit();buildProps();},'拿掉個別文字的顏色、大小、字型'));if(row.childNodes.length)ta.after(row);}return r;};
  const note=()=>{const r=$('#richRow'),l=act();const s=r&&r.querySelector('.hint');if(!!l!==!!s||l&&s&&!s.textContent.includes(' '+(R.b-R.a)+' '))buildSoon();};let bt=0;const buildSoon=()=>{clearTimeout(bt);bt=setTimeout(()=>{const a=document.activeElement;if(a&&a.id==='pText'){const x=[a.selectionStart,a.selectionEnd];buildProps();const n=$('#pText');if(n){n.focus();n.setSelectionRange(x[0],x[1]);}}else if(!a||!a.closest('#props'))buildProps();},180);};
  /* 右邊文字框裡選字 */
  const fromP=e=>{const t=e.target;if(!t||t.id!=='pText')return;const l=sel();if(!l||l.type!=='text')return;const a=t.selectionStart,b=t.selectionEnd,had=!!act();R=b>a?{id:l.id,a,b}:null;if(had||R)note();};
  document.addEventListener('pointerup',e=>setTimeout(()=>fromP({target:document.activeElement}),0));document.addEventListener('keyup',fromP);
  window.addEventListener('pointerdown',e=>{if(!R)return;const t=e.target;if(t.id==='inlText'||t.id==='pText'||zone(t)||t.closest&&t.closest('#inlHit'))return;R=null;setTimeout(()=>{ov();note();},0);},true);
  /* ---------- 畫面上打字：自己畫的游標和反白 ---------- */
  let O=null,H=null,ok='';const own=l=>!!(l&&(l.rich||l.bw>0));
  const css=el('style');css.textContent='#inlOv{position:absolute;z-index:6;pointer-events:none}#inlOv i{position:absolute;background:#3b82f680}#inlOv b{position:absolute;width:2px;margin-left:-1px;background:#3b82f6;animation:inlB 1.06s steps(1) infinite}@keyframes inlB{50%{opacity:0}}#inlHit{position:absolute;z-index:7;cursor:text;outline:1px dashed rgba(80,160,255,.9);outline-offset:2px;touch-action:none}';document.head.append(css);
  function ov(){const l=inl?inl.l:act();const ta=inl&&inl.ta,mine=inl&&own(l);if(!l||!mine&&(ta&&document.activeElement===ta||!act())){if(O){O.remove();O=null;ok='';}if(!mine&&H){H.remove();H=null;}return;}
    const z=S.zoom,r=view.getBoundingClientRect(),st=$('#stage').getBoundingClientRect(),cx=r.left-st.left+S.panX+l.x*z,cy=r.top-st.top+S.panY+l.y*z,a=ta?ta.selectionStart:R.a,b=ta?ta.selectionEnd:R.b,A=!ta||document.activeElement!==ta&&act()?R.a:a,B=!ta||document.activeElement!==ta&&act()?R.b:b;
    const k=[layout(l).key,l.align,l.w,z,cx,cy,l.rot,A,B].join();if(!O){O=el('div');O.id='inlOv';$('#stage').append(O);ok='';}
    if(k!==ok){ok=k;const pos={left:cx-l.w*z/2+'px',top:cy-l.h*z/2+'px',width:l.w*z+'px',height:l.h*z+'px',transform:'rotate('+(l.rot||0)+'rad)'};Object.assign(O.style,pos);O.textContent='';const box=(t,x,y,w,h)=>{const e=el(t);Object.assign(e.style,{left:x*z+'px',top:y*z+'px',height:h*z+'px',...(w==null?{}:{width:w*z+'px'})});O.append(e);};
      if(B>A)rects(l,A,B).forEach(q=>box('i',...q));else if(mine){const p=spot(l,A);box('b',p.x,p.y+p.h*.08,null,p.h*.84);}
      if(mine){if(!H){H=el('div');H.id='inlHit';$('#stage').append(H);bind(H);}const m=8;Object.assign(H.style,pos);H._l=l;
        /* 看不見的輸入框跟著游標，輸入法的選字窗才會在旁邊 */const p=spot(l,B),dx=(p.x-l.w/2)*z,dy=(p.y-l.h/2)*z,co=Math.cos(l.rot||0),si=Math.sin(l.rot||0);inl.at=[cx+dx*co-dy*si,cy+dx*si+dy*co,p.h*z];}}
    if(mine&&inl.at)Object.assign(ta.style,{left:inl.at[0]+'px',top:inl.at[1]+'px',width:'2px',height:inl.at[2]+'px',opacity:0,transform:'none',pointerEvents:'none',outline:'0',whiteSpace:'pre'});}
  function bind(h){let a=null;const at=e=>{const l=inl.l,q=toDoc(e),d=rot({x:q.x-l.x,y:q.y-l.y},-(l.rot||0));return hit(l,d.x+l.w/2,d.y+l.h/2);},go=(x,y)=>{inl.ta.focus();inl.ta.setSelectionRange(Math.min(x,y),Math.max(x,y),y<x?'backward':'forward');};
    h.addEventListener('pointerdown',e=>{if(!inl||e.button)return;e.preventDefault();e.stopPropagation();const i=at(e),ta=inl.ta;if(e.shiftKey){a=ta.selectionDirection==='backward'?ta.selectionEnd:ta.selectionStart;go(a,i);}else{a=i;go(i,i);}h.setPointerCapture(e.pointerId);});
    h.addEventListener('pointermove',e=>{if(a!=null&&inl&&e.buttons)go(a,at(e));});h.addEventListener('pointerup',()=>a=null);
    h.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation();const T=inl.ta.value,i=at(e),w=c=>/[A-Za-z0-9\u00C0-\u024F]/.test(c||''),cj=c=>/[\u3400-\u9fff]/.test(c||''),f=w(T[i])||w(T[i-1])?w:cj;let x=i,y=i;while(x>0&&f(T[x-1]))x--;while(y<T.length&&f(T[y]))y++;go(x,y);});
    h.addEventListener('wheel',e=>{view.dispatchEvent(new WheelEvent('wheel',e));e.preventDefault();},{passive:false});}
  const _ie=inlineEdit;inlineEdit=function(l){_ie.apply(this,arguments);if(!inl||inl.l!==l)return;const ta=inl.ta;R=null;
    ta.addEventListener('keydown',e=>{const c=e.ctrlKey||e.metaKey,a=ta.selectionStart,b=ta.selectionEnd;
      if(c&&!e.altKey&&(/^[bi]$/i.test(e.key)||e.shiftKey&&/^(Comma|Period)$/.test(e.code))&&b>a){e.preventDefault();e.stopImmediatePropagation();R={id:l.id,a,b};const v=view1(l),k=e.key.toLowerCase();apply(l,a,b,k==='b'?{weight:+v.weight>=700?'400':'700'}:k==='i'?{italic:!v.italic}:{size:Math.max(4,v.size+(e.code==='Period'?2:-2))});measureText(l);commit();buildProps();ta.focus();return;}
      if(!own(l)||c&&!/^(Home|End)$/.test(e.key))return;
      if(/^(ArrowUp|ArrowDown|Home|End)$/.test(e.key)){const bk=ta.selectionDirection==='backward',f=bk?a:b,an=bk?b:a,G=layout(l),p=spot(l,f),i=G.L.indexOf(p.q);let t;if(e.key==='Home')t=c?0:p.q.a;else if(e.key==='End')t=c?G.T.length:p.q.b;else{const n=G.L[i+(e.key==='ArrowUp'?-1:1)];if(inl.gx==null)inl.gx=p.x;t=n?hit(l,inl.gx,n.y+1):e.key==='ArrowUp'?0:G.T.length;}
        e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey)ta.setSelectionRange(Math.min(an,t),Math.max(an,t),t<an?'backward':'forward');else ta.setSelectionRange(t,t);}else inl.gx=null;},true);
    if(window.psOptSync)psOptSync();};
  const _ip=inlinePlace;inlinePlace=function(){_ip.apply(this,arguments);if(inl&&document.activeElement===inl.ta){const a=inl.ta.selectionStart,b=inl.ta.selectionEnd,had=!!act(),n=R?R.b-R.a:0;R=b>a?{id:inl.l.id,a,b}:null;if(had!==!!act()||act()&&n!==b-a)note();}ov();};
  const _en=inlineEnd;inlineEnd=function(){const r=_en.apply(this,arguments);if(!inl){R=null;ov();if(window.psOptSync)psOptSync();}return r;};
  /* 改完樣式把焦點還給畫面上的字，可以接著打 */
  window.addEventListener('change',e=>{if(!inl||!zone(e.target))return;setTimeout(()=>{if(inl&&act()&&(!document.activeElement||document.activeElement===document.body||document.activeElement.tagName==='SELECT')){const a=R.a,b=R.b;inl.ta.focus();inl.ta.setSelectionRange(a,b);}},30);});
  reg('text.range','只改一段文字裡某幾個字的樣式','layer, match（要改的字，all:true＝每個都改）或 start、end（第幾個字，從 0 算）, color, size（畫布像素）或 scale（整段字級的倍數）, font, weight, italic, ls, clear（true＝整段回到同一種）',a=>{const l=cmdLayer(a);if(l.type!=='text')throw new Error('這層不是文字');if(l.vt||l.tp)throw new Error('直排、沿路徑的文字還不能分開改樣式');if(a.clear){delete l.rich;measureText(l);S._lbl='整段同一種樣式';return{ranges:0};}
    const ch={};if(a.color){if(!hexOk(a.color,null))throw new Error('color 要 #色碼');ch.color=a.color;}if(a.size!=null)ch.size=num(a.size,1,4000,l.size);if(a.scale!=null)ch.size=l.size*num(a.scale,.05,20,1);if(a.font!=null){const f=FONTS.find(f=>f[0]===a.font||f[1]===a.font);if(!f)throw new Error('沒有這個字型，可用：'+FONTS.map(f=>f[0]).join('、'));ch.font=f[1];}if(a.weight!=null)ch.weight=String(a.weight);if(a.italic!=null)ch.italic=!!a.italic;if(a.ls!=null)ch.ls=+a.ls||0;if(!Object.keys(ch).length)throw new Error('沒有寫要改成什麼');
    const rg=[];if(a.match!=null){const m=String(a.match);if(!m)throw new Error('match 是空的');for(let i=l.text.indexOf(m);i>=0;i=l.text.indexOf(m,i+m.length)){rg.push([i,i+m.length]);if(!a.all)break;}if(!rg.length)throw new Error('文字裡找不到「'+m+'」');}else{const s=+a.start,e=+a.end;if(!(s>=0&&e>s))throw new Error('要給 match，或 start、end');rg.push([s,e]);}
    rg.forEach(q=>apply(l,q[0],q[1],ch));measureText(l);return{ranges:rg.length,runs:l.rich?l.rich.r.length:1};});
  return{sync,layout,draw,apply,styl,runsOf,keep,spot,hit,get sel(){return act()?{...R}:null;}};
})();

/* ===== v481 筆刷手感 =====
   move()：滑鼠、筆在兩格畫面之間其實送來好幾個點，全部收下（以前只用最後一個，畫快了會變折線）；點和點之間用通過每個點的曲線接，所以轉彎是圓的。
   平滑 S.brush.sm（0-100）：筆尖用「被線拉著走」的方式跟著游標，手抖不會畫出來；放開時 end() 把最後一段補到游標的位置。筆壓跟著每個點存（q.pr）。 */
const psFeel=(function(){
  S.brush.sm=Math.max(0,Math.min(100,parseInt(localStorage.getItem('raby_ps_brushsm')||'10',10)||0));
  /* 曲線會通過每一個收到的點（Catmull-Rom）：要等下一個點來才知道怎麼彎，所以晚一個點畫；停住不動時 rest() 先把最後一段補上 */
  function seg(st,k){const r=st.raw,a=r[k],b=r[k+1],p=r[k-1]||a,n=r[k+2]||b,P=st.pts,L=Math.hypot(b.x-a.x,b.y-a.y),N=Math.min(24,Math.max(1,Math.ceil(L/Math.max(3,S.brush.size*st.l.bmp.width/st.l.w*.12)))),pa=a.pr==null?b.pr:a.pr;
    /* 把手長度照兩邊距離比例，點疏密不一樣也不會甩出去 */const h=(u,v,w,s)=>{const d1=Math.hypot(v.x-u.x,v.y-u.y)||1,d2=Math.hypot(w.x-v.x,w.y-v.y)||1,m=Math.min(1,s/(d1+d2));return[(w.x-u.x)*m/3*1.02,(w.y-u.y)*m/3*1.02];},[ax,ay]=k>0?h(p,a,b,L):[(b.x-a.x)/3,(b.y-a.y)/3],[bx,by]=r[k+2]?h(a,b,n,L):[(b.x-a.x)/3,(b.y-a.y)/3];
    const c1={x:a.x+ax,y:a.y+ay},c2={x:b.x-bx,y:b.y-by};for(let i=1;i<=N;i++){const t=i/N,u=1-t;P.push({x:u*u*u*a.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*b.x,y:u*u*u*a.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*b.y,pr:b.pr==null?undefined:pa*u+b.pr*t});}st.at=k+1;}
  function add(st,q){const r=st.raw||(st.raw=[{...st.pts[st.pts.length-1],pr:q.pr}],st.at=0,st.raw),a=r[r.length-1];if(Math.hypot(q.x-a.x,q.y-a.y)<.35)return false;r.push(q);let any=false;while(st.at<r.length-2){seg(st,st.at);any=true;}return any;}
  function rest(st){const r=st.raw;if(!r)return;while(st.at<r.length-1)seg(st,st.at);}
  function move(st,e){const ev=e.getCoalescedEvents?e.getCoalescedEvents():[],L=ev.length?ev:[e],k=1-S.brush.sm/100*.94;let any=false;
    for(const v of L){const q=docToBmp(st.l,toDoc(v));if(v.pointerType==='pen')q.pr=v.pressure||.02;st.tip={...q};if(S.brush.sm>0){/* 事件比較密時每個點拉少一點，不同電腦手感才一樣 */const b=st.pull||(st.pull={...st.pts[st.pts.length-1]}),f=1-Math.pow(1-k,Math.min(1,2.2/L.length)*1);b.x+=(q.x-b.x)*f;b.y+=(q.y-b.y)*f;q.x=b.x;q.y=b.y;}if(add(st,q))any=true;}
    if(any)paintStroke(st);clearTimeout(st.tm);st.tm=setTimeout(()=>{if(drag&&drag.st===st){rest(st);paintStroke(st);}},45);}
  function end(st){clearTimeout(st.tm);const r=st.raw;if(!r)return;const l=r[r.length-1],t=st.tip;if(S.brush.sm>0&&t){const d=Math.hypot(t.x-l.x,t.y-l.y),k=Math.min(20,Math.ceil(d/4));for(let i=1;i<=k;i++)add(st,{x:l.x+(t.x-l.x)*i/k,y:l.y+(t.y-l.y)*i/k,pr:l.pr});}
    rest(st);paintStroke(st);}
  /* 上方筆刷視窗：流量、平滑 */
  const box=$('#oOp')&&$('#oOp').closest('label'),D=window.psBrushDyn;const mkR=(id,t,tip,min,max)=>{const l=el('label'),i=el('input'),v=el('span');i.type='range';i.min=min;i.max=max;i.id=id;v.id=id+'V';l.title=tip;l.append(t+' ',i,v);return[l,i,v];};
  const[fl,fi,fv]=mkR('oFlow','流量','每一下上多少顏色：調低就能一層一層慢慢疊深',1,100),[sl,si,sv]=mkR('oSm','平滑','線條自動變順，手抖不會畫出來；數字越大，筆會慢一點跟上',0,100);
  const sync=()=>{fi.value=D?D.BD.on?D.BD.flow:100:100;fv.textContent=fi.value;si.value=S.brush.sm;sv.textContent=S.brush.sm;};
  function flow(v){if(!D)return;const B=D.BD;v=clamp(Math.round(v),1,100);if(!B.on&&v<100)Object.assign(B,{on:true,tip:'round',sp:6,sj:0,aj:0,ang:0,dir:false,rnd:100,sc:0,cnt:1,oj:0,cj:0,pr:'none',name:'flow'});B.flow=v;if(v===100&&B.name==='flow')D.setPre('round');else{D.save();D.syncUI();}}
  fi.oninput=()=>{flow(+fi.value);fv.textContent=fi.value;};si.oninput=()=>{S.brush.sm=+si.value;sv.textContent=si.value;try{localStorage.setItem('raby_ps_brushsm',si.value);}catch(e){}};
  const pop=document.querySelector('.brPop'),hd=$('#oHard')&&$('#oHard').closest('label');if(pop&&hd){hd.after(fl,sl);if(D){const o=D.syncUI;D.syncUI=()=>{o();sync();};}sync();}
  const only=()=>{const b=S.tool==='brush'||S.tool==='eraser';fl.style.display=sl.style.display=b?'':'none';sync();};const _st=setTool;setTool=function(){const r=_st.apply(this,arguments);only();return r;};only();
  /* 數字鍵已經是不透明度；Shift＋數字＝流量（跟習慣的一樣） */
  addEventListener('keydown',e=>{if(!e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||!/^Digit\d$/.test(e.code)||!(S.tool==='brush'||S.tool==='eraser'))return;const t=e.target;if(t&&(/^(TEXTAREA|SELECT)$/.test(t.tagName)||t.tagName==='INPUT'&&t.type!=='range'))return;e.preventDefault();e.stopImmediatePropagation();const n=+e.code.slice(5);flow(n===0?100:n*10);sync();toast('流量 '+(n===0?100:n*10)+'%');},true);
  reg('brush.feel','筆刷的流量和平滑','flow（1-100）, smooth（0-100）',a=>{if(a.flow!=null)flow(+a.flow);if(a.smooth!=null){S.brush.sm=clamp(Math.round(+a.smooth),0,100);try{localStorage.setItem('raby_ps_brushsm',S.brush.sm);}catch(e){}}sync();return{nocommit:true,result:{flow:+fi.value,smooth:S.brush.sm}};});
  return{move,end,add,rest};
})();
/* ===== v481 移動、變形選取範圍（只動選取的框，不動圖）=====
   選取工具在選到的範圍裡面拖曳＝移動選取範圍，點一下沒拖＝取消選取；方向鍵移 1（Shift 10）。
   變形選取範圍：四角、四邊縮放（Shift 不等比例／等比例互換、Alt 從中心），外面旋轉，裡面移動，Ctrl 拖邊＝傾斜；Enter 完成、Esc 取消。
   過程中 S.selA={kind:'tf',from 原本的,tf 矩陣,b 外框}，畫蟻線用路徑乘矩陣；完成時 bake() 才算出真正的選取範圍。 */
const psSelTf=(function(){
  let T=null,mv=null;const TOOLS=['marq','lasso','wand','qsel'];
  const mat=t=>new DOMMatrix().translate(t.cx,t.cy).rotate(t.a*180/Math.PI).multiply(new DOMMatrix([1,t.ky,t.kx,1,0,0])).scale(t.sx,t.sy).translate(-t.b.x-t.b.w/2,-t.b.y-t.b.h/2);
  const P=(m,x,y)=>{const q=m.transformPoint(new DOMPoint(x,y));return{x:q.x,y:q.y};};
  const show=(o,m,b)=>{S.selA={kind:'tf',from:o,tf:m,b:b||{x:0,y:0,w:1,h:1}};dirtyView=true;};
  function bake(o,m){const pure=m.a===1&&m.d===1&&!m.b&&!m.c;if(pure&&!o.inv&&o.kind==='lasso'){S.selA={...o,pts:o.pts.map(q=>({x:q.x+m.e,y:q.y+m.f}))};dirtyView=true;buildProps();return true;}if(!m.b&&!m.c&&m.a>0&&m.d>0&&!o.inv&&(o.kind==='rect'||o.kind==='ellipse')){S.selA={...o,x:o.x*m.a+m.e,y:o.y*m.d+m.f,w:o.w*m.a,h:o.h*m.d};dirtyView=true;buildProps();return true;}
    S.selA=o;const s=selToCv(),c=mk(S.doc.w,S.doc.h),x=c.getContext('2d');x.imageSmoothingQuality='high';x.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);x.drawImage(s,0,0);return setMaskSel(c);}
  function start(){if(!S.selA)return toast('先用框選、套索或魔術棒選一塊');if(T)return;const b=selBounds();if(!(b.w>1&&b.h>1))return;T={o:S.selA,b,cx:b.x+b.w/2,cy:b.y+b.h/2,sx:1,sy:1,a:0,kx:0,ky:0};if(!$('#stfBar')){const r=el('div');r.id='stfBar';r.style.cssText='position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:30;display:flex;gap:8px;align-items:center;background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:6px 10px;font-size:12.5px;box-shadow:var(--sh2)';r.append(el('span','','拖四角縮放、外面旋轉'),uiBtn('取消',()=>end(false),'Esc'),uiBtn('完成',()=>end(true),'Enter'));r.lastChild.className='pri';$('#stage').append(r);}upd();}
  const upd=()=>show(T.o,mat(T),T.b);
  function end(ok){if(!T)return;const t=T;T=null;mv=null;const r=$('#stfBar');if(r)r.remove();if(ok)bake(t.o,mat(t));else{S.selA=t.o;dirtyView=true;}}
  const pts=()=>{const m=mat(T),b=T.b;return HANDLES.map(([hx,hy])=>({hx,hy,...toScr(P(m,b.x+b.w*(hx+1)/2,b.y+b.h*(hy+1)/2))}));};
  const _dp=drawPatch;drawPatch=function(c){const r=_dp.apply(this,arguments);if(T){if(!S.selA||!S.selA.tf){T=null;const q=$('#stfBar');if(q)q.remove();return r;}try{const h=pts(),q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>h.find(z=>z.hx===x&&z.hy===y));c.save();scrT(c);c.setLineDash([]);c.strokeStyle='#4da3ff';c.lineWidth=1.3;c.beginPath();q.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();c.fillStyle='#fff';h.forEach(p=>{c.beginPath();c.rect(p.x-4.5,p.y-4.5,9,9);c.fill();c.stroke();});c.restore();}catch(e){}}return r;};
  const inSel=p=>{const x=document.createElement('canvas').getContext('2d');return x.isPointInPath(selPath(),p.x,p.y,'evenodd');};
  view.addEventListener('pointerdown',e=>{if(e.button||spaceDown)return;const p=toDoc(e);
    if(T){e.preventDefault();e.stopImmediatePropagation();const r=view.getBoundingClientRect(),m={x:e.clientX-r.left,y:e.clientY-r.top},R0=window.rabyTch?18:11;let h=null,bd=R0;for(const q of pts()){const d=Math.hypot(q.x-m.x,q.y-m.y);if(d<bd){bd=d;h=q;}}
      const q=P(mat(T).inverse(),p.x,p.y),b=T.b,ins=q.x>=b.x&&q.x<=b.x+b.w&&q.y>=b.y&&q.y<=b.y+b.h;mv={k:h?(e.ctrlKey||e.metaKey)&&(!h.hx||!h.hy)?'skew':'scale':ins?'move':'rot',h,p0:p,t0:{...T},a0:Math.atan2(p.y-T.cy,p.x-T.cx)};try{view.setPointerCapture(e.pointerId);}catch(er){}return;}
    if(!TOOLS.includes(S.tool)||!S.selA||S.selA.tf||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||(S.selMode||'new')!=='new'||S.tool==='wand'||S.tool==='qsel'||!inSel(p))return;
    e.preventDefault();e.stopImmediatePropagation();mv={k:'drag',p0:p,o:S.selA,b:selBounds(),c:[e.clientX,e.clientY]};try{view.setPointerCapture(e.pointerId);}catch(er){}},true);
  view.addEventListener('pointermove',e=>{if(!mv){if(!e.buttons&&S.selA&&!S.selA.tf&&(S.tool==='marq'||S.tool==='lasso')&&(S.selMode||'new')==='new'&&!e.shiftKey&&!e.altKey)view.style.cursor=inSel(toDoc(e))?'move':'';return;}e.stopImmediatePropagation();const p=toDoc(e);let dx=p.x-mv.p0.x,dy=p.y-mv.p0.y;
    if(mv.k==='drag'){if(!mv.on&&Math.hypot(e.clientX-mv.c[0],e.clientY-mv.c[1])<3)return;mv.on=true;if(e.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}mv.m=new DOMMatrix([1,0,0,1,Math.round(dx),Math.round(dy)]);show(mv.o,mv.m,{...mv.b,x:mv.b.x+dx,y:mv.b.y+dy});return;}
    const t=mv.t0;Object.assign(T,t);if(mv.k==='move'){T.cx=t.cx+dx;T.cy=t.cy+dy;}
    else if(mv.k==='rot'){let a=t.a+Math.atan2(p.y-t.cy,p.x-t.cx)-mv.a0;if(e.shiftKey)a=Math.round(a/(Math.PI/12))*Math.PI/12;T.a=a;}
    else{const co=Math.cos(t.a),si=Math.sin(t.a),u=dx*co+dy*si,v=-dx*si+dy*co,h=mv.h,W=t.b.w*t.sx,H=t.b.h*t.sy;
      if(mv.k==='skew'){if(h.hy)T.kx=t.kx+u*h.hy*2/H;else T.ky=t.ky+v*h.hx*2/W;}
      else{const q=e.altKey?2:1;let nw=h.hx?W+u*h.hx*q:W,nh=h.hy?H+v*h.hy*q:H;if(h.hx&&h.hy&&!e.shiftKey){const k=Math.max(nw/W,nh/H);nw=W*k;nh=H*k;}nw=Math.max(1,nw);nh=Math.max(1,nh);T.sx=nw/t.b.w;T.sy=nh/t.b.h;if(!e.altKey){const ex=(nw-W)/2*h.hx,ey=(nh-H)/2*h.hy;T.cx=t.cx+ex*co-ey*si;T.cy=t.cy+ex*si+ey*co;}}}
    upd();},true);
  view.addEventListener('pointerup',e=>{if(!mv)return;e.stopImmediatePropagation();const m=mv;mv=null;if(m.k!=='drag')return;if(m.on){bake(m.o,m.m);}else selNone();},true);
  view.addEventListener('dblclick',e=>{if(T){e.stopImmediatePropagation();end(true);}},true);
  addEventListener('keydown',e=>{const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='range'&&t.type!=='checkbox')return;if(T&&(e.key==='Enter'||e.key==='Escape')){e.preventDefault();e.stopImmediatePropagation();end(e.key==='Enter');return;}
    if(/^Arrow/.test(e.key)&&S.selA&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(T||TOOLS.includes(S.tool))&&!document.querySelector('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();const s=e.shiftKey?10:1,dx=e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,dy=e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0;if(T){T.cx+=dx;T.cy+=dy;upd();}else bake(S.selA,new DOMMatrix([1,0,0,1,dx,dy]));}},true);
  /* 換工具、存步驟、換文件前先收尾，不可以讓別的功能拿到還沒算好的範圍 */
  const fin=()=>{if(T)end(true);};const _st=setTool;setTool=function(){fin();return _st.apply(this,arguments);};const _cm=commit;commit=function(){fin();return _cm.apply(this,arguments);};addEventListener('psleave',fin);
  const _sc=selToCv;selToCv=function(){if(S.selA&&S.selA.tf){const a=S.selA,o=T;if(T)end(true);else bake(a.from,a.tf);}return _sc.apply(this,arguments);};
  reg('select.transform','移動、縮放、旋轉選取範圍（圖不動）','dx, dy（畫布像素）, scale 或 scaleX、scaleY（%）, angle（度）',a=>{if(!S.selA)throw new Error('先選一塊');fin();const b=selBounds(),sc=a.scale!=null?+a.scale:100,t={b,cx:b.x+b.w/2+(+a.dx||0),cy:b.y+b.h/2+(+a.dy||0),sx:(a.scaleX!=null?+a.scaleX:sc)/100,sy:(a.scaleY!=null?+a.scaleY:sc)/100,a:(+a.angle||0)*Math.PI/180,kx:0,ky:0};if(!(t.sx>0&&t.sy>0))throw new Error('縮放要大於 0');if(!bake(S.selA,mat(t)))throw new Error('變形後選取範圍跑到畫布外面了');const q=selBounds();return{nocommit:true,result:{x:Math.round(q.x),y:Math.round(q.y),w:Math.round(q.w),h:Math.round(q.h)}};});
  return{start,end,get on(){return!!T;}};
})();

/* ===== v502 素材庫：網路下載的筆刷、漸層、圖樣、形狀、圖層樣式、色票檔（讀檔在 shared/psassets.js）=====
   存在 IndexedDB raby-assets 的 sets（一個檔案一組，只在這台電腦、所有文件共用）：{id,name,ts,items:[{t 種類,n 名字,…}]}。
     brush {b 筆尖 PNG,th 縮圖,size,hard,sp,ang,rnd…}、grad {st}、pat {id,b,w,h}、shape {d,r 高寬比}、style {look,ps:[{id,name,b,w,h}]}、color {hex}
   筆尖用到才解開（最長 1400 像素），換上時登記成 psBrushTips 的 a_… 筆尖。點一下就用：筆刷換上、漸層工具換色、圖樣開填滿視窗、形狀換到自訂形狀工具、樣式套到選取的圖層、顏色變前景色。 */
const psAssets=(function(){
  const KIND=[['brush','筆刷'],['grad','漸層'],['pat','圖樣'],['shape','形狀'],['style','樣式'],['color','色票']],KN=Object.fromEntries(KIND);let SETS=[],ready=null,pan=null,tab='brush',q='';
  const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('raby-assets',1);r.onupgradeneeded=()=>r.result.createObjectStore('sets',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(new Error('這台電腦的瀏覽器不能存素材'));});
  const tx=async(m,f)=>{const d=await db();try{return await new Promise((ok,no)=>{const t=d.transaction('sets',m),r=f(t.objectStore('sets'));t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(new Error('瀏覽器空間不夠，素材沒有存進去'));});}finally{d.close();}};
  const load=()=>ready||(ready=tx('readonly',s=>s.getAll()).then(r=>{SETS=(r||[]).sort((a,b)=>a.ts-b.ts);const B=psBrushDyn.BD;if(String(B.tip).startsWith('a_')){const f=find('brush',B.tip);if(f)tipOf(f).then(()=>extra(f)).then(()=>psBrushDyn.syncUI());}}).catch(()=>{}));
  const all=k=>SETS.flatMap(s=>s.items.filter(i=>!k||i.t===k).map(i=>({s,i})));
  const find=(k,n)=>{const L=all(k).map(x=>x.i);return L.find(i=>i.key===n)||L.find(i=>i.n===n)||L.find(i=>i.n.includes(n));};
  const png=c=>new Promise(r=>c.toBlob(r,'image/png'));
  const sq=(w,h,draw,N)=>{const c=mk(N,N),x=c.getContext('2d'),k=N/Math.max(w,h);x.imageSmoothingQuality='high';x.setTransform(k,0,0,k,(N-w*k)/2,(N-h*k)/2);draw(x);return c;};
  function tipCanvas(b){const c=mk(b.w,b.h),x=c.getContext('2d'),I=x.createImageData(b.w,b.h),d=I.data;for(let i=0;i<b.a.length;i++){d[i*4]=d[i*4+1]=d[i*4+2]=255;d[i*4+3]=b.a[i];}x.putImageData(I,0,0);return c;}
  const dOf=s=>{const f=v=>+v.toFixed(2);return s.subs.map(z=>{const P=z.p,n=P.length;let o='M'+f(P[0].x)+' '+f(P[0].y);const g=(a,b)=>{const c=a.o||a,e=b.i||b;return a.o||b.i?'C'+[c.x,c.y,e.x,e.y,b.x,b.y].map(f).join(' '):'L'+f(b.x)+' '+f(b.y);};for(let i=1;i<n;i++)o+=g(P[i-1],P[i]);return o+(z.c?g(P[n-1],P[0])+'Z':'');}).join('');};
  async function add(files){await load();const sum={},notes=[],bad=[];for(const f of files){let r;try{r=await rabyAsset.parse(f);}catch(e){bad.push(f.name+'：'+e.message);continue;}
      const items=[],id=Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36);const TB=new Map();let k=0;const key=()=>'a_'+id+'_'+(k++).toString(36);
      for(const b of r.brushes){const{a,w,h,name,...o}=b,it={t:'brush',n:name,key:key(),...o};if(a){const c=tipCanvas(b);it.b=await png(sq(w,h,x=>x.drawImage(c,0,0),Math.min(1400,Math.max(w,h))));it.th=sq(w,h,x=>x.drawImage(c,0,0),56).toDataURL();if(k%12===0)await new Promise(z=>setTimeout(z,0));}if(b.tex){const p=r.pats.find(p=>p.id===b.tex.id);if(p){const{id,...t}=b.tex;let q=TB.get(id);if(!q)TB.set(id,q={b:await png(p.cv),n:p.name,key:'x_'+f.name+'_'+id});it.tex={...t,...q};}else delete it.tex;}
        if(b.dual){const{a:da,w:dw,h:dh,...z}=b.dual;it.dual={...z};if(da){const c=tipCanvas({a:da,w:dw,h:dh});it.dual.b=await png(sq(dw,dh,x=>x.drawImage(c,0,0),Math.min(700,Math.max(dw,dh))));it.dual.key=key();}}
        items.push(it);}
      for(const g of r.grads)items.push({t:'grad',n:g.name,key:key(),st:g.st});
      const P=new Map();for(const p of r.pats){const o={id:p.id,name:p.name,b:await png(p.cv),w:p.w,h:p.h};P.set(p.id,o);if(!r.styles.length&&!r.brushes.length)items.push({t:'pat',n:p.name,key:key(),...o});}
      for(const s of r.shapes)items.push({t:'shape',n:s.name,key:key(),d:dOf(s),r:s.h/s.w});
      for(const s of r.styles)items.push({t:'style',n:s.name,key:key(),look:s.look,ps:s.pats.map(i=>P.get(i)).filter(Boolean)});
      for(const c of r.colors)items.push({t:'color',n:c.name,key:key(),hex:c.hex});
      if(!items.length){bad.push(f.name+'：沒有找到能用的東西');continue;}
      const old=SETS.find(s=>s.name===r.name&&s.items[0].t===items[0].t),set={id,name:r.name,ts:Date.now(),items};try{await tx('readwrite',s=>s.put(set));}catch(e){bad.push(f.name+'：'+e.message);continue;}if(old)await drop(old.id);SETS.push(set);items.forEach(i=>sum[i.t]=(sum[i.t]||0)+1);notes.push(...r.skip.map(t=>r.name+'：'+t));}
    if(pan)draw();return{added:sum,notes,bad};}
  async function drop(id){await tx('readwrite',s=>s.delete(id));SETS=SETS.filter(s=>s.id!==id);}
  /* 紋理、第二個筆尖 → psBrushDyn 的設定 */
  async function extra(i){const o={tex:null,dual:null};if(i.tex){const t=i.tex;if(!psBrushDyn.hasTex(t.key)){const b=await createImageBitmap(t.b),k=Math.min(1,1024/Math.max(b.width,b.height)),c=mk(b.width*k,b.height*k),x=c.getContext('2d');x.drawImage(b,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height).data,g=new Uint8Array(c.width*c.height);for(let j=0;j<g.length;j++)g[j]=.3*d[j*4]+.59*d[j*4+1]+.11*d[j*4+2];psBrushDyn.putTex(t.key,t.n,{w:c.width,h:c.height,g});}o.tex={k:t.key,sc:t.sc,d:t.d,m:t.m,inv:t.inv,br:t.br,ct:t.ct};}
    if(i.dual){const d=i.dual;if(d.b)await tipOf({b:d.b,key:d.key,n:i.n+'（第二筆尖）'});o.dual={tip:d.b?d.key:'round',hard:d.hard,s:d.s,sp:d.sp,sc:d.sc,cnt:d.cnt,aj:d.aj,ang:d.ang,rnd:d.rnd,m:d.m};}return o;}
  async function tipOf(i){if(!i.b||psBrushTips.cv(i.key))return;const b=await createImageBitmap(i.b),c=mk(b.width,b.height);c.getContext('2d').drawImage(b,0,0);psBrushTips.put(i.key,i.n,c);}
  const setSize=v=>{S.brush.size=clamp(v,1,3000);const e=$('#oSize');if(e){if(+e.max<S.brush.size)e.max=Math.ceil(S.brush.size);e.value=S.brush.size;}const t=$('#oSizeV');if(t)t.textContent=Math.round(S.brush.size);};
  async function docPat(o){const id='u'+o.id;if(!(S.doc.pats||[]).some(p=>p.id===id)){const c=mk(o.w,o.h),b=await createImageBitmap(o.b);c.getContext('2d').drawImage(b,0,0);S.doc={...S.doc,pats:[...(S.doc.pats||[]),{id,name:o.name.slice(0,40),url:c.toDataURL('image/png'),w:o.w,h:o.h}]};psPattern.refresh();}return id;}
  async function use(i,o){o=o||{};if(i.t==='brush'){await tipOf(i);const EX=await extra(i);if(!['brush','eraser'].includes(S.tool))setTool('brush');const B=psBrushDyn.BD;Object.assign(B,{on:true,tip:i.b?i.key:'round',name:'custom',sp:i.sp||25,sj:i.sj||0,aj:i.aj||0,ang:((i.ang||0)+540)%360-180,dir:!!i.dir,rnd:clamp(i.rnd||100,5,100),sc:i.sc||0,cnt:i.cnt||1,oj:i.oj||0,flow:i.flow||100,cj:i.cj||0,pr:i.pr||'none',...EX});if(i.hard!=null){S.brush.hard=i.hard;const h=$('#oHard');if(h){h.value=Math.round(i.hard*100);$('#oHardV').textContent=h.value;}}setSize(o.size||i.size||30);psBrushDyn.save();psBrushDyn.syncUI();return{tip:B.tip,size:S.brush.size};}
    if(i.t==='grad'){setTool('grad');CMDS['gradient.stops'].run({stops:i.st});return{stops:i.st.length};}
    if(i.t==='pat'){const n=(S.doc.pats||[]).length,id=await docPat(i);if((S.doc.pats||[]).length!==n){S._lbl='加入圖樣';commit();}if(!o.quiet){const st=JSON.parse(localStorage.getItem('raby_ps_pat')||'{}');st.pattern=id;localStorage.setItem('raby_ps_pat',JSON.stringify(st));psPattern.ui();}return{pattern:id};}
    if(i.t==='shape'){const D=psVector.D,n=i.n;D[n]=i.d;const s=$('#cshSel');if(s){if(![...s.options].some(x=>x.value===n))s.append(new Option(n,n));s.value=n;s.dispatchEvent(new Event('change'));}setTool('csh');return{shape:n};}
    if(i.t==='style'){const L=selLayers().filter(l=>['image','text','shape'].includes(l.type));if(!L.length)throw new Error('先在圖層面板點一個圖片、文字或形狀圖層，再點樣式');for(const p of i.ps||[])await docPat(p);const k=i.look;for(const l of L){l.sh=k.sh?{...k.sh}:{...l.sh,on:false};l.ol=k.ol?{...k.ol}:{...(l.ol||{}),on:false};l.fx={};for(const f in k.fx)l.fx[f]=Object.assign({},FXD[f],k.fx[f]);if(k.fill!=null)l.fillO=k.fill;cache.delete(l.id);}S._lbl='套用樣式：'+i.n;commit();buildLayers();buildProps();return{layers:L.length};}
    if(i.t==='color'){S.brush.color=i.hex;const e=$('#oColor');if(e){e.value=i.hex;e.dispatchEvent(new Event('input',{bubbles:true}));}return{color:i.hex};}}
  /* ---------- 介面 ---------- */
  const FILES='.abr,.grd,.pat,.csh,.asl,.aco,.ase,.act,.gpl,.gbr';
  const pickF=()=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.accept=FILES;i.onchange=()=>putIn([...i.files]);i.click();};
  async function putIn(files){toast('正在讀 '+files[0].name+(files.length>1?' 等 '+files.length+' 個檔案':'')+'…');const r=await add(files),k=Object.keys(r.added);if(k.length){tab=KIND.find(x=>r.added[x[0]])[0];q='';open(true);toast('放進素材庫：'+k.map(t=>r.added[t]+' 個'+KN[t]).join('、')+(r.notes.length?'。'+r.notes.slice(0,2).join('；'):''));}if(r.bad.length)toast(r.bad.slice(0,3).join('；'));return r;}
  function thumb(i){const c=mk(56,56),x=c.getContext('2d');if(i.t==='brush'){x.fillStyle='#f3f3f5';x.fillRect(0,0,56,56);if(i.th){const m=new Image();m.onload=()=>{const t=mk(56,56),y=t.getContext('2d');y.drawImage(m,3,3,50,50);y.globalCompositeOperation='source-in';y.fillStyle='#17171c';y.fillRect(0,0,56,56);x.drawImage(t,0,0);};m.src=i.th;}else{const g=x.createRadialGradient(28,28,0,28,28,20);g.addColorStop(Math.min(.97,i.hard||0),'#17171c');g.addColorStop(1,'#17171c00');x.fillStyle=g;x.fillRect(0,0,56,56);}}
    else if(i.t==='grad'){for(let a=0;a<56;a+=8)for(let b=0;b<56;b+=8){x.fillStyle=(a+b)/8%2?'#bbb':'#fff';x.fillRect(a,b,8,8);}const g=x.createLinearGradient(0,0,56,0);i.st.forEach(s=>g.addColorStop(s[0],s[1]+Math.round(s[2]*255).toString(16).padStart(2,'0')));x.fillStyle=g;x.fillRect(0,0,56,56);}
    else if(i.t==='pat')createImageBitmap(i.b).then(b=>{const p=x.createPattern(b,'repeat'),k=Math.min(1,56/Math.min(i.w,i.h));p.setTransform(new DOMMatrix().scale(k));x.fillStyle=p;x.fillRect(0,0,56,56);}).catch(()=>{});
    else if(i.t==='shape'){x.fillStyle='#f3f3f5';x.fillRect(0,0,56,56);const N=psVector.parse(i.d);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;N.forEach(s=>s.p.forEach(p=>{x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}));const k=46/Math.max(x1-x0,y1-y0,1e-6);x.translate(28-(x0+x1)/2*k,28-(y0+y1)/2*k);x.scale(k,k);x.fillStyle='#17171c';x.fill(new Path2D(i.d),'evenodd');}
    else if(i.t==='color'){x.fillStyle=i.hex;x.fillRect(0,0,56,56);}
    else if(i.t==='style')(async()=>{try{const l=newLayer('text',{text:'A',font:FONTS[0][1],size:44,weight:'900',color:'#8a8f99',align:'center',lh:1.1,ls:0,w:0,h:0,stroke:'#ffffff',strokeW:0,italic:false,x:28,y:28});measureText(l);const f={};for(const k in i.look.fx)if(k!=='po')f[k]=Object.assign({},FXD[k],i.look.fx[k]);const s=v=>Math.min(6,(v||0)*.3);l.sh=i.look.sh?{...i.look.sh,x:clamp(i.look.sh.x*.4,-4,4),y:clamp(i.look.sh.y*.4,-4,4),blur:s(i.look.sh.blur)}:{on:false};if(i.look.ol)l.ol={...i.look.ol,w:Math.min(3,i.look.ol.w)};['og','ig','is','bv','sa'].forEach(k=>{if(f[k]){['size','blur','dist'].forEach(z=>{if(f[k][z])f[k][z]=s(f[k][z])+1;});}});l.fx=f;x.fillStyle='#e9eaee';x.fillRect(0,0,56,56);x.save();drawLayer(x,l,1);x.restore();cache.delete(l.id);if(f.po||i.look.fx.po){const p=(i.ps||[])[0];if(p){const b=await createImageBitmap(p.b),t=mk(56,56),y=t.getContext('2d');y.font='900 44px sans-serif';y.textAlign='center';y.textBaseline='middle';y.fillText('A',28,30);y.globalCompositeOperation='source-in';y.drawImage(b,0,0,56,56);x.drawImage(t,0,0);}}}catch(e){}})();
    return c;}
  function draw(){const P=pan,n=Object.fromEntries(KIND.map(([k])=>[k,all(k).length]));P.querySelector('.asT').replaceChildren(...KIND.map(([k,t])=>{const b=el('button',k===tab?'on':'',t+(n[k]?' '+n[k]:''));b.onclick=()=>{tab=k;draw();};return b;}));
    const G=P.querySelector('.asG');G.textContent='';let shown=0;for(const s of SETS.slice().reverse()){const L=s.items.filter(i=>i.t===tab&&(!q||i.n.toLowerCase().includes(q)||s.name.toLowerCase().includes(q)));if(!L.length)continue;const h=el('div','asH');h.append(el('b','',s.name),el('span','',L.length+' 個'));const x=el('button','','✕');x.title='整組刪掉';x.onclick=async()=>{if(await rabyConfirm('從素材庫刪掉「'+s.name+'」這一組（'+s.items.length+' 個）？已經用在作品裡的不受影響')){await drop(s.id);draw();}};if(tab==='color'){const a=el('button','','全部加進色票');a.onclick=()=>toast('加入 '+rabyColor.addMany(L.map(i=>({name:i.n,hex:i.hex})))+' 個色票，六個工具都看得到');h.append(a);}h.append(x);G.append(h);
      const g=el('div','asR');for(const i of L){if(++shown>600)break;const b=el('button','asI');b.title=i.n+(i.size?'（'+Math.round(i.size)+' 像素）':'');b.dataset.k=i.key;b.append(el('i'),el('span','',i.n));b.onclick=()=>use(i).then(()=>{G.querySelectorAll('.asI.on').forEach(e=>e.classList.remove('on'));b.classList.add('on');if(i.t==='brush')toast('筆刷：'+i.n);if(i.t==='shape')toast('在畫面上拖曳畫出「'+i.n+'」');if(i.t==='grad')toast('在畫面上拖一下畫漸層');}).catch(e=>toast(e.message));g.append(b);io.observe(b);}G.append(g);}
    if(!shown){const e=el('div','asE');e.innerHTML=q?'找不到「'+rabyEsc(q)+'」':'這裡還沒有'+KN[tab]+'。<br>把網路下載的檔案拖進來，或按上面的「放進檔案」。<br><small>筆刷 .abr　漸層 .grd　圖樣 .pat　形狀 .csh　樣式 .asl　色票 .ase .aco</small>';G.append(e);}}
  const rabyEsc=t=>String(t).replace(/[<>&"]/g,c=>'&#'+c.charCodeAt(0)+';');
  const io=new IntersectionObserver(E=>E.forEach(e=>{if(!e.isIntersecting)return;io.unobserve(e.target);const i=find(tab,e.target.dataset.k),h=e.target.firstChild;if(i&&h)h.replaceWith(thumb(i));}),{rootMargin:'120px'});
  function open(keep){if(pan){if(keep)return draw();pan.remove();pan=null;return;}const P=pan=el('div','asPan');P.innerHTML='<div class="asB"><b>素材庫</b><input type="search" placeholder="找名字"><button class="pri" data-a>放進檔案…</button><button data-x title="關閉">✕</button></div><div class="asT"></div><div class="asG"></div>';document.body.append(P);
    P.querySelector('[data-x]').onclick=()=>open();P.querySelector('[data-a]').onclick=pickF;const s=P.querySelector('input');s.oninput=()=>{q=s.value.trim().toLowerCase();draw();};s.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape')open();};
    const B=P.querySelector('.asB');B.onpointerdown=e=>{if(e.target.closest('button,input'))return;const r=P.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;B.setPointerCapture(e.pointerId);B.onpointermove=v=>{P.style.left=clamp(v.clientX-dx,0,innerWidth-80)+'px';P.style.top=clamp(v.clientY-dy,0,innerHeight-60)+'px';P.style.right='auto';};B.onpointerup=()=>B.onpointermove=null;};
    load().then(draw);}
  /* 選檔、拖檔時，素材檔走這裡 */
  const _im=importFiles;importFiles=async function(files){files=[...files];const a=files.filter(rabyAsset.is),r=files.filter(f=>!rabyAsset.is(f));if(a.length)await putIn(a);if(r.length)return _im.call(this,r);};
  if(window.psTabs&&psTabs.picked){const _pk=psTabs.picked;psTabs.picked=function(fs){const a=fs.filter(rabyAsset.is),r=fs.filter(f=>!rabyAsset.is(f));if(a.length)putIn(a);if(r.length)return _pk.call(this,r);};}
  const f=$('#fImg');if(f)f.accept+=','+FILES;
  const bx=$('#bdOpt');if(bx){const b=el('button','','素材庫…');b.id='bdLib';b.title='用網路下載的筆刷檔（.abr）';b.onclick=()=>{tab='brush';open();};bx.append(b);}
  const file=async a=>{if(a.file)return a.file;if(!a.url)throw new Error('要給 url 或 file');const n=a.name||decodeURIComponent(a.url.split('/').pop().split('?')[0]);return new File([await(await fetch(a.url)).blob()],n);};
  reg('asset.import','把筆刷、漸層、圖樣、形狀、樣式、色票檔放進素材庫','url 或 file, name（檔名，.abr .grd .pat .csh .asl .ase .aco .act .gpl .gbr）',async a=>{const r=await add([await file(a)]);if(r.bad.length)throw new Error(r.bad[0]);return{nocommit:true,result:r};});
  reg('asset.list','素材庫裡有什麼','kind（brush grad pat shape style color）',async a=>{await load();return{nocommit:true,result:all(a&&a.kind).map(x=>({kind:x.i.t,name:x.i.n,set:x.s.name,size:x.i.size}))};});
  reg('asset.use','用素材庫裡的一個','kind, name, size（筆刷大小）',async a=>{await load();const i=find(a.kind,a.name);if(!i)throw new Error('素材庫沒有「'+a.name+'」');return{nocommit:true,result:await use(i,{size:a.size,quiet:true})};});
  reg('asset.delete','從素材庫刪掉一組','set（檔名）',async a=>{await load();const s=SETS.find(s=>s.name===a.set);if(!s)throw new Error('沒有這一組：'+a.set);await drop(s.id);if(pan)draw();return{nocommit:true,result:true};});
  load();return{open,add,use,putIn,all};
})();
window.psAssets=psAssets;
/* ===== v510 圖層遮罩：每一種圖層都能用 =====（要放在檔案最後：source() 的遮罩要包在最外層）
   圖片：l.mask 跟 l.bmp 同尺寸（以前就是這樣）。文字、形狀：l.mask 跟畫布同尺寸，l.mg＝做遮罩那一刻圖層的位置大小角度（換新物件），之後移動、縮放、旋轉圖層，遮罩照差距一起動（mat()）。
   群組、調整圖層：l.amask（跟畫布同尺寸）。l.maskOff＝暫時停用。遮罩都是不透明＝顯示。
   編輯遮罩 S.maskEdit：筆刷看顏色深淺（白＝顯示、黑＝藏起來、灰＝半透明），橡皮擦＝藏起來；打開時顏色換成白／黑，關掉換回來。
   文字、形狀、群組、調整圖層畫遮罩時用 proxy()：一個跟畫布一樣大的假圖片圖層，畫的就是遮罩那張畫布。 */
function psMaskGray(v){const n=hexRgb(v||'#ffffff');return(n[0]*.299+n[1]*.587+n[2]*.114)/255;}
window.psMask=(function(){
  const kOf=l=>l.type==='group'||l.type==='adjust'?'amask':'mask',of=l=>l?l[kOf(l)]:null,box=l=>l.type==='text'||l.type==='shape';
  /* 縮放時不動的那一點（離圖層中心多遠）：文字照對齊那一邊的上緣，改字變長時遮罩才不會跟著跑 */
  const anc=(l,g)=>l.type!=='text'||l.tp?[0,0]:[l.vt?g.w/2:l.align==='left'?-g.w/2:l.align==='right'?g.w/2:0,-g.h/2];
  const geo=l=>({x:l.x,y:l.y,w:l.w,h:l.h,rot:l.rot||0,fx:!!l.flipX,fy:!!l.flipY,s:l.size||1});
  const same=(a,b)=>a.x===b.x&&a.y===b.y&&a.rot===b.rot&&a.fx===b.fx&&a.fy===b.fy&&a.s===b.s&&a.w===b.w&&a.h===b.h;
  /* 遮罩畫布的座標 → 現在的畫布座標 */
  function mat(l){const g=l.mg,n=geo(l),M=new DOMMatrix();if(!g||same(g,n))return M;const a=anc(l,n),b=anc(l,g),t=l.type==='text'&&!l.tp,sx=t?n.s/g.s:n.w/Math.max(.01,g.w),sy=t?n.s/g.s:n.h/Math.max(.01,g.h),D=180/Math.PI;
    return M.translate(n.x,n.y).rotate(n.rot*D).scale(n.fx?-1:1,n.fy?-1:1).translate(a[0],a[1]).scale(sx,sy).translate(-b[0],-b[1]).scale(g.fx?-1:1,g.fy?-1:1).rotate(-g.rot*D).translate(-g.x,-g.y);}
  /* 遮罩畫成跟畫布一樣大（或指定大小）的一張 */
  function doc(l,W,H){W=W||S.doc.w;H=H||S.doc.h;const c=mk(W,H),x=c.getContext('2d'),m=of(l);if(!m)return c;x.scale(W/S.doc.w,H/S.doc.h);x.imageSmoothingQuality='high';
    if(box(l)){const M=mat(l);x.transform(M.a,M.b,M.c,M.d,M.e,M.f);x.drawImage(m,0,0);}
    else if(l.type==='image'){x.translate(l.x,l.y);x.rotate(l.rot||0);x.scale(l.flipX?-1:1,l.flipY?-1:1);x.drawImage(m,-l.w/2,-l.h/2,l.w,l.h);}
    else x.drawImage(m,0,0,S.doc.w,S.doc.h);return c;}
  /* 換成新的遮罩畫布（文字、形狀記住現在的位置） */
  function put(l,cv){l[kOf(l)]=cv;if(box(l))l.mg=geo(l);}
  function proxy(l){let m=of(l);if(box(l)&&(!l.mg||!same(l.mg,geo(l))||m.width!==S.doc.w||m.height!==S.doc.h)||m.width!==S.doc.w||m.height!==S.doc.h){m=doc(l);put(l,m);}
    const W=S.doc.w,H=S.doc.h;return{id:l.id,type:'image',x:W/2,y:H/2,w:W,h:H,rot:0,opacity:1,bmp:m,mask:m,sh:{on:false},ol:{on:false},f:{},fx:{},__real:l,__put:c=>put(l,c)};}
  const cur=()=>{const l=sel();return S.maskEdit&&l&&of(l)?l:null;};
  /* 文字、形狀、調整、群組：遮罩改到的地方要重畫；有樣式（會擴散）時整張 */
  function begin(p,erase,shift){const l=cur();if(!l||l.type==='image')return null;if(l.locked){toast('這個圖層鎖住了');return 1;}
    const q=proxy(l),base=q.mask,c=cloneCv(base);q.bmp=q.mask=c;l[kOf(l)]=c;l.__mlive=true;if(box(l)&&(fxOn(l)||l.sh&&l.sh.on||l.ol&&l.ol.on||l.f&&l.f.blur))q.sh={on:true,blur:(l.sh&&l.sh.on?l.sh.blur+Math.abs(l.sh.x)+Math.abs(l.sh.y):0)+((l.ol&&l.ol.on&&l.ol.w)||0)*2+60,x:0,y:0};
    const lp=S.lastPaint;S._lbl='畫遮罩';return{mode:'paint',st:{l:q,key:'mask',base,erase,pts:shift&&lp&&lp.l&&lp.l.__real===l?[lp.q,p]:[p],real:l}};}
  /* 用選取範圍（沒有就整張）把遮罩填成某個深淺：v＝顏色或 0 */
  function fill(v){const l=cur();if(!l)return false;if(l.locked){toast('這個圖層鎖住了');return true;}const g=v===0?0:psMaskGray(v),q=l.type==='image'?{...l,bmp:l.mask}:proxy(l);
    editPixels(q,(c,cv)=>{c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);if(g>0){c.fillStyle='rgba(255,255,255,'+g+')';c.fillRect(0,0,cv.width,cv.height);}});
    if(l.type==='image')l.mask=q.bmp;else put(l,q.bmp);S._lbl='填滿遮罩';commit();buildProps();return true;}
  const need=()=>{const l=sel();if(!l){toast('請先選一個圖層');return null;}if(l.locked){toast('這個圖層鎖住了');return null;}return l;},has=()=>{const l=need();if(l&&!of(l)){toast('這個圖層沒有遮罩');return null;}return l;};
  function add(hide){const l=need();if(!l)return;const had=!!S.selA;let m;
    if(l.type==='image'){m=mk(l.bmp.width,l.bmp.height);if(had&&S.selA.kind==='mask')m=selSoftIn(l);else{const c=m.getContext('2d');c.save();clipSel(c,l);c.fillStyle='#fff';c.fillRect(0,0,m.width,m.height);c.restore();}}
    else if(had){m=mk(S.doc.w,S.doc.h);m.getContext('2d').drawImage(selToCv(),0,0);}
    else{/* 全部顯示：比畫布大一圈也算，畫布外的部分之後移進來時不會被切掉的做法太佔記憶體，這裡照畫布大小 */m=mk(S.doc.w,S.doc.h);const c=m.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,m.width,m.height);}
    put(l,m);l.maskOff=false;S.selA=null;if(hide)flip(l);S._lbl='加上遮罩';commit();buildProps();
    toast(had?'已用選取範圍做成遮罩，範圍外的部分藏起來了':'已加上遮罩。點圖層面板的遮罩縮圖就能編輯：黑色筆刷藏起來、白色顯示回來');}
  function flip(l){const o=of(l),m=mk(o.width,o.height),c=m.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,m.width,m.height);c.globalCompositeOperation='destination-out';c.drawImage(o,0,0);l[kOf(l)]=m;}
  function invert(){const l=has();if(!l)return;flip(l);S._lbl='反轉遮罩';commit();buildProps();}
  function remove(){const l=has();if(!l)return;S.maskEdit=false;l[kOf(l)]=null;l.mg=null;l.maskOff=false;S._lbl='刪除遮罩';commit();buildProps();}
  function off(v){const l=has();if(!l)return;l.maskOff=v==null?!l.maskOff:!!v;S._lbl=l.maskOff?'停用遮罩':'啟用遮罩';commit();buildProps();}
  function apply(){const l=has();if(!l)return;if(!('image'===l.type))return toast('文字、形狀、群組的遮罩不能合併進去（合併後就不能改字了）；要合併請先「點陣化」');S.maskEdit=false;const o=l.maskOff;l.maskOff=false;l.bmp=cloneCv(source({...l,sf:null}).cv);l.mask=null;S._lbl='套用遮罩';commit();buildProps();return o;}
  /* 羽化、收縮、擴張（畫布像素；圖片的遮罩照圖片縮放換算） */
  function soften(o){const l=has();if(!l)return;const m=of(l),k=l.type==='image'?m.width/Math.max(1,l.w):1,f=Math.max(0,+o.feather||0)*k,ex=(+o.expand||0)*k;let c=m;
    if(ex){const r=Math.abs(ex),b=blurCv(c,r/1.32),x=b.getContext('2d',{willReadFrequently:true}),im=x.getImageData(0,0,b.width,b.height),d=im.data,t=ex>0?24:231;for(let i=3;i<d.length;i+=4){d[i]=d[i]>t+6?255:d[i]<t-6?0:Math.round((d[i]-t+6)/12*255);d[i-1]=d[i-2]=d[i-3]=255;}x.putImageData(im,0,0);c=b;}
    if(f)c=blurCv(c,f/2);l[kOf(l)]=c;S._lbl=ex?(ex>0?'遮罩往外擴':'遮罩往內縮'):'遮罩羽化';commit();buildProps();}
  /* 模糊時四邊照原本延伸，畫布邊上才不會變淡 */
  function blurCv(m,r){const p=Math.ceil(r*3),w=m.width,h=m.height,b=mk(w+p*2,h+p*2),x=b.getContext('2d');x.drawImage(m,p,p);
    x.drawImage(m,0,0,1,h,0,p,p,h);x.drawImage(m,w-1,0,1,h,p+w,p,p,h);x.drawImage(m,0,0,w,1,p,0,w,p);x.drawImage(m,0,h-1,w,1,p,p+h,w,p);
    for(const[a,c,sx,sy]of[[0,0,0,0],[p+w,0,w-1,0],[0,p+h,0,h-1],[p+w,p+h,w-1,h-1]])x.drawImage(m,sx,sy,1,1,a,c,p,p);
    const o=mk(w,h),y=o.getContext('2d');y.filter='blur('+r+'px)';y.drawImage(b,-p,-p);y.filter='none';return o;}
  function toSel(mode){const l=has();if(!l)return;const n=doc(l);let c=n;const x=n.getContext('2d');if(S.selA&&mode&&mode!=='new'){const old=selToCv();if(mode==='add')x.drawImage(old,0,0);else{x.globalCompositeOperation=mode==='int'?'destination-in':'source-over';if(mode==='int')x.drawImage(old,0,0);else{c=mk(n.width,n.height);const y=c.getContext('2d');y.drawImage(old,0,0);y.globalCompositeOperation='destination-out';y.drawImage(n,0,0);}}}
    setMaskSel(c,'已把遮罩變成選取範圍');}
  async function askNum(t,h,f){const v=await rabyAsk(t,h);if(v==null)return;const n=parseFloat(v);if(!isFinite(n))return toast('請輸入數字');f(n);}
  function section(P,l){P.append(el('h4','','遮罩（藏起來但不刪掉）'));const b=el('div','btns');
    if(!of(l)){b.append(uiBtn(S.selA?'用選取範圍做遮罩':'加上遮罩',()=>add(),'先用框選或套索圈出要留下的範圍，再按這裡'));P.append(b);return;}
    const chk=(t,v,f)=>{const w=el('label','chk');w.style.cssText='width:auto;color:var(--tx);display:flex;gap:6px;align-items:center;margin:4px 0';const i=el('input');i.type='checkbox';i.checked=v;i.onchange=()=>f(i.checked);w.append(i,t);P.append(w);return i;};
    chk('編輯遮罩（黑色筆刷藏起來、白色顯示回來）',!!S.maskEdit,v=>edit(v)).id='mEdit';chk('啟用遮罩',!l.maskOff,v=>off(!v)).id='mOn';
    b.append(uiBtn('反轉',invert,'編輯遮罩時按 Ctrl+I 也可以'),uiBtn('羽化…',()=>askNum('邊緣要多柔和？（畫布像素）','10',n=>soften({feather:n}))),uiBtn('擴大或縮小…',()=>askNum('往外擴幾像素？（負數＝往內縮）','4',n=>soften({expand:n}))),uiBtn('變成選取範圍',()=>toSel('new')));
    if(l.type==='image')b.append(uiBtn('套用到圖片',apply,'把遮罩合併進圖片，之後不能再改'));b.append(uiBtn('刪除遮罩',remove,'圖層恢復完整'));P.append(b);}
  function edit(v){const l=sel();if(v&&(!l||!of(l)))return;S.maskEdit=!!v;if(v&&!['brush','eraser','grad'].includes(S.tool))setTool('brush');if(v)toast('編輯遮罩中：白色筆刷＝顯示、黑色＝藏起來（X 換顏色），橡皮擦＝藏起來');buildLayers();buildProps();}
  function menu(l){const m=l&&of(l),no={on:false,why:'這個圖層沒有遮罩'},yes=m?{}:no;return[{n:S.selA?'用選取範圍做遮罩':'加上遮罩（全部顯示）',on:!!l,f:()=>add()},{n:S.selA?'把選取範圍藏起來':'加上遮罩（全部藏起來）',on:!!l,f:()=>add(true)},'-',{n:'編輯遮罩',ck:!!(m&&S.maskEdit),f:()=>edit(!S.maskEdit),...yes},{n:'只看遮罩（黑白）',ck:VW==='bw',f:()=>view('bw'),...yes},{n:'用紅色標出藏起來的地方',k:'\\',ck:VW==='red',f:()=>view('red'),...yes},{n:'停用遮罩',ck:!!(l&&l.maskOff),f:()=>off(),...yes},'-',
    {n:'反轉遮罩',f:invert,...yes},{n:'羽化…',f:()=>askNum('邊緣要多柔和？（畫布像素）','10',n=>soften({feather:n})),...yes},{n:'擴大或縮小…',f:()=>askNum('往外擴幾像素？（負數＝往內縮）','4',n=>soften({expand:n})),...yes},{n:'變成選取範圍',f:()=>toSel('new'),...yes},'-',{n:'套用到圖片',f:apply,...(m&&l.type==='image'?{}:{on:false,why:m?'只有圖片可以合併':'這個圖層沒有遮罩'})},{n:'刪除遮罩',f:remove,...yes}];}
  /* 畫面上看遮罩：bw＝黑白、red＝藏起來的地方蓋紅色 */
  let VW='';function view(k){const l=sel();VW=VW===k||!l||!of(l)?'':k;dirtyView=true;}
  const _dp=typeof drawPatch==='function'?drawPatch:null;drawPatch=function(c){if(_dp)_dp(c);if(!VW)return;const l=sel();if(!l||!of(l)){VW='';return;}
    const d=devicePixelRatio||1,t=mk(c.canvas.width,c.canvas.height),x=t.getContext('2d'),z=S.zoom*d;x.setTransform(z,0,0,z,S.panX*d,S.panY*d);
    x.save();if(box(l)){const M=mat(l);x.transform(M.a,M.b,M.c,M.d,M.e,M.f);x.drawImage(of(l),0,0);}else if(l.type==='image'){x.translate(l.x,l.y);x.rotate(l.rot||0);x.scale(l.flipX?-1:1,l.flipY?-1:1);x.drawImage(of(l),-l.w/2,-l.h/2,l.w,l.h);}else x.drawImage(of(l),0,0,S.doc.w,S.doc.h);x.restore();
    x.globalCompositeOperation=VW==='bw'?'source-in':'source-out';x.fillStyle=VW==='bw'?'#ffffff':'#ff0000';x.fillRect(0,0,S.doc.w,S.doc.h);if(VW==='bw'){x.globalCompositeOperation='destination-over';x.fillStyle='#000';x.fillRect(0,0,S.doc.w,S.doc.h);}
    c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=VW==='bw'?1:.5;c.beginPath();c.rect(S.panX*d,S.panY*d,S.doc.w*z,S.doc.h*z);c.clip();c.drawImage(t,0,0);c.restore();};
  /* 圖層畫出來的時候套遮罩：放在最外層，沿路徑、直排、變形、PSD 帶進來的字都吃得到 */
  const MC=new Map(),_so=source;source=function(l){
    if(l.type==='image')return l.mask&&(l.maskOff||l.mg)?_so.call(this,{...l,mask:null,__live:l.__live||paintingL(l)}):_so.apply(this,arguments);
    const s=_so.apply(this,arguments);if(!box(l)||!l.mask||l.maskOff||!s||!s.cv)return s;
    const w=s.cv.width,h=s.cv.height,M=new DOMMatrix().translate(w/2,h/2).scale(w/s.dw,h/s.dh).scale(l.flipX?-1:1,l.flipY?-1:1).rotate(-(l.rot||0)*180/Math.PI).translate(-l.x,-l.y).multiply(mat(l)),key=[M.a,M.b,M.c,M.d].map(v=>v.toFixed(4)).concat([M.e,M.f].map(v=>v.toFixed(2))).join();
    let c=MC.get(l.id);if(!c||c.src!==s.cv||c.m!==l.mask||c.key!==key||l.__mlive){const cv=c&&c.src===s.cv&&l.__mlive?c.cv:mk(w,h),x=cv.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='copy';x.drawImage(s.cv,0,0);x.globalCompositeOperation='destination-in';x.setTransform(M.a,M.b,M.c,M.d,M.e,M.f);x.imageSmoothingQuality='high';x.drawImage(l.mask,0,0);c={src:s.cv,m:l.mask,key,cv:l.__mlive?cv:cv};MC.set(l.id,c);if(l.__mlive){fxCache.delete(cv);olCache.delete(cv);}}
    return{cv:c.cv,dw:s.dw,dh:s.dh};};
  /* 存一步之前：畫完的標記拿掉；文字形狀變成圖片後，遮罩已經算進去了 */
  const _c=commit;commit=function(){for(const l of S.layers){if(l.__mlive){delete l.__mlive;const c=MC.get(l.id);if(c)MC.delete(l.id);}if(l.type==='image'&&l.mg){l.mask=null;l.mg=null;}}const r=_c.apply(this,arguments);tidy();return r;};
  const _r=restore;restore=function(){const r=_r.apply(this,arguments);tidy();return r;};
  function tidy(){const l=sel();if(S.maskEdit&&(!l||!of(l)))S.maskEdit=false;}
  const _sel=select;select=function(id){if(S.maskEdit&&id!==S.sel)S.maskEdit=false;return _sel.apply(this,arguments);};
  let on=false,keep=null;const col=(a,b)=>{S.brush.color=a;S.brush.color2=b;const i=$('#oColor'),j=$('#oColor2');if(i){i.value=a;i.dispatchEvent(new Event('input',{bubbles:true}));}if(j){j.value=b;j.dispatchEvent(new Event('input',{bubbles:true}));}};
  delete S.maskEdit;Object.defineProperty(S,'maskEdit',{configurable:true,enumerable:true,get:()=>on,set(v){v=!!v;if(v===on)return;on=v;if(v){keep=[S.brush.color,S.brush.color2||'#ffffff'];col('#ffffff','#000000');}else{if(keep)col(...keep);keep=null;if(VW==='bw')VW='';}dirtyView=true;}});
  /* 圖層面板：遮罩縮圖（點＝編輯遮罩、Shift 點＝停用、Alt 點＝只看遮罩、Ctrl 點＝變成選取範圍） */
  const css=el('style');css.textContent='.layer .mth{width:26px;height:26px;border-radius:5px;flex:none;border:2px solid transparent;background:#000;cursor:pointer;box-sizing:border-box;position:relative;overflow:hidden}.layer .mth canvas{width:100%;height:100%;display:block;object-fit:contain}.layer .mth.on{border-color:var(--acc)}.layer .mth.no::after{content:"";position:absolute;inset:0;background:linear-gradient(45deg,transparent 44%,#ff3b3b 44% 56%,transparent 56%)}';document.head.append(css);
  function thumb(l){const m=of(l),c=mk(44,44),x=c.getContext('2d'),b=l.type==='image'?[l.bmp.width,l.bmp.height]:[S.doc.w,S.doc.h],k=44/Math.max(b[0],b[1]),w=b[0]*k,h=b[1]*k;x.imageSmoothingQuality='high';x.setTransform(1,0,0,1,(44-w)/2,(44-h)/2);x.drawImage(m,0,0,w,h);x.globalCompositeOperation='source-in';x.fillStyle='#fff';x.fillRect(0,0,w,h);x.globalCompositeOperation='destination-over';x.fillStyle='#000';x.fillRect(0,0,w,h);return c;}
  const TH=new WeakMap();
  const _bl=buildLayers;buildLayers=function(){const r=_bl.apply(this,arguments),rows=layerRows(),els=[...document.querySelectorAll('#layers .layer')];if(els.length!==rows.length)return r;
    rows.forEach(([l],i)=>{const m=of(l);if(!m)return;const R=els[i],nm=R.querySelector('.nm'),d=el('span','mth'+(S.maskEdit&&S.sel===l.id?' on':'')+(l.maskOff?' no':''));let c=TH.get(m);if(!c||l.__mlive){c=thumb(l);TH.set(m,c);}const v=mk(44,44);v.getContext('2d').drawImage(c,0,0);d.append(v);d.title='遮罩：點＝編輯，Shift 點＝停用，Alt 點＝只看遮罩，Ctrl 點＝變成選取範圍';
      d.onclick=e=>{e.stopPropagation();if(S.sel!==l.id)select(l.id);if(e.shiftKey)return off();if(e.altKey){view('bw');return;}if(e.ctrlKey||e.metaKey)return toSel('new');edit(true);};d.ondblclick=e=>e.stopPropagation();(nm||R.lastChild).before(d);
      R.addEventListener('click',e=>{if(S.maskEdit&&S.sel===l.id&&!d.contains(e.target)&&!e.target.closest('.eye,.lock,.fxB')){S.maskEdit=false;setTimeout(()=>{buildLayers();buildProps();},0);}},true);});return r;};
  /* 編輯遮罩時的快捷鍵：Ctrl+I 反轉、\ 紅色標示 */
  addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,textarea,select,[contenteditable],dialog'))return;const l=sel();if(!l||!of(l))return;
    if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='i'&&S.maskEdit){e.preventDefault();e.stopImmediatePropagation();invert();}
    else if(e.key==='\\'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();view('red');}},true);
  const L=a=>{const l=a.layer!=null||a.id!=null?cmdLayer(a):sel();if(!l)throw new Error('請先選一個圖層');if(S.sel!==l.id)select(l.id);return l;},M=a=>{const l=L(a);if(!of(l))throw new Error('這個圖層沒有遮罩');return l;};
  reg('mask.add','替圖層加遮罩（圖片、文字、形狀、群組、調整圖層都可以）。有選取範圍＝只留裡面','layer, hide（true＝反過來，藏起來）',a=>{const l=L(a);if(l.locked)throw new Error('這個圖層鎖住了');add(!!a.hide);return{nocommit:true,result:l.id};});
  reg('mask.edit','編輯遮罩：打開後筆刷、橡皮擦、漸層、填滿都畫在遮罩上（白＝顯示、黑＝藏）','layer, on',a=>{M(a);edit(a.on!==false);return{nocommit:true,result:S.maskEdit};});
  reg('mask.enable','停用或啟用遮罩','layer, on',a=>{M(a);off(a.on===false);return{nocommit:true,result:true};});
  reg('mask.soften','遮罩羽化、往外擴或往內縮','layer, feather（畫布像素）, expand（正＝擴大、負＝縮小）',a=>{M(a);if(!+a.feather&&!+a.expand)throw new Error('要給 feather 或 expand');soften(a);return{nocommit:true,result:true};});
  reg('mask.paint','在遮罩上畫一筆','layer, points [[x,y]…]（畫布像素）, size, value（0＝藏起來、1＝顯示、中間＝半透明）, opacity, hardness（0-1）',a=>{const l=M(a),p=(a.points||[]).map(q=>({x:+q[0],y:+q[1]}));if(!p.length)throw new Error('要給 points');if(l.locked)throw new Error('這個圖層鎖住了');
    const b={...S.brush},g=Math.round(clamp(a.value==null?0:+a.value,0,1)*255).toString(16).padStart(2,'0');S.brush.color='#'+g+g+g;if(a.size)S.brush.size=+a.size;S.brush.op=a.opacity==null?1:+a.opacity;if(a.hardness!=null)S.brush.hard=+a.hardness;const m0=on;on=true;
    try{let st;if(l.type==='image'){const base=l.mask;l.mask=cloneCv(base);st={l,key:'mask',base,pts:p.map(q=>docToBmp(l,q))};}else{st=begin(p[0],false).st;st.pts=p;}paintStroke(st);}finally{Object.assign(S.brush,b);on=m0;}S._lbl='畫遮罩';return true;});
  reg('mask.toSelection','把遮罩變成選取範圍','layer, mode（new、add、sub、int）',a=>{M(a);toSel(a.mode||'new');return{nocommit:true,result:true};});
  reg('view.mask','畫面上看遮罩','layer, mode（bw 黑白、red 紅色標出藏起來的、off）',a=>{M(a);VW='';if(a.mode!=='off')view(a.mode||'bw');return{nocommit:true,result:VW||'off'};});
  return{of,geo,mat,doc,proxy,begin,fill,add,invert,remove,apply,off,soften,section,menu,edit,view,toSel};
})();
