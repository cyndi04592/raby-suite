'use strict';
const $=s=>document.querySelector(s);
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e;};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const R=v=>Math.round(v*100)/100;
function toast(m){const t=$('#toast');t.textContent=window.rabyKeyText?rabyKeyText(m):m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2800);}
const hexOk=(v,d)=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:d;

/* ---------- 狀態 ---------- */
const FONT='"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
const AE_FONTS=[['黑體',FONT],['明體','"Noto Serif TC","PMingLiU","Songti TC",serif'],['標楷體','"DFKai-SB","BiauKai","Kaiti TC",serif'],['Arial','Arial,sans-serif'],['Arial Black','"Arial Black",sans-serif'],['Impact','Impact,sans-serif'],['Georgia','Georgia,serif'],['Times','"Times New Roman",serif'],['Courier New','"Courier New",monospace']];
const SIZES=[['直式 9:16',1080,1920],['橫式 16:9',1920,1080],['正方 1:1',1080,1080],['直式 4:5',1080,1350]];
const IN_T=[['none','無'],['fade','淡入'],['up','從下滑入'],['down','從上滑入'],['left','從右滑入'],['right','從左滑入'],['pop','彈出'],['zoom','縮放'],['spin','旋轉'],['type','打字'],['seq','逐字跳出'],['blur','模糊']];
const PART_T=[['confetti','彩色紙花'],['snow','飄雪'],['spark','煙火火花'],['bubble','上升泡泡'],['star','閃爍星光']];
const OUT_T=[['none','無'],['fade','淡出'],['up','往上滑出'],['down','往下滑出'],['left','往左滑出'],['right','往右滑出'],['pop','縮小消失'],['zoom','放大消失'],['blur','模糊']];
const LOOP_T=[['none','無'],['float','上下飄浮'],['pulse','呼吸縮放'],['shake','抖動'],['spin','持續旋轉'],['blink','閃爍'],['swing','左右搖擺']];
const EASE=[['inout','平滑'],['out','先快後慢'],['in','先慢後快'],['linear','等速'],['back','回彈'],['elastic','彈簧晃幾下'],['bounce','落地彈跳'],['hold','瞬間跳']];
const PROPS=[['x','左右位置',-50,150],['y','上下位置',-50,150],['scale','大小',0,400],['rot','旋轉',-360,360],['op','不透明',0,100],['ax','中心點左右',-50,50],['ay','中心點上下',-50,50]];
const C={w:1080,h:1920,dur:6,fps:30,bg:'#14141c',bg2:'',layers:[],sel:null,t:0,playing:false,noWelcome:false};
let uid=1,hist=[],hi=-1,lastNow=0,exporting=null;
const cv=$('#cv'),ctx=cv.getContext('2d');
const sel=()=>C.layers.find(l=>l.id===C.sel)||null;
const cpL=l=>({...l,kf:Object.fromEntries(Object.entries(l.kf).map(([k,a])=>[k,a.map(x=>({...x}))]))});
function newLayer(type,o){const id=uid++;return Object.assign({id,type,name:({text:'文字',shape:'形狀',image:'圖片',particles:'粒子'})[type]+' '+id,pk:'confetti',count:60,psize:1.6,rn:1,rdx:6,rdy:0,rrot:0,rsc:100,rdl:.08,in:0,out:C.dur,x:50,y:50,scale:100,rot:0,op:100,kf:{},anIn:'fade',inDur:.5,anOut:'none',outDur:.5,loop:'none',
    text:'輸入文字',size:9,color:'#ffffff',weight:'900',stroke:'#000000',strokeW:0,kind:'rect',fill:'#d291ff',w:40,h:10,radius:0,img:null},o);}
function commit(){hist=hist.slice(0,hi+1);hist.push({w:C.w,h:C.h,dur:C.dur,bg:C.bg,bg2:C.bg2,sel:C.sel,layers:C.layers.map(cpL),markers:(C.markers||[]).map(m=>({...m})),wa:C.wa?{...C.wa}:null});if(hist.length>80)hist.shift();hi=hist.length-1;refresh();}
function restore(i){const h=hist[i];if(!h)return;hi=i;Object.assign(C,{w:h.w,h:h.h,dur:h.dur,bg:h.bg,bg2:h.bg2,sel:h.sel});C.layers=h.layers.map(cpL);cv.width=C.w;cv.height=C.h;C.t=Math.min(C.t,C.dur);refresh();}
const undo=()=>{if(hi>0)restore(hi-1);},redo=()=>{if(hi<hist.length-1)restore(hi+1);};

/* ---------- 動畫計算 ---------- */
function ez(e,p){p=clamp(p,0,1);if(e==='linear')return p;if(e==='in')return p*p*p;if(e==='out')return 1-Math.pow(1-p,3);if(e==='hold')return 0;if(e==='back'){const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(p-1,3)+c1*Math.pow(p-1,2);}return p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;}
function val(l,k,t){const a=l.kf[k];if(!a||!a.length)return l[k];if(t<=a[0].t)return a[0].v;const z=a[a.length-1];if(t>=z.t)return z.v;for(let i=0;i<a.length-1;i++){const p=a[i],q=a[i+1];if(t>=p.t&&t<q.t)return p.v+(q.v-p.v)*ez(p.e||'inout',(t-p.t)/(q.t-p.t));}return z.v;}
function setProp(l,k,v){const a=l.kf[k];if(a&&a.length){const i=a.findIndex(x=>Math.abs(x.t-C.t)<.5/C.fps);if(i>=0)a[i].v=v;else{a.push({t:R(C.t),v,e:'inout'});a.sort((p,q)=>p.t-q.t);}}else l[k]=v;}
/* 圖片單色：把 Logo 等去背圖整張換成一個顏色（深色 Logo 放在深色背景時用），有快取 */
const MONO=new WeakMap();function monoImg(im,c){let m=MONO.get(im);if(!m)MONO.set(im,m={});if(m[c])return m[c];const cv=document.createElement('canvas');cv.width=im.naturalWidth;cv.height=im.naturalHeight;const x=cv.getContext('2d');x.drawImage(im,0,0);x.globalCompositeOperation='source-in';x.fillStyle=c;x.fillRect(0,0,cv.width,cv.height);return m[c]=cv;}
function state(l,t){const ls=l.type==='text'?val(l,'ls',t)||0:0;let x=val(l,'x',t),y=val(l,'y',t),sc=val(l,'scale',t)/100,rot=val(l,'rot',t),op=val(l,'op',t)/100,chars=1,blur=0,seq=1;
  const fx=(type,p,out)=>{if(type==='none'||p>=1)return;const e=ez('out',p),k=1-e;
    if(type==='fade')op*=e;else if(type==='up'){y+=k*14*(out?-1:1);op*=e;}else if(type==='down'){y-=k*14*(out?-1:1);op*=e;}else if(type==='left'){x+=k*30*(out?-1:1);op*=e;}else if(type==='right'){x-=k*30*(out?-1:1);op*=e;}
    else if(type==='pop'){sc*=out?e:ez('back',p);op*=Math.min(1,p*3);}else if(type==='zoom'){sc*=1+k*.7;op*=e;}else if(type==='spin'){rot-=k*120;sc*=.4+.6*e;op*=e;}else if(type==='type'){chars=Math.min(chars,p);}else if(type==='seq'){seq=Math.min(seq,clamp(p,0,1));}else if(type==='blur'){blur=Math.max(blur,k*24*(window.__aeK||1));op*=e;}};
  fx(l.anIn,l.inDur>0?(t-l.in)/l.inDur:1,false);fx(l.anOut,l.outDur>0?(l.out-t)/l.outDur:1,true);
  const lt=t-l.in;if(l.loop==='float')y+=Math.sin(lt*2.4)*1.2;else if(l.loop==='pulse')sc*=1+Math.sin(lt*4)*.05;else if(l.loop==='shake'){x+=Math.sin(lt*47)*.5;y+=Math.cos(lt*53)*.4;}else if(l.loop==='spin')rot+=lt*90;else if(l.loop==='blink')op*=.55+.45*Math.sin(lt*7);else if(l.loop==='swing')rot+=Math.sin(lt*3)*6;
  return{x,y,sc,rot,op:clamp(op,0,1),chars,blur,seq,ls};}
const prand=(i,k)=>{const v=Math.sin(i*127.1+k*311.7)*43758.5453;return v-Math.floor(v);},PCOL=['#ff4d8d','#ffd23f','#31a8ff','#2fbf8f','#9b6bff'];
function drawParticles(l,lt,bw,bh,W,a0){const n=clamp(Math.round(l.count)||60,1,400),sz=l.psize/100*W,k=l.pk;for(let i=0;i<n;i++){const r0=prand(i,1),r1=prand(i,2),r2=prand(i,3),r3=prand(i,4);let x,y,a=1,rot=0;
    if(k==='star'){x=(r1-.5)*bw;y=(r2-.5)*bh;a=Math.pow(Math.sin(lt*(1.5+r3*2.5)+r0*6.283),2);const q=sz*(.5+r3);ctx.globalAlpha=a0*a;ctx.fillStyle=l.color;ctx.beginPath();ctx.moveTo(x,y-q);ctx.quadraticCurveTo(x,y,x+q,y);ctx.quadraticCurveTo(x,y,x,y+q);ctx.quadraticCurveTo(x,y,x-q,y);ctx.quadraticCurveTo(x,y,x,y-q);ctx.fill();continue;}
    const T=k==='snow'?5+r3*4:k==='spark'?1.1+r3*.9:k==='bubble'?3.5+r3*3:2.4+r3*2,raw=lt/T+r0;if(k==='spark'&&raw<r0+0)a=1;const ph=raw-Math.floor(raw);
    if(k==='spark'){const ang=r1*6.283,dist=Math.pow(ph,.6)*Math.min(bw,bh)/2*(.35+.65*r2);x=Math.cos(ang)*dist;y=Math.sin(ang)*dist+ph*ph*bh*.12;a=1-ph;ctx.globalAlpha=a0*a;ctx.fillStyle=i%3?l.color:'#ffffff';ctx.beginPath();ctx.arc(x,y,sz*(.3+.5*r3)*(1-ph*.5),0,7);ctx.fill();continue;}
    if(k==='bubble'){x=(r1-.5)*bw+Math.sin(ph*9+r2*6)*bw*.02;y=bh/2-ph*bh*1.05;a=Math.min(1,ph*6)*Math.min(1,(1-ph)*5);const q=sz*(.6+1.4*r3);ctx.globalAlpha=a0*a*.8;ctx.strokeStyle=l.color;ctx.lineWidth=Math.max(1,q*.14);ctx.beginPath();ctx.arc(x,y,q,0,7);ctx.stroke();ctx.globalAlpha=a0*a*.5;ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(x-q*.35,y-q*.35,q*.18,0,7);ctx.fill();continue;}
    x=(r1-.5)*bw+Math.sin(ph*7+r2*6)*bw*(k==='snow'?.04:.03);y=-bh/2+ph*bh*1.05;a=Math.min(1,(1-ph)*6);ctx.globalAlpha=a0*a*(k==='snow'?.9:1);
    if(k==='snow'){ctx.fillStyle=l.color;ctx.beginPath();ctx.arc(x,y,sz*(.25+.5*r3),0,7);ctx.fill();}else{ctx.save();ctx.translate(x,y);ctx.rotate(ph*(6+r3*10)+r2*6);ctx.scale(1,Math.cos(ph*14+r0*6));ctx.fillStyle=i%6===0?l.color:PCOL[i%5];ctx.fillRect(-sz*.5,-sz*.3,sz,sz*.6);ctx.restore();}}
  ctx.globalAlpha=a0;}
/* v429 預覽時大照片（200 萬像素以上）用先縮好的小圖畫，不用每一格都把整張原圖縮一次；匯出、截圖一律用原圖。w＝畫在畫布上的寬 */
const PVI=new WeakMap();
function pvImg(im,w){if(exporting||(window.aePreview&&aePreview.full)||!(im instanceof HTMLImageElement)||!im.complete)return im;const W=im.naturalWidth,H=im.naturalHeight;if(W*H<2e6||!(w>0)||W<w*2)return im;
  let L=PVI.get(im);if(!L)PVI.set(im,L=[]);let i=0,cur=im,cw=W,ch=H;while(cw/2>=w*1.2&&cw>128){cw=Math.max(1,cw>>1);ch=Math.max(1,ch>>1);if(!L[i]){const c=document.createElement('canvas');c.width=cw;c.height=ch;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cur,0,0,cw,ch);L[i]=c;}cur=L[i++];}return cur;}
function drawLayer(l,t0,ri){ri=ri||0;const t=t0-ri*(l.rdl||0);if(t0<l.in||t0>=l.out||t<l.in)return;const s=state(l,t);if(ri){s.x+=ri*l.rdx;s.y+=ri*l.rdy;s.rot+=ri*l.rrot;s.sc*=Math.pow(l.rsc/100,ri);if(s.A)aeAnc.fix(s);}if(s.op<=0||s.sc<=0)return;const W=C.w,H=C.h;ctx.save();ctx.globalAlpha=s.op;if(s.blur>.2)ctx.filter=`blur(${s.blur}px)`;ctx.translate(s.x/100*W,s.y/100*H);ctx.rotate(s.rot*Math.PI/180);ctx.scale(s.sc,s.sc);let bw=0,bh=0;
  if(l.type==='text'&&l.tp&&l.tp.k&&window.aeTpDraw){const r=aeTpDraw(l,s,t,W);bw=r.w;bh=r.h;}
  else if(l.type==='text'){const px=l.size/100*W,lines=String(l.text).split('\n'),total=lines.join('').length;let left=Math.ceil(total*s.chars-1e-6);ctx.font=`${l.italic?'italic ':''}${l.weight} ${px}px ${l.font||FONT}`;if('letterSpacing' in ctx){ctx.letterSpacing=(s.ls?s.ls/100*px:0)+'px';if(s.ls)ctx.translate(s.ls/100*px/2,0);/* 最後一個字後面也有字距，置中時往右補一半 */}ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';const lh=px*(l.lh||125)/100,al=l.al||'c',lw=lines.map(q=>ctx.measureText(q).width),mw=Math.max(l.bw>0?l.bw/100*W:0,...lw,0),ox=i=>al==='l'?(lw[i]-mw)/2:al==='r'?(mw-lw[i])/2:0;if(l.bw>0)bw=l.bw/100*W;
    lines.forEach((ln,i)=>{bw=Math.max(bw,ctx.measureText(ln).width);const full=ctx.measureText(ln).width,show=s.chars<1?ln.slice(0,Math.max(0,left)):ln;left-=ln.length;if(!show)return;const y=(i-(lines.length-1)/2)*lh;if(s.ta&&window.taDraw&&taDraw(l,s,ln,i,lines,full,y,px,W,total))return;if(s.seq<1){ctx.textAlign='left';let cx=-full/2+ox(i);const chs=[...ln],base=lines.slice(0,i).join('').length;chs.forEach((ch,j)=>{const cw=ctx.measureText(ch).width,q=clamp(s.seq*(total+4)-(base+j),0,4)/4;if(q>0){const e=ez('back',q),dy=(1-e)*px*.55;ctx.globalAlpha=s.op*Math.min(1,q*2.5);if(l.strokeW>0){ctx.lineWidth=l.strokeW/100*W*2;ctx.strokeStyle=l.stroke;ctx.strokeText(ch,cx,y+dy);}ctx.fillStyle=l.color;ctx.fillText(ch,cx,y+dy);}cx+=cw;});ctx.globalAlpha=s.op;return;}let x=ox(i);if(s.chars<1){ctx.textAlign='left';x=-full/2+ox(i);}else ctx.textAlign='center';
      if(l.strokeW>0){ctx.lineWidth=l.strokeW/100*W*2;ctx.strokeStyle=l.stroke;ctx.strokeText(show,x,y);}ctx.fillStyle=l.color;ctx.fillText(show,x,y);});bh=lines.length*lh;if('letterSpacing' in ctx)ctx.letterSpacing='0px';}
  else if(l.type==='shape'){bw=l.w/100*W;bh=l.kind==='line'?Math.max((l.sw||0)/1000*W,W/150)*3:l.h/100*H;shapeDraw(l,bw,bh,t,W);}
  else if(l.type==='particles'){bw=l.w/100*W;bh=l.h/100*H;drawParticles(l,t-l.in,bw,bh,W,s.op);}
  else if(l.img){bw=l.w/100*W;bh=bw*l.img.naturalHeight/l.img.naturalWidth;ctx.drawImage(pvImg(l.mono?monoImg(l.img,l.mono):l.img,bw*s.sc),-bw/2,-bh/2,bw,bh);}
  ctx.restore();if(!ri)l._bb=(l.type==='particles'&&C.sel!==l.id)?null:{x:s.x/100*W,y:s.y/100*H,w:bw*s.sc,h:bh*s.sc,rot:s.rot};}
function draw(){const W=C.w,H=C.h;if(C.bg2){const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,C.bg);g.addColorStop(1,C.bg2);ctx.fillStyle=g;}else ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
  C.layers.forEach(l=>{l._bb=null;const n=clamp(Math.round(l.rn)||1,1,40);for(let i=n-1;i>=0;i--)drawLayer(l,C.t,i);});
  const s=sel();if(s&&s._bb&&!C.playing&&!exporting){const b=s._bb;ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.rot*Math.PI/180);ctx.strokeStyle='#ffffffcc';ctx.setLineDash([12,8]);ctx.lineWidth=Math.max(2,W/400);ctx.strokeRect(-b.w/2-8,-b.h/2-8,b.w+16,b.h+16);ctx.restore();}}
/* 每格都在跑：字沒變就不動，有變只換文字節點（換 textContent 會讓整頁樣式重算） */
function setTxt(e,s){const n=e.firstChild;if(n&&n.nodeType===3&&!n.nextSibling){if(n.data!==s)n.data=s;}else e.textContent=s;}
function setLeft(e,v){if(e.style.left!==v)e.style.left=v;}
function loop(now){if(C.playing){C.t+=(now-lastNow)/1000;if(C.t>=C.dur){if(exporting){C.t=C.dur;C.playing=false;finishExport();}else C.t=0;}}lastNow=now;(window.aeLoopDraw||draw)(now);
  const tl=$('#tracks');setLeft($('#playhead'),(LBL+C.t*pps())+'px');setTxt($('#tc'),C.t.toFixed(2)+' / '+C.dur.toFixed(1)+' 秒');
  if(exporting){$('#expBar').firstElementChild.style.width=(C.t/C.dur*100)+'%';}rabyLoop(loop,()=>C.playing||exporting);}

/* ---------- 指令系統 ---------- */
const CMDS={};function reg(id,label,params,run){CMDS[id]={id,label,params,run};}
function cmdLayer(a){const v=a&&a.layer;if(v==null||v==='selected'){const l=sel();if(!l)throw new Error('沒有選取圖層');return l;}const l=C.layers.find(x=>x.id===+v)||C.layers.find(x=>x.name===v);if(!l)throw new Error('找不到圖層 '+v);return l;}
const num=(v,lo,hi,d)=>{v=+v;return isFinite(v)?clamp(v,lo,hi):d;};
const pick=(v,list,d)=>{if(list.some(x=>x[0]===v))return v;const m=list.find(x=>x[1]===v);return m?m[0]:d;};// 也接受中文名稱（打字、AI 常用中文）
function applyCommon(l,a){if(l.type==='text'){if(a.font!=null){const f=AE_FONTS.find(q=>q[0]===a.font||q[1]===a.font);if(!f)throw new Error('沒有這個字型，可用：'+AE_FONTS.map(q=>q[0]).join('、'));l.font=f[1];}if(a.italic!=null)l.italic=!!a.italic;if(a.ls!=null)setProp(l,'ls',num(a.ls,-50,300,0));}if(a.mono!=null&&l.type==='image')l.mono=a.mono?hexOk(a.mono,'#ffffff'):'';if(a.x!=null)setProp(l,'x',num(a.x,-100,200,50));if(a.y!=null)setProp(l,'y',num(a.y,-100,200,50));if(a.scale!=null)setProp(l,'scale',num(a.scale,0,800,100));if(a.rot!=null)setProp(l,'rot',num(a.rot,-3600,3600,0));if(a.opacity!=null)setProp(l,'op',num(a.opacity,0,100,100));
  if(a.start!=null)l.in=num(a.start,0,C.dur-.1,0);if(a.end!=null)l.out=num(a.end,l.in+.1,C.dur,C.dur);if(l.out<=l.in)l.out=Math.min(C.dur,l.in+.5);if(a.name)l.name=String(a.name).slice(0,30);
  if(a.text!=null)l.text=String(a.text).slice(0,200);if(a.size!=null)l.size=num(a.size,1,60,9);if(a.color)l.color=hexOk(a.color,l.color);if(a.weight!=null)l.weight=+a.weight>=800?'900':+a.weight===400?'400':'700';if(a.stroke)l.stroke=hexOk(a.stroke,l.stroke);if(a.strokeW!=null)l.strokeW=num(a.strokeW,0,3,0);
  if(a.kind)l.kind=a.kind==='ellipse'?'ellipse':'rect';if(a.fill)l.fill=hexOk(a.fill,l.fill);if(a.w!=null)l.w=num(a.w,.5,300,40);if(a.h!=null)l.h=num(a.h,.2,300,10);if(a.radius!=null)l.radius=num(a.radius,0,50,0);
  if(a.effect!=null)l.pk=pick(a.effect,PART_T,l.pk);if(a.count!=null)l.count=Math.round(num(a.count,1,400,60));if(a.dot!=null)l.psize=num(a.dot,.2,12,1.6);
  if(a.repeat!=null)l.rn=Math.round(num(a.repeat,1,40,1));if(a.repDx!=null)l.rdx=num(a.repDx,-100,100,6);if(a.repDy!=null)l.rdy=num(a.repDy,-100,100,0);if(a.repRot!=null)l.rrot=num(a.repRot,-360,360,0);if(a.repScale!=null)l.rsc=num(a.repScale,50,150,100);if(a.repDelay!=null)l.rdl=num(a.repDelay,0,2,.08);
  if(a.animIn!=null)l.anIn=pick(a.animIn,IN_T,l.anIn);if(a.animOut!=null)l.anOut=pick(a.animOut,OUT_T,l.anOut);if(a.loop!=null)l.loop=pick(a.loop,LOOP_T,l.loop);if(a.inDur!=null)l.inDur=num(a.inDur,0,5,.5);if(a.outDur!=null)l.outDur=num(a.outDur,0,5,.5);}
const LP='layer（圖層 id）, x, y（中心點，畫面百分比）, scale（100＝原大小）, rot（度）, opacity（0-100）, start, end（出現與消失的秒數）, animIn（'+IN_T.map(x=>x[0]).join('、')+'）, animOut（'+OUT_T.map(x=>x[0]).join('、')+'）, loop（'+LOOP_T.map(x=>x[0]).join('、')+'）, inDur, outDur（秒）';
reg('layer.addText','新增文字圖層','text（可用\\n換行）, size（字高佔畫面寬度百分比，標題 8-14）, color, weight（400、700、900）, stroke, strokeW，其餘同 layer.set',a=>{const l=newLayer('text',{});C.layers.push(l);applyCommon(l,a);C.sel=l.id;});
reg('layer.addShape','新增形狀圖層','kind（rect、ellipse）, fill, w（佔畫面寬度百分比）, h（佔畫面高度百分比）, radius，其餘同 layer.set',a=>{const l=newLayer('shape',{anIn:'fade'});C.layers.push(l);applyCommon(l,a);C.sel=l.id;});
reg('layer.addParticles','新增特效粒子圖層（紙花、雪、火花等會一直動的小東西）','effect（'+PART_T.map(x=>x[0]+'＝'+x[1]).join('、')+'）, count（數量 1-400）, color, dot（每顆大小，佔畫面寬度百分比）, w, h（粒子出現的範圍，佔畫面百分比，預設 100），其餘同 layer.set',a=>{const l=newLayer('particles',{w:100,h:100,anIn:'fade',color:a.effect==='snow'||a.effect==='bubble'?'#ffffff':'#ffd23f'});C.layers.push(l);applyCommon(l,a);C.sel=l.id;});
reg('layer.set','修改圖層的內容、位置、時間、進出場動畫',LP+'；文字另有 text, size, color, weight, font（黑體、明體、標楷體、Arial、Georgia…）, italic, ls（字距，字高的百分比，可做動畫）；形狀另有 fill, w, h, radius；粒子另有 effect, count, dot；圖片另有 w、mono（換成單色的色碼，空字串＝原色）；重複排列：repeat（個數 1-40，1＝不重複）, repDx, repDy（每個往右、往下錯開多少，畫面百分比）, repRot（每個多轉幾度）, repScale（每個的大小是前一個的百分之幾）, repDelay（每個晚幾秒開始動）',a=>applyCommon(cmdLayer(a),a));
reg('layer.delete','刪除圖層','layer',a=>{const l=cmdLayer(a);C.layers=C.layers.filter(x=>x!==l);if(C.sel===l.id)C.sel=null;});
reg('layer.duplicate','複製圖層（原地多一份）','layer',a=>{const l=cmdLayer(a),n=cpL(l);n.id=uid++;n.name=l.name+' 複本';if(n.pc)n.pc=aePcCopy(n.pc);C.layers.push(n);C.sel=n.id;});
reg('layer.split','在播放頭把圖層切成兩段','layer',a=>{const l=cmdLayer(a),t=R(C.t);if(!(t>l.in+.05&&t<l.out-.05))throw new Error('播放頭要在這個圖層的時間範圍裡面才能切');const n=cpL(l);n.id=uid++;n.name=l.name+' 後段';aeTrim(n,t);aeTrim(l,null,t);if(n.pc)n.pc=aePcCopy(n.pc);C.layers.push(n);C.sel=n.id;});
/* v639：[ ] 跟 After Effects 一樣是「整個圖層搬過去、長度不變」；Alt+[ ] 才是修剪 */
reg('layer.slide','把整個圖層搬到播放頭開始（或結束），長度不變','layer, side（in、out）',a=>{const l=cmdLayer(a),t=R(C.t),d=R(a.side==='out'?t-l.out:t-l.in);if(!d)return;if(l.in+d<0)throw new Error('這樣圖層會跑到 0 秒之前，播放頭往後放一點');l.in=R(l.in+d);l.out=R(l.out+d);for(const k in l.kf)l.kf[k]=l.kf[k].map(f=>({...f,t:R(f.t+d)}));});
reg('layer.edge','把圖層的開始或結束移到播放頭','layer, side（in、out）',a=>{const l=cmdLayer(a),t=R(C.t);if(a.side==='out'){if(t<=l.in+.05)throw new Error('播放頭要在圖層開始之後');aeTrim(l,null,t);}else{if(t>=l.out-.05)throw new Error('播放頭要在圖層結束之前');aeTrim(l,t);}});
reg('layer.order','調整圖層上下順序','layer, to（top、bottom、up、down）',a=>{const l=cmdLayer(a),i=C.layers.indexOf(l);C.layers.splice(i,1);const j=a.to==='top'?C.layers.length:a.to==='bottom'?0:a.to==='up'?Math.min(C.layers.length,i+1):Math.max(0,i-1);C.layers.splice(j,0,l);});
reg('key.set','在指定秒數設關鍵影格，讓數值隨時間變化','layer, prop（x、y、scale、rot、op；文字還有 ls 字距）, t（秒）, value, ease（'+EASE.map(x=>x[0]).join('、')+'）',a=>{const l=cmdLayer(a);if(!PROPS.some(p=>p[0]===a.prop)&&!(a.prop==='ls'&&l.type==='text'))throw new Error('prop 不正確');const t=R(num(a.t,0,C.dur,0)),arr=l.kf[a.prop]||(l.kf[a.prop]=[]),i=arr.findIndex(x=>Math.abs(x.t-t)<.5/C.fps),k={t,v:+a.value||0,e:pick(a.ease,EASE,'inout')};if(i>=0)arr[i]=k;else arr.push(k);arr.sort((p,q)=>p.t-q.t);});
reg('key.clear','清掉某個屬性的所有關鍵影格','layer, prop',a=>{const l=cmdLayer(a);if(l.kf[a.prop]){l[a.prop]=val(l,a.prop,C.t);delete l.kf[a.prop];}});
reg('comp.set','設定整支動畫','dur（總長度秒數 1-60）, bg（背景色）, bg2（漸層第二色，空字串表示不要漸層）, size（"9:16"、"16:9"、"1:1"、"4:5"）',a=>{if(a.dur!=null){const d=num(a.dur,1,60,6),old=C.dur;C.dur=d;C.layers.forEach(l=>{if(l.out>=old-.01||l.out>d)l.out=d;if(l.in>=d)l.in=Math.max(0,d-.5);});C.t=Math.min(C.t,d);}if(a.bg)C.bg=hexOk(a.bg,C.bg);if(a.bg2!=null)C.bg2=a.bg2===''?'':hexOk(a.bg2,C.bg2);
  if(a.size){const m={'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080],'4:5':[1080,1350]}[a.size];if(m){C.w=m[0];C.h=m[1];cv.width=C.w;cv.height=C.h;}}});
function runCmd(id,args){const c=CMDS[id];if(!c)throw new Error('沒有這個指令：'+id);return c.run(args&&typeof args==='object'?args:{});}
function runBatch(list){let ok=0;const fail=[];for(const it of(Array.isArray(list)?list:[]).slice(0,60)){try{runCmd(it.cmd,it.args);ok++;}catch(e){fail.push((it&&it.cmd)+'：'+e.message);}}if(ok){C.noWelcome=true;commit();}return{ok,fail};}
/* 剛加的圖層如果有進場動畫、播放頭又停在它開頭，畫面會是空的（新手以為沒加成功）：把播放頭移到進場做完那一刻 */
function showNew(){if(C.playing)return;const l=C.layers.find(x=>x.id===C.sel);if(!l)return;const e=Math.min(l.out,l.in+(l.anIn&&l.anIn!=='none'?l.inDur:0));if(C.t>=l.in-1e-6&&C.t<e)C.t=R(e);}
function act(id,args){try{const r=runCmd(id,args);if(r&&r.nocommit)return r.result;C.noWelcome=true;if(/^layer\.add/.test(id))showNew();commit();return r;}catch(e){toast(e.message);}}
function summary(){return{size:C.w+'x'+C.h,dur:C.dur,bg:C.bg,currentTime:R(C.t),selected:C.sel,layers:C.layers.map((l,i)=>Object.assign({id:l.id,order:i,name:l.name,type:l.type,x:R(l.x),y:R(l.y),scale:l.scale,start:l.in,end:l.out,animIn:l.anIn,animOut:l.anOut,loop:l.loop},l.type==='text'?{text:l.text,size:l.size,color:l.color}:l.type==='shape'?{kind:l.kind,fill:l.fill,w:l.w,h:l.h}:{},Object.keys(l.kf).length?{keyframes:l.kf}:{}))};}
const AI_RULE='輸出要執行的指令清單，只輸出 JSON 陣列，不要其他文字，格式：[{"cmd":"指令id","args":{...}}]。只能用下面列出的指令。座標 x、y 是中心點，單位是畫面寬高的百分比；顏色用 #RRGGBB；文字用繁體中文、簡短有力，每行的「字數 × size」不可超過 86。讓元素依序出現：用 start 錯開時間（例如每個差 0.3 到 0.6 秒），並善用 animIn、animOut、loop。圖層清單裡 order 越大越上層；背景色塊要先加。';
async function aiCommand(text,fresh){const cat=Object.values(CMDS).map(c=>`${c.id}：${c.label}。參數：${c.params}`).join('\n');
  const out=await callLLM((fresh?'你是動態圖像設計師，要從零做一支短動畫。先用 comp.set 設定長度和背景，再依序新增圖層。':'你在操作一個動態圖像軟體，依使用者的要求修改目前的動畫。layer 參數填圖層的 id。')+AI_RULE+'\n可用指令：\n'+cat,'目前狀態：\n'+JSON.stringify(summary())+'\n\n使用者要求：'+text,5000);
  const a=out.indexOf('['),b=out.lastIndexOf(']');if(a<0||b<=a)throw new Error('AI 沒有給出可以執行的動作');let list;try{list=JSON.parse(out.slice(a,b+1));}catch(e){throw new Error('AI 回傳的格式有誤，請再試一次');}
  if(fresh){C.layers=[];C.sel=null;}const r=runBatch(list);if(!r.ok)throw new Error(r.fail[0]||'AI 判斷這件事做不到');C.t=0;play();toast(`AI 完成 ${r.ok} 個動作`+(r.fail.length?`，${r.fail.length} 個沒成功`:'')+'。不滿意按復原');}
const TPL=[['慶祝紙花',[{cmd:'comp.set',args:{dur:5,bg:'#2a0f3d',bg2:'#7a1f5c'}},{cmd:'layer.addParticles',args:{effect:'confetti',count:90,dot:1.8}},{cmd:'layer.addText',args:{text:'恭喜達成',size:14,y:44,animIn:'seq',inDur:1.2,start:.2,loop:'pulse'}},{cmd:'layer.addShape',args:{kind:'ellipse',fill:'#ffd23f',w:3,h:1.7,x:32,y:56,repeat:8,repDx:5.2,repDelay:.08,animIn:'pop',start:1.2}},{cmd:'layer.addText',args:{text:'副標題放這裡',size:4.4,weight:400,color:'#ffe9f3',y:64,animIn:'fade',start:1.6}}]],['標題開場',[{cmd:'comp.set',args:{dur:5,bg:'#1a1030',bg2:'#3b1f6b'}},{cmd:'layer.addShape',args:{kind:'ellipse',fill:'#d291ff',w:70,h:40,x:80,y:18,opacity:25,animIn:'zoom',loop:'pulse'}},{cmd:'layer.addText',args:{text:'主標題放這裡',size:11,y:44,animIn:'up',start:.3}},{cmd:'layer.addShape',args:{fill:'#ffd23f',w:22,h:.6,y:52,animIn:'right',start:.7}},{cmd:'layer.addText',args:{text:'副標題或一句說明',size:4.2,weight:400,color:'#d9d2f0',y:57,animIn:'fade',start:1}}]],
 ['下方人名條',[{cmd:'comp.set',args:{dur:5,bg:'#20242c',bg2:''}},{cmd:'layer.addShape',args:{fill:'#ffffff',w:62,h:7,x:36,y:84,radius:1,animIn:'right',animOut:'left',start:.3,end:4.6}},{cmd:'layer.addShape',args:{fill:'#ff4d8d',w:2,h:7,x:6,y:84,animIn:'fade',start:.2,end:4.6}},{cmd:'layer.addText',args:{text:'王小美',size:4.6,color:'#16181d',x:24,y:82.6,animIn:'fade',start:.7,end:4.5}},{cmd:'layer.addText',args:{text:'品牌創辦人',size:2.6,weight:400,color:'#555b66',x:22,y:86,animIn:'fade',start:.9,end:4.5}}]],
 ['限時促銷',[{cmd:'comp.set',args:{dur:5,bg:'#ff4d8d',bg2:'#ff8a3d'}},{cmd:'layer.addText',args:{text:'限時',size:7,y:30,animIn:'down',start:.2}},{cmd:'layer.addText',args:{text:'5 折',size:26,color:'#fff36b',y:45,animIn:'pop',start:.6,loop:'pulse'}},{cmd:'layer.addShape',args:{fill:'#ffffff',w:56,h:6,y:64,radius:4,animIn:'up',start:1.2}},{cmd:'layer.addText',args:{text:'立即選購',size:4.4,color:'#ff4d8d',y:64,animIn:'up',start:1.3}},{cmd:'layer.addText',args:{text:'只到本週日',size:3.4,weight:400,y:72,animIn:'fade',start:1.8,loop:'blink'}}]],
 ['重點三條',[{cmd:'comp.set',args:{dur:7,bg:'#0f1720',bg2:'#1c3140'}},{cmd:'layer.addText',args:{text:'三個重點',size:9,y:22,animIn:'type',inDur:.8}},{cmd:'layer.addText',args:{text:'① 舒適不勒',size:6,y:40,animIn:'right',start:1.1}},{cmd:'layer.addText',args:{text:'② 透氣好穿',size:6,y:52,animIn:'right',start:2}},{cmd:'layer.addText',args:{text:'③ 限時優惠',size:6,color:'#ffd23f',y:64,animIn:'right',start:2.9,loop:'pulse'}}]],
 ['Logo 揭示',[{cmd:'comp.set',args:{dur:4,bg:'#ffffff',bg2:''}},{cmd:'layer.addShape',args:{kind:'ellipse',fill:'#16181d',w:34,h:19,y:44,animIn:'pop',inDur:.7}},{cmd:'layer.addText',args:{text:'R',size:16,y:44,animIn:'spin',start:.4,inDur:.7}},{cmd:'layer.addText',args:{text:'你的品牌名稱',size:5,color:'#16181d',y:60,animIn:'up',start:1}}]],
 ['結尾訂閱',[{cmd:'comp.set',args:{dur:5,bg:'#111318',bg2:''}},{cmd:'layer.addText',args:{text:'喜歡這支影片嗎？',size:6.5,y:38,animIn:'fade'}},{cmd:'layer.addShape',args:{fill:'#ff3b3b',w:46,h:6.5,y:52,radius:4,animIn:'pop',start:.7,loop:'pulse'}},{cmd:'layer.addText',args:{text:'按讚＋訂閱',size:4.6,y:52,animIn:'pop',start:.8,loop:'pulse'}},{cmd:'layer.addText',args:{text:'我們下次見',size:3.6,weight:400,color:'#9aa0ad',y:62,animIn:'up',start:1.6}}]]];

/* ---------- 時間軸 ---------- */
let LBL=230;/* 左邊名字欄的寬度：手機 124（v465），電腦 230 */const pps=()=>Math.max(20,($('#tracks').clientWidth-LBL-24)/C.dur);
function buildTL(){LBL=document.body.classList.contains('ph')?124:230;const T=$('#tracks');T.querySelectorAll('.trow,.rul').forEach(e=>e.remove());const p=pps(),rul=el('div','rul');rul.style.paddingLeft=LBL+'px';for(let s=0;s<=C.dur;s++){const m=el('span','',s+'s');m.style.left=(LBL+s*p)+'px';rul.append(m);}rul.onpointerdown=scrub;T.append(rul);
  for(let i=C.layers.length-1;i>=0;i--){const l=C.layers[i],row=el('div','trow'+(l.id===C.sel?' on':''));const nm=el('div','lbl',l.name);nm.title=l.name;nm.onclick=()=>{C.sel=l.id;refresh();};row.append(nm);
    const bar=el('div','bar '+l.type);bar.style.left=(LBL+l.in*p)+'px';bar.style.width=Math.max(6,(l.out-l.in)*p)+'px';const hl=el('i','hl'),hr=el('i','hr');bar.append(hl,hr);hl.onpointerdown=e=>barDrag(e,l,'l');hr.onpointerdown=e=>barDrag(e,l,'r');bar.onpointerdown=e=>barDrag(e,l,'m');row.append(bar);
    const seen=new Set();for(const k in l.kf)for(const kf of l.kf[k]){const key=kf.t.toFixed(3);if(seen.has(key))continue;seen.add(key);const d=el('b','kf');d.style.left=(LBL+kf.t*p)+'px';d.title=kf.t+' 秒的關鍵影格（拖曳改時間，點兩下刪除）';d.onpointerdown=e=>kfDrag(e,l,kf.t);d.ondblclick=e=>{e.stopPropagation();for(const kk in l.kf){l.kf[kk]=l.kf[kk].filter(x=>Math.abs(x.t-kf.t)>.001);if(!l.kf[kk].length)delete l.kf[kk];}commit();};row.append(d);}
    T.append(row);}}
function scrub(e){const r=$('#tracks').getBoundingClientRect(),set=ev=>{let t=clamp((ev.clientX-r.left-LBL)/pps(),0,C.dur);const kt=keyTimes(sel()).find(k=>Math.abs(k-t)*pps()<6);t=kt!=null?kt:Math.round(t*C.fps)/C.fps;C.t=clamp(t,0,C.dur);if(C.playing)pause();syncProps();};set(e);const up=()=>{removeEventListener('pointermove',set);removeEventListener('pointerup',up);};addEventListener('pointermove',set);addEventListener('pointerup',up);}
function barDrag(e,l,mode){e.stopPropagation();C.sel=l.id;const x0=e.clientX,o={in:l.in,out:l.out,kf:cpL(l).kf};let moved=false;const mv=ev=>{const dt=(ev.clientX-x0)/pps();if(!moved&&Math.abs(ev.clientX-x0)<3)return;moved=true;
    if(mode==='m'){const d=clamp(dt,-o.in,C.dur-o.out);l.in=R(o.in+d);l.out=R(o.out+d);for(const k in o.kf)l.kf[k]=o.kf[k].map(x=>({...x,t:R(clamp(x.t+d,0,C.dur))}));}else if(mode==='l')l.in=R(clamp(o.in+dt,0,o.out-.1));else l.out=R(clamp(o.out+dt,o.in+.1,C.dur));buildTL();};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(moved)commit();else refresh();};addEventListener('pointermove',mv);addEventListener('pointerup',up);}
function kfDrag(e,l,t0){e.stopPropagation();C.sel=l.id;C.t=t0;const x0=e.clientX;let moved=false,cur=t0;const mv=ev=>{if(!moved&&Math.abs(ev.clientX-x0)<3)return;moved=true;const nt=R(clamp(t0+(ev.clientX-x0)/pps(),0,C.dur));for(const k in l.kf){l.kf[k].forEach(x=>{if(Math.abs(x.t-cur)<.001)x.t=nt;});l.kf[k].sort((p,q)=>p.t-q.t);}cur=nt;C.t=nt;buildTL();};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(moved)commit();else refresh();};addEventListener('pointermove',mv);addEventListener('pointerup',up);}

/* ---------- 屬性面板 ---------- */
let upd=[];
function row(label,...e){const d=el('div','srow');d.append(el('label','',label),...e);return d;}
function uiNum(get,set,step){const i=el('input');i.type='number';i.step=step||1;i.oninput=()=>{const v=parseFloat(i.value);if(!isNaN(v))set(v);};i.onchange=()=>commit();upd.push(()=>{if(document.activeElement!==i){const v=get();i.value=(step||1)<1?R(v):Math.round(v*10)/10;}});return i;}
function uiRange(get,set,min,max,step){const i=el('input');i.type='range';i.min=min;i.max=max;i.step=step||1;i.oninput=()=>set(+i.value);i.onchange=()=>commit();upd.push(()=>{i.value=get();});return i;}
/* 字型下拉：目前這個字型不在清單裡（別台電腦做的檔、自己選的）也要看得到名字（v574） */
function fontOpts(cur,L){const o=L.map(([n,v])=>[v,n]);if(cur&&!L.some(f=>f[1]===cur)){const f=String(cur).split(',')[0].trim().replace(/^["']|["']$/g,'').replace(/^psf /,'');o.push([cur,f]);}return o;}
function uiSel(get,set,opts){const s=el('select');opts.forEach(([v,t])=>s.append(new Option(t,v)));s.onchange=()=>{set(s.value);commit();};upd.push(()=>{s.value=get();});return s;}
function uiColor(get,set){const i=el('input');i.type='color';i.oninput=()=>set(i.value);i.onchange=()=>commit();upd.push(()=>{i.value=get();});return i;}
function syncProps(){upd.forEach(f=>f());}
function buildProps(){const P=$('#props');P.textContent='';upd=[];const l=sel();
  if(!l){P.append(el('h4','','整支動畫'));P.append(row('長度',uiNum(()=>C.dur,v=>{runCmd('comp.set',{dur:v});},.5),el('span','hint','秒')));P.append(row('背景',uiColor(()=>C.bg,v=>C.bg=v),uiColor(()=>C.bg2||C.bg,v=>C.bg2=v),Object.assign(el('button','','不要漸層'),{onclick:()=>{C.bg2='';commit();}})));
    P.append(el('p','hint','點畫面上的文字或形狀就能修改。每個元素都有「進場、出場、循環」三種現成動畫可以選；想讓它在特定時間移動或變大，就按屬性旁邊的碼表。'));syncProps();return;}
  P.append(el('h4','',l.name));
  if(l.type==='text'){const ta=el('textarea');ta.id='pText';ta.value=l.text;ta.oninput=()=>{l.text=ta.value;};ta.onchange=()=>commit();P.append(ta);P.append(row('字級',uiRange(()=>l.size,v=>l.size=v,1,40,.2),uiSel(()=>l.weight,v=>l.weight=v,[['400','一般'],['700','粗'],['900','特粗']])));P.append(row('顏色',uiColor(()=>l.color,v=>l.color=v),el('span','hint','描邊'),uiColor(()=>l.stroke,v=>l.stroke=v),uiRange(()=>l.strokeW,v=>l.strokeW=v,0,2,.05)));P.append(row('字型',uiSel(()=>l.font||FONT,v=>l.font=v,fontOpts(l.font,AE_FONTS)),Object.assign(el('label','hint'),{innerHTML:'<input type=checkbox> 斜體'})));{const ck=P.lastChild.querySelector('input');ck.checked=!!l.italic;ck.onchange=()=>{l.italic=ck.checked;commit();};}}
  if(l.type==='shape'){P.append(row('形狀',uiSel(()=>l.kind,v=>l.kind=v,[['rect','矩形'],['ellipse','橢圓'],['poly','多邊形'],['star','星形'],['line','線']]),uiColor(()=>l.fill,v=>l.fill=v)));P.append(row('寬',uiRange(()=>l.w,v=>l.w=v,.5,150,.5)));P.append(row('高',uiRange(()=>l.h,v=>l.h=v,.2,150,.2)));if(l.kind==='rect')P.append(row('圓角',uiRange(()=>l.radius,v=>l.radius=v,0,30,.5)));}
  if(l.type==='image'){P.append(row('寬',uiRange(()=>l.w,v=>l.w=v,2,400,.5)));{const fb=el('div','btns');for(const[m,t,tt] of [['cover','填滿畫面','放大到蓋滿整個畫面（多的會被切掉）'],['contain','整張放進畫面','整張圖都看得到（旁邊可能留空）']]){const bt=el('button','',t);bt.title=tt;bt.onclick=()=>act('layer.fit',{layer:l.id,mode:m});fb.append(bt);}P.append(row('',fb));}const ck=el('input');ck.type='checkbox';ck.checked=!!l.mono;ck.title='把整張去背圖換成一個顏色，深色 Logo 放在深色背景時很好用';const cc=uiColor(()=>l.mono||'#ffffff',v=>{l.mono=v;queueMicrotask(()=>ck.checked=!!l.mono);});ck.onchange=()=>{l.mono=ck.checked?(l.mono||'#ffffff'):'';commit();};const lb=el('span','','換成單色');lb.style.cssText='font-size:12px;opacity:.8';P.append(row('顏色',ck,lb,cc));}
  if(l.type==='particles'){P.append(row('效果',uiSel(()=>l.pk,v=>l.pk=v,PART_T),uiColor(()=>l.color,v=>l.color=v)));P.append(row('數量',uiRange(()=>l.count,v=>l.count=v,5,300,1)));P.append(row('大小',uiRange(()=>l.psize,v=>l.psize=v,.3,8,.1)));P.append(row('範圍寬',uiRange(()=>l.w,v=>l.w=v,10,150,1)));P.append(row('範圍高',uiRange(()=>l.h,v=>l.h=v,10,150,1)));}
  P.append(el('h4','','現成動畫'));P.append(row('進場',uiSel(()=>l.anIn,v=>{l.anIn=v;C.t=l.in;play();},IN_T),uiNum(()=>l.inDur,v=>l.inDur=clamp(v,0,5),.1),el('span','hint','秒')));P.append(row('出場',uiSel(()=>l.anOut,v=>{l.anOut=v;C.t=Math.max(l.in,l.out-l.outDur-.6);play();},OUT_T),uiNum(()=>l.outDur,v=>l.outDur=clamp(v,0,5),.1),el('span','hint','秒')));P.append(row('循環',uiSel(()=>l.loop,v=>l.loop=v,LOOP_T)));
  if(l.type!=='particles'){P.append(el('h4','','重複排列（一個變一排）'));P.append(row('個數',uiSel(()=>String(l.rn||1),v=>l.rn=+v,[['1','不重複'],...[2,3,4,5,6,8,10,12,16,20].map(n=>[String(n),n+' 個'])])));
    if((l.rn||1)>1){P.append(row('往右錯開',uiRange(()=>l.rdx,v=>l.rdx=v,-40,40,.5)));P.append(row('往下錯開',uiRange(()=>l.rdy,v=>l.rdy=v,-40,40,.5)));P.append(row('每個多轉',uiRange(()=>l.rrot,v=>l.rrot=v,-90,90,1)));P.append(row('大小變化',uiRange(()=>l.rsc,v=>l.rsc=v,70,130,1)));P.append(row('依序出現',uiRange(()=>l.rdl,v=>l.rdl=v,0,.5,.01)));}}
  P.append(el('h4','','位置與變化（按碼表可隨時間變化）'));
  [...PROPS,...(l.type==='text'?[['ls','字距',-20,150]]:[])].forEach(([k,label,mn,mx])=>{if(l[k]==null)l[k]=0;const sw=el('button','sw','⏱');sw.title='開啟後，在不同時間改這個數值，就會自動產生動畫';sw.onclick=()=>{if(l.kf[k]&&l.kf[k].length){l[k]=val(l,k,C.t);delete l.kf[k];}else l.kf[k]=[{t:R(C.t),v:l[k],e:'inout'}];commit();};upd.push(()=>sw.classList.toggle('on',!!(l.kf[k]&&l.kf[k].length)));
    P.append(row(label,uiRange(()=>val(l,k,C.t),v=>setProp(l,k,v),mn,mx,k==='op'||k==='rot'||k==='scale'?1:.2),uiNum(()=>val(l,k,C.t),v=>setProp(l,k,clamp(v,mn*4,mx*4)),1),sw));});
  const ks=uiSel(()=>{for(const k in l.kf){const f=l.kf[k].find(x=>Math.abs(x.t-C.t)<.5/C.fps);if(f)return f.e||'inout';}return'inout';},v=>{for(const k in l.kf)l.kf[k].forEach(x=>{if(Math.abs(x.t-C.t)<.5/C.fps)x.e=v;});},EASE);P.append(row('變化方式',ks,el('span','hint','套用在目前時間的關鍵影格')));
  P.append(el('h4','','出現時間'));P.append(row('開始',uiNum(()=>l.in,v=>l.in=clamp(v,0,l.out-.1),.1),el('span','hint','到'),uiNum(()=>l.out,v=>l.out=clamp(v,l.in+.1,C.dur),.1),el('span','hint','秒')));
  const b=el('div','srow');[['複製',()=>{const n=cpL(l);n.id=uid++;n.name=l.name+' 複本';n.y+=6;C.layers.push(n);C.sel=n.id;commit();}],['上移',()=>act('layer.order',{to:'up'})],['下移',()=>act('layer.order',{to:'down'})],['刪除',()=>act('layer.delete',{})]].forEach(([t,f])=>b.append(Object.assign(el('button','',t),{onclick:f})));P.append(b);syncProps();}
function refresh(){$('#welcome').style.display=(!C.layers.length&&!C.noWelcome)?'grid':'none';buildTL();buildProps();const i=SIZES.findIndex(s=>s[1]===C.w&&s[2]===C.h);$('#sSize').value=i<0?'0':String(i);}
function play(){if(actxResume)actxResume();C.playing=true;rabyWake();lastNow=performance.now();$('#bPlay').textContent='暫停';}
function pause(){C.playing=false;$('#bPlay').textContent='播放';syncProps();}
let actxResume=null;

/* ---------- 匯出 ---------- */
function download(blob,name){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
const stamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return`${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`;};
const MIMES=[['video/mp4;codecs=avc1.640028','MP4（H.264，最通用）','mp4'],['video/mp4;codecs=avc1.42E01E','MP4（H.264 基本）','mp4'],['video/mp4','MP4（編碼由瀏覽器決定）','mp4'],['video/webm;codecs=vp9','WebM（VP9）','webm'],['video/webm','WebM','webm']];
async function fastExport(){const fps=C.fps||30,T=C.dur,bit=+$('#eBit').value;$('#dExp').close();pause();C.sel=null;refresh();
  const why=(await rabyFast.check(C.w,C.h,fps,bit,false)).why;if(why){const o=rabyFast.fallbackOption($('#eFmt'));if(!o)return toast('快速匯出用不了：'+why);$('#eFmt').value=o.value;toast('快速匯出用不了（'+why+'），改用一般錄影方式');return startExport();}
  const ex={cancel:false,fast:true};exporting=ex;$('#expMask').style.display='grid';const t0=performance.now();
  try{const blob=await rabyFast.encode({canvas:cv,w:C.w,h:C.h,fps,bitrate:bit,duration:T,audio:null,renderFrame:async(i,t)=>{C.t=t;draw();},cancelled:()=>ex.cancel,onProgress:f=>{$('#expBar').firstElementChild.style.width=(f*100)+'%';}});
    window.__aeLast={blob,name:'raby-ae-動畫.mp4'};download(blob,'raby-ae-'+stamp()+'.mp4');toast('匯出完成（用了 '+((performance.now()-t0)/1000).toFixed(1)+' 秒），檔案已下載。要疊到影片上，按左上角「送到」→ PR');}
  catch(e){if(e.message==='cancel')toast('已取消匯出');else toast('快速匯出失敗：'+e.message+'。可以改選其他格式再試');}
  finally{exporting=null;$('#expMask').style.display='none';C.t=0;}}
async function startExport(){if(!C.layers.length)return toast('畫面上還沒有東西');if($('#eFmt').value==='fast')return fastExport();const mime=$('#eFmt').value,ext=(MIMES.find(m=>m[0]===mime)||[])[2]||'webm';$('#dExp').close();pause();C.sel=null;refresh();
  aeFullFrame();const stream=cv.captureStream(30);let rec;try{rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:+$('#eBit').value});}catch(e){return toast('這個瀏覽器不支援這個格式，請換一個');}
  const chunks=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};exporting={rec,cancel:false};$('#expMask').style.display='grid';
  rec.onstop=()=>{const ex=exporting;exporting=null;$('#expMask').style.display='none';stream.getTracks().forEach(t=>t.stop());C.t=0;if(ex.cancel)return toast('已取消匯出');(ext==='webm'?rabyFast.fixWebm(new Blob(chunks,{type:mime.split(';')[0]}),C.dur*1000):Promise.resolve(new Blob(chunks,{type:mime.split(';')[0]}))).then(vb=>{window.__aeLast={blob:vb,name:'raby-ae-動畫.'+ext};download(vb,'raby-ae-'+stamp()+'.'+ext);toast('匯出完成，檔案已下載。要疊到影片上，按左上角「送到」→ PR');});};
  C.t=0;draw();await new Promise(r=>setTimeout(r,300));rec.start(500);play();}
function finishExport(){const ex=exporting;if(!ex||ex.done)return;ex.done=true;$('#bPlay').textContent='播放';setTimeout(()=>{try{ex.rec.stop();}catch(e){}},250);}

/* ---------- 介面 ---------- */
(function init(){
  document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  const ss=$('#sSize');SIZES.forEach(([n],i)=>ss.append(new Option(n,String(i))));ss.onchange=()=>act('comp.set',{size:['9:16','16:9','1:1','4:5'][+ss.value]});
  const ef=$('#eFmt');if(window.rabyFast&&typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined')ef.append(new Option('MP4（快速，H.264，建議）','fast'));MIMES.forEach(([m,n])=>{if(window.MediaRecorder&&MediaRecorder.isTypeSupported(m))ef.append(new Option(n,m));});
  $('#bText').onclick=()=>{act('layer.addText',{text:'輸入文字',start:R(Math.min(C.t,C.dur-1))});const ta=$('#pText');if(ta){ta.focus();ta.select();}};
  $('#bPart').onclick=()=>act('layer.addParticles',{effect:'confetti',start:R(Math.min(C.t,C.dur-1))});$('#bRect').onclick=()=>act('layer.addShape',{kind:'rect',start:R(Math.min(C.t,C.dur-1))});$('#bEll').onclick=()=>act('layer.addShape',{kind:'ellipse',w:30,h:17,start:R(Math.min(C.t,C.dur-1))});
  $('#bImg').onclick=()=>$('#fImg').click();$('#fImg').onchange=e=>{addImages([...e.target.files]);e.target.value='';};
  $('#bPlay').onclick=()=>C.playing?pause():play();$('#bStart').onclick=()=>{C.t=0;syncProps();};$('#bUndo').onclick=undo;$('#bRedo').onclick=redo;
  $('#bExport').onclick=()=>{if(!ef.options.length)return toast('這個瀏覽器不支援影片匯出，請改用 Chrome 或 Edge');$('#dExp').showModal();};$('#eOk').onclick=startExport;$('#expCancel').onclick=()=>{if(exporting){exporting.cancel=true;C.playing=false;finishExport();}};
  $('#bShot').onclick=()=>aeFullFrame().toBlob(b=>b&&download(b,'raby-ae-畫面-'+stamp()+'.png'),'image/png');
  $('#bTpl').onclick=()=>{$('#welcome').style.display='grid';};$('#wClose').onclick=$('#wBlank').onclick=()=>{C.noWelcome=true;refresh();};
  const g=$('#wTpl');TPL.forEach(([n,list])=>{const b=el('button','',n);b.onclick=()=>{C.layers=[];C.sel=null;runBatch(list);C.sel=null;C.t=0;refresh();play();toast('已套用範本。點畫面上的字就能改');};g.append(b);});
  const fresh=()=>{const v=$('#wPrompt').value.trim();if(!v)return toast('請先描述你要的動畫');aiRun($('#wGo'),()=>aiCommand(v,true));};$('#wGo').onclick=fresh;$('#wPrompt').addEventListener('keydown',e=>{if(e.key==='Enter')fresh();});
  const go=()=>{const v=$('#aiCmd').value.trim();if(!v)return toast('先打你想怎麼改');aiRun($('#aiCmdGo'),async()=>{await aiCommand(v,!C.layers.length);$('#aiCmd').value='';});};$('#aiCmdGo').onclick=go;$('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  $('#bAI').onclick=()=>openAI();
  cv.addEventListener('pointerdown',e=>{if(exporting)return;const r=cv.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*C.w,py=(e.clientY-r.top)/r.height*C.h;let hit=null;for(let i=C.layers.length-1;i>=0;i--){const b=C.layers[i]._bb;if(b&&Math.abs(px-b.x)<=b.w/2+12&&Math.abs(py-b.y)<=b.h/2+12){hit=C.layers[i];break;}}
    if(C.playing)pause();if(!hit){if(C.sel!=null){C.sel=null;refresh();}return;}if(C.sel!==hit.id){C.sel=hit.id;refresh();}cv.setPointerCapture(e.pointerId);const x0=e.clientX,y0=e.clientY,ox=val(hit,'x',C.t),oy=val(hit,'y',C.t);let moved=false;
    const alt=e.altKey;const mv=ev=>{let dx=ev.clientX-x0,dy=ev.clientY-y0;if(!moved&&Math.hypot(dx,dy)<3)return;if(!moved&&alt){const n=cpL(hit);n.id=uid++;n.name=hit.name+' 複本';C.layers.splice(C.layers.indexOf(hit),0,n);}moved=true;if(ev.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}if(window.aeLocal)[dx,dy]=aeLocal(hit,dx,dy);setProp(hit,'x',R(ox+dx/r.width*100));setProp(hit,'y',R(oy+dy/r.height*100));syncProps();},up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved)commit();};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);});
  cv.addEventListener('dblclick',()=>{const ta=$('#pText');if(ta){ta.focus();ta.select();}});
  addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files'))e.preventDefault();});addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();addImages([...e.dataTransfer.files]);}});
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'){if(e.key==='Escape')ae.blur();return;}if(document.querySelector('dialog[open]')||exporting)return;const k=rabyKey(e),mod=e.ctrlKey||e.metaKey;
    if(e.code==='Space'){e.preventDefault();C.playing?pause():play();}else if(mod&&k==='d'&&e.shiftKey){e.preventDefault();try{act('layer.split',{});}catch(er){toast(er.message);}}else if(mod&&k==='d'){e.preventDefault();try{act('layer.duplicate',{});}catch(er){toast(er.message);}}else if(!mod&&!e.altKey&&k==='q'){const b=$(window.__aeQ?'#bEll':'#bRect');window.__aeQ=!window.__aeQ;b.click();}else if(!mod&&(k==='['||k===']')){try{act(e.altKey?'layer.edge':'layer.slide',{side:k==='['?'in':'out'});}catch(er){toast(er.message);}}else if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();pause();C.t=clamp(C.t+(e.key==='PageUp'?-1:1)/C.fps,0,C.dur);syncProps();}else if(mod&&k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(mod&&k==='y'){e.preventDefault();redo();}
    else if((e.key==='Delete'||e.key==='Backspace')&&sel()){e.preventDefault();act('layer.delete',{});}else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();pause();C.t=clamp(C.t+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:1/C.fps),0,C.dur);syncProps();}else if(!mod&&!e.altKey&&(k==='j'||k==='k')){e.preventDefault();pause();const ks=keyTimes(sel()),t=k==='j'?[...ks].reverse().find(x=>x<C.t-1e-4):ks.find(x=>x>C.t+1e-4);if(t!=null){C.t=t;syncProps();}else toast(sel()?'前面／後面沒有關鍵影格了':'先選一個有動畫的圖層');}else if(e.key==='Home'){C.t=0;syncProps();}else if(e.key==='End'){pause();C.t=C.dur;syncProps();}else if(e.key==='Escape'){C.sel=null;refresh();}});
  window.RABY_BTNKEYS=[['#bText','T','t'],['#bRect','Q'],['#bEll','Q（再按一次）'],['#bImg','Ctrl+I','ctrl+i'],['#bExport','Ctrl+M','ctrl+m'],['#bShot','Ctrl+Alt+S','ctrl+alt+s'],['#bUndo','Ctrl+Z'],['#bRedo','Ctrl+Shift+Z'],['#bStart','Home'],['#bPlay','Space'],['#aiCmdGo','/']];
  window.RABY_KEYS=[['T','加文字（跟 After Effects 一樣）'],['Q','加矩形（再按一次換圓形）'],['Ctrl+I','匯入圖片'],['Ctrl+M','匯出影片'],['Ctrl+Alt+S','存目前這一格（截圖）'],['空白鍵','播放／暫停'],['Page Up／Page Down','前後一格'],['← →（沒選圖層）','前後一格（Shift 一秒）'],['Home／End','回到開頭／跳到結尾'],['J／K','跳到上一個／下一個關鍵影格（選取的圖層）'],['Ctrl+D','複製選取的圖層'],['Ctrl+Shift+D','在播放頭把圖層切成兩段'],['[ ]','整個圖層搬到播放頭開始／結束（長度不變，跟 After Effects 一樣）'],['Alt+[ ]','修剪：圖層從播放頭開始／到播放頭結束'],['P／S／R','把位置／大小／旋轉那一列亮出來'],['Delete','刪除選取的圖層'],['Ctrl+Z／Ctrl+Shift+Z','復原／重做'],['Esc','取消選取'],['/','跳到「叫 AI 改」輸入框（我們獨有）'],['不能一樣的','R／P／S 等屬性快捷鍵（我們沒有這種屬性面板）、Ctrl+T 被瀏覽器佔用'],['Alt＋拖曳畫面上的圖層','複製一份'],['Shift＋拖曳','只往水平或垂直移動']];
  new ResizeObserver(()=>buildTL()).observe($('#tracks'));
  cv.width=C.w;cv.height=C.h;commit();requestAnimationFrame(loop);
})();
async function addImages(files){let n=0;const ims=files.filter(f=>f.type.startsWith('image/'));const T0=R(Math.min(C.t,C.dur-1));
  // 一次選好幾張照片＝接著排成輪播：每張接在上一張後面（往前疊 0.5 秒讓淡入接得順），總長不夠就自動加長（最多 60 秒）
  let span=0;if(ims.length>1){span=Math.max(1.5,(C.dur-T0)/ims.length);const need=T0+span*ims.length;if(need>C.dur){const od=C.dur;C.dur=Math.min(60,Math.ceil(need*2)/2);C.layers.forEach(l=>{if(l.out>=od-.01)l.out=C.dur;});}span=Math.max(.5,(C.dur-T0)/ims.length);}
  let k=0;
  for(const f of files){if(!f.type.startsWith('image/'))continue;try{const url=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f);}),im=new Image();await new Promise((res,rej)=>{im.onload=res;im.onerror=rej;im.src=url;});try{await im.decode();}catch(e){}/* 先在背景解好，畫面才不會停 */
      const l=newLayer('image',{img:im,w:aePhotoW(im,f.type==='image/jpeg'),name:f.name.replace(/\.[^.]+$/,'').slice(0,20),in:span?R(T0+span*k):T0});if(span){l.out=C.dur;k++;}C.layers.push(l);C.sel=l.id;n++;}catch(e){toast('無法讀取：'+f.name);}}if(n){C.noWelcome=true;showNew();commit();if(span)toast(`已把 ${n} 張照片排成輪播：每張 ${R(span)} 秒，整支 ${C.dur} 秒。拖時間軸色條可以改每張出現的時間`);}}
window.RABY_EXPORT=async()=>{if(window.__aeLast){toast('送出的是剛剛匯出的動畫影片');return window.__aeLast;}if(!C.layers.length){toast('畫面上還沒有東西');return null;}toast('還沒匯出過影片，所以送出的是目前畫面的截圖');return{blob:await new Promise(r=>aeFullFrame().toBlob(r,'image/png')),name:'raby-ae-畫面.png'};};
window.RABY_IMPORT=f=>addImages([f]);
window.raby={run:act,batch:runBatch,commands:CMDS,summary};
window.__ae={C,play,pause,val,state,TPL,commit};

/* ---------- 自動存檔（存在這台電腦的瀏覽器裡） ---------- */
const auto=rabyAuto('ae',{save:()=>!aeRootLayers().length?null:{data:{w:C.w,h:C.h,dur:aeRootDur(),bg:C.bg,bg2:C.bg2,markers:C.markers||[],wa:C.wa||null,layers:aeRootLayers().map(aeSer)},files:[...new Set(aeAll(aeRootLayers()).filter(l=>l.vfile).map(l=>l.vfile))]},
  load:async s=>{const d=s.data,ls=[];if(typeof aePcReset==='function')aePcReset();for(const o of d.layers){const l=await aeLoadL(o,s.files||[]);if(l)ls.push(l);}
    pause();Object.assign(C,{w:d.w,h:d.h,dur:d.dur,bg:d.bg,bg2:d.bg2,sel:null,t:0,noWelcome:true});C.markers=d.markers||[];C.wa=d.wa||null;C.layers=ls;cv.width=C.w;cv.height=C.h;uid=Math.max(0,...aeAll(ls).map(l=>l.id))+1;hist=[];hi=-1;commit();}});
{const _c=commit;commit=function(){_c();auto.touch();};}
window.__ae.auto=auto;

/* v60 動態實測：關鍵影格時間（含進出場、時間軸點擊會靠過去）、文字字型／斜體／字距（字距可做動畫） */
function keyTimes(l){if(!l)return[];const s=new Set();for(const k in l.kf)for(const f of l.kf[k])s.add(+f.t.toFixed(3));if(l.anIn&&l.anIn!=='none'){s.add(+l.in.toFixed(3));s.add(+(l.in+l.inDur).toFixed(3));}if(l.anOut&&l.anOut!=='none'){s.add(+(l.out-l.outDur).toFixed(3));}return[...s].sort((a,b)=>a-b);}

// v62 圖片填滿畫面：w 是畫面寬的 %，高照圖片比例
function aeFitW(im,mode){const iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height;if(!iw||!ih)return 50;const need=100*C.h*iw/(C.w*ih);return Math.round((mode==='cover'?Math.max(100,need):Math.min(100,need))*10)/10;}
// 新放進來的大張照片（沒有透明、長邊 800 以上）預設填滿畫面；去背圖、Logo、小圖照舊 50%
function aePhotoW(im,jpg){try{const iw=im.naturalWidth,ih=im.naturalHeight;if(Math.max(iw,ih)<800)return 50;if(jpg)return aeFitW(im,'cover');/* JPG 沒有透明，不用看 */const c=document.createElement('canvas');c.width=c.height=16;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,16,16);const d=x.getImageData(0,0,16,16).data;for(let i=3;i<d.length;i+=4)if(d[i]<250)return 50;return aeFitW(im,'cover');}catch(e){return 50;}}
reg('layer.fit','讓圖片填滿畫面或整張放進畫面','layer, mode（cover＝填滿、contain＝整張放進）',a=>{const l=cmdLayer(a);if(l.type!=='image')throw new Error('只有圖片圖層可以');const m=a.mode==='contain'?'contain':'cover';setProp(l,'w',aeFitW(l.img,m));setProp(l,'x',50);setProp(l,'y',50);return{w:l.w};});
/* v76：父子圖層（跟著另一個圖層動）：l.par＝父圖層 id，l.parRef＝連起來那一刻父圖層的位置／大小／角度。
   之後父圖層移動、縮放、旋轉多少，子圖層就跟著多少（透明度不跟），連起來的時候畫面不會跳。 */
(function(){
  const _s=state;
  function world(l,t,seen){const s=_s(l,t);const p=l.par!=null&&C.layers.find(k=>k.id===l.par);if(!p||!l.parRef||seen.has(p.id))return s;seen.add(p.id);
    const P=world(p,t,seen),R=l.parRef,W=C.w,H=C.h,a=(P.rot-R.rot)*Math.PI/180,k=(P.sc||1e-6)/(R.sc||1e-6);
    const dx=(s.x-R.x)/100*W,dy=(s.y-R.y)/100*H,ca=Math.cos(a),sa=Math.sin(a);
    s.x=P.x+(dx*ca-dy*sa)*k/W*100;s.y=P.y+(dx*sa+dy*ca)*k/H*100;s.rot+=P.rot-R.rot;s.sc*=k;return s;}
  state=function(l,t){return world(l,t,new Set([l.id]));};
  /* 拖曳子圖層時，把滑鼠移動換成父圖層裡的方向（父圖層轉了、縮了也拖得順） */
  window.aeLocal=(l,dx,dy)=>{const p=l.par!=null&&C.layers.find(k=>k.id===l.par);if(!p||!l.parRef)return[dx,dy];const P=state(p,C.t),R=l.parRef,a=-(P.rot-R.rot)*Math.PI/180,k=(R.sc||1e-6)/(P.sc||1e-6),ca=Math.cos(a),sa=Math.sin(a);return[(dx*ca-dy*sa)*k,(dx*sa+dy*ca)*k];};
  const kids=id=>C.layers.filter(k=>k.par===id);
  const isAnc=(a,b)=>{let x=C.layers.find(k=>k.id===b),n=0;while(x&&x.par!=null&&n++<50){if(x.par===a)return true;x=C.layers.find(k=>k.id===x.par);}return false;};
  function link(l,p){if(!p){if(l.par!=null){/* 取消時把現在的樣子留下來 */const s=aeAnc.at(state(l,C.t)),r=_s(l,C.t);if(!Object.keys(l.kf).some(k=>['x','y','scale','rot'].includes(k)&&l.kf[k].length)){l.x+=s.x-r.x;l.y+=s.y-r.y;l.rot+=s.rot-r.rot;l.scale*=s.sc/(r.sc||1);}}l.par=null;l.parRef=null;return;}
    if(p.id===l.id)throw new Error('不能跟著自己');if(isAnc(l.id,p.id))throw new Error('「'+p.name+'」已經跟著「'+l.name+'」，不能反過來再跟');
    const ps=aeAnc.at(state(p,C.t));l.par=p.id;l.parRef={x:ps.x,y:ps.y,sc:ps.sc,rot:ps.rot};}
  reg('layer.parent','讓圖層跟著另一個圖層動（父子圖層）','layer（子）, to（父圖層 id 或名稱；null／空＝不跟了）',a=>{const l=cmdLayer(a);const v=a.to;const p=v==null||v===''?null:(C.layers.find(x=>x.id===+v)||C.layers.find(x=>x.name===v));if(v!=null&&v!==''&&!p)throw new Error('找不到圖層 '+v);link(l,p);return l.par;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l)return;const P=$('#props'),opts=[['','（不跟）'],...C.layers.filter(k=>k.id!==l.id&&!isAnc(l.id,k.id)).map(k=>[String(k.id),k.name])];
    const s=el('select');opts.forEach(([v,t])=>s.append(new Option(t,v)));s.value=l.par!=null?String(l.par):'';s.onchange=()=>{try{link(l,s.value?C.layers.find(k=>k.id===+s.value):null);commit();}catch(e){toast(e.message);s.value=l.par!=null?String(l.par):'';}};
    const h=el('p','hint',l.par!=null?'這個圖層會跟著「'+((C.layers.find(k=>k.id===l.par)||{}).name||'')+'」移動、縮放、旋轉（透明度不跟）。':kids(l.id).length?'有 '+kids(l.id).length+' 個圖層跟著這個圖層動。':'選一個圖層，這個圖層就會跟著它移動、縮放、旋轉，像把東西黏在上面。');
    const box=el('div');box.append(el('h4','','跟著別的圖層（父子）'),row('跟著',s),h);const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/進場|動畫/.test(x.textContent));if(at)P.insertBefore(box,at);else P.append(box);};
  /* 選到子圖層時畫一條虛線連到父圖層 */
  const _d=draw;draw=function(){_d.apply(this,arguments);const l=sel();if(!l||C.playing||exporting||l.par==null)return;const p=C.layers.find(k=>k.id===l.par);if(!p||!l._bb||!p._bb)return;
    ctx.save();ctx.strokeStyle='#ffd23f';ctx.lineWidth=Math.max(2,C.w/500);ctx.setLineDash([8,8]);ctx.beginPath();ctx.moveTo(l._bb.x,l._bb.y);ctx.lineTo(p._bb.x,p._bb.y);ctx.stroke();ctx.restore();};
  /* 刪掉父圖層時，子圖層留在原本看到的位置 */
  const _r=CMDS['layer.delete']&&CMDS['layer.delete'].run;if(_r)CMDS['layer.delete'].run=function(a){const l=cmdLayer(a);kids(l.id).forEach(k=>link(k,null));return _r.apply(this,arguments);};
})();
/* v80：動態模糊（像專業動畫軟體的 Motion Blur）：l.mb＝這個圖層動起來會有拖影。
   做法：快門 180°（半格），在這半格裡取 8 個時間點（匯出 16 個）畫在空白畫布上，用 lighter 各乘 1/N 疊起來＝真的平均，再疊回畫面。沒在動的時候不做（不浪費）。 */
(function(){
  let MBK=1;const tmp=document.createElement('canvas'),off=document.createElement('canvas');
  const _s=state;state=function(){const s=_s.apply(this,arguments);if(MBK!==1)s.op*=MBK;return s;};
  const moving=(l,t,dt)=>{const a=_s(l,t),b=_s(l,t-dt);return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)>.02||Math.abs(a.sc-b.sc)>.002||Math.abs(a.rot-b.rot)>.05||a.chars!==b.chars;};
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.mb||ri||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);const sh=(C.mbShutter||180)/360/C.fps;if(!moving(l,t0,sh))return _dl.apply(this,arguments);
    const W=cv.width,H=cv.height;for(const c of[tmp,off])if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
    const tx=tmp.getContext('2d'),ox=off.getContext('2d');tx.clearRect(0,0,W,H);tx.drawImage(cv,0,0);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.restore();
    const N=exporting?16:8;ctx.save();ctx.globalCompositeOperation='lighter';MBK=1/N;
    try{for(let i=N-1;i>=0;i--){const t=Math.max(l.in,t0-sh*i/(N-1));_dl.call(this,l,t,0);}}finally{MBK=1;ctx.restore();}
    ox.clearRect(0,0,W,H);ox.drawImage(cv,0,0);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.drawImage(tmp,0,0);ctx.drawImage(off,0,0);ctx.restore();};
  reg('layer.motionBlur','動態模糊：圖層移動、縮放、旋轉時有拖影（更像專業動畫）','layer, on（true/false）, shutter（快門角度 0-360，預設 180，越大拖影越長；整支動畫共用）',a=>{const l=cmdLayer(a);l.mb=a.on==null?!l.mb:!!a.on;if(a.shutter!=null)C.mbShutter=clamp(+a.shutter,0,720);return l.mb;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l)return;const P=$('#props');const cb=el('input');cb.type='checkbox';cb.checked=!!l.mb;cb.onchange=()=>{l.mb=cb.checked;commit();};
    const lb=el('label');lb.style.cssText='display:flex;gap:6px;align-items:center;width:auto';lb.append(cb,document.createTextNode('動態模糊（動起來會有拖影）'));
    const sh=el('select');[[90,'短'],[180,'一般'],[360,'長'],[540,'很長']].forEach(([v,t])=>sh.append(new Option(t,v)));sh.value=String(C.mbShutter||180);sh.onchange=()=>{C.mbShutter=+sh.value;commit();};sh.title='拖影長短（整支動畫共用）';
    const r=row('',lb,sh);const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/跟著別的圖層/.test(x.textContent))||h4s.find(x=>/進場|動畫/.test(x.textContent));if(at)at.parentNode.insertBefore(r,at);else P.append(r);};
})();

/* v85：軌道遮罩（像專業動畫軟體的 Track Matte）：l.matte＝用「正上方那一層」當遮罩，那一層自己不顯示。
   alpha＝只露出上一層有畫到的地方（字裡面放照片、形狀當窗口）、alphaInv＝反過來挖洞、luma／lumaInv＝用上一層的亮度。
   做法：先把目前畫面存起來，把這層和遮罩層各自畫在空白畫布上，用 destination-in／out 合成，再疊回去。 */
var MATTES=[['','不用'],['alpha','上一層的形狀（只露出裡面）'],['alphaInv','上一層的形狀反過來（挖洞）'],['luma','上一層的亮度（白＝露出）'],['lumaInv','上一層的亮度反過來（黑＝露出）']];
(function(){
  const keep=document.createElement('canvas'),A=document.createElement('canvas'),B=document.createElement('canvas');
  const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const clearCv=()=>{ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.filter='none';ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();};
  const drawAll=l=>{const n=clamp(Math.round(l.rn)||1,1,40);for(let i=n-1;i>=0;i--)drawLayer(l,C.t,i);};
  const snap=c=>{fit(c);const x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);x.drawImage(cv,0,0);return x;};
  function lumaToAlpha(x){const W=B.width,H=B.height,im=x.getImageData(0,0,W,H),d=im.data;for(let i=0;i<d.length;i+=4){const a=d[i+3]/255,Y=(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2])*a;d[i]=d[i+1]=d[i+2]=255;d[i+3]=Y;}x.putImageData(im,0,0);}
  function drawMatted(l,m){fit(keep);const kx=snap(keep);
    clearCv();drawAll(l);const ax=snap(A);clearCv();drawAll(m);const bx=snap(B);
    if(l.matte==='luma'||l.matte==='lumaInv')lumaToAlpha(bx);
    ax.globalCompositeOperation=(l.matte==='alpha'||l.matte==='luma')?'destination-in':'destination-out';ax.drawImage(B,0,0);ax.globalCompositeOperation='source-over';
    clearCv();ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(keep,0,0);ctx.drawImage(A,0,0);ctx.restore();}
  const _d=draw;draw=function(){if(!C.layers.some(l=>l.matte))return _d.apply(this,arguments);
    const W=C.w,H=C.h;if(C.bg2){const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,C.bg);g.addColorStop(1,C.bg2);ctx.fillStyle=g;}else ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
    const L=C.layers;for(let i=0;i<L.length;i++){const l=L[i];l._bb=null;const prev=L[i-1];if(prev&&prev.matte)continue;/* 這層是下面那層的遮罩：不直接畫 */
      const m=L[i+1];if(l.matte&&m){drawMatted(l,m);}else drawAll(l);}
    const s=sel();if(s&&s._bb&&!C.playing&&!exporting){const b=s._bb;ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.rot*Math.PI/180);ctx.strokeStyle='#ffffffcc';ctx.setLineDash([12,8]);ctx.lineWidth=Math.max(2,W/400);ctx.strokeRect(-b.w/2-8,-b.h/2-8,b.w+16,b.h+16);ctx.restore();}};
  reg('layer.matte','軌道遮罩：用正上方那一層當遮罩（例如字裡面放照片）','layer, mode（'+MATTES.map(x=>x[0]||'空白＝不用').join('、')+'）',a=>{const l=cmdLayer(a);const md=a.mode||'';if(!MATTES.some(x=>x[0]===md))throw new Error('沒有這種遮罩');
    const i=C.layers.indexOf(l);if(md&&!C.layers[i+1])throw new Error('這層上面沒有圖層可以當遮罩，先把要當遮罩的字或形狀放到它正上方');l.matte=md||undefined;if(!md)delete l.matte;commit();return md;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l)return;const P=$('#props'),i=C.layers.indexOf(l),up=C.layers[i+1],dn=C.layers[i-1];
    const h=el('h4');h.textContent='遮罩（用上面那層）';const s=el('select');MATTES.forEach(([v,t])=>s.append(new Option(t,v)));s.value=l.matte||'';s.disabled=!up&&!l.matte;
    s.onchange=()=>{try{runCmd('layer.matte',{layer:l.id,mode:s.value});}catch(e){toast(e.message);s.value=l.matte||'';}s.blur();buildProps();};
    const tip=el('div');tip.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0 6px';tip.textContent=l.matte&&up?'「'+up.name+'」現在當遮罩，自己不會顯示':up?'把要當窗口的字或形狀放在這層正上方，再選這裡':'上面沒有圖層';
    const box=el('div');box.append(h,row('',s),tip);if(dn&&dn.matte){const t2=el('div');t2.style.cssText='font-size:11px;color:#f5b301;margin:0 0 6px';t2.textContent='這層是「'+dn.name+'」的遮罩，畫面上不會直接出現';box.append(t2);}
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/跟著別的圖層/.test(x.textContent))||h4s.find(x=>/進場|動畫/.test(x.textContent));if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v87：步驟記錄（F9／「步驟」按鈕，shared/history.js）：用 rabyHist.diff 猜這一步做了什麼，完全沒改到東西就不記。 */
(function(){
  const KEYS=[[l=>JSON.stringify(l.cpin||null),'貼到四個角'],[l=>[l.ax||0,l.ay||0].join(),'中心點'],[l=>JSON.stringify(l.glt||null),'故障效果'],[l=>[!!l.hid,!!l.lock,!!l.solo,!!l.shy,l.lab||''].join(),'圖層開關'],[l=>JSON.stringify(l.pfx||null),'路徑變形'],[l=>JSON.stringify(l.scr||null),'亂碼解碼'],[l=>JSON.stringify(l.stk||null),'換字關鍵影格'],[l=>l.text,'改字'],[l=>JSON.stringify(l.keys||l.kf||null),'關鍵影格'],[l=>[l.x,l.y],'移動'],[l=>[l.scale,l.rot,l.w,l.h],'變形'],[l=>[l.in,l.out],'改時間'],[l=>[l.anIn,l.anOut,l.loop],'改動畫'],[l=>[l.color,l.color2,l.size,l.font,l.op],'改樣式'],[l=>[l.par,l.matte,l.mb],'改設定'],[l=>JSON.stringify(l,(k,v)=>k.startsWith('_')||v instanceof HTMLElement||v instanceof ImageBitmap?undefined:v),'修改']];
  function label(a,b){if(!a)return'開始';const t=window.rabyHist?rabyHist.diff(a.layers,b.layers,l=>l.id,l=>l.name||l.text||l.type,KEYS):'編輯';if(t)return t;
    if(a.w!==b.w||a.h!==b.h||a.dur!==b.dur||a.bg!==b.bg||a.bg2!==b.bg2)return'改畫面設定';if(JSON.stringify(a.markers||[])!==JSON.stringify(b.markers||[]))return'標記';if(JSON.stringify(a.wa||null)!==JSON.stringify(b.wa||null))return'工作區域';return null;}
  const _c=commit;commit=function(){const prev=hist[hi];_c.apply(this,arguments);const h=hist[hi];if(!h)return;let lab;try{lab=label(prev,h);}catch(e){lab='編輯';}
    if(lab===null&&prev&&h!==prev){hist.pop();hi=hist.length-1;}else h.label=lab||'編輯';window.rabyHist&&rabyHist.refresh();};
  const _r=restore;restore=function(){const v=_r.apply(this,arguments);window.rabyHist&&rabyHist.refresh();return v;};
  window.RABY_HIST={list:()=>{hist.forEach((h,i)=>{if(!h.label)h.label=i?'編輯':'開始';});return hist;},cur:()=>hi,go:i=>restore(i),max:80};
})();

/* v90：形狀的外框線和「描繪路徑」動畫（像專業動畫軟體的 Trim Paths）：l.sw（線粗，畫面寬的千分比）、l.sc（線色）、l.nofill（不填色）、
   l.ts／l.te（從幾 % 畫到幾 %，可以做關鍵影格）。新形狀種類 line（一條橫線，可旋轉）。畫法：用 setLineDash 只畫路徑的一段。 */
function shapePerim(l,bw,bh,r){if(l.kind==='line')return bw;if(l.kind==='ellipse'){const a=bw/2,b=bh/2,h=((a-b)/(a+b))**2;return Math.PI*(a+b)*(1+3*h/(10+Math.sqrt(4-3*h)));}return 2*(bw+bh)-(8-2*Math.PI)*r;}
function shapeDraw(l,bw,bh,t,W){const r=Math.min((l.radius||0)/100*W,bw/2,bh/2);ctx.beginPath();if(l.kind==='line'){ctx.moveTo(-bw/2,0);ctx.lineTo(bw/2,0);}else if(l.kind==='ellipse')ctx.ellipse(0,0,bw/2,bh/2,0,0,Math.PI*2);else ctx.roundRect(-bw/2,-bh/2,bw,bh,r);
  if(!l.nofill&&l.kind!=='line'){ctx.fillStyle=l.fill;ctx.fill();}
  const sw=(l.sw||0)/1000*W||(l.kind==='line'?W/150:0);if(sw>0){const ts=clamp(val(l,'ts',t)||0,0,100),te=clamp(val(l,'te',t)==null?100:val(l,'te',t),0,100);if(te-ts<=.05)return;
    ctx.save();ctx.strokeStyle=l.sc||l.fill||'#fff';ctx.lineWidth=sw;ctx.lineCap=l.cap||'round';ctx.lineJoin='round';if(ts>0||te<100){const P=shapePerim(l,bw,bh,r)+.01,on=P*(te-ts)/100;ctx.setLineDash([on,P*2]);ctx.lineDashOffset=-P*ts/100;}ctx.stroke();ctx.restore();}}
(function(){
  const okProp=(l,p)=>l&&l.type==='shape'&&(p==='ts'||p==='te');
  const K=CMDS['key.set'],run0=K.run;K.params=K.params.replace('文字還有 ls 字距','文字還有 ls 字距；形狀還有 ts、te 描繪路徑起點終點 %');
  K.run=a=>{const l=cmdLayer(a);if(!okProp(l,a.prop))return run0(a);const t=R(num(a.t,0,C.dur,0)),arr=l.kf[a.prop]||(l.kf[a.prop]=[]),i=arr.findIndex(x=>Math.abs(x.t-t)<.5/C.fps),k={t,v:clamp(+a.value||0,0,100),e:pick(a.ease,EASE,'inout')};if(i>=0)arr[i]=k;else arr.push(k);arr.sort((p,q)=>p.t-q.t);};
  reg('shape.stroke','形狀的外框線：粗細、顏色、要不要填色','layer, width（畫面寬的千分比，0＝不要線）, color, fill（true／false）, cap（round／butt）',a=>{const l=cmdLayer(a);if(l.type!=='shape')throw new Error('要選形狀圖層');if(a.width!=null)l.sw=clamp(+a.width,0,200);if(a.color)l.sc=String(a.color);if(a.fill!=null)l.nofill=!a.fill;if(a.cap)l.cap=a.cap==='butt'?'butt':'round';commit();return{sw:l.sw,sc:l.sc,fill:!l.nofill};});
  reg('shape.drawOn','描繪路徑動畫：線從頭畫到尾（像簽名、畫底線、畫圈圈）','layer, start（開始秒數，預設圖層開頭）, dur（秒，預設 1）, reverse（true＝從尾巴收回去）',a=>{const l=cmdLayer(a);if(l.type!=='shape')throw new Error('要選形狀圖層');if(!(l.sw>0)&&l.kind!=='line'){l.sw=12;l.nofill=true;l.sc=l.sc||l.fill;}
    const t0=R(num(a.start,0,C.dur,l.in)),d=num(a.dur,.1,30,1);delete l.ts;delete l.kf.ts;l.kf.te=[{t:t0,v:a.reverse?100:0,e:'inout'},{t:R(Math.min(C.dur,t0+d)),v:a.reverse?0:100,e:'inout'}];l.te=100;l.anIn='none';commit();return true;});
  const S0=CMDS['layer.addShape'],r0=S0.run;S0.params=S0.params.replace('kind（rect、ellipse）','kind（rect、ellipse、line 線）');S0.run=a=>{const v=r0(a);const l=sel();if(l&&a.kind==='line'){l.kind='line';l.h=1;l.sw=a.width!=null?+a.width:8;l.sc=a.color||l.fill;l.nofill=true;}return v;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type!=='shape')return;const P=$('#props');
    const box=el('div');box.append(el('h4','','外框線和描繪動畫'));
    const sw=el('input');sw.type='range';sw.min=0;sw.max=80;sw.value=l.sw||0;const sv=el('span','',String(l.sw||0));sw.oninput=()=>{l.sw=+sw.value;sv.textContent=sw.value;};sw.onchange=()=>{commit();sw.blur();};
    const sc=el('input');sc.type='color';sc.value=/^#[0-9a-f]{6}$/i.test(l.sc||'')?l.sc:(/^#[0-9a-f]{6}$/i.test(l.fill||'')?l.fill:'#ffffff');sc.oninput=()=>{l.sc=sc.value;};sc.onchange=()=>commit();
    const nf=el('input');nf.type='checkbox';nf.checked=!l.nofill;nf.onchange=()=>{l.nofill=!nf.checked;commit();};const nl=el('label');nl.style.cssText='display:flex;gap:6px;align-items:center;width:auto';nl.append(nf,document.createTextNode('填色'));
    box.append(row('線粗',sw,sv),row('線色',sc,nl));
    const b1=el('button','','線從頭畫出來');b1.title='做一個 1 秒的描繪動畫（從這層開始的時間）';b1.onclick=()=>{try{runCmd('shape.drawOn',{layer:l.id});buildProps();toast('已做好描繪動畫，按播放看看；時間軸上的關鍵影格可以拖');}catch(e){toast(e.message);}};
    const b2=el('button','','線收回去');b2.onclick=()=>{try{runCmd('shape.drawOn',{layer:l.id,start:Math.max(l.in,l.out-1),reverse:true});buildProps();toast('已做好收回動畫（最後 1 秒）');}catch(e){toast(e.message);}};
    const b3=el('button','','拿掉描繪動畫');b3.onclick=()=>{delete l.kf.te;delete l.kf.ts;l.te=100;l.ts=0;commit();buildProps();};
    const br=el('div','btns');br.append(b1,b2);if(l.kf.te||l.kf.ts)br.append(b3);box.append(br);
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/遮罩（用上面那層）/.test(x.textContent))||h4s.find(x=>/跟著別的圖層/.test(x.textContent));if(at)at.before(box);else P.append(box);};
})();
/* v99：抖動（像專業動畫軟體的 wiggle 表達式、剪輯外掛的 Camera Shake）：l.wg={pos（畫面寬的 %）,rot（度）,sc（%）,f（每秒幾次）,cam（true＝整個畫面一起晃，所有圖層用同一組亂數，並稍微放大不露邊）}。
   用固定亂數的平滑雜訊（值雜訊＋兩層），所以預覽和匯出每次一樣；有父圖層的子圖層不另外晃（跟著父圖層）。 */
(function(){
  const hash=(s,i)=>{const v=Math.sin(s*12.9898+i*78.233)*43758.5453;return v-Math.floor(v);};
  const vn=(s,t)=>{const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return(hash(s,i)*(1-u)+hash(s,i+1)*u)*2-1;};
  const nz=(s,t)=>(vn(s,t)+.5*vn(s+17.3,t*2.1))/1.5;
  const _s=state;state=function(l,t){const s=_s.apply(this,arguments);const w=l&&l.wg;if(!w||l.par)return s;const lt=(t-l.in)*(w.f||3),sd=w.cam?7:(l.id||1)*3.7;
    s.x+=nz(sd,lt)*(w.pos||0);s.y+=nz(sd+51,lt)*(w.pos||0)*C.w/C.h;s.rot+=nz(sd+101,lt)*(w.rot||0);s.sc*=1+nz(sd+151,lt)*(w.sc||0)/100;if(w.cam)s.sc*=1+2*(w.pos||0)/100;return s;};
  const PRE=[['','不抖'],['soft','輕輕晃（手持感）'],['shake','鏡頭震動'],['hard','強烈震動（爆炸、重拍）'],['float','慢慢漂']];
  const VAL={soft:{pos:.6,rot:.4,sc:0,f:1.2},shake:{pos:1.5,rot:1,sc:1,f:8},hard:{pos:3.5,rot:3,sc:3,f:14},float:{pos:2,rot:1.5,sc:0,f:.5}};
  function setWg(l,a){if(a.preset!=null&&a.preset!==''&&!VAL[a.preset])throw new Error('沒有這種抖動：'+a.preset);if(a.preset===''||a.off){delete l.wg;return null;}
    const w={...(l.wg||{pos:1.5,rot:1,sc:0,f:6}),...(a.preset?VAL[a.preset]:{})};for(const k of['pos','rot','sc','f'])if(a[k]!=null)w[k]=clamp(+a[k],0,k==='f'?30:k==='pos'?20:45);if(a.cam!=null)w.cam=!!a.cam;if(a.preset)w.p=a.preset;l.wg=w;return w;}
  reg('layer.wiggle','抖動（手持感、鏡頭震動、慢慢漂）','layer, preset（soft、shake、hard、float，空白＝不抖）, pos（位置 % 0-20）, rot（角度 0-45）, sc（大小 % 0-45）, f（每秒次數 0-30）',a=>{const l=cmdLayer(a);setWg(l,a);commit();});
  reg('comp.shake','整個畫面一起震動（所有圖層同步晃，自動放大一點不露邊）','preset（soft、shake、hard、float，空白＝停）, pos, rot, f',a=>{let n=0;C.layers.forEach(l=>{if(l.par)return;if(a.preset===''||a.off){if(l.wg&&l.wg.cam){delete l.wg;n++;}return;}setWg(l,{...a,cam:true});n++;});commit();return n;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l)return;const P=$('#props');const box=el('div');const h=el('h4');h.textContent='抖動';box.append(h);
    if(l.par){const t=el('div');t.style.cssText='font-size:11px;color:var(--mut,#999)';t.textContent='這層跟著父圖層動，要抖請設在父圖層';box.append(t);}
    else{const s=el('select');PRE.forEach(([v,t])=>s.append(new Option(t,v)));s.value=l.wg?(l.wg.p||'shake'):'';s.onchange=()=>{try{runCmd('layer.wiggle',{layer:l.id,preset:s.value});}catch(e){toast(e.message);}s.blur();buildProps();};box.append(row('這一層',s));
      if(l.wg){const mk=(k,t,mx,st)=>{const r=el('input');r.type='range';r.min=0;r.max=mx;r.step=st;r.value=l.wg[k]||0;r.oninput=()=>{l.wg={...l.wg,[k]:+r.value};draw&&draw();};r.onchange=()=>{commit();r.blur();};box.append(row(t,r));};
        mk('pos','位置',10,.1);mk('rot','角度',15,.1);mk('sc','大小',15,.1);mk('f','速度',20,.1);if(l.wg.cam){const t=el('div');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0';t.textContent='整個畫面一起震動中（所有圖層同步）';box.append(t);}}
      const b=el('button');b.textContent='整個畫面一起震動';b.title='所有圖層用同一組晃動，像鏡頭在晃（會稍微放大不露邊）';b.onclick=()=>{try{const n=runCmd('comp.shake',{preset:'shake'});toast('所有圖層一起震動（可在每層調強弱，選「不抖」停掉）');buildProps();}catch(e){toast(e.message);}};
      const b2=el('button');b2.textContent='停掉整個畫面震動';b2.onclick=()=>{runCmd('comp.shake',{preset:''});buildProps();};const bb=el('div');bb.className='btns';bb.style.cssText='display:flex;gap:4px;flex-wrap:wrap;margin:4px 0';bb.append(b);if(C.layers.some(x=>x.wg&&x.wg.cam))bb.append(b2);box.append(bb);}
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/遮罩（用上面那層）/.test(x.textContent));if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v111：逐字動畫（像專業動畫軟體的文字動畫器）：進場／出場選「逐字動畫」(ta)，設定在 `l.ta={u 單位 char/word/line, p 效果 fade/up/down/scale/rot/blur/track, o 順序 lr/rl/mid/rand, sp 錯開 0-100}`；
   循環動畫多了「逐字波浪」(wave)。`state` 包一層算 `s.ta={pin,pout,wave}`，drawLayer 文字每一行交給 `taDraw()` 一個字一個字畫（照單位算各自的進度）。 */
IN_T.push(['ta','逐字動畫（文字，可設定）']);OUT_T.push(['ta','逐字動畫（文字，可設定）']);LOOP_T.push(['wave','逐字波浪（文字）']);
const TA_DEF={u:'char',p:'up',o:'lr',sp:60};
const TA_P=[['fade','淡入'],['up','從下浮上來'],['down','從上落下'],['scale','彈出'],['rot','翻轉'],['blur','從模糊變清楚'],['track','從散開收攏']],TA_U=[['char','一個字一個字'],['word','一個詞一個詞'],['line','一行一行']],TA_O=[['lr','從前面開始'],['rl','從後面開始'],['mid','從中間往外'],['rand','隨機']];
(function(){const _s=state;state=function(l,t){const s=_s.apply(this,arguments);if(!l||l.type!=='text')return s;const pin=l.anIn==='ta'?(l.inDur>0?clamp((t-l.in)/l.inDur,0,1):1):1,pout=l.anOut==='ta'?(l.outDur>0?clamp((l.out-t)/l.outDur,0,1):1):1,wave=l.loop==='wave'?t-l.in:null;
  if(pin<1||pout<1||wave!=null)s.ta={pin,pout,wave};return s;};})();
function taUnits(l,lines){const ta={...TA_DEF,...(l.ta||{})},ids=[];let u=-1,prevSpace=true;lines.forEach((ln,li)=>{if(ta.u==='line')u++;[...ln].forEach(ch=>{if(ta.u==='char'){if(ch.trim())u++;ids.push(Math.max(0,u));return;}if(ta.u==='word'){const sp=!ch.trim(),cjk=/[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(ch);if(!sp&&(prevSpace||cjk))u++;prevSpace=sp||cjk;ids.push(Math.max(0,u));return;}ids.push(u);});prevSpace=true;});return{ids,U:u+1,ta};}
function taDraw(l,s,ln,li,lines,full,y,px,W,total){const key=lines.join('\n')+'|'+JSON.stringify(l.ta||{});if(l._taK!==key){l._taK=key;l._taU=taUnits(l,lines);}const{ids,U,ta}=l._taU,base=lines.slice(0,li).reduce((a,x)=>a+[...x].length,0),chs=[...ln],sp=clamp((ta.sp==null?60:ta.sp)/100,0,.95);
  const ord=u=>{if(U<=1)return 0;if(ta.o==='rl')return(U-1-u)/(U-1);if(ta.o==='mid')return Math.abs(u-(U-1)/2)/((U-1)/2);if(ta.o==='rand'){const v=Math.sin((u+1)*91.7+(l.id||1)*13.3)*43758.5;return v-Math.floor(v);}return u/(U-1);};
  const loc=(p,u)=>p>=1?1:clamp((p-ord(u)*sp)/(1-sp),0,1);ctx.textAlign='left';let cx=-full/2;const mid=(chs.length-1)/2;
  chs.forEach((ch,j)=>{const cw=ctx.measureText(ch).width,u=ids[base+j]||0;let q=Math.min(loc(s.ta.pin,u),loc(s.ta.pout,u));if(q>0){const e=ez('out',q),k=1-e;let dx=0,dy=0,sc=1,rot=0,a=1,bl=0;
      if(ta.p==='fade')a=q;else if(ta.p==='up'){dy=k*px*.6;a=Math.min(1,q*2);}else if(ta.p==='down'){dy=-k*px*.6;a=Math.min(1,q*2);}else if(ta.p==='scale'){sc=ez('back',q);a=Math.min(1,q*3);}else if(ta.p==='rot'){rot=k*Math.PI/2;a=Math.min(1,q*2);}else if(ta.p==='blur'){bl=k*px*.25;a=q;}else if(ta.p==='track'){dx=k*(j-mid)*px*.6;a=q;}
      if(s.ta.wave!=null)dy+=Math.sin(s.ta.wave*5-(base+j)*.55)*px*.12;
      ctx.save();ctx.globalAlpha=s.op*a;if(bl>.3)ctx.filter=`blur(${bl}px)`;ctx.translate(cx+cw/2+dx,y+dy);if(rot)ctx.rotate(rot);if(sc!==1)ctx.scale(Math.max(0,sc),Math.max(0,sc));
      if(l.strokeW>0){ctx.lineWidth=l.strokeW/100*W*2;ctx.strokeStyle=l.stroke;ctx.strokeText(ch,-cw/2,0);}ctx.fillStyle=l.color;ctx.fillText(ch,-cw/2,0);ctx.restore();}cx+=cw;});
  ctx.globalAlpha=s.op;return true;}
window.taDraw=taDraw;
reg('text.animate','逐字動畫：文字一個字（詞、行）一個字出現或消失','layer, in（true＝進場用逐字動畫）, out（true＝出場用）, unit（char 字／word 詞／line 行）, effect（fade、up、down、scale、rot、blur、track）, order（lr、rl、mid、rand）, spread（錯開程度 0-100）, dur（秒）, wave（true＝循環逐字波浪）',a=>{const l=cmdLayer(a);if(l.type!=='text')throw new Error('要選文字圖層');
  const ta={...TA_DEF,...(l.ta||{})};if(a.unit!=null){if(!TA_U.some(x=>x[0]===a.unit))throw new Error('unit 要是 char、word 或 line');ta.u=a.unit;}if(a.effect!=null){if(!TA_P.some(x=>x[0]===a.effect))throw new Error('沒有這種效果：'+a.effect);ta.p=a.effect;}if(a.order!=null){if(!TA_O.some(x=>x[0]===a.order))throw new Error('沒有這種順序');ta.o=a.order;}if(a.spread!=null)ta.sp=clamp(+a.spread,0,95);l.ta=ta;
  if(a.in!==false&&a.in!=null||a.in==null&&a.out==null)l.anIn='ta';if(a.out)l.anOut='ta';if(a.dur!=null){const d=clamp(+a.dur,.1,5);if(l.anIn==='ta')l.inDur=d;if(l.anOut==='ta')l.outDur=d;}else if(l.anIn==='ta'&&l.inDur<.8)l.inDur=1.2;if(a.wave!=null)l.loop=a.wave?'wave':'none';commit();});
(function(){const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type!=='text'||(l.anIn!=='ta'&&l.anOut!=='ta'))return;if(!l.ta){l.ta={...TA_DEF};if(l.anIn==='ta'&&l.inDur<.8)l.inDur=1.2;if(l.anOut==='ta'&&l.outDur<.8)l.outDur=1;setTimeout(()=>{commit();buildProps();},0);return;}const P=$('#props'),box=el('div');box.append(el('h4','','逐字動畫'));const ta={...TA_DEF,...(l.ta||{})};
  const mk=(list,k)=>{const s=el('select');list.forEach(([v,t])=>s.append(new Option(t,v)));s.value=ta[k];s.onchange=()=>{l.ta={...ta,[k]:s.value};s.blur();C.t=l.in;commit();play&&play();};return s;};
  box.append(row('單位',mk(TA_U,'u')),row('效果',mk(TA_P,'p')),row('順序',mk(TA_O,'o')));const r=el('input');r.type='range';r.min=0;r.max=95;r.value=ta.sp;r.oninput=()=>{l.ta={...ta,...(l.ta||{}),sp:+r.value};draw&&draw();};r.onchange=()=>{commit();};box.append(row('錯開',r));
  box.append(el('div','hint','錯開越大，字越一個接一個；0＝全部一起動。進場、出場的秒數在上面「現成動畫」改。'));const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>x.textContent==='現成動畫');if(at&&at.nextSibling){let n=at.nextSibling;while(n&&n.tagName!=='H4')n=n.nextSibling;P.insertBefore(box,n||null);}else P.append(box);};})();
/* v119 自訂速度曲線（像動態設計師用的曲線編輯器／Flow 外掛的做法）：關鍵影格的 e 可以是 'cb:x1,y1,x2,y2'（CSS cubic-bezier 一樣的四個數），
   x 是時間比例 0-1、y 是數值比例（可以超出 0-1＝衝過頭再回來）。ez() 包一層解三次貝茲。曲線編輯器拖兩個把手、選常用曲線、即時預覽小球。 */
const CB_PRE=rabyEase.PRE;function cbParse(e){return rabyEase.parse(e);}function cbEval(c,p){return rabyEase.bez(c,p);}
{const _ez=ez;ez=function(e,p){const c=cbParse(e);if(c)return cbEval(c,clamp(p,0,1));return/^(-|elastic$|bounce$)/.test(e||'')?rabyEase.at(e,p):_ez(e,p);};}
(function(){
  const kfsNow=l=>{const out=[];for(const k in l.kf)for(const x of l.kf[k])if(Math.abs(x.t-C.t)<.5/C.fps)out.push(x);return out;};
  function setEase(l,e,t){let n=0;for(const k in l.kf)l.kf[k].forEach(x=>{if(Math.abs(x.t-(t==null?C.t:t))<.5/C.fps){x.e=e;n++;}});return n;}
  function editor(l){const ks=kfsNow(l);if(!ks.length)return toast('播放頭要停在某個關鍵影格上（按 J／K 跳到關鍵影格）');const orig=ks.map(x=>x.e);
    rabyEase.edit({e:ks[0].e||'inout',live:e=>{ks.forEach(x=>x.e=e);draw();},done:e=>{ks.forEach((x,i)=>x.e=e||orig[i]);if(e){C._lbl='速度曲線';commit();}else draw();buildProps();}});}
  window.aeCurveEditor=editor;
  reg('key.curve','設定關鍵影格的速度曲線（像 cubic-bezier）','layer, t（秒，預設播放頭）, curve（[x1,y1,x2,y2]）或 preset（'+CB_PRE.map(p=>p[0]).join('、')+'）',a=>{const l=cmdLayer(a);let c=a.curve;if(a.preset){const p=CB_PRE.find(x=>x[0]===a.preset);if(!p)throw new Error('沒有這個曲線：'+a.preset);c=p[1];}
    if(!Array.isArray(c)||c.length!==4||!c.every(v=>isFinite(+v)))throw new Error('curve 要 4 個數字');const e='cb:'+c.map(v=>+(+v).toFixed(3)).join(',');const n=setEase(l,e,a.t!=null?+a.t:null);if(!n)throw new Error('那個時間沒有關鍵影格');return n;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l)return;const r=[...document.querySelectorAll('#props .srow')].find(x=>x.querySelector('label')&&x.querySelector('label').textContent==='變化方式');if(!r)return;
    const s=r.querySelector('select'),cur=kfsNow(l)[0];if(s&&cur&&cbParse(cur.e)){const o=new Option('自訂曲線',cur.e);s.append(o);s.value=cur.e;}
    const b=el('button','','曲線…');b.title='用曲線自己調快慢（慢進慢出、衝過頭再回來…）';b.onclick=()=>editor(l);const h=r.querySelector('.hint');if(h)h.before(b);else r.append(b);};
})();
/* v129 3D 翻轉（像 AE 的 3D 圖層，只做旋轉＋透視）：每個圖層多兩個可做關鍵影格的數值 rx（上下翻）、ry（左右翻），
   畫的時候先照常畫到畫面上（先把原本畫面存起來、清空），把這層那塊剪下來，再用 12×12 網格三角形貼回去：
   每個點繞圖層中心先轉 ry 再轉 rx，透視＝焦距 f／(f＋深度)（f＝畫面長邊 1.4 倍，接近一般鏡頭）。進場／出場多「3D 翻牌」。 */
(function(){
  PROPS.push(['rx','上下翻轉',-180,180],['ry','左右翻轉',-180,180]);
  IN_T.push(['flip','3D 翻牌進場']);OUT_T.push(['flip','3D 翻牌離開']);
  let K=null,Rg=null;
  function ang(l,t){let rx=+val(l,'rx',t)||0,ry=+val(l,'ry',t)||0;
    if(l.anIn==='flip'&&l.inDur>0&&t<l.in+l.inDur){const p=clamp((t-l.in)/l.inDur,0,1);ry+=(1-ez('out',p))*-90;}
    if(l.anOut==='flip'&&l.outDur>0&&t>l.out-l.outDur){const p=clamp((l.out-t)/l.outDur,0,1);ry+=(1-ez('out',p))*90;}return{rx,ry};}
  window.ae3dAng=ang;
  function proj(cx,cy,f,rx,ry){const a=ry*Math.PI/180,b=rx*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
    return(x,y)=>{const X=x-cx,Y=y-cy,X1=X*ca,Z1=X*sa,Y2=Y*cb+Z1*sb,Z2=-Y*sb+Z1*cb,k=f/(f+Z2);return{x:cx+X1*k,y:cy+Y2*k,ok:f+Z2>f*.08};};}
  function tri(c,src,a,b,d,ua,ub,ud){const den=(ub[0]-ua[0])*(ud[1]-ua[1])-(ud[0]-ua[0])*(ub[1]-ua[1]);if(!den)return;
    const m11=((b.x-a.x)*(ud[1]-ua[1])-(d.x-a.x)*(ub[1]-ua[1]))/den,m12=((d.x-a.x)*(ub[0]-ua[0])-(b.x-a.x)*(ud[0]-ua[0]))/den,m21=((b.y-a.y)*(ud[1]-ua[1])-(d.y-a.y)*(ub[1]-ua[1]))/den,m22=((d.y-a.y)*(ub[0]-ua[0])-(b.y-a.y)*(ud[0]-ua[0]))/den;
    c.save();c.beginPath();const cx=(a.x+b.x+d.x)/3,cy=(a.y+b.y+d.y)/3,ex=p=>{const dl=Math.hypot(p.x-cx,p.y-cy)||1;return[p.x+(p.x-cx)/dl*.7,p.y+(p.y-cy)/dl*.7];};
    c.moveTo(...ex(a));c.lineTo(...ex(b));c.lineTo(...ex(d));c.closePath();c.clip();c.setTransform(m11,m21,m12,m22,a.x-m11*ua[0]-m12*ua[1],a.y-m21*ua[0]-m22*ua[1]);const sx=Math.max(0,Math.floor(Math.min(ua[0],ub[0],ud[0])-2)),sy=Math.max(0,Math.floor(Math.min(ua[1],ub[1],ud[1])-2)),sw=Math.min(src.width,Math.ceil(Math.max(ua[0],ub[0],ud[0])+2))-sx,sh=Math.min(src.height,Math.ceil(Math.max(ua[1],ub[1],ud[1])+2))-sy;if(sw>0&&sh>0)c.drawImage(src,sx,sy,sw,sh,sx,sy,sw,sh);c.restore();}
  const _d3=drawLayer;drawLayer=function(l,t0,ri){if(!l||t0<l.in||t0>=l.out)return _d3.apply(this,arguments);const t=t0-(ri||0)*(l.rdl||0),A=ang(l,t);
    if(Math.abs(A.rx)<.05&&Math.abs(A.ry)<.05)return _d3.apply(this,arguments);
    const W=cv.width,H=cv.height;if(!K||K.width!==W||K.height!==H){K=document.createElement('canvas');K.width=W;K.height=H;}const kx=K.getContext('2d');kx.clearRect(0,0,W,H);kx.drawImage(cv,0,0);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.restore();const r=_d3.apply(this,arguments);
    const s=state(l,t);let cx=s.x/100*C.w,cy=s.y/100*C.h;if(ri){cx+=ri*(l.rdx||0)/100*C.w;cy+=ri*(l.rdy||0)/100*C.h;}const sx=W/C.w,sy=H/C.h;let qx=cx,qy=cy;if(s.A){if(ri){s.rot+=ri*(l.rrot||0);s.sc*=Math.pow((l.rsc||100)/100,ri);s.px+=ri*(l.rdx||0);s.py+=ri*(l.rdy||0);qx=s.px/100*C.w;qy=s.py/100*C.h;s.x=s.px;s.y=s.py;aeAnc.fix(s,true);cx=s.x/100*C.w;cy=s.y/100*C.h;}else{qx=s.px/100*C.w;qy=s.py/100*C.h;}}cx*=sx;cy*=sy;qx*=sx;qy*=sy;
    let x0=0,y0=0,x1=W,y1=H;const bb=l._bb;if(!ri&&bb&&bb.w>0){const ca=Math.abs(Math.cos(bb.rot*Math.PI/180)),sa=Math.abs(Math.sin(bb.rot*Math.PI/180)),hw=(bb.w*ca+bb.h*sa)/2*sx,hh=(bb.w*sa+bb.h*ca)/2*sy,m=.05*Math.max(W,H)+(s.blur||0)*2;
      x0=Math.max(0,Math.floor(cx-hw-m));y0=Math.max(0,Math.floor(cy-hh-m));x1=Math.min(W,Math.ceil(cx+hw+m));y1=Math.min(H,Math.ceil(cy+hh+m));}
    const rw=Math.max(1,x1-x0),rh=Math.max(1,y1-y0);if(!Rg)Rg=document.createElement('canvas');if(Rg.width<rw||Rg.height<rh){Rg.width=Math.max(Rg.width,rw);Rg.height=Math.max(Rg.height,rh);}
    const rg=Rg.getContext('2d');rg.clearRect(0,0,Rg.width,Rg.height);rg.drawImage(cv,x0,y0,rw,rh,0,0,rw,rh);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='copy';ctx.drawImage(K,0,0);ctx.restore();
    const f=1.4*Math.max(W,H),P=proj(qx,qy,f,A.rx,A.ry),N=exporting?12:8,pts=[];for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const u=i/N*rw,v=j/N*rh;pts.push({...P(x0+u,y0+v),u,v});}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=pts[j*(N+1)+i],b=pts[j*(N+1)+i+1],c2=pts[(j+1)*(N+1)+i+1],d=pts[(j+1)*(N+1)+i];if(!(a.ok&&b.ok&&c2.ok&&d.ok))continue;
      tri(ctx,Rg,a,b,c2,[a.u,a.v],[b.u,b.v],[c2.u,c2.v]);tri(ctx,Rg,a,c2,d,[a.u,a.v],[c2.u,c2.v],[d.u,d.v]);}ctx.restore();return r;};
  reg('layer.rotate3d','3D 翻轉圖層（上下翻 rx、左右翻 ry，度）；可配合 key.set 的 prop rx／ry 做動畫','layer, rx, ry',a=>{const l=cmdLayer(a);if(a.rx!=null)setProp(l,'rx',+a.rx);if(a.ry!=null)setProp(l,'ry',+a.ry);return{rx:l.rx,ry:l.ry};});
  const K0=CMDS['key.set'];if(K0)K0.params=K0.params.replace('rot、op','rot、op、rx、ry（3D 翻轉）');
})();

/* v133 鏡頭（2.5D）：學專業動態軟體「攝影機＋圖層前後距離」的做法，但不是真的 3D。
   每個圖層多一個「前後距離」z（0＝跟畫面同一層，正的＝比較遠、看起來比較小、鏡頭移動時動得比較少；負的＝比較近）。
   鏡頭是一個不畫出來的圖層（type 'camera'）：它的左右／上下位置＝鏡頭對準哪裡，大小＝推近拉遠，旋轉＝鏡頭轉動，都能按碼表做關鍵影格。
   有鏡頭時：畫面上的位置＝(圖層位置−鏡頭位置)×遠近比例×推近，所以平移鏡頭會有前後景移動速度不同的視差；
   景深：鏡頭的 ap（光圈 0-100）和 fz（對焦距離），離對焦距離越遠越模糊。畫的順序照前後距離（遠的先畫）。 */
(function(){
  PROPS.push(['z','前後距離',-90,400]);
  const P0=100;
  const camOf=t=>{for(let i=C.layers.length-1;i>=0;i--){const k=C.layers[i];if(k.type==='camera'&&t>=k.in&&t<k.out)return k;}return null;};
  const _s=state;
  state=function(l,t){const s=_s(l,t);if(l.type==='camera')return s;const cam=camOf(t);if(!cam)return s;
    const c=_s(cam,t),z=val(l,'z',t)||0;if(z<=-P0*.95){s.op=0;return s;}
    const f=P0/(P0+z),zm=c.sc||1e-6,W=C.w,H=C.h,a=-(c.rot||0)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
    const dx=(s.x-c.x)/100*W*f*zm,dy=(s.y-c.y)/100*H*f*zm;
    s.x=50+(dx*ca-dy*sa)/W*100;s.y=50+(dx*sa+dy*ca)/H*100;s.sc*=f*zm;s.rot-=c.rot||0;
    const ap=+cam.ap||0;if(ap>0){const b=ap/100*Math.abs(z-(+cam.fz||0))*.12*W/1000;if(b>.3)s.blur=Math.max(s.blur||0,b);}
    return s;};
  window.aeCamState=state;
  const _dl=drawLayer;drawLayer=function(l){if(l.type==='camera'){l._bb=null;return;}return _dl.apply(this,arguments);};
  /* 有鏡頭時照前後距離排畫的順序（遠的先畫），只有大家距離不一樣時才排 */
  const _d=draw;draw=function(){const cam=camOf(C.t);if(!cam)return _d.apply(this,arguments);
    const zs=C.layers.map(l=>l.type==='camera'?0:val(l,'z',C.t)||0);if(zs.every(v=>v===zs[0]))return _d.apply(this,arguments);
    const keep=C.layers;const ord=keep.map((l,i)=>[l,zs[i],i]).sort((p,q)=>q[1]-p[1]||p[2]-q[2]).map(x=>x[0]);
    C.layers=ord;try{return _d.apply(this,arguments);}finally{C.layers=keep;}};
  /* 指令 */
  function addCam(a){a=a||{};let cam=C.layers.find(k=>k.type==='camera');
    if(!cam){cam=newLayer('camera',{name:'鏡頭',anIn:'none',anOut:'none',inDur:0,outDur:0,in:0,out:C.dur,x:50,y:50,scale:100,rot:0,op:100,ap:0,fz:0});C.layers.push(cam);}
    if(a.aperture!=null)cam.ap=clamp(+a.aperture,0,100);if(a.focus!=null)cam.fz=clamp(+a.focus,-90,400);C.sel=cam.id;return cam;}
  const MOVES={push:['慢慢推近',{scale:[100,128]}],pull:['慢慢拉遠',{scale:[128,100]}],panR:['往右移',{x:[40,60]}],panL:['往左移',{x:[60,40]}],rise:['往上升',{y:[58,42]}],fall:['往下降',{y:[42,58]}],
    orbit:['斜斜繞過去',{x:[42,58],rot:[-3,3],scale:[108,116]}],dolly:['推近＋往右（電影感）',{x:[45,55],scale:[100,122]}]};
  function camMove(name,o){const cam=addCam();const m=MOVES[name];if(!m)throw new Error('沒有這個鏡頭運動，可用：'+Object.keys(MOVES).join('、'));
    const t0=o&&o.start!=null?+o.start:cam.in,t1=o&&o.end!=null?+o.end:Math.min(cam.out,C.dur)-1/C.fps;
    for(const k of ['x','y','scale','rot'])delete cam.kf[k];
    for(const [k,[a,b]] of Object.entries(m[1]))cam.kf[k]=[{t:R(t0),v:a,e:'inout'},{t:R(t1),v:b,e:'inout'}];
    for(const k of ['x','y','scale','rot'])if(!cam.kf[k]){cam[k]=k==='scale'?100:k==='rot'?0:50;}
    return m[0];}
  function autoDepth(){const ls=C.layers.filter(l=>l.type!=='camera');if(ls.length<2)throw new Error('至少要 2 個圖層才排得出前後');
    const cam=addCam(),c=state(cam,C.t);
    /* 推遠的圖層同時放大、位置往外推，讓「現在這一格」看起來跟原本一樣（跟專業軟體的「縮放補償」一樣），之後鏡頭一動才有視差 */
    ls.forEach((l,i)=>{const z0=val(l,'z',C.t)||0,z=Math.round(200*(1-i/(ls.length-1))/10)*10;delete l.kf.z;l.z=z;const r=(P0+z)/(P0+z0);
      if(!(l.kf.scale&&l.kf.scale.length))l.scale=Math.round(l.scale*r*10)/10;if(!(l.kf.x&&l.kf.x.length))l.x=R(c.x+(l.x-c.x)*r);if(!(l.kf.y&&l.kf.y.length))l.y=R(c.y+(l.y-c.y)*r);});
    return ls.map(l=>[l.name,l.z]);}
  reg('camera.add','加一個鏡頭（2.5D）：之後每個圖層的「前後距離」會有遠近和視差，鏡頭可以推近、平移','aperture（景深模糊 0-100）, focus（對焦距離，跟圖層的前後距離同單位）',a=>{addCam(a);});
  reg('camera.move','幫鏡頭做現成的運動（從鏡頭開始到結束）','preset（'+Object.entries(MOVES).map(([k,v])=>k+' '+v[0]).join('、')+'）, start, end（秒）',a=>{camMove(a.preset||'push',a);});
  reg('camera.autoDepth','自動排前後距離：最下面的圖層最遠（200），最上面的最近（0），再加鏡頭；會同時放大推遠的圖層，讓現在這一格看起來不變','無',()=>autoDepth());
  /* 介面：上方「＋鏡頭」、鏡頭圖層的屬性面板 */
  const ref=document.getElementById('bPart');if(ref){const b=el('button','','＋鏡頭');b.id='bCam';b.title='加一個鏡頭：圖層有前後遠近，鏡頭推近、平移時前景背景動得不一樣（視差）';b.onclick=()=>{act('camera.add',{});toast('已加鏡頭。選每個圖層調「前後距離」（遠的看起來小、動得慢），或在鏡頭屬性按「自動排前後」');};ref.after(b);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l)return;const P=$('#props');
    if(l.type==='camera'){const box=el('div');box.append(el('h4','','鏡頭'));
      box.append(el('p','hint','左右／上下位置＝鏡頭對準哪裡，大小＝推近（大於 100）或拉遠，旋轉＝鏡頭轉。每個圖層的「前後距離」決定遠近：0 跟畫面同一層，越大越遠。不是真的 3D：沒有透視變形、圖層不會互相穿插。'));
      const mv=el('select');mv.append(new Option('選一個鏡頭運動…',''));Object.entries(MOVES).forEach(([k,v])=>mv.append(new Option(v[0],k)));mv.onchange=()=>{if(!mv.value)return;try{const n=camMove(mv.value);commit();toast('鏡頭：'+n+'（整段）');}catch(e){toast(e.message);}};
      box.append(row('鏡頭運動',mv));
      const ad=el('button','','自動排前後');ad.title='最下面的圖層最遠、最上面的最近，鏡頭一動就有視差';ad.onclick=()=>{try{autoDepth();commit();toast('已排好前後距離：背景最遠、最上面的圖層最近');}catch(e){toast(e.message);}};box.append(row('',ad));
      box.append(row('景深模糊',uiRange(()=>l.ap||0,v=>{l.ap=v;},0,100)));box.append(row('對焦距離',uiRange(()=>l.fz||0,v=>{l.fz=v;},-90,400,5)));
      box.append(el('p','hint','景深：跟「對焦距離」一樣遠的圖層最清楚，越遠越近都越模糊。'));
      P.prepend(box);
      /* 鏡頭用不到的段落拿掉（動態模糊、抖動、遮罩、父子、現成動畫、逐字…），只留位置／大小／旋轉的碼表 */
      const kill=/動態模糊|^鏡頭$|抖動|遮罩|跟著別的圖層|現成動畫|逐字|外框線|重複|顏色|文字|翻轉|循環/;let on=false;
      [...P.children].forEach(n=>{if(n===box)return;const h=n.tagName==='H4'?n:n.querySelector&&n.querySelector(':scope>h4');if(h)on=kill.test(h.textContent.trim());if(on)n.remove();});
      [...P.querySelectorAll('.srow')].forEach(r=>{const t=(r.querySelector('label')||{}).textContent||'';if(/不透明|前後距離|上下翻轉|左右翻轉/.test(t))r.remove();});
      upd.forEach(f=>f());return;}
    if(C.layers.some(k=>k.type==='camera')){const h=[...P.querySelectorAll('.srow label')].find(x=>x.textContent==='前後距離');if(h)h.title='0＝跟畫面同一層，越大越遠（看起來越小、鏡頭移動時動得越少），負的＝比較近';}};
})();

/* v143 圖層遮罩（像專業動畫軟體的 Mask，做法自己寫）：直接在圖層上畫矩形、橢圓或鋼筆形狀，只露出裡面（或挖掉）。
   l.masks=[{k:'rect'|'ellipse'|'path',pts（圖層自己的座標：以圖層中心為原點、單位＝畫面寬，沒縮放沒旋轉前），feather 羽化（畫面寬千分比）,exp 擴張（同單位，負＝縮）,inv,mode add/sub,op（0-100）,rv:{k,t0,d}}]（每次換新陣列）。
   遮罩跟著圖層的位置、大小、旋轉、關鍵影格、父子圖層一起動（用 state() 的結果換算）。揭露動畫 rv：wipeL／wipeR／wipeD／wipeU 擦出來、iris 從中間打開、irisClose 收起來（t0＝圖層開始後幾秒、d＝秒）。
   做法：drawLayer 最外層包一層，有遮罩時先存畫面、清空、照常畫這層、取出來乘上遮罩，再疊回去（跟軌道遮罩一樣），所以動態模糊、3D 翻轉、重複排列都照常。 */
var MASK_RV=[['','不用'],['wipeL','從左擦出來'],['wipeR','從右擦出來'],['wipeD','從上往下擦出來'],['wipeU','從下往上擦出來'],['iris','從中間打開'],['irisClose','往中間收起來']];
(function(){
  const keep=document.createElement('canvas'),A=document.createElement('canvas'),M=document.createElement('canvas'),T=document.createElement('canvas');
  const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  function xform(l,t0,ri){const t=t0-ri*(l.rdl||0),s=state(l,t);if(ri){s.x+=ri*l.rdx;s.y+=ri*l.rdy;s.rot+=ri*l.rrot;s.sc*=Math.pow(l.rsc/100,ri);if(s.A)aeAnc.fix(s);}const W=C.w,H=C.h,r=s.rot*Math.PI/180,k=s.sc*W;
    return{a:Math.cos(r)*k,b:Math.sin(r)*k,c:-Math.sin(r)*k,d:Math.cos(r)*k,e:s.x/100*W,f:s.y/100*H,k,t};}
  const apply=(m,x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
  const inv=(m,X,Y)=>{const det=m.a*m.d-m.b*m.c,x=X-m.e,y=Y-m.f;return[(m.d*x-m.c*y)/det,(-m.b*x+m.a*y)/det];};
  window.aeMaskX=xform;window.aeMaskInv=inv;
  function boxOf(mk){const xs=mk.pts.map(p=>p[0]),ys=mk.pts.map(p=>p[1]);return{x0:Math.min(...xs),y0:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys)};}
  function shapePath(mk,sc){const p=new Path2D(),b=boxOf(mk),cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2,S=(x,y)=>[cx+(x-cx)*sc,cy+(y-cy)*sc];
    if(mk.k==='ellipse'){p.ellipse(cx,cy,Math.max(1e-6,(b.x1-b.x0)/2*sc),Math.max(1e-6,(b.y1-b.y0)/2*sc),0,0,Math.PI*2);}
    else if(mk.k==='rect'){const [a,bq]=S(b.x0,b.y0),[c,d]=S(b.x1,b.y1);p.rect(a,bq,c-a,d-bq);}
    else{mk.pts.forEach((q,i)=>{const [x,y]=S(q[0],q[1]);i?p.lineTo(x,y):p.moveTo(x,y);});p.closePath();}return p;}
  function revealK(l,mk,t){const rv=mk.rv;if(!rv||!rv.k)return 1;const p=clamp((t-l.in-(rv.t0||0))/Math.max(.01,rv.d||1),0,1);return ez('inout',p);}
  function buildMask(l,m){fit(M);const x=M.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='source-over';x.filter='none';x.clearRect(0,0,M.width,M.height);
    const W=C.w;let first=true;
    for(let mk of l.masks){if(mk.kf&&mk.kf.length)mk={...mk,pts:maskPtsAt(mk,m.t)};if(!mk.pts||mk.pts.length<2)continue;fit(T);const y=T.getContext('2d');y.setTransform(1,0,0,1,0,0);y.filter='none';y.globalCompositeOperation='source-over';y.clearRect(0,0,T.width,T.height);
      const r=revealK(l,mk,m.t),rk=mk.rv&&mk.rv.k,scl=rk==='iris'?r:rk==='irisClose'?1-r:1,fe=Math.max(0,(mk.feather||0)/1000*W*Math.abs(m.k/W)),ex=(mk.exp||0)/1000;
      y.filter=fe>.3?`blur(${fe/2}px)`:'none';y.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);y.fillStyle='#fff';y.strokeStyle='#fff';y.lineJoin='round';
      if(scl>0){const p=shapePath(mk,scl);if(rk&&rk.startsWith('wipe')){const b=boxOf(mk),pad=Math.abs(ex)+fe/Math.abs(m.k)*2+1e-3;y.save();y.beginPath();
          if(rk==='wipeL')y.rect(b.x0-pad,b.y0-pad,(b.x1-b.x0+2*pad)*r,b.y1-b.y0+2*pad);else if(rk==='wipeR'){const w=(b.x1-b.x0+2*pad)*r;y.rect(b.x1+pad-w,b.y0-pad,w,b.y1-b.y0+2*pad);}
          else if(rk==='wipeD')y.rect(b.x0-pad,b.y0-pad,b.x1-b.x0+2*pad,(b.y1-b.y0+2*pad)*r);else{const h=(b.y1-b.y0+2*pad)*r;y.rect(b.x0-pad,b.y1+pad-h,b.x1-b.x0+2*pad,h);}y.clip();}
        y.fill(p);if(ex>0){y.lineWidth=ex*2;y.stroke(p);}else if(ex<0){y.globalCompositeOperation='destination-out';y.lineWidth=-ex*2;y.stroke(p);y.globalCompositeOperation='source-over';}
        if(rk&&rk.startsWith('wipe'))y.restore();}
      y.setTransform(1,0,0,1,0,0);y.filter='none';
      if(mk.inv){y.globalCompositeOperation='xor';y.fillRect(0,0,T.width,T.height);y.globalCompositeOperation='source-over';}
      x.globalAlpha=clamp((mk.op??100)/100,0,1);
      if(mk.mode==='sub'){if(first){x.globalAlpha=1;x.fillStyle='#fff';x.fillRect(0,0,M.width,M.height);x.globalAlpha=clamp((mk.op??100)/100,0,1);}x.globalCompositeOperation='destination-out';}else x.globalCompositeOperation='source-over';
      x.drawImage(T,0,0);x.globalCompositeOperation='source-over';x.globalAlpha=1;first=false;}
    return M;}
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.masks||!l.masks.length||l.type==='camera')return _dl.apply(this,arguments);ri=ri||0;const t=t0-ri*(l.rdl||0);if(t0<l.in||t0>=l.out||t<l.in)return;
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();
    const r=_dl.apply(this,arguments);const bb=l._bb;
    fit(A);const ax=A.getContext('2d');ax.setTransform(1,0,0,1,0,0);ax.globalCompositeOperation='copy';ax.drawImage(cv,0,0);ax.globalCompositeOperation='destination-in';ax.drawImage(buildMask(l,xform(l,t0,ri)),0,0);ax.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='copy';ctx.drawImage(keep,0,0);ctx.globalCompositeOperation='source-over';ctx.drawImage(A,0,0);ctx.restore();l._bb=bb;return r;};
  /* 選取的圖層：畫遮罩外框（黃色），播放和匯出時不畫 */
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);const l=sel();if(l&&l.masks&&l.masks.length&&!C.playing&&!exporting&&C.t>=l.in&&C.t<l.out){const m=xform(l,C.t,0);ctx.save();ctx.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);ctx.lineWidth=Math.max(1.5,C.w/500)/m.k;ctx.strokeStyle='#ffd400';ctx.setLineDash([10/m.k,6/m.k]);l.masks.forEach(mk=>{if(mk.kf&&mk.kf.length)mk={...mk,pts:maskPtsAt(mk,C.t)};if(mk.pts&&mk.pts.length>1)ctx.stroke(shapePath(mk,1));});if(window.aeMaskHandles)aeMaskHandles(ctx,l,m);ctx.restore();}
    if(drawing&&drawing.pts.length){const k0=window.__aeK||1;ctx.save();ctx.scale(k0,k0);ctx.strokeStyle='#ffd400';ctx.lineWidth=Math.max(2,C.w/400)/k0;ctx.beginPath();const P=drawing.pts;if(drawing.k==='path'){P.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(drawing.hover)ctx.lineTo(drawing.hover[0],drawing.hover[1]);}else if(P.length>1){const [a,b]=P[0],[c,d]=P[1];if(drawing.k==='ellipse')ctx.ellipse((a+c)/2,(b+d)/2,Math.abs(c-a)/2,Math.abs(d-b)/2,0,0,Math.PI*2);else ctx.rect(a,b,c-a,d-b);}ctx.stroke();ctx.restore();}
    return r;};
  /* 新增遮罩：畫面像素座標 → 圖層座標 */
  function addMask(l,k,ptsComp,o={}){if(l.type==='camera')throw new Error('鏡頭不能加遮罩');if(C.t<l.in||C.t>=l.out)throw new Error('播放頭要在這個圖層出現的時間內');const m=xform(l,C.t,0);
    const pts=ptsComp.map(([X,Y])=>inv(m,X,Y).map(v=>+v.toFixed(5)));const mk={k,pts,feather:o.feather??0,exp:o.expand??0,inv:!!o.invert,mode:o.mode==='sub'?'sub':'add',op:o.opacity??100};
    if(o.reveal)mk.rv={k:o.reveal,t0:o.revealStart??0,d:o.revealDur??1};l.masks=[...(l.masks||[]),mk];return l.masks.length-1;}
  reg('layer.mask','圖層遮罩：在圖層上畫矩形／橢圓／鋼筆形狀，只露出裡面（可羽化、反轉、做擦出來的動畫）',
    'layer, action（add 新增、set 修改、delete 刪除、clear 全刪）, shape（rect、ellipse、path）, box（{x,y,w,h} 畫面 %，rect／ellipse 用）, points（[[x%,y%]…]，path 用）, index（set／delete 第幾個，從 0 開始）, feather（羽化 0-200，畫面寬千分比）, expand（擴張 -200～200）, invert, mode（add／sub）, opacity, reveal（'+MASK_RV.map(x=>x[0]).filter(Boolean).join('、')+'）, revealStart（圖層開始後幾秒）, revealDur（秒）',
    a=>{const l=cmdLayer(a),act=a.action||'add',W=C.w,H=C.h;
      if(act==='clear'){l.masks=undefined;delete l.masks;commit();return 0;}
      if(act==='delete'){const i=+a.index||0;if(!l.masks||!l.masks[i])throw new Error('沒有第 '+i+' 個遮罩');l.masks=l.masks.filter((_,j)=>j!==i);if(!l.masks.length)delete l.masks;commit();return(l.masks||[]).length;}
      if(act==='set'){const i=+a.index||0;if(!l.masks||!l.masks[i])throw new Error('沒有第 '+i+' 個遮罩');const mk={...l.masks[i]};if(a.feather!=null)mk.feather=clamp(+a.feather,0,200);if(a.expand!=null)mk.exp=clamp(+a.expand,-200,200);if(a.invert!=null)mk.inv=!!a.invert;if(a.mode)mk.mode=a.mode==='sub'?'sub':'add';if(a.opacity!=null)mk.op=clamp(+a.opacity,0,100);
        if(a.reveal!=null){mk.rv=a.reveal?{k:a.reveal,t0:+(a.revealStart??(mk.rv&&mk.rv.t0)??0),d:+(a.revealDur??(mk.rv&&mk.rv.d)??1)}:undefined;if(!a.reveal)delete mk.rv;}else if(mk.rv&&(a.revealStart!=null||a.revealDur!=null))mk.rv={...mk.rv,t0:+(a.revealStart??mk.rv.t0),d:+(a.revealDur??mk.rv.d)};
        l.masks=l.masks.map((x,j)=>j===i?mk:x);commit();return mk;}
      const k=a.shape==='ellipse'?'ellipse':a.shape==='path'?'path':'rect';let pts;
      if(k==='path'){if(!a.points||a.points.length<3)throw new Error('鋼筆遮罩至少要 3 個點');pts=a.points.map(p=>[p[0]/100*W,p[1]/100*H]);}
      else{const b=a.box||{x:25,y:25,w:50,h:50};pts=[[b.x/100*W,b.y/100*H],[(b.x+b.w)/100*W,(b.y+b.h)/100*H]];}
      if(a.reveal&&!MASK_RV.some(x=>x[0]===a.reveal))throw new Error('沒有這種揭露動畫');
      const i=addMask(l,k,pts,{feather:a.feather!=null?clamp(+a.feather,0,200):0,expand:a.expand!=null?clamp(+a.expand,-200,200):0,invert:a.invert,mode:a.mode,opacity:a.opacity!=null?clamp(+a.opacity,0,100):100,reveal:a.reveal,revealStart:a.revealStart!=null?+a.revealStart:0,revealDur:a.revealDur!=null?+a.revealDur:1});commit();return i;});
  /* 在畫面上畫：先按按鈕（矩形／橢圓：拖一下；鋼筆：點點，點第一點或按 Enter 完成，Esc 取消） */
  let drawing=null;const ptOf=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*C.w,(e.clientY-r.top)/r.height*C.h];};
  function arm(k){const l=sel();if(!l)return toast('先選一個圖層');if(C.t<l.in||C.t>=l.out)return toast('把播放頭移到這個圖層出現的時間');drawing={k,pts:[],l};cv.style.cursor='crosshair';toast(k==='path'?'在畫面上一點一點點出形狀，點回第一點或按 Enter 完成，Esc 取消':'在畫面上拖一個'+(k==='rect'?'矩形':'橢圓')+'（只露出裡面）');}
  function finish(){const d=drawing;drawing=null;cv.style.cursor='';if(!d)return;try{if(d.k==='path'){if(d.pts.length<3)throw new Error('至少要 3 個點');}else if(d.pts.length<2||Math.hypot(d.pts[1][0]-d.pts[0][0],d.pts[1][1]-d.pts[0][1])<4)throw new Error('拖大一點');
      addMask(d.l,d.k,d.pts);commit();buildProps&&buildProps();toast('已加遮罩：只露出黃色框裡面。右邊可以羽化、反轉、做擦出來的動畫');}catch(e){toast(e.message);}draw();}
  cv.addEventListener('pointerdown',e=>{if(!drawing||e.button)return;e.preventDefault();e.stopImmediatePropagation();const p=ptOf(e);
    if(drawing.k==='path'){const P=drawing.pts;if(P.length>2&&Math.hypot(p[0]-P[0][0],p[1]-P[0][1])<C.w/80){finish();return;}P.push(p);draw();return;}
    drawing.pts=[p,p];cv.setPointerCapture(e.pointerId);const mv=ev=>{drawing.pts[1]=ptOf(ev);if(ev.shiftKey){const [a,b]=drawing.pts[0];let [c,d]=drawing.pts[1];const s=Math.max(Math.abs(c-a),Math.abs(d-b));drawing.pts[1]=[a+Math.sign(c-a||1)*s,b+Math.sign(d-b||1)*s];}draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);finish();};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  cv.addEventListener('pointermove',e=>{if(drawing&&drawing.k==='path'){drawing.hover=ptOf(e);draw();}});
  addEventListener('keydown',e=>{if(!drawing)return;if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();finish();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();drawing=null;cv.style.cursor='';draw();toast('已取消');}},true);
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='camera')return;const P=$('#props');const box=el('div');box.className='maskBox';const h=el('h4');h.textContent='遮罩（畫在這層上）';box.append(h);
    const bt=el('div');bt.style.cssText='display:flex;gap:4px;flex-wrap:wrap;margin:4px 0';[['rect','＋ 矩形'],['ellipse','＋ 橢圓'],['path','＋ 鋼筆']].forEach(([k,t])=>{const b=el('button');b.textContent=t;b.onclick=()=>arm(k);bt.append(b);});box.append(bt);
    (l.masks||[]).forEach((mk,i)=>{const set=o=>{try{runCmd('layer.mask',{layer:l.id,action:'set',index:i,...o});}catch(e){toast(e.message);}};const card=el('div');card.style.cssText='border:1px solid var(--line,#444);border-radius:var(--r2,8px);padding:6px;margin:4px 0';
      const top=el('div');top.style.cssText='display:flex;gap:6px;align-items:center';const nm=el('b');nm.textContent='遮罩 '+(i+1)+'（'+({rect:'矩形',ellipse:'橢圓',path:'鋼筆'})[mk.k]+'）';nm.style.flex='1';const md=el('select');[['add','露出裡面'],['sub','挖掉裡面']].forEach(([v,t])=>md.append(new Option(t,v)));md.value=mk.mode||'add';md.onchange=()=>{set({mode:md.value});md.blur();buildProps();};
      const iv=el('label');iv.style.cssText='display:flex;gap:3px;align-items:center;font-size:12px';const ic=el('input');ic.type='checkbox';ic.checked=!!mk.inv;ic.onchange=()=>{set({invert:ic.checked});buildProps();};iv.append(ic,document.createTextNode('反轉'));
      const del=el('button');del.textContent='✕';del.title='刪除這個遮罩';del.onclick=()=>{runCmd('layer.mask',{layer:l.id,action:'delete',index:i});buildProps();};top.append(nm,md,iv,del);card.append(top);
      const sl=(lab,key,min,max,v)=>{const r=el('input');r.type='range';r.min=min;r.max=max;r.value=v;const o=el('span');o.textContent=v;o.style.width='34px';r.oninput=()=>{o.textContent=r.value;const ls=l.masks.map(x=>x);ls[i]={...ls[i],[key]:+r.value};l.masks=ls;draw();};r.onchange=()=>{commit();r.blur();};const w=el('span');w.style.cssText='display:flex;gap:6px;align-items:center;flex:1';r.style.flex='1';w.append(r,o);return row(lab,w);};
      card.append(sl('羽化','feather',0,200,mk.feather||0),sl('擴張','exp',-100,100,mk.exp||0),sl('不透明','op',0,100,mk.op??100));
      const rv=el('select');MASK_RV.forEach(([v,t])=>rv.append(new Option(t,v)));rv.value=(mk.rv&&mk.rv.k)||'';rv.onchange=()=>{set({reveal:rv.value,revealStart:mk.rv?mk.rv.t0:Math.max(0,C.t-l.in),revealDur:mk.rv?mk.rv.d:1});rv.blur();buildProps();};card.append(row('擦出動畫',rv));
      if(mk.rv&&mk.rv.k){const n1=el('input');n1.type='number';n1.step=.1;n1.min=0;n1.value=mk.rv.t0;n1.style.width='60px';n1.onchange=()=>{set({revealStart:+n1.value});n1.blur();};const n2=el('input');n2.type='number';n2.step=.1;n2.min=.1;n2.value=mk.rv.d;n2.style.width='60px';n2.onchange=()=>{set({revealDur:+n2.value});n2.blur();};
        const w=el('span');w.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px';w.append('開始',n1,'秒，長',n2,'秒');card.append(row('',w));}
      box.append(card);});
    if(!(l.masks||[]).length){const tip=el('div');tip.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0 6px';tip.textContent='在畫面上畫一個形狀，這層就只露出形狀裡面（例如字從框裡滑出來、照片變圓形）。遮罩會跟著圖層移動、縮放。';box.append(tip);}
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/遮罩（用上面那層）/.test(x.textContent));if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v147 遮罩形狀動畫＋拖錨點改形狀（像專業動畫軟體的「遮罩路徑」關鍵影格）：
   mk.kf=[{t（合成時間，秒）,pts}]（照時間排好，每次換新陣列），`maskPtsAt(mk,t)` 在兩格之間用慢進慢出內插每個點（點數要一樣，改形狀只是搬點所以一定一樣）。
   選取的圖層停著時，畫面上遮罩的每個點畫小方塊，拖曳＝改形狀（矩形／橢圓是兩個角）；有形狀動畫時拖曳＝在目前時間記一格（像自動記錄）。
   屬性面板每個遮罩多「形狀動畫」：開（在目前時間記第一格）、在這裡記一格、刪這一格、全部清掉。 */
function maskPtsAt(mk,t){const K=mk.kf;if(!K||!K.length)return mk.pts;if(t<=K[0].t)return K[0].pts;const L=K[K.length-1];if(t>=L.t)return L.pts;
  for(let i=0;i<K.length-1;i++){const a=K[i],b=K[i+1];if(t>=a.t&&t<=b.t){const p=ez('inout',(t-a.t)/Math.max(1e-6,b.t-a.t));if(a.pts.length!==b.pts.length)return a.pts;return a.pts.map((q,j)=>[q[0]+(b.pts[j][0]-q[0])*p,q[1]+(b.pts[j][1]-q[1])*p]);}}return mk.pts;}
(function(){
  const near=(a,b)=>Math.abs(a-b)<1/240;
  function keyAt(mk,t,pts){const K=(mk.kf||[]).filter(k=>!near(k.t,t));K.push({t:+t.toFixed(4),pts:pts.map(p=>[+p[0].toFixed(5),+p[1].toFixed(5)])});K.sort((a,b)=>a.t-b.t);return K;}
  function setMask(l,i,mk){l.masks=l.masks.map((x,j)=>j===i?mk:x);}
  /* 控制點：畫在遮罩外框的變換裡（m＝圖層矩陣） */
  window.aeMaskHandles=function(c,l,m){const s=Math.max(4,C.w/240)/m.k;c.setLineDash([]);c.fillStyle='#ffd400';c.strokeStyle='#000';c.lineWidth=1/m.k;
    l.masks.forEach(mk=>{const P=maskPtsAt(mk,C.t);P.forEach(p=>{c.fillRect(p[0]-s/2,p[1]-s/2,s,s);c.strokeRect(p[0]-s/2,p[1]-s/2,s,s);});
      if(mk.kf&&mk.kf.some(k=>near(k.t,C.t))){c.beginPath();const b=P[0];c.arc(b[0],b[1]-s*1.6,s*.5,0,Math.PI*2);c.fill();}});};
  const ptOf=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*C.w,(e.clientY-r.top)/r.height*C.h];};
  function hit(l,X,Y){const m=aeMaskX(l,C.t,0),r=cv.getBoundingClientRect(),tol=9*C.w/r.width;let best=null,bd=tol;
    l.masks.forEach((mk,i)=>{maskPtsAt(mk,C.t).forEach((p,j)=>{const X2=m.a*p[0]+m.c*p[1]+m.e,Y2=m.b*p[0]+m.d*p[1]+m.f,d=Math.hypot(X2-X,Y2-Y);if(d<bd){bd=d;best={i,j};}});});return best;}
  cv.addEventListener('pointerdown',e=>{if(e.button||C.playing)return;const l=sel();if(!l||!l.masks||!l.masks.length||C.t<l.in||C.t>=l.out)return;const p=ptOf(e),h=hit(l,p[0],p[1]);if(!h)return;
    e.preventDefault();e.stopImmediatePropagation();const m=aeMaskX(l,C.t,0),mk0=l.masks[h.i],base=maskPtsAt(mk0,C.t).map(q=>q.slice());cv.setPointerCapture(e.pointerId);let moved=false;
    const mv=ev=>{const q=ptOf(ev),loc=aeMaskInv(m,q[0],q[1]),P=base.map(x=>x.slice());P[h.j]=loc;moved=true;const mk={...l.masks[h.i]};if(mk.kf&&mk.kf.length)mk.kf=keyAt(mk,C.t,P);else mk.pts=P;setMask(l,h.i,mk);draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved){commit();buildProps&&buildProps();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  /* 指令 */
  reg('layer.maskKey','遮罩形狀動畫：在某個時間記住遮罩的形狀，兩格之間形狀會慢慢變過去','layer, index（第幾個遮罩，從 0）, action（add 記一格、remove 刪這一格、clear 全部清掉、list）, t（合成時間秒，預設播放頭）, box（{x,y,w,h} 畫面 %，矩形／橢圓）, points（[[x%,y%]…] 畫面 %，點數要跟原本一樣）',a=>{
    const l=cmdLayer(a),i=+a.index||0,mk0=l.masks&&l.masks[i];if(!mk0)throw new Error('沒有第 '+i+' 個遮罩');const t=a.t!=null?+a.t:C.t,act=a.action||'add';
    if(act==='list')return{nocommit:true,result:(mk0.kf||[]).map(k=>k.t)};
    const mk={...mk0};if(act==='clear'){if(mk.kf&&mk.kf.length)mk.pts=maskPtsAt(mk0,t);delete mk.kf;setMask(l,i,mk);commit();return 0;}
    if(act==='remove'){mk.kf=(mk.kf||[]).filter(k=>!near(k.t,t));if(!mk.kf.length){mk.pts=maskPtsAt(mk0,t);delete mk.kf;}setMask(l,i,mk);commit();return(mk.kf||[]).length;}
    let P=maskPtsAt(mk0,t);if(a.box||a.points){const m=aeMaskX(l,t,0),W=C.w,H=C.h;let comp;if(a.points)comp=a.points.map(p=>[p[0]/100*W,p[1]/100*H]);else{const b=a.box;comp=[[b.x/100*W,b.y/100*H],[(b.x+b.w)/100*W,(b.y+b.h)/100*H]];}
      if(comp.length!==P.length)throw new Error('點數要跟原本一樣（'+P.length+' 個）');P=comp.map(([X,Y])=>aeMaskInv(m,X,Y));}
    if(!mk.kf||!mk.kf.length)mk.kf=[{t:+t.toFixed(4),pts:mk0.pts.map(p=>p.slice())}].filter(()=>!(a.box||a.points));mk.kf=keyAt(mk,t,P);setMask(l,i,mk);commit();return mk.kf.length;});
  /* 屬性面板：每個遮罩卡片加「形狀動畫」 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!l.masks||!l.masks.length)return;const box=document.querySelector('#props .maskBox');if(!box)return;
    const cards=[...box.children].filter(d=>d.querySelector&&d.querySelector('b')&&/^遮罩 \d/.test(d.querySelector('b').textContent));
    cards.forEach((card,i)=>{const mk=l.masks[i];if(!mk)return;const run=o=>{try{runCmd('layer.maskKey',{layer:l.id,index:i,...o});}catch(e){toast(e.message);}buildProps();draw();};
      const w=el('div');w.style.cssText='display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin-top:4px;font-size:12px';const lab=el('span');lab.textContent='形狀動畫';lab.style.marginRight='4px';w.append(lab);
      const K=mk.kf||[];const B=(t,f,tip)=>{const b=el('button');b.textContent=t;b.title=tip||'';b.onclick=f;w.append(b);return b;};
      if(!K.length)B('⏱ 開始',()=>run({action:'add'}),'在目前時間記住形狀，再移到別的時間拖黃色方塊改形狀，就會慢慢變過去');
      else{const on=K.some(k=>near(k.t,C.t));const n=el('span');n.textContent=K.length+' 格'+(on?'（這裡有一格）':'');n.style.color='var(--mut,#999)';w.append(n);
        B('◆ 記一格',()=>run({action:'add'}),'在播放頭記住目前的形狀');if(on)B('刪這格',()=>run({action:'remove'}));B('清掉',()=>run({action:'clear'}),'拿掉形狀動畫，保留目前的形狀');
        const pv=K.filter(k=>k.t<C.t-1e-4).pop(),nx=K.find(k=>k.t>C.t+1e-4);if(pv)B('◀',()=>{C.t=pv.t;draw();buildProps();},'上一格');if(nx)B('▶',()=>{C.t=nx.t;draw();buildProps();},'下一格');}
      const tip=el('div');tip.style.cssText='font-size:11px;color:var(--mut,#999);width:100%';tip.textContent='拖畫面上的黃色方塊可以改形狀'+(K.length?'（會在目前時間記一格）':'');w.append(tip);card.append(w);});};
})();
/* v154 影片和聲音圖層：影片＝type 'image'＋l.vid（video 元件當 l.img 畫，所以位置、縮放、遮罩、3D、動態模糊全部照用），聲音＝type 'audio'＋l.aud（不畫）。
   l.vin＝素材從第幾秒開始、l.vol（0-2）、l.mute。素材檔 l.vfile 存進自動存檔。預覽：播放時讓影片元件自己播、差太多才跳；停著時跳到那一格。
   快速匯出：包 rabyFast.encode，每格先把影片跳到正確時間等畫面出來再畫，聲音用 OfflineAudioContext 混好（用素材原本的聲音）。 */
/* v523 影片、聲音、鏡頭也能放進預合成：aeWalk(f,t,圖層) 把預合成裡面的圖層也走一遍，f 收到 {l, t（那一層自己合成裡的秒數）, on 這一刻有沒有出現, base 它的 0 秒在外面第幾秒, a～b 外面幾層露出的範圍, g 這一刻外面幾層的音量, up 外面幾層 [[圖層, 它的 0 秒在哪裡]…]}。
   aeAll()＝含預合成裡面的全部圖層；aeSrc(id)＝從目前這個合成往裡、往外找圖層（跟著音樂動、聲音頻譜的來源可以在別層），回傳 {s,at}，那一層的秒數＝at(這裡的秒數)。
   所有要動到影片、聲音元件的地方都走這裡，不要只看 C.layers。 */
var AE_CTX=[];
/* 某一刻的音量：可以用關鍵影格做動畫（l.kf.vol） */
const aeVol=(l,t)=>{const k=l.kf&&l.kf.vol,v=k&&k.length?val(l,'vol',t):l.vol;return l.mute?0:v==null?1:Math.max(0,Math.min(2,+v||0));};
/* v525 預合成也能變速、倒著播、時間重新對應（跟影片圖層同一套 l.vin／l.spd／l.rev／l.tr，換算用 aeVT）：
   aeLen(l)＝裡面總長；aeWarp(l)＝有沒有變速；aePcT(l,t)＝外面 t 秒時裡面是第幾秒。變速過的那一層底下 base 是 NaN（不能用減的），要時間一律用 e.t。 */
const aeLen=l=>l.pc?l.pc.dur:l.mdur||0,aeWarp=l=>!!(l.rev||l.tr&&l.tr.length>=2||l.spd&&Math.abs(l.spd-1)>1e-6),
  aePcT=(l,t)=>aeWarp(l)?Math.max(0,Math.min(l.pc.dur-1e-4,aeVT(l,t))):t-l.in+(l.vin||0);
/* f 回傳 false＝不要再往裡面走。rt＝外面幾層合起來的播放速度（0＝倒著、停住，只能一格一格跳） */
function aeWalk(f,t,L){const go=(L,u,o)=>{for(const l of L){const on=o.on&&u>=l.in&&u<l.out,r=f({l,t:u,on,base:o.base,a:o.a,b:o.b,g:o.g,up:o.up,rt:o.rt});if(r===false||!l.pc)continue;
  go(l.pc.layers,aePcT(l,u),{on,base:aeWarp(l)?NaN:o.base+l.in-(l.vin||0),a:Math.max(o.a,o.base+l.in),b:Math.min(o.b,o.base+l.out),g:o.g*aeVol(l,u),up:[...o.up,[l,o.base]],rt:o.rt*(aeWarp(l)?aeRate(l,u):1)});}};
  go(L||C.layers,t,{on:true,base:0,a:-Infinity,b:Infinity,g:1,up:[],rt:1});}
function aeAll(L){const o=[],go=L=>{for(const l of L){o.push(l);if(l.pc)go(l.pc.layers);}};go(L||C.layers);return o;}
function aeSrc(id){const q=C.layers.find(l=>l.id===id);if(q)return{s:q,at:t=>t};let r=null,out=t=>t;const look=L=>aeWalk(e=>{if(!r&&e.l.id===id){const P=e.up.map(q=>q[0]),o=out;r={s:e.l,at:t=>P.reduce((x,l)=>aePcT(l,x),o(t))};}},0,L);look(C.layers);
  const back=(l,t0)=>{const o=out;if(!l)return;out=t=>{const x=o(t);return!aeWarp(l)?x+l.in-(l.vin||0):t0!=null?t0:l.in+(x-(l.vin||0))/(+l.spd||1);};};
  for(let i=AE_CTX.length-1;i>=0&&!r;i--){const c=AE_CTX[i];back(c.l||{in:c.in},c.t);look(c.layers);}for(let i=AE_PCS.length-1;i>=0&&!r;i--){const f=AE_PCS[i];back(f.layers.find(l=>l.id===f.id));look(f.layers);}return r;}
/* 剪頭剪尾、切開：影片、聲音、預合成的內容留在原來的時間，不跟著跑（已經換算變速、倒著播） */
function aeTrim(l,a,b){a=a==null?l.in:a;b=b==null?l.out:b;if((l.vid||l.aud||l.pc)&&!(l.tr&&l.tr.length>=2)){const sp=+l.spd||1,v=l.vin||0;if(l.rev){let n=v+(l.out-b)*sp;if(n<0){b=l.out+v/sp;n=0;}l.vin=n;}else{let n=v+(a-l.in)*sp;if(n<0){a=l.in-v/sp;n=0;}l.vin=n;}}
  l.in=Math.round(a*1000)/1000;l.out=Math.round(b*1000)/1000;return l;}
(function(){
  const ALL=()=>aeAll().filter(l=>l.vid||l.aud),el2=l=>l.vid||l.aud;
  const vt=(l,t)=>window.aeVT?aeVT(l,t):(l.vin||0)+(t-l.in);
  function natural(v){try{Object.defineProperty(v,'naturalWidth',{get:()=>v.videoWidth,configurable:true});Object.defineProperty(v,'naturalHeight',{get:()=>v.videoHeight,configurable:true});}catch(e){}}
  async function attach(l,file){const url=URL.createObjectURL(file);l.vfile=file;
    if(l.type==='audio'){const a=new Audio();a.preload='auto';a.src=url;await new Promise((res,rej)=>{a.onloadedmetadata=res;a.onerror=()=>rej(new Error('讀不到這個聲音檔'));});l.aud=a;l.mdur=a.duration;return l;}
    const v=document.createElement('video');v.preload='auto';v.playsInline=true;v.src=url;natural(v);
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('這個影片格式瀏覽器打不開（可以先用 PR 匯出成 MP4）'));});
    v.addEventListener('seeked',()=>{if(!C.playing&&!window.__aeExpSeek){keepSnap(v);draw();}});l.vid=v;l.img=v;l.mdur=v.duration;return l;}
  /* v626：影片在找畫面的時候讀不到東西，以前拖播放頭時影片圖層整個不見，手停下來才回來。
     每找到一格就留一張（_snap），找下一格的時候先用它代替；匯出不用 */
  function keepSnap(v){const w=v.videoWidth,h=v.videoHeight;if(!w||v.readyState<2)return;let c=v._snap;if(!c){c=v._snap=document.createElement('canvas');for(const[k,g]of Object.entries({naturalWidth:()=>c.width,naturalHeight:()=>c.height,videoWidth:()=>c.width,videoHeight:()=>c.height,readyState:()=>4,seeking:()=>false,paused:()=>true,currentTime:()=>c._t,duration:()=>v.duration}))Object.defineProperty(c,k,{get:g,configurable:true});}
    if(c.width!==w||c.height!==h){c.width=w;c.height=h;}try{c.getContext('2d').drawImage(v,0,0,w,h);c._t=v.currentTime;}catch(e){}}
  function snapIn(){const L=[];if(!exporting)for(const l of aeAll()){const v=l.vid,c=v&&v._snap;if(c&&c.width&&l.img===v&&(v.readyState<2||v.seeking)&&(!C.playing||Math.abs(c._t-v.currentTime)<1.5)){l.vid=l.img=c;L.push([l,v,c]);}}return()=>{for(const[l,v,c]of L){if(l.vid===c)l.vid=v;if(l.img===c)l.img=v;}};}
  window.__aeMediaAttach=attach;
  const _drawLayer=drawLayer;drawLayer=function(l){if(l.type==='audio')return;if(l.vid&&l.vid.readyState<2)return;return _drawLayer.apply(this,arguments);};
  // 預覽同步
  let lastT=-1;
  /* 複製出來的圖層共用同一支影片：同時出現而且播到不同地方時，另外開一支 */
  const FK=new WeakSet();function fork(l){if(FK.has(l)||!l.vfile)return;FK.add(l);const o={type:l.type};attach(o,l.vfile).then(()=>{if(l.vid){l.vid=l.img=o.vid;}else l.aud=o.aud;if(!exporting)draw();}).catch(()=>{});}
  function syncMedia(){if(AE_CTX.length)return;const exp=exporting&&exporting.fast,E=[],used=new Map();aeWalk(e=>{if(e.l.vid||e.l.aud)E.push(e);},C.t);E.sort((x,y)=>y.on-x.on);
    for(const{l,t,on:active,g,rt}of E){const m=el2(l);if(!m)continue;const want=Math.max(0,Math.min((l.mdur||0)-.04,vt(l,t))),u=used.get(m);if(u!=null){if(active&&Math.abs(u-want)>.05)fork(l);continue;}if(active)used.set(m,want);else if([...used.keys()].includes(m))continue;
      m.muted=!!l.mute||!g||!!exp;m.volume=Math.max(0,Math.min(1,aeVol(l,t)*g));
      if(exp)continue;
      const sp=(window.aeRate?aeRate(l,t):1)*rt;if(Math.abs(m.playbackRate-sp)>.02&&sp>0)try{m.playbackRate=sp;}catch(e){}const pk=l.pitch!=='shift'&&!(l.tr&&l.tr.length>=2);if(m.preservesPitch!==pk)m.preservesPitch=pk;
      if(C.playing&&active&&sp>0){if(m.paused){if(l.vid)keepSnap(m);try{m.currentTime=want;}catch(e){}m.play().catch(()=>{});}else if(Math.abs(m.currentTime-want)>.25)m.currentTime=want;}
      else{if(!m.paused)m.pause();if(l.vid&&active&&!m.seeking&&Math.abs(m.currentTime-want)>.5/(C.fps||30)){if(!m._snap||Math.abs(m._snap._t-m.currentTime)>.02)keepSnap(m);m.currentTime=want;}}}}
  /* v437：匯出時影片圖層改用依序解碼（shared/vidread.js），不用每格跳一次；匯出完換回來。倒著播、時間重新對應的照舊 */
  const RV=new Map(),fastOf=async l=>{if(!window.rabyVid||l.rev||l.tr||RV.has(l)||l.img!==l.vid||!l.vfile)return;const v0=l.vid,url=v0.currentSrc||v0.src,e=rabyVid.el();RV.set(l,{v0,e});await new Promise(ok=>{e.onloadeddata=()=>{if(e.fast&&exporting){natural(e);l.vid=l.img=e;}ok();};e.onerror=ok;e.src=url;setTimeout(ok,8000);});};
  const slowBack=()=>{for(const[l,{v0,e}]of RV){if(l.vid===e){l.vid=v0;l.img=v0;}e.removeAttribute('src');}RV.clear();};
  const _draw=draw;draw=function(){if(!exporting){if(RV.size)slowBack();window.__aeExpSeek=false;}if(!window.__aeExpSeek)syncMedia();const back=snapIn();try{return _draw.apply(this,arguments);}finally{back();}};
  const _pause=pause;pause=function(){const r=_pause.apply(this,arguments);ALL().forEach(l=>{const m=el2(l);if(m&&!m.paused)m.pause();});return r;};
  // 匯出：每格先把影片跳好
  const seekTo=(v,t)=>new Promise(res=>{if(Math.abs(v.currentTime-t)<1e-3&&v.readyState>=2)return res();let done=false;const fin=()=>{if(done)return;done=true;v.removeEventListener('seeked',fin);res();};v.addEventListener('seeked',fin);v.currentTime=t;setTimeout(fin,3000);});
  window.__aePrep=t=>prep(t);async function prep(t){window.__aeExpSeek=true;const fr=1/(C.fps||30);const E=[];aeWalk(e=>{if(e.l.vid&&e.on)E.push(e);},t);await Promise.all(E.map(async({l,t})=>{if(window.aeSlow){const q=await aeSlow.prep(l,vt(l,t));if(q)return;}if(exporting&&!RV.has(l))await fastOf(l);return seekTo(l.vid,Math.max(0,Math.min(l.mdur-.02,vt(l,t)+fr*.5)));}));}
  async function decodeOf(l){if(l.pc)return mix(l.pc.dur,l.pc.layers);if(l._ab!==undefined)return l._ab;try{l._ab=await rabyAud.decode(l.vfile);}catch(e){l._ab=null;}return l._ab;}
  /* 變速過的預合成：先把裡面混成一段，再當成一個聲音檔處理 */
  async function mix(T,L){const ls=[];aeWalk(e=>{const l=e.l,w=l.pc&&aeWarp(l);if((l.vid||l.aud?l.vfile:w&&aeAll(l.pc.layers).some(q=>q.vid||q.aud))&&!l.mute&&!e.up.some(q=>q[0].mute)&&e.base+l.in<Math.min(T,e.b)&&e.base+l.out>e.a)ls.push(e);if(w)return false;},0,L);if(!ls.length)return null;const sr=48000,ctx=new OfflineAudioContext(2,Math.max(1,Math.ceil(T*sr)),sr);let any=false;
    for(const{l,base,b,up}of ls){let ab=await decodeOf(l),at=0;if(!ab)continue;if(window.aeMixBuf){const mb=aeMixBuf(l,ab,ctx);if(l.pc){delete l._abr;delete l._abrSrc;}if(mb===null)continue;if(mb){ab=mb.ab;at=mb.at;}}const s=ctx.createBufferSource();s.buffer=ab;const rate=!at&&window.aeSpd?Math.abs(l.tr&&l.tr.length>=2?1:+l.spd||1):1;s.playbackRate.value=rate;const g=ctx.createGain();s.connect(g).connect(ctx.destination);
      const dur=Math.min(base+l.out,b,T)-base-l.in,off=at?0:l.rev?Math.max(0,ab.duration-(l.vin||0)-(l.out-l.in)*rate):Math.max(0,l.vin||0);if(dur<=0||off>=ab.duration)continue;
      /* 音量（含外面幾層）有做動畫的話，每 0.02 秒一點 */const V=[[l,base],...up],gv=x=>V.reduce((m,[q,b0])=>m*aeVol(q,x-b0),1),t0=Math.max(0,base+l.in);if(V.some(q=>q[0].kf&&q[0].kf.vol&&q[0].kf.vol.length)){const n=Math.max(2,Math.ceil(dur/.02)+1);g.gain.setValueCurveAtTime(Float32Array.from({length:n},(_,i)=>gv(t0+dur*i/(n-1))),t0,dur);}else g.gain.value=gv(t0);s.start(Math.max(0,base+l.in),off,dur*rate);any=true;}
    return any?await ctx.startRendering():null;}
  window.__aeMix=T=>mix(T);
  const _enc=rabyFast.encode;rabyFast.encode=async function(o){if(!exporting)return _enc.apply(this,arguments);
    ALL().forEach(l=>{const m=el2(l);if(m&&!m.paused)m.pause();});
    const rf=o.renderFrame;const t0=window.__aeWA0||0;o={...o,renderFrame:async(i,t)=>{await prep(t+t0);return rf(i,t);}};
    if(!o.audio){try{o.audio=await mix(o.duration);}catch(e){o.audio=null;}}
    try{return await _enc.call(this,o);}finally{window.__aeExpSeek=false;slowBack();}};
  // 匯入：影片、聲音交給這裡，其他照舊
  const _add=addImages;addImages=async function(files){files=[...files];if(window.rabyMovIn)files=await rabyMovIn.fix(files);const av=files.filter(f=>/^(video|audio)\//.test(f.type)||/\.(mp4|mov|webm|m4v|mp3|wav|m4a|aac|ogg)$/i.test(f.name)),rest=files.filter(f=>!av.includes(f));
    if(rest.length)await _add.call(this,rest);if(!av.length)return;let n=0;
    for(const f of av){const isA=/^audio\//.test(f.type)||/\.(mp3|wav|m4a|aac|ogg)$/i.test(f.name);try{const l=await addMedia(f,{audio:isA});n++;}catch(e){toast((e&&e.message)||('讀不到：'+f.name));}}
    if(n){C.noWelcome=true;commit();refresh();}};
  async function addMedia(f,o){o=o||{};const isA=!!o.audio,T0=o.at!=null?+o.at:(C.layers.length?R(Math.min(C.t,C.dur-.5)):0);
    const l=newLayer(isA?'audio':'image',{name:f.name.replace(/\.[^.]+$/,'').slice(0,20),in:T0,anIn:'none',anOut:'none',inDur:0,outDur:0,vol:1,vin:0});
    await attach(l,f);
    // 第一個影片／音樂而且動畫比它短：把動畫加長（最多 60 秒）
    if(!C.layers.some(x=>x.vid||x.aud)&&C.dur<T0+l.mdur-.05&&(!isA||!C.layers.length)){const od=C.dur,nd=Math.min(60,Math.round((T0+l.mdur)*10)/10);if(nd>od){C.dur=nd;C.layers.forEach(x=>{if(x.out>=od-.01)x.out=nd;});}}
    l.out=Math.min(C.dur,R(T0+l.mdur));
    if(!isA){const fit=o.fit||(Math.abs(l.vid.videoWidth/l.vid.videoHeight-C.w/C.h)<.02?'cover':'contain');l.w=aeFitW(l.vid,fit==='cover'?'cover':'contain');}
    // 影片和音樂放在最下面（墊底），其他圖層蓋在上面
    const bottom=C.layers.findIndex(x=>!(x.vid||x.aud));if(bottom>=0&&!isA)C.layers.splice(bottom,0,l);else C.layers.push(l);C.sel=l.id;return l;}
  window.__aeAddMedia=addMedia;
  // 拉色條左邊＝剪掉前面（素材內容不跟著跑，跟專業軟體一樣）
  const _bd=barDrag;barDrag=function(e,l,mode){const a=l.in,b=l.out,up=()=>{removeEventListener('pointerup',up);const c=l.in,d=l.out;if(c===a&&d===b)return;if(mode==='m'){if(l.tr)l.tr=l.tr.map(q=>({...q,t:R(q.t+c-a)}));if(l.masks)l.masks=l.masks.map(m=>m.kf?{...m,kf:m.kf.map(q=>({...q,t:R(q.t+c-a)}))}:m);}else{l.in=a;l.out=b;aeTrim(l,c,d);}};addEventListener('pointerup',up);return _bd.apply(this,arguments);};
  {const st=document.createElement('style');st.textContent='#tracks .bar.audio{background:linear-gradient(#3d8bfd,#2a6fd6)}';document.head.append(st);}
  // 屬性面板：影片／聲音段落；聲音圖層只留這段
  const _bp=buildProps;buildProps=function(){const l=sel();if(l&&l.type==='audio'){const P=$('#props');P.textContent='';upd=[];P.append(el('h4','','聲音：'+l.name));mediaRows(P,l);
      const b=el('div','srow');[['刪除',()=>act('layer.delete',{})]].forEach(([t,f])=>{const x=el('button','',t);x.onclick=f;b.append(x);});P.append(b);return;}
    _bp.apply(this,arguments);if(l&&l.vid){const P=$('#props'),h=el('h4','','影片');const box=el('div','');box.append(h);mediaRows(box,l);P.insertBefore(box,P.children[1]||null);}syncProps();};
  /* 淡入淡出＝幫忙放好音量的關鍵影格 */
  function fade(l,a){const V=+(l.kf.vol&&l.kf.vol.length?Math.max(...l.kf.vol.map(k=>k.v)):l.vol==null?1:l.vol)||1,D=l.out-l.in,i=Math.max(0,Math.min(D,+a.in||0)),o=Math.max(0,Math.min(D-i,+a.out||0));if(!i&&!o){delete l.kf.vol;l.vol=V;return{in:0,out:0};}const k=[];if(i)k.push({t:R(l.in),v:0,e:'linear'},{t:R(l.in+i),v:V,e:'linear'});if(o){k.push({t:R(l.out-o),v:V,e:'linear'},{t:R(l.out),v:0,e:'linear'});}l.vol=V;l.kf.vol=k.filter((q,j)=>!j||q.t>k[j-1].t);l.kn={...(l.kn||{}),vol:'音量'};return{in:i,out:o};}
  const fadeOf=l=>{const k=l.kf.vol||[];return[k.length>1&&k[0].v===0?R(k[1].t-k[0].t):0,k.length>1&&k[k.length-1].v===0?R(k[k.length-1].t-k[k.length-2].t):0];};
  window.aeFadeRow=l=>{const w=el('div'),[a,b]=fadeOf(l),mk=(id,v,t)=>{const n=el('input');n.type='number';n.min=0;n.step=.1;n.value=v;n.id=id;n.title=t;n.style.width='56px';n.onchange=()=>{fade(l,{in:+w.querySelector('#aeFadeIn').value,out:+w.querySelector('#aeFadeOut').value});C._lbl='聲音淡入淡出';commit();refresh();};return n;};w.style.cssText='display:flex;gap:6px;align-items:center';w.append(mk('aeFadeIn',a,'聲音淡入幾秒'),mk('aeFadeOut',b,'聲音淡出幾秒'));return row('淡入淡出',w);};
  reg('layer.audioFade','聲音淡入淡出（影片、聲音圖層、裡面有聲音的預合成）','layer, in（幾秒）, out（幾秒）；都是 0＝拿掉',a=>{const l=cmdLayer(a||{});if(!l.vid&&!l.aud&&!(l.pc&&aeAll(l.pc.layers).some(q=>q.vid||q.aud)))throw new Error('這層沒有聲音');C._lbl='聲音淡入淡出';return fade(l,a||{});});
  function mediaRows(P,l){P.append(row('音量',uiRange(()=>Math.round((l.vol==null?1:l.vol)*100),v=>{l.vol=v/100;},0,200,1)));
    const mu=el('input');mu.type='checkbox';mu.checked=!!l.mute;mu.onchange=()=>{l.mute=mu.checked;commit();};const lb=el('label','');lb.append(mu,' 靜音');P.append(row('',lb));P.append(aeFadeRow(l));
    P.append(row('素材從第幾秒開始',uiNum(()=>R(l.vin||0),v=>{l.vin=clamp(v,0,Math.max(0,(l.mdur||0)-.1));l.out=Math.min(C.dur,R(l.in+(l.mdur-l.vin)),l.out);},.1)));
    const note=el('div','',`素材長 ${R(l.mdur||0)} 秒。時間軸色條拉左右邊改出現的時間${l.vid?'；匯出時影片會一格一格對準，聲音也會一起匯出':''}。`);note.style.cssText='color:var(--mut);font-size:11px;margin:4px 0';P.append(note);}
  reg('layer.addMedia','加入影片或聲音（網址）','url, at（從第幾秒開始，預設播放頭）, audio（true＝只當聲音）, fit（cover／contain）',a=>addUrl(a).catch(e=>{toast(e.message);return{error:e.message};}));
  async function addUrl(a){if(!a.url)throw new Error('要給影片或聲音的網址');const r=await fetch(a.url);if(!r.ok)throw new Error('下載不到');const b=await r.blob();const nm=decodeURIComponent(String(a.url).split('/').pop()||'media');
    const isA=a.audio!=null?!!a.audio:/^audio\//.test(b.type)||/\.(mp3|wav|m4a|aac|ogg)$/i.test(nm);let mf=new File([b],nm,{type:b.type});if(window.rabyMovIn)mf=(await rabyMovIn.fix([mf]))[0];if(!mf)throw new Error('這支影片沒有轉成功');const l=await addMedia(mf,{audio:isA,at:a.at,fit:a.fit});C.noWelcome=true;commit();refresh();return{layer:l.id,dur:l.mdur,comp:C.dur};}
  reg('layer.media','改影片／聲音圖層','layer, volume（0-2）, mute, start（素材從第幾秒開始）',a=>{const l=cmdLayer(a);if(!l.vid&&!l.aud)throw new Error('這層不是影片或聲音');if(a.volume!=null)l.vol=num(a.volume,0,2,1);if(a.mute!=null)l.mute=!!a.mute;if(a.start!=null){l.vin=num(a.start,0,Math.max(0,l.mdur-.1),0);l.out=Math.min(C.dur,R(l.in+(l.mdur-l.vin)),l.out);}});
})();
/* v159 路徑文字（文字沿著弧線、圓圈、波浪排）：文字圖層 l.tp={k:'arc'|'smile'|'circle'|'wave'|'custom',r（半徑，畫面寬 %）,amp,wl（波浪高、波長 %）,pts（custom：[[x,y]] 圖層內座標，單位＝畫面寬）,flip}；
   l.tpo＝沿路徑位移（路徑長的 %，可做關鍵影格 key.set prop tpo＝讓字沿著路徑跑）。畫法：路徑取樣成折線，每個字放在對應長度的點、轉到切線方向。
   打字機（s.chars）、透明、模糊、字距、外框照用；逐字動畫（ta）在路徑上不作用。 */
(function(){
  function poly(l,W,tw){const p=l.tp,R=Math.max(1,(p.r||35)/100*W),pts=[];let closed=false;
    if(p.k==='arc'||p.k==='circle'){const cy=p.k==='arc'?R:0;for(let i=0;i<=360;i++){const a=(90+i)*Math.PI/180;pts.push([R*Math.cos(a),cy+R*Math.sin(a)]);}closed=p.k==='circle';}
    else if(p.k==='smile'){for(let i=0;i<=360;i++){const a=(270-i)*Math.PI/180;pts.push([R*Math.cos(a),-R+R*Math.sin(a)]);}}
    else if(p.k==='wave'){const A=(p.amp==null?6:p.amp)/100*W,lam=Math.max(2,(p.wl||40)/100*W),half=Math.max(tw*.6,W*.2);for(let i=0;i<=240;i++){const x=-half+2*half*i/240;pts.push([x,A*Math.sin(2*Math.PI*x/lam)]);}}
    else if(p.k==='custom'&&Array.isArray(p.pts)&&p.pts.length>1){for(const q of p.pts)pts.push([q[0]*W,q[1]*W]);}
    else{pts.push([-W/2,0],[W/2,0]);}
    if(p.flip)pts.reverse();
    const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));return{pts,cum,L:cum[cum.length-1]||1,closed};}
  function at(P,d){const{pts,cum,L,closed}=P;if(closed){d=((d%L)+L)%L;}
    if(d<=0){const[a,b]=[pts[0],pts[1]],ang=Math.atan2(b[1]-a[1],b[0]-a[0]);return[a[0]+Math.cos(ang)*d,a[1]+Math.sin(ang)*d,ang];}
    if(d>=L){const a=pts[pts.length-2],b=pts[pts.length-1],ang=Math.atan2(b[1]-a[1],b[0]-a[0]),e=d-L;return[b[0]+Math.cos(ang)*e,b[1]+Math.sin(ang)*e,ang];}
    let lo=0,hi=cum.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<=d)lo=m;else hi=m;}const a=pts[lo],b=pts[hi],f=(d-cum[lo])/((cum[hi]-cum[lo])||1);return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,Math.atan2(b[1]-a[1],b[0]-a[0])];}
  window.aeTpDraw=function(l,s,t0,W){/* ctx 已經照圖層位置、旋轉、縮放、透明、模糊設好 */
    const px=l.size/100*W,txt=String(l.text).replace(/\n/g,' '),chs=[...txt];ctx.font=`${l.italic?'italic ':''}${l.weight} ${px}px ${l.font||FONT}`;if('letterSpacing' in ctx)ctx.letterSpacing='0px';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineJoin='round';
    const ls=(s.ls||0)/100*px,ws=chs.map(c=>ctx.measureText(c).width),tw=ws.reduce((a,b)=>a+b,0)+ls*Math.max(0,chs.length-1);
    const P=poly(l,W,tw),off=(val(l,'tpo',t0)||0)/100*P.L;let d=P.L*.5-tw/2+off;
    const show=s.chars<1?Math.ceil(chs.length*s.chars-1e-6):chs.length,base=px*.33/* 讓字的中間（不是底線）貼在路徑上 */;
    let hw=0,hh=0;
    for(let i=0;i<chs.length;i++){const w=ws[i],[x,y,a]=at(P,d+w/2);d+=w+ls;if(i>=show||chs[i]===' ')continue;
      ctx.save();ctx.translate(x,y);ctx.rotate(a);if(l.strokeW>0){ctx.lineWidth=l.strokeW/100*W*2;ctx.strokeStyle=l.stroke;ctx.strokeText(chs[i],0,base);}ctx.fillStyle=l.color;ctx.fillText(chs[i],0,base);ctx.restore();
      hw=Math.max(hw,Math.abs(x)+px/2);hh=Math.max(hh,Math.abs(y)+px/2);}
    return{w:hw*2,h:hh*2};};
  // 關鍵影格可以設 tpo
  const K=CMDS['key.set'],run1=K.run;K.params=K.params.replace('文字還有 ls 字距','文字還有 ls 字距、tpo 沿路徑位移 %');
  K.run=a=>{if(a.prop!=='tpo')return run1(a);const l=cmdLayer(a);if(l.type!=='text')throw new Error('tpo 只有文字圖層有');const t=R(num(a.t,0,C.dur,0)),arr=l.kf.tpo||(l.kf.tpo=[]),i=arr.findIndex(x=>Math.abs(x.t-t)<.5/C.fps),k={t,v:clamp(+a.value||0,-400,400),e:pick(a.ease,EASE,'inout')};if(i>=0)arr[i]=k;else arr.push(k);arr.sort((p,q)=>p.t-q.t);};
  const KINDS=[['','不要（一般排字）'],['arc','往上彎的弧線'],['smile','往下彎的弧線（微笑）'],['circle','繞一整圈'],['wave','波浪']];
  function setTp(l,a){if(a.path===''||a.path==='none'||a.path===null){delete l.tp;delete l.kf.tpo;l.tpo=0;return;}
    const tp={...(l.tp||{k:'arc',r:35,amp:6,wl:40})};if(a.path)tp.k=String(a.path);if(a.radius!=null)tp.r=clamp(+a.radius,2,200);if(a.amp!=null)tp.amp=clamp(+a.amp,-50,50);if(a.wavelength!=null)tp.wl=clamp(+a.wavelength,2,200);if(a.flip!=null)tp.flip=!!a.flip;
    if(Array.isArray(a.points)&&a.points.length>1){tp.k='custom';tp.pts=a.points.map(q=>[+q[0]/100-.5,+q[1]/100*C.h/C.w-.5*C.h/C.w]);}
    if(!KINDS.some(k=>k[0]===tp.k)&&tp.k!=='custom')throw new Error('path 可用：arc、smile、circle、wave，或給 points');l.tp=tp;if(a.offset!=null)l.tpo=clamp(+a.offset,-400,400);}
  reg('text.path','讓文字沿著路徑排（弧線、圓圈、波浪）','layer, path（arc 往上彎、smile 往下彎、circle 一整圈、wave 波浪、none 取消）, radius（半徑，畫面寬 %）, amp（波浪高 %）, wavelength（波長 %）, offset（沿路徑位移 %）, flip（反方向）, points（自己的路徑：[[x%,y%],…] 畫面座標，相對圖層位置）, run（true＝整段時間沿路徑跑一圈）',a=>{
    const l=cmdLayer(a);if(l.type!=='text')throw new Error('要選文字圖層');setTp(l,a);if(a.run&&l.tp){l.kf.tpo=[{t:R(l.in),v:l.tp.k==='circle'?0:-60,e:'linear'},{t:R(l.out),v:l.tp.k==='circle'?100:60,e:'linear'}];}return{tp:l.tp||null,offset:l.tpo||0};});
  // 屬性面板：文字圖層多一段「路徑文字」
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type!=='text')return;const P=$('#props');const box=el('div','tpBox');box.append(el('h4','','路徑文字（沿弧線、圓圈排）'));
    box.append(row('形狀',uiSel(()=>l.tp?l.tp.k:'',v=>{setTp(l,{path:v||'none'});commit();buildProps();},KINDS)));
    if(l.tp){if(l.tp.k!=='wave')box.append(row('半徑',uiRange(()=>l.tp.r||35,v=>{l.tp={...l.tp,r:v};},2,120,.5)));
      else{box.append(row('波浪高',uiRange(()=>l.tp.amp==null?6:l.tp.amp,v=>{l.tp={...l.tp,amp:v};},-30,30,.5)));box.append(row('波長',uiRange(()=>l.tp.wl||40,v=>{l.tp={...l.tp,wl:v};},5,150,1)));}
      box.append(row('沿路徑位移',uiRange(()=>val(l,'tpo',C.t)||0,v=>{if(l.kf.tpo&&l.kf.tpo.length)setProp(l,'tpo',v);else l.tpo=v;},-100,100,.5)));
      const b=el('div','btns');const run=el('button','','字沿著路徑跑');run.title='整段時間文字沿著路徑移動（做兩個關鍵影格，可以再改）';run.onclick=()=>{act('text.path',{layer:l.id,run:true});buildProps();};
      const fl=el('button','','反方向');fl.onclick=()=>{l.tp={...l.tp,flip:!l.tp.flip};commit();};const st=el('button','','停止跑');st.onclick=()=>{delete l.kf.tpo;commit();buildProps();};b.append(run,fl,st);box.append(b);}
    const ref=P.querySelector('.srow');P.insertBefore(box,P.children[2]||null);syncProps();};
})();
/* v161 表達式（用公式讓數值自己動，像 AE 的 expression）：l.ex={屬性:'公式'}，屬性：x y scale rot op rx ry z ls tpo。
   安全：不用 eval／new Function，自己寫的小解析器 `exParse()` 只認數字、字串、白名單變數和函式、+ - * / % ^ 比較 ?:，所以別人的專案檔不能塞程式。
   變數：time（t）、value（原本的值，含關鍵影格）、inPoint、outPoint、dur、index、width、height、fps、PI、E。
   函式：sin cos tan asin acos atan atan2 abs floor ceil round sqrt pow min max exp log sign clamp mod degrees radians、
   linear(t,a,b,v1,v2)／linear(t,v1,v2)、ease(同上，慢進慢出)、wiggle(每秒次數,幅度[,速度倍數])（＝原本的值加上晃動，固定亂數，匯出每次一樣）、
   noise(x)、random(a,b)（每一格不同，但固定）、loop('cycle'|'pingpong'|'continue')（關鍵影格結束後重複）。 */
(function(){
  const EXP=['x','y','scale','rot','op','rx','ry','z','ls','tpo'];
  function lex(s){const T=[];let i=0;while(i<s.length){const c=s[i];if(/\s/.test(c)){i++;continue;}
    if(c==='.'&&!/[0-9]/.test(s[i+1]||'')){T.push({k:'op',v:'.'});i++;continue;}if(/[0-9.]/.test(c)){let j=i;while(j<s.length&&/[0-9.eE]/.test(s[j])){if((s[j]==='e'||s[j]==='E')&&/[+-]/.test(s[j+1]))j++;j++;}const v=+s.slice(i,j);if(!isFinite(v))throw new Error('數字看不懂：'+s.slice(i,j));T.push({k:'n',v});i=j;continue;}
    if(/[A-Za-z_\u4e00-\u9fff]/.test(c)){let j=i;while(j<s.length&&/[A-Za-z0-9_\u4e00-\u9fff]/.test(s[j]))j++;T.push({k:'id',v:s.slice(i,j)});i=j;continue;}
    if(c==='"'||c==="'"){const j=s.indexOf(c,i+1);if(j<0)throw new Error('字串少了結尾引號');T.push({k:'s',v:s.slice(i+1,j)});i=j+1;continue;}
    const two=s.slice(i,i+2);if(['<=','>=','==','!=','**','&&','||'].includes(two)){T.push({k:'op',v:two==='**'?'^':two});i+=2;continue;}
    if('+-*/%^()<>,?:!'.includes(c)){T.push({k:'op',v:c});i++;continue;}if(c===';'&&i===s.length-1){i++;continue;}throw new Error('看不懂的符號：'+c);}return T;}
  const VARS=['time','t','value','inPoint','outPoint','dur','index','width','height','fps','PI','E'];
  const FN={sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,atan2:Math.atan2,abs:Math.abs,floor:Math.floor,ceil:Math.ceil,round:Math.round,sqrt:Math.sqrt,pow:Math.pow,min:Math.min,max:Math.max,exp:Math.exp,log:Math.log,sign:Math.sign,
    clamp:(v,a,b)=>Math.min(Math.max(v,Math.min(a,b)),Math.max(a,b)),mod:(a,b)=>((a%b)+b)%b,degrees:r=>r*180/Math.PI,radians:d=>d*Math.PI/180};
  const PN={x:'x',y:'y',scale:'scale',rot:'rot',op:'op',rx:'rx',ry:'ry',z:'z',ls:'ls',tpo:'tpo',rotation:'rot',opacity:'op',左右位置:'x',上下位置:'y',大小:'scale',旋轉:'rot',不透明:'op'};
  function exParse(src){const T=lex(String(src));let p=0;const refs=[];const peek=()=>T[p],eat=v=>{const t=T[p];if(!t||t.v!==v)throw new Error('這裡應該是「'+v+'」');p++;};
    const isOp=v=>T[p]&&T[p].k==='op'&&T[p].v===v;
    function expr(){return tern();}
    function tern(){const c=or();if(isOp('?')){p++;const a=expr();eat(':');const b=expr();return e=>c(e)?a(e):b(e);}return c;}
    function or(){let a=and();while(isOp('||')){p++;const l=a,r=and();a=e=>l(e)||r(e);}return a;}
    function and(){let a=cmp();while(isOp('&&')){p++;const l=a,r=cmp();a=e=>l(e)&&r(e);}return a;}
    function cmp(){let a=add();const t=peek();if(t&&t.k==='op'&&['<','>','<=','>=','==','!='].includes(t.v)){p++;const b=add(),o=t.v;const l=a;a=e=>{const x=l(e),y=b(e);return(o==='<'?x<y:o==='>'?x>y:o==='<='?x<=y:o==='>='?x>=y:o==='=='?x===y:x!==y)?1:0;};}return a;}
    function add(){let a=mul();while(isOp('+')||isOp('-')){const o=T[p++].v,l=a,r=mul();a=o==='+'?e=>l(e)+r(e):e=>l(e)-r(e);}return a;}
    function mul(){let a=un();while(isOp('*')||isOp('/')||isOp('%')){const o=T[p++].v,l=a,r=un();a=o==='*'?e=>l(e)*r(e):o==='/'?e=>l(e)/r(e):e=>l(e)%r(e);}return a;}
    function un(){if(isOp('-')){p++;const a=un();return e=>-a(e);}if(isOp('+')){p++;return un();}if(isOp('!')){p++;const a=un();return e=>a(e)?0:1;}return pw();}
    function pw(){const a=prim();if(isOp('^')){p++;const b=un();return e=>Math.pow(a(e),b(e));}return a;}
    function prim(){const t=T[p++];if(!t)throw new Error('公式沒寫完');if(t.k==='n'){const v=t.v;return()=>v;}if(t.k==='s'){const v=t.v;return()=>v;}
      if(t.k==='op'&&t.v==='('){const a=expr();eat(')');return a;}
      if(t.k==='id'){if(isOp('(')){p++;const args=[];if(!isOp(')')){args.push(expr());while(isOp(',')){p++;args.push(expr());}}eat(')');const n=t.v;
          if(n==='layer'){if(!args.length)throw new Error('layer() 裡要寫圖層名字，例：layer("標題").x');eat('.');const q=T[p++],k=q&&Object.hasOwn(PN,q.v)&&PN[q.v];if(!k)throw new Error('layer("名字") 後面要接 '+Object.keys(PN).slice(0,10).join('、'));const g=args[0],d=args[1]||(()=>0);refs.push(g);return e=>e.other(g(e),k,d(e));}
          if(Object.hasOwn(FN,n)){const f=FN[n];return e=>f(...args.map(a=>a(e)));}
          if(['linear','ease','wiggle','noise','random','loop','loopOut'].includes(n))return e=>e.fn[n==='loopOut'?'loop':n](...args.map(a=>a(e)));
          throw new Error('沒有這個函式：'+n);}
        const n=t.v==='t'?'time':t.v;if(n==='PI')return()=>Math.PI;if(n==='E')return()=>Math.E;if(!VARS.includes(t.v))throw new Error('沒有這個名稱：'+t.v);return e=>e[n];}
      throw new Error('這裡看不懂：'+t.v);}
    const f=expr();if(p<T.length)throw new Error('多了：'+T[p].v);f.refs=refs;return f;}
  window.exParse=exParse;
  // 平滑雜訊（固定亂數）
  const hash=(n)=>{n|=0;n=(n<<13)^n;return 1-((Math.imul(n,(Math.imul(Math.imul(n,n),15731)+789221)|0)+1376312589)&0x7fffffff)/1073741824;};
  const vnoise=(x,seed)=>{const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return hash(i+seed*7919)*(1-u)+hash(i+1+seed*7919)*u;};
  const seedOf=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)%100000;};
  const CACHE=new Map();function comp(src){let c=CACHE.get(src);if(!c){try{c={f:exParse(src)};}catch(e){c={err:e.message};}CACHE.set(src,c);if(CACHE.size>500)CACHE.delete(CACHE.keys().next().value);}return c;}
  const _val=val;let depth=0;const busy=new Set(),find=n=>typeof n==='number'?C.layers[C.layers.length-n]:C.layers.find(q=>q.name===n);
  val=function(l,k,t){const bk=l.id+'|'+k;/* 自己又繞回自己（甲跟乙、乙跟甲）就用原本的數值 */if(!l.ex||!l.ex[k]||busy.has(bk)||depth>24)return _val(l,k,t);const c=comp(l.ex[k]);const v=_val(l,k,t);if(c.err)return v;
    const seed=seedOf(l.id+'|'+k),kfs=l.kf[k]||[];
    const lin=(sm)=>(...a)=>{let [x,t0,t1,v0,v1]=a.length>=5?a:[a[0],0,1,a[1],a[2]];if(t1===t0)return x<t0?v0:v1;let q=Math.min(1,Math.max(0,(x-t0)/(t1-t0)));if(sm)q=q*q*(3-2*q);return v0+(v1-v0)*q;};
    const env={other:(n,kk,d)=>{const o=find(n);if(!o)return NaN;return val(o,kk,t-(+d||0));},time:t,value:v,inPoint:l.in,outPoint:l.out,dur:C.dur,index:C.layers.length-C.layers.indexOf(l),width:C.w,height:C.h,fps:C.fps,
      fn:{linear:lin(false),ease:lin(true),
        wiggle:(f,a,sp)=>{const x=t*(+f||1)*(sp||1);return v+(a||0)*(vnoise(x,seed)*.7+vnoise(x*2.1+13,seed+1)*.3);},
        noise:x=>vnoise(+x||0,seed),random:(a,b)=>{const r=(hash(Math.floor(t*C.fps)+seed*131)+1)/2;if(b==null){b=a==null?1:a;a=0;}return a+(b-a)*r;},
        loop:(type)=>{if(kfs.length<2)return v;const t0=kfs[0].t,t1=kfs[kfs.length-1].t,L=t1-t0;if(t<=t1||L<=0)return v;let tt;
          if(type==='pingpong'){const n=Math.floor((t-t0)/L),f=(t-t0)%L;tt=n%2?t1-f:t0+f;}else if(type==='continue'){const a=kfs[kfs.length-2],z=kfs[kfs.length-1],sl=(z.v-a.v)/((z.t-a.t)||1);return z.v+sl*(t-t1);}else tt=t0+((t-t0)%L);
          depth++;try{return _val(l,k,tt);}finally{depth--;}}}};
    let r;depth++;busy.add(bk);try{r=c.f(env);}catch(e){r=v;}finally{depth--;busy.delete(bk);}return typeof r==='number'&&isFinite(r)?r:v;};
  function exErr(src){const c=comp(src);if(c.err)return c.err;for(const g of c.f.refs||[]){let n;try{n=g({});}catch(e){continue;}if(!find(n))return'找不到叫「'+n+'」的圖層';}return'';}
  /* 圖層改名：公式裡的名字一起改（還有別層叫舊名字就不動） */let NM=new Map();const reName=()=>{const now=new Map(C.layers.map(l=>[l.id,l.name]));for(const[id,o]of NM){const n=now.get(id);if(n==null||n===o||[...now.values()].includes(o))continue;for(const l of C.layers)if(l.ex)for(const k in l.ex){const s=l.ex[k].replace(/layer\(\s*("|')(.*?)\1/g,(m,q,x)=>x===o?'layer("'+n.replace(/"/g,'')+'"':m);if(s!==l.ex[k])l.ex={...l.ex,[k]:s};}}NM=now;};
  const _cm=commit;commit=function(){try{reName();}catch(e){}return _cm.apply(this,arguments);};
  reg('layer.link','讓一個數值跟著別的圖層（可晚幾秒、可乘倍數）','layer, prop, to（圖層）, toProp（不給＝同一個）, delay 秒, mul 倍數, add 加多少',a=>{const l=cmdLayer(a),o=cmdLayer({layer:a.to}),k=String(a.prop||'x'),kk=String(a.toProp||k);if(o===l&&k===kk)throw new Error('不能跟著自己');if(!Object.hasOwn(PN,kk))throw new Error('toProp 可用：x y scale rot op rx ry z');const s='layer("'+String(o.name).replace(/"/g,'')+'"'+(+a.delay?', '+ +a.delay:'')+').'+kk+(a.mul!=null&&+a.mul!==1?' * '+ +a.mul:'')+(+a.add?' + '+ +a.add:'');return runCmd('layer.expression',{layer:l.id,prop:k,expr:s});});
  reg('layer.expression','用公式讓屬性自己動（表達式）','layer, prop（x y scale rot op rx ry z ls tpo）, expr（公式；空白＝拿掉）。例：wiggle(2,3)、value+time*90、loop("cycle")',a=>{
    const l=cmdLayer(a),k=String(a.prop||'');if(!EXP.includes(k))throw new Error('prop 可用：'+EXP.join('、'));const s=String(a.expr==null?'':a.expr).trim().slice(0,400);
    if(!s){if(l.ex){const e={...l.ex};delete e[k];l.ex=Object.keys(e).length?e:undefined;if(!l.ex)delete l.ex;}return{removed:k};}
    const er=exErr(s);if(er)throw new Error('公式有問題：'+er);l.ex={...(l.ex||{}),[k]:s};return{prop:k,expr:s,now:val(l,k,C.t)};});
  reg('layer.expressions','列出圖層的表達式','layer',a=>{const l=cmdLayer(a);return l.ex?{...l.ex}:{};});
  const NAMES={x:'左右位置',y:'上下位置',scale:'大小',rot:'旋轉',op:'不透明',rx:'上下翻轉',ry:'左右翻轉',z:'前後距離',ls:'字距',tpo:'沿路徑位移'};
  const PRE=[['輕輕晃動（手持感）',{x:'wiggle(1.5,1.2)',y:'wiggle(1.5,1.2)'}],['一直轉',{rot:'value+time*90'}],['左右擺動',{rot:'value+10*sin(time*2*PI)'}],['呼吸（變大變小）',{scale:'value*(1+0.06*sin(time*2*PI*0.6))'}],['上下飄',{y:'value+1.5*sin(time*2*PI*0.5)'}],['閃爍',{op:'value*(0.55+0.45*abs(sin(time*PI*3)))'}],['彈跳落下',{y:'value-30*abs(cos(time*PI*1.6))*exp(-2*(time-inPoint))'}]];
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='audio'||l.type==='camera')return;const P=$('#props');
    const box=el('div','exBox');box.append(el('h4','','表達式（用公式讓它自己動）'));
    const pre=el('div','btns');PRE.forEach(([n,m])=>{const b=el('button','',n);b.title=Object.entries(m).map(([k,v])=>NAMES[k]+'：'+v).join('\n');b.onclick=()=>{try{for(const[k,v]of Object.entries(m))runCmd('layer.expression',{layer:l.id,prop:k,expr:v});commit();buildProps();}catch(e){toast(e.message);}};pre.append(b);});box.append(pre);
    const ps=el('select');EXP.filter(k=>k!=='ls'&&k!=='tpo'||l.type==='text').forEach(k=>ps.append(new Option(NAMES[k]+((l.ex||{})[k]?' ●':''),k)));ps.value=box._k||'x';
    const inp=el('input');inp.type='text';inp.placeholder='例：wiggle(2,3) 或 value+time*90';inp.style.cssText='width:100%;font-family:ui-monospace,monospace;font-size:12px';const msg=el('div','');msg.style.cssText='font-size:11px;color:var(--mut,#999);min-height:14px';
    const show=()=>{inp.value=(l.ex||{})[ps.value]||'';msg.textContent='';msg.style.color='';};ps.onchange=()=>{show();ps.blur();};show();
    const ok=el('button','pri','套用');ok.onclick=()=>{try{const r=runCmd('layer.expression',{layer:l.id,prop:ps.value,expr:inp.value});commit();const k=ps.value;buildProps();}catch(e){msg.textContent=e.message;msg.style.color='#ff6b6b';}};
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'){ok.click();}e.stopPropagation();});
    const rm=el('button','','拿掉');rm.onclick=()=>{runCmd('layer.expression',{layer:l.id,prop:ps.value,expr:''});commit();buildProps();};
    box.append(row('屬性',ps),inp,msg);const lk=el('button','','跟著別的圖層…');lk.title='例：陰影跟著標題動、第二個字晚 0.2 秒跟上';lk.onclick=async()=>{const L=C.layers.filter(q=>q!==l&&q.type!=='audio').reverse();if(!L.length)return toast('還沒有別的圖層');const v=await(window.rabyChoose)('「'+NAMES[ps.value]+'」要跟著哪一層？',L.map(q=>[String(q.id),q.name]));if(v==null)return;const d=await rabyAsk('晚幾秒跟上？（0＝同時，0.2＝慢一點點）','0');if(d==null)return;try{runCmd('layer.link',{layer:l.id,prop:ps.value,to:+v,delay:+d||0});commit();buildProps();}catch(e){toast(e.message);}};
    const bt=el('div','btns');bt.append(ok,lk,rm);box.append(bt);
    const list=el('div','');list.style.cssText='font-size:11px;color:var(--mut,#999)';if(l.ex)for(const[k,v]of Object.entries(l.ex)){const d=el('div','',NAMES[k]+'：'+v);if(exErr(v)){d.style.color='#ff6b6b';}list.append(d);}
    const help=el('div','');help.style.cssText='font-size:11px;color:var(--mut,#999)';help.textContent='可用：time、value、wiggle(次數,幅度)、sin、cos、linear、ease、loop("cycle")、random、layer("圖層名字",晚幾秒).x。位置的單位是畫面 %，旋轉是度。';box.append(list,help);P.append(box);};
})();
/* v167 影片圖層的速度、倒著播、定格、時間重新對應：l.spd（0.1-8）、l.rev、l.tr=[{t（合成秒數）,v（素材秒數）}]（2 點以上，點之間直線、前後停住）。
   v154 的 vt()／syncMedia／mix 透過 window.aeVT／aeSpd／aeMixBuf 掛進來。預覽：一般速度用 playbackRate；倒著播、時間重新對應每格跳到那一格（會比較不順）。
   聲音：變速時音調不變（l.pitch==='shift' 才跟著變）；倒著播聲音也倒著；時間重新對應的聲音照曲線快慢播（音調跟著變），停住的地方沒聲音。 */
(function(){
  const spdOf=l=>Math.max(.1,Math.min(8,+l.spd||1));
  /* l.trS＝速度平順變化：點跟點之間用單調的三次曲線接（不會倒退、不會衝過頭） */
  const sl=(tr,i)=>(tr[i+1].v-tr[i].v)/Math.max(1e-6,tr[i+1].t-tr[i].t),tan=(tr,i)=>{if(!i)return sl(tr,0);if(i===tr.length-1)return sl(tr,i-1);const a=sl(tr,i-1),b=sl(tr,i);if(a*b<=0)return 0;const h0=tr[i].t-tr[i-1].t,h1=tr[i+1].t-tr[i].t,w1=2*h1+h0,w2=h1+2*h0;return(w1+w2)/(w1/a+w2/b);};
  window.aeVT=function(l,t){const tr=l.tr;if(tr&&tr.length>=2){if(t<=tr[0].t)return tr[0].v;for(let i=1;i<tr.length;i++)if(t<=tr[i].t){const a=tr[i-1],b=tr[i],h=b.t-a.t,k=h>0?(t-a.t)/h:1;if(l.trS&&tr.length>2&&h>0){const m0=tan(tr,i-1),m1=tan(tr,i),k2=k*k,k3=k2*k;return a.v*(2*k3-3*k2+1)+b.v*(3*k2-2*k3)+h*(m0*(k3-2*k2+k)+m1*(k3-k2));}return a.v+(b.v-a.v)*k;}return tr[tr.length-1].v;}
    const sp=spdOf(l);if(l.rev)return (l.vin||0)+(l.out-t)*sp;return (l.vin||0)+(t-l.in)*sp;};
  window.aeSpd=l=>(l.tr&&l.tr.length>=2)||l.rev?0:spdOf(l);
  /* 這一刻的速度（預覽時影片、聲音元件照這個播） */
  window.aeRate=(l,t)=>{if(!(l.tr&&l.tr.length>=2))return window.aeSpd(l);const d=.02,r=(window.aeVT(l,t+d)-window.aeVT(l,t-d))/(2*d);return r>.0625&&r<=8?r:0;};
  /* 時間重新對應的聲音：一點一點照曲線取（音調跟著速度變，停住的地方沒有聲音） */
  function warp(l,ab,ctx){const sr=ctx.sampleRate,n=Math.max(1,Math.ceil((l.out-l.in)*sr)),r=ctx.createBuffer(ab.numberOfChannels,n,sr),ST=128,m=Math.ceil(n/ST)+2,V=new Float64Array(m);for(let i=0;i<m;i++)V[i]=window.aeVT(l,l.in+i*ST/sr)*ab.sampleRate;const full=ST*ab.sampleRate/sr;let g=0;
    for(let c=0;c<ab.numberOfChannels;c++){const s=ab.getChannelData(c),d=r.getChannelData(c);g=0;for(let i=0;i<n;i++){const k=i/ST|0,f=i/ST-k,p=V[k]+(V[k+1]-V[k])*f,sp=Math.abs(V[k+1]-V[k])/full,want=sp<.03?0:1;g+=(want-g)*.004;const q=Math.floor(p),u=p-q;if(q>=0&&q+1<s.length)d[i]=(s[q]*(1-u)+s[q+1]*u)*g;}}return{ab:r,at:1};}
  /* 變速但音調不變（l.pitch==='shift' 才跟著變高變低） */
  function keep(l,ab,ctx){const sp=spdOf(l),sr=ab.sampleRate,a=Math.max(0,Math.min(ab.length-1,Math.round((l.rev?ab.duration-(l.vin||0)-(l.out-l.in)*sp:l.vin||0)*sr))),b=Math.min(ab.length,a+Math.ceil((l.out-l.in)*sp*sr));if(b-a<sr*.05)return null;
    const o=rabyAud.stretch(Array.from({length:ab.numberOfChannels},(_,i)=>ab.getChannelData(i).subarray(a,b)),sr,sp),r=ctx.createBuffer(o.length,o[0].length,sr);o.forEach((d,i)=>r.copyToChannel(d,i));return{ab:r,at:1};}
  window.aeMixBuf=function(l,ab,ctx){if(l.tr&&l.tr.length>=2)return warp(l,ab,ctx);const kp=l.pitch!=='shift'&&spdOf(l)!==1;if(!l.rev)return kp?keep(l,ab,ctx)||undefined:undefined;const R=rever(l,ab,ctx);return kp?keep(l,R.ab,ctx)||R:R;};
  const rever=function(l,ab,ctx){if(l._abr&&l._abrSrc===ab)return{ab:l._abr};
    const r=ctx.createBuffer(ab.numberOfChannels,ab.length,ab.sampleRate);for(let c=0;c<ab.numberOfChannels;c++){const s=ab.getChannelData(c),d=r.getChannelData(c),n=s.length;for(let i=0;i<n;i++)d[i]=s[n-1-i];}l._abr=r;l._abrSrc=ab;return{ab:r};};
  const media=l=>!!(l.vid||l.aud||l.pc);/* 預合成也算 */
  function fitOut(l){const sp=spdOf(l),want=l.in+Math.max(.1,aeLen(l)-(l.vin||0))/sp;const o=Math.min(C.dur,R(want));const cut=want>C.dur+.01;l.out=Math.max(l.in+.1,o);return cut;}
  /* 剪過的只留原來那一段（長度照速度變），沒剪尾巴的一路播到素材結束 */
  function setSpeed(l,v,rev){if(!media(l))throw new Error('這層不是影片、聲音或預合成');const o=spdOf(l),span=(l.out-l.in)*o,full=l.tr||(l.vin||0)+span>=aeLen(l)-.05||l.out>=C.dur-.01;l.tr=null;
    if(v!=null)l.spd=num(v,.1,8,1);const back=rev!=null&&!!rev!==!!l.rev;if(rev!=null)l.rev=!!rev;if(v==null&&back)return false;if(full)return fitOut(l);const w=l.in+span/spdOf(l);l.out=Math.min(C.dur,R(w));if(l.rev&&w>C.dur)l.vin=(l.vin||0)+(w-C.dur)*spdOf(l);return w>C.dur+.01;}
  function freeze(l,at){if(!l.vid&&!l.pc)throw new Error('只有影片圖層和預合成可以定格');const t=at!=null?+at:C.t;const v=Math.max(0,Math.min(aeLen(l)-(l.pc?1e-4:.04),window.aeVT(l,Math.max(l.in,Math.min(l.out-.001,t)))));l.tr=[{t:l.in,v},{t:l.out,v}];return v;}
  function remap(l,keys){if(!media(l))throw new Error('這層不是影片、聲音或預合成');if(!keys||!keys.length){l.tr=null;return 0;}const k=keys.map(x=>Array.isArray(x)?{t:+x[0],v:+x[1]}:{t:+x.t,v:+x.v}).filter(x=>isFinite(x.t)&&isFinite(x.v)).map(x=>({t:x.t,v:Math.max(0,Math.min(aeLen(l),x.v))})).sort((a,b)=>a.t-b.t);
    if(k.length<2)throw new Error('時間重新對應至少要 2 個點');l.tr=k;return k.length;}
  function keyHere(l){const t=Math.max(l.in,Math.min(l.out,C.t)),v=window.aeVT(l,t);let k=l.tr&&l.tr.length>=2?l.tr.map(x=>({...x})):[{t:l.in,v:window.aeVT(l,l.in)},{t:l.out,v:window.aeVT(l,l.out)}];k=k.filter(x=>Math.abs(x.t-t)>1e-3);k.push({t,v});k.sort((a,b)=>a.t-b.t);l.tr=k;return k.length;}
  reg('layer.speed','影片／聲音圖層、預合成改速度或倒著播（長度會跟著變）','layer, speed（0.1-8，1＝原速）, reverse（true／false）',a=>{const l=cmdLayer(a);const cut=setSpeed(l,a.speed,a.reverse);return{speed:spdOf(l),reverse:!!l.rev,out:l.out,cut};});
  reg('layer.freeze','影片、預合成定格：整段都停在某一格','layer, at（合成的第幾秒，預設播放頭）',a=>{const l=cmdLayer(a);return{media:freeze(l,a.at)};});
  reg('layer.timeRemap','時間重新對應：指定「合成第幾秒＝素材第幾秒」，中間直線變速（可做慢動作、倒帶、停格）','layer, keys（[[合成秒,素材秒],…]，空陣列＝取消）, here（true＝在播放頭加一點）',a=>{const l=cmdLayer(a);if(a.here)return{points:keyHere(l)};return{points:remap(l,a.keys)};});
  // 屬性面板：影片段落加一塊
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!media(l))return;const P=$('#props');const box=el('div','spdBox');
    const h=[...P.querySelectorAll('h4')].find(x=>x.textContent==='影片'||x.textContent.startsWith('聲音：'));
    const s=el('select');[[.25,'0.25 倍（很慢）'],[.5,'0.5 倍（慢動作）'],[.75,'0.75 倍'],[1,'1 倍（原速）'],[1.5,'1.5 倍'],[2,'2 倍'],[4,'4 倍（快轉）'],[8,'8 倍']].forEach(([v,t])=>{const o=el('option','',t);o.value=v;s.append(o);});
    const cur=spdOf(l);if(![...s.options].some(o=>+o.value===cur)){const o=el('option','',cur+' 倍');o.value=cur;s.append(o);}s.value=String(cur);s.disabled=!!(l.tr&&l.tr.length>=2);
    s.onchange=()=>{const cut=setSpeed(l,+s.value,null);s.blur();commit();refresh();if(cut)toast('變慢後超過合成長度，後面被切掉了（可以把合成加長）');};
    box.append(row('速度',s));
    const rv=el('input');rv.type='checkbox';rv.checked=!!l.rev;rv.disabled=s.disabled;rv.onchange=()=>{setSpeed(l,null,rv.checked);commit();refresh();};const lb=el('label','');lb.append(rv,' 倒著播');box.append(row('',lb));
    if(l.vid||l.pc){const bs=el('div','srow');const fz=el('button','','定格在這一格');fz.title='整段都停在播放頭這一格的畫面';fz.onclick=()=>{try{freeze(l);commit();refresh();toast('已定格；要恢復按「恢復正常播放」');}catch(e){toast(e.message);}};
      const kh=el('button','','◆ 在播放頭記時間點');kh.title='時間重新對應：記下這一刻對到素材第幾秒，之後到別的時間改「素材第幾秒」，中間會自動變速';kh.onclick=()=>{keyHere(l);commit();refresh();};bs.append(fz,kh);box.append(bs);}
    if(l.tr&&l.tr.length>=2){const t=Math.max(l.in,Math.min(l.out,C.t));const k=l.tr.find(x=>Math.abs(x.t-t)<.5/(C.fps||30));
      if(k){box.append(row('這一點對到素材第幾秒',uiNum(()=>R(k.v),v=>{k.v=Math.max(0,Math.min(aeLen(l),v));l.tr=[...l.tr];},.05)));}
      const info=el('div','',`時間重新對應：${l.tr.length} 個點`+(l.tr.length===2&&Math.abs(l.tr[0].v-l.tr[1].v)<1e-3?'（定格）':''));if(window.aeSlow)box.append(aeSlow.curve(l));info.style.cssText='color:var(--mut);font-size:11px;margin:4px 0';box.append(info);
      const off=el('button','','恢復正常播放');off.onclick=()=>{l.tr=null;delete l.trS;commit();refresh();};box.append(row('',off));}
    else if(cur!==1){const k=el('input');k.type='checkbox';k.id='aePitch';k.checked=l.pitch!=='shift';k.onchange=()=>{if(k.checked)delete l.pitch;else l.pitch='shift';commit();};const q=el('label','');q.title='不勾的話，快轉聲音會變尖、放慢會變低沉';q.append(k,' 改速度時保持音調');box.append(row('',q));}
    if(l.vid&&window.aeSlow)box.append(aeSlow.check(l));
    if(l.pc){box.id='aePcSpd';P.append(box);syncProps();return;}
    if(h){let n=h.nextSibling;const stop=x=>!x||x.tagName==='H4';while(n&&!stop(n.nextSibling))n=n.nextSibling;(n||h).after(box);}else P.append(box);syncProps();};
  {const st=document.createElement('style');st.textContent='.spdBox .srow select{flex:1}';document.head.append(st);}
})();
/* v229 漸層填色（像形狀的漸層填色、文字漸層）：l.gf={c1,c2,c3（可空）,ang（度）,type lin/rad,mid（0-100 中間色位置）,op（0-100）,p 預設名}。
   放在 v175 效果前面（所以投影、光暈不會被染色），這層先畫在清空的畫面上，source-atop 畫漸層（只蓋在有東西的地方，透明度照原本），再把原本畫面墊回去。 */
(function(){
  const keep=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const PRE={gold:['金屬金',{c1:'#fff2b0',c2:'#b8862b',c3:'#f7d774',ang:90,type:'lin',mid:50}],silver:['金屬銀',{c1:'#ffffff',c2:'#8a929c',c3:'#e3e7ec',ang:90,type:'lin',mid:50}],sunset:['夕陽',{c1:'#ffd36e',c2:'#ff3d7f',ang:0,type:'lin'}],neon:['霓虹',{c1:'#00e5ff',c2:'#ff2bd6',ang:0,type:'lin'}],ocean:['海洋',{c1:'#7ef0ff',c2:'#1849d6',ang:90,type:'lin'}],fire:['火焰',{c1:'#fff35c',c2:'#ff2a00',c3:'#ff9500',ang:90,type:'lin',mid:45}],glow:['中間亮',{c1:'#ffffff',c2:'#ff4d8d',type:'rad'}],mint:['薄荷',{c1:'#d9fff2',c2:'#2bb58a',ang:45,type:'lin'}]};
  function grad(l,bb){const g0=l.gf,A=((g0.ang??90)+(bb.rot||0)*180/Math.PI)*Math.PI/180,ca=Math.cos(A),sa=Math.sin(A),w=bb.w,h=bb.h;let g;
    if(g0.type==='rad'){g=ctx.createRadialGradient(bb.x,bb.y,0,bb.x,bb.y,Math.max(4,Math.hypot(w,h)/2));}
    else{const D=Math.max(2,(Math.abs(w*ca)+Math.abs(h*sa))/2);/* ang 90＝由上往下，0＝由左往右 */g=ctx.createLinearGradient(bb.x-ca*D,bb.y-sa*D,bb.x+ca*D,bb.y+sa*D);}
    g.addColorStop(0,g0.c1||'#ffffff');if(g0.c3)g.addColorStop(Math.min(.98,Math.max(.02,(g0.mid??50)/100)),g0.c3);g.addColorStop(1,g0.c2||'#000000');return g;}
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.gf||t0<l.in||t0>=l.out||!(l.type==='text'||l.type==='shape')||l.nul)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const prev=l._bb,r=_dl.apply(this,arguments),bb=l._bb||prev;
    if(bb&&bb.w>0){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=Math.min(1,(l.gf.op??100)/100);ctx.fillStyle=grad(l,bb);ctx.fillRect(0,0,cv.width,cv.height);ctx.restore();}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();return r;};
  const hex=v=>/^#[0-9a-f]{3,8}$/i.test(String(v||''))?v:null;
  function setGF(l,a){if(a.off||a.preset==='none'){delete l.gf;return null;}let g={...(l.gf||{c1:'#ffffff',c2:l.type==='text'?(l.color||'#ff4d8d'):(l.fill||'#ff4d8d'),ang:90,type:'lin'})};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));g={...p[1],p:a.preset};}
    if(a.color1)g.c1=hex(a.color1)||g.c1;if(a.color2)g.c2=hex(a.color2)||g.c2;if(a.color3!==undefined)g.c3=a.color3?hex(a.color3):undefined;if(a.angle!=null)g.ang=((+a.angle%360)+360)%360;if(a.type)g.type=a.type==='radial'||a.type==='rad'?'rad':'lin';if(a.mid!=null)g.mid=clamp(+a.mid,2,98);if(a.opacity!=null)g.op=clamp(+a.opacity,0,100);
    if(!g.c3)delete g.c3;l.gf=g;return g;}
  reg('layer.gradient','漸層填色（文字、形狀）：金屬字、夕陽漸層、霓虹','layer, preset（gold／silver／sunset／neon／ocean／fire／glow／mint／none）, color1, color2, color3（中間色，空字串＝拿掉）, angle（度，90＝上到下、0＝左到右）, type（linear／radial）, mid（中間色位置 %）, opacity, off',a=>{const l=cmdLayer(a);if(!l||!(l.type==='text'||l.type==='shape')||l.nul)throw new Error('漸層填色只能用在文字或形狀圖層');return setGF(l,a);});
  window.aeGrad={PRE,setGF};
})();
/* v389 顏色效果（像動畫軟體的「色調、三色調、填色、色階、反轉、黑白」效果，做法自己寫）：
   `l.cfx={lv:{ib,iw,g,ob,ow}（色階 0-255、g 中間調 0.1-9.99）,bw,tint:{c1,c2}（暗→c1、亮→c2）,tri:{c1,c2,c3}（暗、中、亮）,fill:'#色碼',inv,amt（0-100 強度）,p 預設名}`（換新物件）。
   做成一個 SVG 濾鏡（色階→黑白→色調／三色調→填色→反轉，最後照強度跟原本混合），canvas 的 ctx.filter=url(#id) 套在這層上；
   放在 v175 效果前面，所以投影、光暈不會被染色。預覽和匯出一樣。 */
(function(){
  const NS='http://www.w3.org/2000/svg';let host=null;const made=new Map();
  const hx=v=>{const h=String(v||'#000').replace('#',''),f=h.length===3?h.split('').map(x=>x+x).join(''):h.padEnd(6,'0');return[0,2,4].map(i=>parseInt(f.slice(i,i+2),16)/255);};
  const tab=a=>a.map(v=>Math.max(0,Math.min(1,v)).toFixed(4)).join(' ');
  function lvTab(lv){const o=[];for(let i=0;i<=32;i++){let x=i/32;x=(x*255-(lv.ib??0))/Math.max(1,(lv.iw??255)-(lv.ib??0));x=Math.max(0,Math.min(1,x));x=Math.pow(x,1/(lv.g||1));o.push(((lv.ob??0)+x*((lv.ow??255)-(lv.ob??0)))/255);}return o;}
  function ramp(cs){/* 依亮度 0-1 對到 2 或 3 個顏色，33 點 */const P=cs.map(hx),o=[[],[],[]];for(let i=0;i<=32;i++){const x=i/32,s=x*(P.length-1),k=Math.min(P.length-2,Math.floor(s)),f=s-k;for(let c=0;c<3;c++)o[c].push(P[k][c]+(P[k+1][c]-P[k][c])*f);}return o;}
  function key(f){return JSON.stringify([f.lv,f.bw,f.tint,f.tri,f.fill,f.inv,f.amt??100]);}
  const on=f=>f&&(f.lv||f.bw||f.tint||f.tri||f.fill||f.inv)&&(f.amt??100)>0;
  function url(f){const k=key(f);if(made.has(k))return made.get(k);
    if(!host){host=document.createElementNS(NS,'svg');host.setAttribute('width','0');host.setAttribute('height','0');host.style.cssText='position:absolute;width:0;height:0;overflow:hidden';document.body.append(host);}
    const id='aeCfx'+made.size,F=document.createElementNS(NS,'filter');F.id=id;F.setAttribute('color-interpolation-filters','sRGB');F.setAttribute('x','0');F.setAttribute('y','0');F.setAttribute('width','1');F.setAttribute('height','1');F.setAttribute('filterUnits','objectBoundingBox');
    let s='',last='SourceGraphic',n=0;const nx=()=>'r'+(n++);
    const ct=(rgb,inp)=>{const r=nx();s+=`<feComponentTransfer in="${inp}" result="${r}">`+['R','G','B'].map((c,i)=>`<feFunc${c} type="table" tableValues="${tab(rgb[i])}"/>`).join('')+`</feComponentTransfer>`;return r;};
    if(f.lv){const t=lvTab(f.lv);last=ct([t,t,t],last);}
    if(f.bw||f.tint||f.tri){const r=nx();s+=`<feColorMatrix in="${last}" type="matrix" values=".2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  .2126 .7152 .0722 0 0  0 0 0 1 0" result="${r}"/>`;last=r;}
    if(f.tri)last=ct(ramp([f.tri.c1||'#000000',f.tri.c2||'#808080',f.tri.c3||'#ffffff']),last);else if(f.tint)last=ct(ramp([f.tint.c1||'#000000',f.tint.c2||'#ffffff']),last);
    if(f.fill){const c=hx(f.fill),a=nx(),b=nx();s+=`<feFlood flood-color="rgb(${c.map(v=>Math.round(v*255)).join(',')})" result="${a}"/><feComposite in="${a}" in2="${last}" operator="in" result="${b}"/>`;last=b;}
    if(f.inv)last=ct([[1,0],[1,0],[1,0]],last);
    const A=Math.max(0,Math.min(1,(f.amt??100)/100));if(A<1){const r=nx();s+=`<feComposite in="${last}" in2="SourceGraphic" operator="arithmetic" k1="0" k2="${A}" k3="${(1-A).toFixed(4)}" k4="0" result="${r}"/>`;last=r;}
    F.innerHTML=s;host.append(F);const u='url(#'+id+')';made.set(k,u);return u;}
  const keep=document.createElement('canvas'),Ac=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const ok=l=>l&&on(l.cfx)&&l.type!=='camera'&&l.type!=='audio'&&!l.nul&&!l.adj;
  const _dl=drawLayer;drawLayer=function(l,t0){if(!ok(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();
    const r=_dl.apply(this,arguments),bb=l._bb;fit(Ac);const ax=Ac.getContext('2d');ax.setTransform(1,0,0,1,0,0);ax.globalCompositeOperation='copy';ax.drawImage(cv,0,0);ax.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='copy';ctx.drawImage(keep,0,0);ctx.globalCompositeOperation='source-over';ctx.filter=url(l.cfx);ctx.drawImage(Ac,0,0);ctx.restore();l._bb=bb;return r;};
  const PRE={none:['不要',null],bw:['黑白',{bw:1}],sepia:['老照片（棕褐）',{tint:{c1:'#2a1a0e',c2:'#f4e2c4'}}],duoBlue:['雙色調 藍',{tint:{c1:'#0b1d51',c2:'#7fe3ff'}}],duoPink:['雙色調 粉紫',{tint:{c1:'#2b0b3f',c2:'#ff8fc7'}}],tealOrange:['三色調 青橙',{tri:{c1:'#06232b',c2:'#2f7f86',c3:'#ffc27a'}}],gold:['三色調 金',{tri:{c1:'#1d1205',c2:'#a6742a',c3:'#fff2c4'}}],neon:['霓虹（反轉＋色調）',{inv:1,tint:{c1:'#12002b',c2:'#00f0ff'}}],white:['全部變白（Logo 反白）',{fill:'#ffffff'}],black:['全部變黑（剪影）',{fill:'#000000'}],punch:['加對比（色階）',{lv:{ib:20,iw:235,g:1}}],fade:['褪色（色階）',{lv:{ob:30,ow:235,g:1.05}}],invert:['反轉',{inv:1}]};
  const hex=v=>/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(v||''))?v:null;
  function setCfx(l,a){if(a.off||a.preset==='none'){delete l.cfx;return null;}let f=JSON.parse(JSON.stringify(l.cfx||{}));
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));f={...JSON.parse(JSON.stringify(p[1])),p:a.preset};}
    const bad=n=>{throw new Error(n+' 要是色碼，例如 #ff4d8d');},C=(v,n)=>hex(v)||bad(n);
    if(a.tint!==undefined){if(!a.tint)delete f.tint;else{f.tint={c1:C(a.tint[0]??a.tint.c1,'tint 暗部'),c2:C(a.tint[1]??a.tint.c2,'tint 亮部')};delete f.tri;}delete f.p;}
    if(a.tritone!==undefined){if(!a.tritone)delete f.tri;else{const t=a.tritone;f.tri={c1:C(t[0]??t.c1,'tritone 暗部'),c2:C(t[1]??t.c2,'tritone 中間'),c3:C(t[2]??t.c3,'tritone 亮部')};delete f.tint;}delete f.p;}
    if(a.fill!==undefined){if(!a.fill)delete f.fill;else f.fill=C(a.fill,'fill');delete f.p;}
    if(a.levels!==undefined){if(!a.levels)delete f.lv;else{const v=a.levels,lv={ib:clamp(+(v.inBlack??v.ib??0),0,254),iw:clamp(+(v.inWhite??v.iw??255),1,255),g:clamp(+(v.gamma??v.g??1),.1,9.99),ob:clamp(+(v.outBlack??v.ob??0),0,255),ow:clamp(+(v.outWhite??v.ow??255),0,255)};if(lv.iw<=lv.ib)throw new Error('色階的白色輸入要比黑色輸入大');f.lv=lv;}delete f.p;}
    if(a.bw!=null){a.bw?f.bw=1:delete f.bw;delete f.p;}if(a.invert!=null){a.invert?f.inv=1:delete f.inv;delete f.p;}if(a.amount!=null)f.amt=clamp(+a.amount,0,100);
    if(!(f.lv||f.bw||f.tint||f.tri||f.fill||f.inv)){delete l.cfx;return null;}l.cfx=f;return f;}
  reg('layer.colorFx','顏色效果：色調、三色調、填色、色階、反轉、黑白（雙色調海報、Logo 反白、剪影）','layer, preset（'+Object.keys(PRE).join('／')+'）, tint [暗,亮], tritone [暗,中,亮], fill 色碼（""＝拿掉）, levels {inBlack,inWhite,gamma,outBlack,outWhite}（null＝拿掉）, bw, invert, amount（強度 0-100）, off',a=>{a=a||{};const l=cmdLayer(a);if(!l||l.type==='camera'||l.type==='audio'||l.nul||l.adj)throw new Error('顏色效果要用在文字、形狀、圖片或影片圖層');C._lbl='顏色效果';return setCfx(l,a);});
  window.aeColorFx={PRE,setCfx,url};
})();
/* v175 圖層效果和混合模式（像動畫軟體的「投影、外光暈、色彩校正、混合模式」，做法自己寫）：
   `l.fx={sh:{c,dist,ang,blur,op},gl:{c,r,amt},cc:{br,ct,sa,hue}}`、`l.bm`（混合模式，canvas globalCompositeOperation 名稱）。
   drawLayer 最外層包一層：畫面先存起來→清空→照常畫這層（所以遮罩、3D、動態模糊、父子都照用）→ 把這層當成一張圖，用 canvas filter（亮度對比飽和色相、drop-shadow 光暈和投影）和混合模式疊回去。
   距離、模糊以 1920 寬為準照畫面縮放。效果數值從 v468 起可以做關鍵影格。 */
(function(){
  const BM=[['source-over','一般'],['multiply','色彩增值（變暗）'],['screen','濾色（變亮）'],['overlay','覆蓋'],['soft-light','柔光'],['hard-light','實光'],['color-dodge','加亮顏色'],['color-burn','加深顏色'],['lighter','相加（發光）'],['darken','變暗'],['lighten','變亮'],['difference','差異化'],['hue','色相'],['saturation','飽和度'],['color','顏色'],['luminosity','明度']];
  const keep=document.createElement('canvas'),A=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const rgba=(hex,a)=>{const h=String(hex||'#000').replace('#',''),f=h.length===3?h.split('').map(x=>x+x).join(''):h.padEnd(6,'0');return`rgba(${parseInt(f.slice(0,2),16)},${parseInt(f.slice(2,4),16)},${parseInt(f.slice(4,6),16)},${a})`;};
  function filterOf(l){const f=l.fx||{},k=cv.width/1920,out=[];const cc=f.cc;if(cc){if(cc.br&&cc.br!==100)out.push(`brightness(${cc.br}%)`);if(cc.ct&&cc.ct!==100)out.push(`contrast(${cc.ct}%)`);if(cc.sa!=null&&cc.sa!==100)out.push(`saturate(${cc.sa}%)`);if(cc.hue)out.push(`hue-rotate(${cc.hue}deg)`);}
    const g=f.gl;if(g&&g.amt>0){const n=Math.max(1,Math.min(4,Math.round(g.amt/25))),r=Math.max(1,(g.r||20)*k);for(let i=0;i<n;i++)out.push(`drop-shadow(0 0 ${(r*(i+1)/n).toFixed(1)}px ${rgba(g.c||'#ffffff',Math.min(1,g.amt/100*1.2))})`);}
    const s=f.sh;if(s&&s.op>0){const a=(s.ang??135)*Math.PI/180,d=(s.dist??12)*k;out.push(`drop-shadow(${(Math.cos(a)*d).toFixed(1)}px ${(Math.sin(a)*d).toFixed(1)}px ${((s.blur??14)*k).toFixed(1)}px ${rgba(s.c||'#000000',s.op/100)})`);}
    return out.join(' ');}
  const on=l=>l&&l.type!=='camera'&&l.type!=='audio'&&((l.bm&&l.bm!=='source-over')||!!filterOf(l));
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();
    const r=_dl.apply(this,arguments),bb=l._bb;fit(A);const ax=A.getContext('2d');ax.setTransform(1,0,0,1,0,0);ax.globalCompositeOperation='copy';ax.drawImage(cv,0,0);ax.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='copy';ctx.drawImage(keep,0,0);ctx.globalCompositeOperation=l.bm||'source-over';const fs=filterOf(l);if(fs)ctx.filter=fs;ctx.drawImage(A,0,0);ctx.restore();l._bb=bb;return r;};
  window.aeFxFilter=filterOf;
  const PRE={none:null,soft:{sh:{c:'#000000',dist:10,ang:120,blur:24,op:45}},hard:{sh:{c:'#000000',dist:8,ang:135,blur:0,op:70}},long:{sh:{c:'#000000',dist:40,ang:135,blur:30,op:40}},
    glow:{gl:{c:'#ffffff',r:24,amt:70}},neon:{gl:{c:'#22d3ee',r:18,amt:100}},warm:{gl:{c:'#ffb347',r:40,amt:60}}};
  function setFx(l,a){let f={...(l.fx||{})};if(a.reset){f={};delete l.bm;}
    if(a.preset){if(!(a.preset in PRE))throw new Error('沒有這個效果：'+a.preset+'（可用 '+Object.keys(PRE).join('、')+'）');if(a.preset==='none')f={};else Object.assign(f,JSON.parse(JSON.stringify(PRE[a.preset])));}
    const num=(v,lo,hi)=>v==null||!isFinite(+v)?undefined:Math.max(lo,Math.min(hi,+v));
    if(a.shadow===false)delete f.sh;else if(a.shadow&&typeof a.shadow==='object'){const s=a.shadow;f.sh={c:s.color||(f.sh&&f.sh.c)||'#000000',dist:num(s.distance,0,400)??(f.sh?f.sh.dist:12),ang:num(s.angle,-360,360)??(f.sh?f.sh.ang:135),blur:num(s.blur,0,200)??(f.sh?f.sh.blur:14),op:num(s.opacity,0,100)??(f.sh?f.sh.op:50)};}
    if(a.glow===false)delete f.gl;else if(a.glow&&typeof a.glow==='object'){const g=a.glow;f.gl={c:g.color||(f.gl&&f.gl.c)||'#ffffff',r:num(g.size,1,300)??(f.gl?f.gl.r:24),amt:num(g.amount,0,100)??(f.gl?f.gl.amt:70)};}
    if(a.color===false)delete f.cc;else if(a.color&&typeof a.color==='object'){const c=a.color,o=f.cc||{br:100,ct:100,sa:100,hue:0};f.cc={br:num(c.brightness,0,300)??o.br,ct:num(c.contrast,0,300)??o.ct,sa:num(c.saturation,0,300)??o.sa,hue:num(c.hue,-180,180)??o.hue};}
    if(a.blend!=null){const b=a.blend==='normal'?'source-over':a.blend==='add'?'lighter':a.blend;if(!BM.some(x=>x[0]===b))throw new Error('沒有這種混合模式：'+a.blend);if(b==='source-over')delete l.bm;else l.bm=b;}
    if(Object.keys(f).length)l.fx=f;else delete l.fx;}
  reg('layer.effect','圖層效果：投影、外光暈、調色、混合模式','layer（不給＝選取的）, preset（'+Object.keys(PRE).join('、')+'）, shadow（{color,distance,angle,blur,opacity} 或 false）, glow（{color,size,amount} 或 false）, color（{brightness,contrast,saturation,hue} 或 false）, blend（normal、multiply、screen、overlay、soft-light、add…）, reset',a=>{
    const l=a.layer!=null?C.layers.find(x=>x.id===a.layer||x.name===a.layer):sel();if(!l)throw new Error('先選一個圖層');setFx(l,a);commit();if(typeof buildProps==='function')buildProps();return{fx:l.fx||null,blend:l.bm||'source-over'};});
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='camera'||l.type==='audio')return;const P=$('#props'),box=el('div'),h=el('h4');h.textContent='效果（投影、光暈、調色、混合模式）';box.append(h);
    const redraw=()=>{if(typeof draw==='function')draw();};
    const bm=el('select');BM.forEach(([v,t])=>bm.append(new Option(t,v)));bm.value=l.bm||'source-over';bm.onchange=()=>{runCmd('layer.effect',{layer:l.id,blend:bm.value});bm.blur();};box.append(row('混合模式',bm));
    const pre=el('select');[['','（快速套用…）'],['soft','柔和投影'],['hard','硬投影'],['long','長投影'],['glow','白色光暈'],['neon','霓虹光'],['warm','暖色光暈'],['none','全部拿掉']].forEach(([v,t])=>pre.append(new Option(t,v)));pre.onchange=()=>{if(pre.value)runCmd('layer.effect',{layer:l.id,preset:pre.value});};box.append(row('快速',pre));
    const f=l.fx||{};const rng=(get,set,lo,hi,st)=>{const r=el('input');r.type='range';r.min=lo;r.max=hi;r.step=st||1;r.value=get();r.oninput=()=>{set(+r.value);redraw();};r.onchange=()=>{commit();r.blur();};return r;};
    const col=(get,set)=>{const c=el('input');c.type='color';c.value=get();c.oninput=()=>{set(c.value);redraw();};c.onchange=()=>commit();return c;};
    const chk=(t,has,make)=>{const c=el('input');c.type='checkbox';c.checked=has;c.onchange=()=>{make(c.checked);commit();buildProps();};const lb=el('label');lb.style.cssText='display:flex;gap:6px;align-items:center;margin:6px 0 2px;font-weight:600';lb.append(c,document.createTextNode(t));return lb;};
    box.append(chk('投影',!!f.sh,v=>setFx(l,{shadow:v?{}:false})));
    if(f.sh){const s=()=>l.fx.sh,u=(k,v)=>{l.fx={...l.fx,sh:{...l.fx.sh,[k]:v}};};box.append(row('顏色',col(()=>s().c,v=>u('c',v))),row('距離',rng(()=>s().dist,v=>u('dist',v),0,200)),row('角度',rng(()=>s().ang,v=>u('ang',v),0,360)),row('柔和',rng(()=>s().blur,v=>u('blur',v),0,120)),row('濃度',rng(()=>s().op,v=>u('op',v),0,100)));}
    box.append(chk('外光暈',!!f.gl,v=>setFx(l,{glow:v?{}:false})));
    if(f.gl){const g=()=>l.fx.gl,u=(k,v)=>{l.fx={...l.fx,gl:{...l.fx.gl,[k]:v}};};box.append(row('顏色',col(()=>g().c,v=>u('c',v))),row('大小',rng(()=>g().r,v=>u('r',v),1,150)),row('強度',rng(()=>g().amt,v=>u('amt',v),0,100)));}
    box.append(chk('調色',!!f.cc,v=>setFx(l,{color:v?{}:false})));
    if(f.cc){const c=()=>l.fx.cc,u=(k,v)=>{l.fx={...l.fx,cc:{...l.fx.cc,[k]:v}};};box.append(row('亮度',rng(()=>c().br,v=>u('br',v),0,200)),row('對比',rng(()=>c().ct,v=>u('ct',v),0,200)),row('飽和度',rng(()=>c().sa,v=>u('sa',v),0,300)),row('色相',rng(()=>c().hue,v=>u('hue',v),-180,180)));}
    const t=el('div');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:4px 0';t.textContent='按數值旁的碼表就能做動畫；投影和光暈照這層的形狀（透明的地方）算。';box.append(t);
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/^抖動/.test(x.textContent))||h4s.find(x=>/遮罩（用上面那層）/.test(x.textContent));if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();
/* v181 運動路徑（像動畫軟體在畫面上顯示的位置路徑）：選取的圖層位置（x、y）有 2 個以上關鍵影格時，停著時在畫面畫出路徑：
   每一格一個小點（點越密＝越慢）、關鍵影格是方塊（目前時間那格實心）。拖方塊＝改那一格的位置（另一軸沒有關鍵影格時自動補）。
   `l.mps`＝路徑變平滑曲線（x、y 各自用 Catmull-Rom 穿過每個關鍵影格，時間的快慢照原本的變化方式），`l.ao`＝沿路徑轉向（旋轉加上路徑方向的角度，像車子跟著路轉彎）。
   v506：選到的那一格（播放頭在上面）有橘色把手，拖把手＝彎曲路徑；Alt 拖方塊＝拉出把手，Alt 點方塊＝直的／彎的切換。 */
(function(){
  let showPath=true;try{showPath=localStorage.getItem('raby_ae_mpath')!=='0';}catch(e){}
  const _val=val;val=function(l,k,t){if(!l.mps||(k!=='x'&&k!=='y'))return _val.apply(this,arguments);const a=l.kf&&l.kf[k];if(!a||a.length<3)return _val.apply(this,arguments);
    if(t<=a[0].t)return a[0].v;const n=a.length;if(t>=a[n-1].t)return a[n-1].v;let i=0;while(i<n-2&&t>=a[i+1].t)i++;const p=a[i],q=a[i+1],u=ez(p.e||'inout',(t-p.t)/(q.t-p.t));
    const P0=(a[i-1]||p).v,P1=p.v,P2=q.v,P3=(a[i+2]||q).v,u2=u*u,u3=u2*u;return .5*(2*P1+(-P0+P2)*u+(2*P0-5*P1+4*P2-P3)*u2+(-P0+3*P1-3*P2+P3)*u3);};
  const hasPath=l=>l&&l.kf&&((l.kf.x||[]).length+(l.kf.y||[]).length)>=2&&new Set([...(l.kf.x||[]),...(l.kf.y||[])].map(k=>+k.t.toFixed(3))).size>=2;
  const _st=state;state=function(l,t){const s=_st.apply(this,arguments);if(l&&l.ao&&hasPath(l)){const d=.02,x0=val(l,'x',t-d),y0=val(l,'y',t-d),x1=val(l,'x',t+d),y1=val(l,'y',t+d),dx=(x1-x0)*C.w,dy=(y1-y0)*C.h;
      let ang;if(Math.hypot(dx,dy)>1e-6)ang=Math.atan2(dy,dx);else{/* 停著的時候：沿用最近一次有在動的方向 */for(let k=1;k<200&&ang==null;k++){const tt=t-k*.05,a0=val(l,'x',tt-d),b0=val(l,'y',tt-d),a1=val(l,'x',tt+d),b1=val(l,'y',tt+d),ex=(a1-a0)*C.w,ey=(b1-b0)*C.h;if(Math.hypot(ex,ey)>1e-6)ang=Math.atan2(ey,ex);if(tt<0)break;}
        if(ang==null){for(let k=1;k<200&&ang==null;k++){const tt=t+k*.05,a0=val(l,'x',tt-d),b0=val(l,'y',tt-d),a1=val(l,'x',tt+d),b1=val(l,'y',tt+d),ex=(a1-a0)*C.w,ey=(b1-b0)*C.h;if(Math.hypot(ex,ey)>1e-6)ang=Math.atan2(ey,ex);}}}
      if(ang!=null)s.rot+=ang*180/Math.PI;}return s;};
  const keyTs=l=>[...new Set([...(l.kf.x||[]),...(l.kf.y||[])].map(k=>+k.t.toFixed(4)))].sort((a,b)=>a-b);
  const posAt=(l,t)=>{const s=aeAnc.at(state(l,t));return[s.x/100*C.w,s.y/100*C.h];};
  /* v506 彎曲把手：位置關鍵影格 x、y 各自可有 i（進來那邊的把手）、o（出去那邊的把手），值＝離那一格的距離（畫面 %）。
     x、y 要在同一個時間都有格子；走的快慢照原本的變化方式，在曲線上是照長度走（不會在彎的地方忽快忽慢）。有把手的那一段優先於 mps。 */
  const _vb=val;val=function(l,k,t){if((k!=='x'&&k!=='y')||(l.ex&&l.ex[k]))return _vb.apply(this,arguments);const a=l.kf&&l.kf[k];if(!a||a.length<2||t<=a[0].t||t>=a[a.length-1].t)return _vb.apply(this,arguments);
    let i=0;while(i<a.length-2&&t>=a[i+1].t)i++;const p=a[i],q=a[i+1],b=l.kf[k==='x'?'y':'x']||[],near=z=>b.find(f=>Math.abs(f.t-z)<1/240),p2=near(p.t),q2=near(q.t);
    if(!(p.o||q.i||(p2&&p2.o)||(q2&&q2.i)))return _vb.apply(this,arguments);const e=ez(p.e||'inout',(t-p.t)/(q.t-p.t));let u=e;
    const B=(P,Q,u)=>{const v=1-u,a0=P.v,a1=P.v+(P.o||0),a2=Q.v+(Q.i||0),a3=Q.v;return v*v*v*a0+3*v*v*u*a1+3*v*u*u*a2+u*u*u*a3;};
    if(p2&&q2&&e>0&&e<1){const X=k==='x'?[p,q]:[p2,q2],Y=k==='x'?[p2,q2]:[p,q],n=32,L=[0];let x0=X[0].v*C.w,y0=Y[0].v*C.h;for(let j=1;j<=n;j++){const x=B(X[0],X[1],j/n)*C.w,y=B(Y[0],Y[1],j/n)*C.h;L.push(L[j-1]+Math.hypot(x-x0,y-y0));x0=x;y0=y;}
      if(L[n]>0){const w=e*L[n];let j=1;while(j<n&&L[j]<w)j++;u=(j-1+(w-L[j-1])/((L[j]-L[j-1])||1))/n;}}
    return B(p,q,u);};
  /* 確定 x、y 在每個位置關鍵影格的時間都有格子（換新陣列），回傳那一格的 [x 格, y 格] */
  function pairAt(l,t){moveKey(l,t,0,0);const T=keyTs(l);for(const k of['x','y'])for(const tt of T)if(!l.kf[k].some(f=>Math.abs(f.t-tt)<1/240)){const v=val(l,k,tt);l.kf[k].push({t:tt,v:+v.toFixed(3),e:'inout'});l.kf[k].sort((p,q)=>p.t-q.t);}
    return['x','y'].map(k=>l.kf[k].find(f=>Math.abs(f.t-t)<1/240));}
  const getK=(l,t)=>['x','y'].map(k=>(l.kf[k]||[]).find(f=>Math.abs(f.t-t)<1/240)||{});
  const hasH=l=>['x','y'].some(k=>(l.kf[k]||[]).some(f=>f.i||f.o));
  function setH(l,t,side,d,mirror){const K=pairAt(l,t);K.forEach((f,j)=>{const v=+(+d[j]||0).toFixed(3);f[side]=v;if(mirror)f[side==='o'?'i':'o']=-v;});}
  function auto(l,t){const T=keyTs(l),i=T.findIndex(x=>Math.abs(x-t)<1/240);if(i<0)return;const K=pairAt(l,t),a=getK(l,T[Math.max(0,i-1)]),b=getK(l,T[Math.min(T.length-1,i+1)]);const len=(p,q)=>Math.hypot((p[0].v-q[0].v)*C.w,(p[1].v-q[1].v)*C.h),l0=len(K,a),l1=len(K,b),D=len(a,b)||1;
    K.forEach((f,j)=>{const d=(b[j].v-a[j].v)/D;delete f.i;delete f.o;if(i>0)f.i=+(-d*l0/3).toFixed(3);if(i<T.length-1)f.o=+(d*l1/3).toFixed(3);});}
  function clearH(l,t){for(const k of['x','y'])if(l.kf[k])l.kf[k]=l.kf[k].map(f=>{if(t!=null&&Math.abs(f.t-t)>=1/240)return f;const n={...f};delete n.i;delete n.o;return n;});}
  /* 圖層裡的位移 → 畫面上的位移（有父圖層時會轉、會縮放）；反過來用 aeLocal */
  const toW=(l,dx,dy)=>{const a=aeLocal(l,1,0),b=aeLocal(l,0,1),d=a[0]*b[1]-b[0]*a[1]||1;return[(b[1]*dx-b[0]*dy)/d,(-a[1]*dx+a[0]*dy)/d];};
  function handles(l){const T=keyTs(l),i=T.findIndex(t=>Math.abs(t-C.t)<1/240);if(i<0)return null;const t=T[i],p=posAt(l,t),K=getK(l,t),H=[];for(const s of['i','o']){if(!K[0][s]&&!K[1][s])continue;if(s==='i'&&!i||s==='o'&&i===T.length-1)continue;const w=toW(l,(K[0][s]||0)/100*C.w,(K[1][s]||0)/100*C.h);H.push({s,x:p[0]+w[0],y:p[1]+w[1]});}return{t,p,H};}
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);const l=sel();if(!showPath||!l||C.playing||exporting||!hasPath(l)||l.type==='camera')return r;
    const T=keyTs(l),t0=Math.max(l.in,T[0]),t1=Math.min(l.out-1e-3,T[T.length-1]);if(t1<=t0)return r;const fps=C.fps||30,K=C.w/Math.max(1,cv.getBoundingClientRect().width||C.w),sz=5*K,lw=1.3*K;ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.strokeStyle='#4da3ffaa';ctx.lineWidth=lw;ctx.beginPath();for(let t=t0,i=0;t<=t1+1e-6;t+=1/fps/2,i++){const p=posAt(l,t);i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]);}ctx.stroke();
    ctx.fillStyle='#4da3ff';for(let t=t0;t<=t1+1e-6;t+=1/fps){const p=posAt(l,t);ctx.beginPath();ctx.arc(p[0],p[1],1.8*K,0,7);ctx.fill();}
    T.forEach(t=>{if(t<l.in-1e-6||t>l.out)return;const p=posAt(l,t),cur=Math.abs(t-C.t)<1/240;ctx.fillStyle=cur?'#4da3ff':'#fff';ctx.strokeStyle='#4da3ff';ctx.lineWidth=lw*1.5;ctx.fillRect(p[0]-sz,p[1]-sz,sz*2,sz*2);ctx.strokeRect(p[0]-sz,p[1]-sz,sz*2,sz*2);});
    const h=handles(l);if(h){ctx.lineWidth=lw;h.H.forEach(q=>{ctx.strokeStyle='#ffb03a';ctx.beginPath();ctx.moveTo(h.p[0],h.p[1]);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.fillStyle='#ffb03a';ctx.beginPath();ctx.arc(q.x,q.y,4.5*K,0,7);ctx.fill();});}
    ctx.restore();return r;};
  function moveKey(l,t,dx,dy){const T=keyTs(l);l.kf={...l.kf};for(const [k,d] of[['x',dx],['y',dy]]){let a=(l.kf[k]||[]).map(f=>({...f}));if(!a.length)a=T.map(tt=>({t:tt,v:_val(l,k,tt),e:'inout'}));
      let f=a.find(f=>Math.abs(f.t-t)<1/240);if(!f){f={t,v:val(l,k,t),e:'inout'};a.push(f);a.sort((p,q)=>p.t-q.t);}f.v=+(f.v+d).toFixed(3);l.kf[k]=a;}}
  window.aeMoveKey=moveKey;
  const ptOf=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*C.w,(e.clientY-r.top)/r.height*C.h];};
  cv.addEventListener('pointerdown',e=>{if(e.button||C.playing||!showPath)return;const l=sel();if(!hasPath(l)||l.type==='camera'||(window.aeCompact&&!/^sel$/.test(aeCompact.now())))return;const p=ptOf(e),r0=cv.getBoundingClientRect(),tol=(window.rabyTch?18:9)*C.w/r0.width;
    /* 拖把手：另一邊跟著對稱，按住 Alt 只動這一邊 */
    const h=handles(l),hq=h&&h.H.map(q=>[Math.hypot(q.x-p[0],q.y-p[1]),q]).sort((a,b)=>a[0]-b[0])[0];
    const dragH=(t,side,mir)=>{e.preventDefault();e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);const snap=JSON.stringify(l.kf);let moved=false;const c=posAt(l,t);
      const mv=ev=>{const q=ptOf(ev);let dx=q[0]-c[0],dy=q[1]-c[1];if(!moved&&Math.hypot(q[0]-p[0],q[1]-p[1])<3*C.w/r0.width)return;if(ev.shiftKey){const L=Math.hypot(dx,dy),A=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4;dx=Math.cos(A)*L;dy=Math.sin(A)*L;}[dx,dy]=aeLocal(l,dx,dy);l.kf=JSON.parse(snap);setH(l,t,side,[dx/C.w*100,dy/C.h*100],mir===true||!ev.altKey);moved=true;draw();};
      const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(!moved&&mir===true){/* Alt 點方塊＝直的／彎的切換 */const K=getK(l,t);if(K.some(f=>f.i||f.o))clearH(l,t);else auto(l,t);moved=true;}if(moved){C._lbl='路徑把手';commit();buildProps();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);};
    if(hq&&hq[0]<tol&&Math.hypot(h.p[0]-p[0],h.p[1]-p[1])>hq[0])return dragH(h.t,hq[1].s);
    let best=null,bd=tol;keyTs(l).forEach(t=>{if(t<l.in-1e-6||t>l.out)return;const q=posAt(l,t),d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<bd){bd=d;best=t;}});if(best==null)return;
    if(e.altKey){C.t=best;return dragH(best,best>=keyTs(l).slice(-1)[0]-1/240?'i':'o',true);}
    e.preventDefault();e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);const snap=JSON.stringify(l.kf);let moved=false;C.t=best;
    const mv=ev=>{const q=ptOf(ev);let dx=q[0]-p[0],dy=q[1]-p[1];if(ev.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}[dx,dy]=aeLocal(l,dx,dy);l.kf=JSON.parse(snap);moveKey(l,best,dx/C.w*100,dy/C.h*100);moved=true;draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved){commit();buildProps&&buildProps();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  reg('layer.motionPath','運動路徑：讓位置路徑變平滑曲線、沿路徑轉向，或改某一格關鍵影格的位置','layer, smooth（true／false 路徑變平滑曲線）, orient（true／false 沿路徑轉向）, show（true／false 畫面顯示路徑）, key（{t 秒, dx, dy 畫面 %, in:[dx,dy], out:[dx,dy]}：移動那一格、設彎曲把手，把手是離那一格的距離 %）, curve（auto＝每一格都彎、straight＝拿掉所有把手）',a=>{
    if(a.show!=null){showPath=!!a.show;try{localStorage.setItem('raby_ae_mpath',showPath?'1':'0');}catch(e){}}const l=cmdLayer(a);
    if(a.smooth!=null)l.mps=!!a.smooth||undefined;if(a.orient!=null)l.ao=!!a.orient||undefined;if(a.key){if(!hasPath(l))throw new Error('這層的位置沒有 2 個以上關鍵影格');const t=+a.key.t;if(!keyTs(l).some(x=>Math.abs(x-t)<1/240))throw new Error('這個時間沒有位置關鍵影格：'+a.key.t);moveKey(l,t,+a.key.dx||0,+a.key.dy||0);if(a.key.in)setH(l,t,'i',a.key.in);if(a.key.out)setH(l,t,'o',a.key.out);C._lbl='改運動路徑';}
    if(a.curve!=null){if(!hasPath(l))throw new Error('這層的位置沒有 2 個以上關鍵影格');if(a.curve==='straight'){clearH(l);delete l.mps;}else{const T=keyTs(l);T.forEach(t=>pairAt(l,t));T.forEach(t=>auto(l,t));delete l.mps;}C._lbl=a.curve==='straight'?'路徑變直線':'路徑變曲線';}
    commit();buildProps&&buildProps();return{smooth:!!l.mps,orient:!!l.ao,handles:hasH(l),keys:hasPath(l)?keyTs(l):[]};});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='camera'||l.type==='audio')return;const P=$('#props'),box=el('div'),h=el('h4');h.textContent='運動路徑';box.append(h);
    const ok=hasPath(l);const chk=(t,v,f,dis)=>{const c=el('input');c.type='checkbox';c.checked=v;c.disabled=!!dis;c.onchange=()=>{f(c.checked);c.blur();};const lb=el('label');lb.style.cssText='display:flex;gap:6px;align-items:center;margin:4px 0';lb.append(c,document.createTextNode(t));return lb;};
    box.append(chk('在畫面上顯示路徑（可以拖方塊改位置）',showPath,v=>runCmd('layer.motionPath',{layer:l.id,show:v})),chk('路徑變成曲線（有把手可以拖）',!!l.mps||hasH(l),v=>runCmd('layer.motionPath',{layer:l.id,curve:v?'auto':'straight'}),!ok),chk('沿路徑轉向（跟著路轉彎）',!!l.ao,v=>runCmd('layer.motionPath',{layer:l.id,orient:v}),!ok));
    const t=el('div');t.style.cssText='font-size:11px;color:var(--mut,#999);margin:2px 0 6px';t.textContent=ok?'點方塊出現橘色把手，拖把手彎曲（Alt＝只動一邊）；Alt 點方塊＝直的、彎的切換。點越密＝走越慢。':'先在「位置」按碼表，在兩個不同時間各記一格，這裡才有路徑。';box.append(t);
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/^效果（投影/.test(x.textContent));if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();
/* v187 多邊形、星形（像動畫軟體形狀圖層的「多邊星形」）：形狀 kind 'poly'（多邊形）、'star'（星形），`l.sides`（角數 3-30）、`l.inr`（星形內圈 %，可做關鍵影格）、`l.prnd`（尖角變圓 0-100）。
   點從正上方開始順時針排，撐在寬高的橢圓裡，所以寬高、旋轉、外框線、描繪路徑動畫（ts／te）、遮罩、重複排列都照用。 */
(function(){
  const isP=l=>l&&(l.kind==='poly'||l.kind==='star');
  function pts(l,bw,bh,t){const n=clamp(Math.round(l.sides||(l.kind==='star'?5:6)),3,30),star=l.kind==='star',ir=clamp(val(l,'inr',t)??(l.inr??45),2,100)/100,out=[];
    const m=star?n*2:n;for(let i=0;i<m;i++){const a=-Math.PI/2+i*Math.PI*2/m,r=star&&i%2?ir:1;out.push([Math.cos(a)*bw/2*r,Math.sin(a)*bh/2*r]);}return out;}
  function trace(P,rnd){ctx.beginPath();const n=P.length;if(!(rnd>0)){P.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();return;}
    /* 尖角變圓：每個角用 arcTo，半徑＝兩邊較短那邊一半 × 比例 */const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];const s0=mid(P[n-1],P[0]);ctx.moveTo(s0[0],s0[1]);
    for(let i=0;i<n;i++){const p=P[i],q=P[(i+1)%n],o=P[(i-1+n)%n],L=Math.min(Math.hypot(p[0]-o[0],p[1]-o[1]),Math.hypot(q[0]-p[0],q[1]-p[1]))/2;ctx.arcTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2,L*rnd/100);}ctx.closePath();}
  const per=P=>{let s=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];s+=Math.hypot(b[0]-a[0],b[1]-a[1]);}return s;};
  const _sp=shapePerim;shapePerim=function(l,bw,bh,r){if(isP(l))return per(pts(l,bw,bh,C.t));return _sp.apply(this,arguments);};
  const _sd=shapeDraw;shapeDraw=function(l,bw,bh,t,W){if(!isP(l))return _sd.apply(this,arguments);const P=pts(l,bw,bh,t);trace(P,l.prnd||0);if(!l.nofill){ctx.fillStyle=l.fill;ctx.fill();}
    const sw=(l.sw||0)/1000*W;if(sw>0){const ts=clamp(val(l,'ts',t)||0,0,100),te=clamp(val(l,'te',t)==null?100:val(l,'te',t),0,100);if(te-ts<=.05)return;
      ctx.save();ctx.strokeStyle=l.sc||l.fill||'#fff';ctx.lineWidth=sw;ctx.lineCap=l.cap||'round';ctx.lineJoin='round';if(ts>0||te<100){const L=per(P)+.01,on=L*(te-ts)/100;ctx.setLineDash([on,L*2]);ctx.lineDashOffset=-L*ts/100;}ctx.stroke();ctx.restore();}};
  /* 關鍵影格：inr */
  const K=CMDS['key.set'],run0=K.run;K.params+='；星形還有 inr 內圈 %';K.run=a=>{const l=cmdLayer(a);if(!(isP(l)&&a.prop==='inr'))return run0(a);const t=R(num(a.t,0,C.dur,0)),arr=l.kf.inr||(l.kf.inr=[]),i=arr.findIndex(x=>Math.abs(x.t-t)<.5/C.fps),k={t,v:clamp(+a.value||0,2,100),e:pick(a.ease,EASE,'inout')};if(i>=0)arr[i]=k;else arr.push(k);arr.sort((p,q)=>p.t-q.t);};
  const S0=CMDS['layer.addShape'],r0=S0.run;S0.params=S0.params.replace(/kind（[^）]*）/,'kind（rect、ellipse、poly 多邊形、star 星形、line 線）, sides（角數）, inner（星形內圈 %）, round（尖角變圓 0-100）');
  S0.run=a=>{const v=r0(a);const l=sel();if(l&&(a.kind==='poly'||a.kind==='star')){l.kind=a.kind;l.sides=clamp(Math.round(+a.sides||(a.kind==='star'?5:6)),3,30);if(a.kind==='star')l.inr=clamp(a.inner!=null?+a.inner:45,2,100);if(a.round!=null)l.prnd=clamp(+a.round,0,100);
      if(a.h==null){/* 預設寬高看起來一樣（照畫面比例換算） */l.h=l.w*C.w/C.h;}}return v;};
  reg('shape.polygon','改多邊形／星形：角數、內圈、尖角變圓','layer, sides（3-30）, inner（星形內圈 %）, round（0-100）, star（true＝星形、false＝多邊形）',a=>{const l=cmdLayer(a);if(l.type!=='shape')throw new Error('要選形狀圖層');
    if(a.star!=null)l.kind=a.star?'star':'poly';else if(!isP(l))l.kind='poly';if(a.sides!=null)l.sides=clamp(Math.round(+a.sides),3,30);if(a.inner!=null)l.inr=clamp(+a.inner,2,100);if(a.round!=null)l.prnd=clamp(+a.round,0,100);commit();buildProps&&buildProps();return{kind:l.kind,sides:l.sides,inner:l.inr,round:l.prnd||0};});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!isP(l))return;const P=$('#props'),rows=[...P.querySelectorAll('.srow')],hRow=rows.find(r=>r.querySelector('label')&&r.querySelector('label').textContent==='高');
    const rng=(get,set,lo,hi,st)=>{const r=el('input');r.type='range';r.min=lo;r.max=hi;r.step=st||1;r.value=get();r.oninput=()=>{set(+r.value);if(typeof draw==='function')draw();};r.onchange=()=>{commit();r.blur();};return r;};
    const add=[row('角數',rng(()=>l.sides||(l.kind==='star'?5:6),v=>l.sides=v,3,30))];if(l.kind==='star')add.push(row('內圈',rng(()=>l.inr??45,v=>{l.inr=v;if(l.kf.inr&&l.kf.inr.length){const k=l.kf.inr.find(x=>Math.abs(x.t-C.t)<.5/C.fps);if(k)k.v=v;}},2,100)));add.push(row('尖角變圓',rng(()=>l.prnd||0,v=>l.prnd=v,0,100)));
    if(hRow)hRow.after(...add);else P.append(...add);};
})();
/* v193 調整圖層（像動畫軟體的 Adjustment Layer）：`l.adj={blur,vig,mono,inv,sepia}` 的圖片圖層，畫的內容＝它「下面已經畫好的畫面」套上效果，
   所以透明度（可做關鍵影格、淡入淡出）、遮罩、混合模式、圖層效果的亮度對比飽和色相（v175 fx.cc）、出現的時間範圍全部照一般圖層的規則，只作用在下面的圖層。
   drawLayer 最外層包一層：先把目前畫面複製到 l.img（畫布，naturalWidth 用 getter），再交給原本的流程畫。存檔時 img 不存，打開後自動重建。 */
(function(){
  const mkImg=()=>{const c=document.createElement('canvas');Object.defineProperty(c,'naturalWidth',{get(){return c.width;}});Object.defineProperty(c,'naturalHeight',{get(){return c.height;}});return c;};
  const T=document.createElement('canvas');
  function filt(a,k){const o=[];if(a.mono)o.push(`grayscale(${a.mono}%)`);if(a.sepia)o.push(`sepia(${a.sepia}%)`);if(a.inv)o.push('invert(1)');return o.join(' ');}
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.adj)return _dl.apply(this,arguments);if(ri||t0<l.in||t0>=l.out)return;
    const W=cv.width,H=cv.height,a=l.adj,k=W/1920;if(!l.img||!l.img.getContext)l.img=mkImg();const c=l.img;if(c.width!==W||c.height!==H){c.width=W;c.height=H;}const x=c.getContext('2d');
    x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='copy';x.filter=filt(a)||'none';x.drawImage(cv,0,0);x.globalCompositeOperation='source-over';
    if(a.blur>0){if(T.width!==W||T.height!==H){T.width=W;T.height=H;}const tx=T.getContext('2d');tx.globalCompositeOperation='copy';tx.filter='none';tx.drawImage(c,0,0);x.filter=`blur(${(a.blur*k).toFixed(1)}px)`;x.drawImage(T,0,0);}
    x.filter='none';if(a.vig>0){const g=x.createRadialGradient(W/2,H/2,Math.min(W,H)*.25,W/2,H/2,Math.hypot(W,H)/2);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${Math.min(1,a.vig/100)})`);x.fillStyle=g;x.fillRect(0,0,W,H);}
    return _dl.apply(this,arguments);};
  function add(o){o=o||{};const l=newLayer('image',{name:'調整圖層',img:mkImg(),w:100,x:50,y:50,anIn:'none',anOut:'none',inDur:0,outDur:0,in:0,out:C.dur,adj:{blur:+o.blur||0,vig:+o.vignette||0,mono:+o.mono||0,inv:!!o.invert,sepia:+o.sepia||0}});
    l.img.width=cv.width;l.img.height=cv.height;if(o.color&&typeof o.color==='object'){l.fx={...(l.fx||{}),cc:{br:o.color.brightness??100,ct:o.color.contrast??100,sa:o.color.saturation??100,hue:o.color.hue||0}};}
    C.layers.push(l);C.sel=l.id;return l;}
  function set(l,o){if(!l.adj)throw new Error('這不是調整圖層');const a={...l.adj};if(o.blur!=null)a.blur=Math.max(0,Math.min(200,+o.blur));if(o.vignette!=null)a.vig=Math.max(0,Math.min(100,+o.vignette));if(o.mono!=null)a.mono=Math.max(0,Math.min(100,+o.mono));if(o.sepia!=null)a.sepia=Math.max(0,Math.min(100,+o.sepia));if(o.invert!=null)a.inv=!!o.invert;l.adj=a;
    if(o.color&&typeof o.color==='object'){const cc={...((l.fx||{}).cc||{br:100,ct:100,sa:100,hue:0})};const m={brightness:'br',contrast:'ct',saturation:'sa',hue:'hue'};for(const k in m)if(o.color[k]!=null)cc[m[k]]=+o.color[k];l.fx={...(l.fx||{}),cc};}}
  window.aeAdjLayer={add,set};
  const ref=document.getElementById('bCam')||document.getElementById('bPart');if(ref){const b=el('button','','＋調整圖層');b.id='bAdjL';b.title='加一層「調整圖層」：模糊、暗角、黑白、調色會套在它下面所有圖層上（可以做淡入淡出、加遮罩只調一塊）';
    b.onclick=()=>{act('layer.addAdjust',{});toast('已加調整圖層：右邊調模糊、暗角、黑白，或在「效果」裡調亮度對比色相；只影響它下面的圖層');};ref.after(b);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!l.adj)return;const P=$('#props');const box=el('div');box.className='adjBox';box.append(el('h4','','調整圖層（只影響下面的圖層）'));
    const rw=(t,c)=>{const d=el('div','row');d.style.cssText='display:flex;gap:8px;align-items:center;margin:4px 0';const s=el('span');s.textContent=t;s.style.minWidth='64px';d.append(s,c);return d;};
    const rg=(k,lo,hi)=>{const i=el('input');i.type='range';i.min=lo;i.max=hi;i.value=l.adj[k]||0;i.style.flex='1';i.oninput=()=>{l.adj={...l.adj,[k]:+i.value};draw();};i.onchange=()=>{commit();i.blur();};return i;};
    box.append(rw('模糊',rg('blur',0,120)),rw('暗角',rg('vig',0,100)),rw('黑白',rg('mono',0,100)),rw('懷舊',rg('sepia',0,100)));
    const ck=el('label');const ci=el('input');ci.type='checkbox';ci.checked=!!l.adj.inv;ci.onchange=()=>{l.adj={...l.adj,inv:ci.checked};commit();draw();};ck.append(ci,' 反相（負片）');box.append(rw('',ck));
    box.append(el('p','hint','亮度、對比、飽和度、色相在下面的「效果」段落調。用不透明度做淡入淡出、用遮罩只調畫面的一塊。'));P.prepend(box);};
  reg('layer.addAdjust','加一個調整圖層（模糊、暗角、黑白、調色套在下面所有圖層）','blur（以 1920 寬的像素）、vignette（0-100）、mono（0-100）、sepia、invert、color（{brightness,contrast,saturation,hue}）',a=>add(a||{}).id);
  reg('layer.adjust','改調整圖層','layer, blur, vignette, mono, sepia, invert, color',a=>{const l=a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l)throw new Error('找不到圖層');set(l,a);});
})();
/* v199 跟著音樂動（像動態設計軟體的「聲音轉成關鍵影格」，做法自己寫）：l.ar={src（聲音或影片圖層 id）,prop（scale 大小／op 透明度／y 往上跳／x 左右／rot 旋轉）,amt（強度）,band（all 全部／bass 低音鼓點／high 高音）,rel（放開速度 0.05-1 秒）}。
   聲音用 OfflineAudioContext 解碼（低音＝BiquadFilter lowpass 150Hz、高音＝highpass 3000Hz），每 1/60 秒算 RMS，除以第 97 百分位變成 0-1，上升立刻跟、下降照 rel 慢慢掉（不會一閃一閃）。
   不是關鍵影格：state() 最外層包一層即時加上去，所以換音樂、改強度都馬上變；表達式、抖動、父子照用。 */
(function(){
  const ENV=new Map(),BUSY=new Set();const FR=60;
  const key=(s,band)=>s.id+'|'+band+'|'+(s.vfile?s.vfile.name+s.vfile.size:'');
  async function build(s,band){const k=key(s,band);if(ENV.has(k))return ENV.get(k);if(!s.vfile)throw new Error('來源圖層沒有聲音檔');
    let ab;try{ab=await rabyAud.decode(s.vfile);}catch(e){throw new Error('這個檔案讀不到聲音');}
    const sr=22050,n=Math.max(1,Math.ceil(ab.duration*sr)),oc=new OfflineAudioContext(1,n,sr),src=oc.createBufferSource();src.buffer=ab;let node=src;
    if(band==='bass'){const f=oc.createBiquadFilter();f.type='lowpass';f.frequency.value=150;f.Q.value=.7;node.connect(f);node=f;}else if(band==='high'){const f=oc.createBiquadFilter();f.type='highpass';f.frequency.value=3000;node.connect(f);node=f;}
    node.connect(oc.destination);src.start();const out=(await oc.startRendering()).getChannelData(0),hop=Math.round(sr/FR),m=Math.ceil(out.length/hop),e=new Float32Array(m);
    for(let i=0;i<m;i++){let q=0,c=0;for(let j=i*hop,J=Math.min(out.length,j+hop*2);j<J;j++){q+=out[j]*out[j];c++;}e[i]=c?Math.sqrt(q/c):0;}
    const so=Array.from(e).sort((a,b)=>a-b),ref=so[Math.floor(so.length*.97)]||so[so.length-1]||1,flo=so[Math.floor(so.length*.2)]||0;
    for(let i=0;i<m;i++)e[i]=Math.max(0,Math.min(1,(e[i]-flo)/Math.max(1e-6,ref-flo)));ENV.set(k,e);return e;}
  function envAt(l,t){const a=l.ar,F=aeSrc(a.src),s=F&&F.s;if(!s||!s.vfile)return 0;t=F.at(t);const e=ENV.get(key(s,a.band||'bass'));
    if(!e){const k=key(s,a.band||'bass');if(!BUSY.has(k)){BUSY.add(k);build(s,a.band||'bass').then(()=>{BUSY.delete(k);draw();}).catch(()=>BUSY.delete(k));}return 0;}
    if(t<s.in||t>=s.out||s.mute)return 0;const spd=window.aeSpd?aeSpd(s):1,st=window.aeVT?aeVT(s,t):(s.vin||0)+(t-s.in)*spd;if(!(st>=0))return 0;
    const rel=Math.max(.05,Math.min(1,a.rel==null?.25:a.rel)),dec=Math.exp(-1/(FR*rel)),i1=Math.min(e.length-1,Math.floor(st*FR));if(i1<0)return 0;
    let v=0;for(let i=Math.max(0,i1-Math.ceil(FR*rel*4));i<=i1;i++)v=Math.max(e[i],v*dec);return v;}
  const _st=state;state=function(l,t){const s=_st.apply(this,arguments);if(!l||!l.ar||!l.ar.src)return s;const k=envAt(l,t);if(!k)return s;const A=(l.ar.amt==null?40:l.ar.amt)/100,p=l.ar.prop||'scale';
    if(p==='scale')s.sc*=1+A*k;else if(p==='op')s.op=Math.max(0,Math.min(1,s.op*(1-A+A*k)));else if(p==='y')s.y-=A*k*15;else if(p==='x')s.x+=A*k*15;else if(p==='rot')s.rot+=A*k*30;return s;};
  const _enc=rabyFast.encode;rabyFast.encode=async function(o){const AL=aeAll(),ls=AL.filter(l=>l.ar&&l.ar.src);for(const l of ls){const s=AL.find(q=>q.id===l.ar.src)||(aeSrc(l.ar.src)||{}).s;if(s&&s.vfile)try{await build(s,l.ar.band||'bass');}catch(e){}}return _enc.apply(this,arguments);};
  const srcs=()=>C.layers.filter(l=>l.vfile&&(l.type==='audio'||l.vid));
  async function set(a){const l=a.layer!=null?C.layers.find(q=>q.id===a.layer||q.name===a.layer):sel();if(!l)throw new Error('先選一個圖層');
    if(a.off){delete l.ar;commit();buildProps();return{off:true};}
    let s=a.source!=null?C.layers.find(q=>q.id===a.source||q.name===a.source):(l.ar&&C.layers.find(q=>q.id===l.ar.src))||srcs()[0];if(!s||!s.vfile)throw new Error('沒有聲音：先用「＋圖片／影片／音樂」放一首音樂');if(s===l&&l.type==='audio')throw new Error('聲音圖層本身看不到，要選畫面上的圖層');
    const o=l.ar||{};const ar={src:s.id,prop:['scale','op','y','x','rot'].includes(a.prop)?a.prop:(o.prop||'scale'),amt:a.amount!=null?Math.max(0,Math.min(200,+a.amount)):(o.amt==null?40:o.amt),band:['all','bass','high'].includes(a.band)?a.band:(o.band||'bass'),rel:a.release!=null?Math.max(.05,Math.min(1,+a.release)):(o.rel==null?.25:o.rel)};
    const e=await build(s,ar.band);l.ar=ar;commit();buildProps();draw();let pk=0;for(let i=1;i<e.length-1;i++)if(e[i]>.6&&e[i]>=e[i-1]&&e[i]>e[i+1])pk++;return{source:s.id,prop:ar.prop,band:ar.band,peaks:pk,seconds:+(e.length/FR).toFixed(2)};}
  window.aeAudioReact={set,envAt,build};
  reg('layer.audioReact','跟著音樂動：圖層隨音樂的鼓點／音量變大、跳、閃','layer（圖層 id 或名字，不給＝選取的）, source（聲音或影片圖層，不給＝第一個有聲音的）, prop（scale 大小、op 透明度、y 往上跳、x 左右、rot 旋轉）, amount（強度 0-200，預設 40）, band（bass 低音鼓點、all 全部、high 高音）, release（放開速度秒 0.05-1）, off（true＝停掉）',a=>set(a));
  const LBL={scale:'變大',op:'閃（透明度）',y:'往上跳',x:'左右晃',rot:'轉一下'},BAND={bass:'低音鼓點',all:'全部聲音',high:'高音（鈸、人聲 S 音）'};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='audio'||l.type==='camera')return;const P=$('#props'),box=el('div');box.className='arBox';const h=el('h4');h.textContent='跟著音樂動';box.append(h);
    const S=srcs();if(!S.length){const t=el('div');t.style.cssText='font-size:11px;color:var(--mut,#999)';t.textContent='先放一首音樂（＋圖片／影片／音樂），就能讓這層跟著鼓點跳';box.append(t);}
    else{const go=async a=>{try{const r=await set({layer:l.id,...a});if(r&&r.peaks!=null)toast(`找到約 ${r.peaks} 個重拍`);}catch(e){toast(e.message);}};
      const on=el('select');on.append(new Option('不跟音樂',''));Object.entries(LBL).forEach(([v,t])=>on.append(new Option(t,v)));on.value=l.ar?l.ar.prop:'';on.onchange=()=>{on.blur();on.value?go({prop:on.value}):set({layer:l.id,off:true});};box.append(row('跟著',on));
      if(l.ar){const ss=el('select');S.forEach(q=>ss.append(new Option(q.name||('圖層 '+q.id),q.id)));ss.value=l.ar.src;ss.onchange=()=>{ss.blur();go({source:+ss.value||ss.value});};box.append(row('哪個聲音',ss));
        const bs=el('select');Object.entries(BAND).forEach(([v,t])=>bs.append(new Option(t,v)));bs.value=l.ar.band;bs.onchange=()=>{bs.blur();go({band:bs.value});};box.append(row('聽',bs));
        const mk=(k,t,mn,mx,st)=>{const r=el('input');r.type='range';r.min=mn;r.max=mx;r.step=st;r.value=l.ar[k];r.oninput=()=>{l.ar={...l.ar,[k]:+r.value};draw();};r.onchange=()=>{commit();r.blur();};box.append(row(t,r));};mk('amt','強度',0,200,1);mk('rel','放開',.05,1,.05);}}
    const h4s=[...P.querySelectorAll('h4')];const at=h4s.find(x=>/^抖動$/.test(x.textContent));if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v205 AE 工作區域（只匯出一段）＋合成標記：B／N 設開始／結束、Ctrl+Shift+X 清掉；M 加標記、Shift+M／Alt+M 下一個／上一個。
   C.wa={a,b}（秒）、C.markers=[{t,name}]，都跟著復原、自動存檔。快速匯出（MP4）照工作區域；錄影方式匯出整段（會提示）。 */
(function(){
  C.markers=C.markers||[];C.wa=C.wa||null;
  const _r=restore;restore=function(i){_r.apply(this,arguments);const h=hist[i];if(h){C.markers=(h.markers||[]).map(m=>({...m}));C.wa=h.wa?{...h.wa}:null;buildTL();}};
  if(hist[hi]){hist[hi].markers=[];hist[hi].wa=null;}
  const R3=v=>Math.round(v*1000)/1000;
  function setWA(o){if(o.clear){C.wa=null;commit();return null;}let a=o.in!=null?+o.in:(C.wa?C.wa.a:0),b=o.out!=null?+o.out:(C.wa?C.wa.b:C.dur);a=clamp(a,0,C.dur);b=clamp(b,0,C.dur);
    if(o.in!=null&&b<=a+.05)b=C.dur;if(o.out!=null&&b<=a+.05)a=0;if(b-a<.05)throw new Error('工作區域太短');C.wa=(a<=0.0005&&b>=C.dur-.0005)?null:{a:R3(a),b:R3(b)};commit();return C.wa;}
  function addMarker(t,name){t=R3(clamp(t==null?C.t:+t,0,C.dur));if(C.markers.some(m=>Math.abs(m.t-t)<.01))throw new Error('這裡已經有標記');const n=name||('標記 '+(C.markers.length+1));C.markers=[...C.markers,{t,name:n}].sort((x,y)=>x.t-y.t);commit();return{t,name:n};}
  function jump(dir){const ts=C.markers.map(m=>m.t);const t=dir>0?ts.find(x=>x>C.t+.001):ts.filter(x=>x<C.t-.001).pop();if(t==null){toast(dir>0?'後面沒有標記了':'前面沒有標記了');return;}pause();C.t=t;syncProps();}
  // 時間軸：在尺上畫工作區域和標記
  const _b=buildTL;buildTL=function(){_b.apply(this,arguments);const rul=document.querySelector('#tracks .rul');if(!rul)return;const p=pps();
    if(C.wa){const w=el('div','waBar');w.style.left=(LBL+C.wa.a*p)+'px';w.style.width=((C.wa.b-C.wa.a)*p)+'px';w.title='工作區域 '+C.wa.a.toFixed(2)+'–'+C.wa.b.toFixed(2)+' 秒（快速匯出只匯出這段；B／N 改、Ctrl+Shift+X 清掉）';rul.append(w);
      for(const sd of['a','b']){const h=el('i','waH');h.style.left=(LBL+C.wa[sd]*p-4)+'px';h.title='拖曳改工作區域';h.onpointerdown=e=>{e.stopPropagation();e.preventDefault();const x0=e.clientX,v0=C.wa[sd];const mv=ev=>{const v=R3(clamp(v0+(ev.clientX-x0)/p,0,C.dur));if(sd==='a'&&v<C.wa.b-.05)C.wa.a=Math.round(v*C.fps)/C.fps;if(sd==='b'&&v>C.wa.a+.05)C.wa.b=Math.round(v*C.fps)/C.fps;buildTL();};const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);commit();};addEventListener('pointermove',mv);addEventListener('pointerup',up);};rul.append(h);}}
    C.markers.forEach((m,i)=>{const k=el('b','mkr');k.style.left=(LBL+m.t*p)+'px';k.title=m.name+'（'+m.t.toFixed(2)+' 秒）點＝跳過去、點兩下改名、右鍵刪除';const lb=el('span','mkrL',m.name);k.append(lb);
      k.onpointerdown=e=>{e.stopPropagation();pause();C.t=m.t;syncProps();};
      k.ondblclick=async e=>{e.stopPropagation();const v=await rabyAsk('標記名稱',m.name);if(v==null)return;C.markers=C.markers.map((q,j)=>j===i?{...q,name:v.trim()||q.name}:q);commit();};
      k.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();C.markers=C.markers.filter((q,j)=>j!==i);commit();toast('已刪除標記');};rul.append(k);});};
  const st=document.createElement('style');st.textContent=`.waBar{position:absolute;top:0;height:5px;background:#7aa7ff;opacity:.85;border-radius:3px;pointer-events:none}
.waH{position:absolute;top:0;width:8px;height:12px;background:#7aa7ff;border-radius:2px;cursor:ew-resize;z-index:2}
.mkr{position:absolute;bottom:0;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:9px solid #3ecf8e;transform:translateX(-6px);cursor:pointer;z-index:3}
.mkrL{position:absolute;left:7px;top:-15px!important;font:10px sans-serif;color:#3ecf8e!important;white-space:nowrap;pointer-events:none;border:0!important;padding:0!important;height:auto!important}`;document.head.append(st);
  // 匯出：快速匯出只做工作區域
  const _e=rabyFast.encode;rabyFast.encode=async function(o){if(!exporting||!C.wa)return _e.apply(this,arguments);const a=C.wa.a,b=Math.min(C.wa.b,o.duration);
    if(!o.audio&&window.__aeMix){try{const full=await window.__aeMix(b);if(full){const sr=full.sampleRate,s0=Math.floor(a*sr),n=Math.max(1,Math.floor((b-a)*sr));const ab=new AudioBuffer({length:n,numberOfChannels:full.numberOfChannels,sampleRate:sr});for(let c=0;c<full.numberOfChannels;c++)ab.copyToChannel(full.getChannelData(c).subarray(s0,s0+n),c);o={...o,audio:ab};}}catch(er){}}
    const rf=o.renderFrame;o={...o,duration:b-a,renderFrame:(i,t)=>rf(i,t+a)};window.__aeWA0=a;try{return await _e.call(this,o);}finally{window.__aeWA0=0;}};
  const _se=startExport;startExport=async function(){if(C.wa&&$('#eFmt').value!=='fast')toast('錄影方式會匯出整段；只要工作區域請選「快速匯出」');return _se.apply(this,arguments);};
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||exporting)return;const k=(e.key||'').toLowerCase(),mod=e.ctrlKey||e.metaKey;
    try{if(!mod&&!e.altKey&&!e.shiftKey&&k==='b'){setWA({in:C.t});toast('工作區域開始 '+C.t.toFixed(2)+' 秒');}
    else if(!mod&&!e.altKey&&!e.shiftKey&&k==='n'){setWA({out:C.t});toast('工作區域結束 '+C.t.toFixed(2)+' 秒');}
    else if(mod&&e.shiftKey&&k==='x'){e.preventDefault();setWA({clear:true});toast('已清掉工作區域');}
    else if(!mod&&!e.altKey&&!e.shiftKey&&k==='m'){addMarker();toast('已加標記（點兩下改名）');}
    else if(!mod&&e.shiftKey&&k==='m'){jump(1);}else if(!mod&&e.altKey&&k==='m'){e.preventDefault();jump(-1);}else return;}catch(er){toast(er.message);}
    e.stopImmediatePropagation();},true);
  reg('comp.workArea','工作區域（只匯出一段）',{in:'開始秒',out:'結束秒',clear:'true＝清掉'},a=>setWA(a||{}));
  reg('marker.add','加標記',{at:'秒（預設播放頭）',name:'名稱'},a=>addMarker(a&&a.at,a&&a.name));
  reg('marker.delete','刪標記',{at:'秒',index:'第幾個'},a=>{const i=a.index!=null?+a.index:C.markers.findIndex(m=>Math.abs(m.t-(+a.at))<.02);if(i<0||!C.markers[i])throw new Error('找不到標記');C.markers=C.markers.filter((q,j)=>j!==i);commit();});
  reg('marker.list','列出標記',{},()=>C.markers.map(m=>({...m})));
  window.aeWorkArea={set:setWA,addMarker,jump};
})();

/* 存檔用：一個圖層變成可以存的物件（預合成裡的圖層也一起轉），讀回來時反過來。 */
function aeSer(l){const o=cpL(l);for(const k in o)if(k[0]==='_')delete o[k];o.src=l.img&&!l.vfile&&l.img.src?l.img.src:null;delete o.img;delete o.vid;delete o.aud;if(l.vfile){o.vf=l.vfile.name+'|'+l.vfile.size;delete o.vfile;}if(l.pc)o.pc={...l.pc,layers:l.pc.layers.map(aeSer)};return o;}
async function aeLoadL(o,files){const l={...o,img:null};if(o.vf){const f=files.find(f=>f.name+'|'+f.size===o.vf);delete l.vf;if(!f||!window.__aeMediaAttach)return null;try{await window.__aeMediaAttach(l,f);}catch(e){return null;}return l;}
  if(o.src){const im=new Image();await new Promise(r=>{im.onload=r;im.onerror=r;im.src=o.src;});if(!im.naturalWidth)return null;l.img=im;}delete l.src;
  if(o.pc){const ch=[];for(const x of o.pc.layers||[]){const y=await aeLoadL(x,files);if(y)ch.push(y);}l.pc={...o.pc,layers:ch};}return l;}
var AE_PCS=[];
/* 複製預合成：裡面的圖層也各自一份（新的編號），改一邊不會動到另一邊 */
function aePcCopy(pc){const m=new Map(),L=pc.layers.map(l=>{const n=cpL(l);n.id=uid++;m.set(l.id,n.id);if(n.pc)n.pc=aePcCopy(n.pc);return n;});L.forEach(n=>{if(m.has(n.par))n.par=m.get(n.par);for(const k of['ar','spec'])if(n[k]&&m.has(n[k].src))n[k]={...n[k],src:m.get(n[k].src)};});return{...pc,layers:L};}
function aeRootLayers(){let cur=C.layers;for(let i=AE_PCS.length-1;i>=0;i--){const fr=AE_PCS[i],inner=cur.map(cpL),dur=i===AE_PCS.length-1?C.dur:AE_PCS[i+1].dur;cur=fr.layers.map(l=>l.id===fr.id?{...l,pc:{...l.pc,layers:inner,dur}}:l);}return cur;}
function aeRootDur(){return AE_PCS.length?AE_PCS[0].dur:C.dur;}

/* v211 AE 預合成（像動畫軟體的 Pre-compose）：把幾個圖層包成一個圖層 `l.pc={layers,dur}`（type image，l.img 是畫布），整組可以一起移動、縮放、做進出場、加效果、遮罩。
   畫的時候：drawLayer 最外層先把畫面存起來，暫時把 C.layers 換成裡面的圖層、C.t 換成「預合成開始後的秒數」、背景透明，呼叫 draw() 畫到畫布，複製到 l.img，畫面放回去，再照一般圖片圖層畫。
   打開預合成（點兩下時間軸色條或屬性面板按鈕）＝切到裡面編輯，有自己的復原記錄；「完成」回到上一層並寫回。
   v523 起影片、聲音、鏡頭也能放（同步、匯出、混音走 aeWalk）；裡面有影片、跟著音樂動的東西時不用快取。整組的音量 l.vol、靜音 l.mute。 */
var aePcReset;
(function(){
  const mkImg=()=>{const c=document.createElement('canvas');Object.defineProperty(c,'naturalWidth',{get(){return c.width;}});Object.defineProperty(c,'naturalHeight',{get(){return c.height;}});return c;};
  const K=document.createElement('canvas');let depth=0;
  const LV=new WeakMap(),live=pc=>{let v=LV.get(pc);if(v==null){v=aeAll(pc.layers).some(l=>l.vid||l.ar||l.spec);LV.set(pc,v);}return v;};
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.pc)return _dl.apply(this,arguments);if(t0<l.in||t0>=l.out)return;
    const W=cv.width,H=cv.height;if(!l.img||!l.img.getContext)l.img=mkImg();const im=l.img;if(im.width!==W||im.height!==H){im.width=W;im.height=H;l._pcK=null;}
    const tl=Math.max(0,aePcT(l,t0-(ri||0)*(l.rdl||0))),key=l.pc;if(live(l.pc))l._pcK=null;
    if(depth<6&&!(l._pcK===key&&l._pcT===tl&&l._pcW===W)){depth++;if(K.width!==W||K.height!==H){K.width=W;K.height=H;}const kx=K.getContext('2d');kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
      const sv={layers:C.layers,t:C.t,bg:C.bg,bg2:C.bg2,sel:C.sel};ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.restore();
      AE_CTX.push({layers:C.layers,l,in:l.in,t:t0});try{C.layers=l.pc.layers;C.t=tl;C.bg='rgba(0,0,0,0)';C.bg2=null;C.sel=null;draw();}finally{Object.assign(C,{layers:sv.layers,t:sv.t,bg:sv.bg,bg2:sv.bg2,sel:sv.sel});AE_CTX.pop();depth--;}
      const ix=im.getContext('2d');ix.globalCompositeOperation='copy';ix.drawImage(cv,0,0);ix.globalCompositeOperation='source-over';ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='copy';ctx.globalAlpha=1;ctx.filter='none';ctx.drawImage(K,0,0);ctx.restore();
      l._pcK=key;l._pcT=tl;l._pcW=W;}
    return _dl.apply(this,arguments);};
  const snd=l=>aeAll(l.pc.layers).some(q=>q.vid||q.aud);
  function precompose(ids,name){const set=new Set(ids.map(Number));const L=C.layers.filter(l=>set.has(l.id));if(!L.length)throw new Error('先選要包起來的圖層');
    const t0=Math.min(...L.map(l=>l.in)),t1=Math.max(...L.map(l=>l.out)),sh=x=>Math.round((x-t0)*1000)/1000;
    const kids=L.map(l=>{const n=cpL(l);n.in=sh(l.in);n.out=sh(l.out);for(const k in n.kf)n.kf[k]=n.kf[k].map(f=>({...f,t:sh(f.t)}));if(n.tr)n.tr=n.tr.map(q=>({...q,t:sh(q.t)}));if(n.masks)n.masks=n.masks.map(m=>m.kf?{...m,kf:m.kf.map(f=>({...f,t:sh(f.t)}))}:m);if(n.par!=null&&!set.has(n.par)){delete n.par;delete n.parRef;}delete n._bb;return n;});
    C.layers.forEach(l=>{if(!set.has(l.id)&&set.has(l.par)){delete l.par;delete l.parRef;}if(l.matte&&0){}});
    const top=Math.max(...L.map(l=>C.layers.indexOf(l)));const n=newLayer('image',{name:name||('預合成 '+uid),img:mkImg(),w:100,x:50,y:50,anIn:'none',anOut:'none',inDur:0,outDur:0,in:t0,out:t1,pc:{layers:kids,dur:Math.max(.1,t1-t0)}});n.img.width=cv.width;n.img.height=cv.height;
    const rest=[];C.layers.forEach((l,i)=>{if(!set.has(l.id))rest.push(l);if(i===top)rest.push(n);});C.layers=rest;C.sel=n.id;return n;}
  // 打開／完成
  let bar=null;function showBar(){if(!AE_PCS.length){if(bar)bar.remove();bar=null;return;}if(!bar){bar=document.createElement('div');bar.className='pcBar';document.body.append(bar);}
    bar.innerHTML='';const p=document.createElement('span');p.textContent='正在編輯預合成：'+AE_PCS.map(f=>f.name).join(' › ');const b=document.createElement('button');b.textContent='完成，回到上一層';b.onclick=()=>{try{closePC();}catch(e){toast(e.message);}};bar.append(p,b);}
  const st=document.createElement('style');st.textContent='.pcBar{position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:30;background:#3a2c66;color:#fff;border:1px solid #8b74ff;border-radius:12px;padding:6px 10px;display:flex;gap:10px;align-items:center;font-size:13px;box-shadow:0 6px 20px #0008}.pcBar button{padding:4px 10px}';document.head.append(st);
  function openPC(l){if(!l||!l.pc)throw new Error('這不是預合成');pause();AE_PCS.push({layers:C.layers,dur:C.dur,hist,hi,sel:C.sel,id:l.id,t:C.t,markers:C.markers,wa:C.wa,name:l.name});
    C.layers=l.pc.layers.map(cpL);C.dur=l.pc.dur;C.t=clamp(aePcT(l,clamp(C.t,l.in,l.out)),0,C.dur);C.sel=null;C.markers=[];C.wa=null;hist=[];hi=-1;commit();showBar();toast('現在改的是「'+l.name+'」裡面；改好按上方「完成」');}
  function closePC(){const fr=AE_PCS.pop();if(!fr)throw new Error('沒有打開的預合成');pause();const inner=C.layers.map(cpL),dur=C.dur;C.layers=fr.layers.map(cpL);const l=C.layers.find(x=>x.id===fr.id);
    if(l){l.pc={...l.pc,layers:inner,dur};l._pcK=null;if(!(l.tr&&l.tr.length>=2)){const m=(dur-(l.vin||0))/(+l.spd||1);if(l.out-l.in>m+.001)l.out=Math.round((l.in+Math.max(.1,m))*1000)/1000;}}hist=fr.hist;hi=fr.hi;C.dur=fr.dur;C.t=fr.t;C.markers=fr.markers;C.wa=fr.wa;C.sel=fr.id;commit();showBar();}
  aePcReset=()=>{AE_PCS.length=0;showBar();};
  // 取消預合成（拆開）
  function unPC(l){if(!l||!l.pc)throw new Error('這不是預合成');if(aeWarp(l))throw new Error('這組改過速度，先把速度改回 1 倍（或按「恢復正常播放」）再拆開');const d0=l.in-(l.vin||0),sh=x=>Math.round((x+d0)*1000)/1000;let kids=l.pc.layers.map(k=>{const n=cpL(k);n.id=uid++;n.in=sh(k.in);n.out=sh(Math.min(k.out,l.pc.dur));aeTrim(n,Math.max(n.in,l.in),Math.min(n.out,l.out,C.dur));for(const q in n.kf)n.kf[q]=n.kf[q].map(f=>({...f,t:sh(f.t)}));if(n.tr)n.tr=n.tr.map(f=>({...f,t:sh(f.t)}));if(n.masks)n.masks=n.masks.map(m=>m.kf?{...m,kf:m.kf.map(f=>({...f,t:sh(f.t)}))}:m);if(l.mute&&(n.vid||n.aud))n.mute=true;if(l.vol!=null&&(n.vid||n.aud))n.vol=(n.vol==null?1:n.vol)*l.vol;return n;});
    const idm=new Map(l.pc.layers.map((k,i)=>[k.id,kids[i].id]));kids.forEach(n=>{if(n.par!=null)n.par=idm.get(n.par);for(const k of['ar','spec'])if(n[k]&&idm.has(n[k].src))n[k]={...n[k],src:idm.get(n[k].src)};});kids=kids.filter(n=>n.out-n.in>.02);const i=C.layers.indexOf(l);C.layers.splice(i,1,...kids);C.sel=kids.length?kids[kids.length-1].id:null;return kids.length;}
  // 時間軸點兩下色條＝打開
  let lastPD={t:0,id:null};document.addEventListener('pointerdown',e=>{const b=e.target.closest&&e.target.closest('#tracks .bar');if(!b||e.button)return;const now=performance.now();if(now-lastPD.t<450){const L=sel();if(L&&L.pc&&!e.target.closest('.hl,.hr')){lastPD={t:0,id:null};setTimeout(()=>{try{openPC(L);}catch(er){toast(er.message);}},0);return;}}lastPD={t:now,id:null};},true);
  // 屬性面板
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||l.type==='camera')return;const box=el('div');box.className='pcBox';
    if(l.pc){box.append(el('h4','','預合成（'+l.pc.layers.length+' 個圖層）'));const r=el('div','srow');[['打開來改（點兩下色條也可以）',()=>openPC(l)],['拆開（變回原本的圖層）',()=>{unPC(l);commit();toast('已拆開');}]].forEach(([t,f])=>{const b=el('button','',t);b.onclick=()=>{try{f();}catch(e){toast(e.message);}};r.append(b);});box.append(r);
      if(snd(l)){const g=el('input');g.type='range';g.min=0;g.max=200;g.id='aePcVol';g.value=Math.round((l.vol==null?1:l.vol)*100);g.oninput=()=>{l.vol=g.value/100;draw();};g.onchange=()=>{C._lbl='預合成音量';commit();};const m=el('input');m.type='checkbox';m.id='aePcMute';m.checked=!!l.mute;m.onchange=()=>{if(m.checked)l.mute=true;else delete l.mute;C._lbl='預合成靜音';commit();draw();};const lb=el('label','');lb.append(m,' 靜音');box.append(row('整組音量',g),row('',lb),aeFadeRow(l));}
      {const q=P.querySelector('#aePcSpd');if(q)box.append(q);}P.prepend(box);}
    else{box.append(el('h4','','預合成（把圖層包成一組）'));const r=el('div','srow');const b=el('button','','預合成…');b.onclick=async()=>{const v=await rabyChoose('要把哪些圖層包成一個預合成？',[['one','只有「'+l.name+'」'],['up','「'+l.name+'」和它上面的全部圖層'],['all','全部圖層']]);if(!v)return;
        const i=C.layers.indexOf(l),ids=(v==='one'?[l]:v==='up'?C.layers.slice(i):C.layers).map(x=>x.id);try{const n=precompose(ids);commit();toast('已包成「'+n.name+'」，點兩下色條可以打開來改');}catch(e){toast(e.message);}};r.append(b);box.append(r);P.append(box);}};
  reg('precomp.sound','預合成整組的音量','layer, volume（0-2）, mute',a=>{const l=a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l||!l.pc)throw new Error('這不是預合成');if(a.volume!=null)l.vol=clamp(+a.volume||0,0,2);if(a.mute!=null){if(a.mute)l.mute=true;else delete l.mute;}return{volume:l.vol==null?1:l.vol,mute:!!l.mute};});
  reg('layer.precompose','預合成：把圖層包成一個圖層','layers（id 陣列，或 "all"，不給＝選取的）, name',a=>{a=a||{};const ids=a.layers==='all'?C.layers.map(l=>l.id):Array.isArray(a.layers)?a.layers:[C.sel];return precompose(ids,a.name).id;});
  reg('precomp.open','打開預合成來改','layer',a=>openPC(a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel()));
  reg('precomp.close','改完預合成，回到上一層','',()=>closePC());
  reg('precomp.unpack','拆開預合成','layer',a=>unPC(a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel()));
  window.aePrecomp={precompose,openPC,closePC,unPC};
})();

/* v217 AE 控制圖層（像 After Effects 的空物件）、複製貼上動畫、依序排列圖層
   控制圖層＝`l.nul:true` 的形狀圖層：匯出看不到，編輯時畫紅色小方框（點得到、拖得動），拿來當父圖層一次帶動很多層，
   也能加抖動、表達式、跟著音樂動、運動路徑（都是 state() 算的）。
   複製動畫＝選取圖層全部屬性的關鍵影格（時間記成相對第一格），貼到別的圖層的播放頭（覆蓋那段範圍裡原本的關鍵影格）。
   依序排列＝圖層一個接一個出現（可重疊幾秒、可平均分配到整段），關鍵影格、遮罩形狀動畫、時間重新對應跟著移。 */
(function(){
  /* ---------- 控制圖層 ---------- */
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.nul)return _dl.apply(this,arguments);if(ri)return;if(t0<l.in||t0>=l.out){l._bb=null;return;}
    const s=state(l,t0),W=C.w,H=C.h,z=W*.045*Math.max(.2,s.sc);l._bb={x:s.x/100*W,y:s.y/100*H,w:z,h:z,rot:s.rot};if(exporting)return;
    ctx.save();ctx.translate(s.x/100*W,s.y/100*H);ctx.rotate(s.rot*Math.PI/180);ctx.strokeStyle=C.sel===l.id?'#ff5a5a':'#ff5a5aaa';ctx.lineWidth=Math.max(2,W/500);ctx.strokeRect(-z/2,-z/2,z,z);
    ctx.beginPath();ctx.moveTo(-z*.25,0);ctx.lineTo(z*.25,0);ctx.moveTo(0,-z*.25);ctx.lineTo(0,z*.25);ctx.stroke();ctx.restore();};
  function addNull(a){a=a||{};const l=newLayer('shape',{nul:true,anIn:'none',anOut:'none',inDur:0,outDur:0,in:0,out:C.dur,x:a.x!=null?+a.x:50,y:a.y!=null?+a.y:50,scale:100,rot:0,op:100,fill:'#ff5a5a'});
    l.name=a.name?String(a.name).slice(0,30):'控制 '+l.id;C.layers.push(l);let n=0;
    const kids=a.children==='all'?C.layers.filter(k=>k!==l&&k.par==null&&k.type!=='camera'&&k.type!=='audio'&&!k.nul).map(k=>k.id):Array.isArray(a.children)?a.children:[];
    for(const id of kids){try{CMDS['layer.parent'].run({layer:id,to:l.id});n++;}catch(e){}}C.sel=l.id;return{id:l.id,children:n};}
  reg('layer.addNull','加控制圖層（看不到的小方框，拿來當父圖層一次帶動很多層；匯出不會出現）','x, y（畫面 %）, name, children（要綁上去的圖層 id 陣列，或 "all"＝所有還沒有父圖層的）',a=>addNull(a));
  const cam=document.getElementById('bCam')||document.getElementById('bPart');if(cam){const b=el('button','','＋控制');b.id='bNull';b.title='加一個控制圖層（看不到的小方框）：讓別的圖層「跟著」它，移動、縮放、旋轉它就整組一起動';
    b.onclick=async()=>{const n=C.layers.filter(k=>k.par==null&&k.type!=='camera'&&k.type!=='audio'&&!k.nul).length;let all=false;if(n){const r=await rabyChoose('加控制圖層',[['none','只加控制圖層（之後在各圖層「跟著別的圖層」選它）'],['all',`把目前 ${n} 個圖層都綁上去`]]);if(r==null)return;all=r==='all';}
      const run=(id,a)=>{const r=CMDS[id].run(a);C.noWelcome=true;commit();return r;};try{run('layer.addNull',all?{children:'all'}:{});}catch(e){return toast(e.message);}toast(all?'已加控制圖層，其他圖層都跟著它了：移動、縮放、旋轉它就整組一起動':'已加控制圖層（紅色小方框，匯出看不到）');};cam.after(b);}
  /* ---------- 複製貼上動畫 ---------- */
  let CLIP=null;
  function copyKeys(l){const out={};let t0=Infinity,t1=-Infinity;for(const k in l.kf){const a=l.kf[k];if(!a||!a.length)continue;for(const f of a){t0=Math.min(t0,f.t);t1=Math.max(t1,f.t);}}
    if(!isFinite(t0))throw new Error('這個圖層沒有關鍵影格（先按屬性旁的碼表做動畫）');for(const k in l.kf){const a=l.kf[k];if(a&&a.length)out[k]=a.map(f=>({dt:R(f.t-t0),v:f.v,e:f.e}));}
    CLIP={keys:out,span:R(t1-t0),from:l.name};return{props:Object.keys(out),span:CLIP.span,count:Object.values(out).reduce((s,a)=>s+a.length,0)};}
  function pasteKeys(l,at){if(!CLIP)throw new Error('還沒有複製動畫（先選有動畫的圖層按「複製動畫」）');at=R(clamp(at==null?C.t:+at,0,C.dur));const end=at+CLIP.span;let n=0,cut=0;l.kf=l.kf||{};
    for(const k in CLIP.keys){if(k==='ts'||k==='te'||k==='inr'){if(l.type!=='shape')continue;}if(k==='ls'&&l.type!=='text')continue;if(k==='tpo'&&!l.tp)continue;
      const keep=(l.kf[k]||[]).filter(f=>f.t<at-1e-4||f.t>end+1e-4),add=[];for(const f of CLIP.keys[k]){const t=R(at+f.dt);if(t>C.dur+1e-6){cut++;continue;}add.push({t,v:f.v,e:f.e});n++;}
      l.kf[k]=keep.concat(add).sort((a,b)=>a.t-b.t);}
    if(!n)throw new Error('這個圖層用不到複製來的動畫屬性');return{pasted:n,at,cut};}
  reg('key.copy','複製圖層的動畫（全部屬性的關鍵影格，時間記成相對第一格）','layer',a=>copyKeys(cmdLayer(a)));
  reg('key.paste','把複製的動畫貼到圖層（從播放頭或 at 秒開始，會蓋掉那段範圍裡原本的關鍵影格）','layer, at（秒，預設播放頭）',a=>pasteKeys(cmdLayer(a),a.at));
  addEventListener('keydown',e=>{const ae=document.activeElement;if(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)||document.querySelector('dialog[open]')||exporting)return;
    if(!(e.ctrlKey||e.metaKey)||!e.altKey||e.shiftKey)return;const k=rabyKey(e);if(k!=='c'&&k!=='v')return;e.preventDefault();e.stopImmediatePropagation();
    try{if(k==='c'){const r=copyKeys(cmdLayer({}));toast(`已複製動畫：${r.count} 個關鍵影格（${r.span} 秒）。選別的圖層按 Ctrl+Alt+V 貼在播放頭`);}else{const r=CMDS['key.paste'].run({});commit();toast(`已貼上 ${r.pasted} 個關鍵影格`+(r.cut?`（${r.cut} 個超過結尾沒貼）`:''));}}catch(er){toast(er.message);}},true);
  /* ---------- 依序排列 ---------- */
  function shiftL(l,d){if(!d)return;l.in=R(l.in+d);l.out=R(l.out+d);for(const k in l.kf)l.kf[k]=l.kf[k].map(f=>({...f,t:R(f.t+d)}));
    if(l.masks)l.masks=l.masks.map(m=>m.kf?{...m,kf:m.kf.map(q=>({...q,t:R(q.t+d)}))}:m);if(Array.isArray(l.tr))l.tr=l.tr.map(q=>({...q,t:R(q.t+d)}));}
  function sequence(a){a=a||{};let L=Array.isArray(a.layers)?a.layers.map(v=>C.layers.find(x=>x.id===+v)||C.layers.find(x=>x.name===v)).filter(Boolean)
      :C.layers.filter(k=>k.type!=='camera'&&k.type!=='audio'&&!k.nul&&!k.vid&&!(k.in<=.001&&k.out>=C.dur-.001&&k.type==='image'&&!a.layers&&C.layers.indexOf(k)===0));
    if(a.order==='top')L=L.slice().reverse();if(L.length<2)throw new Error('至少要兩個圖層才能依序排列');
    const ov=Math.max(0,+a.overlap||0),st=clamp(+a.start||0,0,C.dur-.1);let durs=L.map(l=>l.out-l.in);
    if(a.fit){const d=(C.dur-st+ov*(L.length-1))/L.length;if(d<.2)throw new Error('圖層太多、重疊太長，每層分不到 0.2 秒');durs=L.map(()=>d);}
    let t=st,cut=0;L.forEach((l,i)=>{const d=durs[i];shiftL(l,t-l.in);l.out=R(l.in+d);if(l.out>C.dur){l.out=C.dur;cut++;}if(l.in>=C.dur-.05){l.in=Math.max(0,C.dur-.1);l.out=C.dur;}
      for(const k in l.kf)l.kf[k]=l.kf[k].map(f=>({...f,t:clamp(f.t,0,C.dur)}));t=t+d-ov;});
    return{layers:L.length,cut,end:R(Math.min(C.dur,t+ov))};}
  reg('layers.sequence','依序排列圖層：一個接一個出現（像 After Effects 的依序排列圖層）','layers（id 陣列，預設＝所有一般圖層，不含滿版背景圖片、影片、聲音、鏡頭、控制圖層）, order（bottom＝先加的先出現，top＝時間軸最上面的先出現）, overlap（重疊秒數）, start（第一個開始秒數）, fit（true＝平均分配到整段）',a=>sequence(a));
  /* 屬性面板：動畫複製貼上、依序排列；控制圖層只留用得到的段落 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l)return;
    if(l.nul){const kill=/外框線|遮罩|效果|現成動畫|逐字|重複|動態模糊|顏色|文字|翻轉|形狀|預合成|路徑文字|影片/;
      const prune=box=>{let on=false;for(const n of [...box.children]){if(n.tagName==='H4'){on=kill.test(n.textContent.trim());if(on)n.remove();continue;}if(n.querySelector&&n.querySelector('h4')){prune(n);if(on&&!n.querySelector('h4'))n.remove();continue;}if(on)n.remove();}};prune(P);
      [...P.querySelectorAll('.srow')].forEach(r=>{const t=(r.querySelector('label')||{}).textContent||'';if(/^動態模糊/.test(t)||/^(不透明|顏色|填色|寬|高|圓角|形狀|角數|內圈|尖角變圓|前後距離|上下翻轉|左右翻轉)$/.test(t))r.remove();});
      const info=el('p','hint','控制圖層：匯出看不到。讓別的圖層在「跟著別的圖層」選它，移動、縮放、旋轉它就整組一起動；也可以加抖動、表達式、跟著音樂動。');P.prepend(info);}
    if(l.type==='camera'||l.type==='audio')return;
    const box=el('div','kcBox'),h=el('h4','','動畫複製貼上、依序排列');box.append(h);
    const bc=el('button','','複製動畫');bc.id='bKeyCopy';bc.title='複製這個圖層全部的關鍵影格（Ctrl+Alt+C）';bc.onclick=()=>{try{const r=copyKeys(l);toast(`已複製 ${r.count} 個關鍵影格（${r.span} 秒），選別的圖層按「貼上動畫」`);buildProps();}catch(e){toast(e.message);}};
    const bv=el('button','','貼上動畫');bv.id='bKeyPaste';bv.disabled=!CLIP;bv.title='把複製的動畫貼在播放頭（Ctrl+Alt+V）';bv.onclick=()=>{try{const r=CMDS['key.paste'].run({});commit();toast(`已貼上 ${r.pasted} 個關鍵影格`);}catch(e){toast(e.message);}};
    box.append(row('',bc,bv));if(CLIP)box.append(el('p','hint',`剪貼簿：「${CLIP.from}」的動畫，${CLIP.span} 秒`));
    const bs=el('button','','依序排列圖層…');bs.id='bSeq';bs.title='讓圖層一個接一個出現';bs.onclick=seqUI;box.append(row('',bs));P.append(box);};
  async function seqUI(){const d=el('dialog','seqDlg');d.innerHTML=`<h3 style="margin:0 0 8px">依序排列圖層</h3><p class="hint" style="margin:0 0 10px">圖層一個接一個出現，動畫跟著移。滿版背景圖片、影片、聲音、鏡頭、控制圖層不動。</p>
      <div class="srow"><label>順序</label><select id="sqO"><option value="bottom">先加的先出現</option><option value="top">時間軸最上面的先出現</option></select></div>
      <div class="srow"><label>每層長度</label><select id="sqF"><option value="">保持原本</option><option value="1">平均分配到整段</option></select></div>
      <div class="srow"><label>重疊（秒）</label><input id="sqV" type="number" min="0" max="5" step="0.1" value="0.3"></div>
      <div class="srow"><label>從第幾秒開始</label><input id="sqS" type="number" min="0" step="0.1" value="0"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button id="sqC">取消</button><button id="sqK" class="pri">排列</button></div>`;
    d.style.cssText='background:var(--panel);color:var(--tx);border:1px solid var(--line);border-radius:var(--r3,14px);padding:16px;min-width:340px';document.body.append(d);d.showModal();
    d.querySelector('#sqC').onclick=()=>{d.close();d.remove();};d.querySelector('#sqK').onclick=()=>{try{const r=CMDS['layers.sequence'].run({order:d.querySelector('#sqO').value,fit:!!d.querySelector('#sqF').value,overlap:+d.querySelector('#sqV').value,start:+d.querySelector('#sqS').value});commit();d.close();d.remove();if(r)toast(`已依序排好 ${r.layers} 個圖層`+(r.cut?`（${r.cut} 個超出結尾被切短，可以把動畫加長或選「平均分配」）`:''));}catch(e){toast(e.message);}};}
  window.aeV217={addNull,copyKeys,pasteKeys,sequence,clip:()=>CLIP};
})();

/* v223 AE 殘影（拖尾）＋光澤掃過（Logo 閃一道光）
   殘影 `l.echo={n 幾個,dt 間隔秒,decay 每個變淡多少,front}`：drawLayer 包一層，先畫 n 個「比較早的時間」的樣子（越早越淡），最後畫現在的；
   只有圖層在動的時候看得出來。不用亂數，匯出每次一樣。
   光澤掃過 `l.sweep={start 圖層開始後幾秒,dur,w 光帶寬（圖層寬 %）,ang 角度,int 強度,color,rep 每隔幾秒再掃一次（0＝一次）}`：
   這層先單獨畫在清空的畫面上，用 source-atop 畫一道會移動的漸層光帶（只亮在這層有東西的地方），再把原本的畫面墊回下面。 */
(function(){
  let EK=1;const _s=state;state=function(){const s=_s.apply(this,arguments);if(EK!==1)s.op*=EK;return s;};
  const keep=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const rgba=(hex,a)=>{const h=String(hex||'#fff').replace('#',''),f=h.length===3?h.split('').map(x=>x+x).join(''):h.padEnd(6,'0');return`rgba(${parseInt(f.slice(0,2),16)},${parseInt(f.slice(2,4),16)},${parseInt(f.slice(4,6),16)},${a})`;};
  function sweepK(l,t){const s=l.sweep;if(!s||!(s.int>0))return null;let lt=t-l.in-(s.start||0);const d=Math.max(.05,s.dur||.8);if(lt<0)return null;if(s.rep>0){const per=Math.max(d,s.rep);lt=lt%per;}if(lt>d)return null;const u=lt/d;return u*u*(3-2*u);}
  const _dl1=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.sweep||t0<l.in||t0>=l.out)return _dl1.apply(this,arguments);const k=sweepK(l,t0);if(k==null)return _dl1.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl1.apply(this,arguments),bb=l._bb;
    if(bb&&bb.w>0){const s=l.sweep,a=(s.ang??25)*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),bw=Math.max(4,(s.w||18)/100*bb.w),D=(Math.abs(bb.w*ca)+Math.abs(bb.h*sa))/2+bw,c=-D+2*D*k,cx=bb.x+ca*c,cy=bb.y+sa*c;
      const g=ctx.createLinearGradient(cx-ca*bw,cy-sa*bw,cx+ca*bw,cy+sa*bw),A=Math.min(1,(s.int||70)/100);g.addColorStop(0,rgba(s.color,0));g.addColorStop(.5,rgba(s.color,A));g.addColorStop(1,rgba(s.color,0));
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='source-atop';ctx.fillStyle=g;ctx.fillRect(0,0,cv.width,cv.height);ctx.restore();}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const _dl2=drawLayer;drawLayer=function(l,t0,ri){const e=l&&l.echo;if(!e||!(e.n>0)||t0<l.in||t0>=l.out||l.type==='camera'||l.type==='audio')return _dl2.apply(this,arguments);
    const n=Math.min(12,Math.round(e.n)),dt=Math.max(1/120,e.dt||.06),dc=Math.min(.95,Math.max(.05,e.decay??.6));
    const draws=[];for(let k=n;k>=1;k--){const t=t0-k*dt;if(t<l.in)continue;draws.push([t,Math.pow(dc,k)]);}
    const main=()=>{EK=1;return _dl2.call(this,l,t0,ri);};let r;
    if(e.front){r=main();const bb=l._bb;for(const[t,a]of draws){EK=a;try{_dl2.call(this,l,t,ri);}finally{EK=1;}}l._bb=bb;}
    else{for(const[t,a]of draws){EK=a;try{_dl2.call(this,l,t,ri);}finally{EK=1;}}r=main();}return r;};
  reg('layer.echo','殘影（拖尾）：圖層移動時後面留下一串越來越淡的分身','layer, count（1-12，0＝拿掉）, gap（每個分身差幾秒，預設 0.06）, decay（每個變淡多少 0.05-0.95，預設 0.6）, front（true＝分身畫在前面）',a=>{const l=cmdLayer(a);
    if(a.off||a.count===0){delete l.echo;return null;}l.echo={n:clamp(Math.round(a.count??(l.echo||{}).n??5),1,12),dt:clamp(+(a.gap??(l.echo||{}).dt??.06),1/120,1),decay:clamp(+(a.decay??(l.echo||{}).decay??.6),.05,.95),front:!!(a.front??(l.echo||{}).front)};return l.echo;});
  reg('layer.sweep','光澤掃過：一道光從圖層上掃過去（Logo、文字、商品常用）','layer, start（圖層開始後幾秒，預設 0.3）, dur（掃過要幾秒，預設 0.8）, width（光帶寬，圖層寬的 %，預設 18）, angle（度，預設 25）, intensity（0-100，0＝拿掉）, color, repeat（每隔幾秒再掃一次，0＝一次）',a=>{const l=cmdLayer(a);
    if(a.off||a.intensity===0){delete l.sweep;return null;}const o=l.sweep||{};l.sweep={start:+(a.start??o.start??.3),dur:clamp(+(a.dur??o.dur??.8),.1,10),w:clamp(+(a.width??o.w??18),2,100),ang:+(a.angle??o.ang??25),int:clamp(+(a.intensity??o.int??70),1,100),color:a.color||o.color||'#ffffff',rep:Math.max(0,+(a.repeat??o.rep??0))};return l.sweep;});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','esBox'),h=el('h4','','殘影、光澤掃過');box.append(h);
    const ec=el('select');ec.id='aeEcho';[['0','不要殘影'],['3','殘影 3 個'],['5','殘影 5 個'],['8','殘影 8 個（長拖尾）']].forEach(([v,t])=>ec.append(new Option(t,v)));ec.value=String(l.echo?(l.echo.n<=3?3:l.echo.n<=5?5:8):0);
    ec.onchange=()=>{try{CMDS['layer.echo'].run({count:+ec.value});commit();buildProps();if(+ec.value)toast('殘影要圖層在動才看得出來（例如有位置動畫或進場）');}catch(e){toast(e.message);}};box.append(row('殘影',ec));
    if(l.echo){box.append(row('間隔',uiRange(()=>Math.round(l.echo.dt*100),v=>{l.echo.dt=v/100;},1,30)));box.append(row('變淡',uiRange(()=>Math.round(l.echo.decay*100),v=>{l.echo.decay=v/100;},5,95)));}
    const sw=el('select');sw.id='aeSweep';[['','不要光澤'],['once','掃一次'],['loop','每 2 秒掃一次']].forEach(([v,t])=>sw.append(new Option(t,v)));sw.value=l.sweep?(l.sweep.rep>0?'loop':'once'):'';
    sw.onchange=()=>{try{if(!sw.value)CMDS['layer.sweep'].run({off:true});else CMDS['layer.sweep'].run({repeat:sw.value==='loop'?2:0});commit();buildProps();}catch(e){toast(e.message);}};box.append(row('光澤掃過',sw));
    if(l.sweep){box.append(row('開始（秒）',uiNum(()=>l.sweep.start,v=>{l.sweep.start=Math.max(0,v);},.1)));box.append(row('強度',uiRange(()=>l.sweep.int,v=>{l.sweep.int=v;},5,100)));box.append(row('光帶寬',uiRange(()=>l.sweep.w,v=>{l.sweep.w=v;},4,60)));box.append(row('角度',uiRange(()=>l.sweep.ang,v=>{l.sweep.ang=v;},-80,80)));}
    const fx=[...P.querySelectorAll('h4')].find(x=>/^效果/.test(x.textContent));const at=fx&&fx.parentNode===P?fx:fx&&fx.closest('#props > *');if(at&&at.parentNode)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
  window.aeEchoSweep={sweepK};
})();
/* v229 漸層填色的介面：文字、形狀圖層屬性面板「漸層填色」段落（插在「殘影、光澤掃過」前面） */
(function(){
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||!(l.type==='text'||l.type==='shape')||l.nul||!window.aeGrad)return;
    const box=el('div','gfBox'),h=el('h4','','漸層填色');box.append(h);const run=a=>{try{CMDS['layer.gradient'].run(a);commit();buildProps();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeGrad';s.append(new Option('單色（不要漸層）',''));Object.entries(aeGrad.PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));s.append(new Option('自訂兩色','custom'));
    s.value=l.gf?(l.gf.p&&aeGrad.PRE[l.gf.p]?l.gf.p:'custom'):'';s.onchange=()=>run(s.value===''?{off:true}:s.value==='custom'?{color1:'#ffffff',color2:l.type==='text'?l.color:l.fill,color3:'',angle:90,type:'linear'}:{preset:s.value});box.append(row('漸層',s));
    if(l.gf){const g=l.gf,G=()=>l.gf||g,set=(k,v)=>{const n={...G(),[k]:v};delete n.p;l.gf=n;};
      box.append(row('顏色',uiColor(()=>G().c1,v=>set('c1',v)),el('span','hint','中間'),uiColor(()=>G().c3||'#ffffff',v=>set('c3',v)),el('span','hint','到'),uiColor(()=>G().c2,v=>set('c2',v))));
      const ty=el('select');[['lin','直線'],['rad','由中間往外']].forEach(([v,t])=>ty.append(new Option(t,v)));ty.value=g.type||'lin';ty.onchange=()=>run({type:ty.value});
      const m3=el('label','hint');m3.innerHTML='<input type=checkbox> 用中間色';const ck=m3.querySelector('input');ck.checked=!!g.c3;ck.onchange=()=>run({color3:ck.checked?(g.c3||'#ffffff'):''});box.append(row('方式',ty,m3));
      if(g.type!=='rad')box.append(row('角度',uiRange(()=>G().ang??90,v=>set('ang',v),0,359,1)));
      if(g.c3)box.append(row('中間色位置',uiRange(()=>G().mid??50,v=>set('mid',v),2,98,1)));
      box.append(row('強度',uiRange(()=>G().op??100,v=>set('op',v),0,100,1)));
      const tip=el('div','hint');tip.textContent=l.type==='text'?'描邊也會一起變成漸層；只要字有漸層，描邊寬度設 0。':'外框線也會一起變成漸層。';box.append(tip);}
    const at=P.querySelector('.esBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
})();
/* v235 透明背景匯出：PNG 序列（ZIP）＋目前這一格 PNG。給要疊在影片上的字卡、Logo 動畫用（PR、剪映、其他剪輯軟體都能用 PNG 序列或單張 PNG）。
   做法：每一格先 clearRect、背景暫時換成透明再 draw()（背景圖片圖層還是會畫，要透明就把它藏起來），exporting 設著所以控制圖層、黃色外框、遮罩外框都不畫；
   有影片圖層時每格先 __aePrep(t) 跳到那一格。範圍＝工作區域（有設的話）或整段，最多 1800 張。可縮小（scale）。 */
(function(){
  function frameCanvas(t,alpha,scale){const ob=C.bg,ob2=C.bg2;if(alpha){C.bg='rgba(0,0,0,0)';C.bg2='';ctx.clearRect(0,0,cv.width,cv.height);}C.t=t;try{draw();}finally{C.bg=ob;C.bg2=ob2;}
    if(scale===1)return cv;const o=document.createElement('canvas');o.width=Math.max(1,Math.round(C.w*scale));o.height=Math.max(1,Math.round(C.h*scale));const x=o.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(cv,0,0,o.width,o.height);return o;}
  const toPng=c=>new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('存 PNG 失敗')),'image/png'));
  const clean=n=>String(n||'raby-ae').replace(/[\\/:*?"<>|]/g,'_').slice(0,60);
  async function seq(o){o=o||{};if(!C.layers.length)throw new Error('畫面上還沒有東西');const fps=Math.max(1,Math.min(60,+o.fps||C.fps||30)),alpha=o.alpha!==false,scale=Math.max(.1,Math.min(1,+o.scale||1));
    const a=Math.max(0,o.from!=null?+o.from:(C.wa?C.wa.a:0)),b=Math.min(C.dur,o.to!=null?+o.to:(C.wa?C.wa.b:C.dur));if(!(b>a))throw new Error('範圍不對');const n=Math.max(1,Math.round((b-a)*fps));if(n>1800)throw new Error('一次最多 1800 張（現在 '+n+' 張），請縮短範圍或降低每秒張數');
    if(typeof pause==='function')pause();const sel=C.sel,t0=C.t;C.sel=null;refresh();const ex={cancel:false,fast:true,seq:true};exporting=ex;$('#expMask').style.display='grid';const bar=$('#expBar').firstElementChild;const files=[];const name=clean(o.name);
    try{for(let i=0;i<n;i++){if(ex.cancel)throw new Error('cancel');const t=a+i/fps;if(window.__aePrep)await window.__aePrep(t);const c=frameCanvas(t,alpha,scale);files.push({name:name+'_'+String(i+1).padStart(5,'0')+'.png',blob:await toPng(c)});bar.style.width=((i+1)/n*100)+'%';if(i%8===7)await new Promise(r=>setTimeout(r,0));}}
    finally{exporting=null;$('#expMask').style.display='none';C.t=t0;C.sel=sel;draw();refresh();}
    const zip=await rabyZip(files);const res={frames:n,fps,w:Math.round(C.w*scale),h:Math.round(C.h*scale),alpha,from:a,to:b,bytes:zip.size};window.__aeLast={blob:zip,name:name+'-png序列.zip'};if(!o.noDownload)download(zip,name+'-png序列-'+stamp()+'.zip');
    toast(`已匯出 ${n} 張 PNG（${res.w}×${res.h}，每秒 ${fps} 張${alpha?'，透明背景':''}）。在剪輯軟體匯入「影像序列」就會變成一段影片`);return res;}
  async function still(o){o=o||{};const alpha=o.alpha!==false,scale=Math.max(.1,Math.min(1,+o.scale||1)),t=o.at!=null?Math.max(0,Math.min(C.dur,+o.at)):C.t;const sel=C.sel,t0=C.t;C.sel=null;const ex={cancel:false,fast:true,seq:true};exporting=ex;let blob;
    try{if(window.__aePrep)await window.__aePrep(t);blob=await toPng(frameCanvas(t,alpha,scale));}finally{exporting=null;C.t=t0;C.sel=sel;draw();refresh();}
    const name=clean(o.name);window.__aeLast={blob,name:name+'.png'};if(!o.noDownload)download(blob,name+'-'+t.toFixed(2)+'s.png');toast('已存成 PNG'+(alpha?'（透明背景）':''));return{at:t,bytes:blob.size,alpha};}
  /* 匯出視窗：格式多兩個、透明背景勾選 */
  const ef=$('#eFmt');ef.append(new Option('PNG 序列（可透明背景，ZIP）','pngseq'));ef.append(new Option('目前這一格存 PNG（可透明背景）','png1'));
  const row=document.createElement('div');row.className='row';row.id='eAlphaRow';row.innerHTML='<label>背景</label><label style="flex:1;display:flex;gap:6px;align-items:center"><input type="checkbox" id="eAlpha" checked> 透明背景（只留圖層，給疊在影片上用）</label>';
  const row2=document.createElement('div');row2.className='row';row2.id='eSeqRow';row2.innerHTML='<label>每秒張數</label><select id="eSeqFps"><option value="24">24</option><option value="25">25</option><option value="30" selected>30</option><option value="60">60</option></select><label style="margin-left:8px">大小</label><select id="eSeqSc"><option value="1">原尺寸</option><option value="0.5">一半</option></select>';
  const bitRow=$('#eBit').closest('.row');bitRow.after(row,row2);
  const vis=()=>{const v=ef.value,m=v==='amov'||v==='awebm',p=v==='pngseq'||v==='png1'||m;row.style.display=p&&!m?'':'none';row2.style.display=v==='pngseq'||m?'':'none';bitRow.style.display=p?'none':'';};ef.addEventListener('change',vis);vis();
  const _se=startExport;startExport=async function(){const v=ef.value;if(v!=='pngseq'&&v!=='png1')return _se.apply(this,arguments);$('#dExp').close();
    try{if(v==='pngseq')await seq({alpha:$('#eAlpha').checked,fps:+$('#eSeqFps').value,scale:+$('#eSeqSc').value});else await still({alpha:$('#eAlpha').checked});}catch(e){toast(e.message==='cancel'?'已取消匯出':e.message);}};
  $('#eOk').onclick=()=>startExport();
  reg('export.pngSequence','匯出 PNG 序列（ZIP，可透明背景）','alpha（預設 true）, fps, from, to（秒，不給＝工作區域或整段）, scale（0.1-1）, name, noDownload',a=>seq(a));
  reg('export.frame','目前這一格（或 at 秒）存成 PNG','at, alpha（預設 true）, scale, name, noDownload',a=>still(a));
  window.aeAlphaExport={seq,still,frame:frameCanvas,clean};
})();
/* v241 動態草圖（像動畫軟體的「用滑鼠錄位置」）：按「用滑鼠畫路徑」後，在畫面上按住拖曳，從目前時間開始照真實時間（可調錄製速度）記下滑鼠位置，放開就停。
   記下的每格位置用「照時間的道格拉斯-普克」精簡成關鍵影格（誤差＝平滑程度），取代錄製時間範圍內原本的位置關鍵影格，變化方式等速，3 格以上自動開「路徑變平滑曲線」。
   限制：有父圖層的圖層不能錄（位置是相對父圖層的）；錄的是滑鼠在畫面上的位置（圖層中心跟著走）。 */
(function(){
  let arm=null,rec=null;
  function simplify(P,tol){/* P=[[t,x,y]]，保留時間：中間點的誤差＝跟「兩端照時間內插」的距離 */
    if(P.length<=2)return P.slice();const keep=new Uint8Array(P.length);keep[0]=keep[P.length-1]=1;const st=[[0,P.length-1]];
    while(st.length){const [a,b]=st.pop();let md=-1,mi=-1;for(let i=a+1;i<b;i++){const u=(P[i][0]-P[a][0])/((P[b][0]-P[a][0])||1),x=P[a][1]+(P[b][1]-P[a][1])*u,y=P[a][2]+(P[b][2]-P[a][2])*u,d=Math.hypot(P[i][1]-x,(P[i][2]-y)*C.h/C.w);if(d>md){md=d;mi=i;}}
      if(md>tol&&mi>0){keep[mi]=1;st.push([a,mi],[mi,b]);}}return P.filter((p,i)=>keep[i]);}
  function apply(l,pts,smooth){if(l.par)throw new Error('有父圖層的圖層不能用滑鼠錄路徑（先取消「跟著別的圖層」）');
    pts=pts.map(p=>[+p[0],+p[1],+p[2]]).filter(p=>p.every(Number.isFinite)).sort((a,b)=>a[0]-b[0]);if(pts.length<2)throw new Error('至少要 2 個點');
    const fps=C.fps||30,t0=pts[0][0],t1=pts[pts.length-1][0];/* 先照影格重新取樣 */const S=[];for(let t=t0;t<=t1+1e-6;t+=1/fps){let i=0;while(i<pts.length-2&&pts[i+1][0]<t)i++;const p=pts[i],q=pts[i+1],u=clamp((t-p[0])/((q[0]-p[0])||1),0,1);S.push([R(t),p[1]+(q[1]-p[1])*u,p[2]+(q[2]-p[2])*u]);}
    if(S[S.length-1][0]<t1-1e-4)S.push([R(t1),pts[pts.length-1][1],pts[pts.length-1][2]]);
    const sm=clamp(smooth??30,0,100),K=simplify(S,.15+sm*.04);const lo=K[0][0]-.5/fps,hi=K[K.length-1][0]+.5/fps;l.kf={...l.kf};
    for(const [k,j] of[['x',1],['y',2]]){const a=(l.kf[k]||[]).filter(f=>f.t<lo||f.t>hi).map(f=>({...f}));K.forEach(p=>a.push({t:p[0],v:+p[j].toFixed(3),e:'linear'}));a.sort((p,q)=>p.t-q.t);l.kf[k]=a;}
    if(K.length>=3)l.mps=true;return{keys:K.length,samples:S.length,from:K[0][0],to:K[K.length-1][0]};}
  reg('layer.motionSketch','動態草圖：照一串（時間, 位置）點做成位置關鍵影格（滑鼠錄路徑也是走這個）','layer, points（[[秒, x%, y%]…] 畫面百分比）, smooth（0-100 越大關鍵影格越少，預設 30）',a=>{const l=cmdLayer(a);if(!Array.isArray(a.points))throw new Error('要給 points');const r=apply(l,a.points,a.smooth);commit();buildProps&&buildProps();return r;});
  const ptOf=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100];};
  window.addEventListener('pointerdown',e=>{if(!arm||e.target!==cv||e.button)return;const l=C.layers.find(x=>x.id===arm.id);if(!l){arm=null;return;}
    e.preventDefault();e.stopImmediatePropagation();if(C.playing)pause&&pause();cv.setPointerCapture(e.pointerId);
    const t0=clamp(C.t,l.in,l.out),snap=JSON.stringify(l.kf),ox=l.x,oy=l.y,sp=arm.speed||1;let m=ptOf(e);rec={l,t0,pts:[[t0,m[0],m[1]]],st:performance.now(),snap,ox,oy};
    const mv=ev=>{m=ptOf(ev);};const tick=()=>{if(!rec)return;const t=Math.min(rec.t0+(performance.now()-rec.st)/1000*sp,l.out,C.dur);rec.pts.push([t,m[0],m[1]]);C.t=t;
      /* 錄的時候圖層直接跟著滑鼠 */l.kf={...l.kf,x:[],y:[]};l.x=m[0];l.y=m[1];if(t>=Math.min(l.out,C.dur)-1e-6){end();return;}requestAnimationFrame(tick);};
    const end=()=>{if(!rec)return;cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',end);cv.removeEventListener('pointercancel',end);const R0=rec;rec=null;arm=null;
      l.kf=JSON.parse(R0.snap);l.x=R0.ox;l.y=R0.oy;if(R0.pts.length<3||R0.pts[R0.pts.length-1][0]-R0.t0<.1){toast('錄太短了，沒有改動');buildProps&&buildProps();return;}
      try{const r=apply(l,R0.pts,+($('#aeSkSm')?.value??30));C.t=R0.t0;commit();buildProps&&buildProps();toast(`錄好了：${r.from.toFixed(2)}～${r.to.toFixed(2)} 秒，${r.keys} 個關鍵影格`);}catch(err){toast(err.message);buildProps&&buildProps();}};
    cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);requestAnimationFrame(tick);},true);
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&arm&&!rec){arm=null;toast('取消錄路徑');buildProps&&buildProps();}});
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);if(!rec||rec.pts.length<2)return r;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.strokeStyle='#ff4d6d';ctx.lineWidth=C.w/500;ctx.beginPath();rec.pts.forEach((p,i)=>{const x=p[1]/100*C.w,y=p[2]/100*C.h;i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();ctx.restore();return r;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type==='camera'||l.type==='audio')return;const h=[...$('#props').querySelectorAll('h4')].find(x=>x.textContent==='運動路徑');if(!h)return;
    const box=el('div');box.className='skBox';box.style.cssText='margin:6px 0 8px;padding:6px 8px;border:1px solid var(--line,#333);border-radius:8px';
    const b=el('button');b.id='aeSketch';b.textContent=arm?'在畫面上按住拖曳…（Esc 取消）':'用滑鼠畫路徑（動態草圖）';if(arm)b.style.outline='2px solid #ff4d6d';
    const sm=el('select');sm.id='aeSkSm';[[10,'照手抖（很多關鍵影格）'],[30,'一般'],[60,'平滑'],[90,'很平滑']].forEach(([v,t])=>{const o=el('option');o.value=v;o.textContent=t;sm.append(o);});sm.value=localStorage.getItem('raby_ae_sksm')||'30';sm.onchange=()=>{try{localStorage.setItem('raby_ae_sksm',sm.value);}catch(e){}sm.blur();};
    const spd=el('select');spd.id='aeSkSp';[[1,'照真實速度'],[.5,'慢放（錄 2 秒＝動畫 1 秒）'],[2,'快放（錄 1 秒＝動畫 2 秒）']].forEach(([v,t])=>{const o=el('option');o.value=v;o.textContent=t;spd.append(o);});spd.value=String(arm?.speed||1);
    b.onclick=()=>{if(l.par){toast('有父圖層的圖層不能錄路徑');return;}arm=arm?null:{id:l.id,speed:+spd.value};toast(arm?'從目前時間開始錄：在畫面上按住拖曳，放開就停':'取消錄路徑');buildProps();};
    const tip=el('div');tip.style.cssText='font-size:11px;color:var(--mut,#999);margin-top:4px';tip.textContent='錄下來會取代那段時間原本的位置動畫。圖層中心跟著滑鼠走。';
    const row=(t,c)=>{const d=el('label');d.style.cssText='display:flex;gap:6px;align-items:center;margin-top:4px;font-size:12px';d.append(document.createTextNode(t),c);return d;};
    box.append(b,row('平滑',sm),row('速度',spd),tip);let n=h.nextSibling;h.parentNode.insertBefore(box,n);};
  window.aeSketch={apply,simplify};
})();
/* v247 數字跳動（像動態設計常做的計數器）：文字圖層 `l.cnt={from,to,st（圖層開始後幾秒開始跳）,dur,e（變化方式，同 EASE）,dec（小數位）,sep（千分位：','／' '／''）,pre,suf,unit（''／'K'／'萬'）}`。
   畫的時候把字暫時換成算出來的數字（drawLayer 包一層），所以字型、顏色、描邊、漸層、逐字動畫、進出場、遮罩都照用。
   現成：金額（NT$）、百分比、人數（+）、年份（不加千分位）、倒數。限制：數字寬度會跟著變（不是等寬數字），置中的字會左右晃一點，靠左對齊比較穩。 */
(function(){
  const PRE={money:['金額 NT$ 0 → 1,280,000',{from:0,to:1280000,pre:'NT$ ',dec:0,sep:','}],pct:['百分比 0% → 98%',{from:0,to:98,suf:'%',dec:0}],people:['人數 0 → 25,000+',{from:0,to:25000,suf:'+',dec:0,sep:','}],
    year:['年份 1990 → 2026',{from:1990,to:2026,dec:0,sep:''}],rating:['評分 0.0 → 4.9',{from:0,to:4.9,dec:1}],down:['倒數 10 → 0',{from:10,to:0,dec:0,e:'linear'}],wan:['萬 0 → 120 萬',{from:0,to:1200000,unit:'萬',dec:0}]};
  function valueAt(l,t){const c=l.cnt,st=+c.st||0,d=Math.max(.05,c.dur??Math.max(.5,(l.out-l.in)-st-.3)),p=clamp((t-l.in-st)/d,0,1);return c.from+(c.to-c.from)*ez(c.e||'out',p);}
  function fmt(c,v){let u='';if(c.unit==='萬'){v/=1e4;u='萬';}else if(c.unit==='K'){v/=1e3;u='K';}else if(c.unit==='M'){v/=1e6;u='M';}
    const d=clamp(c.dec|0,0,4);let s=Math.abs(v).toFixed(d);if(c.sep!==''){const sp=c.sep??',',[i,f]=s.split('.');s=i.replace(/\B(?=(\d{3})+(?!\d))/g,sp)+(f!=null?'.'+f:'');}return (v<0&&+s.replace(/[^\d.]/g,'')!==0?'-':'')+(c.pre||'')+s+u+(c.suf||'');}
  const _dl=drawLayer;drawLayer=function(l,t0){if(!l||l.type!=='text'||!l.cnt)return _dl.apply(this,arguments);const old=l.text;l.text=fmt(l.cnt,valueAt(l,t0));try{return _dl.apply(this,arguments);}finally{l.text=old;}};
  function set(l,a){if(l.type!=='text')throw new Error('數字跳動只能用在文字圖層');if(a.off){delete l.cnt;return null;}let c={...(l.cnt||{from:0,to:1000,dec:0,sep:',',e:'out'})};
    if(a.preset){const p=PRE[a.preset];if(!p)throw new Error('沒有這個現成樣式');c={from:0,to:1000,dec:0,sep:',',e:'out',...p[1],p:a.preset};}
    const num=(k,v)=>{if(v!=null&&Number.isFinite(+v))c[k]=+v;};num('from',a.from);num('to',a.to);num('st',a.start);num('dec',a.decimals);if(a.dur!=null)c.dur=+a.dur>0?+a.dur:undefined;
    if(a.sep!=null)c.sep=String(a.sep);if(a.prefix!=null)c.pre=String(a.prefix);if(a.suffix!=null)c.suf=String(a.suffix);if(a.unit!=null)c.unit=String(a.unit);if(a.ease)c.e=pick(a.ease,EASE,'out');
    if(!a.preset&&['from','to','decimals','prefix','suffix','sep','unit'].some(k=>a[k]!=null))delete c.p;l.cnt=c;if(!l.text||/^[\d,.\s]*$/.test(l.text))l.text=fmt(c,c.to);return c;}
  reg('text.counter','數字跳動：文字變成從一個數字跳到另一個數字（金額、百分比、人數）','layer, preset（'+Object.keys(PRE).join('、')+'）, from, to, start（圖層開始後幾秒開始）, dur（跳幾秒，不給＝到圖層結束前）, decimals, sep（千分位符號，空字串＝不要）, prefix, suffix, unit（K、萬、M）, ease, off',a=>{const l=cmdLayer(a);const r=set(l,a);commit();buildProps&&buildProps();return r;});
  reg('layer.addCounter','新增一個數字跳動的文字圖層','preset、from、to、prefix、suffix…（同 text.counter）, size, color',a=>{runCmd('layer.addText',{text:'0',size:a.size||14,color:a.color||'#ffffff',weight:900});const l=sel();l.anIn='none';l.anOut='none';set(l,{preset:a.preset||(a.from==null&&a.to==null?'people':null),...a});commit();buildProps&&buildProps();return{layer:l.id,cnt:l.cnt};});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||l.type!=='text')return;
    const box=el('div','cntBox'),h=el('h4','','數字跳動');box.append(h);const run=a=>{try{set(l,a);commit();buildProps();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeCnt';s.append(new Option('不要（一般文字）',''));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));s.append(new Option('自訂','custom'));
    s.value=l.cnt?(l.cnt.p&&PRE[l.cnt.p]?l.cnt.p:'custom'):'';s.onchange=()=>{s.blur();run(s.value===''?{off:true}:s.value==='custom'?{from:0,to:1000}:{preset:s.value});};box.append(row('數字',s));
    if(l.cnt){const c=l.cnt,inp=(k,v,f,w)=>{const i=el('input');i.value=v??'';i.style.width=(w||70)+'px';i.onchange=()=>{f(i.value);i.blur();};return i;};
      box.append(row('從',inp('from',c.from,v=>run({from:v})),el('span','hint','到'),inp('to',c.to,v=>run({to:v}))));
      box.append(row('前面',inp('pre',c.pre,v=>run({prefix:v}),60),el('span','hint','後面'),inp('suf',c.suf,v=>run({suffix:v}),60)));
      const dc=el('select');[0,1,2].forEach(n=>dc.append(new Option(n?n+' 位小數':'整數',n)));dc.value=c.dec|0;dc.onchange=()=>{dc.blur();run({decimals:+dc.value});};
      const sp=el('select');[[',','1,000'],['','1000'],[' ','1 000']].forEach(([v,t])=>sp.append(new Option(t,v)));sp.value=c.sep??',';sp.onchange=()=>{sp.blur();run({sep:sp.value});};
      const un=el('select');[['','不換單位'],['K','K（千）'],['萬','萬'],['M','M（百萬）']].forEach(([v,t])=>un.append(new Option(t,v)));un.value=c.unit||'';un.onchange=()=>{un.blur();run({unit:un.value});};box.append(row('格式',dc,sp,un));
      const ea=el('select');EASE.filter(x=>x[0]!=='hold').forEach(([v,t])=>ea.append(new Option(t,v)));ea.value=c.e||'out';ea.onchange=()=>{ea.blur();run({ease:ea.value});};
      box.append(row('開始',inp('st',c.st||0,v=>run({start:v}),50),el('span','hint','秒後，跳'),inp('dur',c.dur??'',v=>run({dur:v||0}),50),el('span','hint','秒（空白＝到結束）')),row('變化',ea));
      const tip=el('div','hint');tip.textContent='數字會變寬變窄，靠左對齊比較不會晃。';box.append(tip);}
    const at=P.querySelector('.gfBox')||P.querySelector('.esBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
  const ref=document.getElementById('bNull')||document.getElementById('bCam');if(ref){const b=el('button','','＋數字');b.id='bCounter';b.title='加一個會跳動的數字（金額、百分比、人數）';b.onclick=async()=>{const v=await rabyChoose('數字跳動',Object.entries(PRE).map(([k,p])=>[k,p[0],'']));if(!v)return;try{CMDS['layer.addCounter'].run({preset:v});C.t=0;}catch(e){toast(e.message);}};ref.after(b);}
  window.aeCounter={valueAt,fmt,PRE,set};
})();
/* v253 生成圖層（像動態設計軟體的「分形雜訊」「四色漸層」「放射光」這類自己產生畫面的效果，做法自己寫）：
   `l.gen={k:'noise'|'grad4'|'stripes'|'rays',c1,c2,c3,c4,sc 大小 %,sp 速度 %,ct 對比,br 亮度,oc 細節層數,ang 角度,n 光芒數,soft,p 預設名}` 的圖片圖層（跟 v193 調整圖層一樣 l.img 是畫面大小的畫布）。
   每格照時間在小畫布逐點算（雜訊在長邊 280、四色 360、條紋／光芒在長邊 720），再放大到畫面大小，所以位置縮放、透明度、遮罩、混合模式、效果、父子都照一般圖層。
   全部用固定亂數算，預覽和匯出每次一樣。存檔時圖不存，打開自動重算。 */
(function(){
  const mkImg=()=>{const c=document.createElement('canvas');Object.defineProperty(c,'naturalWidth',{get(){return c.width;}});Object.defineProperty(c,'naturalHeight',{get(){return c.height;}});return c;};
  const KINDS=[['noise','雲霧／煙（雜訊紋理）'],['grad4','流動四色漸層'],['stripes','移動條紋'],['rays','放射光芒']];
  const PRE={smoke:['煙霧（深色）',{k:'noise',c1:'#0b0d12',c2:'#c9ced8',sc:100,sp:40,ct:110,br:-10,oc:5}],clouds:['藍天白雲',{k:'noise',c1:'#3d7bd8',c2:'#ffffff',sc:140,sp:25,ct:120,br:0,oc:5}],lava:['熔岩火焰',{k:'noise',c1:'#1a0400',c2:'#ff8a1e',sc:70,sp:80,ct:150,br:0,oc:4}],
    mist:['柔和薄霧',{k:'noise',c1:'#f4efe8',c2:'#d8cfc4',sc:180,sp:20,ct:80,br:0,oc:3}],aurora:['極光漸層',{k:'grad4',c1:'#0f2b5b',c2:'#17c3a5',c3:'#7a3cff',c4:'#0b1026',sp:60}],pastel:['粉嫩漸層',{k:'grad4',c1:'#ffd6e0',c2:'#c9e4ff',c3:'#fff1c1',c4:'#e3d5ff',sp:50}],
    sunset:['夕陽漸層',{k:'grad4',c1:'#ff7a59',c2:'#ffc15e',c3:'#c2407a',c4:'#2b1a4a',sp:40}],stripes:['斜條紋（移動）',{k:'stripes',c1:'#111111',c2:'#ffd400',sc:100,sp:60,ang:45,soft:5}],
    sun:['放射光芒（旋轉）',{k:'rays',c1:'#ff9f1c',c2:'#ffe066',sc:100,sp:30,n:16,soft:40}],comic:['漫畫集中線',{k:'rays',c1:'#ffffff',c2:'#111111',sc:100,sp:0,n:48,soft:5}]};
  const DEF={k:'noise',c1:'#0b0d12',c2:'#c9ced8',c3:'#7a3cff',c4:'#17c3a5',sc:100,sp:50,ct:100,br:0,oc:4,ang:45,n:16,soft:20};
  const hx=h=>{h=String(h||'#000').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return[n>>16&255,n>>8&255,n&255];};
  const hash=(i,j,k)=>{let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,2147483647);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
  const sm=t=>t*t*(3-2*t);
  function noise3(x,y,z){const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),fx=sm(x-i),fy=sm(y-j),fz=sm(z-k);const L=(a,b,t)=>a+(b-a)*t;
    const c=(dz)=>L(L(hash(i,j,k+dz),hash(i+1,j,k+dz),fx),L(hash(i,j+1,k+dz),hash(i+1,j+1,k+dz),fx),fy);return L(c(0),c(1),fz);}
  const LO=document.createElement('canvas');
  function render(g,t,W,H,out){g={...DEF,...g};const fine=g.k==='stripes'||g.k==='rays',lm=fine?720:g.k==='noise'?280:360,s=Math.min(1,lm/Math.max(W,H)),w=Math.max(8,Math.round(W*s)),h=Math.max(8,Math.round(H*s));
    if(LO.width!==w||LO.height!==h){LO.width=w;LO.height=h;}const lx=LO.getContext('2d'),im=lx.createImageData(w,h),d=im.data,A=hx(g.c1),B=hx(g.c2),Cc=hx(g.c3),D=hx(g.c4),sp=(+g.sp||0)/100,sc=Math.max(.05,(+g.sc||100)/100),asp=W/H;
    const put=(o,r,gg,b)=>{d[o]=r;d[o+1]=gg;d[o+2]=b;d[o+3]=255;};
    if(g.k==='noise'){const oc=Math.max(1,Math.min(6,Math.round(g.oc||4))),ct=(+g.ct||100)/100,br=(+g.br||0)/100,z=t*sp*.6,dr=t*sp*.15,f0=3/sc;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=x/w*asp*f0+dr,v=y/h*f0,a=.5,f=1,sum=0,nm=0;for(let o=0;o<oc;o++){sum+=a*noise3(u*f,v*f,z*f+o*17.3);nm+=a;a*=.5;f*=2.03;}
        let q=(sum/nm-.5)*2*ct+.5+br;q=q<0?0:q>1?1:q;put((y*w+x)*4,A[0]+(B[0]-A[0])*q,A[1]+(B[1]-A[1])*q,A[2]+(B[2]-A[2])*q);}}
    else if(g.k==='grad4'){const cols=[A,B,Cc,D],P=[0,1,2,3].map(i=>{const ph=i*1.7+.4,fr=.7+i*.23;return[.5+.38*Math.sin(t*sp*fr+ph)*(i%2?1:-1),.5+.38*Math.cos(t*sp*fr*.8+ph*1.3)];});
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/w,v=y/h;let r=0,gg=0,b=0,ws=0;for(let i=0;i<4;i++){const dx=(u-P[i][0])*asp,dy=v-P[i][1],wt=1/Math.pow(dx*dx+dy*dy+.002,1.15);r+=cols[i][0]*wt;gg+=cols[i][1]*wt;b+=cols[i][2]*wt;ws+=wt;}put((y*w+x)*4,r/ws,gg/ws,b/ws);}}
    else if(g.k==='stripes'){const an=(+g.ang||0)*Math.PI/180,ca=Math.cos(an),sa=Math.sin(an),per=Math.max(2,.08*sc*Math.max(w,h)),so=Math.max(.002,(+g.soft||0)/200),ph=t*sp;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){let f=((x*ca+y*sa)/per+ph)%1;if(f<0)f+=1;const e=Math.min(f,1-f)*2,q=sm(Math.max(0,Math.min(1,(e-.5)/so*.5+.5)));put((y*w+x)*4,A[0]+(B[0]-A[0])*q,A[1]+(B[1]-A[1])*q,A[2]+(B[2]-A[2])*q);}}
    else{const n=Math.max(2,Math.min(120,Math.round(g.n||16))),so=Math.max(.01,(+g.soft||0)/100),rot=t*sp*.5,cx=w/2,cy=h/2,R=Math.hypot(w,h)/2*sc;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=Math.atan2(y-cy,x-cx)+rot,c=.5+.5*Math.cos(a*n),q0=sm(Math.max(0,Math.min(1,(c-.5)/so+.5))),rr=Math.hypot(x-cx,y-cy)/R,fade=1-sm(Math.max(0,Math.min(1,rr))),q=q0*(.35+.65*fade);put((y*w+x)*4,A[0]+(B[0]-A[0])*q,A[1]+(B[1]-A[1])*q,A[2]+(B[2]-A[2])*q);}}
    lx.putImageData(im,0,0);const ox=out.getContext('2d');ox.setTransform(1,0,0,1,0,0);ox.globalAlpha=1;ox.globalCompositeOperation='copy';ox.filter='none';ox.imageSmoothingEnabled=true;ox.imageSmoothingQuality='high';ox.drawImage(LO,0,0,W,H);ox.globalCompositeOperation='source-over';}
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(l&&l.gen&&t0>=l.in&&t0<l.out){const W=cv.width,H=cv.height;if(!l.img||!l.img.getContext)l.img=mkImg();const c=l.img;if(c.width!==W||c.height!==H){c.width=W;c.height=H;l._gk=null;}
      const tl=t0-l.in,k=JSON.stringify(l.gen)+'|'+W+'x'+H+'|'+Math.round(tl*(C.fps||30)*2);if(l._gk!==k){render(l.gen,tl,W,H,c);l._gk=k;}}return _dl.apply(this,arguments);};
  const clampN=(v,lo,hi)=>Math.max(lo,Math.min(hi,+v));
  function norm(g,o){g={...g};if(o.preset){const p=PRE[o.preset];if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));g={...DEF,...p[1],p:o.preset};}
    if(o.kind!=null){if(!KINDS.some(x=>x[0]===o.kind))throw new Error('kind 要是 '+KINDS.map(x=>x[0]).join('、'));g.k=o.kind;g.p='custom';}
    const m={color1:'c1',color2:'c2',color3:'c3',color4:'c4'};for(const a in m)if(o[a]!=null){g[m[a]]=String(o[a]);g.p='custom';}
    const nm={scale:['sc',5,400],speed:['sp',0,400],contrast:['ct',10,300],brightness:['br',-100,100],detail:['oc',1,6],angle:['ang',-180,180],rays:['n',2,120],softness:['soft',0,100]};
    for(const a in nm)if(o[a]!=null){g[nm[a][0]]=clampN(o[a],nm[a][1],nm[a][2]);g.p='custom';}return g;}
  function add(o){o=o||{};const g=norm({...DEF,...(o.preset?{}:PRE.smoke[1]),p:o.preset?undefined:'smoke'},{...o,preset:o.preset||(o.kind?null:'smoke')});
    const l=newLayer('image',{name:'生成：'+((PRE[g.p]||[])[0]||KINDS.find(k=>k[0]===g.k)[1]),img:mkImg(),w:100,x:50,y:50,anIn:'none',anOut:'none',inDur:0,outDur:0,in:0,out:C.dur,gen:g});
    l.img.width=cv.width;l.img.height=cv.height;C.layers.splice(o.top?C.layers.length:0,0,l);C.sel=l.id;return l;}
  const find=a=>{const l=a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l)throw new Error('找不到圖層');if(!l.gen)throw new Error('這不是生成圖層');return l;};
  window.aeGen={add,render,PRE,KINDS};
  reg('layer.addGenerator','加一個生成圖層（煙霧雲、流動四色漸層、移動條紋、放射光芒），預設放在最下面當背景','preset（'+Object.keys(PRE).join('／')+'）或 kind（noise／grad4／stripes／rays）、color1-4、scale、speed、contrast、brightness、detail（1-6）、angle、rays、softness、top（true＝放最上面）',a=>add(a||{}).id);
  reg('layer.generator','改生成圖層','layer, preset, kind, color1-4, scale, speed, contrast, brightness, detail, angle, rays, softness',a=>{const l=find(a);l.gen=norm(l.gen,a||{});l._gk=null;return l.gen;});
  const ref=document.getElementById('bAdjL')||document.getElementById('bCam');if(ref){const b=el('button','','＋生成');b.id='bGen';b.title='加一個會動的背景：煙霧、雲、流動漸層、條紋、放射光芒（自己算出來的，不用素材）';
    b.onclick=async()=>{const v=await rabyChoose('要加哪一種會動的背景？',Object.entries(PRE).map(([k,p])=>[k,p[0]]));if(!v)return;act('layer.addGenerator',{preset:v});toast('已加在最下面當背景，右邊可以換顏色、大小、速度');};ref.after(b);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!l.gen)return;const P=$('#props'),g={...DEF,...l.gen};const box=el('div');box.className='genBox';box.append(el('h4','','生成圖層（會動的背景）'));
    const rw=(t,c)=>{const d=el('div','row');d.style.cssText='display:flex;gap:8px;align-items:center;margin:4px 0';const s=el('span');s.textContent=t;s.style.minWidth='64px';d.append(s,c);return d;};
    const go=(o,c)=>{try{runCmd('layer.generator',{layer:l.id,...o});draw();if(c){commit();buildProps();}}catch(e){toast(e.message);}};
    const ps=el('select');ps.id='genPre';ps.append(new Option('現成…',''));Object.entries(PRE).forEach(([k,p])=>ps.append(new Option(p[0],k)));ps.value=PRE[g.p]?g.p:'';ps.onchange=()=>{if(ps.value)go({preset:ps.value},1);};box.append(rw('樣式',ps));
    const ks=el('select');ks.id='genKind';KINDS.forEach(([k,t])=>ks.append(new Option(t,k)));ks.value=g.k;ks.onchange=()=>go({kind:ks.value},1);box.append(rw('種類',ks));
    const cn=g.k==='grad4'?4:2;for(let i=1;i<=cn;i++){const c=el('input');c.type='color';c.value=g['c'+i];c.oninput=()=>go({['color'+i]:c.value});c.onchange=()=>{commit();};box.append(rw(cn===2?(i===1?'暗的顏色':'亮的顏色'):'顏色 '+i,c));}
    const rg=(t,arg,k,lo,hi)=>{const i=el('input');i.type='range';i.min=lo;i.max=hi;i.value=g[k];i.style.flex='1';i.dataset.k=k;i.oninput=()=>go({[arg]:+i.value});i.onchange=()=>{commit();i.blur();};box.append(rw(t,i));};
    if(g.k!=='grad4')rg('大小','scale','sc',5,400);rg('速度','speed','sp',0,400);
    if(g.k==='noise'){rg('對比','contrast','ct',10,300);rg('亮度','brightness','br',-100,100);rg('細節','detail','oc',1,6);}
    if(g.k==='stripes'){rg('角度','angle','ang',-180,180);rg('邊緣柔和','softness','soft',0,100);}
    if(g.k==='rays'){rg('光芒數','rays','n',2,120);rg('邊緣柔和','softness','soft',0,100);}
    box.append(el('p','hint','是程式算出來的畫面，預覽和匯出每次一樣。想當背景就放最下面；想疊在照片上可以把混合模式改成「濾色」或「覆蓋」（在「效果」段落）。'));P.prepend(box);};
})();

/* ---------- v259 動畫預設集（把一個圖層的動畫存起來，套到別的圖層；可匯出給同事） ---------- */
(function(){
  const R=v=>Math.round(v*1000)/1000;
  const ANIM=['anIn','inDur','anOut','outDur','loop','ex','wg','mb','echo','sweep','ta','mps','ao','ar'],STYLE=['fx','bm','gf'];
  const KEY='raby-ae-anims';
  const BUILT={
    pushIn:['慢慢推近（整段放大 12%）',{kf:{scale:[{dt:0,m:1},{de:0,m:1.12}]},anIn:'fade',inDur:.4}],
    drift:['左右慢移（整段）',{kf:{x:[{dt:0,a:-3},{de:0,a:3}]}}],
    hero:['商品亮相（彈出＋光澤掃過＋柔和投影）',{anIn:'pop',inDur:.6,sweep:{start:.7,dur:.9,w:18,ang:20,int:.8,color:'#ffffff',rep:0},fx:{sh:{c:'#000000',dist:10,ang:120,blur:24,op:45}}}],
    floatCard:['浮動卡片（飄浮＋投影）',{anIn:'up',inDur:.5,loop:'float',fx:{sh:{c:'#000000',dist:14,ang:120,blur:30,op:35}}}],
    neon:['霓虹閃爍（光暈＋閃爍）',{anIn:'fade',inDur:.3,loop:'blink',fx:{gl:{c:'#36f1ff',r:24,amt:80}}}],
    spinIn:['轉進來（旋轉 -90°→0、放大）',{kf:{rot:[{dt:0,a:-90,e:'out'},{dt:.7,a:0}],scale:[{dt:0,m:.4,e:'out'},{dt:.7,m:1}],op:[{dt:0,v:0},{dt:.3,v:100}]},anIn:'none'}],
    slam:['重擊落下（從大縮回＋震動）',{kf:{scale:[{dt:0,m:2.2,e:'in'},{dt:.35,m:1}],op:[{dt:0,v:0},{dt:.15,v:100}]},anIn:'none',wg:{pos:.6,rot:.4,sc:0,f:12,p:'shake'}}],
    exitUp:['最後往上飛走',{kf:{y:[{de:-.6,a:0,e:'in'},{de:0,a:-60}],op:[{de:-.3,v:100},{de:0,v:0}]},anOut:'none'}]};
  const lib=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){return{};}};const put=o=>{try{localStorage.setItem(KEY,JSON.stringify(o));}catch(e){throw new Error('存不下（瀏覽器空間滿了）');}};
  const all=()=>{const u=lib(),o={};for(const k in BUILT)o[k]={name:BUILT[k][0],p:BUILT[k][1],built:true};for(const k in u)o['u:'+k]={name:k,p:u[k]};return o;};
  const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
  function capture(l,style){const L=Math.max(.05,l.out-l.in),p={len:R(L),kf:{}};for(const k in l.kf||{}){const a=l.kf[k];if(!a||!a.length)continue;
      p.kf[k]=a.map(f=>{const dt=f.t-l.in;return dt>L/2?{de:R(f.t-l.out),v:f.v,e:f.e}:{dt:R(dt),v:f.v,e:f.e};});}
    for(const k of ANIM)if(l[k]!=null)p[k]=clone(l[k]);if(style)for(const k of STYLE)if(l[k]!=null)p[k]=clone(l[k]);p.type=l.type;return p;}
  const okProp=(l,k)=>!(((k==='ts'||k==='te'||k==='inr')&&l.type!=='shape')||(k==='ls'&&l.type!=='text')||(k==='tpo'&&!l.tp));
  function applyP(l,p){if(!l||l.type==='camera'||l.type==='audio')throw new Error('這種圖層不能套動畫');const L=Math.max(.05,l.out-l.in);let n=0,skip=0;l.kf=l.kf||{};
    for(const k in p.kf||{}){if(!okProp(l,k)){skip++;continue;}const cur=+(val(l,k,l.in)??0);
      const ks=p.kf[k].map(f=>{let t=f.de!=null?l.out+f.de:l.in+f.dt;t=R(Math.max(l.in,Math.min(l.out,t)));const v=f.m!=null?cur*f.m:f.a!=null?cur+f.a:f.v;return{t,v:typeof v==='number'?R(v):v,e:f.e};}).sort((a,b)=>a.t-b.t);
      const ded=[];for(const f of ks){if(ded.length&&Math.abs(ded[ded.length-1].t-f.t)<1e-3)ded[ded.length-1]=f;else ded.push(f);}l.kf[k]=ded;n+=ded.length;}
    for(const k of ANIM)if(p[k]!==undefined){if(k==='ta'&&l.type!=='text')continue;l[k]=clone(p[k]);}
    for(const k of STYLE)if(p[k]!==undefined)l[k]=clone(p[k]);
    if((l.anIn==='ta'||l.anOut==='ta')&&l.type!=='text'){if(l.anIn==='ta')l.anIn='fade';if(l.anOut==='ta')l.anOut='fade';}
    return{keys:n,skipped:skip};}
  function findP(name){const A=all();if(A[name])return A[name];if(A['u:'+name])return A['u:'+name];const hit=Object.values(A).find(x=>x.name===name);if(!hit)throw new Error('找不到動畫預設：'+name);return hit;}
  window.aeAnimPresets={capture,applyP,all,BUILT};
  reg('anim.save','把圖層的動畫存成預設（存在這台電腦，所有專案都能用）','layer, name, style（true＝連效果、混合模式、漸層一起存）',a=>{const l=cmdLayer(a);const name=String(a.name||'').trim();if(!name)throw new Error('要給名字');if(BUILT[name])throw new Error('不能跟內建的同名');
    const p=capture(l,!!a.style);const has=Object.keys(p.kf).length||ANIM.some(k=>p[k]!=null&&!(k==='anIn'&&p[k]==='none')&&!(k==='anOut'&&p[k]==='none')&&!(k==='loop'&&p[k]==='none'));if(!has)throw new Error('這個圖層沒有動畫可以存');
    const u=lib();u[name]=p;put(u);return{nocommit:true,result:{name,props:Object.keys(p.kf),len:p.len}};});
  reg('anim.apply','把動畫預設套到圖層（關鍵影格照圖層的開始／結束放；放大推近這種是照目前的數值算）','layers（id 陣列，預設＝選取的）, name',a=>{const p=findP(a.name).p;const ids=a.layers&&a.layers.length?a.layers:[sel()&&sel().id];let k=0,sk=0,n=0;
    for(const id of ids){const l=C.layers.find(x=>x.id===+id||x.name===id);if(!l)continue;const r=applyP(l,p);k+=r.keys;sk+=r.skipped;n++;}if(!n)throw new Error('沒有選取圖層');return{layers:n,keys:k,skipped:sk};});
  reg('anim.delete','刪掉自己存的動畫預設','name',a=>{const u=lib();if(!u[a.name])throw new Error('沒有這個（內建的不能刪）：'+a.name);delete u[a.name];put(u);return{nocommit:true,result:true};});
  reg('anim.list','列出動畫預設','',()=>({nocommit:true,result:Object.entries(all()).map(([id,x])=>({id,name:x.name,built:!!x.built}))}));
  reg('anim.export','把自己存的動畫預設存成檔案（給同事）','noDownload',a=>{const u=lib();if(!Object.keys(u).length)throw new Error('還沒有自己存的動畫預設');const txt=JSON.stringify({raby:'ae-anims',v:1,items:u},null,1);
    if(!a.noDownload){const b=new Blob([txt],{type:'application/json'}),x=document.createElement('a');x.href=URL.createObjectURL(b);x.download='動畫預設.json';x.click();setTimeout(()=>URL.revokeObjectURL(x.href),5000);}return{nocommit:true,result:{count:Object.keys(u).length,text:a.noDownload?txt:undefined}};});
  reg('anim.import','讀入同事給的動畫預設檔（同名會覆蓋）','text（檔案內容）',a=>{let o;try{o=JSON.parse(a.text);}catch(e){throw new Error('不是動畫預設檔');}if(!o||o.raby!=='ae-anims'||!o.items)throw new Error('不是動畫預設檔');
    const u=lib();let n=0;for(const k in o.items){if(BUILT[k])continue;const p=o.items[k];if(!p||typeof p!=='object')continue;u[k]=p;n++;}put(u);return{nocommit:true,result:{count:n}};});
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','apBox'),h=el('h4','','動畫預設集');box.append(h);const s=el('select');s.id='apSel';const A=all();
    s.innerHTML='<optgroup label="內建">'+Object.entries(A).filter(x=>x[1].built).map(([k,x])=>`<option value="${k}">${x.name}</option>`).join('')+'</optgroup>'+(Object.keys(lib()).length?'<optgroup label="我的">'+Object.entries(A).filter(x=>!x[1].built).map(([k,x])=>`<option value="${k}"></option>`).join('')+'</optgroup>':'');
    [...s.querySelectorAll('optgroup[label="我的"] option')].forEach(o=>o.textContent=A[o.value].name);
    const ba=el('button','pri','套用');ba.id='apApply';ba.onclick=()=>{try{const r=CMDS['anim.apply'].run({name:s.value});commit();buildProps();toast('已套用「'+A[s.value].name+'」'+(r.skipped?'（有 '+r.skipped+' 項這種圖層不能用，跳過）':''));}catch(e){toast(e.message);}};
    const bs=el('button','','存這層的動畫…');bs.id='apSave';bs.onclick=async()=>{const r=await rabyChoose('存成動畫預設',[['a','只存動畫'],['s','動畫＋效果、混合模式、漸層']]);if(!r)return;const n=await rabyAsk('動畫預設的名字',l.name+' 的動畫');if(!n)return;
      try{CMDS['anim.save'].run({name:n,style:r==='s'});buildProps();toast('已存「'+n+'」，別的圖層、別的專案都能套');}catch(e){toast(e.message);}};
    const bd=el('button','','刪除');bd.id='apDel';bd.disabled=!s.value.startsWith('u:');s.onchange=()=>{bd.disabled=!s.value.startsWith('u:');};
    bd.onclick=async()=>{const nm=A[s.value].name;if(!await rabyConfirm('刪掉動畫預設「'+nm+'」？'))return;try{CMDS['anim.delete'].run({name:nm});buildProps();}catch(e){toast(e.message);}};
    const be=el('button','','匯出…');be.id='apExp';be.title='把自己存的動畫預設存成檔案給同事';be.onclick=()=>{try{CMDS['anim.export'].run({});}catch(e){toast(e.message);}};
    const bi=el('button','','匯入…');bi.id='apImp';bi.onclick=()=>{const f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=async()=>{const x=f.files[0];if(!x)return;try{const r=CMDS['anim.import'].run({text:await x.text()});buildProps();toast('讀入 '+r.result.count+' 個動畫預設');}catch(e){toast(e.message);}};f.click();};
    box.append(row('',s,ba),row('',bs,bd),row('',be,bi),el('p','hint','關鍵影格照這層的開始和結束放（後半段的動畫會貼齊結尾），推近、慢移這類照目前的大小位置算。'));
    const kc=P.querySelector('.kcBox');kc?kc.before(box):P.append(box);};
})();

/* v265 聲音頻譜圖層（像動態軟體的「聲音頻譜」效果，做法自己寫）：`l.spec={src 聲音／影片圖層 id,k:'bars'|'mirror'|'wave'|'circle',n 條數,c1,c2,lo,hi 頻率範圍 Hz,rel 放開秒,gain %,gap 間隔 %,rnd 圓角}` 的圖片圖層（l.img 是自己的畫布，存檔不存圖）。
   聲音先算好頻譜表（22050Hz、每秒 60 格、2048 點 FFT、96 個對數頻帶、dB 照整首第 98 百分位往下 60dB 正規化），每格照圖層時間（aeVT 換成素材時間）查表，上升立刻跟、下降照 rel 慢慢掉，所以預覽和匯出一樣。 */
(function(){
  const mkImg=()=>{const c=document.createElement('canvas');Object.defineProperty(c,'naturalWidth',{get(){return c.width;}});Object.defineProperty(c,'naturalHeight',{get(){return c.height;}});return c;};
  const FR=60,NB=96,SR=22050,N=2048,TAB=new Map(),BUSY=new Set();
  const STY=[['bars','長條（由下往上）'],['mirror','長條（上下對稱）'],['wave','波形線'],['circle','圓形放射']];
  const DEF={k:'bars',n:48,c1:'#31a8ff',c2:'#ff4d8d',lo:40,hi:12000,rel:.18,gain:100,gap:35,rnd:true};
  const key=s=>s.id+'|'+(s.vfile?s.vfile.name+s.vfile.size:'');
  function fft(re,im){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
    for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const u=i+j,v=u+len/2,tr=re[v]*cr-im[v]*ci,ti=re[v]*ci+im[v]*cr;re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr;}}}}
  async function build(s){const k=key(s);if(TAB.has(k))return TAB.get(k);if(!s.vfile)throw new Error('來源圖層沒有聲音檔');
    let ab;try{ab=await rabyAud.decode(s.vfile);}catch(e){throw new Error('這個檔案讀不到聲音');}
    const n=Math.max(1,Math.ceil(ab.duration*SR)),oc=new OfflineAudioContext(1,n,SR),src=oc.createBufferSource();src.buffer=ab;src.connect(oc.destination);src.start();const x=(await oc.startRendering()).getChannelData(0);
    const hop=SR/FR,m=Math.ceil(x.length/hop),win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));
    const edges=[];for(let b=0;b<=NB;b++)edges.push(Math.max(1,Math.round(30*Math.pow(11000/30,b/NB)*N/SR)));for(let b=1;b<=NB;b++)if(edges[b]<=edges[b-1])edges[b]=edges[b-1]+1;
    const db=new Float32Array(m*NB),re=new Float32Array(N),im=new Float32Array(N);
    for(let f=0;f<m;f++){const c=Math.round(f*hop);for(let i=0;i<N;i++){const j=c-N/2+i;re[i]=(j>=0&&j<x.length?x[j]:0)*win[i];im[i]=0;}fft(re,im);
      for(let b=0;b<NB;b++){let q=0,cn=0;for(let i=edges[b];i<edges[b+1]&&i<N/2;i++){q+=re[i]*re[i]+im[i]*im[i];cn++;}db[f*NB+b]=10*Math.log10(q/(cn||1)+1e-12);}if(f%600===599)await new Promise(r=>setTimeout(r,0));}
    const so=Array.from(db.filter((_,i)=>i%7===0)).sort((a,b)=>a-b),ref=so[Math.floor(so.length*.98)]||0,out=new Uint8Array(m*NB);
    for(let i=0;i<db.length;i++)out[i]=Math.max(0,Math.min(255,Math.round((db[i]-(ref-60))/60*255)));const t={v:out,m,freq:b=>30*Math.pow(11000/30,(b+.5)/NB)};TAB.set(k,t);return t;}
  function valuesAt(l,t){const g={...DEF,...l.spec},F=aeSrc(g.src),s=F&&F.s,n=Math.max(4,Math.min(256,Math.round(g.n))),out=new Float32Array(n);if(!s||!s.vfile)return{out,ok:false};
    const T=TAB.get(key(s));if(!T){const k=key(s);if(!BUSY.has(k)){BUSY.add(k);build(s).then(()=>{BUSY.delete(k);l._sk=null;draw();}).catch(()=>BUSY.delete(k));}return{out,ok:false};}
    if(t<s.in||t>=s.out||s.mute)return{out,ok:true};const st=window.aeVT?aeVT(s,t):(s.vin||0)+(t-s.in);if(!(st>=0))return{out,ok:true};
    const i1=Math.min(T.m-1,Math.floor(st*FR));if(i1<0)return{out,ok:true};const rel=Math.max(.02,Math.min(1,+g.rel||.18)),dec=Math.exp(-1/(FR*rel)),back=Math.ceil(FR*rel*4);
    const lo=Math.max(30,+g.lo||40),hi=Math.min(11000,Math.max(lo*1.5,+g.hi||12000)),b0=NB*Math.log(lo/30)/Math.log(11000/30),b1=NB*Math.log(hi/30)/Math.log(11000/30),gn=(+g.gain||100)/100;
    for(let k=0;k<n;k++){const a=Math.floor(b0+(b1-b0)*k/n),b=Math.max(a+1,Math.floor(b0+(b1-b0)*(k+1)/n));let v=0;for(let i=Math.max(0,i1-back);i<=i1;i++){let q=0;for(let j=a;j<b&&j<NB;j++)q=Math.max(q,T.v[i*NB+j]);v=Math.max(q/255,v*dec);}
      out[k]=Math.min(1,Math.pow(v,1.6)*gn);}return{out,ok:true};}
  function render(l,t,c){const g={...DEF,...l.spec},W=c.width,H=c.height,x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);const {out}=valuesAt(l,t),n=out.length;
    const vv=i=>Math.max(.025,out[i]);x.globalAlpha=1;
    if(g.k==='circle'){const cx=W/2,cy=H/2,r0=W*.26,L=W*.2,half=Math.ceil(n/2),th=Math.max(1.5,2*Math.PI*r0/n*(1-(+g.gap||0)/100));x.lineCap=g.rnd?'round':'butt';x.lineWidth=th;
      for(let i=0;i<n;i++){const pos=i<half?i:n-1-i,k=Math.min(n-1,Math.round(pos*(n-1)/Math.max(1,half-1))),a=-Math.PI/2+2*Math.PI*i/n,len=vv(k)*L+th*.5,ca=Math.cos(a),sa=Math.sin(a);const gr=x.createLinearGradient(cx+ca*r0,cy+sa*r0,cx+ca*(r0+L),cy+sa*(r0+L));gr.addColorStop(0,g.c1);gr.addColorStop(1,g.c2);x.strokeStyle=gr;
        x.beginPath();x.moveTo(cx+ca*r0,cy+sa*r0);x.lineTo(cx+ca*(r0+len),cy+sa*(r0+len));x.stroke();}return;}
    const gr=x.createLinearGradient(0,g.k==='mirror'?H/2:H,0,0);gr.addColorStop(0,g.c1);gr.addColorStop(1,g.c2);
    if(g.k==='wave'){const pts=[];for(let i=0;i<n;i++)pts.push([W*(i+.5)/n,H*.5-vv(i)*H*.46]);const lw=Math.max(2,H*.025);x.lineWidth=lw;x.lineJoin='round';x.lineCap='round';x.strokeStyle=gr;
      const path=(sgn)=>{x.beginPath();x.moveTo(0,H/2);x.lineTo(pts[0][0],H/2+(pts[0][1]-H/2)*sgn);for(let i=1;i<n;i++){const a=pts[i-1],b=pts[i];x.quadraticCurveTo(a[0],H/2+(a[1]-H/2)*sgn,(a[0]+b[0])/2,H/2+((a[1]+b[1])/2-H/2)*sgn);}x.lineTo(pts[n-1][0],H/2+(pts[n-1][1]-H/2)*sgn);x.lineTo(W,H/2);};
      const gm=x.createLinearGradient(0,0,0,H);gm.addColorStop(0,g.c2);gm.addColorStop(.5,g.c1);gm.addColorStop(1,g.c2);x.strokeStyle=gm;path(1);x.stroke();x.globalAlpha=.35;path(-1);x.stroke();x.globalAlpha=1;return;}
    const bw=W/n,w=Math.max(1,bw*(1-(+g.gap||0)/100));x.fillStyle=gr;
    for(let i=0;i<n;i++){const h=vv(i)*(g.k==='mirror'?H:H),X=i*bw+(bw-w)/2,Y=g.k==='mirror'?(H-h)/2:H-h;x.beginPath();if(g.rnd&&x.roundRect)x.roundRect(X,Y,w,h,Math.min(w/2,h/2));else x.rect(X,Y,w,h);x.fill();}}
  const sizeOf=k=>k==='circle'?[1000,1000]:k==='wave'?[1600,500]:[1600,420];
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(l&&l.spec&&t0>=l.in&&t0<l.out){if(!l.img||!l.img.getContext)l.img=mkImg();const[w,h]=sizeOf((l.spec||{}).k);const c=l.img;if(c.width!==w||c.height!==h){c.width=w;c.height=h;l._sk=null;}
      const k=JSON.stringify(l.spec)+'|'+Math.round(t0*FR);if(l._sk!==k){render(l,t0,c);l._sk=k;}}return _dl.apply(this,arguments);};
  const _enc=rabyFast.encode;rabyFast.encode=async function(o){for(const l of aeAll().filter(l=>l.spec)){const s=(aeSrc(l.spec.src)||{}).s||aeAll().find(q=>q.id===l.spec.src);if(s&&s.vfile)try{await build(s);}catch(e){}l._sk=null;}return _enc.apply(this,arguments);};
  const srcs=()=>C.layers.filter(l=>l.vfile&&(l.type==='audio'||l.vid));
  const pickSrc=a=>{if(a.source!=null){const s=C.layers.find(q=>q.id===+a.source||q.name===a.source);if(!s||!s.vfile)throw new Error('找不到這個聲音／影片圖層');return s.id;}const s=srcs()[0];if(!s)throw new Error('先加一段音樂或影片（上方「＋圖片／影片／音樂」）');return s.id;};
  function norm(g,a){g={...g};if(a.style!=null){if(!STY.some(s=>s[0]===a.style))throw new Error('style 要是 '+STY.map(s=>s[0]).join('、'));g.k=a.style;}const num=(k,v,lo,hi)=>{if(v!=null&&isFinite(+v))g[k]=Math.max(lo,Math.min(hi,+v));};
    num('n',a.bars,4,256);num('lo',a.low,30,8000);num('hi',a.high,100,11000);num('rel',a.smooth,.02,1);num('gain',a.gain,10,400);num('gap',a.gap,0,90);if(a.color1)g.c1=String(a.color1);if(a.color2)g.c2=String(a.color2);if(a.round!=null)g.rnd=!!a.round;if(a.source!=null)g.src=pickSrc(a);g.n=Math.round(g.n);return g;}
  function add(a){a=a||{};const g=norm({...DEF,src:pickSrc(a)},a);const l=newLayer('image',{name:'聲音頻譜',img:mkImg(),w:g.k==='circle'?45:80,x:50,y:g.k==='circle'?50:78,anIn:'fade',anOut:'none',inDur:.4,outDur:0,in:0,out:C.dur,spec:g});
    const[w,h]=sizeOf(g.k);l.img.width=w;l.img.height=h;C.layers.push(l);C.sel=l.id;return l;}
  const find=a=>{const l=a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l||!l.spec)throw new Error('先選一個聲音頻譜圖層');return l;};
  window.aeSpectrum={add,build,valuesAt,STY};
  reg('layer.addSpectrum','加聲音頻譜（長條、上下對稱、波形線、圓形放射），跟著音樂跳','source（聲音／影片圖層，不給＝第一個）, style（bars／mirror／wave／circle）, bars（條數）, color1（底部）, color2（頂部）, low, high（頻率 Hz）, smooth（放開秒）, gain（%）, gap（間隔 %）, round',a=>{const l=add(a||{});return{layer:l.id};});
  reg('layer.spectrum','改聲音頻譜圖層','layer, 同上',a=>{const l=find(a);const old=l.spec.k;l.spec=norm(l.spec,a||{});l._sk=null;if(old!==l.spec.k){const[w,h]=sizeOf(l.spec.k);l.img.width=w;l.img.height=h;}return l.spec;});
  const ref=$('#bGen')||$('#bAdjL');if(ref){const b=document.createElement('button');b.id='bSpec';b.textContent='＋聲音頻譜';b.title='加一個跟著音樂跳的頻譜（長條、波形、圓形），適合 Podcast、音樂影片';
    b.onclick=async()=>{if(!srcs().length)return toast('先加一段音樂或影片（上方「＋圖片／影片／音樂」）');const v=await rabyChoose('要哪一種頻譜？',STY.map(s=>[s[0],s[1]]));if(!v)return;try{act('layer.addSpectrum',{style:v});toast('已加聲音頻譜，右邊可以換顏色、條數、靈敏度');}catch(e){toast(e.message);}};ref.after(b);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!l.spec)return;const P=$('#props'),g={...DEF,...l.spec};const box=el('div');box.className='specBox';box.append(el('h4','','聲音頻譜'));
    const rw=(t,c)=>{const d=el('div','row');d.style.cssText='display:flex;gap:8px;align-items:center;margin:4px 0';const s=el('span');s.textContent=t;s.style.minWidth='64px';d.append(s,c);return d;};
    const go=(o,c)=>{try{runCmd('layer.spectrum',{layer:l.id,...o});draw();if(c){commit();buildProps();}}catch(e){toast(e.message);}};
    const ss=el('select');ss.id='specSrc';srcs().forEach(s=>ss.append(new Option(s.name,s.id)));ss.value=g.src;ss.onchange=()=>go({source:+ss.value},1);box.append(rw('跟著',ss));
    const ks=el('select');ks.id='specSty';STY.forEach(([k,t])=>ks.append(new Option(t,k)));ks.value=g.k;ks.onchange=()=>go({style:ks.value},1);box.append(rw('樣式',ks));
    [['color1','c1','底部顏色'],['color2','c2','頂部顏色']].forEach(([a,k,t])=>{const c=el('input');c.type='color';c.value=g[k];c.oninput=()=>go({[a]:c.value});c.onchange=()=>commit();box.append(rw(t,c));});
    const rg=(t,a,k,lo,hi,st)=>{const i=el('input');i.type='range';i.min=lo;i.max=hi;i.step=st||1;i.value=g[k];i.style.flex='1';i.dataset.k=k;i.oninput=()=>go({[a]:+i.value});i.onchange=()=>{commit();i.blur();};box.append(rw(t,i));};
    rg('條數','bars','n',8,128);rg('靈敏度','gain','gain',30,300);rg('放開','smooth','rel',.03,.8,.01);rg('間隔','gap','gap',0,80);rg('最低頻率','low','lo',30,500);rg('最高頻率','high','hi',2000,11000,100);
    const rc=el('label');const ri=el('input');ri.type='checkbox';ri.checked=!!g.rnd;ri.onchange=()=>go({round:ri.checked},1);rc.append(ri,' 圓角');box.append(rw('',rc));
    const tip=el('div');tip.style.cssText='font-size:12px;color:var(--mut);line-height:1.5';tip.textContent='大小、位置、透明度、效果照一般圖層調；靈敏度太高會一直頂到最上面。';box.append(tip);P.prepend(box);};
})();
/* v271 綠幕／藍幕去背（AE 的影片、圖片圖層，跟 PR v141 同一套算法）：l.key={col,tol,soft,spill,choke,view}（換新物件）。
   drawLayer 包一層：每格把來源（影片元件或圖片）縮到長邊 1280（匯出時整張，上限 2560）畫到暫存畫布，YCbCr 色度距離算透明度、去色邊、收邊，
   暫時把 l.img 換成這張（naturalWidth 用 getter），所以位置縮放、遮罩、效果、3D、父子、動態模糊全部照用。快取 key＝來源時間＋設定。 */
(function(){
  const hex=h=>{h=(h||'#00ff00').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');return[0,2,4].map(i=>parseInt(h.substr(i,2),16));};
  const ycc=(r,g,b)=>[.299*r+.587*g+.114*b,-.168736*r-.331264*g+.5*b,.5*r-.418688*g-.081312*b];
  function keyData(d,n,K){const[kr,kg,kb]=hex(K.col),[ky,kcb,kcr]=ycc(kr,kg,kb),kc=Math.hypot(kcb,kcr)||1,ux=kcb/kc,uy=kcr/kc;
    const t0=(K.tol??40)/100*kc,t1=t0+Math.max(1,(K.soft??30)/100*kc),sp=(K.spill??50)/100,ch=(K.choke??0)/100,mask=K.view==='mask';
    for(let i=0;i<n*4;i+=4){const r=d[i],g=d[i+1],b=d[i+2],y=.299*r+.587*g+.114*b,cb=-.168736*r-.331264*g+.5*b,cr=.5*r-.418688*g-.081312*b;
      const dc=Math.hypot(cb-kcb,cr-kcr)+Math.abs(y-ky)*.25;let a=dc<=t0?0:dc>=t1?1:(dc-t0)/(t1-t0);a=a*a*(3-2*a);if(ch)a=Math.max(0,Math.min(1,(a-ch)/(1-ch)));
      if(sp&&a>0){const pr=cb*ux+cr*uy;if(pr>0){const k=pr*Math.min(1.4,sp*2),ncb=cb-ux*k,ncr=cr-uy*k;d[i]=y+1.402*ncr;d[i+1]=y-.344136*ncb-.714136*ncr;d[i+2]=y+1.772*ncb;}}
      if(mask){const v=a*255;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;}else d[i+3]=d[i+3]*a;}}
  function autoColor(src){const sw=src.naturalWidth||src.videoWidth||src.width,sh=src.naturalHeight||src.videoHeight||src.height;if(!sw||!sh)return null;const w=160,h=Math.max(8,Math.round(160*sh/sw)),k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,h);const d=x.getImageData(0,0,w,h).data,S=[];
    for(let y=0;y<h;y++)for(let X=0;X<w;X++){if(y>h*.12&&y<h*.88&&X>w*.12&&X<w*.88)continue;const i=(y*w+X)*4,[,cb,cr]=ycc(d[i],d[i+1],d[i+2]);if(Math.hypot(cb,cr)>25)S.push([d[i],d[i+1],d[i+2],Math.atan2(cr,cb)]);}
    if(S.length<20)return null;const bin=s=>Math.floor(((s[3]+Math.PI)/(2*Math.PI))*12)%12,bins=new Array(12).fill(0);S.forEach(s=>bins[bin(s)]++);const bi=bins.indexOf(Math.max(...bins)),Q=S.filter(s=>bin(s)===bi);
    const med=j=>Q.map(q=>q[j]).sort((a,b)=>a-b)[Q.length>>1];return'#'+[med(0),med(1),med(2)].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');}
  const KC=new Map();/* 快取放在外面（不放在圖層上，不然自動存檔存不進資料庫） */
  const mk=()=>{const c=document.createElement('canvas');Object.defineProperty(c,'naturalWidth',{get(){return c.width;}});Object.defineProperty(c,'naturalHeight',{get(){return c.height;}});return c;};
  function keyed(l){const src=l.img,sw=src.naturalWidth,sh=src.naturalHeight;if(!sw||!sh)return null;const lim=exporting?2560:1280,k=Math.min(1,lim/Math.max(sw,sh)),w=Math.max(1,Math.round(sw*k)),h=Math.max(1,Math.round(sh*k));
    const key=[l.vid?(l.vid.currentTime||0).toFixed(3):'i',w,h,JSON.stringify(l.key)].join('|'),E=KC.get(l.id);if(E&&E.k===key&&E.src===src)return E.c;
    const c=E?E.c:mk();c.width=w;c.height=h;const lm=l.key.bg==='black'||l.key.bg==='white',o=window.rabyVidFx&&rabyVidFx[lm?'luma':'key'](src,w,h,{...l.key,col:hex(l.key.col),mask:l.key.view==='mask'}),x=c.getContext('2d',{willReadFrequently:!o});if(o)x.drawImage(o,0,0);else{x.drawImage(src,0,0,w,h);const id=x.getImageData(0,0,w,h);(lm?rabyFxBg.lumaData:keyData)(id.data,w*h,l.key);x.putImageData(id,0,0);}KC.set(l.id,{c,k:key,src});return c;}
  const _dl=drawLayer;drawLayer=function(l){if(!l||!l.key||l.key.on===false||!l.img||l.adj||l.pc||l.gen||l.spec)return _dl.apply(this,arguments);if(l.vid&&l.vid.readyState<2)return _dl.apply(this,arguments);/* 影片還沒準備好就不做（不然會把空白畫面記進快取）；還在跳格時先用上一張去背好的 */let c=null;if(l.vid&&l.vid.seeking){const E=KC.get(l.id);c=E&&E.c;}else{try{c=keyed(l);}catch(e){}}if(!c)return _dl.apply(this,arguments);
    const o=l.img,om=l.mono;l.img=c;l.mono=null;try{return _dl.apply(this,arguments);}finally{l.img=o;l.mono=om;}};
  const can=l=>l&&l.type==='image'&&l.img&&!l.adj&&!l.pc&&!l.gen&&!l.spec&&!l.nul;
  function setKey(l,a){if(!can(l))throw new Error('只有影片或圖片圖層可以去背');if(a.off){delete l.key;return{off:true};}
    if(a.color==='black'||a.color==='white'||(l.key&&l.key.bg&&!a.color)){const k={tol:8,den:0,view:'',...(l.key&&l.key.bg?l.key:{})};if(a.color)k.bg=a.color;[['tolerance','tol'],['density','den']].forEach(([p,b])=>{if(a[p]!=null)k[b]=Math.max(0,Math.min(100,+a[p]));});if(a.view!=null)k.view=a.view==='mask'?'mask':'';l.key=k;return{bg:k.bg};}
    if(l.key&&l.key.bg)delete l.key;
    let col=a.color;if(col==='auto'||(!col&&!l.key)){col=autoColor(l.img)||'#00b140';}else if(col==='green')col='#00b140';else if(col==='blue')col='#0047bb';
    const k={...(l.key||{col:'#00b140',tol:40,soft:30,spill:50,choke:0,view:''})};if(col)k.col=col;
    [['tolerance','tol'],['softness','soft'],['spill','spill'],['choke','choke']].forEach(([a1,b])=>{if(a[a1]!=null)k[b]=Math.max(0,Math.min(100,+a[a1]));});if(a.view!=null)k.view=a.view==='mask'?'mask':'';l.key=k;return{color:k.col};}
  reg('layer.key','綠幕、藍幕、黑底、白底去背（影片、圖片圖層）','layer, color（auto／green／blue／black／white／#色碼）, density（黑底白底加濃）, tolerance, softness, spill, choke（0-100）, view（mask＝看黑白遮罩）, off',a=>{a=a||{};const l=a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();if(!l)throw new Error('找不到圖層');const r=setKey(l,a);draw();return r;});
  window.aeKey={setKey,autoColor};
  /* v529 放進來的影片、圖片下面有別的畫面時，黑底、白底、綠底自動變透明（多記一步，Ctrl+Z 只退這一步） */
  const want=new Set();async function autoBg(){for(const l of C.layers.slice()){if(!want.delete(l.id)||!can(l)||l.key)continue;const i=C.layers.indexOf(l);if(!C.layers.slice(0,i).some(q=>q.type!=='audio'&&q.type!=='camera'&&!q.nul&&q.in<l.out&&q.out>l.in))continue;let b='';try{b=l.vid?await rabyFxBg.scan(l.vid.currentSrc||l.vid.src,l.vfile&&l.vfile.name||l.name):await rabyFxBg.still(l.img,l.name);}catch(e){}
      const k=C.layers.find(q=>q.id===l.id);if(!k||k.key||exporting||!rabyFxBg.auto(b,!l.vid,l.name))continue;try{setKey(k,{color:b==='green'?'auto':b});C._lbl='特效底色自動變透明';commit();buildProps();draw();toast(`這是${rabyFxBg.NAME[b]}的素材，底色已自動變透明。不要的話按 Ctrl+Z`);}catch(e){}}}
  let abT=0;const _cAB=commit;commit=function(){const P0=hist[hi]&&hist[hi].layers?new Set(hist[hi].layers.map(k=>k.id)):null;if(P0)for(const l of C.layers)if(!P0.has(l.id))want.add(l.id);const r=_cAB.apply(this,arguments);clearTimeout(abT);abT=setTimeout(autoBg,60);return r;};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!can(l))return;
    const box=el('div','keyBox');box.append(el('h4','','綠幕、黑底、白底去背'));const run=a=>{try{setKey(l,a);commit();buildProps();draw();}catch(e){toast(e.message);}};
    if(!l.key){const b=el('button','','開始去背（自動找背景色）');b.id='aeKeyOn';b.textContent='綠幕／藍幕（自動找）';b.onclick=()=>run({color:'auto'});const q=(t,v,tip)=>{const z=el('button','',t);z.dataset.bg=v;z.title=tip;z.onclick=()=>{C._lbl=t+'變透明';run({color:v});};return z;};box.append(row('',b),row('',q('黑底','black','煙、火、光、粒子這種黑底的特效素材'),q('白底','white','白底的墨水、紙屑、手寫字')));box.append(el('div','hint','底色變透明，下面的圖層就會露出來。'));}
    else if(l.key.bg){const v=el('button','','取消去背');v.onclick=()=>run({off:true});box.append(row('底色',uiSel(()=>l.key.bg,v=>{l.key={...l.key,bg:v};draw();},[['black','黑底（黑色變透明）'],['white','白底（白色變透明）']])),row('去乾淨',uiRange(()=>l.key.tol??8,v=>{l.key={...l.key,tol:v};draw();},0,100,1)),row('加濃',uiRange(()=>l.key.den||0,v=>{l.key={...l.key,den:v};draw();},0,100,1)),row('',v),el('div','hint','底還看得到一層灰就把「去乾淨」拉大。'));}
    else{const K=l.key;const au=el('button','','自動找');au.onclick=()=>run({color:'auto'});box.append(row('背景色',uiColor(()=>K.col,v=>{l.key={...l.key,col:v};draw();}),au));
      [['範圍','tol'],['邊緣柔和','soft'],['去掉色邊','spill'],['收邊','choke']].forEach(([t,k])=>box.append(row(t,uiRange(()=>l.key[k]??0,v=>{l.key={...l.key,[k]:v};draw();},0,100,1))));
      const vw=el('label','hint');vw.innerHTML='<input type=checkbox> 黑白遮罩';vw.title='白色＝留下來的地方';const vc=vw.querySelector('input');vc.checked=K.view==='mask';vc.onchange=()=>run({view:vc.checked?'mask':''});box.append(row('檢查',vw));
      const off=el('button','','取消去背');off.onclick=()=>run({off:true});box.append(row('',off));
      box.append(el('div','hint','不是 AI：主體有跟背景同色的衣服或東西會一起被去掉。'));}
    const at=P.querySelector('.esBox')||P.querySelector('.gfBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
})();
/* v276 扭曲效果（像動畫軟體的波浪扭曲、亂流置換、漩渦、膨脹、漣漪，做法自己寫）：l.dst={k:'wave'|'turb'|'twirl'|'bulge'|'ripple',amt,size,sp,dir,fin,fout}（換新物件）。
   drawLayer 最外層包一層：畫面先存起來→清空→照常畫這層（含遮罩、效果、3D、父子）→ 只取這層外框（加上扭曲量的邊）做像素位移（每 6 像素算一格位移再內插，雙線性取樣）→ 疊回。
   用「圖層開始後的秒數」算，不用亂數，所以匯出每次一樣。fin＝開頭幾秒內扭曲慢慢消失（從扭曲變正常），fout＝最後幾秒慢慢變扭曲；設了其中一個，其他時間就不扭曲（只在進出場作用）。 */
(function(){
  const keep=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const KINDS={wave:'波浪',turb:'亂流（水波晃動）',twirl:'漩渦',bulge:'膨脹／縮小',ripple:'漣漪'};
  const PRE={wave:['波浪飄動',{k:'wave',amt:22,size:180,sp:1,dir:'h'}],flag:['旗子飄',{k:'wave',amt:16,size:300,sp:1.5,dir:'v'}],water:['水中晃動',{k:'turb',amt:14,size:120,sp:1}],heat:['熱氣扭曲',{k:'turb',amt:6,size:40,sp:2}],
    twirlIn:['漩渦轉進來',{k:'twirl',amt:300,size:100,sp:0,fin:1}],bulge:['放大鏡膨脹',{k:'bulge',amt:50,size:70,sp:0}],pulse:['一縮一放',{k:'bulge',amt:35,size:80,sp:1.5}],ripple:['水波漣漪',{k:'ripple',amt:12,size:90,sp:1.2}],
    glitchIn:['晃動進場',{k:'turb',amt:60,size:60,sp:4,fin:.8}]};
  const H=(x,y,z)=>{let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(z|0,2147483647);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
  const sm=t=>t*t*(3-2*t);
  function vn(x,y,z,s){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),fx=sm(x-X),fy=sm(y-Y),fz=sm(z-Z);let r=0;
    for(let k=0;k<2;k++){const a=H(X+s,Y,Z+k)*(1-fx)+H(X+1+s,Y,Z+k)*fx,b=H(X+s,Y+1,Z+k)*(1-fx)+H(X+1+s,Y+1,Z+k)*fx;r+=(a*(1-fy)+b*fy)*(k?fz:1-fz);}return r;}
  function amtK(l,t){const D=l.dst,s=t-l.in,e=l.out-t;if(!(D.fin>0)&&!(D.fout>0))return 1;let k=0;if(D.fin>0&&s<D.fin)k=Math.max(k,1-sm(Math.max(0,s/D.fin)));if(D.fout>0&&e<D.fout)k=Math.max(k,sm(1-Math.max(0,e/D.fout)));return k;}
  /* 回傳 (x,y) 的來源位置（畫面像素） */
  function mapper(l,t,bb,K){const D=l.dst,s=t-l.in,A=(D.amt??20)*K,sz=Math.max(4,(D.size??100)*K),sp=D.sp??1,cx=bb.x,cy=bb.y,R=Math.max(8,Math.hypot(bb.w,bb.h)/2*(D.size??100)/100);
    switch(D.k){
      case'wave':{const ph=s*sp*2*Math.PI;return D.dir==='v'?(x,y)=>[x,y+A*Math.sin(2*Math.PI*x/sz-ph)]:(x,y)=>[x+A*Math.sin(2*Math.PI*y/sz-ph),y];}
      case'turb':{const z=s*sp;return(x,y)=>{const u=x/sz,v=y/sz,n1=vn(u,v,z,0)*.65+vn(u*2.1,v*2.1,z*1.7,7)*.35,n2=vn(u,v,z,31)*.65+vn(u*2.1,v*2.1,z*1.7,53)*.35;return[x+A*(n1-.5)*2,y+A*(n2-.5)*2];};}
      case'twirl':{const ang=(D.amt??90)*Math.PI/180*(sp?Math.sin(s*sp*Math.PI):1)*(A/((D.amt??90)*K||1));return(x,y)=>{const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy);if(r>=R)return[x,y];const f=1-r/R,a=-ang*f*f,c=Math.cos(a),si=Math.sin(a);return[cx+dx*c-dy*si,cy+dx*si+dy*c];};}
      case'bulge':{const m=(D.amt??50)/100*(sp?Math.sin(s*sp*2*Math.PI):1)*(A/((D.amt??50)*K||1));return(x,y)=>{const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy);if(r>=R||!r)return[x,y];const q=r/R,f=Math.pow(q,m>0?1+m:1/(1-m))/q;return[cx+dx*f,cy+dy*f];};}
      case'ripple':{const ph=s*sp*2*Math.PI;return(x,y)=>{const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy)||1;if(r>=R)return[x,y];const fo=1-r/R,d=A*Math.sin(2*Math.PI*r/sz-ph)*fo;return[x+dx/r*d,y+dy/r*d];};}}
    return null;}
  function apply(l,t){const bb=l._bb;if(!bb||!(bb.w>0))return;const D=l.dst,K=cv.width/1920,ak=amtK(l,t);if(ak<=.001)return;
    const L={...l,dst:{...D,amt:(D.amt??20)*ak}};const f=mapper(L,t,bb,K);if(!f)return;
    const half=Math.hypot(bb.w,bb.h)/2,mg=(D.k==='wave'||D.k==='turb'||D.k==='ripple')?(D.amt??20)*K*ak+2:2;
    const x0=Math.max(0,Math.floor(bb.x-half-mg)),y0=Math.max(0,Math.floor(bb.y-half-mg)),x1=Math.min(cv.width,Math.ceil(bb.x+half+mg)),y1=Math.min(cv.height,Math.ceil(bb.y+half+mg)),w=x1-x0,h=y1-y0;if(w<2||h<2)return;
    const id=ctx.getImageData(x0,y0,w,h),S=id.data,O=new Uint8ClampedArray(S.length),G=6,gw=Math.ceil(w/G)+1,gh=Math.ceil(h/G)+1,MX=new Float32Array(gw*gh),MY=new Float32Array(gw*gh);
    for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){const p=f(x0+i*G,y0+j*G);MX[j*gw+i]=p[0]-x0;MY[j*gw+i]=p[1]-y0;}
    for(let y=0;y<h;y++){const gy=y/G,j=Math.min(gh-2,gy|0),fy=gy-j;for(let x=0;x<w;x++){const gx=x/G,i=Math.min(gw-2,gx|0),fx=gx-i,a=j*gw+i,b=a+gw;
      const sx=(MX[a]*(1-fx)+MX[a+1]*fx)*(1-fy)+(MX[b]*(1-fx)+MX[b+1]*fx)*fy,sy=(MY[a]*(1-fx)+MY[a+1]*fx)*(1-fy)+(MY[b]*(1-fx)+MY[b+1]*fx)*fy;
      const X=Math.floor(sx),Y=Math.floor(sy),u=sx-X,v=sy-Y,o=(y*w+x)*4;if(X<-1||Y<-1||X>=w||Y>=h)continue;
      for(let c=0;c<4;c++){let s=0;const p00=X>=0&&Y>=0?S[(Y*w+X)*4+c]:0,p10=X+1<w&&Y>=0?S[(Y*w+X+1)*4+c]:0,p01=X>=0&&Y+1<h?S[((Y+1)*w+X)*4+c]:0,p11=X+1<w&&Y+1<h?S[((Y+1)*w+X+1)*4+c]:0;
        s=(p00*(1-u)+p10*u)*(1-v)+(p01*(1-u)+p11*u)*v;O[o+c]=s;}}}
    id.data.set(O);ctx.putImageData(id,x0,y0);}
  const on=l=>l&&l.dst&&KINDS[l.dst.k]&&l.type!=='camera'&&l.type!=='audio'&&!l.nul;
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    try{apply(l,t0);}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const num=(v,a,b)=>Math.max(a,Math.min(b,+v));
  function setDst(l,a){if(!l||l.type==='camera'||l.type==='audio'||l.nul)throw new Error('這種圖層不能扭曲');if(a.off||a.preset==='none'||a.kind==='none'){delete l.dst;return{off:true};}
    let d={...(l.dst||{k:'wave',amt:20,size:150,sp:1,dir:'h'})};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));d={...p[1],p:a.preset};}
    if(a.kind){if(!KINDS[a.kind])throw new Error('kind 要是 '+Object.keys(KINDS).join('、'));d.k=a.kind;}
    if(a.amount!=null)d.amt=num(a.amount,-400,400);if(a.size!=null)d.size=num(a.size,4,2000);if(a.speed!=null)d.sp=num(a.speed,0,20);if(a.dir)d.dir=a.dir==='v'||a.dir==='vertical'?'v':'h';
    if(a.settleIn!=null)d.fin=num(a.settleIn,0,30);if(a.growOut!=null)d.fout=num(a.growOut,0,30);if(!a.preset&&(a.kind||a.amount!=null||a.size!=null||a.speed!=null))delete d.p;l.dst=d;return{...d};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.distort','扭曲效果：波浪、亂流、漩渦、膨脹、漣漪（會自己動）','layer, preset（'+Object.keys(PRE).join('／')+'／none）, kind（wave／turb／twirl／bulge／ripple）, amount（扭曲量，以 1920 寬的像素；漩渦＝度；膨脹＝%，負＝縮小）, size（波長或範圍；漩渦膨脹漣漪＝外框的 %）, speed（每秒幾次，0＝不動）, dir（h／v，波浪方向）, settleIn（開頭幾秒從扭曲變正常）, growOut（最後幾秒變扭曲）, off',a=>{a=a||{};const l=pick(a);if(!l)throw new Error('找不到圖層');const r=setDst(l,a);draw();return r;});
  window.aeDistort={PRE,KINDS,setDst,mapper};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','dstBox');box.append(el('h4','','扭曲（波浪、亂流、漩渦、膨脹、漣漪）'));const run=a=>{try{setDst(l,a);commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeDst';s.append(new Option('不扭曲','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.dst&&!l.dst.p)s.append(new Option('自訂','custom'));
    s.value=l.dst?(l.dst.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.dst){const D=l.dst;const ks=el('select');Object.entries(KINDS).forEach(([k,v])=>ks.append(new Option(v,k)));ks.value=D.k;ks.onchange=()=>{run({kind:ks.value});ks.blur();};box.append(row('種類',ks));
      const R=(t,k,mn,mx,st)=>box.append(row(t,uiRange(()=>(l.dst||{})[k]??0,v=>{if(l.dst){l.dst={...l.dst,[k]:v};delete l.dst.p;draw();}},mn,mx,st)));
      R(D.k==='twirl'?'角度':D.k==='bulge'?'膨脹 %':'扭曲量','amt',D.k==='twirl'?-720:-100,D.k==='twirl'?720:200,1);R(D.k==='wave'||D.k==='ripple'?'波長':D.k==='turb'?'顆粒大小':'範圍 %','size',4,D.k==='twirl'||D.k==='bulge'?200:800,1);R('速度','sp',0,6,.1);
      if(D.k==='wave'){const dv=el('select');dv.append(new Option('左右擺','h'),new Option('上下擺','v'));dv.value=D.dir||'h';dv.onchange=()=>{run({dir:dv.value});dv.blur();};box.append(row('方向',dv));}
      R('開頭變正常（秒）','fin',0,5,.1);R('結尾變扭曲（秒）','fout',0,5,.1);
      box.append(el('div','hint','用時間算的，匯出每次一樣。按數值旁的碼表能做動畫；要「扭一下就恢復」用「開頭變正常」。'));}
    const at=P.querySelector('.keyBox')||P.querySelector('.esBox')||P.querySelector('.gfBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
})();
/* v282 操控點（釘子）動畫（像 AE 的操控工具）：在圖層上釘幾根釘子，拖釘子＝圖層照釘子彎曲（最小平方剛性變形，跟 PS 操控彎曲同一套），
   每次拖都在播放頭記一格，兩格之間慢慢變過去，所以可以做手揮、尾巴擺、旗子飄。釘子存在圖層座標（跟遮罩一樣），圖層移動縮放旋轉時跟著走。 */
(function(){
  const near=(a,b)=>Math.abs(a-b)<.5/(C.fps||30);let ON=false,K=null,Rg=null;
  function mls(P,Q,x,y,al){const n=P.length;let sw=0,px=0,py=0,qx=0,qy=0;const w=new Float64Array(n);
    for(let i=0;i<n;i++){const d2=(P[i][0]-x)**2+(P[i][1]-y)**2;if(d2<1e-9)return[Q[i][0],Q[i][1]];w[i]=1/Math.pow(d2,al);sw+=w[i];px+=w[i]*P[i][0];py+=w[i]*P[i][1];qx+=w[i]*Q[i][0];qy+=w[i]*Q[i][1];}
    px/=sw;py/=sw;qx/=sw;qy/=sw;if(n===1)return[x-px+qx,y-py+qy];let a=0,b=0;for(let i=0;i<n;i++){const ax=P[i][0]-px,ay=P[i][1]-py,bx=Q[i][0]-qx,by=Q[i][1]-qy;a+=w[i]*(ax*bx+ay*by);b+=w[i]*(ax*by-ay*bx);}
    const m=Math.hypot(a,b);if(m<1e-12)return[x-px+qx,y-py+qy];const c=a/m,s=b/m,vx=x-px,vy=y-py;return[c*vx-s*vy+qx,s*vx+c*vy+qy];}
  function offAt(pn,t){const k=pn.kf||[];if(!k.length)return[0,0];if(t<=k[0].t)return[k[0].dx,k[0].dy];const L=k[k.length-1];if(t>=L.t)return[L.dx,L.dy];
    for(let i=1;i<k.length;i++)if(t<=k[i].t){const a=k[i-1],b=k[i],p=ez('inout',(t-a.t)/Math.max(1e-6,b.t-a.t));return[a.dx+(b.dx-a.dx)*p,a.dy+(b.dy-a.dy)*p];}return[0,0];}
  function keyAt(pn,t,dx,dy){const k=(pn.kf||[]).filter(x=>!near(x.t,t));k.push({t:+t.toFixed(4),dx:+dx.toFixed(5),dy:+dy.toFixed(5)});k.sort((a,b)=>a.t-b.t);return k;}
  const app=(m,x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
  function pinsAt(l,t,ri){const m=aeMaskX(l,t,ri||0);return{m,P:l.pin.pins.map(p=>app(m,p.u,p.v)),Q:l.pin.pins.map(p=>{const o=offAt(p,t);return app(m,p.u+o[0],p.v+o[1]);})};}
  const active=(l,t)=>l.pin&&l.pin.pins&&l.pin.pins.length&&l.pin.pins.some(p=>{const o=offAt(p,t);return Math.abs(o[0])+Math.abs(o[1])>1e-6;});
  function tri(c,src,a,b,d,ua,ub,ud){const den=(ub[0]-ua[0])*(ud[1]-ua[1])-(ud[0]-ua[0])*(ub[1]-ua[1]);if(!den)return;
    const m11=((b[0]-a[0])*(ud[1]-ua[1])-(d[0]-a[0])*(ub[1]-ua[1]))/den,m12=((d[0]-a[0])*(ub[0]-ua[0])-(b[0]-a[0])*(ud[0]-ua[0]))/den,m21=((b[1]-a[1])*(ud[1]-ua[1])-(d[1]-a[1])*(ub[1]-ua[1]))/den,m22=((d[1]-a[1])*(ub[0]-ua[0])-(b[1]-a[1])*(ud[0]-ua[0]))/den;
    c.save();c.beginPath();const cx=(a[0]+b[0]+d[0])/3,cy=(a[1]+b[1]+d[1])/3,ex=p=>{const dl=Math.hypot(p[0]-cx,p[1]-cy)||1;return[p[0]+(p[0]-cx)/dl*.7,p[1]+(p[1]-cy)/dl*.7];};
    c.moveTo(...ex(a));c.lineTo(...ex(b));c.lineTo(...ex(d));c.closePath();c.clip();c.setTransform(m11,m21,m12,m22,a[0]-m11*ua[0]-m12*ua[1],a[1]-m21*ua[0]-m22*ua[1]);
    const sx=Math.max(0,Math.floor(Math.min(ua[0],ub[0],ud[0])-2)),sy=Math.max(0,Math.floor(Math.min(ua[1],ub[1],ud[1])-2)),sw=Math.min(src.width,Math.ceil(Math.max(ua[0],ub[0],ud[0])+2))-sx,sh=Math.min(src.height,Math.ceil(Math.max(ua[1],ub[1],ud[1])+2))-sy;if(sw>0&&sh>0)c.drawImage(src,sx,sy,sw,sh,sx,sy,sw,sh);c.restore();}
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.pin||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);const t=t0-(ri||0)*(l.rdl||0);if(!active(l,t))return _dl.apply(this,arguments);
    const W=cv.width,H=cv.height,sx=W/C.w,sy=H/C.h;if(!K||K.width!==W||K.height!==H){K=document.createElement('canvas');K.width=W;K.height=H;}const kx=K.getContext('2d');kx.clearRect(0,0,W,H);kx.drawImage(cv,0,0);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.restore();const r=_dl.apply(this,arguments);
    const {P,Q}=pinsAt(l,t0,ri||0);const Pp=P.map(p=>[p[0]*sx,p[1]*sy]),Qp=Q.map(p=>[p[0]*sx,p[1]*sy]);
    /* 這層畫出來的範圍（外框＋旋轉），網格只鋪在這裡 */
    let x0=0,y0=0,x1=W,y1=H;const bb=l._bb;if(!ri&&bb&&bb.w>0){const s=state(l,t);const cx=s.x/100*C.w*sx,cy=s.y/100*C.h*sy,ca=Math.abs(Math.cos(bb.rot*Math.PI/180)),sa=Math.abs(Math.sin(bb.rot*Math.PI/180)),hw=(bb.w*ca+bb.h*sa)/2*sx,hh=(bb.w*sa+bb.h*ca)/2*sy,mg=.04*Math.max(W,H)+(s.blur||0)*2;
      x0=Math.max(0,Math.floor(cx-hw-mg));y0=Math.max(0,Math.floor(cy-hh-mg));x1=Math.min(W,Math.ceil(cx+hw+mg));y1=Math.min(H,Math.ceil(cy+hh+mg));}
    const rw=Math.max(1,x1-x0),rh=Math.max(1,y1-y0);if(!Rg)Rg=document.createElement('canvas');if(Rg.width<rw||Rg.height<rh){Rg.width=Math.max(Rg.width,rw);Rg.height=Math.max(Rg.height,rh);}
    const rg=Rg.getContext('2d');rg.clearRect(0,0,Rg.width,Rg.height);rg.drawImage(cv,x0,y0,rw,rh,0,0,rw,rh);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.drawImage(K,0,0);
    const N=exporting?28:18,nx=Math.max(2,Math.round(N*Math.min(1,rw/rh*1.0)+(rw>rh?0:0))),ny=Math.max(2,Math.round(N*Math.min(1,rh/rw))),al=(l.pin.st||1),G=[],U=[];
    for(let j=0;j<=ny;j++){G.push([]);U.push([]);for(let i=0;i<=nx;i++){const X=x0+rw*i/nx,Y=y0+rh*j/ny;G[j].push(mls(Pp,Qp,X,Y,al));U[j].push([X-x0,Y-y0]);}}
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){tri(ctx,Rg,G[j][i],G[j][i+1],G[j+1][i],U[j][i],U[j][i+1],U[j+1][i]);tri(ctx,Rg,G[j][i+1],G[j+1][i+1],G[j+1][i],U[j][i+1],U[j+1][i+1],U[j+1][i]);}
    ctx.restore();return r;};
  /* 畫面上的釘子 */
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);const l=sel();if(!l||!l.pin||!l.pin.pins.length||C.playing||exporting||C.t<l.in||C.t>=l.out||!(ON||l.pin.show!==false))return r;
    const {Q}=pinsAt(l,C.t,0),rr=cv.getBoundingClientRect(),s=6*C.w/rr.width;ctx.save();ctx.lineWidth=s/3;Q.forEach((q,i)=>{const pn=l.pin.pins[i],k=(pn.kf||[]).some(x=>near(x.t,C.t));ctx.fillStyle=k?'#ffd400':'#ffffff';ctx.strokeStyle='#000';ctx.beginPath();ctx.arc(q[0],q[1],s,0,Math.PI*2);ctx.fill();ctx.stroke();});ctx.restore();return r;};
  const ptOf=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*C.w,(e.clientY-r.top)/r.height*C.h];};
  function hitPin(l,X,Y){const {Q}=pinsAt(l,C.t,0),r=cv.getBoundingClientRect(),tol=10*C.w/r.width;let b=-1,bd=tol;Q.forEach((q,i)=>{const d=Math.hypot(q[0]-X,q[1]-Y);if(d<bd){bd=d;b=i;}});return b;}
  function addPin(l,X,Y){const m=aeMaskX(l,C.t,0),loc=aeMaskInv(m,X,Y);if(!l.pin)l.pin={pins:[],st:1};const id=(l.pin.pins.reduce((a,p)=>Math.max(a,p.id),0)||0)+1;
    /* 新釘子在「目前變形後的畫面」上點的話，要換回原本位置：用反向（Q→P）的變形近似 */
    let u=loc[0],v=loc[1];if(active(l,C.t)){const {P,Q}=pinsAt(l,C.t,0);const back=mls(Q,P,X,Y,l.pin.st||1),b2=aeMaskInv(m,back[0],back[1]);const off=[loc[0]-b2[0],loc[1]-b2[1]];u=b2[0];v=b2[1];l.pin={...l.pin,pins:l.pin.pins.concat([{id,u,v,kf:[{t:+C.t.toFixed(4),dx:off[0],dy:off[1]}]}])};return id;}
    l.pin={...l.pin,pins:l.pin.pins.concat([{id,u,v,kf:[{t:+C.t.toFixed(4),dx:0,dy:0}]}])};return id;}
  function movePin(l,i,X,Y){const m=aeMaskX(l,C.t,0),loc=aeMaskInv(m,X,Y),pn=l.pin.pins[i];const kf=keyAt(pn,C.t,loc[0]-pn.u,loc[1]-pn.v);l.pin={...l.pin,pins:l.pin.pins.map((p,j)=>j===i?{...p,kf}:p)};}
  cv.addEventListener('pointerdown',e=>{if(e.button||C.playing||!ON)return;const l=sel();if(!l||C.t<l.in||C.t>=l.out)return;e.preventDefault();e.stopImmediatePropagation();const p=ptOf(e);
    let i=l.pin?hitPin(l,p[0],p[1]):-1;if(i>=0&&e.altKey){l.pin={...l.pin,pins:l.pin.pins.filter((_,j)=>j!==i)};if(!l.pin.pins.length)delete l.pin;commit();buildProps();draw();return;}
    if(i<0){addPin(l,p[0],p[1]);i=l.pin.pins.length-1;commit();buildProps();draw();}
    cv.setPointerCapture(e.pointerId);let moved=false;const mv=ev=>{const q=ptOf(ev);movePin(l,i,q[0],q[1]);moved=true;draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved){commit();buildProps();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&ON){ON=false;buildProps();draw();}});
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','pinBox');box.append(el('h4','','操控點（釘子動畫）'));const n=l.pin?l.pin.pins.length:0;
    const b=el('button',ON?'pri':'',ON?'完成（Esc）':'在畫面上加釘子／拖釘子');b.id='aePin';b.onclick=()=>{ON=!ON;buildProps();draw();toast(ON?'點圖層加釘子，拖釘子＝彎曲（在播放頭記一格），Alt 點釘子＝刪掉':'釘子模式關掉了');};box.append(b);
    if(n){const st=el('select');[['0.75','柔軟'],['1','一般'],['1.5','硬']].forEach(([v,t])=>st.append(new Option(t,v)));st.value=String(l.pin.st||1);st.onchange=()=>{l.pin={...l.pin,st:+st.value};commit();draw();st.blur();};box.append(row('硬度',st));
      const ks=[...new Set(l.pin.pins.flatMap(p=>(p.kf||[]).map(k=>k.t)))].sort((a,c)=>a-c);
      const bt=(t,f)=>{const x=el('button','',t);x.onclick=f;return x;};const r2=el('div','btns');
      r2.append(bt('◀',()=>{const k=ks.filter(x=>x<C.t-1e-3).pop();if(k!=null){C.t=k;draw();buildProps();}}),bt('▶',()=>{const k=ks.find(x=>x>C.t+1e-3);if(k!=null){C.t=k;draw();buildProps();}}),
        bt('這格記住目前樣子',()=>{l.pin={...l.pin,pins:l.pin.pins.map(p=>{const o=offAt(p,C.t);return{...p,kf:keyAt(p,C.t,o[0],o[1])};})};commit();buildProps();draw();}),
        bt('刪掉這格',()=>{l.pin={...l.pin,pins:l.pin.pins.map(p=>({...p,kf:(p.kf||[]).filter(k=>!near(k.t,C.t))}))};commit();buildProps();draw();}),
        bt('清掉全部釘子',()=>{delete l.pin;ON=false;commit();buildProps();draw();}));box.append(r2);
      box.append(el('div','hint',n+' 根釘子、'+ks.length+' 格動畫。先在開頭釘好（不動），再把播放頭往後移、拖釘子＝那一格的樣子。'));}
    else box.append(el('div','hint','釘子＝固定點：至少釘 2 根（例如身體和手），拖其中一根，其他地方照著自然彎。'));
    const at=P.querySelector('.dstBox')||P.querySelector('.keyBox')||P.querySelector('.esBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
  /* 指令：位置都用畫面 % */
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.puppet','操控點（釘子）動畫：加釘子、在某個時間把釘子拖到新位置（圖層跟著彎）','layer, action（add 加釘子／move 拖釘子／remove／clear／list／stiffness）, x, y（畫面 %，加釘子的位置）, index（第幾根，從 0）, to（[x%,y%] 拖到哪）, t（秒，預設播放頭）, stiffness（0.75 柔軟／1／1.5 硬）',a=>{
    const l=pick(a);if(!l)throw new Error('沒有選取圖層');const act=a.action||'add',t0=C.t;if(a.t!=null)C.t=+a.t;try{
    if(act==='list')return{nocommit:true,result:(l.pin?l.pin.pins:[]).map((p,i)=>{const {Q}=pinsAt(l,C.t,0);return{index:i,x:+(Q[i][0]/C.w*100).toFixed(2),y:+(Q[i][1]/C.h*100).toFixed(2),keys:(p.kf||[]).map(k=>k.t)};})};
    if(act==='clear'){delete l.pin;return{cleared:true};}
    if(act==='stiffness'){if(!l.pin)throw new Error('還沒有釘子');l.pin={...l.pin,st:clamp(+a.stiffness||1,.5,2)};return{st:l.pin.st};}
    if(act==='add'){if(C.t<l.in||C.t>=l.out)throw new Error('這個時間圖層不在畫面上');addPin(l,(+a.x||50)/100*C.w,(+a.y||50)/100*C.h);if(a.stiffness)l.pin={...l.pin,st:clamp(+a.stiffness,.5,2)};return{index:l.pin.pins.length-1,count:l.pin.pins.length};}
    const i=+a.index||0;if(!l.pin||!l.pin.pins[i])throw new Error('沒有第 '+i+' 根釘子');
    if(act==='remove'){l.pin={...l.pin,pins:l.pin.pins.filter((_,j)=>j!==i)};if(!l.pin.pins.length)delete l.pin;return{removed:i};}
    if(act==='move'){const to=a.to||[a.x,a.y];movePin(l,i,(+to[0])/100*C.w,(+to[1])/100*C.h);return{index:i,t:C.t};}
    throw new Error('action 要是 add／move／remove／clear／list／stiffness');}finally{C.t=t0;}});
  window.aePuppet={offAt,pinsAt,mls,on:v=>{ON=!!v;}};
})();
/* v288 動態追蹤（像動畫軟體的「追蹤運動」，做法自己寫）：在影片圖層裡跟住一個點（或兩個點），把結果變成另一個圖層的位置關鍵影格（兩點時再加大小、旋轉）。
   追蹤：隱藏 video 每 1/30 秒跳一格（取格子中間的時間）、縮到寬 480 灰階，方塊比對（先減平均）：半解析度大範圍（加上速度預測）→ 整張細找＋拋物線取小數；
   樣板每格 20% 換新、5% 拉回最原本；差太大或碰到邊＝跟丟，停在最後位置。從目前時間往後再往前。影片圖層本身可以有位置縮放旋轉（每格照它當下的樣子換算）。 */
(function(){
  const GW=480,DT=1/30;
  function gray(x,w,h){const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);for(let i=0,j=0;i<d.length;i+=4,j++)g[j]=.299*d[i]+.587*d[i+1]+.114*d[i+2];return g;}
  function half(g,w,h){const w2=w>>1,h2=h>>1,o=new Float32Array(w2*h2);for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const i=2*y*w+2*x;o[y*w2+x]=(g[i]+g[i+1]+g[i+w]+g[i+w+1])/4;}return{g:o,w:w2,h:h2};}
  function patch(g,w,h,cx,cy,r){const n=2*r+1,o=new Float32Array(n*n);for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const X=clamp(Math.round(cx+x),0,w-1),Y=clamp(Math.round(cy+y),0,h-1);o[(y+r)*n+x+r]=g[Y*w+X];}return o;}
  function search(T,r,g,w,h,px,py,Rr,step){const n=2*r+1;let tm=0;for(let i=0;i<T.length;i++)tm+=T[i];tm/=T.length;let best=1e18,bx=px,by=py;const tab=new Map();
    for(let dy=-Rr;dy<=Rr;dy+=step)for(let dx=-Rr;dx<=Rr;dx+=step){const cx=Math.round(px+dx),cy=Math.round(py+dy);if(cx-r<0||cy-r<0||cx+r>=w||cy+r>=h)continue;
      let m=0;for(let y=-r;y<=r;y+=2){const o=(cy+y)*w+cx;for(let x=-r;x<=r;x+=2)m+=g[o+x];}m/=Math.ceil(n/2)*Math.ceil(n/2);
      let s=0;for(let y=-r;y<=r;y++){const o=(cy+y)*w+cx,t=(y+r)*n+r;for(let x=-r;x<=r;x++)s+=Math.abs(g[o+x]-m-T[t+x]+tm);if(s>=best)break;}
      tab.set(cx+','+cy,s);if(s<best){best=s;bx=cx;by=cy;}}
    if(best>=1e17)return null;const at=(x,y)=>tab.get(x+','+y)??best,par=(a,b,c)=>{const d=a-2*b+c;return d>0?clamp(.5*(a-c)/d,-.5,.5):0;};
    return[bx+(step===1?par(at(bx-1,by),best,at(bx+1,by)):0),by+(step===1?par(at(bx,by-1),best,at(bx,by+1)):0),best/(n*n)];}
  const seek=(v,t)=>new Promise(res=>{let d=false;const f=()=>{if(!d){d=true;res();}};v.onseeked=f;v.currentTime=t;setTimeout(f,2500);});
  async function openVid(L){const v=window.rabyVid?rabyVid.el({w:960}):document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=L.vfile?URL.createObjectURL(L.vfile):L.vid.currentSrc||L.vid.src;
    await new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(new Error('讀不到這支影片'));setTimeout(()=>rej(new Error('讀取影片太久')),20000);});return v;}
  const mt=(L,t)=>window.aeVT?aeVT(L,t):(L.vin||0)+(t-L.in);
  /* 影片圖層 L 在時間 t：素材座標 (u,v)（0-1）↔ 畫面像素 */
  function mapAt(L,t){const s=state(L,t),W=C.w,H=C.h,nw=L.img.naturalWidth||1920,nh=L.img.naturalHeight||1080,bw=L.w/100*W*s.sc,bh=bw*nh/nw,r=s.rot*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r),cx=s.x/100*W,cy=s.y/100*H;
    return{toScr:(u,v)=>{const lx=(u-.5)*bw,ly=(v-.5)*bh;return[cx+lx*cs-ly*sn,cy+lx*sn+ly*cs];},toSrc:(X,Y)=>{const dx=X-cx,dy=Y-cy;return[(dx*cs+dy*sn)/bw+.5,(-dx*sn+dy*cs)/bh+.5];}};}
  async function trackPts(L,pts,o){const v=await openVid(L);try{const vw=v.videoWidth||1920,vh=v.videoHeight||1080,w=GW,h=Math.max(16,Math.round(GW*vh/vw)),k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d',{willReadFrequently:true});
    const dur=v.duration||L.mdur||1e9,r=Math.max(6,Math.round((o.size||.06)*w/2));const cache=new Map();
    const grab=async t=>{const key=t.toFixed(4);if(cache.has(key))return cache.get(key);await seek(v,clamp(mt(L,t)+DT/2*(L.spd||1),0,dur-.001));x.drawImage(v,0,0,w,h);const g=gray(x,w,h);if(cache.size>4)cache.delete(cache.keys().next().value);cache.set(key,g);return g;};
    const g0=await grab(o.t0);const res=pts.map(()=>[{t:o.t0,ok:true}]);const T0s=pts.map((p,i)=>{const T=patch(g0,w,h,p[0]*w,p[1]*h,r);let mm=0;for(const q of T)mm+=q;mm/=T.length;let tex=0;for(const q of T)tex+=Math.abs(q-mm);tex/=T.length;
      if(tex<2.5)throw new Error('選的'+(pts.length>1?'第 '+(i+1)+' 個':'')+'地方幾乎沒有花紋（一片平的顏色），找不到可以跟的東西。換一個有明顯圖案、邊角的位置');res[i][0].u=p[0];res[i][0].v=p[1];return T;});
    let lost=null,done=0;const total=Math.max(1,Math.round((o.tb-o.ta)/DT));
    for(const dir of[1,-1]){const S=pts.map((p,i)=>({px:p[0]*w,py:p[1]*h,vx:0,vy:0,T:T0s[i].slice(),med:[]}));
      for(let t=o.t0+dir*DT;dir>0?t<=o.tb+1e-6:t>=o.ta-1e-6;t+=dir*DT){const g=await grab(t),Hh=half(g,w,h);let bad=false;const got=[];
        for(let i=0;i<S.length;i++){const q=S[i],T=q.T,n=2*r+1,ph=Math.max(3,r>>1),n2=2*ph+1,hT=new Float32Array(n2*n2);
          for(let yy=0;yy<n2;yy++)for(let xx=0;xx<n2;xx++){let s=0,c=0;for(let a=0;a<2;a++)for(let b=0;b<2;b++){const sy=yy*2+a,sx=xx*2+b;if(sy<n&&sx<n){s+=T[sy*n+sx];c++;}}hT[yy*n2+xx]=s/c;}
          const c1=search(hT,ph,Hh.g,Hh.w,Hh.h,(q.px+q.vx)/2,(q.py+q.vy)/2,Math.round(Math.max(10,Math.round(r*1.2))/2),1);if(!c1){bad=true;break;}
          const c2=search(T,r,g,w,h,c1[0]*2,c1[1]*2,2,1);if(!c2){bad=true;break;}
          q.med.push(c2[2]);if(q.med.length>15)q.med.shift();const ms=q.med.slice().sort((a,b)=>a-b)[q.med.length>>1];
          if(c2[2]>Math.max(30,ms*3.5)||c2[0]<r||c2[1]<r||c2[0]>w-r-1||c2[1]>h-r-1){bad=true;break;}got.push(c2);}
        if(bad){lost=lost??+t.toFixed(3);break;}
        got.forEach((c2,i)=>{const q=S[i];q.vx=(c2[0]-q.px)*.7+q.vx*.3;q.vy=(c2[1]-q.py)*.7+q.vy*.3;q.px=c2[0];q.py=c2[1];const np=patch(g,w,h,q.px,q.py,r);for(let j=0;j<q.T.length;j++)q.T[j]=(q.T[j]*.8+np[j]*.2)*.95+T0s[i][j]*.05;res[i].push({t,u:q.px/w,v:q.py/h,ok:true});});
        done++;if(o.onProgress)o.onProgress(Math.min(1,done/total));}}
    res.forEach(a=>a.sort((p,q)=>p.t-q.t));return{res,lost};}finally{v.removeAttribute('src');v.load();}}
  const isVid=l=>l&&l.type==='image'&&l.vid;
  function videoUnder(O,t){const i=C.layers.indexOf(O);return C.layers.filter((l,j)=>j<i&&isVid(l)&&t>=l.in&&t<l.out).pop()||C.layers.find(l=>l!==O&&isVid(l)&&t>=l.in&&t<l.out)||null;}
  /* O＝要跟著動的圖層；pts＝畫面 %（1 或 2 個點），不給＝O 現在的中心 */
  async function track(O,o={}){if(!O)throw new Error('先選要跟著動的圖層（文字、圖片、形狀）');if(isVid(O)&&!o.target)throw new Error('選的是影片本身：請選要貼上去的文字或圖片，影片放在它下面');if(O.type==='camera'||O.type==='audio')throw new Error('這種圖層不能追蹤');
    if(O.par)throw new Error('這個圖層有父圖層（跟著別的圖層），先取消父子再追蹤');
    let t0=o.at!=null?+o.at:C.t;t0=clamp(t0,O.in,O.out-1e-3);const L=o.target!=null?C.layers.find(l=>l.id===+o.target||l.name===o.target):videoUnder(O,t0);if(!isVid(L))throw new Error('找不到影片圖層（先放一支影片進來，時間要跟這個圖層重疊）');
    if(t0<L.in||t0>=L.out)t0=Math.max(L.in,O.in);const W=C.w,H=C.h,mp0=mapAt(L,t0),s0=aeAnc.at(state(O,t0));
    let P=o.points&&o.points.length?o.points.slice(0,2).map(p=>[+p[0]/100*W,+p[1]/100*H]):[[s0.x/100*W,s0.y/100*H]];
    const uv=P.map(p=>mp0.toSrc(p[0],p[1]));if(uv.some(q=>q[0]<0||q[1]<0||q[0]>1||q[1]>1))throw new Error('要跟的位置不在影片的畫面裡');
    const ta=Math.max(O.in,L.in),tb=Math.min(O.out,L.out)-1/60;const r=await trackPts(L,uv,{t0,ta,tb,size:o.size?clamp(+o.size/100,.02,.3):.06,onProgress:o.onProgress});
    const A=r.res[0],B=r.res[1],at=(arr,t)=>arr.find(p=>Math.abs(p.t-t)<1e-6);
    const scr=(p,t)=>mapAt(L,t).toScr(p.u,p.v),b0=scr(at(A,t0),t0);let d0=0,a0=0;if(B){const q=scr(at(B,t0),t0);d0=Math.hypot(q[0]-b0[0],q[1]-b0[1]);a0=Math.atan2(q[1]-b0[1],q[0]-b0[0]);if(d0<4)throw new Error('兩個點太近了，請選離遠一點的兩個地方');}
    const props=B&&o.scale!==false?['x','y','scale','rot']:['x','y'],K={};props.forEach(k=>K[k]=[]);let last=-1;const sc0=s0.sc*100,rot0=val(O,'rot',t0);
    A.forEach((p,i)=>{if(i!==A.length-1&&p.t-last<.099)return;if(B&&!at(B,p.t))return;last=p.t;const X=scr(p,p.t);const tt=R(p.t);let nx=val(O,'x',t0)/100*W+(X[0]-b0[0]),ny=val(O,'y',t0)/100*H+(X[1]-b0[1]);
      if(B&&K.scale){const q=scr(at(B,p.t),p.t),k=Math.hypot(q[0]-X[0],q[1]-X[1])/d0,a=Math.atan2(q[1]-X[1],q[0]-X[0])-a0,vx=val(O,'x',t0)/100*W-b0[0],vy=val(O,'y',t0)/100*H-b0[1];nx=X[0]+k*(vx*Math.cos(a)-vy*Math.sin(a));ny=X[1]+k*(vx*Math.sin(a)+vy*Math.cos(a));}
      K.x.push({t:tt,v:+(nx/W*100).toFixed(3),e:'linear'});K.y.push({t:tt,v:+(ny/H*100).toFixed(3),e:'linear'});
      if(K.scale){const q=scr(at(B,p.t),p.t),d=Math.hypot(q[0]-X[0],q[1]-X[1]),an=Math.atan2(q[1]-X[1],q[0]-X[0]);let da=(an-a0)*180/Math.PI;while(da>180)da-=360;while(da<-180)da+=360;
        K.scale.push({t:tt,v:+(val(O,'scale',t0)*d/d0).toFixed(3),e:'linear'});K.rot.push({t:tt,v:+(rot0+da).toFixed(3),e:'linear'});}});
    if(K.x.length<2)throw new Error('追蹤的時間太短');
    /* 去掉同一時間的重複 */for(const k of props){const m=new Map();K[k].forEach(q=>m.set(q.t.toFixed(2),q));O.kf[k]=[...m.values()].sort((a,b)=>a.t-b.t);}
    O.trk={src:L.id,pts:P.length};C.t=t0;
    return{keys:O.kf.x.length,props,from:+A[0].t.toFixed(2),to:+A[A.length-1].t.toFixed(2),lost:r.lost,target:L.id};}
  window.aeTrack=track;window.aeTrackTools={mapAt,videoUnder};
  reg('layer.track','動態追蹤：讓圖層跟著影片圖層裡的某個東西移動（一個點＝位置；兩個點＝位置＋大小＋旋轉），結果是關鍵影格','layer（要跟著動的，不給＝選取的）, target（影片圖層 id 或名稱，不給＝它下面的影片）, at（從哪個時間開始，不給＝目前時間）, points（[[x%,y%]] 或兩個點，不給＝圖層現在的中心）, size（找的方塊大小，畫面寬 %，預設 6）, scale（兩點時 false＝只跟位置和不跟大小旋轉）',
    async a=>{a=a||{};const O=a.layer!=null?cmdLayer(a):sel();const r=await track(O,a);commit();buildProps();draw();return{nocommit:true,result:r};});
  /* ---- 介面：屬性面板「動態追蹤」＋在畫面上點兩個點 ---- */
  let picking=null;
  function pickPoints(n,done){const cv=$('#cv');picking={n,pts:[],done};toast(n>1?'在畫面上點第 1 個要跟的地方（例如商品的左上角）':'在畫面上點要跟的地方');
    const mark=el('div');mark.id='trkMarks';mark.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:50';document.body.append(mark);
    const h=e=>{if(!picking||e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();const r=cv.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*100,py=(e.clientY-r.top)/r.height*100;if(px<0||py<0||px>100||py>100)return;
      picking.pts.push([px,py]);const d=el('div');d.style.cssText=`position:fixed;left:${e.clientX-9}px;top:${e.clientY-9}px;width:18px;height:18px;border:2px solid #ffd400;border-radius:50%;box-shadow:0 0 0 1px #000`;mark.append(d);
      if(picking.pts.length>=picking.n){const p=picking;stop();p.done(p.pts);}else toast('再點第 2 個（離第 1 個遠一點，例如商品的右下角）');};
    const k=e=>{if(e.key==='Escape'&&picking){stop();toast('取消追蹤');}};
    function stop(){picking=null;removeEventListener('pointerdown',h,true);removeEventListener('keydown',k,true);setTimeout(()=>mark.remove(),400);}
    addEventListener('pointerdown',h,true);addEventListener('keydown',k,true);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul||isVid(l))return;
    if(!C.layers.some(x=>isVid(x)&&x.in<l.out&&x.out>l.in))return;
    const box=el('div','trkBox');box.append(el('h4','','動態追蹤（跟著影片裡的東西動）'));
    const vids=C.layers.filter(x=>isVid(x)&&x.in<l.out&&x.out>l.in),vs=el('select');vids.forEach(x=>vs.append(new Option(x.name||'影片',x.id)));const vu=videoUnder(l,clamp(C.t,l.in,l.out-1e-3));if(vu)vs.value=vu.id;vs.onchange=()=>vs.blur();box.append(row('跟哪支影片',vs));
    const go=async(btn,pts)=>{const t=btn.textContent;btn.disabled=true;try{const r=await track(l,{target:+vs.value,points:pts,onProgress:p=>{btn.textContent='追蹤中 '+Math.round(p*100)+'%';}});commit();buildProps();draw();
        toast('已追蹤 '+r.from+'～'+r.to+' 秒（'+(r.props.length>2?'位置＋大小＋旋轉':'位置')+'），加了 '+r.keys+' 格關鍵影格'+(r.lost!=null?'；在 '+r.lost+' 秒跟丟了（被擋住或變化太大），之後停在最後的位置':''));}
      catch(e){toast(e.message);}finally{btn.disabled=false;btn.textContent=t;}};
    const b1=el('button','','跟位置（用圖層現在的中心）');b1.id='bTrk1';b1.title='先把這個圖層放在影片裡要跟的東西上（停在那一格），再按這裡';b1.onclick=()=>go(b1,null);
    const b2=el('button','','跟位置＋大小＋旋轉（點兩個點）…');b2.id='bTrk2';b2.title='在畫面上點影片裡同一個東西的兩個角（離遠一點），之後圖層會跟著它移動、變大變小、轉動';b2.onclick=()=>pickPoints(2,pts=>go(b2,pts));
    const b3=el('button','','點一個點來跟…');b3.id='bTrk3';b3.title='在畫面上點要跟的地方（圖層會從現在的位置跟著那個點的移動走）';b3.onclick=()=>pickPoints(1,pts=>go(b3,pts));
    const bx=el('div','btns');bx.append(b1,b3,b2);box.append(bx);
    if(l.trk){const c=el('button','','清掉追蹤（拿掉位置大小旋轉關鍵影格）');c.onclick=()=>{for(const k of ['x','y','scale','rot'])if(l.kf[k]&&l.kf[k].length){l[k]=val(l,k,C.t);delete l.kf[k];}delete l.trk;commit();buildProps();draw();};box.append(c);}
    box.append(el('div','hint','一格一格找那個東西在影片裡的位置（不是 AI）。被擋住、變形太大、移出畫面會跟丟；一片平的顏色找不到。做完是一般關鍵影格，可以再手動修。'));
    const at=P.querySelector('.dstBox')||P.querySelector('.keyBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();
/* v294 圖表編輯器（像動態軟體的數值圖／速度圖，Shift+F3 或時間軸「圖表」）：蓋在時間軸上，看選取圖層某個屬性整段的數值曲線（或速度），
   方塊＝關鍵影格：左右拖改時間（對齊影格，不能越過前後兩格）、上下拖改數值（Shift＝只動一個方向），點空白＝移動播放頭；選了關鍵影格可以換變化方式（平滑、先快後慢、等速、瞬間跳、曲線…）。
   v527：選到的關鍵影格兩邊有把手（藍＝出、粉紅＝進）：數值圖拖把手改曲線彎度，速度圖上下拖＝快慢、左右拖＝影響多遠；原本兩邊接得順的會一起動（Alt＝只動一邊）。
   「平順通過」＝中間的關鍵影格不停頓。Shift 點、在空白拖一個框＝選好幾格一起移、一起改；「全部一起看」把這層每個屬性的曲線疊在一起（各自縮放到一樣高）；Ctrl＋滾輪放大時間、滾輪左右移、點兩下空白回到整段。
   F9＝把選取圖層在播放頭這格的所有關鍵影格設成「平滑」（像 Easy Ease），Shift+F9＝先慢後快、Ctrl+Shift+F9＝先快後慢。 */
(function(){
  const EXTRA={ls:'字距',rx:'上下翻轉',ry:'左右翻轉',z:'前後距離',ts:'描繪起點',te:'描繪終點',inr:'星形內圈',tpo:'沿路徑位移'};
  const nameOf=k=>(PROPS.find(p=>p[0]===k)||[0,EXTRA[k]||window.aeKfName&&aeKfName(sel(),k)||k])[1];
  let box=null,cvs=null,G={prop:null,mode:'value',sel:-1,set:new Set(),all:false,z:null,lock:null},drag=null,lastE=0;const COL=['#4da3ff','#ff9f43','#51cf66','#ff6b9d','#b197fc','#ffd43b','#3bc9db','#ffa8a8'];
  const props=l=>l?Object.keys(l.kf||{}).filter(k=>Array.isArray(l.kf[k])&&l.kf[k].length):[];
  function css(){if($('#geCss'))return;const s=document.createElement('style');s.id='geCss';s.textContent='#geBox{position:absolute;inset:0;z-index:30;background:#121316;display:flex;flex-direction:column}#geBox .geBar{display:flex;gap:6px;align-items:center;padding:4px 8px;border-bottom:1px solid var(--line,#333);font-size:12px;overflow-x:auto;scrollbar-width:none}#geBox .geBar>*{flex:none}#geBox .geBar select,#geBox .geBar button{font-size:11px;padding:2px 8px}#geBox .geP{min-width:128px}#geBox .geAl{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}#geBox canvas{flex:1;min-height:0;width:100%;cursor:crosshair}#geBox .geBar .geHint{color:var(--mut,#999);margin-left:auto;flex:0 1000 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#geBox .geBar .geK{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#geBox .geBar .geX{position:sticky;right:0}';document.head.append(s);}
  function open(on){const tw=$('#tlWrap');if(!tw)return false;if(on===false||(on===undefined&&box)){if(box){box.remove();box=null;}return false;}if(box){paint();return true;}css();tw.style.position='relative';
    box=el('div');box.id='geBox';box.innerHTML='<div class="geBar"><b>圖表</b><select class="geP" title="哪個屬性"></select><select class="geM"><option value="value">數值圖</option><option value="speed">速度圖</option></select><span class="geK"></span><label class="geAl" title="這層每個屬性的曲線疊在一起看（各自縮放到一樣高），點別條就換成改那條"><input type="checkbox" class="geA"> 全部一起看</label><button class="geE" data-e="auto" title="經過這一格時不停頓、不轉硬角">平順通過</button><button class="geE" data-e="inout">平滑</button><button class="geE" data-e="out">先快後慢</button><button class="geE" data-e="in">先慢後快</button><button class="geE" data-e="linear">等速</button><button class="geE" data-e="hold">瞬間跳</button><button class="geC">曲線…</button><button class="geDel">刪這格</button><span class="geHint">拖圓點改快慢（Alt＝只動一邊）</span><button class="geX" title="關閉（Shift+F3）">✕</button></div><canvas></canvas>';
    tw.append(box);const tb=$('#tlBar');box.style.top=(tb?tb.offsetTop+tb.offsetHeight:0)+'px';cvs=box.querySelector('canvas');box.querySelector('.geX').onclick=()=>open(false);box.querySelector('.geP').onchange=e=>{G.prop=e.target.value;pickK(-1);paint();};box.querySelector('.geA').onchange=e=>{G.all=e.target.checked;paint();};cvs.addEventListener('wheel',wheel,{passive:false});cvs.title='拖方塊改時間和數值（Shift 只動一個方向）；拖圓點改快慢（Alt 只動一邊）；點空白移動播放頭，拖一個框選好幾格；Ctrl＋滾輪放大時間，點兩下空白回到整段';box.querySelector('.geM').onchange=e=>{G.mode=e.target.value;paint();};
    box.querySelectorAll('.geE').forEach(b=>b.onclick=()=>{try{ease(b.dataset.e);}catch(er){toast(er.message);}});box.querySelector('.geDel').onclick=()=>{const l=sel(),a=l&&l.kf[G.prop];if(!a||!a[G.sel])return toast('先點一個關鍵影格');l.kf[G.prop]=a.filter((x,i)=>i!==G.sel&&!G.set.has(i));if(!l.kf[G.prop].length)delete l.kf[G.prop];pickK(-1);C._lbl='刪關鍵影格';commit();refresh();paint();};
    box.querySelector('.geC').onclick=()=>{const l=sel(),a=l&&l.kf[G.prop];if(!a||!a[G.sel])return toast('先點一個關鍵影格');C.t=a[G.sel].t;if(window.aeCurveEditor)aeCurveEditor(l);};
    cvs.addEventListener('pointerdown',down);new ResizeObserver(()=>paint()).observe(cvs);paint();return true;}
  /* ---- 把手 ---- */
  const pickK=(i,add)=>{if(!add)G.set.clear();G.sel=i;if(i>=0)G.set.add(i);},EQ={inout:[.42,0,.58,1],out:[.16,1,.3,1],in:[.7,0,.84,0],linear:[1/3,1/3,2/3,2/3],back:[.34,1.56,.64,1]},lay=()=>{const l=sel();return l&&G.prop?l.kf[G.prop]:null;};
  const cb=k=>/^(-|hold$|elastic$|bounce$)/.test(k.e||'')?null:(cbParse(k.e)||EQ[k.e||'inout']||EQ.inout).slice(),cs=c=>'cb:'+c.map(v=>+(+v).toFixed(4)).join(',');
  /* 斜率（數值／秒）；兩邊差不多＝接得順 */
  const slo=(a,i)=>{const c=cb(a[i]),d=a[i+1].t-a[i].t;return c&&c[0]>.004?c[1]*(a[i+1].v-a[i].v)/(c[0]*d):null;},sli=(a,i)=>{const c=cb(a[i-1]),d=a[i].t-a[i-1].t;return c&&c[2]<.996?(1-c[3])*(a[i].v-a[i-1].v)/((1-c[2])*d):null;};
  const joined=(a,i)=>{if(!a[i-1]||!a[i+1])return false;const p=sli(a,i),q=slo(a,i);if(p==null||q==null)return false;const z=Math.max(Math.abs(p),Math.abs(q),Math.abs(a[i+1].v-a[i-1].v)/(a[i+1].t-a[i-1].t),1e-6);return Math.abs(p-q)<z*.04;};
  const setO=(a,i,s)=>{const c=cb(a[i]),dv=a[i+1].v-a[i].v,d=a[i+1].t-a[i].t;if(!c||Math.abs(dv)<1e-9)return;c[1]=s*c[0]*d/dv;a[i]={...a[i],e:cs(c)};},setI=(a,i,s)=>{const c=cb(a[i-1]),dv=a[i].v-a[i-1].v,d=a[i].t-a[i-1].t;if(!c||Math.abs(dv)<1e-9)return;c[3]=1-s*(1-c[2])*d/dv;a[i-1]={...a[i-1],e:cs(c)};};
  /* 平順通過：斜率＝前後兩格的連線（最高、最低點＝0），把手各三分之一 */
  function smooth(a0,i){const a=a0.slice(),p=a[i-1],k=a[i],n=a[i+1];let s=0;if(p&&n&&(k.v-p.v)*(n.v-k.v)>0){s=(n.v-p.v)/(n.t-p.t);const m=3*Math.min(Math.abs((k.v-p.v)/(k.t-p.t)),Math.abs((n.v-k.v)/(n.t-k.t)));s=Math.sign(s)*Math.min(Math.abs(s),m);}
    if(n&&k.e!=='hold'){const c=cb(k);c[0]=1/3;a[i]={...k,e:cs(c)};setO(a,i,s);}if(p&&p.e!=='hold'){const c=cb(p);c[2]=2/3;a[i-1]={...p,e:cs(c)};setI(a,i,s);}return a;}
  function handles(m){const o=[],a=m.a;if(!a)return o;for(const i of G.set){for(const w of[0,2]){const j=w?i-1:i,p=a[j],q=a[j+1];if(!p||!q)continue;const c=cb(p),dv=q.v-p.v,d=q.t-p.t;if(!c||Math.abs(dv)<1e-9)continue;let v;if(G.mode==='value')v=p.v+c[w+1]*dv;else{const s=w?sli(a,i):slo(a,i);v=s==null?m.hi:Math.abs(s);}
      const k=a[i];o.push({i,j,w,x:m.X(p.t+c[w]*d),y:Math.max(4,Math.min(m.H-4,m.Y(v))),kx:m.X(k.t),ky:G.mode==='value'?m.Y(k.v):Math.max(4,Math.min(m.H-4,m.Y(v)))});}}return o;}
  function wheel(e){const l=sel();if(!l||!G.prop)return;e.preventDefault();const m=geom(),r=cvs.getBoundingClientRect(),A=Math.max(0,l.in),B=Math.min(C.dur,l.out),t=m.T(e.clientX-r.left);let a=m.t0,b=m.t1;if(e.ctrlKey||e.metaKey||e.altKey){const k=Math.exp(e.deltaY*.0018);a=t-(t-a)*k;b=t+(b-t)*k;if(b-a<4/C.fps)return;}else{const d=(e.deltaY||e.deltaX)/m.W*(b-a);a+=d;b+=d;if(a<A){b+=A-a;a=A;}if(b>B){a-=b-B;b=B;}}
    a=Math.max(A,a);b=Math.min(B,b);G.z=a<=A+1e-6&&b>=B-1e-6?null:[l.id,a,b];paint();}
  function geom(){const l=sel(),a=l&&G.prop&&l.kf[G.prop];const W=cvs.clientWidth,H=cvs.clientHeight,PL=48,PR=14,PT=14,PB=22;let t0=l?Math.max(0,l.in):0,t1=l?Math.min(C.dur,l.out):C.dur;if(G.z&&l&&G.z[0]===l.id){t0=Math.max(t0,G.z[1]);t1=Math.min(t1,G.z[2]);}else G.z=null;
    let lo=Infinity,hi=-Infinity;const N=Math.max(60,Math.round(W/2)),vs=[];const f=t=>G.mode==='speed'?Math.abs(val(l,G.prop,t+.5/C.fps)-val(l,G.prop,t-.5/C.fps))*C.fps:val(l,G.prop,t);
    if(a)for(let i=0;i<=N;i++){const t=t0+(t1-t0)*i/N,v=+f(t)||0;vs.push([t,v]);lo=Math.min(lo,v);hi=Math.max(hi,v);}if(a&&G.mode==='value')a.forEach(k=>{lo=Math.min(lo,k.v);hi=Math.max(hi,k.v);});
    if(!isFinite(lo)){lo=0;hi=1;}if(hi-lo<1e-6){lo-=1;hi+=1;}const pad=(hi-lo)*.12;lo-=pad;hi+=pad;if(G.mode==='speed')lo=0;if(G.lock)[lo,hi]=G.lock;
    const X=t=>PL+(t-t0)/Math.max(1e-6,t1-t0)*(W-PL-PR),Y=v=>PT+(1-(v-lo)/(hi-lo))*(H-PT-PB),T=x=>t0+(x-PL)/(W-PL-PR)*(t1-t0),V=y=>lo+(1-(y-PT)/(H-PT-PB))*(hi-lo);return{l,a,W,H,PL,PT,PB,t0,t1,lo,hi,X,Y,T,V,vs};}
  function paint(){if(!box||!cvs)return;const l=sel(),ps=props(l).filter(k=>typeof l.kf[k][0].v==='number'),ps2=$('.geP',box)||box.querySelector('.geP');if(!ps.includes(G.prop)){G.prop=ps[0]||null;G.sel=-1;G.set.clear();}{const n=lay();for(const i of[...G.set])if(!n||i>=n.length)G.set.delete(i);if(G.sel>=0&&!G.set.has(G.sel))G.sel=G.set.size?[...G.set][0]:-1;}box.querySelector('.geA').checked=G.all;box.querySelector('.geAl').style.display=ps.length>1?'':'none';
    ps2.innerHTML=ps.length?ps.map(k=>`<option value="${k}">${nameOf(k)}（${l.kf[k].length} 格）</option>`).join(''):'<option>（這層沒有關鍵影格）</option>';if(G.prop)ps2.value=G.prop;box.querySelector('.geM').value=G.mode;
    const DP=devicePixelRatio||1,W=cvs.clientWidth,H=cvs.clientHeight;if(!W||!H)return;cvs.width=W*DP;cvs.height=H*DP;const g=cvs.getContext('2d');g.setTransform(DP,0,0,DP,0,0);g.clearRect(0,0,W,H);g.font='10px sans-serif';
    const k=box.querySelector('.geK');if(!l){g.fillStyle='#888';g.fillText('先在時間軸選一個圖層',20,30);k.textContent='';return;}if(!G.prop){g.fillStyle='#888';g.fillText('這層還沒有關鍵影格：在屬性面板按碼表 ⏱ 開始做動畫',20,30);k.textContent='';return;}
    const m=geom();g.strokeStyle='#ffffff14';g.fillStyle='#8a8f98';for(let i=0;i<=4;i++){const v=m.lo+(m.hi-m.lo)*i/4,y=m.Y(v);g.beginPath();g.moveTo(m.PL,y);g.lineTo(W-14,y);g.stroke();g.fillText((Math.abs(v)>=100?v.toFixed(0):v.toFixed(1))+(G.mode==='speed'?'/秒':''),4,y+3);}
    const step=(m.t1-m.t0)>8?1:(m.t1-m.t0)>3?.5:.25;for(let t=Math.ceil(m.t0/step)*step;t<=m.t1+1e-6;t+=step){const x=m.X(t);g.beginPath();g.moveTo(x,m.PT);g.lineTo(x,H-m.PB);g.stroke();g.fillText(t.toFixed(step<1?2:0)+'s',x-8,H-6);}
    g.save();g.beginPath();g.rect(m.PL,0,W-m.PL,H-m.PB+4);g.clip();m.oth=[];
    if(G.all)ps.forEach((k2,n)=>{if(k2===G.prop)return;const F=G.mode==='speed'?t=>Math.abs(val(l,k2,t+.5/C.fps)-val(l,k2,t-.5/C.fps))*C.fps:t=>val(l,k2,t),N=Math.max(40,W>>2),v=[];let a=Infinity,b=-Infinity;for(let i=0;i<=N;i++){const y=+F(m.t0+(m.t1-m.t0)*i/N)||0;v.push(y);a=Math.min(a,y);b=Math.max(b,y);}if(b-a<1e-6){a-=1;b+=1;}const P=v.map((y,i)=>[m.X(m.t0+(m.t1-m.t0)*i/N),m.PT+8+(1-(y-a)/(b-a))*(H-m.PT-m.PB-16)]);m.oth.push([k2,P]);g.strokeStyle=COL[(n+1)%COL.length];g.globalAlpha=.55;g.lineWidth=1.3;g.beginPath();P.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke();g.globalAlpha=1;g.fillStyle=COL[(n+1)%COL.length];const q=P[P.length>>1];g.fillText(nameOf(k2),q[0]+4,q[1]-4);});G.oth=m.oth;
    g.strokeStyle=G.mode==='speed'?'#ff9f43':'#4da3ff';g.lineWidth=2;g.beginPath();m.vs.forEach(([t,v],i)=>i?g.lineTo(m.X(t),m.Y(v)):g.moveTo(m.X(t),m.Y(v)));g.stroke();
    const px=m.X(C.t);if(C.t>=m.t0&&C.t<=m.t1){g.strokeStyle='#ff4d6d';g.lineWidth=1;g.beginPath();g.moveTo(px,0);g.lineTo(px,H);g.stroke();}
    const hs=handles(m);hs.forEach(h=>{g.strokeStyle='#ffffff66';g.lineWidth=1;g.beginPath();g.moveTo(h.kx,h.ky);g.lineTo(h.x,h.y);g.stroke();g.fillStyle=h.w?'#ff6b9d':'#4dabf7';g.beginPath();g.arc(h.x,h.y,4.5,0,7);g.fill();});
    m.a.forEach((q,i)=>{const on=i===G.sel||G.set.has(i),x=m.X(q.t),y=G.mode==='value'?m.Y(q.v):m.Y(+((m.vs.find(p=>p[0]>=q.t)||m.vs[m.vs.length-1])[1])),s=on?6:4.5;g.fillStyle=on?'#ffd166':'#fff';g.strokeStyle='#000';g.lineWidth=1;g.fillRect(x-s,y-s,s*2,s*2);g.strokeRect(x-s,y-s,s*2,s*2);});if(G.rect){const[a,b,c,d]=G.rect;g.fillStyle='#4da3ff22';g.strokeStyle='#4da3ff';g.lineWidth=1;g.fillRect(a,b,c-a,d-b);g.strokeRect(a,b,c-a,d-b);}g.restore();
    const q=m.a[G.sel];k.textContent=G.set.size>1?`已選 ${G.set.size} 格`:q?`第 ${G.sel+1} 格：${q.t.toFixed(2)} 秒，${(+q.v).toFixed(1)}，${(EASE.find(e=>e[0]===q.e)||[0,String(q.e||'平滑').startsWith('cb:')?'自訂曲線':'平滑'])[1]}`:'';}
  function down(e){const l=sel();if(!l||!G.prop)return;const m=geom(),r=cvs.getBoundingClientRect(),P=ev=>[ev.clientX-r.left,ev.clientY-r.top],[x,y]=P(e),tol=window.rabyTch?18:8,f=1/C.fps,all=m.a;cvs.setPointerCapture(e.pointerId);let moved=false;
    const run=(mv,up)=>{const end=()=>{cvs.removeEventListener('pointermove',mv);cvs.removeEventListener('pointerup',end);cvs.removeEventListener('pointercancel',end);G.lock=null;G.rect=null;up();paint();};cvs.addEventListener('pointermove',mv);cvs.addEventListener('pointerup',end);cvs.addEventListener('pointercancel',end);},
      done=t=>()=>{if(!moved)return;C._lbl=t;commit();if(typeof buildTL==='function')buildTL();if(typeof buildProps==='function')buildProps();},keyY=q=>G.mode==='value'?m.Y(q.v):null;
    /* 把手 */const h=handles(m).filter(h=>Math.hypot(h.x-x,h.y-y)<tol+1).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
    if(h&&!e.shiftKey){const lk=joined(all,h.i);G.lock=[m.lo,m.hi];run(ev=>{let[nx,ny]=P(ev);if(!moved&&Math.hypot(nx-x,ny-y)<2)return;moved=true;const a=all.slice(),p=a[h.j],q=a[h.j+1],d=q.t-p.t,dv=q.v-p.v,c=cb(p);let u=clamp((m.T(nx+h.x-x)-p.t)/d,0,1);
        if(G.mode==='value'){let v=(m.V(ny+h.y-y)-p.v)/dv;if(ev.shiftKey)v=h.w?1:0;c[h.w]=u;c[h.w+1]=clamp(v,-4,5);}else{const s=Math.max(0,m.V(ny+h.y-y)),z=clamp(h.w?1-u:u,.01,1),b=s*z*d/Math.abs(dv);if(h.w){c[2]=1-z;c[3]=1-b;}else{c[0]=z;c[1]=b;}}
        a[h.j]={...p,e:cs(c)};if(lk&&!ev.altKey){const s=h.w?sli(a,h.i):slo(a,h.i);if(s!=null)h.w?setO(a,h.i,s):setI(a,h.i,s);}l.kf[G.prop]=a;draw();paint();},done('改速度曲線'));return;}
    const i=all.findIndex(q=>Math.abs(m.X(q.t)-x)<tol&&(G.mode==='speed'||Math.abs(keyY(q)-y)<tol));
    if(i<0){const now=performance.now(),dbl=now-lastE<380;lastE=now;if(dbl&&G.z){G.z=null;paint();return;}
      run(ev=>{const[nx,ny]=P(ev);if(!moved&&Math.hypot(nx-x,ny-y)<4)return;moved=true;const a=Math.min(x,nx),b=Math.max(x,nx),c=Math.min(y,ny),d=Math.max(y,ny);G.rect=[a,c,b,d];if(!ev.shiftKey){G.set.clear();G.sel=-1;}all.forEach((q,k)=>{const X=m.X(q.t),Y=keyY(q);if(X>=a&&X<=b&&(Y==null||Y>=c&&Y<=d)){G.set.add(k);G.sel=k;}});paint();},()=>{if(moved)return;
        const o=(G.oth||[]).find(q=>q[1].some(p=>Math.hypot(p[0]-x,p[1]-y)<8));if(G.all&&o){G.prop=o[0];pickK(-1);return;}
        C.t=Math.max(0,Math.min(C.dur,Math.round(m.T(x)*C.fps)/C.fps));pickK(-1);if(typeof buildTL==='function')buildTL();});return;}
    if(e.shiftKey){if(G.set.has(i)&&G.set.size>1){G.set.delete(i);G.sel=[...G.set][0];}else pickK(i,true);}else if(!G.set.has(i))pickK(i);else G.sel=i;const was=G.set.size;
    const S=[...G.set].sort((a,b)=>a-b),q0=all[i];run(ev=>{let[nx,ny]=P(ev),dx=nx-x,dy=ny-y;if(ev.shiftKey){if(Math.abs(dx)>Math.abs(dy))dy=0;else dx=0;}if(Math.abs(dx)+Math.abs(dy)<2&&!moved)return;if(!moved)G.lock=S.length>1?[m.lo,m.hi]:null;moved=true;
      /* 一起移：每一格都不能越過旁邊沒選到的 */let D=Math.round(m.T(m.X(q0.t)+dx)*C.fps)/C.fps-q0.t;for(const k of S){const q=all[k],p=all[k-1],n=all[k+1];if(p&&!G.set.has(k-1))D=Math.max(D,p.t+f-q.t);if(n&&!G.set.has(k+1))D=Math.min(D,n.t-f-q.t);D=Math.max(-q.t,Math.min(C.dur-q.t,D));}
      const V=G.mode==='value'?m.V(m.Y(q0.v)+dy)-q0.v:0;l.kf[G.prop]=all.map((k,j)=>G.set.has(j)?{...k,t:+(k.t+D).toFixed(4),v:V?+(k.v+V).toFixed(2):k.v}:k);if(typeof draw==='function')draw();paint();},()=>{if(!moved){if(!e.shiftKey&&was>1)pickK(i);return;}done(S.length>1?'移動 '+S.length+' 個關鍵影格':'移動關鍵影格')();});}
  function ease(e,o){o=o||{};const l=o.layer!=null?cmdLayer(o):sel();if(!l)throw new Error('先選一個圖層');const all=o.t!=null||!box||G.sel<0;const t=o.t!=null?+o.t:C.t;let n=0;
    const ks=o.prop?[o.prop]:all?props(l):[G.prop];for(const k of ks){const a=l.kf[k];if(!a)continue;if(e==='auto'){const I=a.map((q,j)=>all?Math.abs(q.t-t)<.5/C.fps:G.set.has(j)||j===G.sel).flatMap((z,j)=>z&&typeof a[j].v==='number'?[j]:[]);let b=a;for(const j of I){b=smooth(b,j);n++;}l.kf[k]=b;continue;}l.kf[k]=a.map((q,j)=>{const hit=all?Math.abs(q.t-t)<.5/C.fps:j===G.sel||G.set.has(j);if(hit){n++;return{...q,e};}return q;});}
    if(!n)throw new Error(all?'播放頭這格沒有關鍵影格（先把播放頭移到方塊上，或在圖表點一個方塊）':'先點一個關鍵影格');commit();if(typeof buildProps==='function')buildProps();paint();return n;}
  function move(o){const l=cmdLayer(o),a=l.kf[o.prop];if(!a||!a.length)throw new Error('這個屬性沒有關鍵影格');const i=a.findIndex(q=>Math.abs(q.t-(+o.t))<.5/C.fps);if(i<0)throw new Error('那個時間沒有關鍵影格');
    const f=1/C.fps;let t=o.to!=null?Math.round(+o.to*C.fps)/C.fps:a[i].t;if(a[i-1])t=Math.max(a[i-1].t+f,t);if(a[i+1])t=Math.min(a[i+1].t-f,t);const v=o.value!=null?+o.value:a[i].v;l.kf[o.prop]=a.map((q,j)=>j===i?{...q,t:Math.max(0,Math.min(C.dur,t)),v}:q);return{t:l.kf[o.prop][i].t,v};}
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);if(box)setTimeout(paint,0);return r;};const _rs=restore;restore=function(){const r=_rs.apply(this,arguments);if(box)setTimeout(paint,0);return r;};
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);if(box&&!drag)paint();return r;};
  setInterval(()=>{if(box&&C.playing)paint();},120);
  addEventListener('keydown',e=>{const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;
    if(e.key==='F3'&&e.shiftKey){e.preventDefault();e.stopImmediatePropagation();open();return;}
    if(e.key==='F9'){e.preventDefault();e.stopImmediatePropagation();const ee=e.ctrlKey&&e.shiftKey?'out':e.shiftKey?'in':'inout';try{const n=ease(ee,{t:box&&G.sel>=0?undefined:C.t});toast(`${n} 個關鍵影格改成「${EASE.find(x=>x[0]===ee)[1]}」`);}catch(er){toast(er.message);}}},true);
  const bar=$('#tlBar');if(bar){const b=el('button','','圖表');b.id='bGraph';b.title='圖表編輯器：看數值曲線、拖關鍵影格（Shift+F3）';b.onclick=()=>open();const pl=$('#bPlay');(pl&&pl.nextSibling)?bar.insertBefore(b,$('#tc')||null):bar.append(b);}
  window.aeGraph={open,ease,move,state:G};
  reg('graph.show','打開／關掉圖表編輯器','on, prop（x、y、scale、rot、op…）, mode（value 數值圖／speed 速度圖）',a=>{if(a.prop)G.prop=a.prop;if(a.mode)G.mode=a.mode==='speed'?'speed':'value';return{nocommit:true,result:open(a.on===undefined?true:!!a.on)};});
  reg('key.move','移動一個關鍵影格的時間或改數值（不會越過前後兩格）','layer, prop, t（原本的秒數）, to（新秒數）, value',a=>move(a));
  reg('key.handles','用把手改關鍵影格的快慢（跟圖表編輯器的圓點一樣）','layer, prop, t（那一格的秒數）, out（[時間比例 0-1, 數值比例]，到下一格的曲線起點把手）, in（[時間比例, 數值比例]，前一段曲線的終點把手）, smooth（true＝平順通過）',a=>{const l=cmdLayer(a),k=l.kf[a.prop];if(!k||!k.length)throw new Error('這個屬性沒有關鍵影格');const i=k.findIndex(q=>Math.abs(q.t-(+a.t))<.5/C.fps);if(i<0)throw new Error('那個時間沒有關鍵影格');
    const ok=q=>Array.isArray(q)&&q.length===2&&q.every(v=>isFinite(+v)),b=k.slice();if(a.smooth){l.kf[a.prop]=smooth(b,i);return{keys:l.kf[a.prop].map(q=>q.e)};}if(!a.out&&!a.in)throw new Error('要給 out、in 或 smooth');
    if(a.out){if(!ok(a.out))throw new Error('out 要是兩個數字');if(!b[i+1])throw new Error('最後一格沒有往後的曲線');const c=cb({...b[i],e:b[i].e==='hold'?'linear':b[i].e});c[0]=clamp(+a.out[0],0,1);c[1]=+a.out[1];b[i]={...b[i],e:cs(c)};}
    if(a.in){if(!ok(a.in))throw new Error('in 要是兩個數字');if(!b[i-1])throw new Error('第一格沒有往前的曲線');const c=cb({...b[i-1],e:b[i-1].e==='hold'?'linear':b[i-1].e});c[2]=clamp(+a.in[0],0,1);c[3]=+a.in[1];b[i-1]={...b[i-1],e:cs(c)};}l.kf[a.prop]=b;return{keys:b.map(q=>q.e)};});
  reg('key.ease','把關鍵影格的變化方式一次改掉（像 F9 慢進慢出）','layer, t（秒，不給＝播放頭）, prop（不給＝這格所有屬性）, ease（auto 平順通過、'+EASE.map(x=>x[0]).join('、')+'）',a=>{const e=a.ease==='auto'||EASE.some(x=>x[0]===a.ease)?a.ease:'inout';return{nocommit:true,result:ease(e,{layer:a.layer,t:a.t!=null?a.t:C.t,prop:a.prop})};});
})();

/* ---------- v300 鏡頭光暈（光源、星芒、寬銀幕光條、光圈鬼影，位置可做關鍵影格，自己畫的） ---------- */
(function(){
  const PRE={
    sun:['太陽光（星芒＋彩色光圈）',{c:'#fff1d6',br:100,sz:100,st:35,gh:60,rays:6,ang:15,hl:50,fl:0}],
    film:['電影寬銀幕（藍色長光條）',{c:'#7fb4ff',br:110,sz:90,st:100,gh:45,rays:0,ang:0,hl:20,fl:0}],
    soft:['柔光（大片柔和光）',{c:'#ffe9c7',br:80,sz:160,st:0,gh:20,rays:0,ang:0,hl:0,fl:0}],
    sunset:['夕陽（橘紅暖光）',{c:'#ff9a4a',br:110,sz:120,st:30,gh:55,rays:8,ang:0,hl:40,fl:0}],
    spark:['閃光（亮白短星芒）',{c:'#ffffff',br:130,sz:60,st:20,gh:0,rays:4,ang:45,hl:0,fl:0}],
    neon:['霓虹（粉紫光＋閃爍）',{c:'#ff5ad8',br:100,sz:90,st:70,gh:40,rays:0,ang:0,hl:30,fl:35}]};
  const DEF={k:'sun',...PRE.sun[1]};
  const hx=c=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');const n=m?parseInt(m[1],16):0xffffff;return[n>>16&255,n>>8&255,n&255];};
  const rgba=(c,a)=>`rgba(${c[0]},${c[1]},${c[2]},${Math.max(0,Math.min(1,a))})`;
  const mix=(a,b,k)=>a.map((v,i)=>Math.round(v+(b[i]-v)*k));
  const hash=n=>{n=Math.imul(n^61^(n>>>16),9);n^=n>>>4;n=Math.imul(n,0x27d4eb2d);n^=n>>>15;return(n>>>0)/4294967295;};
  const GH=[[.35,.10,'#ffd27a'],[.55,.05,'#7affc4'],[.8,.16,'#8fb8ff'],[1.15,.07,'#ff9ae0'],[1.45,.22,'#a6ffef'],[1.8,.04,'#ffe08a'],[2.1,.12,'#b19cff']];
  function render(c2,f,X,Y,U,A,t){const C0=hx(f.c),W=C.w,H=C.h,b=A*f.br/100;if(b<=0)return;
    let fl=1;if(f.fl>0){const fr=Math.floor(t*24);const n=hash(fr*7+3)*.6+hash(Math.floor(t*6)*13+1)*.4;fl=1-f.fl/100*.75*n;}const B=b*fl;
    c2.save();c2.globalCompositeOperation='lighter';
    /* 大柔光 */let g=c2.createRadialGradient(X,Y,0,X,Y,U*1.6);g.addColorStop(0,rgba(C0,.55*B));g.addColorStop(.25,rgba(C0,.22*B));g.addColorStop(1,rgba(C0,0));c2.fillStyle=g;c2.fillRect(X-U*1.6,Y-U*1.6,U*3.2,U*3.2);
    /* 亮核心 */g=c2.createRadialGradient(X,Y,0,X,Y,U*.28);g.addColorStop(0,rgba([255,255,255],Math.min(1,B)));g.addColorStop(.35,rgba(mix(C0,[255,255,255],.6),.8*B));g.addColorStop(1,rgba(C0,0));c2.fillStyle=g;c2.fillRect(X-U*.3,Y-U*.3,U*.6,U*.6);
    /* 寬銀幕光條 */if(f.st>0){const L=W*(.35+f.st/100*.9),h=U*(.02+f.st/100*.03);c2.save();c2.translate(X,Y);c2.scale(L/h,1);g=c2.createRadialGradient(0,0,0,0,0,h);g.addColorStop(0,rgba(mix(C0,[255,255,255],.5),.9*B*Math.min(1,f.st/60)));g.addColorStop(.3,rgba(C0,.35*B));g.addColorStop(1,rgba(C0,0));c2.fillStyle=g;c2.fillRect(-h,-h,2*h,2*h);c2.restore();}
    /* 星芒 */if(f.rays>0){const n=Math.round(f.rays);for(let i=0;i<n;i++){const a=(f.ang+i*360/n)*Math.PI/180,L=U*(i%2?.9:1.35);c2.save();c2.translate(X,Y);c2.rotate(a);
      g=c2.createLinearGradient(0,0,L,0);g.addColorStop(0,rgba([255,255,255],.7*B));g.addColorStop(.4,rgba(C0,.25*B));g.addColorStop(1,rgba(C0,0));c2.fillStyle=g;const w=U*.018;c2.beginPath();c2.moveTo(0,-w);c2.lineTo(L,0);c2.lineTo(0,w);c2.closePath();c2.fill();c2.restore();}}
    /* 光環 */if(f.hl>0){const r=U*.9;c2.lineWidth=U*.035;const rg=c2.createRadialGradient(X,Y,r*.9,X,Y,r*1.1);rg.addColorStop(0,rgba(C0,0));rg.addColorStop(.5,rgba(mix(C0,[160,220,255],.3),.18*B*f.hl/100));rg.addColorStop(1,rgba(C0,0));c2.fillStyle=rg;c2.beginPath();c2.arc(X,Y,r*1.1,0,7);c2.fill();}
    /* 鬼影：沿著光源到畫面中心那條線 */if(f.gh>0){const cx=W/2,cy=H/2,k0=f.gh/100;for(const[p,s,col]of GH){const gx=X+(cx-X)*p*2,gy=Y+(cy-Y)*p*2,r=U*s*1.4,cc=mix(hx(col),C0,.35);
      g=c2.createRadialGradient(gx,gy,r*.2,gx,gy,r);g.addColorStop(0,rgba(cc,.15*B*k0));g.addColorStop(.85,rgba(cc,.32*B*k0));g.addColorStop(1,rgba(cc,0));c2.fillStyle=g;c2.beginPath();
      if(s>.15){for(let i=0;i<6;i++){const a=i*Math.PI/3+.3;c2[i?'lineTo':'moveTo'](gx+r*Math.cos(a),gy+r*Math.sin(a));}c2.closePath();}else c2.arc(gx,gy,r,0,7);c2.fill();}}
    c2.restore();}
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.flr)return _dl.apply(this,arguments);if(ri)return;if(t0<l.in||t0>=l.out){l._bb=null;return;}
    const s=state(l,t0),W=C.w,H=C.h,X=s.x/100*W,Y=s.y/100*H,U=Math.min(W,H)*.22*(l.flr.sz/100)*Math.max(.05,s.sc);
    l._bb={x:X,y:Y,w:U*.6,h:U*.6,rot:0};render(ctx,{...DEF,...l.flr},X,Y,U,s.op,t0-l.in);
    if(!exporting&&C.sel===l.id){ctx.save();ctx.strokeStyle='#ffd24a';ctx.setLineDash([6,5]);ctx.lineWidth=Math.max(2,W/600);ctx.beginPath();ctx.arc(X,Y,U*.3,0,7);ctx.stroke();ctx.restore();}};
  const N=(v,lo,hi,d)=>{v=+v;return isFinite(v)?Math.max(lo,Math.min(hi,v)):d;};
  function norm(f,a){f={...DEF,...(f||{})};if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(q=>q[0].startsWith(a.preset));if(!p)throw new Error('沒有這個樣式，可用：'+Object.keys(PRE).join('、'));f={...f,...p[1],k:Object.keys(PRE).find(k=>PRE[k]===p)};}
    if(a.color)f.c=/^#?[0-9a-f]{6}$/i.test(a.color)?('#'+a.color.replace('#','')):f.c;const m={brightness:['br',0,300],size:['sz',10,400],streak:['st',0,100],ghosts:['gh',0,100],rays:['rays',0,16],angle:['ang',-180,180],halo:['hl',0,100],flicker:['fl',0,100]};
    for(const k in m)if(a[k]!=null)f[m[k][0]]=N(a[k],m[k][1],m[k][2],f[m[k][0]]);return f;}
  const find=a=>{const l=cmdLayer(a);if(!l.flr)throw new Error('這不是鏡頭光暈圖層');return l;};
  function setMove(l,mv){l.kf=l.kf||{};if(!mv||mv==='none'){delete l.kf.x;delete l.kf.y;return;}const t0=l.in,t1=l.out-.001;
    const P={lr:[[12,30],[88,30]],rl:[[88,30],[12,30]],diag:[[15,15],[80,60]],up:[[50,85],[50,25]]}[mv];if(!P)throw new Error('move 可用 lr／rl／diag／up／none');
    l.kf.x=[{t:t0,v:P[0][0],e:'inout'},{t:t1,v:P[1][0],e:'inout'}];l.kf.y=[{t:t0,v:P[0][1],e:'inout'},{t:t1,v:P[1][1],e:'inout'}];l.x=P[0][0];l.y=P[0][1];}
  function add(a){a=a||{};const f=norm(null,{preset:a.preset||'sun',...a});const l=newLayer('shape',{flr:f,nul:false,anIn:'fade',anOut:'fade',inDur:.4,outDur:.4,in:a.start!=null?N(a.start,0,C.dur-.1,0):0,out:C.dur,x:a.x!=null?+a.x:28,y:a.y!=null?+a.y:22,scale:100,rot:0,op:100,fill:'#ffffff',w:10,h:10});
    l.name='光暈：'+PRE[f.k][0].replace(/（.*/,'');C.layers.push(l);if(a.move)setMove(l,a.move);C.sel=l.id;C.noWelcome=true;return{id:l.id,preset:f.k};}
  window.aeFlare={PRE,render,add};
  reg('layer.addFlare','加鏡頭光暈（光源、星芒、寬銀幕光條、彩色光圈；疊在最上面，跟下面的畫面相加變亮）','preset（'+Object.keys(PRE).join('／')+'）, x, y（光源位置 畫面 %）, color, brightness（0-300）, size（10-400）, streak（光條 0-100）, ghosts（光圈 0-100）, rays（星芒數 0-16）, angle, halo（光環）, flicker（閃爍）, move（lr 左到右／rl／diag／up 整段移動）, start',a=>add(a));
  reg('layer.flare','改鏡頭光暈','layer, preset, color, brightness, size, streak, ghosts, rays, angle, halo, flicker, move（lr／rl／diag／up／none）',a=>{const l=find(a);l.flr=norm(l.flr,a||{});if(a.move!=null)setMove(l,a.move);return l.flr;});
  const ref=document.getElementById('bGen')||document.getElementById('bNull')||document.getElementById('bCam');if(ref){const b=el('button','','＋光暈');b.id='bFlare';b.title='加鏡頭光暈：太陽光、電影寬銀幕藍光條、柔光、閃光（拖畫面上的光源改位置，位置可以做關鍵影格）';
    b.onclick=async()=>{const v=await rabyChoose('要哪一種光暈？',Object.entries(PRE).map(([k,p])=>[k,p[0]]));if(!v)return;act('layer.addFlare',{preset:v});toast('已加光暈：在畫面上拖光源改位置；右邊可以換顏色、亮度、光條，也能讓它從左掃到右');};ref.after(b);}
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||!l.flr)return;const P=$('#props'),f={...DEF,...l.flr};const box=el('div');box.className='flrBox';box.append(el('h4','','鏡頭光暈'));
    const rw=(t,c)=>{const d=el('div','row');d.style.cssText='display:flex;gap:8px;align-items:center;margin:4px 0';const s=el('span');s.textContent=t;s.style.minWidth='64px';d.append(s,c);return d;};
    const go=(o,c)=>{try{runCmd('layer.flare',{layer:l.id,...o});draw();if(c){commit();buildProps();}}catch(e){toast(e.message);}};
    const ps=el('select');ps.id='flrPre';Object.entries(PRE).forEach(([k,p])=>ps.append(new Option(p[0],k)));ps.value=f.k;ps.onchange=()=>{go({preset:ps.value},1);ps.blur();};box.append(rw('樣式',ps));
    const c=el('input');c.type='color';c.value=f.c;c.oninput=()=>go({color:c.value});c.onchange=()=>commit();box.append(rw('顏色',c));
    const rg=(t,arg,k,lo,hi)=>{const i=el('input');i.type='range';i.min=lo;i.max=hi;i.value=f[k];i.style.flex='1';i.dataset.k=k;i.oninput=()=>go({[arg]:+i.value});i.onchange=()=>{commit();i.blur();};box.append(rw(t,i));};
    rg('亮度','brightness','br',0,300);rg('大小','size','sz',10,400);rg('光條','streak','st',0,100);rg('光圈','ghosts','gh',0,100);rg('星芒數','rays','rays',0,16);rg('星芒角度','angle','ang',-180,180);rg('光環','halo','hl',0,100);rg('閃爍','flicker','fl',0,100);
    const mv=el('select');mv.id='flrMove';[['','位置動畫…'],['lr','從左掃到右'],['rl','從右掃到左'],['diag','斜斜劃過'],['up','往上升'],['none','拿掉位置動畫']].forEach(([v,t])=>mv.append(new Option(t,v)));mv.onchange=()=>{if(mv.value)go({move:mv.value},1);};box.append(rw('移動',mv));
    box.append(el('p','hint','光暈是「加亮」疊上去的，所以放在最上面、底下有畫面時最好看。光圈會沿著「光源到畫面中心」那條線排，光源移動時光圈跟著反方向跑，像真的鏡頭。位置可以用上面的碼表自己做關鍵影格。'));P.prepend(box);};
})();

/* v306 逐格感（像動畫軟體的「色調分離時間」＋手繪抖動），做法自己寫：
   l.pst＝這層每秒只換幾張（12／8／6／4…），位置、大小、旋轉、關鍵影格、表達式、抖動都照「那一張」的時間算，看起來像定格動畫、一格一格；
   l.boil＝每換一張就輕微亂晃（像手繪線條在抖，像素，以 1920 寬為準），用固定亂數，匯出每次一樣。 */
(function(){
  const hash=n=>{let x=Math.imul(n|0,2654435761)^0x5bd1e995;x=Math.imul(x^(x>>>15),2246822507);x^=x>>>13;return((x>>>0)%10000)/10000;};
  const step=(l,t)=>{const f=+l.pst;return f>0&&f<C.fps?Math.floor((t-l.in)*f+1e-6):null;};
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!(l.pst>0||l.boil>0))return _dl.apply(this,arguments);if(t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    const f=+l.pst>0&&+l.pst<C.fps?+l.pst:C.fps,k=Math.floor((t0-l.in)*f+1e-6),tq=l.pst>0&&l.pst<C.fps?l.in+k/f:t0;
    if(!(l.boil>0))return _dl.call(this,l,tq,ri);const s=C.w/1920*l.boil,dx=(hash(l.id*131+k*7)-.5)*2*s,dy=(hash(l.id*313+k*11+5)-.5)*2*s,dr=(hash(l.id*71+k*3+9)-.5)*.012*Math.min(1,l.boil/4);
    ctx.save();const st=state(l,tq),cx=st.x/100*C.w,cy=st.y/100*C.h;ctx.translate(cx+dx,cy+dy);ctx.rotate(dr);ctx.translate(-cx,-cy);try{return _dl.call(this,l,tq,ri);}finally{ctx.restore();}};
  function setPst(l,a){if(a.fps!==undefined){const f=+a.fps;if(f>0&&f<C.fps)l.pst=Math.max(1,Math.min(C.fps-1,Math.round(f)));else delete l.pst;}if(a.boil!==undefined){const b=+a.boil;if(b>0)l.boil=Math.min(20,b);else delete l.boil;}return{layer:l.id,fps:l.pst||C.fps,boil:l.boil||0};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  window.aePosterize={setPst,step};
  reg('layer.posterize','逐格感：這層每秒只換幾張（像定格動畫），可加手繪抖動','layer, fps（每秒幾張，例如 12、8、6；0 或空白＝跟畫面一樣順）, boil（手繪抖動，像素 0-20，0＝不抖）, all（true＝全部圖層）',a=>{a=a||{};
    const ls=a.all?C.layers.filter(l=>l.type!=='camera'&&l.type!=='audio'):[pick(a)];if(!ls[0])throw new Error('找不到圖層');const r=ls.map(l=>setPst(l,a));draw();return a.all?{layers:r.length,fps:r[0]&&r[0].fps,boil:r[0]&&r[0].boil}:r[0];});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','pstBox');box.append(el('h4','','逐格感（定格動畫、手繪抖動）'));const run=a=>{try{CMDS['layer.posterize'].run({layer:l.id,...a});commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aePst';[['0','跟畫面一樣順'],['12','每秒 12 張（動畫常用）'],['8','每秒 8 張（定格動畫）'],['6','每秒 6 張'],['4','每秒 4 張（很跳）']].forEach(([v,t])=>s.append(new Option(t,v)));
    if(l.pst&&![12,8,6,4].includes(l.pst))s.append(new Option('每秒 '+l.pst+' 張',String(l.pst)));s.value=String(l.pst||0);s.onchange=()=>{run({fps:+s.value});s.blur();};box.append(row('每秒換幾張',s));
    const b=el('select');b.id='aeBoil';[['0','不抖'],['1.5','輕輕抖'],['3','手繪感'],['6','抖很大']].forEach(([v,t])=>b.append(new Option(t,v)));if(l.boil&&![1.5,3,6].includes(l.boil))b.append(new Option(l.boil+' 像素',String(l.boil)));b.value=String(l.boil||0);b.onchange=()=>{run({boil:+b.value});b.blur();};box.append(row('手繪抖動',b));
    const all=el('button','','套到全部圖層');all.id='aePstAll';all.onclick=()=>{try{CMDS['layer.posterize'].run({all:true,fps:l.pst||0,boil:l.boil||0});commit();buildProps();draw();toast('全部圖層都套用了');}catch(e){toast(e.message);}};box.append(all);
    box.append(el('div','hint','位置、大小、旋轉、關鍵影格、表達式都會一格一格跳。影片圖層的畫面本身還是照原本的格數播放。'));P.append(box);};
})();
/* v312 匯出 Lottie（網頁／App 用的動畫 JSON）＋ GIF 動圖。
   Lottie：每個圖層的位置／大小／旋轉／透明度用 state() 每一格取樣（所以進出場動畫、關鍵影格、速度曲線、抖動、表達式、父子、鏡頭都照算），
   再用「照時間的道格拉斯-普克」精簡成線性關鍵影格（`bake()`）。形狀圖層（矩形、圓角、橢圓、多邊形、星形、線）寫成真的向量（填色、外框線、描繪路徑 ts／te），
   文字、圖片圖層變成內嵌 PNG 圖片（文字照最後完整的樣子畫好，`raster()`）。背景＝最下面一個純色圖層（可不要＝透明）。
   做不到的（影片、聲音、預合成、粒子、調整圖層、生成、頻譜、光暈、遮罩、效果、模糊、3D 翻轉、逐字動畫、打字機、漸層填色）照實寫進 notes。 */
(function(){
  const ALL=()=>C.layers;
  const hex=c=>{const m=/^#?([0-9a-f]{6})/i.exec(c||'');if(!m)return[1,1,1,1];const n=parseInt(m[1],16);return[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255,1];};
  const st=v=>({a:0,k:v});
  /* 照時間的 RDP：pts=[[frame,[v...]]] 留下偏差超過 tol 的點 */
  function rdp(pts,tol){if(pts.length<3)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const stack=[[0,pts.length-1]];
    while(stack.length){const[a,b]=stack.pop();let mx=-1,mi=-1;const A=pts[a],B=pts[b];for(let i=a+1;i<b;i++){const f=(pts[i][0]-A[0])/(B[0]-A[0]);let d=0;for(let k=0;k<A[1].length;k++)d=Math.max(d,Math.abs(A[1][k]+(B[1][k]-A[1][k])*f-pts[i][1][k]));if(d>mx){mx=d;mi=i;}}
      if(mx>tol){keep[mi]=1;stack.push([a,mi],[mi,b]);}}return pts.filter((_,i)=>keep[i]);}
  function anim(pts,tol,spatial){const p=rdp(pts,tol);if(p.length===1||p.every(q=>q[1].every((v,k)=>Math.abs(v-p[0][1][k])<1e-6)))return st(p[0][1].length===1?p[0][1][0]:p[0][1]);
    const n=p[0][1].length,lin=v=>Array(n).fill(v);return{a:1,k:p.map((q,i)=>{const o={t:q[0],s:q[1].map(v=>+v.toFixed(3))};if(i<p.length-1){o.o={x:lin(0),y:lin(0)};o.i={x:lin(1),y:lin(1)};if(spatial){o.to=[0,0,0];o.ti=[0,0,0];}}return o;})};}
  /* 取樣：每一格的 state */
  function bake(l,fps,N,dims){const P={p:[],s:[],r:[],o:[],ts:[],te:[]},W=C.w,H=C.h;const f0=Math.max(0,Math.floor(l.in*fps)),f1=Math.min(N,Math.ceil(l.out*fps));
    for(let f=f0;f<=f1;f++){const t=Math.min(l.out-1e-4,Math.max(l.in,f/fps));const s=state(l,t);P.p.push([f,[s.x/100*W,s.y/100*H,0]]);P.s.push([f,[s.sc*100*dims,s.sc*100*dims,100]]);P.r.push([f,[s.rot]]);P.o.push([f,[s.op*100]]);
      if(l.type==='shape'){P.ts.push([f,[val(l,'ts',t)??(l.ts??0)]]);P.te.push([f,[val(l,'te',t)??(l.te??100)]]);}}
    return P;}
  /* 文字畫成圖：暫時把畫面清空只畫這層（放在畫面中間、不轉不縮、不透明），再裁掉透明的邊 */
  function raster(l){const W=C.w,H=C.h,keep={layers:C.layers,t:C.t,bg:C.bg,bg2:C.bg2,sel:C.sel};
    const cl={...l,kf:{},x:50,y:50,scale:100,rot:0,op:100,anIn:'none',anOut:'none',loop:'none',inDur:0,outDur:0,par:null,parRef:null,wg:null,ex:null,ar:null,pst:0,boil:0,mb:false,rn:1,echo:null,dst:null,pin:null,rx:0,ry:0,z:0,ax:0,ay:0,ta:null,masks:null,tp:l.tp,matte:null};
    const T=Math.max(l.in,l.out-.02);let out=null;
    try{C.layers=[cl];C.sel=null;C.bg='rgba(0,0,0,0)';C.bg2='';C.t=T;ctx.clearRect(0,0,W,H);exporting=exporting||{cancel:false,fast:true,lottie:true};draw();
      const d=ctx.getImageData(0,0,W,H).data;let x0=W,y0=H,x1=-1,y1=-1;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>2){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
      if(x1>=0){const c=document.createElement('canvas');c.width=x1-x0+1;c.height=y1-y0+1;c.getContext('2d').drawImage(cv,x0,y0,c.width,c.height,0,0,c.width,c.height);out={c,ax:W/2-x0,ay:H/2-y0};}}
    finally{if(exporting&&exporting.lottie)exporting=null;C.layers=keep.layers;C.t=keep.t;C.bg=keep.bg;C.bg2=keep.bg2;C.sel=keep.sel;draw();}return out;}
  function imgAsset(l){const im=l.img,nw=im.naturalWidth,nh=im.naturalHeight,k=Math.min(1,1600/Math.max(nw,nh)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(nw*k));c.height=Math.max(1,Math.round(nh*k));c.getContext('2d').drawImage(l.mono&&window.monoImg?monoImg(im,l.mono):im,0,0,c.width,c.height);return c;}
  function shapeItems(l,P,fps){const W=C.w,H=C.h,bw=l.w/100*W,bh=l.kind==='line'?0:l.h/100*H,it=[];let start=0;
    if(l.kind==='rect'){const r=Math.min((l.radius||0)/100*W,bw/2,bh/2);it.push({ty:'rc',d:1,nm:'矩形',s:st([bw,bh]),p:st([0,0]),r:st(r)});start=(bh+bw+bh)/(2*(bw+bh))*360;/* 我們從左上角開始畫，Lottie 從右上角 */}
    else if(l.kind==='ellipse'){it.push({ty:'el',d:1,nm:'橢圓',s:st([bw,bh]),p:st([0,0])});start=90;}
    else if(l.kind==='path'&&window.aePenLottie)it.push(window.aePenLottie(l,bw,bh,fps));
    else{let v=[];if(l.kind==='line')v=[[-bw/2,0],[bw/2,0]];else{const n=Math.max(3,Math.min(30,Math.round(l.sides||(l.kind==='star'?5:6)))),star=l.kind==='star',ir=(l.inr??45)/100,m=star?n*2:n;
        for(let i=0;i<m;i++){const a=-Math.PI/2+i*Math.PI*2/m,rr=star&&i%2?ir:1;v.push([Math.cos(a)*bw/2*rr,Math.sin(a)*bh/2*rr]);}}
      it.push({ty:'sh',nm:'路徑',ks:st({c:l.kind!=='line',v,i:v.map(()=>[0,0]),o:v.map(()=>[0,0])})});if(l.prnd>0)it.push({ty:'rd',nm:'圓角',r:st(l.prnd/100*Math.min(bw,bh)*.25)});}
    const tsA=anim(P.ts,.2),teA=anim(P.te,.2);if(!(tsA.a===0&&tsA.k===0&&teA.a===0&&teA.k===100))it.push({ty:'tm',nm:'描繪路徑',s:tsA,e:teA,o:st(start),m:1});
    if(l.sw>0)it.push({ty:'st',nm:'外框線',c:st(hex(l.sc||l.fill)),o:st(100),w:st(l.sw/1000*W),lc:l.cap==='butt'?1:2,lj:2,ml:4});
    if(!l.nofill&&l.kind!=='line')it.push({ty:'fl',nm:'填色',c:st(hex(l.fill)),o:st(100),r:1});
    it.push({ty:'tr',p:st([0,0]),a:st([0,0]),s:st([100,100]),r:st(0),o:st(100),sk:st(0),sa:st(0)});return[{ty:'gr',nm:'形狀',it,np:it.length}];}
  function build(o){o=o||{};const fps=Math.max(1,Math.min(60,+o.fps||C.fps||30)),N=Math.max(1,Math.round(C.dur*fps)),W=C.w,H=C.h,assets=[],layers=[],notes=[],skipped=[];
    const note=m=>{if(!notes.includes(m))notes.push(m);};let ind=1;
    const ks=(P,ax,ay)=>({o:anim(P.o,.5),r:anim(P.r,.1),p:anim(P.p,.35,true),a:st([ax,ay,0]),s:anim(P.s,.25)});
    ALL().slice().reverse().forEach(l=>{if(l.out<=l.in)return;const nm=l.name||l.type;
      const why=l.type==='camera'?'鏡頭':l.nul?'控制圖層（位置已經算進被綁的圖層）':l.aud?'聲音':l.vid?'影片':l.pc?'預合成':l.adj?'調整圖層':l.gen?'生成圖層':l.spec?'聲音頻譜':l.flr?'光暈':l.type==='particles'?'粒子':l.key?'去背':null;
      if(why){skipped.push(nm+'（'+why+'）');return;}
      if(l.masks&&l.masks.length)note('遮罩沒有帶過去');if(l.fx||l.bm)note('效果（投影、光暈、調色、混合模式）沒有帶過去');if((l.kf.rx&&l.kf.rx.length)||(l.kf.ry&&l.kf.ry.length)||l.rx||l.ry)note('3D 翻轉沒有帶過去');
      if(l.rn>1)note('重複排列只帶了第一個');if(l.matte)note('軌道遮罩沒有帶過去');if(l.dst||l.pin||l.echo||l.sweep)note('扭曲、操控點、殘影、光澤掃過沒有帶過去');if(l.gf)note('漸層填色變成單色');
      if(l.type==='text'&&(l.anIn==='type'||l.anIn==='seq'||l.anIn==='ta'||l.anOut==='ta'||l.cnt))note('文字是圖片：打字機、逐字動畫、數字跳動會變成整段一起出現');
      const base={ddd:0,ind:ind++,nm,ip:Math.max(0,Math.floor(l.in*fps)),op:Math.min(N,Math.ceil(l.out*fps)),st:0,bm:0,sr:1};
      if(l.type==='shape'){const P=bake(l,fps,N,1);layers.push({...base,ty:4,ks:ks(P,0,0),shapes:shapeItems(l,P,fps)});return;}
      let a=null,ax=0,ay=0,dims=1;
      if(l.type==='text'){const r=raster(l);if(!r){skipped.push(nm+'（沒有東西）');return;}a=r.c;ax=r.ax;ay=r.ay;note('文字變成圖片（字型不用另外裝，但不能在 Lottie 裡改字）');}
      else if(l.img){a=imgAsset(l);ax=a.width/2;ay=a.height/2;dims=(l.w/100*W)/a.width;}
      else{skipped.push(nm);return;}
      const id='img_'+assets.length;assets.push({id,w:a.width,h:a.height,u:'',p:a.toDataURL('image/png'),e:1});const P=bake(l,fps,N,dims);layers.push({...base,ty:2,refId:id,ks:ks(P,ax,ay)});});
    if(!o.transparent){layers.push({ddd:0,ind:ind++,ty:1,nm:'背景',sc:C.bg&&/^#[0-9a-f]{6}/i.test(C.bg)?C.bg.slice(0,7):'#000000',sw:W,sh:H,ip:0,op:N,st:0,bm:0,sr:1,ks:{o:st(100),r:st(0),p:st([W/2,H/2,0]),a:st([W/2,H/2,0]),s:st([100,100,100])}});if(C.bg2)note('背景漸層變成單色（第一個顏色）');}
    const json={v:'5.7.4',fr:fps,ip:0,op:N,w:W,h:H,nm:o.name||'raby 動畫',ddd:0,assets,layers,meta:{g:'raby AE'}};
    return{json,notes,skipped};}
  async function exportLottie(o){o=o||{};const r=build(o),txt=JSON.stringify(r.json),blob=new Blob([txt],{type:'application/json'}),name=String(o.name||'動畫').replace(/[\\/:*?"<>|]/g,'_').slice(0,40);
    window.__aeLast={blob,name:name+'.json'};if(!o.noDownload)download(blob,name+'-lottie-'+stamp()+'.json');
    const res={layers:r.json.layers.length,assets:r.json.assets.length,frames:r.json.op,fps:r.json.fr,bytes:blob.size,notes:r.notes,skipped:r.skipped};
    if(!o.noDownload)toast('已存成 Lottie（'+Math.round(blob.size/1024)+' KB）。'+(r.skipped.length?'沒帶過去：'+r.skipped.join('、')+'。':'')+(r.notes.length?r.notes.join('；'):''),8000);return res;}
  /* GIF 動圖：每一格畫好縮小，用 shared/gif.js 編碼 */
  async function exportGif(o){o=o||{};if(!window.rabyGif)throw new Error('GIF 編碼器沒有載入');const fps=Math.max(1,Math.min(30,+o.fps||15)),a=Math.max(0,o.from!=null?+o.from:(C.wa?C.wa.a:0)),b=Math.min(C.dur,o.to!=null?+o.to:(C.wa?C.wa.b:C.dur));
    if(!(b>a))throw new Error('範圍不對');if(b-a>30)throw new Error('GIF 最多 30 秒（現在 '+(b-a).toFixed(1)+' 秒），請用工作區域縮短');const long=Math.max(120,Math.min(1080,+o.size||480)),k=Math.min(1,long/Math.max(C.w,C.h)),w=Math.max(2,Math.round(C.w*k)),h=Math.max(2,Math.round(C.h*k));
    const n=Math.max(1,Math.round((b-a)*fps)),g=rabyGif.create(w,h,{fps,loop:o.loop==null?0:+o.loop}),tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;const tc=tmp.getContext('2d');
    if(typeof pause==='function')pause();const sel=C.sel,t0=C.t;C.sel=null;const ex={cancel:false,fast:true,seq:true};exporting=ex;const mask=$('#expMask'),bar=$('#expBar')&&$('#expBar').firstElementChild;if(mask)mask.style.display='grid';
    try{for(let i=0;i<n;i++){if(ex.cancel)throw new Error('cancel');const t=a+i/fps;if(window.__aePrep)await window.__aePrep(t);C.t=t;draw();tc.drawImage(cv,0,0,w,h);g.addFrame(tc.getImageData(0,0,w,h));if(bar)bar.style.width=((i+1)/n*100)+'%';if(i%4===3)await new Promise(r=>setTimeout(r,0));}}
    finally{exporting=null;if(mask)mask.style.display='none';C.t=t0;C.sel=sel;draw();}
    const blob=g.finish(),name=String(o.name||'動畫').replace(/[\\/:*?"<>|]/g,'_').slice(0,40);window.__aeLast={blob,name:name+'.gif'};if(!o.noDownload){download(blob,name+'-'+stamp()+'.gif');toast('已存成 GIF（'+w+'×'+h+'，'+n+' 張，'+Math.round(blob.size/1024)+' KB）。GIF 只有 256 色、沒有聲音');}
    return{frames:n,fps,w,h,bytes:blob.size,from:a,to:b};}
  /* 匯出視窗 */
  const ef=$('#eFmt');ef.append(new Option('GIF 動圖（貼文、訊息用）','gif'));ef.append(new Option('Lottie（網頁／App 動畫 JSON）','lottie'));
  const row=document.createElement('div');row.className='row';row.id='eGifRow';row.innerHTML='<label>GIF</label><select id="eGifSz"><option value="320">寬 320</option><option value="480" selected>480</option><option value="720">720</option><option value="1080">1080</option></select><select id="eGifFps"><option value="10">每秒 10 張</option><option value="15" selected>15</option><option value="24">24</option><option value="30">30</option></select>';
  const row2=document.createElement('div');row2.className='row';row2.id='eLotRow';row2.innerHTML='<label>Lottie</label><label style="flex:1;display:flex;gap:6px;align-items:center"><input type="checkbox" id="eLotBg" checked> 帶背景顏色（不勾＝透明，疊在網頁上）</label>';
  const tip=document.createElement('div');tip.className='row';tip.id='eLotTip';tip.style.cssText='font-size:11px;opacity:.75';tip.textContent='Lottie：形狀是向量，文字和圖片會變成內嵌圖片；影片、聲音、粒子、遮罩、效果不會帶過去（匯出後會列出）。給工程師放進網頁或 App（lottie 播放器）。';
  const bitRow=$('#eBit').closest('.row');bitRow.after(row,row2,tip);
  const vis=()=>{const v=ef.value;row.style.display=v==='gif'?'':'none';row2.style.display=tip.style.display=v==='lottie'?'':'none';if(v==='gif'||v==='lottie')bitRow.style.display='none';};ef.addEventListener('change',vis);vis();
  const _se=startExport;startExport=async function(){const v=ef.value;if(v!=='gif'&&v!=='lottie')return _se.apply(this,arguments);$('#dExp').close();
    try{if(v==='gif')await exportGif({size:+$('#eGifSz').value,fps:+$('#eGifFps').value});else await exportLottie({transparent:!$('#eLotBg').checked});}catch(e){toast(e.message==='cancel'?'已取消匯出':e.message);}};
  $('#eOk').onclick=()=>startExport();
  window.aeLottie={build,exportLottie,exportGif};
  reg('export.lottie','匯出 Lottie 動畫 JSON（網頁、App 用；形狀是向量，文字圖片變內嵌圖）','transparent（不要背景）, fps, name, noDownload',async a=>({nocommit:true,result:await exportLottie(a||{})}));
  reg('export.gif','匯出 GIF 動圖','size（長邊 120-1080，預設 480）, fps（預設 15）, from, to（秒，不給＝工作區域或整段，最多 30 秒）, loop（0＝一直重播）, name, noDownload',async a=>({nocommit:true,result:await exportGif(a||{})}));
})();
/* v318 範本欄位＋用資料一次做很多支（像動態圖像範本的「可編輯欄位」＋資料驅動的批次匯出），做法自己寫：
   圖層 l.tpl=[{n:欄位名稱,k:'text'|'color'|'image'}]（存在圖層上，跟著復原、自動存檔、專案檔）。
   「範本欄位」視窗：列出所有欄位，直接改值（不用找圖層）；貼 CSV（第一列＝欄位名稱，可從試算表複製貼上），一列做一支 MP4，打包 ZIP。
   匯出時每列先套值→快速匯出（rabyFast.encode，跟一般匯出同一條路，所以聲音、工作區域都照用）→ 做完把原本的值換回來（不進步驟記錄）。 */
(function(){
  const KN={text:'文字',color:'顏色',image:'圖片'};
  const all=()=>{const o=[];for(const l of C.layers)for(const f of(l.tpl||[]))o.push({name:f.n,kind:f.k,layer:l.id,lname:l.name,value:getV(l,f.k)});return o;};
  const kindsFor=l=>l.type==='text'?['text','color']:l.type==='shape'&&!l.nul?['color']:l.type==='image'&&!l.vid&&!l.pc&&!l.adj&&!l.gen&&!l.spec?['image']:[];
  function getV(l,k){return k==='text'?l.text:k==='color'?(l.type==='text'?l.color:l.fill):(l.img&&l.img.src&&l.img.src.length<200?l.img.src:'（目前的圖）');}
  const IMGS=new Map();// 檔名（不分大小寫、可省副檔名）→ 網址
  const key=s=>String(s).trim().toLowerCase();
  function imgUrl(v){const s=String(v).trim();const k=key(s);if(IMGS.has(k))return IMGS.get(k);const k2=k.replace(/\.[^.]+$/,'');for(const[n,u]of IMGS)if(n.replace(/\.[^.]+$/,'')===k2)return u;if(/^(https?:|data:|blob:|\/|\.)/.test(s))return s;return null;}
  async function setV(l,k,v){if(v==null)return false;v=String(v);if(v.trim()==='')return false;
    if(k==='text'){l.text=v.replace(/\\n/g,'\n');return true;}
    if(k==='color'){const c=window.rabyColor&&rabyColor.parse?rabyColor.parse(v):(/^#[0-9a-f]{3,6}$/i.test(v)?v:null);if(!c)throw new Error('看不懂的顏色：'+v);if(l.type==='text')l.color=c;else l.fill=c;return true;}
    const u=imgUrl(v);if(!u)throw new Error('找不到圖片「'+v+'」（請在視窗裡選圖片檔，或格子裡寫網址）');const im=new Image();im.crossOrigin='anonymous';await new Promise((res,rej)=>{im.onload=res;im.onerror=()=>rej(new Error('圖片載入失敗：'+v));im.src=u;});l.img=im;return true;}
  function setField(l,k,name,off){if(!l)throw new Error('找不到圖層');if(!kindsFor(l).includes(k))throw new Error('這個圖層不能當「'+(KN[k]||k)+'」欄位');
    const t=(l.tpl||[]).filter(f=>f.k!==k);if(!off){name=String(name||'').trim()||(l.name+(k==='text'?'':'（'+KN[k]+'）'));if(all().some(f=>f.name===name&&!(f.layer===l.id&&f.kind===k)))throw new Error('已經有叫「'+name+'」的欄位');t.push({n:name,k});}
    if(t.length)l.tpl=t;else delete l.tpl;return{layer:l.id,fields:(l.tpl||[]).map(f=>f.n)};}
  function parseCSV(txt){txt=String(txt||'').replace(/^\uFEFF/,'');const first=txt.split(/\r?\n/)[0]||'';const d=first.includes('\t')?'\t':(first.split(';').length>first.split(',').length?';':',');
    const rows=[];let r=[],c='',q=false;for(let i=0;i<txt.length;i++){const ch=txt[i];if(q){if(ch==='"'){if(txt[i+1]==='"'){c+='"';i++;}else q=false;}else c+=ch;continue;}
      if(ch==='"'&&c==='')q=true;else if(ch===d){r.push(c);c='';}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&txt[i+1]==='\n')i++;r.push(c);rows.push(r);r=[];c='';}else c+=ch;}
    if(c!==''||r.length){r.push(c);rows.push(r);}const ok=rows.filter(x=>x.some(v=>v.trim()!==''));if(ok.length<2)throw new Error('資料至少要兩列：第一列欄位名稱，第二列開始是內容');
    return{head:ok[0].map(s=>s.trim()),rows:ok.slice(1)};}
  function check(csv){const{head,rows}=parseCSV(csv),names=all().map(f=>f.name);return{rows:rows.length,matched:head.filter(h=>names.includes(h)),unknown:head.filter(h=>!names.includes(h)&&!/^(檔名|file(name)?)$/i.test(h)),unused:names.filter(n=>!head.includes(n))};}
  async function applyRow(head,row){const F=all();let n=0;for(let i=0;i<head.length;i++){const f=F.find(x=>x.name===head[i]);if(!f)continue;const l=C.layers.find(x=>x.id===f.layer);if(await setV(l,f.kind,row[i]))n++;}return n;}
  const snap=()=>C.layers.filter(l=>l.tpl).map(l=>({l,text:l.text,color:l.color,fill:l.fill,img:l.img}));
  const back=s=>s.forEach(o=>Object.assign(o.l,{text:o.text,color:o.color,fill:o.fill,img:o.img}));
  function pickRows(spec,n){if(!spec)return[...Array(n).keys()];const out=[];String(spec).split(/[,，、\s]+/).filter(Boolean).forEach(p=>{const m=p.match(/^(\d+)(?:-(\d+))?$/);if(!m)return;const a=+m[1],b=m[2]?+m[2]:a;for(let i=a;i<=b;i++)if(i>=1&&i<=n)out.push(i-1);});return[...new Set(out)];}
  async function exportData(o){o=o||{};if(!all().length)throw new Error('還沒有範本欄位：選文字／形狀／圖片圖層，在屬性面板「範本欄位」勾選');if(!window.rabyFast)throw new Error('這個瀏覽器不能快速匯出 MP4');
    const{head,rows}=parseCSV(o.csv),idx=pickRows(o.rows,rows.length);if(!idx.length)throw new Error('沒有要做的列');if(idx.length>100)throw new Error('一次最多 100 支');
    const fps=C.fps||30,bit=+(($('#eBit')||{}).value||8e6),why=(await rabyFast.check(C.w,C.h,fps,bit,false)).why;if(why)throw new Error('快速匯出用不了：'+why);
    const fi=head.findIndex(h=>/^(檔名|file(name)?)$/i.test(h)),base=String(o.name||'動畫').replace(/[\\/:*?"<>|]/g,'_'),used=new Set(),out=[],s0=snap(),sel0=C.sel,t0=C.t;pause();C.sel=null;
    const ex={cancel:false,fast:true};exporting=ex;const mask=$('#expMask');if(mask)mask.style.display='grid';
    try{for(let j=0;j<idx.length;j++){const r=rows[idx[j]];back(s0);await applyRow(head,r);
        let nm=(fi>=0&&r[fi]&&r[fi].trim()?r[fi].trim():base+'-'+String(idx[j]+1).padStart(2,'0')).replace(/[\\/:*?"<>|]/g,'_');let k=2,u=nm;while(used.has(u))u=nm+'-'+k++;used.add(u);
        const blob=await rabyFast.encode({canvas:cv,w:C.w,h:C.h,fps,bitrate:bit,duration:C.dur,audio:null,renderFrame:async(i,t)=>{C.t=t;draw();},cancelled:()=>ex.cancel,onProgress:f=>{const b=$('#expBar');if(b&&b.firstElementChild)b.firstElementChild.style.width=((j+f)/idx.length*100)+'%';if(o.onProgress)o.onProgress(j,idx.length,f);}});
        out.push({name:u+'.mp4',blob});}}
    finally{back(s0);exporting=null;if(mask)mask.style.display='none';C.sel=sel0;C.t=t0;draw();}
    window.__aeData=out;const zip=o.zip!==false&&out.length>1;
    if(!o.noDownload){if(zip&&window.rabyZip)download(await rabyZip(out),base+'-'+out.length+'支.zip');else out.forEach(f=>download(f.blob,f.name));}
    return{done:out.length,files:out.map(f=>({name:f.name,size:f.blob.size})),zip};}
  async function setValues(v){let n=0;for(const[name,val]of Object.entries(v||{})){const f=all().find(x=>x.name===name);if(!f)throw new Error('沒有叫「'+name+'」的欄位');if(await setV(C.layers.find(l=>l.id===f.layer),f.kind,val))n++;}return n;}
  const pick=a=>a&&a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  window.aeTemplate={fields:all,setField,setValues,check,exportData,parseCSV,images:IMGS};
  reg('template.field','把圖層的文字／顏色／圖片設成範本欄位（之後在「範本欄位」視窗直接改，或用資料一次做很多支）','layer, kind（text／color／image）, name（欄位名稱）, off（true＝拿掉）',a=>{a=a||{};const l=pick(a);const k=a.kind||(l&&kindsFor(l)[0]);return setField(l,k,a.name,a.off);});
  reg('template.fields','列出範本欄位和目前的值','',()=>({nocommit:true,result:all()}));
  reg('template.set','改範本欄位的值','values（{欄位名稱:值}，顏色用色碼、圖片用網址或選過的檔名）',async a=>{const n=await setValues(a&&a.values);draw();return{changed:n};});
  reg('template.images','先給圖片（資料裡寫檔名就對得到）','urls（網址陣列）或 map（{檔名:網址}）',a=>{a=a||{};(a.urls||[]).forEach(u=>IMGS.set(key(decodeURIComponent(u.split('/').pop().split('?')[0])),u));Object.entries(a.map||{}).forEach(([n,u])=>IMGS.set(key(n),u));return{nocommit:true,result:{images:IMGS.size}};});
  reg('template.exportData','用資料一次做很多支影片（一列一支 MP4）','csv（第一列＝欄位名稱，「檔名」欄＝輸出檔名）, rows（"1-3, 5"）, name, zip（預設 true）, noDownload',async a=>({nocommit:true,result:await exportData(a||{})}));
  // 屬性面板：這個圖層的哪些東西當欄位
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l)return;const ks=kindsFor(l);if(!ks.length)return;
    const box=el('div','tfBox');box.append(el('h4','','範本欄位（給同事改字、換圖、換色）'));
    ks.forEach(k=>{const f=(l.tpl||[]).find(x=>x.k===k);const cb=el('input');cb.type='checkbox';cb.checked=!!f;cb.id='tf_'+k;const nm=el('input');nm.type='text';nm.value=f?f.n:'';nm.placeholder='欄位名稱';nm.disabled=!f;nm.style.width='9em';
      const go=off=>{try{setField(l,k,nm.value,off);commit();buildProps();}catch(e){toast(e.message);buildProps();}};cb.onchange=()=>go(!cb.checked);nm.onchange=()=>{go(false);nm.blur();};
      const lb=el('label','chk');lb.append(cb,document.createTextNode(' '+KN[k]+'當欄位 '));const r=el('div','row');r.append(lb,nm);box.append(r);});
    const b=el('button','','範本欄位視窗…');b.id='aeTfOpen';b.onclick=dlg;box.append(b);box.append(el('div','hint','勾了以後，在「範本欄位」視窗不用找圖層就能改；也可以貼試算表資料，一列做一支影片。'));P.append(box);};
  function dlg(){const d=el('dialog','tfDlg');d.style.cssText='width:min(560px,94vw)';
    const draw2=()=>{const F=all();d.innerHTML='';d.append(el('h3','','範本欄位'));
      if(!F.length)d.append(el('p','hint','還沒有欄位：選文字、形狀或圖片圖層，在屬性面板「範本欄位」勾選。'));
      F.forEach(f=>{const l=C.layers.find(x=>x.id===f.layer);const r=el('div','row');r.append(el('label','',f.name));let inp;
        if(f.kind==='text'){inp=el('textarea');inp.rows=1;inp.value=l.text||'';inp.style.flex='1';inp.onchange=async()=>{await setV(l,'text',inp.value||' ');commit();draw();};}
        else if(f.kind==='color'){inp=el('input');inp.type='color';inp.value=getV(l,'color')||'#ffffff';inp.onchange=async()=>{await setV(l,'color',inp.value);commit();draw();};}
        else{inp=el('button','','換圖片…');inp.onclick=()=>{const fi=el('input');fi.type='file';fi.accept='image/*';fi.onchange=async()=>{const fl=fi.files[0];if(!fl)return;const u=URL.createObjectURL(fl);IMGS.set(key(fl.name),u);try{await setV(l,'image',u);commit();draw();}catch(e){toast(e.message);}};fi.click();};}
        inp.dataset.f=f.name;r.append(inp);d.append(r);});
      d.append(el('h4','','用資料一次做很多支'));const ta=el('textarea');ta.id='tfCsv';ta.rows=5;ta.style.width='100%';ta.placeholder=(F.map(f=>f.name).concat('檔名')).join(',')+'\n（從試算表複製貼上，第一列寫欄位名稱，一列做一支）';ta.value=localStorage.getItem('raby_ae_tfcsv')||'';d.append(ta);
      const info=el('div','hint');info.id='tfInfo';const upd=()=>{localStorage.setItem('raby_ae_tfcsv',ta.value);if(!ta.value.trim()){info.textContent='';return;}try{const c=check(ta.value);info.textContent=`${c.rows} 列；對到：${c.matched.join('、')||'沒有'}`+(c.unknown.length?`；沒有這些欄位（不會用到）：${c.unknown.join('、')}`:'')+(c.unused.length?`；沒填的欄位照原本：${c.unused.join('、')}`:'');}catch(e){info.textContent=e.message;}};ta.oninput=upd;upd();d.append(info);
      const r2=el('div','row');r2.style.cssText='gap:6px;flex-wrap:wrap';const hd=el('button','','填入標題列');hd.onclick=()=>{ta.value=F.map(f=>f.name).concat('檔名').join(',')+'\n'+F.map(f=>{const v=getV(C.layers.find(x=>x.id===f.layer),f.kind);return f.kind==='image'?'':String(v||'').replace(/\n/g,'\\n');}).concat('第一支').join(',');upd();};
      const im=el('button','','選資料裡用到的圖片…');im.onclick=()=>{const fi=el('input');fi.type='file';fi.accept='image/*';fi.multiple=true;fi.onchange=()=>{[...fi.files].forEach(f=>IMGS.set(key(f.name),URL.createObjectURL(f)));toast('已加入 '+fi.files.length+' 張圖片');};fi.click();};
      const pv=el('button','','套第 1 列看看');pv.onclick=async()=>{try{const{head,rows}=parseCSV(ta.value);await applyRow(head,rows[0]);commit();draw();toast('已套用第 1 列（可以 Ctrl+Z）');}catch(e){toast(e.message);}};
      const go=el('button','pri','全部做成影片');go.id='tfGo';go.onclick=async()=>{go.disabled=true;try{const r=await exportData({csv:ta.value,onProgress:(j,n)=>{go.textContent=`做第 ${j+1}/${n} 支…`;}});toast(`做好 ${r.done} 支影片`+(r.zip?'，已打包 ZIP':''));d.close();}catch(e){toast(e.message);}go.disabled=false;go.textContent='全部做成影片';};
      const cl=el('button','','關閉');cl.onclick=()=>d.close();r2.append(hd,im,pv,go,cl);d.append(r2);};
    draw2();document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();}
  window.aeTemplate.open=dlg;
  const tb=el('button','','範本欄位');tb.id='bTf';tb.title='可以改的文字、顏色、圖片，和用資料一次做很多支影片';tb.onclick=dlg;const bx=$('#bExport');if(bx)bx.before(tb);
})();
/* v324 拼貼、鏡射、萬花筒（像動畫軟體「風格化」裡的動態拼貼、鏡像、萬花筒，做法自己寫）：l.sty={k:'tile'|'mirror'|'kaleido',...}（換新物件）。
   drawLayer 最外層包一層：畫面先存起來→清空→照常畫這層（遮罩、效果、3D、父子都照用）→ 把這層畫好的樣子複製到 S → 清空後照種類重畫 → 原本畫面墊回下面。
   tile：以圖層外框（沒旋轉的寬高）當一格，鋪滿整個畫面，tw／th＝每格大小 %、mir＝相鄰格左右上下翻（接縫看不出來）、sx／sy＝每秒往右／往下移幾格。
   mirror：以圖層中心、ang 角度的線為鏡子，保留一邊再翻到另一邊。
   kaleido：從圖層中心切 n 片扇形，第一片的內容轉著、翻著鋪滿一圈，rot＝起始角度、sp＝每秒轉幾度（取樣的那片在轉，所以花樣會一直變）、r＝範圍（畫面短邊的 %，0＝整個畫面）。
   都用「圖層開始後的秒數」算，匯出每次一樣。 */
(function(){
  const keep=document.createElement('canvas'),S=document.createElement('canvas'),T=document.createElement('canvas');
  const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const KINDS={tile:'拼貼（鋪滿畫面）',mirror:'鏡射（左右對稱）',kaleido:'萬花筒'};
  const PRE={tile:['鋪滿畫面',{k:'tile',tw:50,th:50,mir:false,sx:0,sy:0}],tileMir:['鋪滿＋翻轉接縫',{k:'tile',tw:50,th:50,mir:true,sx:0,sy:0}],scroll:['一直往右捲',{k:'tile',tw:40,th:40,mir:false,sx:.5,sy:0}],
    rain:['一直往下掉',{k:'tile',tw:30,th:30,mir:false,sx:0,sy:.6}],mirH:['左右對稱',{k:'mirror',ang:90,side:'l'}],mirV:['上下對稱',{k:'mirror',ang:0,side:'t'}],
    k6:['萬花筒 6 片',{k:'kaleido',n:6,rot:0,sp:0,r:0}],k8:['萬花筒 8 片轉動',{k:'kaleido',n:8,rot:0,sp:30,r:0}],k12:['萬花筒 12 片花',{k:'kaleido',n:12,rot:0,sp:15,r:45}]};
  const deg=Math.PI/180;
  function render(l,t){const D=l.sty,bb=l._bb;if(!bb||!(bb.w>2)||!(bb.h>2))return false;const W=cv.width,H=cv.height,s=Math.max(0,t-l.in),cx=bb.x,cy=bb.y;
    fit(S);const sx=S.getContext('2d');sx.setTransform(1,0,0,1,0,0);sx.globalCompositeOperation='copy';sx.drawImage(cv,0,0);sx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='source-over';
    if(D.k==='tile'){const tw=Math.max(4,bb.w*(D.tw??50)/100),th=Math.max(4,bb.h*(D.th??50)/100),sw=Math.ceil(tw),sh=Math.ceil(th);
      if(T.width!==sw||T.height!==sh){T.width=sw;T.height=sh;}const tx=T.getContext('2d');tx.setTransform(1,0,0,1,0,0);tx.clearRect(0,0,sw,sh);tx.imageSmoothingQuality='high';
      tx.drawImage(S,cx-bb.w/2,cy-bb.h/2,bb.w,bb.h,0,0,tw,th);
      const ox=cx-tw/2+s*(D.sx||0)*tw,oy=cy-th/2+s*(D.sy||0)*th,i0=Math.floor(-ox/tw)-1,i1=Math.ceil((W-ox)/tw)+1,j0=Math.floor(-oy/th)-1,j1=Math.ceil((H-oy)/th)+1;
      if((i1-i0)*(j1-j0)>40000){ctx.restore();return false;}
      for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){const x=ox+i*tw,y=oy+j*th,fx=D.mir&&(i&1),fy=D.mir&&(j&1);
        if(!fx&&!fy)ctx.drawImage(T,0,0,sw,sh,x,y,tw+.5,th+.5);else{ctx.save();ctx.translate(x+(fx?tw:0),y+(fy?th:0));ctx.scale(fx?-1:1,fy?-1:1);ctx.drawImage(T,0,0,sw,sh,0,0,tw+.5,th+.5);ctx.restore();}}}
    else if(D.k==='mirror'){const a=(D.ang??90)*deg,R=Math.hypot(W,H)*2,nx=Math.cos(a),ny=Math.sin(a);/* 鏡子方向 (cos a, sin a)；保留的一邊＝法線 (−sin a, cos a) 的哪一邊 */
      const keepNeg=D.side==='l'||D.side==='t';const half=(sgn)=>{ctx.beginPath();const px=-ny*sgn,py=nx*sgn;ctx.moveTo(cx-nx*R,cy-ny*R);ctx.lineTo(cx+nx*R,cy+ny*R);ctx.lineTo(cx+nx*R+px*R,cy+ny*R+py*R);ctx.lineTo(cx-nx*R+px*R,cy-ny*R+py*R);ctx.closePath();};
      /* 法線 (−ny, nx)：ang 90 時鏡子是直的，法線 (−1,0)＝左邊 */
      const sg=keepNeg?1:-1;ctx.save();half(sg);ctx.clip();ctx.drawImage(S,0,0);ctx.restore();
      ctx.save();half(-sg);ctx.clip();ctx.translate(cx,cy);ctx.rotate(a);ctx.scale(1,-1);ctx.rotate(-a);ctx.translate(-cx,-cy);ctx.drawImage(S,0,0);ctx.restore();}
    else{const n=Math.max(2,Math.min(36,Math.round(D.n||6))),th=2*Math.PI/n,R=(D.r>0?Math.min(W,H)*D.r/100:Math.hypot(W,H)),base=(D.rot||0)*deg,spin=(D.sp||0)*deg*s;
      for(let k=0;k<n;k++){ctx.save();ctx.translate(cx,cy);const odd=k&1;ctx.rotate(base+(odd?(k+1)*th:k*th));if(odd)ctx.scale(1,-1);
        ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,R,-.002,th+.002);ctx.closePath();ctx.clip();ctx.rotate(-spin);ctx.drawImage(S,-cx,-cy);ctx.restore();}}
    ctx.restore();return true;}
  const on=l=>l&&l.sty&&KINDS[l.sty.k]&&l.type!=='camera'&&l.type!=='audio'&&!l.nul;
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    try{render(l,t0);}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const num=(v,a,b)=>Math.max(a,Math.min(b,+v));
  function setSty(l,a){if(!l||l.type==='camera'||l.type==='audio'||l.nul)throw new Error('這種圖層不能用拼貼、鏡射、萬花筒');if(a.off||a.preset==='none'||a.kind==='none'){delete l.sty;return{off:true};}
    let d={...(l.sty||{k:'tile',tw:50,th:50})};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));d={...p[1],p:a.preset};}
    if(a.kind){if(!KINDS[a.kind])throw new Error('kind 要是 '+Object.keys(KINDS).join('、'));if(a.kind!==d.k)d={k:a.kind,...(a.kind==='tile'?{tw:50,th:50}:a.kind==='mirror'?{ang:90,side:'l'}:{n:6})};}
    if(a.tileW!=null)d.tw=num(a.tileW,5,400);if(a.tileH!=null)d.th=num(a.tileH,5,400);if(a.mirrorEdges!=null)d.mir=!!a.mirrorEdges;if(a.speedX!=null)d.sx=num(a.speedX,-10,10);if(a.speedY!=null)d.sy=num(a.speedY,-10,10);
    if(a.angle!=null)d.ang=num(a.angle,-360,360);if(a.keep)d.side=({left:'l',right:'r',top:'t',bottom:'b',l:'l',r:'r',t:'t',b:'b'})[a.keep]||'l';
    if(a.segments!=null)d.n=num(Math.round(a.segments),2,36);if(a.rotation!=null)d.rot=num(a.rotation,-360,360);if(a.spin!=null)d.sp=num(a.spin,-720,720);if(a.radius!=null)d.r=num(a.radius,0,200);
    if(!a.preset&&Object.keys(a).some(k=>!['layer','preset'].includes(k)))delete d.p;l.sty=d;return{...d};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.stylize','拼貼、鏡射、萬花筒：把這層鋪滿畫面、做對稱、做萬花筒花樣（會自己動）','layer, preset（'+Object.keys(PRE).join('／')+'／none）, kind（tile／mirror／kaleido）, tileW, tileH（每格是圖層的 %）, mirrorEdges, speedX, speedY（每秒移幾格）, angle（鏡子角度，90＝直的）, keep（left／right／top／bottom 保留哪邊）, segments（萬花筒片數）, rotation, spin（每秒轉幾度）, radius（範圍：畫面短邊 %，0＝整個畫面）, off',
    a=>{a=a||{};const l=pick(a);if(!l)throw new Error('先選一個圖層');const r=setSty(l,a);commit();if(typeof buildProps==='function')buildProps();draw();return r;});
  window.aeStylize={PRE,KINDS,setSty,render};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','styBox');box.append(el('h4','','拼貼、鏡射、萬花筒'));const run=a=>{try{setSty(l,a);commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeSty';s.append(new Option('不要','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.sty&&!l.sty.p)s.append(new Option('自訂','custom'));
    s.value=l.sty?(l.sty.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.sty){const D=l.sty;const ks=el('select');Object.entries(KINDS).forEach(([k,v])=>ks.append(new Option(v,k)));ks.value=D.k;ks.onchange=()=>{run({kind:ks.value});ks.blur();};box.append(row('種類',ks));
      const R=(t,k,mn,mx,st)=>box.append(row(t,uiRange(()=>(l.sty||{})[k]??0,v=>{if(l.sty){l.sty={...l.sty,[k]:v};delete l.sty.p;draw();}},mn,mx,st)));
      if(D.k==='tile'){R('每格寬 %','tw',5,200,1);R('每格高 %','th',5,200,1);const cb=el('input');cb.type='checkbox';cb.id='aeStyMir';cb.checked=!!D.mir;cb.onchange=()=>run({mirrorEdges:cb.checked});box.append(row('翻轉接縫',cb));R('往右捲（格／秒）','sx',-3,3,.05);R('往下捲（格／秒）','sy',-3,3,.05);}
      else if(D.k==='mirror'){R('鏡子角度','ang',-180,180,1);const sd=el('select');[['l','保留左邊（或上面）'],['r','保留右邊（或下面）']].forEach(([v,t])=>sd.append(new Option(t,v)));sd.value=D.side==='r'||D.side==='b'?'r':'l';sd.onchange=()=>{run({keep:sd.value});sd.blur();};box.append(row('保留',sd));}
      else{R('片數','n',2,36,1);R('起始角度','rot',-180,180,1);R('每秒轉幾度','sp',-180,180,1);R('範圍（0＝整個畫面）','r',0,100,1);}
      box.append(el('div','hint','用時間算的，匯出每次一樣。拼貼以圖層外框（不含旋轉）當一格；鏡射、萬花筒以圖層中心為中心，移動圖層就會換花樣。按數值旁的碼表能做動畫。'));}
    const at=P.querySelector('.dstBox')||P.querySelector('.keyBox')||P.querySelector('.esBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
})();
/* v330 亂碼解碼＋文字內容關鍵影格（動態設計常用的「字一個個從亂碼解出來」和「同一個文字圖層在不同時間換字」，做法自己寫）：
   `l.scr={set auto/latin/num/sym/bin/cjk,st（圖層開始後幾秒開始解）,d（解完要幾秒）,o lr/rl/mid/rand,sp（亂碼每秒換幾次）,out（最後反過來變回亂碼）,hide（還沒輪到的字不顯示＝打字機式）}`；
   `l.stk=[{t（合成秒）,text}]`＝到那個時間換成那段字（跳著換，不是漸變）。都在 drawLayer 外層暫時換 l.text，所以字型、描邊、漸層、逐字動畫、遮罩、效果照用。
   亂碼用固定亂數（圖層 id、第幾個字、第幾次換），匯出每次一樣。 */
(function(){
  const SETS={auto:['一般（英文數字＋中文）','ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'],latin:['英文大寫','ABCDEFGHIJKLMNOPQRSTUVWXYZ'],num:['數字','0123456789'],sym:['符號','#%&*+=?@$<>/\\|{}[]~^'],bin:['01（駭客感）','01'],cjk:['中文','的一是不了人我在有他這中大來上個國到說們為子和你地出道也時年得就那要下以生會自著去之過家學對可她裡後小麼心多天而能好都然沒日於起還發成事只作當想看文無開手十用主行方又如前所本見經頭面公同三已老從動兩長知民樣現分將外但身些與高意進把法此實回二理美點月明其種聲全工己話兒者向情部正名定女問力機給等幾很業最間新什打便位因重被走電四第門相次東政海口使教西再平真聽世氣信北少關并內加化由卻代軍產入先山五太水萬市眼體別處總才場師書比住員九笑性通目華報立馬命張活難神數件安表原車白應路期叫死常提感金何更反合放做系計或司利受光王果親界及今京務制解各任至清物台象記邊共風戰干接它許八特覺望直服毛林題建南影臉']};
  const ORD=[['lr','從左到右'],['rl','從右到左'],['mid','從中間往外'],['rand','隨機']];
  const h32=(a,b,c)=>{let x=Math.imul(a^0x9e3779b9,0x85ebca6b)^Math.imul(b+0x632be5ab,0xc2b2ae35)^Math.imul(c+7,0x27d4eb2f);x^=x>>>15;x=Math.imul(x,0x2c1b3c6d);x^=x>>>12;return (x>>>0)/4294967296;};
  const CJK=/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/;
  function srcText(l,t){const a=l.stk;if(!a||!a.length)return l.text;let s=l.text;for(const k of a){if(t>=k.t-1e-6)s=k.text;else break;}return s;}
  function scramble(l,s,t){const c=l.scr,ch=[...String(s)],idx=ch.map((x,i)=>i).filter(i=>!/\s/.test(ch[i]));const n=idx.length;if(!n)return s;
    const st=l.in+(+c.st||0),d=Math.max(.05,+c.d||1.2),sp=clamp(+c.sp||15,1,60),fr=Math.floor(t*sp),id=l.id|0;
    const rank=new Map();const ord=c.o||'lr';let list=idx.slice();if(ord==='rl')list.reverse();else if(ord==='mid'){const m=(n-1)/2;list.sort((a,b)=>Math.abs(idx.indexOf(a)-m)-Math.abs(idx.indexOf(b)-m));}else if(ord==='rand')list.sort((a,b)=>h32(id,a,999)-h32(id,b,999));
    list.forEach((i,k)=>rank.set(i,n>1?k/(n-1):0));
    const outSt=c.out?l.out-d-.05:Infinity;
    return ch.map((x,i)=>{if(!rank.has(i))return x;const r=rank.get(i);let done=t>=st+r*d*.85+d*.15*(r);/* 解開的時間 */
      if(c.out&&t>=outSt){const r2=1-r;if(t>=outSt+r2*d)done=false;}
      if(done)return x;if(c.hide&&t<st+r*d)return CJK.test(x)?'\u3000':' ';
      const set=(c.set||'auto')==='auto'?(CJK.test(x)?SETS.cjk[1]:SETS.auto[1]):SETS[c.set]?SETS[c.set][1]:SETS.auto[1];
      const q=[...set];let y=q[Math.floor(h32(id,i,fr)*q.length)];if(c.set!=='cjk'&&CJK.test(x)&&!/cjk|auto/.test(c.set||'auto'))y=y+'';return y;}).join('');}
  const _dl=drawLayer;drawLayer=function(l,t0){if(!l||l.type!=='text'||(!l.scr&&!(l.stk&&l.stk.length)))return _dl.apply(this,arguments);
    const old=l.text;let s=srcText(l,t0);if(l.scr)s=scramble(l,s,t0);l.text=s;try{return _dl.apply(this,arguments);}finally{l.text=old;}};
  function setScr(l,a){if(l.type!=='text')throw new Error('亂碼解碼只能用在文字圖層');if(a.off){delete l.scr;return null;}
    const c={set:'auto',st:0,d:1.2,o:'lr',sp:15,...(l.scr||{})};if(a.set!=null){if(!SETS[a.set])throw new Error('set 只能是 '+Object.keys(SETS).join('、'));c.set=a.set;}
    if(a.order!=null){if(!ORD.some(x=>x[0]===a.order))throw new Error('order 只能是 lr、rl、mid、rand');c.o=a.order;}
    if(a.start!=null)c.st=clamp(+a.start||0,0,600);if(a.dur!=null)c.d=clamp(+a.dur||1.2,.05,60);if(a.speed!=null)c.sp=clamp(+a.speed||15,1,60);if(a.out!=null)c.out=!!a.out;if(a.hide!=null)c.hide=!!a.hide;l.scr=c;return c;}
  function srcKey(l,a){if(l.type!=='text')throw new Error('文字內容關鍵影格只能用在文字圖層');const act=a.action||'add';let arr=(l.stk||[]).slice();
    if(act==='list')return arr;if(act==='clear'){delete l.stk;return [];}
    const t=a.t!=null?clamp(+a.t,0,C.dur):C.t;
    if(act==='remove'){const i=a.index!=null?(+a.index)-1:arr.findIndex(k=>Math.abs(k.t-t)<.5/C.fps);if(i<0||!arr[i])throw new Error('這個時間沒有換字點');arr.splice(i,1);}
    else{if(a.text==null)throw new Error('要給 text（換成什麼字）');const tx=String(a.text).slice(0,500);const i=arr.findIndex(k=>Math.abs(k.t-t)<.5/C.fps);if(i>=0)arr[i]={t:arr[i].t,text:tx};else arr.push({t:Math.round(t*C.fps)/C.fps,text:tx});arr.sort((x,y)=>x.t-y.t);}
    if(arr.length)l.stk=arr;else delete l.stk;return arr;}
  reg('text.scramble','亂碼解碼：字從亂碼一個個解出來','layer, set（'+Object.keys(SETS).join('、')+'）, start（圖層開始後幾秒）, dur（解完幾秒）, order（lr、rl、mid、rand）, speed（亂碼每秒換幾次）, out（結尾變回亂碼）, hide（還沒輪到的字先不顯示）, off',a=>{const l=cmdLayer(a);const r=setScr(l,a);commit();buildProps&&buildProps();return{nocommit:true,result:r};});
  reg('text.sourceKey','文字內容關鍵影格：到某個時間換成另一段字','layer, action（add、remove、clear、list）, t（秒，不給＝播放頭）, text, index（remove 用，從 1）',a=>{const l=cmdLayer(a);const r=srcKey(l,a);if((a.action||'add')==='list')return{nocommit:true,result:r};commit();buildProps&&buildProps();return{nocommit:true,result:r};});
  window.aeScramble={scramble,srcText,SETS};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const PP=$('#props');if(!PP||!l||l.type!=='text')return;
    const box=el('div','scrBox');box.append(el('h4','','亂碼解碼、換字'));const run=(f,a)=>{try{f(l,a);commit();buildProps();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeScr';s.append(new Option('不要',''));Object.entries(SETS).forEach(([k,v])=>s.append(new Option(v[0],k)));s.value=l.scr?l.scr.set:'';s.onchange=()=>{s.blur();run(setScr,s.value?{set:s.value}:{off:true});};box.append(row('亂碼解碼',s));
    if(l.scr){const c=l.scr,o=el('select');ORD.forEach(([v,t])=>o.append(new Option(t,v)));o.value=c.o||'lr';o.onchange=()=>{o.blur();run(setScr,{order:o.value});};
      const num=(v,f,w)=>{const i=el('input');i.type='number';i.step='.1';i.value=v;i.style.width=(w||54)+'px';i.onchange=()=>{i.blur();f(+i.value);};return i;};
      box.append(row('順序',o),row('開始',num(c.st||0,v=>run(setScr,{start:v})),el('span','hint','秒後，解'),num(c.d,v=>run(setScr,{dur:v})),el('span','hint','秒')));
      const ck=(txt,k)=>{const w=el('label');w.style.cssText='display:flex;gap:4px;align-items:center;width:auto';const i=el('input');i.type='checkbox';i.checked=!!c[k];i.onchange=()=>run(setScr,{[k]:i.checked});w.append(i,document.createTextNode(txt));return w;};
      box.append(row('',ck('結尾變回亂碼','out'),ck('還沒輪到的先不顯示','hide')));}
    const lst=el('div');lst.style.cssText='font-size:12px;margin:4px 0';(l.stk||[]).forEach((k,i)=>{const r=el('div');r.style.cssText='display:flex;gap:6px;align-items:center';const tt=el('span','hint',k.t.toFixed(2)+' 秒');const tx=el('span','',k.text.replace(/\n/g,' ⏎ ').slice(0,24));tx.style.flex='1';
      const go=el('button','','跳');go.onclick=()=>{C.t=k.t;draw();};const x=el('button','','✕');x.onclick=()=>run(srcKey,{action:'remove',index:i+1});r.append(tt,tx,go,x);lst.append(r);});
    const add=el('button','','◆ 在播放頭換成別的字…');add.id='aeSrcKey';add.onclick=async()=>{const v=await rabyAsk('從現在（'+C.t.toFixed(2)+' 秒）開始換成：',srcText(l,C.t),{multi:true});if(v==null)return;run(srcKey,{text:v});};
    const tip=el('div','hint','換字是到那個時間直接換（不是慢慢變），原本的字＝最一開始的樣子。');tip.style.fontSize='11px';
    box.append(el('div','hint','文字內容變化'),lst,add,tip);
    const at=PP.querySelector('.cntBox')||PP.querySelector('.gfBox');if(at)at.parentNode.insertBefore(box,at);else PP.append(box);};
})();
/* v336 形狀路徑變形（像動畫軟體形狀圖層的「擺動路徑、鋸齒、粗糙、扭轉」，做法自己寫）：
   形狀圖層 `l.pfx={k wiggle/zigzag/rough/twist,amt（像素，以 1920 寬為準；扭轉＝度）,size（細節：每幾像素一段，以 1920 為準）,sp（每秒變化幾次，0＝不動）,sm 鋸齒平滑,ph 擺動起點}`（換新物件）。
   shapeDraw 最外層包一層：形狀（矩形含圓角、橢圓、多邊形、星形、線）先取樣成折線（`outline()`），加密到每段 ≤ size/3，照種類搬點，再照原本的方式填色、畫外框線（描繪路徑 ts／te 照用，shapePerim 也換成折線長度）。
   擺動＝沿法線位移二維值雜訊（路徑位置×時間，兩層），粗糙＝每個 size 一個點隨機位移（每 1/sp 秒換一組，固定亂數），鋸齒＝每 size 一個尖、左右交錯（sp＝往前跑），扭轉＝離中心越近轉越多。用圖層開始後的秒數算，匯出每次一樣。 */
(function(){
  const PF={wiggle:'擺動（波浪抖動）',zigzag:'鋸齒',rough:'粗糙（手繪抖）',twist:'扭轉'};
  const PRE={jelly:{k:'wiggle',amt:18,size:90,sp:1.5},boil:{k:'rough',amt:6,size:40,sp:8},saw:{k:'zigzag',amt:14,size:40,sp:0,sm:false},wave:{k:'zigzag',amt:16,size:70,sp:1,sm:true},spiral:{k:'twist',amt:120,size:30,sp:0},blob:{k:'wiggle',amt:40,size:220,sp:.6}};
  const PN={jelly:'果凍晃動',boil:'手繪抖動',saw:'鋸齒邊',wave:'波浪邊（會跑）',spiral:'扭轉',blob:'變形蟲'};
  const h=(a,b,s)=>{let x=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(s|0,2147483647);x=Math.imul(x^(x>>>13),1274126177);return((x^(x>>>16))>>>0)/4294967296;};
  const sm=x=>x*x*(3-2*x);
  const n2=(x,y,s)=>{const xi=Math.floor(x),yi=Math.floor(y),fx=sm(x-xi),fy=sm(y-yi),a=h(xi,yi,s),b=h(xi+1,yi,s),c=h(xi,yi+1,s),d=h(xi+1,yi+1,s);return(a+(b-a)*fx+(c-a)*fy+(a-b-c+d)*fx*fy)*2-1;};
  const sid=l=>{let s=0;for(const ch of String(l.id))s=Math.imul(s,31)+ch.charCodeAt(0)|0;return s;};
  function outline(l,bw,bh,t,W){const open=l.kind==='line',P=[];
    if(open){P.push([-bw/2,0],[bw/2,0]);return{P,open};}
    if(l.kind==='ellipse'){const n=96;for(let i=0;i<n;i++){const a=i/n*Math.PI*2;P.push([Math.cos(a)*bw/2,Math.sin(a)*bh/2]);}return{P,open};}
    if(l.kind==='poly'||l.kind==='star'){const n=clamp(Math.round(l.sides||(l.kind==='star'?5:6)),3,30),star=l.kind==='star',ir=clamp(val(l,'inr',t)??(l.inr??45),2,100)/100,m=star?n*2:n;
      for(let i=0;i<m;i++){const a=-Math.PI/2+i*Math.PI*2/m,r=star&&i%2?ir:1;P.push([Math.cos(a)*bw/2*r,Math.sin(a)*bh/2*r]);}return{P,open};}
    const r=Math.min((l.radius||0)/100*W,bw/2,bh/2),x0=-bw/2,y0=-bh/2,x1=bw/2,y1=bh/2,arc=(cx,cy,a0)=>{for(let i=0;i<=8;i++){const a=a0+i/8*Math.PI/2;P.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}};
    if(r<.5){P.push([x0,y0],[x1,y0],[x1,y1],[x0,y1]);return{P,open};}
    arc(x1-r,y0+r,-Math.PI/2);arc(x1-r,y1-r,0);arc(x0+r,y1-r,Math.PI/2);arc(x0+r,y0+r,Math.PI);return{P,open};}
  function dens(P,open,step){const out=[],n=P.length,m=open?n-1:n;for(let i=0;i<m;i++){const a=P[i],b=P[(i+1)%n],L=Math.hypot(b[0]-a[0],b[1]-a[1]),k=Math.max(1,Math.ceil(L/step));for(let j=0;j<k;j++)out.push([a[0]+(b[0]-a[0])*j/k,a[1]+(b[1]-a[1])*j/k]);}if(open)out.push(P[n-1]);return out;}
  const plen=(P,open)=>{let s=0;const n=P.length,m=open?n-1:n;for(let i=0;i<m;i++){const a=P[i],b=P[(i+1)%n];s+=Math.hypot(b[0]-a[0],b[1]-a[1]);}return s;};
  function modify(l,bw,bh,t,W){const o=l.pfx,{P,open}=outline(l,bw,bh,t,W),k=W/1920,size=Math.max(4,(o.size||40)*k),amt=(o.amt||0)*k,lt=Math.max(0,t-(l.in||0)),sp=o.sp||0,s0=sid(l);
    if(o.k==='twist'){const D=dens(P,open,Math.max(3,size/3)),R=Math.max(1,...D.map(p=>Math.hypot(p[0],p[1]))),A=(o.amt||0)*Math.PI/180*(sp?Math.cos(lt*sp*Math.PI):1);return{P:D.map(([x,y])=>{const r=Math.hypot(x,y),a=A*(1-r/R)**2,c=Math.cos(a),s=Math.sin(a);return[x*c-y*s,x*s+y*c];}),open};}
    if(o.k==='zigzag'){const L=plen(P,open),n=Math.max(2,Math.round(L/size)),step=L/n,ph=(lt*sp)%2,D=dens(P,open,step/8),cum=[0];for(let i=1;i<D.length;i++)cum.push(cum[i-1]+Math.hypot(D[i][0]-D[i-1][0],D[i][1]-D[i-1][1]));
      const out=D.map((p,i)=>{const q=D[(i+1)%D.length],pp=D[(i-1+D.length)%D.length],nx=-(q[1]-pp[1]),ny=q[0]-pp[0],nl=Math.hypot(nx,ny)||1,u=cum[i]/step+ph;let w;if(o.sm!==false&&o.sm){w=Math.sin(u*Math.PI);}else{const f=u-Math.floor(u),tri=Math.floor(u)%2?1-f:f;w=tri*2-1;}if(open&&(i===0||i===D.length-1))w=0;return[p[0]+nx/nl*w*amt,p[1]+ny/nl*w*amt];});return{P:out,open};}
    const D=dens(P,open,Math.max(3,size/(o.k==='rough'?1:3))),L=plen(P,open);let cum=0;const out=[];
    for(let i=0;i<D.length;i++){if(i)cum+=Math.hypot(D[i][0]-D[i-1][0],D[i][1]-D[i-1][1]);const p=D[i],q=D[(i+1)%D.length],pp=D[(i-1+D.length)%D.length],nx=-(q[1]-pp[1]),ny=q[0]-pp[0],nl=Math.hypot(nx,ny)||1;let w;
      if(o.k==='rough'){const fr=sp?Math.floor(lt*sp):0;w=(h(i,fr,s0)*2-1);if(open&&(i===0||i===D.length-1))w=0;out.push([p[0]+nx/nl*w*amt,p[1]+ny/nl*w*amt]);continue;}
      const u=cum/size+(o.ph||0);/* 封閉的路徑頭尾接起來：用圓周座標取雜訊 */let x=u,y=lt*sp*.8;if(!open){const per=Math.max(1,Math.round(L/size)),a=cum/L*Math.PI*2,rr=per/(2*Math.PI);x=Math.cos(a)*rr+50;y+=Math.sin(a)*rr;}
      w=n2(x,y,s0)*.75+n2(x*2.1+13,y*2.1,s0+3)*.25;out.push([p[0]+nx/nl*w*amt,p[1]+ny/nl*w*amt]);}
    return{P:out,open};}
  const on=l=>l&&l.type==='shape'&&l.pfx&&l.pfx.k&&!l.nul&&(l.pfx.amt||0)!==0;
  const _sp=shapePerim;shapePerim=function(l,bw,bh,r){if(on(l)){const W=C.w,m=modify(l,bw,bh,C.t,W);return plen(m.P,m.open);}return _sp.apply(this,arguments);};
  const _sd=shapeDraw;shapeDraw=function(l,bw,bh,t,W){if(!on(l))return _sd.apply(this,arguments);const {P,open}=modify(l,bw,bh,t,W);
    ctx.beginPath();P.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(!open)ctx.closePath();if(!l.nofill&&!open){ctx.fillStyle=l.fill;ctx.fill();}
    const sw=open?Math.max((l.sw||0)/1000*W,W/150):(l.sw||0)/1000*W;if(sw>0){const ts=clamp(val(l,'ts',t)||0,0,100),te0=val(l,'te',t),te=clamp(te0==null?100:te0,0,100);if(te-ts<=.05)return;
      ctx.save();ctx.strokeStyle=l.sc||l.fill||'#fff';ctx.lineWidth=sw;ctx.lineCap=l.cap||'round';ctx.lineJoin='round';if(ts>0||te<100){const L=plen(P,open)+.01,o=L*(te-ts)/100;ctx.setLineDash([o,L*2]);ctx.lineDashOffset=-L*ts/100;}ctx.stroke();ctx.restore();}};
  function setPfx(l,a){if(!l||l.type!=='shape'||l.nul)throw new Error('路徑變形只能用在形狀圖層');if(a.off||a.kind==='none'||a.preset==='none'){delete l.pfx;return null;}
    let base=l.pfx?{...l.pfx}:{k:'wiggle',amt:18,size:90,sp:1.5};if(a.preset){const pk=PRE[a.preset]?a.preset:Object.keys(PN).find(k=>PN[k]===a.preset);if(!pk)throw new Error('沒有這個現成效果：'+a.preset+'（可用 '+Object.keys(PRE).join('、')+'）');base={...PRE[pk],p:pk};}
    if(a.kind){if(!PF[a.kind])throw new Error('種類要是 wiggle、zigzag、rough、twist 其中一個');base.k=a.kind;delete base.p;}
    const n=(v,lo,hi)=>clamp(+v,lo,hi);if(a.amount!=null){base.amt=base.k==='twist'?n(a.amount,-720,720):n(a.amount,-300,300);delete base.p;}if(a.size!=null){base.size=n(a.size,4,600);delete base.p;}if(a.speed!=null){base.sp=n(a.speed,0,30);delete base.p;}if(a.smooth!=null){base.sm=!!a.smooth;delete base.p;}if(a.phase!=null)base.ph=+a.phase||0;
    l.pfx=base;return{...base};}
  reg('shape.pathFx','形狀路徑變形（擺動、鋸齒、粗糙、扭轉）','layer, preset（jelly 果凍晃動、boil 手繪抖動、saw 鋸齒邊、wave 波浪邊、spiral 扭轉、blob 變形蟲）, kind（wiggle、zigzag、rough、twist）, amount（像素，以 1920 寬為準；扭轉＝度）, size（細節大小像素）, speed（每秒變化幾次，0＝不動）, smooth（鋸齒變圓滑）, off',a=>{const l=cmdLayer(a);return setPfx(l,a||{});});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type!=='shape'||l.nul)return;const P=$('#props');if(!P)return;const box=el('div','pfxBox');box.append(el('h4','','路徑變形（擺動、鋸齒、粗糙、扭轉）'));
    const ps=el('select');ps.id='aePfx';ps.innerHTML='<option value="none">不變形</option>'+Object.keys(PN).map(k=>`<option value="${k}">${PN[k]}</option>`).join('')+(l.pfx&&!l.pfx.p?'<option value="custom">自己調的</option>':'');ps.value=l.pfx?(l.pfx.p||'custom'):'none';
    ps.onchange=()=>{if(ps.value==='custom')return;try{setPfx(l,{preset:ps.value});commit();buildProps();}catch(e){toast(e.message);}ps.blur();};box.append(row('效果',ps));
    if(l.pfx){const o=l.pfx,ks=el('select');ks.id='aePfxKind';ks.innerHTML=Object.keys(PF).map(k=>`<option value="${k}">${PF[k]}</option>`).join('');ks.value=o.k;ks.onchange=()=>{setPfx(l,{kind:ks.value});commit();buildProps();ks.blur();};box.append(row('種類',ks));
      const rng=(id,lab,key,lo,hi,st)=>{const r=el('input');r.type='range';r.id=id;r.min=lo;r.max=hi;r.step=st||1;r.value=o[key]??0;r.oninput=()=>{l.pfx={...l.pfx,[key]:+r.value};delete l.pfx.p;if(typeof draw==='function')draw();};r.onchange=()=>{commit();r.blur();};box.append(row(lab,r));};
      rng('aePfxAmt',o.k==='twist'?'角度':'幅度','amt',o.k==='twist'?-360:-120,o.k==='twist'?360:120);if(o.k!=='twist')rng('aePfxSize','細節大小','size',8,400);rng('aePfxSp','速度','sp',0,o.k==='rough'?24:6,.1);
      if(o.k==='zigzag'){const c=el('input');c.type='checkbox';c.id='aePfxSm';c.checked=!!o.sm;c.onchange=()=>{l.pfx={...l.pfx,sm:c.checked};delete l.pfx.p;commit();buildProps();};const lb=el('label');lb.append(c,document.createTextNode(' 圓滑（波浪）'));box.append(row('',lb));}
      box.append(el('p','hint','速度 0＝形狀固定不動。外框線、描繪路徑動畫、漸層填色都照用。'));}
    const ref=P.querySelector('.cntBox,.kcBox,.apBox');ref?ref.before(box):P.append(box);};
  window.aePathFx={set:setPfx,outline,modify,PRE,PN};
})();
/* v342 擦出／擦去轉場（像「線性擦除、放射擦除、百葉窗、塊狀溶解」的做法，名字畫法自己的）：
   進場、出場多 9 種，選在原本的「進場動畫／出場動畫」下拉。用圖層自己的外框（跟著旋轉）做遮罩，
   進場＝慢慢露出來，出場＝倒過來收回去。邊緣柔和 l.wpF（外框短邊的 %，預設 6）。 */
(function(){
  const WP=[['wL','往右擦出（線性）'],['wR','往左擦出（線性）'],['wU','往上擦出（線性）'],['wD','往下擦出（線性）'],['clock','時鐘轉一圈擦出'],['iris','圓形從中間打開'],['split','從中間往兩邊打開'],['blinds','百葉窗'],['blocks','方塊溶解']];
  const OUTN={wL:'往右擦掉（線性）',wR:'往左擦掉（線性）',wU:'往上擦掉（線性）',wD:'往下擦掉（線性）',clock:'時鐘轉一圈擦掉',iris:'圓形往中間收起',split:'從兩邊往中間合起',blinds:'百葉窗關起',blocks:'方塊溶解消失'};
  WP.forEach(([k,n])=>{IN_T.push([k,n]);OUT_T.push([k,OUTN[k]]);});const KS=new Set(WP.map(x=>x[0]));
  const M=document.createElement('canvas'),K=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const hash=(a,b)=>{let h=Math.imul(a*374761393+b*668265263,1274126177);h^=h>>>13;h=Math.imul(h,1103515245);return((h^h>>>16)>>>0)/4294967296;};
  function prog(l,t){let r=null;if(KS.has(l.anIn)&&l.inDur>0&&t<l.in+l.inDur)r={k:l.anIn,p:(t-l.in)/l.inDur};
    if(KS.has(l.anOut)&&l.outDur>0&&t>l.out-l.outDur){const p=(l.out-t)/l.outDur;if(!r||p<r.p)r={k:({wL:'wR',wR:'wL',wU:'wD',wD:'wU'})[l.anOut]||l.anOut,p};}if(r)r.p=ez('inout',Math.max(0,Math.min(1,r.p)));return r;}
  function paintMask(m,bb,k,p,f,id){const w=bb.w,h=bb.h,BIG=Math.hypot(cv.width,cv.height)*2,fe=Math.max(1,f*Math.min(w,h));m.save();m.setTransform(1,0,0,1,0,0);m.clearRect(0,0,M.width,M.height);m.translate(bb.x,bb.y);m.rotate((bb.rot||0)*Math.PI/180);
    if(k[0]==='w'){/* 線性：u 從 -半寬-柔邊 走到 +半寬+柔邊 */const hor=k==='wL'||k==='wR',L=(hor?w:h)/2+fe,dir=(k==='wL'||k==='wD')?1:-1;if(!hor){/* 上下方向：轉 90 度用同一套 */m.rotate(Math.PI/2);}
      const u=-L+2*L*p;const g=m.createLinearGradient((u-fe)*dir,0,(u+fe)*dir,0);g.addColorStop(0,'#fff');g.addColorStop(1,'rgba(255,255,255,0)');m.fillStyle=g;m.fillRect(-BIG,-BIG,2*BIG,2*BIG);}
    else if(k==='clock'){if(p>=.999){m.fillStyle='#fff';m.fillRect(-BIG,-BIG,2*BIG,2*BIG);}else if(p>0){m.fillStyle='#fff';m.beginPath();m.moveTo(0,0);m.arc(0,0,BIG,-Math.PI/2,-Math.PI/2+p*Math.PI*2);m.closePath();m.fill();}}
    else if(k==='iris'){const R=Math.hypot(w,h)/2+fe,r=R*p;if(r>0){const g=m.createRadialGradient(0,0,Math.max(0,r-fe),0,0,r+.01);g.addColorStop(0,'#fff');g.addColorStop(1,'rgba(255,255,255,0)');m.fillStyle=g;m.beginPath();m.arc(0,0,r+1,0,7);m.fill();}}
    else if(k==='split'){const r=(w/2+fe)*p;if(r>0){const g=m.createLinearGradient(-r,0,r,0),a=Math.min(.49,fe/(2*r));g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(a,'#fff');g.addColorStop(1-a,'#fff');g.addColorStop(1,'rgba(255,255,255,0)');m.fillStyle=g;m.fillRect(-r,-BIG,2*r,2*BIG);}}
    else if(k==='blinds'){const n=Math.max(3,Math.round(l_n)),sh=h/n,y0=-h/2;m.fillStyle='#fff';for(let i=-n;i<2*n;i++){const y=y0+i*sh;m.fillRect(-BIG,y,2*BIG,sh*p+.5);}}
    else if(k==='blocks'){const nx=16,ny=Math.max(4,Math.round(16*h/Math.max(1,w))),bw=w*1.2/nx,bh=h*1.2/ny;m.fillStyle='#fff';if(p>.999){m.fillRect(-BIG,-BIG,2*BIG,2*BIG);}else{
      for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)if(hash(id*31+i,j)<p)m.fillRect(-w*.6+i*bw-.5,-h*.6+j*bh-.5,bw+1,bh+1);}}
    m.restore();}
  let l_n=8;
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||t0<l.in||t0>=l.out||l.type==='camera'||l.type==='audio')return _dl.apply(this,arguments);const g=prog(l,t0);if(!g)return _dl.apply(this,arguments);
    if(g.p<=0){/* 完全看不到：照樣算外框（點得到），但不留畫面 */fit(K);const kx=K.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);const r=_dl.apply(this,arguments);const bb=l._bb;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='copy';ctx.drawImage(K,0,0);ctx.restore();l._bb=bb;return r;}
    fit(K);fit(M);const kx=K.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    if(bb&&bb.w>0&&bb.h>0){l_n=l.wpN||8;paintMask(M.getContext('2d'),bb,g.k,g.p,(l.wpF??6)/100,l.id);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-in';ctx.drawImage(M,0,0);ctx.restore();}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-over';ctx.drawImage(K,0,0);ctx.restore();l._bb=bb;return r;};
  function set(a){const l=C.layers.find(x=>x.id===+a.layer)||C.layers.find(x=>x.id===C.sel);if(!l)throw new Error('請先選一個圖層');
    const nm=v=>{if(v==null)return null;if(v==='none'||v==='')return 'none';const k=WP.find(x=>x[0]===v||x[1]===v||OUTN[x[0]]===v);if(!k)throw new Error('沒有這種擦出方式：'+v+'（可用 '+WP.map(x=>x[0]).join('、')+'）');return k[0];};
    const i=nm(a.in),o=nm(a.out);if(i){l.anIn=i;if(i!=='none'&&!(l.inDur>0))l.inDur=.8;}if(o){l.anOut=o;if(o!=='none'&&!(l.outDur>0))l.outDur=.8;}
    if(a.inDur!=null)l.inDur=Math.max(.05,Math.min(5,+a.inDur));if(a.outDur!=null)l.outDur=Math.max(.05,Math.min(5,+a.outDur));
    if(a.feather!=null)l.wpF=Math.max(0,Math.min(40,+a.feather));if(a.blinds!=null)l.wpN=Math.max(3,Math.min(40,Math.round(+a.blinds)));return {in:l.anIn,out:l.anOut,inDur:l.inDur,outDur:l.outDur,feather:l.wpF??6,blinds:l.wpN||8};}
  reg('layer.wipe','擦出／擦去轉場（線性、時鐘、圓形、從中間、百葉窗、方塊溶解）','layer, in（'+WP.map(x=>x[0]).join('/')+'/none）, out, inDur, outDur（秒）, feather（邊緣柔和 0-40）, blinds（百葉窗片數 3-40）',a=>set(a));
  /* 屬性面板：選了擦出類時多柔和／片數兩個滑桿 */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=C.layers.find(x=>x.id===C.sel);if(!l||!(KS.has(l.anIn)||KS.has(l.anOut)))return;const P=$('#props');if(!P)return;
    const box=el('div','wpBox');box.innerHTML='<h4>擦出轉場細調</h4>';const rw=(lab,k,mn,mx,def,id)=>{const r=el('div','row');const L=el('label');L.textContent=lab;const i=el('input');i.type='range';i.min=mn;i.max=mx;i.value=l[k]??def;i.id=id;i.oninput=()=>{l[k]=+i.value;draw();};i.onchange=()=>commit();r.append(L,i);return r;};
    box.append(rw('邊緣柔和','wpF',0,40,6,'aeWpF'));if(l.anIn==='blinds'||l.anOut==='blinds')box.append(rw('百葉窗片數','wpN',3,40,8,'aeWpN'));
    const ref=P.querySelector('.cntBox,.kcBox,.apBox');ref?ref.before(box):P.append(box);};
  window.aeWipe={set,WP,prog};
})();
/* v348 圖層開關：顯示／鎖定／獨奏／害羞／標籤顏色（像動態軟體時間軸左邊那排開關，做法自己寫）：
   l.hid＝藏起來（不畫、不匯出、點不到）；l.lock＝鎖住（畫面點不到、時間軸色條拖不動、不能從名字選）；l.solo＝獨奏（有任何一層獨奏時只畫獨奏的）；
   l.shy＝害羞（C.shy 打開時時間軸不顯示這一列，畫面照畫）；l.lab＝標籤顏色（時間軸名字左邊色條＋色條顏色）。都存在圖層上，進復原、自動存檔。 */
(function(){
  const LABS=[['','無'],['#e5484d','紅'],['#f5a524','橘'],['#f1d34b','黃'],['#30a46c','綠'],['#12a5b4','青'],['#3e8ef7','藍'],['#8e4ec6','紫'],['#e93d82','粉紅'],['#8b8d98','灰']];
  C.shy=localStorage.getItem('raby_ae_shy')==='1';
  const anySolo=()=>C.layers.some(l=>l.solo&&!l.hid);
  const matteSrc=l=>{const i=C.layers.indexOf(l),b=C.layers[i-1];return !!(b&&b.matte&&b!==l);};
  const visible=l=>{if(matteSrc(l)){const b=C.layers[C.layers.indexOf(l)-1];return visible(b);}return !l.hid&&(!anySolo()||l.solo||l.type==='camera'||l.type==='audio');};
  /* 畫：藏起來／不是獨奏的不畫（_bb 也是空的，所以點不到） */
  const _dl=drawLayer;drawLayer=function(l){if(C.layers.includes(l)&&!visible(l)){l._bb=null;return;}return _dl.apply(this,arguments);};
  /* 畫面點選：鎖住的圖層暫時拿掉外框，原本的點選就會略過它 */
  cv.addEventListener('pointerdown',()=>{const st=[];C.layers.forEach(l=>{if(l.lock&&l._bb){st.push([l,l._bb]);l._bb=null;}});if(st.length)setTimeout(()=>st.forEach(([l,b])=>{if(!l._bb)l._bb=b;}),0);},true);
  /* 時間軸：每列左邊加開關 */
  const css=el('style');css.textContent='/* 捲不到的圖層列不排版也不畫，上百層才不會慢（v465） */.trow{content-visibility:auto;contain-intrinsic-height:auto 28px}.trow .sw{position:absolute;right:2px;top:5px;display:flex;gap:1px;z-index:3}.trow .sw button{width:18px;height:19px;padding:0;font-size:11px;line-height:17px;border-radius:5px;background:transparent;border:1px solid transparent;color:var(--mut,#999);opacity:.45;cursor:pointer}.trow .sw button.on{opacity:1;color:var(--tx,#fff);background:#ffffff14}.trow .sw button:hover{opacity:1;border-color:#ffffff30}.trow .lbl{padding-right:82px!important}.trow .lab{position:absolute;left:0;top:0;bottom:0;width:4px;z-index:2}.trow.hid .bar{opacity:.28}.trow.lk .bar{pointer-events:none;background-image:repeating-linear-gradient(45deg,#0000 0 6px,#0004 6px 9px)}.trow.lk .lbl{opacity:.7}.trow.mute .bar{opacity:.45}.labPop{position:fixed;z-index:90;display:flex;gap:4px;padding:6px;background:var(--panel,#222);border:1px solid var(--line,#444);border-radius:10px;box-shadow:var(--sh2,0 8px 24px #0008)}.labPop i{width:18px;height:18px;border-radius:50%;cursor:pointer;border:1px solid #fff4}';document.head.append(css);
  function setSw(l,k,v){if(k==='solo'&&v&&l.hid)l.hid=false;if(k==='lock'&&v&&C.sel===l.id){}l[k]=v?true:undefined;if(!v)delete l[k];}
  const _b=buildTL;buildTL=function(){const r=_b.apply(this,arguments);try{const rows=[...$('#tracks').querySelectorAll('.trow')],solo=anySolo();
      rows.forEach((row,j)=>{const l=C.layers[C.layers.length-1-j];if(!l)return;row.dataset.lid=l.id;
        if(l.shy&&C.shy){row.remove();return;}row.classList.toggle('hid',!!l.hid);row.classList.toggle('lk',!!l.lock);row.classList.toggle('mute',solo&&!l.solo&&!l.hid);
        if(l.lab){const s=el('i','lab');s.style.background=l.lab;row.append(s);const b=row.querySelector('.bar');if(b)b.style.boxShadow='inset 0 3px 0 '+l.lab;}
        const sw=el('div','sw'),B=(k,t,ti)=>{const b=el('button',l[k]?'on':'',t);b.dataset.sw=k;b.title=ti;b.onpointerdown=e=>e.stopPropagation();b.onclick=e=>{e.stopPropagation();if(e.altKey&&k==='hid'){only(l);return;}setSw(l,k,!l[k]);if(k==='lock'&&l.lock&&C.sel===l.id)C.sel=null;commit();};sw.append(b);};
        B('hid',l.hid?'◌':'●','顯示／藏起來（Alt 點＝只顯示這一層）');B('solo','◎','獨奏：只看有獨奏的圖層');B('lock','🔒','鎖住：畫面上點不到、拖不動');B('shy','~','害羞：打開時間軸上方「藏起害羞圖層」後這列不顯示');
        const lb=el('button','','◆');lb.dataset.sw='lab';lb.title='標籤顏色';if(l.lab){lb.style.color=l.lab;lb.classList.add('on');}lb.onpointerdown=e=>e.stopPropagation();lb.onclick=e=>{e.stopPropagation();labPop(lb,l);};sw.append(lb);
        const nm=row.querySelector('.lbl');if(nm){nm.append(sw);if(l.lock){const o=nm.onclick;nm.onclick=e=>{if(e.target.closest('.sw'))return;toast('「'+l.name+'」鎖住了，先按 🔒 解開');};}}});
      shyBtn();}catch(e){console.warn(e);}return r;};
  function labPop(anchor,l){document.querySelectorAll('.labPop').forEach(x=>x.remove());const p=el('div','labPop');LABS.forEach(([c,n])=>{const i=el('i');i.title=n;i.style.background=c||'transparent';if(!c)i.textContent='';i.onclick=()=>{p.remove();if(c)l.lab=c;else delete l.lab;commit();};p.append(i);});
    document.body.append(p);const r=anchor.getBoundingClientRect();p.style.left=Math.min(r.left,innerWidth-p.offsetWidth-6)+'px';p.style.top=(r.bottom+4)+'px';setTimeout(()=>addEventListener('pointerdown',function f(e){if(!p.contains(e.target))p.remove();removeEventListener('pointerdown',f,true);},true),0);}
  function only(l){const others=C.layers.filter(x=>x!==l&&x.type!=='camera'&&x.type!=='audio');const allHid=others.every(x=>x.hid)&&!l.hid;
    if(allHid)others.forEach(x=>delete x.hid);else{others.forEach(x=>x.hid=true);delete l.hid;}commit();}
  function shyBtn(){const bar=$('#tlBar');if(!bar||$('#bShy'))return;const b=el('button','','藏起害羞圖層');b.id='bShy';b.title='時間軸上不顯示標了「~ 害羞」的圖層（畫面照畫）';b.onclick=()=>{setShy(!C.shy);};bar.append(b);upShy();}
  function upShy(){const b=$('#bShy');if(!b)return;const n=C.layers.filter(l=>l.shy).length;b.textContent=(C.shy?'顯示害羞圖層':'藏起害羞圖層')+(n?'（'+n+'）':'');b.classList.toggle('on',C.shy);}
  function setShy(v){C.shy=!!v;localStorage.setItem('raby_ae_shy',C.shy?'1':'0');buildTL();upShy();}
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);upShy();return r;};
  function find(v){if(v==null){const s=sel();if(!s)throw new Error('先選一個圖層');return s;}const l=C.layers.find(x=>x.id===+v||x.name===v);if(!l)throw new Error('找不到圖層：'+v);return l;}
  window.aeSwitches={visible,only,setShy,LABS};
  reg('layer.switch','圖層開關：顯示、獨奏、鎖住、害羞、標籤顏色','layer, visible, solo, lock, shy, label（色碼或中文：紅橘黃綠青藍紫粉紅灰，空白＝無）, only（只顯示這層）',a=>{const l=find(a.layer);
    if(a.only){only(l);return{nocommit:true,result:true};}
    if(a.visible!=null)setSw(l,'hid',!a.visible);if(a.solo!=null)setSw(l,'solo',!!a.solo);if(a.lock!=null){setSw(l,'lock',!!a.lock);if(l.lock&&C.sel===l.id)C.sel=null;}if(a.shy!=null)setSw(l,'shy',!!a.shy);
    if(a.label!=null){const v=String(a.label).trim();if(!v)delete l.lab;else{const f=LABS.find(x=>x[1]===v||x[0]===v.toLowerCase());if(f)l.lab=f[0];else if(/^#[0-9a-f]{6}$/i.test(v))l.lab=v.toLowerCase();else throw new Error('標籤顏色要色碼或：'+LABS.slice(1).map(x=>x[1]).join('、'));if(!l.lab)delete l.lab;}}
    return {id:l.id,hidden:!!l.hid,solo:!!l.solo,lock:!!l.lock,shy:!!l.shy,label:l.lab||''};});
  reg('timeline.shy','時間軸藏起／顯示害羞圖層','on',a=>{setShy(a.on==null?!C.shy:!!a.on);return{nocommit:true,result:C.shy};});
  reg('layers.byLabel','選出某個標籤顏色的圖層','label',a=>{const v=String(a.label||'').trim();const f=LABS.find(x=>x[1]===v||x[0]===v.toLowerCase());const c=f?f[0]:v.toLowerCase();return{nocommit:true,result:C.layers.filter(l=>(l.lab||'')===c).map(l=>({id:l.id,name:l.name}))};});
  try{buildTL();}catch(e){}
})();
/* v354 一次選很多圖層（像動態軟體時間軸的 Ctrl／Shift 點選，做法自己寫）：C.sel 還是主要那一個，其他的在 M。時間軸名字 Ctrl 點加減、Shift 點連續；畫面上 Shift／Ctrl 點加減；
   拖其中一個＝全部一起移；Delete 一起刪；屬性面板最上面「已選 N 個圖層」：對齊、分佈、依序排列、預合成、刪除。 */
(function(){
  const M=new Set();const cvE=$('#cv');
  const ids=()=>{const a=[];if(C.sel!=null&&C.layers.some(l=>l.id===C.sel))a.push(C.sel);M.forEach(i=>{if(i!==C.sel&&C.layers.some(l=>l.id===i))a.push(i);});return a;};
  const L=()=>ids().map(i=>C.layers.find(l=>l.id===i)).filter(Boolean);
  const clean=()=>{[...M].forEach(i=>{if(i===C.sel||!C.layers.some(l=>l.id===i))M.delete(i);});};
  function setSel(list){M.clear();C.sel=list.length?list[0]:null;list.slice(1).forEach(i=>M.add(i));}
  function toggle(id){if(id===C.sel){const n=[...M][0];if(n!=null){M.delete(n);C.sel=n;}else C.sel=null;}else if(M.has(id))M.delete(id);else{if(C.sel==null)C.sel=id;else M.add(id);}}
  function range(id){if(C.sel==null){C.sel=id;return;}const a=C.layers.findIndex(l=>l.id===C.sel),b=C.layers.findIndex(l=>l.id===id);M.clear();for(let i=Math.min(a,b);i<=Math.max(a,b);i++){const l=C.layers[i];if(l.id!==C.sel&&!(C.shy&&l.shy))M.add(l.id);}}
  /* 時間軸名字 */
  $('#tracks').addEventListener('click',e=>{const nm=e.target.closest&&e.target.closest('.lbl');if(!nm)return;const row=nm.closest('.trow'),id=row&&+row.dataset.lid;if(!row||!row.dataset.lid)return;
    if(e.ctrlKey||e.metaKey){e.stopPropagation();e.preventDefault();toggle(id);refresh();}else if(e.shiftKey){e.stopPropagation();e.preventDefault();range(id);refresh();}else M.clear();},true);
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);clean();try{$('#tracks').querySelectorAll('.trow').forEach(row=>{if(M.has(+row.dataset.lid))row.classList.add('on','multi');});}catch(e){}return r;};
  /* 畫面：點選、一起拖 */
  const hitAt=e=>{const r=cvE.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*C.w,py=(e.clientY-r.top)/r.height*C.h;for(let i=C.layers.length-1;i>=0;i--){const l=C.layers[i],b=l._bb;if(b&&!l.lock&&Math.abs(px-b.x)<=b.w/2+12&&Math.abs(py-b.y)<=b.h/2+12)return l;}return null;};
  let G=null;
  cvE.addEventListener('pointerdown',e=>{if(typeof exporting!=='undefined'&&exporting)return;if(e.button)return;const hit=hitAt(e);
    if(e.shiftKey||e.ctrlKey||e.metaKey){if(!hit)return;e.stopImmediatePropagation();e.preventDefault();if(C.playing)pause();toggle(hit.id);refresh();return;}
    if(!hit){M.clear();return;}
    if(!M.size||!(M.has(hit.id)||hit.id===C.sel)){M.clear();return;}
    if(e.altKey)return;
    if(M.has(hit.id)){M.delete(hit.id);M.add(C.sel);C.sel=hit.id;}
    G={hit,hx:val(hit,'x',C.t),hy:val(hit,'y',C.t),o:L().filter(l=>l!==hit).map(l=>({l,x:val(l,'x',C.t),y:val(l,'y',C.t)}))};},true);
  addEventListener('pointermove',()=>{if(!G)return;const dx=val(G.hit,'x',C.t)-G.hx,dy=val(G.hit,'y',C.t)-G.hy;
    for(const o of G.o){let px=dx/100*C.w,py=dy/100*C.h;if(window.aeLocal)[px,py]=aeLocal(o.l,px,py);setProp(o.l,'x',R(o.x+px/C.w*100));setProp(o.l,'y',R(o.y+py/C.h*100));}});
  addEventListener('pointerup',()=>{G=null;});
  /* 畫面上的選取框 */
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);try{if(M.size&&!C.playing&&!(typeof exporting!=='undefined'&&exporting)){const W=C.w;for(const l of L()){if(l.id===C.sel||!l._bb)continue;const b=l._bb;ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.rot*Math.PI/180);ctx.strokeStyle='#7fd6ffcc';ctx.setLineDash([12,8]);ctx.lineWidth=Math.max(2,W/400);ctx.strokeRect(-b.w/2-8,-b.h/2-8,b.w+16,b.h+16);ctx.restore();}}}catch(e){}return r;};
  /* 對齊、分佈 */
  function box(l){const b=l._bb;if(!b)return null;const a=b.rot*Math.PI/180,w=Math.abs(b.w*Math.cos(a))+Math.abs(b.h*Math.sin(a)),h=Math.abs(b.w*Math.sin(a))+Math.abs(b.h*Math.cos(a));return{l,x0:b.x-w/2,x1:b.x+w/2,y0:b.y-h/2,y1:b.y+h/2,cx:b.x,cy:b.y,w,h};}
  function moveBy(l,px,py){if(!px&&!py)return;let dx=px,dy=py;if(window.aeLocal)[dx,dy]=aeLocal(l,dx,dy);setProp(l,'x',R(val(l,'x',C.t)+dx/C.w*100));setProp(l,'y',R(val(l,'y',C.t)+dy/C.h*100));}
  const HOW={left:1,center:1,right:1,top:1,middle:1,bottom:1,hdist:1,vdist:1,hspace:1,vspace:1};
  function align(how,a){a=a||{};if(!HOW[how])throw new Error('對齊方式要是 left center right top middle bottom hdist vdist hspace vspace');try{draw();}catch(e){}
    const list=(a.layers?a.layers.map(v=>C.layers.find(l=>l.id===+v||l.name===v)).filter(Boolean):L());const bs=list.map(box),skip=bs.filter(b=>!b).length,B=bs.filter(Boolean);
    const toComp=a.to==='comp'||B.length===1;if(B.length<(/dist|space/.test(how)?3:toComp?1:2))throw new Error(/dist|space/.test(how)?'分佈要選 3 個以上（這個時間看得到的）圖層':'要選 2 個以上這個時間看得到的圖層（或對齊畫面）');
    const U=toComp?{x0:0,x1:C.w,y0:0,y1:C.h}:{x0:Math.min(...B.map(b=>b.x0)),x1:Math.max(...B.map(b=>b.x1)),y0:Math.min(...B.map(b=>b.y0)),y1:Math.max(...B.map(b=>b.y1))};
    if(how==='left')B.forEach(b=>moveBy(b.l,U.x0-b.x0,0));if(how==='right')B.forEach(b=>moveBy(b.l,U.x1-b.x1,0));if(how==='center')B.forEach(b=>moveBy(b.l,(U.x0+U.x1)/2-b.cx,0));
    if(how==='top')B.forEach(b=>moveBy(b.l,0,U.y0-b.y0));if(how==='bottom')B.forEach(b=>moveBy(b.l,0,U.y1-b.y1));if(how==='middle')B.forEach(b=>moveBy(b.l,0,(U.y0+U.y1)/2-b.cy));
    if(how==='hdist'||how==='vdist'){const h=how==='hdist',s=[...B].sort((p,q)=>h?p.cx-q.cx:p.cy-q.cy),f=s[0],z=s[s.length-1],st=((h?z.cx-f.cx:z.cy-f.cy))/(s.length-1);s.forEach((b,i)=>h?moveBy(b.l,f.cx+st*i-b.cx,0):moveBy(b.l,0,f.cy+st*i-b.cy));}
    if(how==='hspace'||how==='vspace'){const h=how==='hspace',s=[...B].sort((p,q)=>h?p.x0-q.x0:p.y0-q.y0),tot=s.reduce((t,b)=>t+(h?b.w:b.h),0),span=h?s[s.length-1].x1-s[0].x0:s[s.length-1].y1-s[0].y0,g=(span-tot)/(s.length-1);let p=h?s[0].x0:s[0].y0;s.forEach(b=>{h?moveBy(b.l,p-b.x0,0):moveBy(b.l,0,p-b.y0);p+=(h?b.w:b.h)+g;});}
    return{moved:B.length,skipped:skip,to:toComp?'comp':'selection'};}
  function delAll(){const list=L().filter(l=>!l.lock);if(!list.length)throw new Error('沒有可以刪的圖層（鎖住的不能刪）');list.forEach(l=>{try{runCmd('layer.delete',{layer:l.id});}catch(e){C.layers=C.layers.filter(x=>x!==l);}});M.clear();C.sel=null;return list.length;}
  /* 步驟名稱 */
  const _c=commit;commit=function(){const lb=C._lbl;C._lbl=null;const r=_c.apply(this,arguments);try{if(lb&&typeof hist!=='undefined'&&hist[hi]){hist[hi].label=lb;window.rabyHist&&rabyHist.refresh();}}catch(e){}return r;};
  /* Delete、Ctrl+A */
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox')return;if(document.querySelector('dialog[open]')||(typeof exporting!=='undefined'&&exporting))return;
    if((e.key==='Delete'||e.key==='Backspace')&&M.size&&!e.ctrlKey){e.preventDefault();e.stopImmediatePropagation();try{const n=delAll();C._lbl='刪除 '+n+' 個圖層';commit();}catch(er){toast(er.message);}}
    else if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&rabyKey(e)==='a'){e.preventDefault();e.stopImmediatePropagation();setSel(C.layers.filter(l=>!l.lock&&!(C.shy&&l.shy)).map(l=>l.id).reverse());refresh();toast('已選 '+ids().length+' 個圖層');}},true);
  /* 屬性面板 */
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);clean();try{if(M.size&&sel()){const P=$('#props'),box=el('div','msBox');box.style.cssText='border:1px solid var(--line);border-radius:var(--r3,12px);padding:8px;margin-bottom:10px;background:var(--panel2)';
      box.append(el('h4','','已選 '+ids().length+' 個圖層'),...(window.aeMultiEdit?[aeMultiEdit.ui()]:[]),el('div','hint','拖其中一個＝全部一起移。時間軸名字 Ctrl 點加減、Shift 點連續選；畫面上 Shift 點加減。'));
      const cmp=el('label','');cmp.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin:4px 0';const ck=document.createElement('input');ck.type='checkbox';ck.id='msComp';ck.checked=!!window.__aeMsComp;ck.onchange=()=>{window.__aeMsComp=ck.checked;};cmp.append(ck,document.createTextNode('對齊畫面（不是彼此對齊）'));box.append(cmp);
      const row=(list)=>{const d=el('div','srow');list.forEach(([t,how,ti])=>{const b=el('button','',t);b.dataset.ms=how;b.title=ti;b.onclick=()=>{try{const res=align(how,{to:window.__aeMsComp?'comp':''});C._lbl='對齊 '+res.moved+' 個圖層';commit();if(res.skipped)toast(res.skipped+' 個圖層這個時間看不到，沒有動');}catch(er){toast(er.message);}};d.append(b);});box.append(d);};
      row([['靠左','left','左邊對齊'],['水平置中','center','水平置中'],['靠右','right','右邊對齊']]);row([['靠上','top','上緣對齊'],['垂直置中','middle','垂直置中'],['靠下','bottom','下緣對齊']]);
      row([['左右平均','hdist','中心點左右等距（3 個以上）'],['上下平均','vdist','中心點上下等距（3 個以上）'],['左右間距一樣','hspace','空隙一樣（3 個以上）'],['上下間距一樣','vspace','空隙一樣（3 個以上）']]);
      const d=el('div','srow');[['依序出現',()=>{try{runCmd('layers.sequence',{layers:ids()});C._lbl='依序排列';commit();}catch(er){toast(er.message);}}],['包成預合成',()=>{act('layer.precompose',{layers:ids()});M.clear();refresh();}],['全部刪除',()=>{try{const n=delAll();C._lbl='刪除 '+n+' 個圖層';commit();}catch(er){toast(er.message);}}],['只選這一個',()=>{M.clear();refresh();}]].forEach(([t,f])=>{const b=el('button','',t);b.onclick=f;d.append(b);});box.append(d);
      P.prepend(box);}}catch(e){}return r;};
  reg('layers.select','一次選很多圖層','layers（id 或名稱陣列；"all"＝全部沒鎖的）、add（true＝加到目前選取）',a=>{a=a||{};let list=a.layers==='all'?C.layers.filter(l=>!l.lock).map(l=>l.id).reverse():(a.layers||[]).map(v=>{const l=C.layers.find(x=>x.id===+v)||C.layers.find(x=>x.name===v);if(!l)throw new Error('找不到圖層 '+v);return l.id;});
    if(a.add)list=[...ids(),...list.filter(i=>!ids().includes(i))];setSel(list);refresh();return{nocommit:true,result:ids()};});
  reg('layers.align','對齊、分佈選取的圖層','how（left center right top middle bottom hdist vdist hspace vspace）、to（comp＝對齊畫面）、layers（不給＝選取的）',a=>{a=a||{};const r=align(a.how,a);C._lbl='對齊 '+r.moved+' 個圖層';return r;});
  reg('layers.deleteSelected','刪除所有選取的圖層','',()=>{const n=delAll();C._lbl='刪除 '+n+' 個圖層';return n;});
  window.aeMulti={ids,set:setSel,align,M};
})();
/* v360 速度感模糊（像動畫軟體的放射模糊、旋轉模糊、方向模糊，做法自己寫）：l.rbl={k:'zoom'|'spin'|'dir',amt,ang,cx,cy,fin,fout,p}（換新物件）。
   drawLayer 最外層包一層：畫面先存起來→清空→照常畫這層（遮罩、效果、3D、父子照用）→把這層複製 N 份（預覽 12、匯出 24），每份照種類放大／旋轉／平移一點，
   用 lighter＋每份 1/N 疊起來＝真正的平均（透明的地方也對）→原本畫面墊回。中心＝圖層中心＋cx／cy（圖層寬高 %）。
   fin＝開頭幾秒模糊慢慢消失（衝進來、甩進來），fout＝最後幾秒慢慢變模糊。用時間算，匯出每次一樣。 */
(function(){
  const keep=document.createElement('canvas'),S=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const KINDS={zoom:'放射（往外衝）',spin:'旋轉',dir:'方向（拉線）'};
  const PRE={zoomIn:['衝進來（放射，開頭變清楚）',{k:'zoom',amt:40,fin:.6}],zoom:['放射速度感',{k:'zoom',amt:18}],zoomOut:['衝出去（結尾放射）',{k:'zoom',amt:45,fout:.6}],
    spinIn:['轉進來（旋轉，開頭變清楚）',{k:'spin',amt:60,fin:.6}],spin:['旋轉模糊',{k:'spin',amt:20}],whipL:['甩進來（橫向，開頭變清楚）',{k:'dir',amt:25,ang:0,fin:.5}],
    dir:['橫向速度線',{k:'dir',amt:10,ang:0}],drop:['往下掉（直向）',{k:'dir',amt:15,ang:90}]};
  const sm=t=>t*t*(3-2*t);
  function amtK(l,t){const D=l.rbl,s=t-l.in,e=l.out-t;if(!(D.fin>0)&&!(D.fout>0))return 1;let k=0;if(D.fin>0&&s<D.fin)k=Math.max(k,1-sm(Math.max(0,s/D.fin)));if(D.fout>0&&e<D.fout)k=Math.max(k,sm(1-Math.max(0,e/D.fout)));return k;}
  const on=l=>l&&l.rbl&&KINDS[l.rbl.k]&&l.type!=='camera'&&l.type!=='audio'&&!l.nul;
  function apply(l,t,bb){const D=l.rbl,k=amtK(l,t);if(k<=.001||!bb||!(bb.w>0))return;const A=(D.amt??20)*k;if(Math.abs(A)<.05)return;
    fit(S);const sx=S.getContext('2d');sx.setTransform(1,0,0,1,0,0);sx.globalCompositeOperation='copy';sx.drawImage(cv,0,0);sx.globalCompositeOperation='source-over';
    const r=(bb.rot||0)*Math.PI/180,ox=(D.cx||0)/100*bb.w,oy=(D.cy||0)/100*bb.h,cx=bb.x+ox*Math.cos(r)-oy*Math.sin(r),cy=bb.y+ox*Math.sin(r)+oy*Math.cos(r);
    const N=exporting?24:12,K=cv.width/1920,ang=(D.ang||0)*Math.PI/180;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.globalCompositeOperation='lighter';ctx.globalAlpha=1/N;ctx.filter='none';
    for(let i=0;i<N;i++){const f=N>1?i/(N-1):0;ctx.setTransform(1,0,0,1,0,0);
      if(D.k==='zoom'){const s=1+A/100*f;ctx.translate(cx,cy);ctx.scale(s,s);ctx.translate(-cx,-cy);}
      else if(D.k==='spin'){const a=A*Math.PI/180*(f-.5);ctx.translate(cx,cy);ctx.rotate(a);ctx.translate(-cx,-cy);}
      else{const d=A*K*4*(f-.5);ctx.translate(Math.cos(ang)*d,Math.sin(ang)*d);}
      ctx.drawImage(S,0,0);}
    ctx.restore();}
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    try{apply(l,t0,bb);}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const num=(v,a,b)=>Math.max(a,Math.min(b,+v));
  function setRbl(l,a){if(!l||l.type==='camera'||l.type==='audio'||l.nul)throw new Error('這種圖層不能加速度感模糊');if(a.off||a.preset==='none'||a.kind==='none'){delete l.rbl;return{off:true};}
    let d={...(l.rbl||{k:'zoom',amt:18})};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));d={...p[1],p:a.preset};}
    if(a.kind){if(!KINDS[a.kind])throw new Error('kind 要是 '+Object.keys(KINDS).join('、'));d.k=a.kind;}
    if(a.amount!=null)d.amt=num(a.amount,-200,200);if(a.angle!=null)d.ang=num(a.angle,-360,360);if(a.x!=null)d.cx=num(a.x,-200,200);if(a.y!=null)d.cy=num(a.y,-200,200);
    if(a.settleIn!=null)d.fin=num(a.settleIn,0,30);if(a.growOut!=null)d.fout=num(a.growOut,0,30);
    if(!a.preset&&(a.kind||a.amount!=null||a.angle!=null||a.x!=null||a.y!=null||a.settleIn!=null||a.growOut!=null))delete d.p;l.rbl=d;return{...d};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.radialBlur','速度感模糊：放射、旋轉、方向（可以開頭變清楚做衝進來）','layer, preset（'+Object.keys(PRE).join('／')+'／none）, kind（zoom／spin／dir）, amount（放射 %、旋轉度、方向長度）, angle（方向角度）, x, y（中心偏移，圖層 %）, settleIn（開頭幾秒變清楚）, growOut（結尾幾秒變模糊）, off',
    a=>{a=a||{};const l=pick(a);if(!l)throw new Error('找不到圖層');C._lbl='速度感模糊';const r=setRbl(l,a);return r;});
  window.aeRadialBlur={PRE,KINDS,setRbl,amtK};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','rblBox');box.append(el('h4','','速度感模糊（放射、旋轉、方向）'));const run=a=>{try{C._lbl='速度感模糊';setRbl(l,a);commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeRbl';s.append(new Option('不模糊','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.rbl&&!l.rbl.p)s.append(new Option('自訂','custom'));
    s.value=l.rbl?(l.rbl.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.rbl){const D=l.rbl;const ks=el('select');ks.id='aeRblKind';Object.entries(KINDS).forEach(([k,v])=>ks.append(new Option(v,k)));ks.value=D.k;ks.onchange=()=>{run({kind:ks.value});ks.blur();};box.append(row('種類',ks));
      const R=(t,k,mn,mx,st)=>box.append(row(t,uiRange(()=>(l.rbl||{})[k]??0,v=>{if(l.rbl){l.rbl={...l.rbl,[k]:v};delete l.rbl.p;C._lbl='速度感模糊';draw();}},mn,mx,st)));
      R(D.k==='spin'?'角度':D.k==='zoom'?'放射 %':'長度','amt',D.k==='spin'?-180:-100,D.k==='spin'?180:150,1);
      if(D.k==='dir')R('方向角度','ang',-180,180,1);else{R('中心左右 %','cx',-100,100,1);R('中心上下 %','cy',-100,100,1);}
      R('開頭變清楚（秒）','fin',0,5,.1);R('結尾變模糊（秒）','fout',0,5,.1);
      box.append(el('div','hint','把這層疊好幾份平均起來，所以光暈、投影也會一起糊。按數值旁的碼表能做動畫；要「衝進來」用「開頭變清楚」。'));}
    const at=P.querySelector('.dstBox')||P.querySelector('.keyBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(f=>{try{f();}catch(e){}});};
})();
/* v365 故障效果（RGB 分離、切片位移、色塊、掃描線、雜訊；做法自己寫）：l.glt={amt,rgb,sl,rate,blk,lines,noise,sp,fin,fout,p}（換新物件）。
   drawLayer 最外層包一層：畫面先存起來→清空→照常畫這層→只取外框（左右加上位移量）逐點重排→疊回。
   每秒換 sp 次（預設 12），用圖層 id＋第幾次換當固定亂數，所以匯出每次一樣；rate＝有幾成的時間在故障（1＝一直故障）。 */
(function(){
  const keep=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const PRE={soft:['輕微故障（偶爾閃一下）',{amt:18,rgb:60,sl:8,rate:.25,blk:0,lines:0,noise:0,sp:12}],
    digital:['數位故障',{amt:60,rgb:70,sl:14,rate:.45,blk:3,lines:0,noise:10,sp:12}],
    vhs:['錄影帶（掃描線＋色偏）',{amt:10,rgb:100,sl:4,rate:1,blk:0,lines:35,noise:22,sp:10}],
    rgb:['RGB 分離（一直）',{amt:14,rgb:100,sl:0,rate:1,blk:0,lines:0,noise:0,sp:8}],
    heavy:['強烈故障',{amt:140,rgb:80,sl:20,rate:.7,blk:6,lines:15,noise:25,sp:15}],
    glitchIn:['故障進場',{amt:120,rgb:80,sl:16,rate:1,blk:4,lines:0,noise:15,sp:15,fin:.6}],
    glitchOut:['故障離場',{amt:120,rgb:80,sl:16,rate:1,blk:4,lines:0,noise:15,sp:15,fout:.6}]};
  const H=(...a)=>{let h=2166136261;for(const v of a){h=Math.imul(h^(v|0),16777619);h^=h>>>13;}h=Math.imul(h^(h>>>16),2246822507);return((h^(h>>>15))>>>0)/4294967296;};
  const sm=t=>t*t*(3-2*t);
  function kOf(l,t){const G=l.glt,s=t-l.in,e=l.out-t;let k=1;if(G.fin>0||G.fout>0){k=0;if(G.fin>0&&s<G.fin)k=Math.max(k,1-sm(Math.max(0,s/G.fin)));if(G.fout>0&&e<G.fout)k=Math.max(k,sm(1-Math.max(0,e/G.fout)));}return k;}
  function apply(l,t){const bb=l._bb;if(!bb||!(bb.w>0))return 0;const G=l.glt,K=cv.width/1920,s=t-l.in,st=Math.floor(s*(G.sp||12)),id=l.id|0;
    let k=kOf(l,t);if(k<=.001)return 0;const rate=G.rate??1;if(rate<1&&H(id,st,1)>=rate)k=0;
    const lines=(G.lines||0)/100,noise=(G.noise||0)/100;if(k<=0&&!lines&&!noise)return 0;
    const mag=k*(rate<1?.45+.55*H(id,st,2):.7+.3*H(id,st,2)),A=(G.amt??40)*K*mag,RS=A*(G.rgb??60)/100*.5;
    const half=Math.hypot(bb.w,bb.h)/2,mg=Math.ceil(A+RS+2);
    const x0=Math.max(0,Math.floor(bb.x-half-mg)),y0=Math.max(0,Math.floor(bb.y-half-2)),x1=Math.min(cv.width,Math.ceil(bb.x+half+mg)),y1=Math.min(cv.height,Math.ceil(bb.y+half+2)),w=x1-x0,h=y1-y0;if(w<2||h<2)return 0;
    const im=ctx.getImageData(x0,y0,w,h),S=im.data,O=new Uint8ClampedArray(S.length);
    /* 每一列的水平位移（切片）*/
    const DX=new Float32Array(h);const n=Math.max(0,G.sl|0);if(n&&A>.5){let y=0,i=0;while(y<h){const bh=Math.max(2,Math.round(h/n*(.3+1.4*H(id,st,10+i))));const on=H(id,st,200+i)<.55,d=on?(H(id,st,400+i)-.5)*2*A:0;for(let j=y;j<Math.min(h,y+bh);j++)DX[j]=d;y+=bh;i++;}}
    const rs=Math.round(RS);
    for(let y=0;y<h;y++){const dx=Math.round(DX[y]),row=y*w;for(let x=0;x<w;x++){const o=(row+x)*4,xg=x-dx,xr=xg-rs,xb=xg+rs;
      let r=0,g=0,b=0,ar=0,ag=0,ab=0;if(xr>=0&&xr<w){const q=(row+xr)*4;r=S[q];ar=S[q+3];}if(xg>=0&&xg<w){const q=(row+xg)*4;g=S[q+1];ag=S[q+3];}if(xb>=0&&xb<w){const q=(row+xb)*4;b=S[q+2];ab=S[q+3];}
      const a=Math.max(ar,ag,ab);if(!a)continue;/* 預乘：各色照自己的透明度 */O[o]=ar?r*ar/a:0;O[o+1]=ag?g*ag/a:0;O[o+2]=ab?b*ab/a:0;O[o+3]=a;}}
    /* 色塊（顏色反相或換色版的方塊）*/const nb=k>0?Math.round((G.blk||0)*mag):0;for(let i=0;i<nb;i++){const bw=Math.max(4,Math.round(w*(.05+.3*H(id,st,600+i)))),bh2=Math.max(2,Math.round(h*(.01+.06*H(id,st,700+i)))),bx=Math.floor((w-bw)*H(id,st,800+i)),by=Math.floor((h-bh2)*H(id,st,900+i)),mode=H(id,st,1000+i)*3|0;
      for(let y=by;y<by+bh2;y++)for(let x=bx;x<bx+bw;x++){const o=(y*w+x)*4;if(!O[o+3])continue;const r=O[o],g=O[o+1],b=O[o+2];if(mode===0){O[o]=255-r;O[o+1]=255-g;O[o+2]=255-b;}else if(mode===1){O[o]=g;O[o+1]=b;O[o+2]=r;}else{O[o]=O[o+1]=O[o+2]=(r+g+b)/3>127?255:0;}}}
    if(lines){const p=Math.max(2,Math.round(3*K));for(let y=0;y<h;y++){if(((y+y0)%p)>=p/2)continue;for(let x=0;x<w;x++){const o=(y*w+x)*4;O[o]*=1-lines;O[o+1]*=1-lines;O[o+2]*=1-lines;}}}
    if(noise){const amp=noise*90;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=(y*w+x)*4;if(!O[o+3])continue;const v=(H(x+x0,y+y0,st)-.5)*amp;O[o]+=v;O[o+1]+=v;O[o+2]+=v;}}
    im.data.set(O);ctx.putImageData(im,x0,y0);return mag;}
  const on=l=>l&&l.glt&&l.type!=='camera'&&l.type!=='audio'&&!l.nul;
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    try{apply(l,t0);}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const num=(v,a,b)=>Math.max(a,Math.min(b,+v||0));
  function setGlt(l,a){if(!l||l.type==='camera'||l.type==='audio'||l.nul)throw new Error('這種圖層不能加故障效果');a=a||{};if(a.off||a.preset==='none'){delete l.glt;return{off:true};}
    let g={...(l.glt||PRE.digital[1])};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));g={...p[1],p:a.preset};}
    const M={amount:['amt',0,600],rgb:['rgb',0,200],slices:['sl',0,60],rate:['rate',0,1],blocks:['blk',0,30],scanlines:['lines',0,100],noise:['noise',0,100],speed:['sp',1,30],settleIn:['fin',0,30],growOut:['fout',0,30]};
    let custom=false;for(const k in M)if(a[k]!=null){g[M[k][0]]=num(k==='rate'&&+a[k]>1?a[k]/100:a[k],M[k][1],M[k][2]);custom=true;}
    if(custom&&!a.preset)delete g.p;l.glt=g;return{...g};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.glitch','故障效果：RGB 分離、切片位移、色塊、掃描線、雜訊（會自己閃）','layer, preset（'+Object.keys(PRE).join('／')+'／none）, amount（位移像素，以 1920 寬為準）, rgb（色版分開 %）, slices（切幾條）, rate（0-1，有幾成時間在故障，1＝一直）, blocks（色塊數）, scanlines（掃描線濃度 %）, noise（雜訊 %）, speed（每秒換幾次）, settleIn（開頭幾秒故障後變正常）, growOut（結尾幾秒變故障）, off',
    a=>{a=a||{};const l=pick(a);if(!l)throw new Error('找不到圖層');const r=setGlt(l,a);C._lbl='故障效果';draw();return r;});
  window.aeGlitch={PRE,setGlt,apply};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','gltBox');box.append(el('h4','','故障效果（RGB 分離、切片、掃描線）'));const run=a=>{try{setGlt(l,a);C._lbl='故障效果';commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeGlt';s.append(new Option('不加','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.glt&&!l.glt.p)s.append(new Option('自訂','custom'));
    s.value=l.glt?(l.glt.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.glt){const R=(t,k,mn,mx,st)=>box.append(row(t,uiRange(()=>(l.glt||{})[k]??0,v=>{if(l.glt){l.glt={...l.glt,[k]:v};delete l.glt.p;draw();}},mn,mx,st)));
      R('位移量','amt',0,300,1);R('RGB 分開 %','rgb',0,150,1);R('切幾條','sl',0,40,1);R('故障時間比例','rate',0,1,.05);R('色塊','blk',0,15,1);R('掃描線','lines',0,80,1);R('雜訊','noise',0,80,1);R('每秒換幾次','sp',1,30,1);R('開頭故障後變正常（秒）','fin',0,3,.1);R('結尾變故障（秒）','fout',0,3,.1);
      box.append(el('div','hint','用時間算的，匯出每次一樣。按數值旁的碼表能做動畫。'));}
    const at=P.querySelector('.dstBox')||P.querySelector('.keyBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v371 鋼筆形狀圖層＋路徑形狀動畫（像動畫軟體用鋼筆畫的形狀圖層、「路徑」關鍵影格，做法自己寫）：
   形狀 kind 'path'，`l.pp={c 封閉,p:[[x,y,ix,iy,ox,oy]]}`：錨點 x,y 是圖層外框裡的位置（-0.5～0.5，乘外框寬高），ix,iy／ox,oy 是前後把手（相對錨點，同樣單位），所以改寬高、旋轉、縮放、父子、遮罩、效果都照用。
   形狀動畫 `l.pkf=[{t 合成秒,pp}]`（照時間排、每次換新）：兩格之間慢進慢出，點數一樣＝每個錨點和把手各自內插；點數不一樣（例如圓變星星）＝兩邊都照長度重新取 120 點再內插。
   畫：上方「＋鋼筆」進入畫畫模式（點＝直角點、拖＝曲線點、Alt 拖＝只拉後面把手、Shift＝45°、點第一點＝封閉、Enter＝不封閉完成、Backspace 刪上一點、Esc 取消）。
   改：選了鋼筆形狀、停著時畫錨點（方塊）和把手（圓點），拖錨點＝移動、拖把手＝改曲線（另一邊對稱，Alt＝只動這邊）、Alt 點錨點＝直角↔平滑；有形狀動畫時拖曳＝在播放頭記一格。 */
(function(){
  const isPath=l=>l&&l.type==='shape'&&l.kind==='path'&&l.pp&&l.pp.p&&l.pp.p.length;
  const near=(a,b)=>Math.abs(a-b)<1/240;
  const r5=v=>+(+v).toFixed(5);
  const cpPP=pp=>({c:!!pp.c,p:pp.p.map(q=>q.map(r5))});
  /* 一段貝茲取樣 */
  function bz(a,b,t){const x0=a[0],y0=a[1],x1=a[0]+a[4],y1=a[1]+a[5],x2=b[0]+b[2],y2=b[1]+b[3],x3=b[0],y3=b[1],u=1-t;return[u*u*u*x0+3*u*u*t*x1+3*u*t*t*x2+t*t*t*x3,u*u*u*y0+3*u*u*t*y1+3*u*t*t*y2+t*t*t*y3];}
  function samples(pp,sx,sy,per){per=per||16;const P=pp.p,n=P.length,m=pp.c?n:n-1,out=[];if(n===1)return[[P[0][0]*sx,P[0][1]*sy]];
    for(let i=0;i<m;i++){const a=P[i],b=P[(i+1)%n];for(let j=0;j<per;j++){const q=bz(a,b,j/per);out.push([q[0]*sx,q[1]*sy]);}}if(!pp.c){const L=P[n-1];out.push([L[0]*sx,L[1]*sy]);}return out;}
  function plen(pts,c){let s=0;for(let i=1;i<pts.length;i++)s+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);if(c&&pts.length>1)s+=Math.hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1]);return s;}
  /* 照長度重新取 N 點（給點數不同的形狀互變） */
  function resample(pp,N){const S=samples(pp,1,1,24);if(pp.c)S.push(S[0]);const cum=[0];for(let i=1;i<S.length;i++)cum.push(cum[i-1]+Math.hypot(S[i][0]-S[i-1][0],S[i][1]-S[i-1][1]));const L=cum[cum.length-1]||1,out=[];let j=0;
    const M=pp.c?N:N-1;for(let k=0;k<N;k++){const d=Math.min(L,k/M*L);while(j<cum.length-2&&cum[j+1]<d)j++;const f=(d-cum[j])/Math.max(1e-9,cum[j+1]-cum[j]),a=S[j],b=S[Math.min(j+1,S.length-1)];out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,0,0,0,0]);}
    /* 封閉的：起點挑最上面那點，兩個形狀轉起來比較不會扭 */
    if(pp.c){let bi=0;for(let i=1;i<out.length;i++)if(out[i][1]<out[bi][1]-1e-9||Math.abs(out[i][1]-out[bi][1])<1e-9&&out[i][0]<out[bi][0])bi=i;return{c:true,p:out.slice(bi).concat(out.slice(0,bi))};}return{c:false,p:out};}
  function lerpPP(a,b,f){if(a.p.length===b.p.length&&!!a.c===!!b.c)return{c:a.c,p:a.p.map((q,i)=>q.map((v,k)=>v+(b.p[i][k]-v)*f))};const N=120,A=resample(a,N),B=resample(b,N);return{c:f<.5?a.c:b.c,p:A.p.map((q,i)=>q.map((v,k)=>v+(B.p[i][k]-v)*f))};}
  function ppAt(l,t){const K=l.pkf;if(!K||!K.length)return l.pp;if(t<=K[0].t)return K[0].pp;const L=K[K.length-1];if(t>=L.t)return L.pp;
    for(let i=0;i<K.length-1;i++){const a=K[i],b=K[i+1];if(t>=a.t&&t<=b.t)return lerpPP(a.pp,b.pp,ez('inout',(t-a.t)/Math.max(1e-6,b.t-a.t)));}return l.pp;}
  function trace(c,pp,bw,bh){const P=pp.p,n=P.length;c.beginPath();c.moveTo(P[0][0]*bw,P[0][1]*bh);const m=pp.c?n:n-1;
    for(let i=0;i<m;i++){const a=P[i],b=P[(i+1)%n];if(!a[4]&&!a[5]&&!b[2]&&!b[3])c.lineTo(b[0]*bw,b[1]*bh);else c.bezierCurveTo((a[0]+a[4])*bw,(a[1]+a[5])*bh,(b[0]+b[2])*bw,(b[1]+b[3])*bh,b[0]*bw,b[1]*bh);}if(pp.c)c.closePath();}
  const _sp=shapePerim;shapePerim=function(l,bw,bh){if(!isPath(l))return _sp.apply(this,arguments);const pp=ppAt(l,C.t);return plen(samples(pp,bw,bh,24),pp.c);};
  const _sd=shapeDraw;shapeDraw=function(l,bw,bh,t,W){if(!isPath(l))return _sd.apply(this,arguments);const pp=ppAt(l,t);trace(ctx,pp,bw,bh);if(!l.nofill&&pp.c){ctx.fillStyle=l.fill;ctx.fill();}
    const sw=(l.sw||0)/1000*W||(pp.c?0:W/300);if(sw>0){const ts=clamp(val(l,'ts',t)||0,0,100),te=clamp(val(l,'te',t)==null?100:val(l,'te',t),0,100);if(te-ts<=.05)return;
      ctx.save();ctx.strokeStyle=l.sc||l.fill||'#fff';ctx.lineWidth=sw;ctx.lineCap=l.cap||'round';ctx.lineJoin='round';if(ts>0||te<100){const L=plen(samples(pp,bw,bh,24),pp.c)+.01,on=L*(te-ts)/100;ctx.setLineDash([on,L*2]);ctx.lineDashOffset=-L*ts/100;}ctx.stroke();ctx.restore();}};
  const _kt=keyTimes;keyTimes=function(l){const r=_kt.apply(this,arguments);if(!isPath(l)||!l.pkf)return r;return[...new Set(r.concat(l.pkf.map(k=>+k.t.toFixed(3))))].sort((a,b)=>a-b);};
  /* 畫面座標（合成像素）↔ 圖層裡的位置（外框比例） */
  const dims=l=>({bw:Math.max(1,l.w/100*C.w),bh:Math.max(1,l.h/100*C.h)});
  function xf(l,t){const s=state(l,t),a=s.rot*Math.PI/180,{bw,bh}=dims(l);return{x:s.x/100*C.w,y:s.y/100*C.h,c:Math.cos(a)*s.sc,s:Math.sin(a)*s.sc,bw,bh};}
  const toComp=(m,u,v)=>{const px=u*m.bw,py=v*m.bh;return[m.x+px*m.c-py*m.s,m.y+px*m.s+py*m.c];};
  const toLoc=(m,X,Y)=>{const dx=X-m.x,dy=Y-m.y,k=m.c*m.c+m.s*m.s||1;return[(dx*m.c+dy*m.s)/k/m.bw,(-dx*m.s+dy*m.c)/k/m.bh];};
  const ptOf=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*C.w,(e.clientY-r.top)/r.height*C.h];};
  const scr=()=>{const r=cv.getBoundingClientRect();return C.w/r.width;};
  /* 合成像素的點 → 新的圖層外框＋正規化 */
  function bounds(pp){const S=samples(pp,1,1,24);let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const[x,y]of S){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return{x0,y0,x1,y1};}
  function normalize(pp){const b=bounds(pp),w=Math.max(2,b.x1-b.x0),h=Math.max(2,b.y1-b.y0),cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2;return{cx,cy,w,h,pp:{c:pp.c,p:pp.p.map(q=>[(q[0]-cx)/w,(q[1]-cy)/h,q[2]/w,q[3]/h,q[4]/w,q[5]/h].map(r5))}};}
  function makeLayer(ppPx,o){o=o||{};const N=normalize(ppPx);CMDS['layer.addShape'].run({kind:'rect',fill:o.fill||(ppPx.c?'#ff5a5f':'#ffffff'),w:N.w/C.w*100,h:N.h/C.h*100,x:N.cx/C.w*100,y:N.cy/C.h*100,start:o.start});
    const l=sel();l.kind='path';l.pp=N.pp;l.name='鋼筆形狀 '+l.id;if(!ppPx.c){l.nofill=true;l.sw=o.sw!=null?o.sw:6;l.sc=o.fill||'#ffffff';}else if(o.sw)l.sw=o.sw;if(o.stroke)l.sc=o.stroke;return l;}
  /* 改完形狀後重新算外框（位置、大小沒有動畫時才算，不然只改點） */
  function refit(l){if(['x','y','scale','rot'].some(k=>l.kf[k]&&l.kf[k].length)||l.par||(l.ex&&Object.keys(l.ex).length))return;const all=[l.pp].concat((l.pkf||[]).map(k=>k.pp)),{bw,bh}=dims(l);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const pp of all){const b=bounds({c:pp.c,p:pp.p.map(q=>[q[0]*bw,q[1]*bh,q[2]*bw,q[3]*bh,q[4]*bw,q[5]*bh])});x0=Math.min(x0,b.x0);y0=Math.min(y0,b.y0);x1=Math.max(x1,b.x1);y1=Math.max(y1,b.y1);}
    const nw=Math.max(2,x1-x0),nh=Math.max(2,y1-y0),cx=(x0+x1)/2,cy=(y0+y1)/2;if(Math.abs(nw-bw)<.5&&Math.abs(nh-bh)<.5&&Math.abs(cx)<.25&&Math.abs(cy)<.25)return;
    const conv=pp=>({c:pp.c,p:pp.p.map(q=>[(q[0]*bw-cx)/nw,(q[1]*bh-cy)/nh,q[2]*bw/nw,q[3]*bh/nh,q[4]*bw/nw,q[5]*bh/nh].map(r5))});
    const a=(l.rot||0)*Math.PI/180,sc=(l.scale||100)/100,dx=(cx*Math.cos(a)-cy*Math.sin(a))*sc,dy=(cx*Math.sin(a)+cy*Math.cos(a))*sc;
    l.pp=conv(l.pp);if(l.pkf)l.pkf=l.pkf.map(k=>({t:k.t,pp:conv(k.pp)}));l.w=nw/C.w*100;l.h=nh/C.h*100;l.x+=dx/C.w*100;l.y+=dy/C.h*100;}
  function keyAt(l,t,pp){const K=(l.pkf||[]).filter(k=>!near(k.t,t));K.push({t:+(+t).toFixed(4),pp:cpPP(pp)});K.sort((a,b)=>a.t-b.t);return K;}
  /* 把一般形狀變成鋼筆路徑（之後可以跟別的形狀互變） */
  function fromShape(l){const k=.5523;let p=[],c=true;
    if(l.kind==='ellipse')p=[[0,-.5,-k/2,0,k/2,0],[.5,0,0,-k/2,0,k/2],[0,.5,k/2,0,-k/2,0],[-.5,0,0,k/2,0,-k/2]];
    else if(l.kind==='line'){p=[[-.5,0,0,0,0,0],[.5,0,0,0,0,0]];c=false;}
    else if(l.kind==='poly'||l.kind==='star'){const n=clamp(Math.round(l.sides||(l.kind==='star'?5:6)),3,30),star=l.kind==='star',ir=(l.inr??45)/100,m=star?n*2:n;for(let i=0;i<m;i++){const a=-Math.PI/2+i*Math.PI*2/m,r=star&&i%2?ir:1;p.push([Math.cos(a)*.5*r,Math.sin(a)*.5*r,0,0,0,0]);}}
    else{const{bw,bh}=dims(l),r=Math.min((l.radius||0)/100*C.w,bw/2,bh/2);if(r<.5)p=[[-.5,-.5,0,0,0,0],[.5,-.5,0,0,0,0],[.5,.5,0,0,0,0],[-.5,.5,0,0,0,0]];
      else{const rx=r/bw,ry=r/bh,h=1-k;p=[[-.5+rx,-.5,0,0,0,0],[.5-rx,-.5,0,0,rx*k,0],[.5,-.5+ry,0,-ry*k,0,0],[.5,.5-ry,0,0,0,ry*k],[.5-rx,.5,rx*k,0,0,0],[-.5+rx,.5,0,0,-rx*k,0],[-.5,.5-ry,0,ry*k,0,0],[-.5,-.5+ry,0,0,0,-ry*k],[-.5+rx,-.5,-rx*k,0,0,0]];p.pop();p[0][2]=-rx*k;void h;}}
    if(l.kind==='line'){l.nofill=true;if(!l.sw)l.sw=6;l.h=Math.max(.2,l.h||.2);}
    l.kind='path';l.pp={c,p:p.map(q=>q.map(r5))};return l.pp;}
  /* 別的圖層的形狀 → 這個圖層的座標（給「變成那個形狀」用） */
  function shapeOf(src,dst,t){if(!isPath(src))throw new Error('那個圖層不是鋼筆形狀（先按「轉成鋼筆路徑」）');const ms=xf(src,t),md=xf(dst,t),pp=ppAt(src,t);
    return{c:pp.c,p:pp.p.map(q=>{const A=toComp(ms,q[0],q[1]),I=toComp(ms,q[0]+q[2],q[1]+q[3]),O=toComp(ms,q[0]+q[4],q[1]+q[5]),a=toLoc(md,A[0],A[1]),i=toLoc(md,I[0],I[1]),o=toLoc(md,O[0],O[1]);return[a[0],a[1],i[0]-a[0],i[1]-a[1],o[0]-a[0],o[1]-a[1]].map(r5);})};}
  /* ===== 畫畫模式 ===== */
  let PEN=null;
  const btn=el('button');btn.id='bPen';btn.textContent='＋鋼筆';btn.title='用鋼筆畫形狀：點＝直角點、拖＝曲線點、點第一點＝封閉、Enter＝完成（不封閉）、Esc＝取消';
  const ref=$('#bEll')||$('#bRect');if(ref)ref.after(btn);
  function startPen(){PEN={pts:[],hover:null};toast('鋼筆：點＝直角點、拖曳＝曲線點、點第一點＝封閉、Enter＝不封閉完成、Esc＝取消');cv.style.cursor='crosshair';btn.classList.add('on');draw();}
  function endPen(closed,cancel){const P=PEN;PEN=null;cv.style.cursor='';btn.classList.remove('on');if(cancel||!P||P.pts.length<2){draw();return null;}
    const l=makeLayer({c:!!closed,p:P.pts.map(q=>q.slice())},{start:R(Math.min(C.t,C.dur-1))});C.t=Math.max(C.t,l.in);if(l.anIn&&l.anIn!=='none')l.anIn='none';C._lbl='鋼筆形狀';commit();draw();return l;}
  btn.onclick=()=>{if(PEN)endPen(false,true);else startPen();};
  cv.addEventListener('pointerdown',e=>{if(!PEN||e.button)return;e.preventDefault();e.stopImmediatePropagation();let p=ptOf(e);const P=PEN.pts,tol=10*scr();
    if(P.length>=2&&Math.hypot(p[0]-P[0][0],p[1]-P[0][1])<tol){endPen(true);return;}
    if(e.shiftKey&&P.length){const L=P[P.length-1],a=Math.round(Math.atan2(p[1]-L[1],p[0]-L[0])/(Math.PI/4))*Math.PI/4,d=Math.hypot(p[0]-L[0],p[1]-L[1]);p=[L[0]+Math.cos(a)*d,L[1]+Math.sin(a)*d];}
    const q=[p[0],p[1],0,0,0,0];P.push(q);cv.setPointerCapture(e.pointerId);draw();
    const mv=ev=>{const m=ptOf(ev),dx=m[0]-q[0],dy=m[1]-q[1];if(Math.hypot(dx,dy)<2*scr())return;q[4]=dx;q[5]=dy;if(!ev.altKey){q[2]=-dx;q[3]=-dy;}draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  cv.addEventListener('pointermove',e=>{if(PEN){PEN.hover=ptOf(e);if(!e.buttons)draw();}});
  addEventListener('keydown',e=>{if(!PEN)return;const t=e.target;if(t&&/INPUT|TEXTAREA|SELECT/.test(t.tagName))return;
    if(e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();endPen(false);}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();endPen(false,true);}
    else if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();e.stopImmediatePropagation();PEN.pts.pop();draw();}},true);
  /* ===== 畫面上的錨點把手 ===== */
  const _draw=draw;draw=function(){const r=_draw.apply(this,arguments);if(exporting)return r;let k=scr(),s=Math.max(4,6*k);
    if(PEN&&PEN.pts.length){const P=PEN.pts,c=ctx,k0=window.__aeK||1;k/=k0;s/=k0;c.save();c.setTransform(k0,0,0,k0,0,0);c.lineWidth=1.5*k;c.strokeStyle='#ffd400';trace(c,{c:false,p:P.map(q=>[q[0],q[1],q[2],q[3],q[4],q[5]])},1,1);
      if(PEN.hover){const L=P[P.length-1];c.lineTo(PEN.hover[0],PEN.hover[1]);}c.stroke();
      P.forEach((q,i)=>{c.fillStyle=i?'#fff':'#ffd400';c.fillRect(q[0]-s/2,q[1]-s/2,s,s);if(q[4]||q[5]){c.beginPath();c.moveTo(q[0]+q[2],q[1]+q[3]);c.lineTo(q[0]+q[4],q[1]+q[5]);c.stroke();[[2,3],[4,5]].forEach(([a,b])=>{c.beginPath();c.arc(q[0]+q[a],q[1]+q[b],s/2,0,7);c.fill();});}});c.restore();return r;}
    const l=sel();if(!isPath(l)||C.playing||C.t<l.in||C.t>=l.out)return r;const m=xf(l,C.t),pp=ppAt(l,C.t),c=ctx;c.save();c.setTransform(1,0,0,1,0,0);c.lineWidth=1.2*k;c.strokeStyle='#5ab0ff';
    pp.p.forEach(q=>{const A=toComp(m,q[0],q[1]);[[2,3],[4,5]].forEach(([a,b])=>{if(!q[a]&&!q[b])return;const H=toComp(m,q[0]+q[a],q[1]+q[b]);c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(H[0],H[1]);c.stroke();c.fillStyle='#5ab0ff';c.beginPath();c.arc(H[0],H[1],s*.45,0,7);c.fill();});
      c.fillStyle=(l.pkf&&l.pkf.some(k2=>near(k2.t,C.t)))?'#ffd400':'#fff';c.fillRect(A[0]-s/2,A[1]-s/2,s,s);c.strokeStyle='#000';c.strokeRect(A[0]-s/2,A[1]-s/2,s,s);c.strokeStyle='#5ab0ff';});c.restore();return r;};
  function hit(l,X,Y){const m=xf(l,C.t),pp=ppAt(l,C.t),tol=9*scr();let best=null,bd=tol;
    pp.p.forEach((q,i)=>{const A=toComp(m,q[0],q[1]),d=Math.hypot(A[0]-X,A[1]-Y);if(d<bd){bd=d;best={i,k:'a'};}[[2,'i'],[4,'o']].forEach(([a,kk])=>{if(!q[a]&&!q[a+1])return;const H=toComp(m,q[0]+q[a],q[1]+q[a+1]),dd=Math.hypot(H[0]-X,H[1]-Y);if(dd<bd){bd=dd;best={i,k:kk};}});});return best;}
  function setPP(l,pp,t){if(l.pkf&&l.pkf.length)l.pkf=keyAt(l,t,pp);else l.pp=cpPP(pp);}
  function smoothToggle(pp,i){const P=pp.p,n=P.length,q=P[i];if(q[2]||q[3]||q[4]||q[5]){q[2]=q[3]=q[4]=q[5]=0;return;}
    const pv=P[(i-1+n)%n],nx=P[(i+1)%n];if(!pp.c&&(i===0||i===n-1)){const o=i?pv:nx,dx=(o[0]-q[0])/3,dy=(o[1]-q[1])/3;if(i){q[2]=dx;q[3]=dy;}else{q[4]=dx;q[5]=dy;}return;}
    let dx=nx[0]-pv[0],dy=nx[1]-pv[1];const L=Math.hypot(dx,dy)||1,d=(Math.hypot(nx[0]-q[0],nx[1]-q[1])+Math.hypot(pv[0]-q[0],pv[1]-q[1]))/6;dx=dx/L*d;dy=dy/L*d;q[2]=-dx;q[3]=-dy;q[4]=dx;q[5]=dy;}
  cv.addEventListener('pointerdown',e=>{if(PEN||e.button||C.playing)return;const l=sel();if(!isPath(l)||C.t<l.in||C.t>=l.out||l.lock)return;const p=ptOf(e),h=hit(l,p[0],p[1]);if(!h)return;
    e.preventDefault();e.stopImmediatePropagation();const m=xf(l,C.t),base=cpPP(ppAt(l,C.t)),t=C.t;cv.setPointerCapture(e.pointerId);let moved=false;const x0=p[0],y0=p[1];
    const mv=ev=>{const q=ptOf(ev);if(!moved&&Math.hypot(q[0]-x0,q[1]-y0)<3*scr())return;moved=true;const L=toLoc(m,q[0],q[1]),pp=cpPP(base),Q=pp.p[h.i];
      if(h.k==='a'){Q[0]=L[0];Q[1]=L[1];}else{const ia=h.k==='i'?2:4,ib=h.k==='i'?4:2;Q[ia]=L[0]-Q[0];Q[ia+1]=L[1]-Q[1];if(!ev.altKey){const o=base.p[h.i],ol=Math.hypot(o[ib],o[ib+1]),nl=Math.hypot(Q[ia],Q[ia+1])||1,len=ol>1e-6?ol:nl;Q[ib]=-Q[ia]/nl*len;Q[ib+1]=-Q[ia+1]/nl*len;}}
      setPP(l,pp,t);draw();};
    const up=ev=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(!moved&&h.k==='a'&&ev.altKey){const pp=cpPP(base);smoothToggle(pp,h.i);setPP(l,pp,t);moved=true;}
      if(moved){refit(l);C._lbl='改鋼筆形狀';commit();buildProps();draw();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  /* ===== Lottie：路徑（有形狀動畫時每一格） ===== */
  window.aePenLottie=function(l,bw,bh,fps){const sh=pp=>({c:!!pp.c,v:pp.p.map(q=>[r5(q[0]*bw),r5(q[1]*bh)]),i:pp.p.map(q=>[r5(q[2]*bw),r5(q[3]*bh)]),o:pp.p.map(q=>[r5(q[4]*bw),r5(q[5]*bh)])});
    const K=l.pkf;if(!K||K.length<2)return{ty:'sh',nm:'鋼筆路徑',ks:{a:0,k:sh(ppAt(l,l.in))}};
    const same=K.every(k=>k.pp.p.length===K[0].pp.p.length&&!!k.pp.c===!!K[0].pp.c),norm=same?K.map(k=>k.pp):K.map(k=>resample(k.pp,120));
    return{ty:'sh',nm:'鋼筆路徑',ks:{a:1,k:K.map((k,i)=>{const o={t:+(k.t*fps).toFixed(3),s:[sh(norm[i])]};if(i<K.length-1){o.o={x:[.42],y:[0]};o.i={x:[.58],y:[1]};}return o;})}};};
  /* ===== 指令 ===== */
  const toPx=v=>v/100;
  function parsePts(points,handles){if(!Array.isArray(points)||points.length<2)throw new Error('至少要 2 個點（[[x%,y%],…] 畫面 %）');return points.map(q=>{const W=C.w,H=C.h;if(Array.isArray(q))return[q[0]/100*W,q[1]/100*H,(q[2]||0)/100*W,(q[3]||0)/100*H,(q[4]||0)/100*W,(q[5]||0)/100*H];
    return[q.x/100*W,q.y/100*H,(q.ix||0)/100*W,(q.iy||0)/100*H,(q.ox||0)/100*W,(q.oy||0)/100*H];});}
  reg('shape.pen','用點畫一個鋼筆形狀圖層（點的座標是畫面 %）','points（[[x,y]] 或 [[x,y,前把手 dx,dy,後把手 dx,dy]] 或 [{x,y,ix,iy,ox,oy}]，畫面 %）, closed（預設 true）, fill, stroke, strokeWidth（畫面寬千分比）, start',a=>{
    const P=parsePts(a.points),l=makeLayer({c:a.closed!==false,p:P},{fill:a.fill,stroke:a.stroke,sw:a.strokeWidth!=null?+a.strokeWidth:undefined,start:a.start!=null?+a.start:0});if(a.anim==null)l.anIn='none';C._lbl='鋼筆形狀';return{layer:l.id,points:l.pp.p.length};});
  reg('shape.toPath','把矩形／橢圓／多邊形／星形／線轉成鋼筆路徑（之後可以拖錨點、跟別的形狀互變）','layer',a=>{const l=cmdLayer(a);if(l.type!=='shape'||l.nul)throw new Error('要選形狀圖層');if(isPath(l))return{nocommit:true,result:{points:l.pp.p.length}};fromShape(l);C._lbl='轉成鋼筆路徑';return{points:l.pp.p.length};});
  reg('shape.pathKey','鋼筆形狀的形狀動畫：在某個時間記住形狀，兩格之間會慢慢變過去（點數不同也可以，例如圓變星星）','layer, action（add 記一格／remove／clear／list）, t（合成秒，預設播放頭）, points（畫面 %，跟 shape.pen 一樣；不給＝目前的形狀）, from（別的鋼筆形狀圖層：變成它的形狀）, closed',a=>{
    const l=cmdLayer(a);if(!isPath(l))throw new Error('要選鋼筆形狀圖層（形狀圖層先用 shape.toPath 轉）');const t=a.t!=null?num(a.t,0,C.dur,C.t):C.t,act=a.action||'add';
    if(act==='list')return{nocommit:true,result:(l.pkf||[]).map(k=>({t:k.t,points:k.pp.p.length,closed:k.pp.c}))};
    if(act==='clear'){l.pp=cpPP(ppAt(l,t));delete l.pkf;C._lbl='形狀動畫';return 0;}
    if(act==='remove'){const K=(l.pkf||[]).filter(k=>!near(k.t,t));if(K.length)l.pkf=K;else{l.pp=cpPP(ppAt(l,t));delete l.pkf;}C._lbl='形狀動畫';return K.length;}
    let pp=ppAt(l,t);if(a.from!=null){const src=C.layers.find(x=>x.id===+a.from)||C.layers.find(x=>x.name===a.from);if(!src)throw new Error('找不到圖層 '+a.from);if(src.type!=='shape'||src.nul||!['rect','ellipse','poly','star','line','path'].includes(src.kind))throw new Error('那個圖層不是形狀');if(!isPath(src))fromShape(src);pp=shapeOf(src,l,t);}
    else if(a.points){const m=xf(l,t),P=parsePts(a.points);pp={c:a.closed!=null?!!a.closed:pp.c,p:P.map(q=>{const A=toLoc(m,q[0],q[1]),I=toLoc(m,q[0]+q[2],q[1]+q[3]),O=toLoc(m,q[0]+q[4],q[1]+q[5]);return[A[0],A[1],I[0]-A[0],I[1]-A[1],O[0]-A[0],O[1]-A[1]];})};}
    if(!l.pkf||!l.pkf.length){if(a.from!=null||a.points){if(!near(t,l.in)){l.pkf=[{t:+(+l.in).toFixed(4),pp:cpPP(l.pp)}];}else l.pkf=[];}else l.pkf=[];}
    l.pkf=keyAt(l,t,pp);if(a.from!=null&&a.hideFrom!==false){const src=C.layers.find(x=>x.id===+a.from)||C.layers.find(x=>x.name===a.from);if(src&&src!==l)src.hid=true;}refit(l);C._lbl='形狀動畫';return l.pkf.length;});
  reg('shape.pathPoints','讀出鋼筆形狀目前的點（畫面 %）','layer, t',a=>{const l=cmdLayer(a);if(!isPath(l))throw new Error('不是鋼筆形狀');const t=a.t!=null?+a.t:C.t,m=xf(l,t),pp=ppAt(l,t);
    return{nocommit:true,result:{closed:pp.c,points:pp.p.map(q=>{const A=toComp(m,q[0],q[1]);return[+(A[0]/C.w*100).toFixed(2),+(A[1]/C.h*100).toFixed(2)];})}};});
  reg('shape.penMode','開始／結束用滑鼠畫鋼筆形狀','on',a=>{if(a.on===false){if(PEN)endPen(false,true);}else startPen();return{nocommit:true,result:!!PEN};});
  /* ===== 屬性面板 ===== */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();if(!l||l.type!=='shape'||l.nul)return;const P=$('#props');if(!P)return;
    const kindSel=[...P.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='star'));
    if(kindSel&&isPath(l)){if(![...kindSel.options].some(o=>o.value==='path')){const o=el('option');o.value='path';o.textContent='鋼筆路徑';kindSel.append(o);}kindSel.value='path';}
    const box=el('div','penBox');box.style.cssText='padding:6px 0;border-top:1px solid var(--line,#444);display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:12px';
    const run=(id,o)=>{try{const r=runCmd(id,{layer:l.id,...o});if(!(r&&r.nocommit))commit();}catch(e){toast(e.message);}buildProps();draw();};
    const B=(t,f,tip,id)=>{const b=el('button');b.textContent=t;b.title=tip||'';b.onclick=f;if(id)b.id=id;box.append(b);return b;};
    const h=el('b');h.textContent='鋼筆形狀';h.style.width='100%';box.append(h);
    if(!isPath(l)){B('轉成鋼筆路徑',()=>run('shape.toPath',{}),'轉了以後可以拖錨點改形狀、跟別的形狀互變（形狀動畫）','bToPath');P.append(box);return;}
    const cb=el('label');const ci=el('input');ci.type='checkbox';ci.id='penClosed';ci.checked=!!l.pp.c;ci.onchange=()=>{const pp=cpPP(ppAt(l,C.t));pp.c=ci.checked;setPP(l,pp,C.t);if(pp.c&&l.nofill&&!(l.sw>0))l.nofill=false;C._lbl='改鋼筆形狀';commit();buildProps();draw();};cb.append(ci,' 封閉');box.append(cb);
    const n=el('span');n.textContent=l.pp.p.length+' 個錨點';n.style.color='var(--mut,#999)';box.append(n);
    const tip=el('div');tip.style.cssText='width:100%;color:var(--mut,#999)';tip.textContent='拖白色方塊移動錨點、拖藍點改曲線（Alt＝只動一邊），Alt 點錨點＝直角／平滑切換';box.append(tip);
    const K=l.pkf||[],on=K.some(k=>near(k.t,C.t)),lab=el('span');lab.textContent='形狀動畫'+(K.length?'：'+K.length+' 格'+(on?'（這裡有一格）':''):'');lab.style.marginRight='4px';box.append(lab);
    if(!K.length)B('⏱ 開始',()=>run('shape.pathKey',{action:'add'}),'在目前時間記住形狀，移到別的時間再拖錨點，就會慢慢變過去','bPathKey');
    else{B('◆ 記一格',()=>run('shape.pathKey',{action:'add'}),'','bPathKey');if(on)B('刪這格',()=>run('shape.pathKey',{action:'remove'}));B('清掉',()=>run('shape.pathKey',{action:'clear'}),'拿掉形狀動畫，留下目前的形狀');
      B('◀',()=>{const k=[...K].reverse().find(k=>k.t<C.t-1e-3);if(k){C.t=k.t;buildProps();draw();}});B('▶',()=>{const k=K.find(k=>k.t>C.t+1e-3);if(k){C.t=k.t;buildProps();draw();}});}
    const others=C.layers.filter(x=>x!==l&&x.type==='shape'&&!x.nul&&(isPath(x)||['rect','ellipse','poly','star'].includes(x.kind)));
    if(others.length){const s=el('select');s.id='penMorph';s.innerHTML='<option value="">在這裡變成別的形狀…</option>';others.forEach(x=>{const o=el('option');o.value=x.id;o.textContent=x.name;s.append(o);});
      s.onchange=()=>{const src=C.layers.find(x=>x.id===+s.value);if(!src)return;try{if(!isPath(src))fromShape(src);run('shape.pathKey',{action:'add',from:src.id});toast('在 '+C.t.toFixed(2)+' 秒變成「'+src.name+'」的形狀（那個圖層已藏起來）');}catch(e){toast(e.message);}};box.append(s);}
    P.append(box);};
  window.aePen={ppAt,lerpPP,resample,fromShape,start:startPen,end:endPen,get mode(){return!!PEN;}};
})();
/* v377 段落文字（像 AE 的段落文字框）：文字圖層 `l.bw`＝框寬（畫面寬 %，0＝一般的點文字），字會自動換行（中文逐字、英文整字、標點不放行首）；
   `l.al`＝對齊 l 靠左／c 置中／r 靠右（點文字也能用，照最寬那行對齊；有框時照框寬）；`l.lh`＝行距（字高 %，預設 125）。
   換行在 drawLayer 外面包一層：暫時把 l.text 換成換好行的字再畫（所以描邊、漸層、打字機、逐字跳出、亂碼、數字跳動、遮罩照用）。 */
(function(){
  const NOHEAD='，。、；：！？）」』】》〉,.;:!?)]}%…—';const mc=document.createElement('canvas').getContext('2d');const CACHE=new Map();
  const isCJK=ch=>/[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch);
  function wrap(text,maxW,font,lsPx){const key=[text,maxW|0,font,lsPx].join('|');if(CACHE.has(key))return CACHE.get(key);mc.font=font;if('letterSpacing' in mc)mc.letterSpacing=lsPx+'px';
    const out=[];for(const para of String(text).split('\n')){const toks=[];let w='';for(const ch of para){if(isCJK(ch)||ch===' '){if(w){toks.push(w);w='';}toks.push(ch);}else w+=ch;}if(w)toks.push(w);
      let line='';for(let i=0;i<toks.length;i++){const tk=toks[i],cand=line+tk;if(!line||mc.measureText(cand).width<=maxW||(tk.length===1&&NOHEAD.includes(tk))){line=cand;continue;}
        if(tk===' '){out.push(line.trimEnd());line='';continue;}
        if(mc.measureText(tk).width>maxW&&!isCJK(tk)){/* 很長的英文字：照字母切 */let part='';out.push(line.trimEnd());line='';for(const ch of tk){if(part&&mc.measureText(part+ch).width>maxW){out.push(part);part='';}part+=ch;}line=part;continue;}
        out.push(line.trimEnd());line=tk;}
      out.push(line.trimEnd());}
    const r=out.join('\n');if(CACHE.size>400)CACHE.clear();CACHE.set(key,r);return r;}
  const textOf=(l,t)=>{const W=C.w/(window.__aeK||1),px=l.size/100*W,ls=(typeof val==='function'?val(l,'ls',t):l.ls)||0;return wrap(l.text,l.bw/100*W,`${l.italic?'italic ':''}${l.weight} ${px}px ${l.font||FONT}`,ls/100*px);};
  const _dl=drawLayer;drawLayer=function(l,t0){if(!l||l.type!=='text'||!(l.bw>0)||l.tp&&l.tp.k)return _dl.apply(this,arguments);const keep=l.text;l.text=textOf(l,t0);try{return _dl.apply(this,arguments);}finally{l.text=keep;}};
  function setPara(l,a){if(!l||l.type!=='text')throw new Error('先選一個文字圖層');if(a.width!=null){const v=+a.width;if(!(v>=0&&v<=200))throw new Error('框寬要在 0～200（畫面寬 %）');if(v>0)l.bw=Math.round(v*10)/10;else delete l.bw;}
    if(a.align!=null){const m={left:'l',center:'c',right:'r','靠左':'l','置中':'c','靠右':'r',l:'l',c:'c',r:'r'}[a.align];if(!m)throw new Error('對齊用 left／center／right');if(m==='c')delete l.al;else l.al=m;}
    if(a.lineHeight!=null){const v=+a.lineHeight;if(!(v>=60&&v<=300))throw new Error('行距要在 60～300（字高 %）');if(v===125)delete l.lh;else l.lh=v;}
    C._lbl='段落文字';return{width:l.bw||0,align:l.al||'c',lineHeight:l.lh||125,lines:(l.bw>0?textOf(l,C.t):String(l.text)).split('\n').length};}
  const _bp=buildProps;buildProps=function(){const r=_bp.apply(this,arguments);const l=sel();if(!l||l.type!=='text')return r;const P=$('#props');if(!P||P.querySelector('.paraBoxAE'))return r;
    const b=el('div','paraBoxAE');b.style.cssText='padding:6px 0;border-top:1px solid var(--line,#444);margin-top:6px';b.append(el('h4','','段落（對齊、自動換行）'));
    const sg=el('div');sg.style.cssText='display:flex;gap:4px;margin:4px 0';[['l','靠左'],['c','置中'],['r','靠右']].forEach(([k,t])=>{const x=el('button','',t);x.dataset.al=k;if((l.al||'c')===k)x.classList.add('on');x.onclick=()=>{setPara(l,{align:k});commit();buildProps();};sg.append(x);});b.append(sg);
    const mk=(t,id,mn,mx,get,set,unit)=>{const d=el('label');d.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px;margin:3px 0';const i=el('input');i.type='range';i.min=mn;i.max=mx;i.value=get();i.id=id;const v=el('span','',get()+unit);i.oninput=()=>{set(+i.value);v.textContent=i.value+unit;draw();};i.onchange=()=>commit();d.append(document.createTextNode(t),i,v);b.append(d);};
    const ck=el('label');ck.style.cssText='display:flex;gap:6px;align-items:center;font-size:12px';const c=el('input');c.type='checkbox';c.id='aeParaOn';c.checked=l.bw>0;c.onchange=()=>{setPara(l,{width:c.checked?60:0});commit();buildProps();};ck.append(c,document.createTextNode('段落文字框（照框寬自動換行）'));b.append(ck);
    if(l.bw>0)mk('框寬','aeParaW',5,200,()=>l.bw,v=>{l.bw=v;},'%');
    mk('行距','aeParaLh',60,300,()=>l.lh||125,v=>{if(v===125)delete l.lh;else l.lh=v;},'%');
    P.append(b);return r;};
  reg('text.paragraph','段落文字：對齊（靠左／置中／靠右）、段落框寬（自動換行）、行距','layer, width（框寬＝畫面寬 %，0＝拿掉）, align（left/center/right）, lineHeight（字高 %，預設 125）',a=>setPara(a.layer!=null?cmdLayer(a):sel(),a));
  window.aePara={wrap,textOf,set:setPara};
})();

/* v383 文字底框（像新聞標題、短影音字幕的底色條、螢光筆標重點）：文字圖層 `l.tbx={m block 整塊／line 每行一條／bar 螢光筆（每行下半）／under 底線,c,op 0-1,px,py 留白（以 1080 高為準的像素）,r 圓角,an none/grow 從左邊長出來/fade,ad 動畫秒,st 每行錯開秒}`（換新物件）。
   drawLayer 最外層包一層：存畫面→清空→照常畫這層文字（字型、描邊、逐字動畫、打字機、效果都在裡面）→ 用 `_bb`（外框）決定整塊的範圍；每行模式掃這一塊的透明度找出每一行實際的左右上下（打字機打到哪裡框就到哪裡）
   → 框用 destination-over 畫在字的下面（透明度跟著圖層）→ 原本畫面墊回。圖層有旋轉時每行模式改用整塊。 */
(function(){
  const PRE={caption:['字幕黑底',{m:'line',c:'#000000',op:.65,px:18,py:8,r:10,an:'none'}],news:['新聞白條',{m:'line',c:'#ffffff',op:1,px:22,py:10,r:0,an:'grow',ad:.45,st:.1}],
    marker:['螢光筆',{m:'bar',c:'#ffe14d',op:.9,px:6,py:0,r:3,an:'grow',ad:.5,st:.15}],pill:['粉紅膠囊',{m:'block',c:'#ff4d8d',op:1,px:36,py:16,r:999,an:'grow',ad:.4}],
    card:['半透明卡片',{m:'block',c:'#111111',op:.55,px:40,py:28,r:22,an:'fade',ad:.4}],under:['粗底線',{m:'under',c:'#ff4d8d',op:1,px:4,py:0,r:4,an:'grow',ad:.5,st:.12}]};
  const on=l=>l&&l.type==='text'&&l.tbx&&l.tbx.op>0;
  const keep=document.createElement('canvas');const fit=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}};
  const ease=x=>x<=0?0:x>=1?1:1-Math.pow(1-x,3);
  function lines(bb){const x0=Math.max(0,Math.floor(bb.x-bb.w/2-4)),y0=Math.max(0,Math.floor(bb.y-bb.h/2-4)),x1=Math.min(cv.width,Math.ceil(bb.x+bb.w/2+4)),y1=Math.min(cv.height,Math.ceil(bb.y+bb.h/2+4)),w=x1-x0,h=y1-y0;if(w<2||h<2)return[];
    const d=ctx.getImageData(x0,y0,w,h).data,rows=new Int32Array(h).fill(-1),L=new Int32Array(h),R=new Int32Array(h);
    for(let y=0;y<h;y++){let a=-1,b=-1;for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>10){if(a<0)a=x;b=x;}if(a>=0){rows[y]=1;L[y]=a;R[y]=b;}}
    const out=[];let gap=Math.max(2,Math.round(h*.02)),y=0;while(y<h){if(rows[y]<0){y++;continue;}let s=y,l=L[y],r=R[y],e=y,g=0;y++;while(y<h){if(rows[y]>0){e=y;l=Math.min(l,L[y]);r=Math.max(r,R[y]);g=0;}else if(++g>gap)break;y++;}out.push({x:x0+l,y:y0+s,w:r-l+1,h:e-s+1});}
    /* 很矮的一段（標點、逗號被切出來）併到上一行 */
    const m=[];out.forEach(o=>{const p=m[m.length-1];if(p&&o.h<p.h*.35){const t=Math.min(p.y,o.y),b=Math.max(p.y+p.h,o.y+o.h),l=Math.min(p.x,o.x),r=Math.max(p.x+p.w,o.x+o.w);p.x=l;p.y=t;p.w=r-l;p.h=b-t;}else m.push(o);});return m;}
  function paint(l,t,bb){const b=l.tbx,u=Math.min(C.w,C.h)/1080,px=(b.px||0)*u,py=(b.py||0)*u,s=state(l,t),al=Math.max(0,Math.min(1,(b.op??1)*(s.op??1)));if(al<=0)return;
    const lt=t-l.in,ad=Math.max(.05,b.ad||.4),rot=(bb.rot||0)%360;let R;
    if(b.m!=='block'&&Math.abs(rot)<.01)R=lines(bb);if(!R||!R.length){if(b.m!=='block'&&Math.abs(rot)<.01)return;R=[{x:bb.x-bb.w/2,y:bb.y-bb.h/2,w:bb.w,h:bb.h,blk:1}];}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-over';ctx.fillStyle=b.c||'#000';ctx.filter='none';
    if(R[0].blk&&rot){ctx.translate(bb.x,bb.y);ctx.rotate(rot*Math.PI/180);R=[{x:-bb.w/2,y:-bb.h/2,w:bb.w,h:bb.h}];}
    R.forEach((q,i)=>{let k=1;const tt=lt-i*(b.st||0);if(b.an==='grow')k=ease(tt/ad);let a=al;if(b.an==='fade')a*=ease(tt/ad);if(k<=0||a<=0)return;
      let X=q.x-px,Y=q.y-py,W=q.w+px*2,H=q.h+py*2;if(b.m==='bar'){Y=q.y+q.h*.45;H=q.h*.6+py;}else if(b.m==='under'){H=Math.max(3*u,q.h*.14);Y=q.y+q.h+Math.max(2*u,q.h*.06);}
      W*=k;ctx.globalAlpha=a;ctx.beginPath();ctx.roundRect(X,Y,Math.max(0,W),H,Math.min(b.r*u||0,H/2,Math.max(0,W)/2));ctx.fill();});
    ctx.restore();}
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fit(keep);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    if(bb)try{paint(l,t0,bb);}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const num=(v,a,b)=>Math.max(a,Math.min(b,+v||0));
  const MODES={block:'整塊',line:'每行一條',bar:'螢光筆（下半）',under:'粗底線'},ANS={none:'不要',grow:'從左邊長出來',fade:'淡入'};
  function set(l,a){if(!l||l.type!=='text')throw new Error('要選一個文字圖層');a=a||{};if(a.off||a.preset==='none'){delete l.tbx;return{off:true};}
    let b={...(l.tbx||PRE.caption[1])};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));b={...p[1],p:a.preset};}
    let cu=false;if(a.mode!=null){if(!MODES[a.mode])throw new Error('mode 要是 block、line、bar、under');b.m=a.mode;cu=true;}
    if(a.color!=null){if(!/^#[0-9a-f]{6}$/i.test(a.color))throw new Error('color 要是 #RRGGBB');b.c=a.color;cu=true;}
    if(a.anim!=null){if(!ANS[a.anim])throw new Error('anim 要是 none、grow、fade');b.an=a.anim;cu=true;}
    const M={opacity:['op',0,1],padX:['px',0,300],padY:['py',0,300],radius:['r',0,999],animDur:['ad',.05,5],stagger:['st',0,2]};
    for(const k in M)if(a[k]!=null){b[M[k][0]]=num(k==='opacity'&&+a[k]>1?a[k]/100:a[k],M[k][1],M[k][2]);cu=true;}
    if(cu&&!a.preset)delete b.p;l.tbx=b;return{...b};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.textBox','文字底框：字幕黑底、新聞白條、螢光筆、膠囊、卡片、底線（框跟著字，打字機打到哪框就到哪）','layer, preset（'+Object.keys(PRE).join('／')+'／none）, mode（block 整塊／line 每行／bar 螢光筆／under 底線）, color, opacity, padX, padY（留白像素，以 1080 為準）, radius, anim（none/grow/fade）, animDur, stagger（每行錯開秒）, off',
    a=>{a=a||{};const l=pick(a);if(!l)throw new Error('找不到圖層');const r=set(l,a);C._lbl='文字底框';draw();return r;});
  window.aeTextBox={PRE,set,lines};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type!=='text')return;
    const box=el('div','tbxBox');box.append(el('h4','','文字底框（字幕底色、螢光筆、底線）'));const run=a=>{try{set(l,a);C._lbl='文字底框';commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeTbx';s.append(new Option('不要','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.tbx&&!l.tbx.p)s.append(new Option('自訂','custom'));
    s.value=l.tbx?(l.tbx.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.tbx){const b=l.tbx;const sm=el('select');sm.id='aeTbxMode';Object.entries(MODES).forEach(([k,v])=>sm.append(new Option(v,k)));sm.value=b.m;sm.onchange=()=>{run({mode:sm.value});sm.blur();};box.append(row('方式',sm));
      const sa=el('select');sa.id='aeTbxAnim';Object.entries(ANS).forEach(([k,v])=>sa.append(new Option(v,k)));sa.value=b.an||'none';sa.onchange=()=>{run({anim:sa.value});sa.blur();};box.append(row('出現',sa));
      const ci=uiColor(()=>(l.tbx||{}).c||'#000000',v=>{if(l.tbx){l.tbx={...l.tbx,c:v};delete l.tbx.p;draw();}});ci.id='aeTbxCol';box.append(row('顏色',ci));
      const R=(t,k,mn,mx,st)=>{const i=uiRange(()=>(l.tbx||{})[k]??0,v=>{if(l.tbx){l.tbx={...l.tbx,[k]:v};delete l.tbx.p;draw();}},mn,mx,st);i.dataset.tbx=k;box.append(row(t,i));};
      R('濃淡','op',0,1,.05);R('左右留白','px',0,120,1);R('上下留白','py',0,80,1);R('圓角','r',0,120,1);R('動畫秒數','ad',.1,2,.05);R('每行錯開秒','st',0,.6,.02);
      box.append(el('div','hint','框跟著字走，打字機打到哪框就到哪。圖層有旋轉時「每行」會變整塊。'));upd.forEach(f=>f());}
    const at=P.querySelector('.gltBox')||P.querySelector('.dstBox')||P.querySelector('.keyBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();
/* v389 顏色效果的介面：屬性面板「顏色效果（色調、填色、色階）」段落（插在「漸層填色」或「殘影、光澤掃過」前面） */
(function(){
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul||l.adj||!window.aeColorFx)return;
    const box=el('div','cfxBox'),h=el('h4','','顏色效果（色調、填色、色階）');box.append(h);const f=l.cfx;
    const run=a=>{try{CMDS['layer.colorFx'].run(Object.assign({layer:l.id},a));C._lbl='顏色效果';commit();buildProps();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeCfx';Object.entries(aeColorFx.PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));s.append(new Option('自己調','custom'));
    s.value=!f?'none':(f.p&&aeColorFx.PRE[f.p]?f.p:'custom');s.onchange=()=>{if(s.value==='custom')run({tint:['#000000','#ffffff'],amount:100});else run({preset:s.value});};box.append(row('效果',s));
    if(f){const F=()=>l.cfx||f,put=(k,c,v)=>{const n=JSON.parse(JSON.stringify(F()));if(c)n[k]={...n[k],[c]:v};else n[k]=v;delete n.p;l.cfx=n;},cc=(k,c)=>uiColor(()=>(F()[k]||{})[c],v=>put(k,c,v));
      const md=el('select');md.id='aeCfxMode';[['','不上色'],['bw','黑白'],['tint','色調（兩色）'],['tri','三色調'],['fill','整層填一個顏色']].forEach(([v,t])=>md.append(new Option(t,v)));
      md.value=f.fill?'fill':f.tri?'tri':f.tint?'tint':f.bw?'bw':'';md.onchange=()=>{const v=md.value,a={tint:null,tritone:null,fill:'',bw:false};if(v==='bw')a.bw=true;if(v==='tint')a.tint=['#000000','#ffffff'];if(v==='tri')a.tritone=['#000000','#808080','#ffffff'];if(v==='fill')a.fill='#ffffff';
        if(!v&&!f.lv&&!f.inv)a.off=true;run(a);};box.append(row('上色',md));
      if(f.tint)box.append(row('暗→亮',cc('tint','c1'),el('span','hint','到'),cc('tint','c2')));
      if(f.tri)box.append(row('暗、中、亮',cc('tri','c1'),cc('tri','c2'),cc('tri','c3')));
      if(f.fill)box.append(row('填色',uiColor(()=>F().fill,v=>put('fill',null,v))));
      const lvk=el('label','hint');lvk.innerHTML='<input type=checkbox id=aeCfxLv> 色階';const ck=lvk.querySelector('input');ck.checked=!!f.lv;ck.onchange=()=>run({levels:ck.checked?{ib:0,iw:255,g:1}:null});
      const ivk=el('label','hint');ivk.innerHTML='<input type=checkbox id=aeCfxInv> 反轉';const ci=ivk.querySelector('input');ci.checked=!!f.inv;ci.onchange=()=>run({invert:ci.checked});box.append(row('',lvk,ivk));
      if(f.lv){const g=k=>()=>(F().lv||{})[k]??(k==='iw'||k==='ow'?255:k==='g'?1:0),st=k=>v=>{put('lv',k,v);const L=F().lv;if(L.iw<=L.ib)L.iw=Math.min(255,L.ib+1);};
        box.append(row('輸入黑',uiRange(g('ib'),st('ib'),0,254,1)));box.append(row('輸入白',uiRange(g('iw'),st('iw'),1,255,1)));box.append(row('中間調',uiRange(g('g'),st('g'),.1,4,.01)));
        box.append(row('輸出黑',uiRange(g('ob'),st('ob'),0,255,1)));box.append(row('輸出白',uiRange(g('ow'),st('ow'),0,255,1)));}
      box.append(row('強度',uiRange(()=>F().amt??100,v=>put('amt',null,v),0,100,1)));
      const tip=el('div','hint');tip.textContent='投影、光暈不會被上色；整層填一個顏色＝Logo 反白、剪影。';box.append(tip);}
    const at=P.querySelector('.gfBox')||P.querySelector('.esBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);upd.forEach(fn=>{try{fn();}catch(e){}});};
})();

/* v395 關鍵影格小幫手（像動畫軟體的「關鍵影格輔助」：時間反轉、拉長壓縮時間、表達式轉成關鍵影格），做法自己寫：
   關鍵影格 l.kf[屬性]=[{t,v,e}]，e 是「這一格到下一格」的變化方式，所以倒過來時每段的變化方式要搬到另一端並且反過來（先快後慢↔先慢後快、曲線照中心對稱）。 */
(function(){
  const revE=e=>{if(!e||e==='inout'||e==='linear'||e==='hold')return e;if(/^(-|elastic$|bounce$)/.test(e))return rabyEase.rev(e);if(e==='in')return'out';if(e==='out')return'in';if(e==='back')return'cb:0.36,0,0.66,-0.56';
    const m=/^cb:(.*)$/.exec(e);if(m){const p=m[1].split(',').map(Number);if(p.length===4&&p.every(isFinite))return'cb:'+[1-p[2],1-p[3],1-p[0],1-p[1]].map(x=>+x.toFixed(4)).join(',');}return e;};
  const propsOf=(l,ps)=>{const all=Object.keys(l.kf||{}).filter(k=>l.kf[k]&&l.kf[k].length);if(!ps)return all;const want=(Array.isArray(ps)?ps:[ps]).map(String);const bad=want.filter(k=>!all.includes(k));if(bad.length)throw new Error('這些屬性沒有關鍵影格：'+bad.join('、'));return want;};
  const Rt=t=>Math.round(t*C.fps)/C.fps;
  function reverse(l,o){o=o||{};const ps=propsOf(l,o.props);const n=ps.reduce((s,k)=>s+l.kf[k].length,0);if(n<2)throw new Error('至少要有 2 個關鍵影格才能倒過來');
    let a=Infinity,b=-Infinity;for(const k of ps)for(const f of l.kf[k]){a=Math.min(a,f.t);b=Math.max(b,f.t);}
    if(o.from!=null)a=+o.from;if(o.to!=null)b=+o.to;if(!(b>a))throw new Error('範圍不對');
    for(const k of ps){const arr=l.kf[k].map(f=>({...f}));const ins=arr.filter(f=>f.t>=a-1e-6&&f.t<=b+1e-6),out=arr.filter(f=>!(f.t>=a-1e-6&&f.t<=b+1e-6));
      /* 每段（i→i+1）的變化方式原本記在 i，倒過來後那段變成從 i+1 開始，所以改記在新的那一格 */
      const rev=ins.map((f,i)=>({t:+(a+b-f.t).toFixed(4),v:f.v,e:i>0?revE(ins[i-1].e||'inout'):(f.e||'inout'),...(f.o!=null?{i:f.o}:{}),...(f.i!=null?{o:f.i}:{})}));
      if(rev.length)rev[0].e=ins[ins.length-1].e||'inout';
      l.kf[k]=[...out,...rev].sort((p,q)=>p.t-q.t);}
    return{props:ps,from:+a.toFixed(3),to:+b.toFixed(3),keys:n};}
  function stretch(l,o){o=o||{};const pct=+o.percent;if(!(pct>=10&&pct<=1000))throw new Error('百分比要在 10～1000 之間');const ps=propsOf(l,o.props);if(!ps.length)throw new Error('這個圖層沒有關鍵影格');
    let a=Infinity;for(const k of ps)for(const f of l.kf[k])a=Math.min(a,f.t);const an=o.anchor==='playhead'?C.t:o.anchor!=null&&isFinite(+o.anchor)?+o.anchor:a;
    let cut=0,mx=0;for(const k of ps){const seen=new Set();l.kf[k]=l.kf[k].map(f=>({...f,t:Math.max(0,Rt(an+(f.t-an)*pct/100))})).filter(f=>{const key=f.t.toFixed(4);if(seen.has(key)){cut++;return false;}seen.add(key);return true;}).sort((p,q)=>p.t-q.t);for(const f of l.kf[k])mx=Math.max(mx,f.t);}
    return{props:ps,anchor:+an.toFixed(3),percent:pct,merged:cut,lastKey:+mx.toFixed(3),pastEnd:mx>l.out+1e-6};}
  function rdp(P,tol){if(P.length<3)return P;const keep=new Uint8Array(P.length);keep[0]=keep[P.length-1]=1;const st=[[0,P.length-1]];
    while(st.length){const[i,j]=st.pop();let md=0,mi=-1;for(let k=i+1;k<j;k++){const u=(P[k][0]-P[i][0])/(P[j][0]-P[i][0]);const d=Math.abs(P[k][1]-(P[i][1]+(P[j][1]-P[i][1])*u));if(d>md){md=d;mi=k;}}if(md>tol&&mi>0){keep[mi]=1;st.push([i,mi],[mi,j]);}}return P.filter((_,k)=>keep[k]);}
  const TOL={x:.05,y:.05,scale:.2,rot:.1,op:.3};
  function bake(l,o){o=o||{};const ex=l.ex||{};let ps=o.props?(Array.isArray(o.props)?o.props:[o.props]).map(String):Object.keys(ex);if(!ps.length)throw new Error('這個圖層沒有表達式（可以給 props 把任何屬性每格取樣成關鍵影格）');
    const a=o.from!=null?+o.from:l.in,b=o.to!=null?+o.to:l.out;if(!(b>a))throw new Error('範圍不對');const step=1/(o.fps||C.fps);const res={};
    for(const k of ps){const S=[];for(let t=a;t<=b+1e-6;t+=step)S.push([Rt(t),val(l,k,t)]);if(S.some(s=>typeof s[1]!=='number'||!isFinite(s[1])))throw new Error('「'+k+'」不是數字，不能變成關鍵影格');
      const tol=o.tolerance!=null?+o.tolerance:(TOL[k]??.1);const K=rdp(S,tol);
      if(l.ex&&l.ex[k]){const e={...l.ex};delete e[k];if(Object.keys(e).length)l.ex=e;else delete l.ex;}
      const keep=(l.kf[k]||[]).filter(f=>f.t<a-1e-6||f.t>b+1e-6);l.kf[k]=[...keep,...K.map(([t,v])=>({t,v:+v.toFixed(4),e:'linear'}))].sort((p,q)=>p.t-q.t);res[k]=K.length;}
    return{keys:res,from:+a.toFixed(3),to:+b.toFixed(3)};}
  window.aeKeyAssist={reverse,stretch,bake,revE};
  const go=(fn,lbl)=>a=>{const l=cmdLayer(a);const r=fn(l,a);C._lbl=lbl;return r;};
  reg('key.reverse','把關鍵影格倒過來（動畫倒著播，變化方式也跟著反過來）','layer, props（不給＝全部有關鍵影格的屬性）, from, to（秒，不給＝第一格到最後一格）',go(reverse,'關鍵影格倒過來'));
  reg('key.stretch','把關鍵影格的時間拉長或壓縮（動畫變慢／變快）','layer, percent（200＝慢一倍、50＝快一倍）, anchor（first＝第一格不動、playhead、或秒數）, props',go(stretch,'拉長／壓縮動畫時間'));
  reg('key.bake','把表達式（或任何屬性）每格取樣變成關鍵影格，之後可以自己改','layer, props（不給＝所有表達式）, from, to, tolerance（誤差，越小格子越多）',go(bake,'表達式轉成關鍵影格'));
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel();const box=document.querySelector('#props .kcBox');if(!l||!box)return;
    const hasK=Object.keys(l.kf||{}).some(k=>l.kf[k]&&l.kf[k].length),hasE=l.ex&&Object.keys(l.ex).length;const w=el('div','kaBox');
    const b1=el('button','','倒過來');b1.id='bKeyRev';b1.title='整段動畫倒著播（進場變出場）';b1.disabled=!hasK;
    b1.onclick=()=>{try{const r=reverse(l);C._lbl='關鍵影格倒過來';commit();buildProps();toast('已把 '+r.keys+' 個關鍵影格倒過來');}catch(e){toast(e.message);}};
    const b2=el('button','','拉長／壓縮…');b2.id='bKeyStr';b2.title='動畫整段變慢或變快（第一格不動）';b2.disabled=!hasK;
    b2.onclick=async()=>{const v=await rabyAsk('動畫時間變成幾 %？（200＝慢一倍、50＝快一倍）','200');if(v==null)return;try{const r=stretch(l,{percent:parseFloat(v)});C._lbl='拉長／壓縮動畫時間';commit();buildProps();toast('動畫時間 '+r.percent+'%'+(r.merged?'，有 '+r.merged+' 格疊在一起被併掉':'')+(r.pastEnd?'（最後一格超過圖層結尾）':''));}catch(e){toast(e.message);}};
    const b3=el('button','','表達式變關鍵影格');b3.id='bKeyBake';b3.title='把公式算出來的動作每格記成關鍵影格，之後可以手動改';b3.disabled=!hasE;
    b3.onclick=()=>{try{const r=bake(l);C._lbl='表達式轉成關鍵影格';commit();buildProps();toast('已轉成關鍵影格：'+Object.entries(r.keys).map(([k,n])=>k+' '+n+' 格').join('、'));}catch(e){toast(e.message);}};
    w.append(row('小幫手',b1,b2),row('',b3));box.append(w);};
})();

/* v401 光芒（體積光，像動畫軟體的 Shine、Film Impact 的光線效果，做法自己寫）：l.ray={len 光線長度 %,int 強度 %,thr 只取亮處（0＝整層都發光）,col 光的顏色（''＝照原本顏色）,sx,sy 光源位置（圖層外框的 %，50,50＝中間）,an none/sweep 光源掃過/pulse 一閃一閃/burst 衝出去,p}（換新物件）。
   drawLayer 最外層包一層：畫面先存起來→清空→照常畫這層→把這層縮小（預覽 1/3、匯出 1/2）取亮的地方、上色→從光源往外放大疊很多份（lighter，越外面越淡）＝放射光線→原本畫面墊回→光線用 lighter 疊上去。
   用圖層開始後的秒數算動畫，匯出每次一樣。選了圖層、停著時畫面上有十字（光源），可以拖。 */
(function(){
  const keep=document.createElement('canvas'),A=document.createElement('canvas'),Rc=document.createElement('canvas'),T=document.createElement('canvas');
  const fitTo=(c,w,h)=>{if(c.width!==w||c.height!==h){c.width=w;c.height=h;}};
  const PRE={shine:['白色光芒',{len:45,int:120,thr:55,col:'#ffffff',sx:50,sy:50,an:'none'}],
    gold:['金色光芒',{len:55,int:140,thr:45,col:'#ffc861',sx:50,sy:50,an:'none'}],
    sun:['陽光從上面照下來',{len:70,int:110,thr:40,col:'#fff1cc',sx:50,sy:-30,an:'none'}],
    neon:['霓虹（照原本顏色）',{len:35,int:170,thr:25,col:'',sx:50,sy:50,an:'none'}],
    sweep:['光源掃過',{len:50,int:130,thr:45,col:'#ffffff',sx:50,sy:50,an:'sweep'}],
    pulse:['一閃一閃',{len:45,int:140,thr:45,col:'#ffffff',sx:50,sy:50,an:'pulse'}],
    burst:['光線衝出去（進場）',{len:90,int:180,thr:20,col:'#ffffff',sx:50,sy:50,an:'burst'}]};
  const AN={none:'不動',sweep:'光源從左掃到右',pulse:'一閃一閃',burst:'衝出去再變小'};
  const sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const hex=c=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');return m?[parseInt(m[1].slice(0,2),16),parseInt(m[1].slice(2,4),16),parseInt(m[1].slice(4),16)]:null;};
  /* 這個時間的光源位置、長度、強度 */
  function params(l,t){const G=l.ray,s=Math.max(0,t-l.in),D=Math.max(.01,l.out-l.in);let sx=G.sx??50,sy=G.sy??50,len=(G.len??45)/100,int=(G.int??120)/100;
    if(G.an==='sweep')sx=-20+140*sm(s/D);
    else if(G.an==='pulse')int*=.5+.5*(.5+.5*Math.sin(s*Math.PI*2*1.2-Math.PI/2));
    else if(G.an==='burst'){const k=sm(Math.min(1,s/.8));len*=.15+.85*k;int*=1+1.2*(1-Math.abs(2*k-1));}
    return{sx,sy,len,int};}
  function srcPt(l,P){const b=l._bb;return[b.x+(P.sx/100-.5)*b.w,b.y+(P.sy/100-.5)*b.h];}
  function rays(l,t){const b=l._bb;if(!b||!(b.w>0))return;const G=l.ray,P=params(l,t);if(P.int<=0.001||P.len<=0)return;
    const W=cv.width,H=cv.height,q=exporting?.5:.25,w=Math.max(2,Math.round(W*q)),h=Math.max(2,Math.round(H*q));
    fitTo(A,w,h);const a=A.getContext('2d',{willReadFrequently:true});a.setTransform(1,0,0,1,0,0);a.globalAlpha=1;a.globalCompositeOperation='copy';a.drawImage(cv,0,0,w,h);a.globalCompositeOperation='source-over';
    const thr=(G.thr??50)/100,col=hex(G.col);
    if(thr>0||col){const im=a.getImageData(0,0,w,h),d=im.data;for(let i=0;i<d.length;i+=4){const al=d[i+3];if(!al)continue;
      const L=(.299*d[i]+.587*d[i+1]+.114*d[i+2])/255,k=thr>0?sm((L-thr+.12)/.24):1;if(k<=0){d[i+3]=0;continue;}d[i+3]=al*k;if(col){d[i]=col[0];d[i+1]=col[1];d[i+2]=col[2];}}a.putImageData(im,0,0);}
    const sp=srcPt(l,P),px=sp[0]*q,py=sp[1]*q,n=exporting?10:8,M=1+P.len*3,N=w*h;
    /* 用浮點數自己疊（canvas 一份一份淡淡疊會因為 8 位元四捨五入出現一圈一圈的灰框）：三次放大疊加，第一次照距離變淡，後面兩次把每份之間的空隙補平 */
    const d0=a.getImageData(0,0,w,h).data;let src=new Float32Array(N*4);for(let i=0;i<N*4;i+=4){const al=d0[i+3]/255;src[i]=d0[i]*al;src[i+1]=d0[i+1]*al;src[i+2]=d0[i+2]*al;src[i+3]=al;}
    const bbOf=S=>{let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++){const r0=y*w*4;for(let x=0;x<w;x++)if(S[r0+x*4+3]>.0005){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;y1=y;}}return x1<0?null:[x0,y0,x1+1,y1+1];};
    const pass=(S,g,decay,gain)=>{const D=new Float32Array(N*4);let tw=0;const B=bbOf(S);if(!B)return D;const ws=[];for(let i=0;i<n;i++){const f=i/(n-1),wt=decay?Math.pow(1-f,2.2):1;ws.push(wt);tw+=wt;}
      for(let k=0;k<n;k++){const wk=ws[k]/tw*gain;if(wk<=1e-5)continue;const sc=Math.pow(g,k/(n-1)),is=1/sc,ya=Math.max(0,Math.floor(py+(B[1]-1-py)*sc)),yb=Math.min(h,Math.ceil(py+(B[3]+1-py)*sc)),xa=Math.max(0,Math.floor(px+(B[0]-1-px)*sc)),xb=Math.min(w,Math.ceil(px+(B[2]+1-px)*sc));
        for(let y=ya;y<yb;y++){const sy=py+(y+.5-py)*is-.5;if(sy<0||sy>h-1)continue;const y0=sy|0,fy=sy-y0,y1=Math.min(h-1,y0+1);
          const x0s=px+(.5-px)*is-.5;for(let x=xa;x<xb;x++){const sx=x0s+x*is;if(sx<0||sx>w-1)continue;const x0=sx|0,fx=sx-x0,x1=Math.min(w-1,x0+1);
            const i00=(y0*w+x0)*4,i01=(y0*w+x1)*4,i10=(y1*w+x0)*4,i11=(y1*w+x1)*4,w00=(1-fx)*(1-fy)*wk,w01=fx*(1-fy)*wk,w10=(1-fx)*fy*wk,w11=fx*fy*wk,o=(y*w+x)*4;
            D[o]+=S[i00]*w00+S[i01]*w01+S[i10]*w10+S[i11]*w11;D[o+1]+=S[i00+1]*w00+S[i01+1]*w01+S[i10+1]*w10+S[i11+1]*w11;D[o+2]+=S[i00+2]*w00+S[i01+2]*w01+S[i10+2]*w10+S[i11+2]*w11;D[o+3]+=S[i00+3]*w00+S[i01+3]*w01+S[i10+3]*w10+S[i11+3]*w11;}}}
      return D;};
    const g2=Math.pow(M,1/(n-1)),g3=Math.pow(g2,1/(n-1));
    src=pass(src,M,true,Math.min(n,P.int*2.2));src=pass(src,g2,false,1);src=pass(src,g3,false,1);
    fitTo(Rc,w,h);const r=Rc.getContext('2d');const out=r.createImageData(w,h),od=out.data;
    for(let i=0;i<N*4;i+=4){let R0=src[i],G0=src[i+1],B0=src[i+2];const mx=Math.max(R0,G0,B0);if(mx<.3)continue;if(mx>255){const ex=(mx-255)*.6;R0+=ex;G0+=ex;B0+=ex;}od[i]=R0;od[i+1]=G0;od[i+2]=B0;od[i+3]=255;}/* 不透明的加亮值（疊上去時用 lighter，黑＝不加），太亮的地方往白色溢出 */
    r.putImageData(out,0,0);}
  const on=l=>l&&l.ray&&l.type!=='camera'&&l.type!=='audio'&&!l.nul;
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fitTo(keep,cv.width,cv.height);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;let ok=false;
    try{rays(l,t0);ok=true;}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);
    if(ok&&bb&&bb.w>0){ctx.globalCompositeOperation='lighter';ctx.imageSmoothingQuality='high';ctx.drawImage(Rc,0,0,cv.width,cv.height);}ctx.restore();l._bb=bb;return r;};
  /* 光源十字（只在編輯時）*/
  const _dr=draw;draw=function(){const r=_dr.apply(this,arguments);try{const l=sel();if(on(l)&&l._bb&&!C.playing&&!exporting&&C.t>=l.in&&C.t<l.out){const p=srcPt(l,params(l,C.t)),s=Math.max(10,cv.width/90);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.lineWidth=Math.max(2,cv.width/600);ctx.strokeStyle='#000a';ctx.beginPath();ctx.arc(p[0],p[1],s*.6,0,Math.PI*2);ctx.moveTo(p[0]-s,p[1]);ctx.lineTo(p[0]+s,p[1]);ctx.moveTo(p[0],p[1]-s);ctx.lineTo(p[0],p[1]+s);ctx.stroke();
    ctx.lineWidth/=2;ctx.strokeStyle='#ffd400';ctx.stroke();ctx.restore();}}catch(e){}return r;};
  const ptOf=e=>{const rc=cv.getBoundingClientRect();return[(e.clientX-rc.left)/rc.width*C.w,(e.clientY-rc.top)/rc.height*C.h];};
  cv.addEventListener('pointerdown',e=>{if(e.button||C.playing)return;const l=sel();if(!on(l)||!l._bb||C.t<l.in||C.t>=l.out||l.ray.an==='sweep')return;const p=ptOf(e),s=srcPt(l,params(l,C.t)),rc=cv.getBoundingClientRect(),tol=12*C.w/rc.width;
    if(Math.hypot(p[0]-s[0],p[1]-s[1])>tol)return;e.preventDefault();e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);let moved=false;const b=l._bb;
    const mv=ev=>{const q=ptOf(ev);l.ray={...l.ray,sx:Math.round(((q[0]-b.x)/b.w+.5)*1000)/10,sy:Math.round(((q[1]-b.y)/b.h+.5)*1000)/10};delete l.ray.p;moved=true;draw();};
    const up=()=>{cv.removeEventListener('pointermove',mv);cv.removeEventListener('pointerup',up);if(moved){C._lbl='光芒';commit();buildProps();}};cv.addEventListener('pointermove',mv);cv.addEventListener('pointerup',up);},true);
  const num=(v,lo,hi,k)=>{const n=+v;if(!isFinite(n))throw new Error(k+' 要是數字');return Math.max(lo,Math.min(hi,n));};
  function setRay(l,a){if(!l||l.type==='camera'||l.type==='audio'||l.nul)throw new Error('這種圖層不能加光芒');a=a||{};if(a.off||a.preset==='none'){delete l.ray;return{off:true};}
    let g={...(l.ray||PRE.shine[1])};
    if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));g={...p[1],p:a.preset};}
    const M={length:['len',0,200],intensity:['int',0,400],threshold:['thr',0,95],x:['sx',-200,300],y:['sy',-200,300]};let custom=false;
    for(const k in M)if(a[k]!=null){g[M[k][0]]=num(a[k],M[k][1],M[k][2],k);custom=true;}
    if(a.color!=null){if(a.color===''||a.color==='original'||a.color==='原本'){g.col='';}else{const c=String(a.color).startsWith('#')?a.color:'#'+a.color;if(!hex(c))throw new Error('color 要是 #色碼 或 original');g.col=c.toLowerCase();}custom=true;}
    if(a.anim!=null){if(!AN[a.anim])throw new Error('anim 要是 '+Object.keys(AN).join('、'));g.an=a.anim;custom=true;}
    if(custom&&!a.preset)delete g.p;l.ray=g;return{...g};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.rays','光芒（體積光）：從光源往外放射的光線，可以只讓亮的地方發光、換光的顏色、光源掃過或一閃一閃','layer, preset（'+Object.keys(PRE).join('／')+'／none）, length（光線長度 %）, intensity（強度 %）, threshold（只取亮處 0-95，0＝整層都發光）, color（#色碼 或 original＝照原本顏色）, x, y（光源位置，圖層外框的 %，50,50＝中間）, anim（'+Object.keys(AN).join('／')+'）, off',
    a=>{a=a||{};const l=pick(a);if(!l)throw new Error('找不到圖層');const r=setRay(l,a);C._lbl='光芒';draw();return r;});
  window.aeRays={PRE,AN,setRay,params};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','rayBox');box.append(el('h4','','光芒（從光源放射的光線）'));const run=a=>{try{setRay(l,a);C._lbl='光芒';commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aeRay';s.append(new Option('不加','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.ray&&!l.ray.p)s.append(new Option('自訂','custom'));
    s.value=l.ray?(l.ray.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.ray){const R=(t,k,mn,mx,st)=>box.append(row(t,uiRange(()=>(l.ray||{})[k]??0,v=>{if(l.ray){l.ray={...l.ray,[k]:v};delete l.ray.p;C._lbl='光芒';draw();}},mn,mx,st)));
      R('光線長度','len',0,150,1);R('強度','int',0,300,1);R('只取亮處','thr',0,90,1);R('光源左右 %','sx',-100,200,1);R('光源上下 %','sy',-100,200,1);
      const c=el('input');c.type='color';c.id='aeRayCol';c.value=l.ray.col||'#ffffff';c.oninput=()=>{l.ray={...l.ray,col:c.value};delete l.ray.p;draw();};c.onchange=()=>{C._lbl='光芒';commit();buildProps();};
      const o=el('input');o.type='checkbox';o.id='aeRayOrig';o.checked=!l.ray.col;o.onchange=()=>run({color:o.checked?'original':(c.value||'#ffffff')});
      const ol=el('label');ol.style.cssText='display:flex;gap:4px;align-items:center;font-size:12px';ol.append(o,document.createTextNode('照原本顏色'));box.append(row('光的顏色',c,ol));
      const an=el('select');an.id='aeRayAn';Object.entries(AN).forEach(([k,v])=>an.append(new Option(v,k)));an.value=l.ray.an||'none';an.onchange=()=>{run({anim:an.value});an.blur();};box.append(row('動畫',an));
      box.append(el('div','hint','畫面上的黃色十字＝光源，可以拖。光線是加亮疊上去的（只會變亮）；要動起來用「動畫」，或按數值旁的碼表自己做。'));}
    const at=P.querySelector('.gltBox')||P.querySelector('.dstBox')||P.querySelector('.keyBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v407 馬賽克、網點、溶解（像動畫軟體風格化的馬賽克、彩色網點、溶解轉場）：l.pxf={k mosaic/halftone/dissolve,sz 方塊或網點大小（以 1920 寬的像素）,
   ang 網點角度,col 網點顏色（''＝照原本顏色）,bg 網點底色（''＝透明）,edge 溶解邊緣發光色（''＝不要）,fin 開頭幾秒（馬賽克變清楚／溶解出現）,fout 結尾幾秒（變馬賽克／溶解消失）,p}。
   drawLayer 最外層包一層（跟 v365 同一招）：存畫面→清空→照常畫這層→只處理外框那一塊→原本畫面墊回。溶解用固定亂數，匯出每次一樣。 */
(function(){
  const keep=document.createElement('canvas'),T=document.createElement('canvas');
  const fitTo=(c,w,h)=>{if(c.width!==w||c.height!==h){c.width=w;c.height=h;}};
  const PRE={mosaic:['馬賽克',{k:'mosaic',sz:28}],mosaicIn:['馬賽克進場（從大方塊變清楚）',{k:'mosaic',sz:80,fin:1}],mosaicOut:['馬賽克離場',{k:'mosaic',sz:80,fout:1}],
    halftone:['網點（照原本顏色）',{k:'halftone',sz:16,ang:45,col:'',bg:''}],comic:['漫畫黑網點',{k:'halftone',sz:12,ang:45,col:'#111111',bg:'#ffffff'}],
    pop:['普普紅網點',{k:'halftone',sz:20,ang:15,col:'#e8263f',bg:'#ffe9a8'}],dissolveIn:['溶解出現',{k:'dissolve',sz:6,fin:1.2,edge:'#ffb340'}],
    dissolveOut:['溶解消失',{k:'dissolve',sz:6,fout:1.2,edge:'#ffb340'}],pixelOut:['方塊溶解消失',{k:'dissolve',sz:40,fout:1,edge:''}]};
  const K={mosaic:'馬賽克',halftone:'網點',dissolve:'溶解'};
  const sm=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  const hex=c=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');return m?[parseInt(m[1].slice(0,2),16),parseInt(m[1].slice(2,4),16),parseInt(m[1].slice(4),16)]:null;};
  const hash=(a,b,c)=>{let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(c|0,2246822519);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
  /* 這個時間「效果有多強」：0＝沒有、1＝全效果。溶解時是「還看得到多少」*/
  function amt(l,t){const G=l.pxf,s=Math.max(0,t-l.in),e=Math.max(0,l.out-t);let a=1;
    if(G.fin>0&&G.fout>0){if(s<G.fin)a=1-sm(s/G.fin);else if(e<G.fout)a=sm(1-e/G.fout);else a=0;}
    else if(G.fin>0)a=s<G.fin?1-sm(s/G.fin):0;else if(G.fout>0)a=e<G.fout?sm(1-e/G.fout):0;return a;}
  function region(l){const b=l._bb;if(!b||!(b.w>0))return null;const c=Math.abs(Math.cos(b.rot*Math.PI/180)),s=Math.abs(Math.sin(b.rot*Math.PI/180)),hw=(b.w*c+b.h*s)/2+4,hh=(b.w*s+b.h*c)/2+4;
    const x0=Math.max(0,Math.floor(b.x-hw)),y0=Math.max(0,Math.floor(b.y-hh)),x1=Math.min(cv.width,Math.ceil(b.x+hw)),y1=Math.min(cv.height,Math.ceil(b.y+hh));return x1>x0&&y1>y0?{x0,y0,w:x1-x0,h:y1-y0}:null;}
  function apply(l,t){const G=l.pxf,r=region(l);if(!r)return;const a=amt(l,t),U=cv.width/1920;
    if(G.k==='mosaic'){if(a<=0)return;const bs=Math.max(1,(G.sz||28)*U*a);if(bs<1.5)return;const w=Math.max(1,Math.round(r.w/bs)),h=Math.max(1,Math.round(r.h/bs));fitTo(T,w,h);const g=T.getContext('2d');g.clearRect(0,0,w,h);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium';g.drawImage(cv,r.x0,r.y0,r.w,r.h,0,0,w,h);
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(r.x0,r.y0,r.w,r.h);ctx.imageSmoothingEnabled=false;ctx.drawImage(T,0,0,w,h,r.x0,r.y0,r.w,r.h);ctx.restore();return;}
    if(G.k==='halftone'){if(a<=0)return;const S=Math.max(3,(G.sz||16)*U),ang=(G.ang??45)*Math.PI/180,ca=Math.cos(ang),sa=Math.sin(ang);const sc=Math.max(1,Math.round(Math.max(r.w,r.h)/S*2));
      const k=sc/Math.max(r.w,r.h),w=Math.max(1,Math.round(r.w*k)),h=Math.max(1,Math.round(r.h*k));fitTo(T,w,h);const g=T.getContext('2d',{willReadFrequently:true});g.clearRect(0,0,w,h);g.drawImage(cv,r.x0,r.y0,r.w,r.h,0,0,w,h);const d=g.getImageData(0,0,w,h).data;
      const col=hex(G.col),bg=hex(G.bg),cx=r.x0+r.w/2,cy=r.y0+r.h/2,R=Math.hypot(r.w,r.h)/2+S;ctx.save();ctx.setTransform(1,0,0,1,0,0);
      /* 原本那層當形狀：底色畫在有東西的地方（照原本透明度），點畫在上面 */
      fitTo(keep2,r.w,r.h);const k2=keep2.getContext('2d');k2.globalCompositeOperation='copy';k2.drawImage(cv,r.x0,r.y0,r.w,r.h,0,0,r.w,r.h);k2.globalCompositeOperation='source-over';
      ctx.clearRect(r.x0,r.y0,r.w,r.h);if(bg){ctx.globalAlpha=a;ctx.drawImage(keep2,r.x0,r.y0);ctx.globalCompositeOperation='source-in';ctx.fillStyle=G.bg;ctx.fillRect(r.x0,r.y0,r.w,r.h);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;}
      if(a<1){ctx.globalAlpha=1-a;ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep2,r.x0,r.y0);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;}
      for(let v=-R;v<=R;v+=S)for(let u=-R;u<=R;u+=S){const x=cx+u*ca-v*sa,y=cy+u*sa+v*ca;if(x<r.x0-S||y<r.y0-S||x>r.x0+r.w+S||y>r.y0+r.h+S)continue;
        const px=Math.min(w-1,Math.max(0,Math.floor((x-r.x0)*k))),py=Math.min(h-1,Math.max(0,Math.floor((y-r.y0)*k))),i=(py*w+px)*4,al=d[i+3]/255;if(al<.02)continue;
        const L=(.299*d[i]+.587*d[i+1]+.114*d[i+2])/255,rad=S*.5*Math.SQRT2*Math.sqrt(Math.max(0,col||bg?1-L:L))*Math.sqrt(al)*a;if(rad<.3)continue;
        ctx.fillStyle=col?G.col:'rgb('+d[i]+','+d[i+1]+','+d[i+2]+')';ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();}
      ctx.globalCompositeOperation='destination-in';ctx.drawImage(keep2,r.x0,r.y0);ctx.restore();return;}
    if(G.k==='dissolve'){const vis=1-a;if(vis>=1)return;const bs=Math.max(1,(G.sz||6)*U),im=ctx.getImageData(r.x0,r.y0,r.w,r.h),d=im.data,ed=hex(G.edge),bw=.06;
      for(let y=0;y<r.h;y++){const by=Math.floor((y+r.y0)/bs);for(let x=0;x<r.w;x++){const i=(y*r.w+x)*4;if(!d[i+3])continue;const bx=Math.floor((x+r.x0)/bs);
        /* 兩層雜訊：大塊＋小點，看起來像燒開的邊 */const n=.65*hash(Math.floor(bx/6),Math.floor(by/6),l.id)+.35*hash(bx,by,l.id+7);const th=vis*(1+bw)-bw;
        if(n>th+bw){d[i+3]=0;continue;}if(ed&&n>th){const f=(n-th)/bw;d[i]=d[i]+(ed[0]-d[i])*f;d[i+1]=d[i+1]+(ed[1]-d[i+1])*f;d[i+2]=d[i+2]+(ed[2]-d[i+2])*f;}}}
      ctx.putImageData(im,r.x0,r.y0);}}
  const keep2=document.createElement('canvas');
  const on=l=>l&&l.pxf&&l.type!=='camera'&&l.type!=='audio'&&!l.nul;
  const _dl=drawLayer;drawLayer=function(l,t0){if(!on(l)||t0<l.in||t0>=l.out)return _dl.apply(this,arguments);
    fitTo(keep,cv.width,cv.height);const kx=keep.getContext('2d');kx.setTransform(1,0,0,1,0,0);kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.restore();const r=_dl.apply(this,arguments),bb=l._bb;
    try{apply(l,t0);}catch(e){}
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';ctx.globalCompositeOperation='destination-over';ctx.drawImage(keep,0,0);ctx.restore();l._bb=bb;return r;};
  const num=(v,lo,hi,k)=>{const n=+v;if(!isFinite(n))throw new Error(k+' 要是數字');return Math.max(lo,Math.min(hi,n));};
  function setPx(l,a){if(!l||l.type==='camera'||l.type==='audio'||l.nul)throw new Error('這種圖層不能加這個效果');a=a||{};if(a.off||a.preset==='none'){delete l.pxf;return{off:true};}
    let g={...(l.pxf||PRE.mosaic[1])};if(a.preset){const p=PRE[a.preset]||Object.values(PRE).find(v=>v[0]===a.preset);if(!p)throw new Error('preset 要是 '+Object.keys(PRE).join('、'));g={...p[1],p:a.preset};}
    let cu=false;if(a.kind!=null){if(!K[a.kind])throw new Error('kind 要是 mosaic、halftone、dissolve');g.k=a.kind;cu=true;}
    const M={size:['sz',1,300],angle:['ang',-180,180],settleIn:['fin',0,10],growOut:['fout',0,10]};for(const k in M)if(a[k]!=null){g[M[k][0]]=num(a[k],M[k][1],M[k][2],k);cu=true;}
    for(const[k,f]of[['color','col'],['background','bg'],['edge','edge']])if(a[k]!=null){if(a[k]===''||a[k]==='none'||a[k]==='original')g[f]='';else{const c=String(a[k]).startsWith('#')?a[k]:'#'+a[k];if(!hex(c))throw new Error(k+' 要是 #色碼 或 none');g[f]=c.toLowerCase();}cu=true;}
    if(g.k==='dissolve'&&!(g.fin>0)&&!(g.fout>0))g.fout=1;if(cu&&!a.preset)delete g.p;l.pxf=g;return{...g};}
  const pick=a=>a.layer!=null?C.layers.find(x=>x.id===+a.layer||x.name===a.layer):sel();
  reg('layer.pixelFx','馬賽克、網點、溶解（可做進場／離場：馬賽克變清楚、溶解出現或消失）','layer, preset（'+Object.keys(PRE).join('／')+'／none）, kind（mosaic／halftone／dissolve）, size（方塊或網點大小，以 1920 寬的像素）, angle（網點角度）, color、background（網點顏色、底色，none＝照原本／透明）, edge（溶解邊緣發光色，none＝不要）, settleIn（開頭幾秒）, growOut（結尾幾秒）, off',
    a=>{a=a||{};const l=pick(a);if(!l)throw new Error('找不到圖層');const r=setPx(l,a);C._lbl='馬賽克／網點／溶解';draw();return r;});
  window.aePixelFx={PRE,setPx,amt};
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!P||!l||l.type==='camera'||l.type==='audio'||l.nul)return;
    const box=el('div','pxfBox');box.append(el('h4','','馬賽克、網點、溶解'));const run=a=>{try{setPx(l,a);C._lbl='馬賽克／網點／溶解';commit();buildProps();draw();}catch(e){toast(e.message);}};
    const s=el('select');s.id='aePxf';s.append(new Option('不加','none'));Object.entries(PRE).forEach(([k,v])=>s.append(new Option(v[0],k)));if(l.pxf&&!l.pxf.p)s.append(new Option('自訂','custom'));
    s.value=l.pxf?(l.pxf.p||'custom'):'none';s.onchange=()=>{if(s.value!=='custom')run({preset:s.value});s.blur();};box.append(row('樣式',s));
    if(l.pxf){const G=l.pxf;const kd=el('select');kd.id='aePxfKind';Object.entries(K).forEach(([k,v])=>kd.append(new Option(v,k)));kd.value=G.k;kd.onchange=()=>{run({kind:kd.value});kd.blur();};box.append(row('種類',kd));
      const R=(t,k,mn,mx,st)=>box.append(row(t,uiRange(()=>(l.pxf||{})[k]??0,v=>{if(l.pxf){l.pxf={...l.pxf,[k]:v};delete l.pxf.p;C._lbl='馬賽克／網點／溶解';draw();}},mn,mx,st)));
      R(G.k==='halftone'?'網點大小':'方塊大小','sz',1,G.k==='dissolve'?80:160,1);if(G.k==='halftone')R('網點角度','ang',-90,90,1);R('開頭幾秒（變清楚／出現）','fin',0,3,.1);R('結尾幾秒（變效果／消失）','fout',0,3,.1);
      const cc=(lab,f,id)=>{const c=el('input');c.type='color';c.id=id;c.value=G[f]||'#ffffff';c.onchange=()=>run({[f==='col'?'color':f==='bg'?'background':'edge']:c.value});const n=el('button','',G[f]?'不要':'用');n.onclick=()=>run({[f==='col'?'color':f==='bg'?'background':'edge']:G[f]?'none':c.value});box.append(row(lab,c,n));};
      if(G.k==='halftone'){cc('網點顏色（不要＝照原本）','col','aePxfCol');cc('底色（不要＝透明）','bg','aePxfBg');}if(G.k==='dissolve')cc('邊緣發光','edge','aePxfEdge');
      box.append(el('div','hint','開頭／結尾秒數都是 0＝整段都有效果；只設開頭＝進場（馬賽克慢慢變清楚、溶解慢慢出現），只設結尾＝離場。按數值旁的碼表能做動畫。'));}
    const at=P.querySelector('.rayBox')||P.querySelector('.gltBox')||P.querySelector('.dstBox')||P.querySelector('.keyBox');if(at)at.parentNode.insertBefore(box,at);else P.append(box);};
})();

/* v497 慢動作補格＋時間曲線：影片圖層 `l.slow='flow'`，放慢（含時間重新對應）時背景把用到的那段補成每一格都有畫面的影片（shared/flow.js 的 rabyFlow.bake，跟剪輯同一套）。
   做好的放在 FL（檔案、範圍、每格間隔）；畫的時候最外層暫時把 l.img／l.vid 換成補好那支（每層一個元件，放在 EL，不放在圖層物件上，不然自動存檔會壞），聲音照舊用原檔。不存檔，重開會自己再做。
   時間曲線 `curve(l)`：橫的是圖層時間、直的是素材第幾秒，點可以拖、點兩下加點或刪點；斜＝快、平＝停。 */
window.aeSlow=(function(){
  const FL=[],EL=new Map(),BAD=new Map(),INF=new Map(),K=l=>l.vfile?l.vfile.name+'|'+l.vfile.size+'|'+l.vfile.lastModified:'';let job=null,tm=0;
  const on=l=>!!(l&&l.slow==='flow'&&l.vid&&l.vfile),fr=()=>1/(C.fps||30),wait=t=>new Promise(r=>setTimeout(r,t));
  async function info(l){const k=K(l);if(!INF.has(k)){const u=URL.createObjectURL(l.vfile);const I=await rabyVid.info(u);INF.set(k,{I,url:u,f:I.N>1?(I.N-1)/(I.T[I.N-1]-I.T[0]):1});}return INF.get(k);}
  /* 用到素材的哪一段、最慢的地方每一格走多少 */
  function need(l){const n=Math.max(1,Math.round((l.out-l.in)/fr())),D=l.mdur||0;let a=1e9,b=0,st=1e9,p=null;for(let i=0;i<=n;i++){const v=Math.max(0,Math.min(D,aeVT(l,l.in+i*fr())));a=Math.min(a,v);b=Math.max(b,v);if(p!=null){const d=Math.abs(v-p);if(d>1e-4)st=Math.min(st,d);}p=v;}if(st>1e8||b-a<1e-3)return null;const q=INF.get(K(l)),src=q?1/q.f:1/30;st=Math.max(st,src/12,(b-a)/2400);return st<src*.97||!q?{a,b,st}:null;}
  function find(l){const n=need(l);if(!n)return null;const k=K(l);let g=null;for(const f of FL)if(f.k===k&&f.a<=n.a+1e-3&&f.b>=n.b-1e-3&&f.st<=n.st*1.03&&(!g||f.st>g.st))g=f;return g;}
  const bk=l=>{const n=need(l);return n?[K(l),n.a.toFixed(3),n.b.toFixed(3),n.st.toFixed(6)].join():'';};
  const nat=v=>{try{Object.defineProperty(v,'naturalWidth',{get:()=>v.videoWidth,configurable:true});Object.defineProperty(v,'naturalHeight',{get:()=>v.videoHeight,configurable:true});}catch(e){}};
  function elOf(l,fast){const f=find(l),id=l.id+(fast?'|x':'');let q=EL.get(id);if(!f){if(q&&!fast){q.e.removeAttribute('src');EL.delete(id);}return null;}if(q&&q.url===f.url)return q;if(q)q.e.removeAttribute('src');
    const e=fast&&window.rabyVid?rabyVid.el():document.createElement('video');e.muted=true;e.playsInline=true;e.preload='auto';q={e,url:f.url,st:f.st,ok:false};q.p=new Promise(r=>{e.onloadeddata=()=>{nat(e);q.ok=true;r();if(!fast&&!C.playing&&!exporting)draw();};e.onerror=r;setTimeout(r,8000);});if(!fast)e.addEventListener('seeked',()=>{if(!C.playing&&!window.__aeExpSeek)draw();});e.src=f.url;EL.set(id,q);return q;}
  /* 匯出每一格：把補好那支跳到對的時間；回傳 true＝原檔不用跳 */
  async function prep(l,v){if(!on(l))return false;const q=elOf(l,true);if(!q)return false;await q.p;if(!q.ok)return false;const e=q.e,t=Math.max(0,Math.min((l.mdur||0)-.005,v+q.st*.45));if(Math.abs(e.currentTime-t)<1e-5&&!e.seeking&&e.readyState>=2)return true;await new Promise(r=>{let d=0;const fin=()=>{if(!d){d=1;e.removeEventListener('seeked',fin);r();}};e.addEventListener('seeked',fin);e.currentTime=t;setTimeout(fin,4000);});return true;}
  const free=()=>{for(const[k,q]of EL)if(k.endsWith('|x')){q.e.removeAttribute('src');EL.delete(k);}};
  function sync(){if(AE_CTX.length)return;const E=[];aeWalk(e=>{if(on(e.l))E.push(e);},C.t);for(const{l,t,on:act,rt}of E){const q=elOf(l);if(!q||!q.ok)continue;const e=q.e,w=Math.max(0,Math.min((l.mdur||0)-.005,aeVT(l,t)+q.st*.45)),sp=aeRate(l,t)*rt;if(C.playing&&act&&sp>0){if(Math.abs(e.playbackRate-sp)>.02)try{e.playbackRate=sp;}catch(x){}if(e.paused){e.currentTime=w;e.play().catch(()=>{});}else if(Math.abs(e.currentTime-w)>.25*Math.max(.2,sp))e.currentTime=w;}else{if(!e.paused)e.pause();if(act&&!e.seeking&&Math.abs(e.currentTime-w)>q.st*.5)e.currentTime=w;}}}
  const _d=draw;draw=function(){if(!exporting&&!window.__aeExpSeek)sync();return _d.apply(this,arguments);};
  const _dl=drawLayer;drawLayer=function(l){if(!on(l))return _dl.apply(this,arguments);const q=EL.get(l.id+(window.__aeExpSeek?'|x':''));if(!q||!q.ok||q.e.readyState<2||!find(l))return _dl.apply(this,arguments);const v=l.vid,m=l.img;l.vid=l.img=q.e;try{return _dl.apply(this,arguments);}finally{l.vid=v;l.img=m;}};
  const _ps=pause;pause=function(){const r=_ps.apply(this,arguments);for(const q of EL.values())if(q.e.pause&&!q.e.paused)q.e.pause();return r;};
  async function todo(){const L=[];for(const l of aeAll()){if(!on(l))continue;try{await info(l);}catch(e){BAD.set(K(l),'這支影片的格式不能補格，請先用剪輯匯出成 MP4');continue;}if(need(l)&&!find(l)&&!BAD.has(bk(l)))L.push(l);}return L;}
  async function bake(l,o){const n=need(l),q=await info(l),k=K(l),r=await rabyFlow.bake({url:q.url,info:q.I,dur:l.mdur,a:n.a,b:n.b,step:n.st,...o});FL.push({k,a:n.a,b:n.b,st:n.st,url:r.url});const old=FL.slice(0,-1).filter(f=>!aeAll().some(x=>on(x)&&find(x)===f));while(old.length>5){const f=old.shift();FL.splice(FL.indexOf(f),1);URL.revokeObjectURL(f.url);}}
  const state=l=>{if(!on(l))return'';const b=BAD.get(K(l))||BAD.get(bk(l));if(b)return b;if(!need(l))return'速度沒有放慢到需要補格';if(find(l))return'已補好';return job&&job.id===l.id?'補格中 '+Math.round(job.p*100)+'%，可以先繼續做':'等一下就會開始補格';};
  const show=()=>{const l=sel(),e=document.querySelector('#props .flSt');if(l&&e)e.textContent=state(l);};
  async function run(){if(job)return;for(;;){const L=await todo();if(job||!L.length)break;const l=L[0],k=bk(l);job={id:l.id,p:0};show();try{await bake(l,{idle:async()=>{while(C.playing||exporting)await wait(150);},onP:p=>{if(job)job.p=p;show();},cancelled:()=>{const x=aeAll().find(y=>y.id===l.id);return!x||!on(x)||bk(x)!==k;}});}catch(e){if(e.message!=='cancel'){BAD.set(k,'補格沒有成功：'+e.message);console.warn('補格',e);}}finally{job=null;show();}if(!exporting)draw();}}
  const kick=()=>{clearTimeout(tm);tm=setTimeout(()=>{if(aeAll().some(on))run().catch(e=>console.warn(e));},700);};
  const _c=commit;commit=function(){const r=_c.apply(this,arguments);kick();return r;};
  /* 匯出前先補完；補好那支匯出時用依序解碼 */
  const _e=rabyFast.encode;rabyFast.encode=async function(o){if(!exporting||!aeAll().some(on))return _e.apply(this,arguments);try{while(job)await wait(60);const L=await todo();let k=0;for(const l of L){try{await bake(l,{cancelled:o.cancelled,onP:p=>o.onProgress&&o.onProgress((k+p)/L.length*.5)});}catch(e){if(e.message==='cancel')throw e;BAD.set(bk(l),'補格沒有成功：'+e.message);}k++;}return await _e.call(this,L.length&&o.onProgress?{...o,onProgress:p=>o.onProgress(.5+p*.5)}:o);}finally{free();}};
  function set(l,v){if(!l||!l.vid)throw new Error('先選一個影片圖層');if(v)l.slow='flow';else delete l.slow;C._lbl=v?'慢動作補格':'不補格';}
  function check(l){const c=el('input');c.type='checkbox';c.id='aeSlow';c.checked=l.slow==='flow';c.onchange=()=>{set(l,c.checked);commit();refresh();if(c.checked&&INF.has(K(l))&&!need(l))toast('把速度調慢就會自動補格');};const b=el('label','');b.title='放慢時自動算出中間的畫面，不會一格一格停。在背景做，匯出一定會先做完。動作太快、互相遮住的邊緣可能有一點糊';b.append(c,' 慢動作補格（放慢也順）');const d=el('div'),s=el('div','flSt',state(l));s.style.cssText='font-size:11px;color:var(--mut);margin:0 0 4px';d.append(row('',b),s);return d;}
  /* 時間曲線 */
  function curve(l){const box=el('div','trBox'),c=el('canvas');c.style.cssText='width:100%;height:130px;display:block;background:var(--field);border-radius:8px;touch-action:none;cursor:crosshair';c.title='橫：圖層時間；直：素材第幾秒。拖點改快慢，點兩下加點或刪點（斜＝快、平＝停、往下＝倒帶）';const q=el('input');q.type='checkbox';q.id='aeTrS';q.checked=!!l.trS;const lb=el('label','');lb.append(q,' 快慢平順變化');q.onchange=()=>{if(q.checked)l.trS=true;else delete l.trS;C._lbl='時間曲線';commit();paint();draw();};box.append(c,row('',lb));
    const M=10,D=()=>Math.max(.1,aeLen(l)||1),X=t=>M+(t-l.in)/(l.out-l.in)*(c.clientWidth-2*M),Y=v=>c.clientHeight-M-v/D()*(c.clientHeight-2*M),T=x=>l.in+(x-M)/(c.clientWidth-2*M)*(l.out-l.in),V=y=>(c.clientHeight-M-y)/(c.clientHeight-2*M)*D();
    function paint(){const w=c.clientWidth,h=c.clientHeight;if(!w)return;const r=devicePixelRatio||1;c.width=w*r;c.height=h*r;const g=c.getContext('2d');g.scale(r,r);const cs=getComputedStyle(document.body);g.strokeStyle='rgba(255,255,255,.09)';g.beginPath();for(let i=0;i<=4;i++){const y=M+(h-2*M)*i/4,x=M+(w-2*M)*i/4;g.moveTo(M,y);g.lineTo(w-M,y);g.moveTo(x,M);g.lineTo(x,h-M);}g.stroke();g.strokeStyle='#ff5c5c';g.beginPath();g.moveTo(X(C.t),0);g.lineTo(X(C.t),h);g.stroke();
      g.strokeStyle=cs.getPropertyValue('--acc')||'#d291ff';g.lineWidth=2;g.beginPath();for(let x=M;x<=w-M;x+=1.5){const y=Y(aeVT(l,T(x)));x===M?g.moveTo(x,y):g.lineTo(x,y);}g.stroke();g.fillStyle='#fff';for(const k of l.tr||[]){g.beginPath();g.arc(X(k.t),Y(k.v),4.5,0,7);g.fill();}}
    const pos=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.clientWidth/r.width,(e.clientY-r.top)*c.clientHeight/r.height];},hit=(x,y)=>(l.tr||[]).findIndex(k=>Math.hypot(X(k.t)-x,Y(k.v)-y)<(window.rabyTch?18:9));let last=0,lp=[0,0];
    c.onpointerdown=e=>{e.preventDefault();e.stopPropagation();const[x,y]=pos(e),n=performance.now();let i=hit(x,y);const dbl=n-last<420&&Math.hypot(x-lp[0],y-lp[1])<8;last=n;lp=[x,y];if(dbl){last=0;C._lbl='時間曲線';if(i>=0){if(l.tr.length<3){toast('至少要留兩個點');return;}l.tr=l.tr.filter((_,j)=>j!==i);}else l.tr=[...l.tr,{t:T(x),v:clamp(V(y),0,D())}].sort((a,b)=>a.t-b.t);commit();paint();draw();return;}
      if(i<0){C.t=clamp(T(x),0,C.dur);draw();paint();return;}let mv=false;c.setPointerCapture(e.pointerId);const o=l.tr;c.onpointermove=m=>{const[a,b]=pos(m);if(!mv&&Math.hypot(a-x,b-y)<2)return;mv=true;const g=fr(),lo=i?o[i-1].t+g:l.in,hi=i<o.length-1?o[i+1].t-g:l.out;let t=clamp(T(a),lo,Math.max(lo,hi));t=Math.round(t/g)*g;l.tr=o.map((k,j)=>j===i?{...k,t,v:clamp(V(b),0,D())}:k);paint();draw();};c.onpointerup=c.onpointercancel=()=>{c.onpointermove=c.onpointerup=c.onpointercancel=null;if(mv){C._lbl='時間曲線';commit();}};};
    requestAnimationFrame(paint);new ResizeObserver(paint).observe(c);return box;}
  const _tr=CMDS['layer.timeRemap'].run;CMDS['layer.timeRemap'].run=a=>{const r=_tr(a||{});if(a&&a.smooth!=null){const l=cmdLayer(a);if(a.smooth)l.trS=true;else delete l.trS;}return r;};CMDS['layer.timeRemap'].params+=', smooth（true＝快慢平順變化）';
  reg('layer.smoothSlow','慢動作補格：影片放慢時算出中間的畫面，不會一頓一頓','layer, on（false＝不要）',a=>{const l=cmdLayer(a||{});set(l,(a||{}).on!==false);return{state:state(l)};});
  return{prep,state,check,curve,run,todo,find,list:FL,busy:()=>job};
})();
/* v506 中心點（像動畫軟體的錨點）：圖層轉、放大、彈出、翻轉都繞著這一點。l.ax、l.ay＝離圖層正中間多遠（畫面寬 %，圖層沒放大、沒轉之前），可以做關鍵影格；0＝正中間。
   l.x、l.y 是「中心點」在畫面上的位置（跟專業動畫軟體一樣）；最外面這層 state() 換算回圖層正中間（s.x、s.y），所以遮罩、選取框、效果、追蹤全部不用改。
   s.px、s.py＝中心點的位置，s.A＝[ax,ay]；重複排列改了 rot／sc 之後要叫 aeAnc.fix(s) 重算。 */
(function(){
  const fix=(s,abs)=>{const r=s.rot*Math.PI/180,k=s.sc,[a,b]=s.A,dx=(Math.cos(r)*a-Math.sin(r)*b)*k,dy=(Math.sin(r)*a+Math.cos(r)*b)*k*C.w/C.h;
      if(abs){s.x=s.px-dx;s.y=s.py-dy;}else{const ox=s.x-s.cx0,oy=s.y-s.cy0;s.px+=ox;s.py+=oy;s.x=s.px-dx;s.y=s.py-dy;}s.cx0=s.x;s.cy0=s.y;return s;},
    at=s=>{if(s.A){s.x=s.px;s.y=s.py;}return s;};
  const _s=state;state=function(l,t){const s=_s.apply(this,arguments);if(!l||l.type==='camera')return s;const a=+val(l,'ax',t)||0,b=+val(l,'ay',t)||0;if(!a&&!b)return s;s.A=[a,b];s.px=s.x;s.py=s.y;return fix(s,true);};
  const ok=l=>l&&!/^(camera|audio)$/.test(l.type)&&!l.nul;
  /* 圖層沒放大、沒轉之前的寬高（畫面寬 %）：用畫出來的外框反推，這個時間看不到就叫人移播放頭 */
  function box(l,old){if(!old||!l._bb)draw();/* 剛改過大小還沒重畫時，舊的外框不能用 */const b=l._bb,s=state(l,C.t);if(!b||!(s.sc>0))throw new Error('播放頭要在看得到「'+l.name+'」的地方');return{w:b.w/s.sc/C.w*100,h:b.h/s.sc/C.w*100};}
  /* 改中心點，圖層不會跑掉（把 x、y 補回來；位置有關鍵影格時每一格都補）；keep:false＝中心點貼到原本的位置，圖層會移 */
  function set(l,ax,ay,keep){const a0=+val(l,'ax',C.t)||0,b0=+val(l,'ay',C.t)||0,da=ax-a0,db=ay-b0;setProp(l,'ax',+ax.toFixed(3));setProp(l,'ay',+ay.toFixed(3));if(keep===false||(!da&&!db))return;
    const anim=['ax','ay'].some(k=>l.kf[k]&&l.kf[k].length),sh=t=>{const r=(+val(l,'rot',t)||0)*Math.PI/180,k=(+val(l,'scale',t)||0)/100;return[(Math.cos(r)*da-Math.sin(r)*db)*k,(Math.sin(r)*da+Math.cos(r)*db)*k*C.w/C.h];};
    ['x','y'].forEach((k,j)=>{if(anim){const v=val(l,k,C.t);setProp(l,k,+(v+sh(C.t)[j]).toFixed(3));return;}const q=l.kf[k];if(q&&q.length)l.kf[k]=q.map(f=>({...f,v:+(f.v+sh(f.t)[j]).toFixed(3)}));else l[k]=+(l[k]+sh(C.t)[j]).toFixed(3);});
    /* 跟著它的圖層也不要跳 */C.layers.forEach(c=>{if(c.par!==l.id||!c.parRef)return;const R=c.parRef,r=R.rot*Math.PI/180,k=R.sc;c.parRef={...R,x:R.x+(Math.cos(r)*da-Math.sin(r)*db)*k,y:R.y+(Math.sin(r)*da+Math.cos(r)*db)*k*C.w/C.h};});}
  const POS={tl:[0,0],t:[.5,0],tr:[1,0],l:[0,.5],c:[.5,.5],r:[1,.5],bl:[0,1],b:[.5,1],br:[1,1]},NM={tl:'左上',t:'上面中間',tr:'右上',l:'左邊中間',c:'正中間',r:'右邊中間',bl:'左下',b:'下面中間',br:'右下'};
  function place(l,o){if(!ok(l))throw new Error('這種圖層沒有中心點');let u,v;if(o.pos!=null){const k=POS[o.pos]?o.pos:Object.keys(NM).find(k=>NM[k]===o.pos);if(!k)throw new Error('pos 可用：'+Object.keys(NM).map(k=>k+' '+NM[k]).join('、'));[u,v]=POS[k];}
    else if(o.x!=null||o.y!=null){u=o.x!=null?+o.x/100:.5;v=o.y!=null?+o.y/100:.5;}else throw new Error('要給 pos 或 x、y');if(!isFinite(u)||!isFinite(v))throw new Error('x、y 要是數字');const b=u===.5&&v===.5?{w:0,h:0}:box(l);set(l,(u-.5)*b.w,(v-.5)*b.h,o.keep);return{ax:val(l,'ax',C.t),ay:val(l,'ay',C.t),x:val(l,'x',C.t),y:val(l,'y',C.t)};}
  window.aeAnc={fix,at,set,place,box};
  reg('layer.anchor','設定圖層的中心點（轉、放大、彈出時繞著哪一點），圖層不會跑掉','layer, pos（tl 左上／t／tr／l／c 正中間／r／bl 左下／b／br）或 x、y（圖層外框的 %，0-100，可以超出外框）, keep（false＝圖層跟著移）',a=>{const r=place(cmdLayer(a),a);C._lbl='中心點';return r;});
  /* ---- 畫面上：十字＝中心點 ---- */
  const tool=()=>window.aeCompact&&aeCompact.now&&aeCompact.now()==='anc';
  const _d=draw;draw=function(){const r=_d.apply(this,arguments);const l=sel();if(!ok(l)||C.playing||exporting||!l._bb)return r;const s=state(l,C.t);if(!s.A&&!tool())return r;const K=C.w/Math.max(1,cv.getBoundingClientRect().width||C.w),x=(s.A?s.px:s.x)/100*C.w,y=(s.A?s.py:s.y)/100*C.h,q=6*K;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);for(const[c,w]of[['#000a',3.4],['#ffb03a',1.6]]){ctx.strokeStyle=c;ctx.lineWidth=w*K;ctx.beginPath();ctx.arc(x,y,q,0,7);ctx.moveTo(x-q*2,y);ctx.lineTo(x-q*.5,y);ctx.moveTo(x+q*.5,y);ctx.lineTo(x+q*2,y);ctx.moveTo(x,y-q*2);ctx.lineTo(x,y-q*.5);ctx.moveTo(x,y+q*.5);ctx.lineTo(x,y+q*2);ctx.stroke();}ctx.restore();return r;};
  addEventListener('pointerdown',e=>{if(e.target!==cv||e.button||exporting||C.playing||!tool())return;const l=sel();if(!ok(l))return;e.preventDefault();e.stopImmediatePropagation();if(l.lock)return toast('這個圖層鎖住了');if(C.t<l.in||C.t>=l.out||!l._bb)return toast('播放頭要在看得到這個圖層的地方');
    const r0=cv.getBoundingClientRect(),st=state(l,C.t),b={w:l._bb.w/st.sc,h:l._bb.h/st.sc},cx=st.x/100*C.w,cy=st.y/100*C.h,rr=st.rot*Math.PI/180,snap=JSON.stringify([l.kf,l.x,l.y,l.ax||0,l.ay||0,C.layers.filter(c=>c.par===l.id).map(c=>[c.id,c.parRef])]);let ch=false;
    const mv=ev=>{const X=(ev.clientX-r0.left)/r0.width*C.w-cx,Y=(ev.clientY-r0.top)/r0.height*C.h-cy;let a=(X*Math.cos(rr)+Y*Math.sin(rr))/st.sc,c=(-X*Math.sin(rr)+Y*Math.cos(rr))/st.sc;
      if(!(ev.ctrlKey||ev.metaKey)){const tol=10*C.w/r0.width/st.sc,n=Object.values(POS).map(p=>[(p[0]-.5)*b.w,(p[1]-.5)*b.h]).map(p=>[Math.hypot(p[0]-a,p[1]-c),p]).sort((p,q)=>p[0]-q[0])[0];if(n[0]<tol)[a,c]=n[1];}
      const[kf,x,y,ax,ay,kids]=JSON.parse(snap);Object.assign(l,{kf,x,y,ax,ay});kids.forEach(([id,R])=>{const k=C.layers.find(q=>q.id===id);if(k)k.parRef=R;});set(l,a/C.w*100,c/C.w*100);ch=true;draw();};
    const up=()=>{removeEventListener('pointermove',mv,true);removeEventListener('pointerup',up,true);if(ch){C._lbl='中心點';commit();buildProps();}};addEventListener('pointermove',mv,true);addEventListener('pointerup',up,true);mv(e);},true);
  /* ---- 屬性面板：九宮格 ---- */
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),P=$('#props');if(!l)return;const lab=[...P.querySelectorAll('.srow>label')],ra=lab.find(x=>x.textContent==='中心點左右'),rb=lab.find(x=>x.textContent==='中心點上下');if(!ra)return;
    if(!ok(l)){ra.parentNode.remove();rb&&rb.parentNode.remove();return;}
    const g=el('span','ancG');Object.keys(POS).forEach(k=>{const b=el('button');b.type='button';b.title=NM[k];b.setAttribute('aria-label',NM[k]);b.dataset.anc=k;b.onclick=()=>{try{place(l,{pos:k});C._lbl='中心點';commit();buildProps();}catch(e){toast(e.message);}};g.append(b);});
    const mark=()=>{let b;try{b=l._bb?box(l,1):null;}catch(e){}g.querySelectorAll('button').forEach(q=>{const p=POS[q.dataset.anc],a=+val(l,'ax',C.t)||0,c=+val(l,'ay',C.t)||0;q.classList.toggle('on',b?Math.hypot(a-(p[0]-.5)*b.w,c-(p[1]-.5)*b.h)<.15:!a&&!c&&q.dataset.anc==='c');});};mark();upd.push(mark);
    const t=el('button','','在畫面上拖');t.type='button';t.id='ancTool';t.title='中心點工具（Y）：把十字拖到要繞著轉的地方，圖層不會跑掉';t.onclick=()=>window.aeCompact&&aeCompact.tool('anc');const r=row('中心點',g,t);r.classList.add('ancRow');r.title='轉、放大、彈出、翻轉都繞著這一點';ra.parentNode.before(r);};
})();

/* v531 貼到四個角（跟剪輯 v530 同一套，追蹤和畫法在 shared/planar.js）：l.cpin={q:[左上,右上,右下,左下],m,q0,tr,skip,r,f}（換新物件；l.pin 是操控點，不一樣）。
   q＝下面那個影片圖層「素材畫面」裡的位置（0-1），m＝那個圖層的 id（切開過就認同一個檔案），下面沒有影片時 m＝null，q 照整個畫面算。
   畫：先把這層「正正地」畫在清空的畫面上（位置、縮放、旋轉不算，放大到剛好填滿畫面，所以文字、形狀、預合成、效果、遮罩、逐字動畫都能用），剪下它的外框，再照四個角變形貼回去。 */
(function(){
  const isVid=l=>l&&l.vid&&l.type==='image',can=l=>l&&!['camera','audio','particles'].includes(l.type)&&!l.nul&&!l.adj&&!l.flr;
  const fk=l=>l.vfile?l.vfile.name+'|'+l.vfile.size:'';
  function under(l,t,m){if(m==null)return null;const L=C.layers;let k=L.find(q=>q.id===m);const key=k?fk(k):l.cpin&&l.cpin.mf;const S=L.filter(q=>q!==l&&isVid(q)&&(q.id===m||key&&fk(q)===key));if(!S.length)return null;const d=q=>t<q.in?q.in-t:t>=q.out?t-q.out+1e-6:0;return S.sort((a,b)=>d(a)-d(b)||(a.id===m?-1:1))[0];}
  const vt=(L,t)=>aeVT(L,clamp(t,L.in,L.out-1e-4)),map=(L,t)=>aeTrackTools.mapAt(L,clamp(t,L.in,L.out-1e-4)),homoAt=(l,B,t)=>B?rabyPlanar.at(l.cpin,vt(B,t),B.slow==='flow'):null,R5=q=>q.map(p=>[+p[0].toFixed(5),+p[1].toFixed(5)]);
  /* 那一刻四點（目前 C.w×C.h 的像素） */
  function quadAt(l,t){const B=under(l,t,l.cpin.m),H=homoAt(l,B,t),q=H?l.cpin.q.map(p=>rabyPlanar.ap(H,p[0],p[1])):l.cpin.q;if(!B)return q.map(p=>[p[0]*C.w,p[1]*C.h]);const m=map(B,t);return q.map(p=>m.toScr(p[0],p[1]));}
  function fromScr(l,t,pts){const B=under(l,t,l.cpin.m);if(!B)return pts.map(p=>[p[0]/C.w,p[1]/C.h]);const m=map(B,t),H=homoAt(l,B,t),I=H&&rabyPlanar.inv(H);return pts.map(p=>{const u=m.toSrc(p[0],p[1]);return I?rabyPlanar.ap(I,u[0],u[1]):u;});}
  const here=l=>clamp(C.t,l.in,l.out-1e-3);
  function pin(l,o){o=o||{};if(!can(l))throw new Error('這種圖層不能貼到四個角（文字、圖片、影片、形狀、預合成可以）');if(o.off){delete l.cpin;return null;}const t=here(l);
    if(!l.cpin||o.corners){const B=l.cpin?under(l,t,l.cpin.m):aeTrackTools.videoUnder(l,t);let s=o.corners;if(s){if(!Array.isArray(s)||s.length!==4||!s.flat().every(v=>isFinite(+v)))throw new Error('corners 要是四個 [x,y]（畫面 %，左上、右上、右下、左下）');s=s.map(p=>[p[0]/100*C.w,p[1]/100*C.h]);}
      else{const b=l._bb||{x:C.w/2,y:C.h/2,w:C.w*.4,h:C.h*.4},k=Math.min(1,C.w*.55/b.w,C.h*.55/b.h),w=b.w*k/2,h=b.h*k/2,x=clamp(b.x,w,C.w-w),y=clamp(b.y,h,C.h-h);s=[[x-w,y-h],[x+w,y-h],[x+w,y+h],[x-w,y+h]];}
      if(!rabyPlanar.convex(s))throw new Error('四個角的順序不對或交叉了（左上、右上、右下、左下）');const old=l.cpin,n={r:0,f:0,fit:l.type==='text'?'contain':l.type==='image'?'cover':'fill',...(old||{m:B?B.id:null,mf:B?fk(B):''})};l.cpin=n;try{n.q=R5(fromScr(l,t,s));}catch(e){l.cpin=old;throw e;}}
    if(o.radius!=null)l.cpin={...l.cpin,r:clamp(+o.radius||0,0,50)};if(o.fit){if(!['fill','cover','contain'].includes(o.fit))throw new Error('fit 要是 fill、cover、contain');l.cpin={...l.cpin,fit:o.fit};}if(o.soft!=null)l.cpin={...l.cpin,f:clamp(+o.soft||0,0,50)};return l.cpin;}
  let job=null;
  async function follow(l,o){o=o||{};if(!l||!l.cpin)throw new Error('先按「貼到四個角」，把四個角拖到要貼的地方');if(job)throw new Error('正在跟，等它做完或按「停止」');const t=here(l),B=under(l,t,l.cpin.m);if(!B||t<B.in||t>=B.out)throw new Error('播放頭的位置下面沒有影片可以跟');
    const H=homoAt(l,B,t),q0=R5(H?l.cpin.q.map(p=>rabyPlanar.ap(H,p[0],p[1])):l.cpin.q),id=l.id,J=job={stop:false};
    try{const a=Math.max(l.in,B.in),z=Math.min(l.out,B.out)-1e-3;let s0=Infinity,s1=-Infinity;for(let i=0;i<=40;i++){const s=vt(B,a+(z-a)*i/40);s0=Math.min(s0,s);s1=Math.max(s1,s);}
      const r=await rabyPlanar.follow({url:B.vid.currentSrc||B.vid.src,dur:B.mdur,s0,s1,sref:vt(B,t),quad:q0,onProgress:o.onProgress,stop:()=>J.stop||!C.layers.some(q=>q.id===id&&q.cpin)}),k=C.layers.find(q=>q.id===id);k.cpin={...k.cpin,q0,q:q0,skip:r.skip,tr:r.tr};
      const at=s=>{if(s==null)return null;for(let u=a;u<=z;u+=1/30)if(B.rev?vt(B,u)<=s:vt(B,u)>=s)return+u.toFixed(2);return null;},L=r.lost.map(at);if(B.rev)L.reverse();return{frames:r.frames,total:r.total,lostBefore:L[0],lostAfter:L[1]};
    }finally{job=null;}}
  /* 畫 */
  let FLAT=null;const _st=state;state=function(l,t){const s=_st.apply(this,arguments);if(FLAT&&FLAT.id===l.id){s.x=50;s.y=50;s.rot=0;s.sc=FLAT.k;delete s.A;}return s;};
  const pool=[],K=new Map();let depth=0;const get=()=>{const c=pool[depth]||(pool[depth]=document.createElement('canvas'));if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height;}return c;};
  const _dl=drawLayer;drawLayer=function(l,t0,ri){if(!l||!l.cpin||FLAT&&FLAT.id===l.id)return _dl.apply(this,arguments);if(t0<l.in||t0>=l.out)return;const W=cv.width,H=cv.height,keep=get(),kx=keep.getContext('2d');depth++;kx.globalCompositeOperation='copy';kx.drawImage(cv,0,0);kx.globalCompositeOperation='source-over';
    const prev=FLAT,bm=l.bm,clr=()=>{ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);ctx.restore();};let b=null;
    try{l.bm=undefined;for(let i=0;i<2;i++){FLAT={id:l.id,k:K.get(l.id)||1};clr();l._bb=null;_dl.apply(this,arguments);b=l._bb;if(!b||!(b.w>1&&b.h>1))break;/* 放大（縮小）到剛好填滿畫面，貼上去才清楚 */const g=Math.min(C.w*.98/b.w,C.h*.98/b.h);if(g>.97&&g<1.35)break;K.set(l.id,FLAT.k*g/1.1);if(K.size>200)K.clear();}}
    finally{FLAT=prev;if(bm===undefined)delete l.bm;else l.bm=bm;depth--;}
    const put=f=>{ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.filter='none';f();ctx.restore();};let F=null;
    if(b&&b.w>1&&b.h>1){const q=quadAt(l,t0).map(p=>[p[0]*W/C.w,p[1]*H/C.h]),x=Math.max(0,Math.round((b.x-b.w/2)*W/C.w)),y=Math.max(0,Math.round((b.y-b.h/2)*H/C.h)),w=Math.min(W-x,Math.round(b.w*W/C.w)),h=Math.min(H-y,Math.round(b.h*H/C.h)),S=pool[90]||(pool[90]=document.createElement('canvas'));S.width=Math.max(1,w);S.height=Math.max(1,h);S.getContext('2d').drawImage(cv,x,y,w,h,0,0,w,h);const B=under(l,t0,l.cpin.m);F=rabyPlanar.draw(S,w,h,W,H,q,{...l.cpin,A:rabyPlanar.aspect(l.cpin.q,B?B.img.naturalWidth||16:C.w,B?B.img.naturalHeight||9:C.h)});
      const xs=q.map(p=>p[0]*C.w/W),ys=q.map(p=>p[1]*C.h/H),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);l._bb={x:(x0+x1)/2,y:(y0+y1)/2,w:x1-x0,h:y1-y0,rot:0};}
    put(()=>{ctx.globalCompositeOperation='copy';ctx.drawImage(keep,0,0);ctx.globalCompositeOperation=bm||'source-over';if(F)ctx.drawImage(F,0,0);});};
  /* 畫面上的四個角 */
  const show=()=>{const l=sel();return l&&l.cpin&&!C.playing&&!exporting&&C.t>=l.in&&C.t<l.out&&!l.hid?l:null;};
  const _dr=draw;draw=function(){const r=_dr.apply(this,arguments),l=depth||AE_CTX.length?null:show();if(!l)return r;const q=quadAt(l,C.t),sx=cv.width/C.w,u=cv.width/Math.max(1,cv.getBoundingClientRect().width||cv.width);ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.lineWidth=1.5*u;ctx.strokeStyle='#ffd400';ctx.beginPath();q.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](p[0]*sx,p[1]*sx));ctx.closePath();ctx.stroke();
    q.forEach(p=>{ctx.beginPath();ctx.arc(p[0]*sx,p[1]*sx,6*u,0,7);ctx.fillStyle='rgba(0,0,0,.35)';ctx.fill();ctx.stroke();ctx.fillStyle='#ffd400';ctx.fillRect(p[0]*sx-1.2*u,p[1]*sx-1.2*u,2.4*u,2.4*u);});ctx.restore();return r;};
  addEventListener('pointerdown',e=>{if(e.target!==cv||e.button||e.shiftKey||e.ctrlKey)return;const l=show();if(!l||l.lock||job)return;const r=cv.getBoundingClientRect(),S=ev=>[(ev.clientX-r.left)/r.width*C.w,(ev.clientY-r.top)/r.height*C.h],p0=S(e),q0=quadAt(l,C.t);let i=-1,bd=(window.rabyTch?26:13)/r.width*C.w;q0.forEach((q,k)=>{const d=Math.hypot(q[0]-p0[0],q[1]-p0[1]);if(d<bd){bd=d;i=k;}});if(i<0&&!rabyPlanar.inside(q0,p0))return;
    e.preventDefault();e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);let moved=false;const mv=ev=>{const p=S(ev),dx=p[0]-p0[0],dy=p[1]-p0[1];if(!moved&&Math.hypot(dx,dy)*r.width/C.w<2)return;const q=q0.map((v,k)=>i<0||k===i?[v[0]+dx,v[1]+dy]:v);if(!rabyPlanar.convex(q))return;moved=true;l.cpin={...l.cpin,q:R5(fromScr(l,C.t,q))};draw();};
    const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);if(moved){C._lbl=i<0?'移動四個角':'拖角落';commit();}};addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);},true);
  window.aePin={pin,follow,quadAt,stop(){if(job)job.stop=true;}};
  reg('layer.cornerPin','貼到四個角：把圖層貼到下面影片裡的手機螢幕、電視、看板上（透視變形）','layer, corners（[[x,y],[x,y],[x,y],[x,y]] 畫面 %，左上、右上、右下、左下；不給＝放中間自己拖）, radius（圓角 0-50）, soft（邊緣柔和 0-50）, fit（cover、contain、fill）, off（true＝拿掉）',a=>{a=a||{};const r=pin(a.layer!=null?cmdLayer(a):sel(),a);return r?{q:r.q}:{off:true};});
  reg('layer.planarTrack','貼上去的四個角跟著影片動（從播放頭這一格往前往後找，連角度、遠近一起）','layer, at（從第幾秒開始，預設播放頭）',async a=>{a=a||{};const l=a.layer!=null?cmdLayer(a):sel();if(a.at!=null)C.t=clamp(+a.at,0,C.dur);const r=await follow(l,a);C._lbl='四個角跟著動';commit();buildProps();draw();return{nocommit:true,result:r};});
  const _bp=buildProps;buildProps=function(){_bp.apply(this,arguments);const l=sel(),B=$('#props');if(!B||!can(l))return;const box=el('div','cpinBox');box.append(el('h4','','貼到四個角（手機螢幕、看板）'));const run=(f,t)=>{try{f();C._lbl=t;commit();buildProps();draw();}catch(e){toast(e.message);}},btn=(t,f)=>{const b=el('button','',t);b.onclick=f;return b;};
    if(!l.cpin){const b=btn('貼到四個角',()=>{run(()=>pin(l),'貼到四個角');toast('把畫面上四個黃色圓點拖到螢幕的四個角，再按「跟著影片動」');});b.id='aeCpin';box.append(row('',b),el('div','hint','換掉下面影片裡的手機螢幕、電視、看板：這層會照四個角變形貼上去。'));}
    else{const b=btn(l.cpin.tr?'從這一格重新跟':'跟著影片動',async()=>{if(job){aePin.stop();return;}const t=b.textContent;try{const r=await follow(l,{onProgress:p=>{b.textContent='停止（'+Math.round(p*100)+'%）';}});C._lbl='四個角跟著動';commit();const w=[r.lostBefore!=null?r.lostBefore+' 秒以前':'',r.lostAfter!=null?r.lostAfter+' 秒以後':''].filter(Boolean).join('、');toast(w?'跟好了，但 '+w+' 認不出來（被擋住或跑出畫面），會停在最後的位置':'跟好了，整段 '+r.frames+' 格都有跟到');}catch(e){toast(e.message);}b.textContent=t;buildProps();draw();});b.id='aeCpinTr';b.title='播放頭停在螢幕看得最清楚、沒被手擋住的那一格再按';
      const rg=(t,k)=>row(t,uiRange(()=>l.cpin?l.cpin[k]||0:0,v=>{l.cpin={...l.cpin,[k]:v};draw();},0,30,.5));box.append(row('',b,btn('拿掉',()=>run(()=>pin(l,{off:true}),'拿掉四個角'))),row('比例',uiSel(()=>l.cpin&&l.cpin.fit||'fill',v=>{l.cpin={...l.cpin,fit:v};draw();},[['cover','裁切填滿（不變形）'],['contain','整張放進（旁邊留空）'],['fill','拉滿（會變形）']])),rg('圓角','r'),rg('邊緣柔和','f'),el('div','hint',l.cpin.tr?'已經跟著動了。角落有偏就停在那一格拖一下，整段會一起修正。':'拖畫面上四個黃色圓點對準螢幕的四個角（拖框裡面＝整個移動），停在沒被手擋住的那一格按「跟著影片動」。'));}
    P0(B,box);upd.forEach(f=>{try{f();}catch(e){}});};
  function P0(B,box){const at=B.querySelector('.trkBox')||B.querySelector('.esBox');if(at)at.parentNode.insertBefore(box,at);else B.append(box);}
})();

/* v425 精簡介面（跟 PS v419–v421、AI v422、PR v423、PDF v424 同一套，共用做法在 shared/compact.js；選單順序對照 RA 桌面上的動畫軟體）：
   - 上方選單 aeMenus()：檔案、編輯、合成、圖層、效果、動畫、檢視、視窗、AI。功能只有一份：id() 按原本有 id 的按鈕（搬進看不見的 #menuBox，事件不變），
     pb() 按屬性面板裡的按鈕，fx() 把某個段落的下拉選單變成第二層選單（選了＝套用並打開那一段），cmd() 跑指令。
   - 選單下面一列 #bar：左邊工具（選取、形狀 5 種、鋼筆、文字、遮罩、操控點，形狀和文字都是在畫面上拖／點才加）、放素材、＋加圖層；右邊對齊。
   - 畫面下面 #tlBar：時間、播放鍵、標記、截圖、圖表、害羞。時間軸整條放最下面，左邊名字加寬、開關用圖示，▸ 或 U 展開看每個屬性的關鍵影格。
   - 屬性面板 tidy()：先把舊模組一層包一層的段落攤平成一段一段，再排順序；用不到的效果段落收起來，有套用的才出現，最下面「＋ 加效果」。
   新功能：動作放進 aeMenus()；新的屬性段落照舊用 h4 開頭，再到 SEC 加一行（名稱開頭、什麼時候算有用到、放在哪一類）；不要往上面加文字按鈕。 */
/* 屬性段落：[標題開頭, 有用到嗎(l), 選單名稱] ；沒列在這裡的一律顯示 */
var AE_SEC=[['段落',()=>1],['鋼筆形狀',l=>l.kind==='path'],['外框線',()=>1],['路徑文字',l=>l.tp,'沿路徑排列'],['文字底框',l=>l.tbx,'文字底框'],['數字跳動',l=>l.cnt,'數字跳動'],['亂碼解碼',l=>l.scr||l.stk,'亂碼解碼'],
  ['投影',l=>l.fx||l.bm,'投影、光暈'],['顏色效果',l=>l.cfx,'顏色'],['漸層填色',l=>l.gf,'漸層填色'],['綠幕',l=>l.key,'去背（綠幕、黑底、白底）'],['速度感模糊',l=>l.rbl,'模糊、速度感'],['扭曲',l=>l.dst,'扭曲'],['故障效果',l=>l.glt,'故障'],['光芒',l=>l.ray,'光芒'],['殘影',l=>l.echo||l.sweep,'殘影、光澤掃過'],['馬賽克',l=>l.pxf,'馬賽克、網點、溶解'],['拼貼',l=>l.sty,'拼貼、鏡射、萬花筒'],['路徑變形',l=>l.pfx,'路徑變形'],['重複排列',l=>(l.rn||1)>1,'重複排列'],
  ['遮罩',l=>l.masks&&l.masks.length],['用上面那層',l=>{const b=C.layers[C.layers.indexOf(l)-1];return l.matte||(b&&b.matte);}],['跟著別的圖層',l=>l.par!=null],
  ['運動路徑',l=>l.mps||l.ao],['抖動',l=>l.wg],['跟著音樂動',l=>l.ar],['逐格感',l=>l.pst||l.boil],['操控點',l=>l.pin||window.__aePinOn],['動態追蹤',l=>l.trk],['貼到四個角',l=>l.cpin,'貼到手機螢幕、看板'],['表達式',l=>l.ex&&Object.keys(l.ex).length],
  ['動畫預設集',()=>0],['動畫複製貼上',()=>0],['預合成',l=>l.pc],['範本欄位',l=>l.tpl&&l.tpl.length]];
function aeMenus(C0,before,A){
  const X=i=>document.getElementById(i),l=sel(),err=e=>toast((e&&e.message)||String(e)),no=(ok,why)=>ok?{}:{on:false,why};
  void l;const S=()=>sel(),N1=()=>no(!!S(),'先點一個圖層'),vis=()=>{const x=S();return x&&x.type!=='audio'&&x.type!=='camera'&&!x.nul;},NV=()=>no(vis(),S()?'這種圖層用不到':'先點一個圖層'),NL=()=>no(C.layers.length,'還沒有圖層'),NT=()=>no(S()&&S().type==='text','先點一個文字圖層'),NM=()=>no(S()&&(S().vid||S().aud||S().type==='audio'),'先點一個影片或聲音圖層'),NI=()=>no(S()&&S().type==='image','先點一個圖片或影片圖層'),NK=()=>no(S()&&Object.values(S().kf||{}).some(a=>a.length),'這個圖層還沒有關鍵影格');
  const id=(n,i,k,o)=>Object.assign({n,k,on:!!X(i),f:()=>X(i).click()},o||{});
  const cmd=(n,q,a,k,o)=>Object.assign({n,k,f:()=>{try{const r=CMDS[q].run(typeof a==='function'?a():a||{});const done=v=>{if(!(v&&v.nocommit)){if(/^layer\.add|^camera\.add/.test(q)){C.noWelcome=true;showNew();}commit();}};r&&r.then?r.then(done,err):done(r);}catch(e){err(e);}}},o||{});
  const press=(key,m,code)=>{m=m||'';if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key,code:code||(/^[a-z]$/i.test(key)?'Key'+key.toUpperCase():key),ctrlKey:m.includes('c'),shiftKey:m.includes('s'),altKey:m.includes('a'),bubbles:true,cancelable:true}));};
  const key=(n,q,m,k,o,code)=>Object.assign({n,k,f:()=>press(q,m,code)},o||{}),show=(n,t,o)=>{const e=A.sec(t);return Object.assign({n,...no(!!e,S()?'這種圖層用不到':'先點一個圖層'),f:()=>A.show(t)},o||{});};
  const pb=(n,q,why)=>{const e=A.find(q);return{n,on:!!e&&!e.disabled,why:why||(S()?'這種圖層用不到':'先點一個圖層'),f:()=>{const b=A.find(q);if(b)b.click();}};};
  /* 段落裡第 i 個下拉選單 → 第二層選單 */
  const fx=(n,t,i,o)=>{const e=A.sec(t),s=e&&e.querySelectorAll('select')[i||0];if(!s)return{n,on:false,why:S()?'這種圖層用不到':'先點一個圖層'};const L=[...s.options].filter(q=>!(/^（/.test(q.text)||!q.value&&i));
    return Object.assign({n,sub:L.flatMap((q,j)=>{const it={n:q.text.replace(/（.*?）$/,x=>x.length>12?'':x),ck:s.value===q.value&&(q.value!==''||j===0),f:()=>{A.pick(t,i||0,q.value);}};return j===0&&/^(不|無|單色|一般排)/.test(q.text)?[it,'-']:[it];})},o||{});};
  const exp=(n,v,k)=>({n,k,...NL(),f:()=>{X('bExport').click();const s=$('#eFmt');if([...s.options].some(q=>q.value===v)){s.value=v;s.dispatchEvent(new Event('change'));}}});
  const kf1=(n,p)=>{const x=S(),on=x&&x.kf[p]&&x.kf[p].length;return{n,ck:!!on,...N1(),f:()=>{try{runCmd('key.set',{prop:p,t:C.t,value:val(x,p,C.t)});C._lbl='加關鍵影格';commit();toast('已在 '+C.t.toFixed(2)+' 秒記一格「'+n+'」，移動播放頭再改數值就會動起來');}catch(e){err(e);}}};};
  const swi=(n,k,arg,inv)=>({n,ck:!!S()&&(inv?!S()[k]:!!S()[k]),...N1(),f:()=>{const x=S();try{runCmd('layer.switch',{layer:x.id,[arg]:inv?!!x[k]:!x[k]});commit();}catch(e){err(e);}}});
  const al=(n,h)=>({n,...NV(),f:()=>A.align(h)}),tl=(n,t,k,o)=>Object.assign({n,k,f:()=>A.tool(t)},o||{});
  const defs={
    檔案:()=>[id('放進素材…','bImg','Ctrl+I'),id('範本…','bTpl'),'-',id('匯出影片…','bExport','Ctrl+M',NL()),{n:'匯出成',...NL(),sub:[exp('GIF 動圖…','gif'),exp('PNG 序列（可透明）…','pngseq'),exp('這一格 PNG（可透明）…','png1'),exp('Lottie（網頁、App）…','lottie')]},id('畫面截圖','bShot','Ctrl+Alt+S',NL()),'-',id('範本欄位、用資料做很多支…','bTf','',NL())],
    編輯:()=>[id('復原','bUndo','Ctrl+Z'),id('重做','bRedo','Ctrl+Shift+Z'),id('步驟記錄','bHist'),'-',cmd('再製圖層','layer.duplicate',{},'Ctrl+D',N1()),cmd('切開圖層','layer.split',{},'Ctrl+Shift+D',N1()),key('刪除','Delete','','Delete',N1()),'-',key('拷貝動畫','c','ca','Ctrl+Alt+C',NK()),pb('貼上動畫','#bKeyPaste',S()?'還沒有拷貝動畫':''),'-',key('全選','a','c','Ctrl+A',NL()),key('取消全選','Escape','','Esc',N1()),'-',{n:'標籤',...N1(),sub:aeSwitches.LABS.map(([c,n])=>({n,ck:!!S()&&(S().lab||'')===c,f:()=>{runCmd('layer.switch',{label:c});commit();}}))}],
    合成:()=>[{n:'畫面大小',sub:[...$('#sSize').options].map(o=>({n:o.text,ck:$('#sSize').value===o.value,f:()=>{$('#sSize').value=o.value;$('#sSize').dispatchEvent(new Event('change'));}}))},{n:'長度、背景…',f:A.comp},'-',key('工作區域從這裡開始','b','','B'),key('工作區域到這裡結束','n','','N'),key('清除工作區域','x','cs','Ctrl+Shift+X',no(C.wa,'還沒有設工作區域')),'-',key('加標記','m','','M'),key('下一個標記','m','s','Shift+M',no((C.markers||[]).length,'還沒有標記')),key('上一個標記','m','a','Alt+M',no((C.markers||[]).length,'還沒有標記')),'-',{n:'整個畫面震動',...NL(),sub:[['soft','輕輕晃'],['shake','鏡頭震動'],['hard','強烈震動'],['float','慢慢漂']].map(([v,n])=>cmd(n,'comp.shake',{preset:v})).concat('-',cmd('停掉','comp.shake',{preset:''},'',no(C.layers.some(x=>x.wg&&x.wg.cam),'沒有在震動')))},'-',exp('存這一格 PNG…','png1')],
    圖層:()=>[{n:'新增',sub:A.adds()},'-',{n:'遮罩',...NV(),sub:[tl('矩形遮罩','mrect'),tl('橢圓遮罩','mell'),tl('鋼筆遮罩','mpen'),'-',show('遮罩設定','遮罩')]},fx('用上面那層當遮罩','用上面那層'),fx('混合模式','投影',0),{n:'排列',...N1(),sub:[['移到最上','top'],['往上一層','up'],['往下一層','down'],['移到最下','bottom']].map(([n,t])=>cmd(n,'layer.order',{to:t}))},{n:'對齊',...NV(),sub:[al('靠左','left'),al('左右置中','center'),al('靠右','right'),'-',al('靠上','top'),al('上下置中','middle'),al('靠下','bottom'),'-',al('左右平均分佈','hdist'),al('上下平均分佈','vdist')]},{n:'變形',...N1(),sub:[pb('填滿畫面','填滿畫面','先點一個圖片或影片圖層'),pb('整張放進畫面','整張放進畫面','先點一個圖片或影片圖層'),'-',cmd('放到畫面正中間','layer.set',{x:50,y:50}),cmd('轉回 0°','layer.set',{rot:0}),cmd('大小回到 100%','layer.set',{scale:100})]},'-',
      {n:'時間',...N1(),sub:[key('從播放頭開始','[','','[',{},'BracketLeft'),key('到播放頭結束',']','',']',{},'BracketRight'),pb('依序排列…','#bSeq'),'-',show('速度…',S()&&S().type==='audio'?'聲音':'影片',NM()),cmd('倒著播','layer.speed',()=>({reverse:!S().rev}),'',Object.assign({ck:!!(S()&&S().rev)},NM())),cmd('定格在這一格','layer.freeze',()=>({at:C.t}),'',no(S()&&S().vid,'先點一個影片圖層'))]},{n:'開關',...N1(),sub:[swi('顯示','hid','visible',1),swi('獨奏','solo','solo'),swi('鎖住','lock','lock'),swi('害羞','shy','shy'),'-',cmd('動態模糊','layer.motionBlur',()=>({on:!S().mb}),'',Object.assign({ck:!!(S()&&S().mb)},NV()))]},'-',
      fx('跟著別的圖層','跟著別的圖層'),{n:'鏡頭運動',...no(C.layers.some(x=>x.type==='camera'),'先用「新增 → 鏡頭」加一個鏡頭'),sub:[['push','慢慢推近'],['pull','慢慢拉遠'],['panR','往右移'],['panL','往左移'],['rise','往上升'],['fall','往下降'],['orbit','繞著轉'],['dolly','推近＋背景拉遠']].map(([v,n])=>cmd(n,'camera.move',{preset:v})).concat('-',cmd('自動排前後','camera.autoDepth'))},pb('轉成鋼筆路徑','#bToPath','先點一個形狀圖層'),'-',S()&&S().pc?pb('打開預合成','打開來改'):pb('預合成…','預合成…'),pb('拆開預合成','拆開','先點一個預合成')],
    效果:()=>[fx('投影、光暈','投影',1),...AE_SEC.filter(q=>q[2]&&!['投影','殘影','綠幕','路徑文字','文字底框','數字跳動','亂碼解碼'].includes(q[0])).map(q=>fx(q[2],q[0])),fx('殘影','殘影',0),fx('光澤掃過','殘影',1),pb('去背（綠幕、黑底、白底）','#aeKeyOn',A.sec('綠幕')?'已經去背了，在右邊調':'先點一個圖片或影片圖層'),'-',fx('文字底框','文字底框',0,NT()),fx('數字跳動','數字跳動',0,NT()),fx('亂碼解碼','亂碼解碼',0,NT()),fx('沿路徑排列','路徑文字',0,NT()),'-',cmd('拿掉所有效果','layer.clearEffects',{},'',no(S()&&AE_FXK.some(k=>S()[k]),'這個圖層沒有效果'))],
    動畫:()=>[fx('進場','現成動畫',0),fx('出場','現成動畫',1),fx('循環','現成動畫',2),'-',fx('動畫預設集','動畫預設集',0,{f:null}),pb('存這層的動畫…','#apSave'),{n:'預設集檔案',...NV(),sub:[pb('匯出…','#apExp'),pb('匯入…','#apImp'),pb('刪除選到的…','#apDel')]},'-',{n:'加關鍵影格',...N1(),sub:[kf1('左右位置','x'),kf1('上下位置','y'),kf1('大小','scale'),kf1('旋轉','rot'),kf1('不透明','op')]},{n:'快慢變化',...NK(),sub:EASE.map(([v,n])=>cmd(n,'key.ease',{ease:v},v==='inout'?'F9':'')).concat('-',pb('自己調曲線…','曲線…'))},{n:'關鍵影格小幫手',...NV(),sub:[pb('動畫倒過來','#bKeyRev'),pb('拉長／壓縮…','#bKeyStr'),pb('表達式變關鍵影格','#bKeyBake','這個圖層沒有表達式')]},id('圖表編輯器','bGraph','Shift+F3',{ck:!!$('#geBox')&&$('#geBox').offsetParent!==null}),key('上一個關鍵影格','j','','J',N1()),key('下一個關鍵影格','k','','K',N1()),'-',show('換字（在播放頭換成別的字）','亂碼解碼',NT()),show('運動路徑','運動路徑'),pb('用滑鼠畫路徑','#aeSketch'),fx('抖動','抖動'),fx('跟著音樂動','跟著音樂動'),fx('逐格感','逐格感'),show('表達式…','表達式'),'-',tl('操控點（釘子）','pin','',NV()),{n:'動態追蹤',...no(!!A.find('#bTrk1'),'先放一支影片在下面，再點上面要跟著動的圖層'),sub:[pb('跟位置（圖層現在的中心）','#bTrk1'),pb('點一個點來跟…','#bTrk3'),pb('位置＋大小＋旋轉（點兩個點）…','#bTrk2')]}],
    檢視:()=>[{n:C.playing?'暫停':'播放',k:'空白鍵',f:()=>$('#bPlay').click()},id('回到開頭','bStart','Home'),key('跳到結尾','End','','End'),'-',id('圖表編輯器','bGraph','Shift+F3'),{n:'只看有關鍵影格的屬性',k:'U',ck:A.exp.size>0,...NL(),f:A.reveal},{n:'藏起害羞圖層',ck:!!C.shy,f:()=>aeSwitches.setShy(!C.shy)},'-',{n:'顯示文字說明',ck:C0.text.get(),f:()=>{C0.text.set(!C0.text.get());buildProps();if(window.rabyTopFit)rabyTopFit();}},{n:'快捷鍵',k:'?',f:()=>rabyShowKeys()}],
    視窗:()=>[...rabyDock.items(),'-',show('位置與變化','位置與變化'),show('現成動畫','現成動畫'),show('段落','段落',NT()),show('出現時間','出現時間'),show('動畫預設集','動畫預設集'),show('範本欄位','範本欄位'),'-',id('步驟記錄','bHist'),id('範本欄位視窗…','bTf','',NL()),'-',{n:'右邊的屬性面板',k:'Tab',ck:!document.body.classList.contains('noPanels'),f:()=>A.panels()}],
    AI:()=>[{n:'打字叫 AI 改',k:'/',ck:$('#top').classList.contains('aiOn'),f:A.ai},{n:'一句話做動畫…',f:()=>{X('bTpl').click();$('#wPrompt').focus();}},id('連接 AI…','bAI')]};
  return C0.bar(['檔案','編輯','合成','圖層','效果','動畫','檢視','視窗','AI'].map(n=>[n,defs[n]]),{before});
}
var AE_FXK=['fx','bm','cfx','gf','key','rbl','dst','glt','ray','echo','sweep','pxf','sty','pfx','tbx'];
reg('layer.clearEffects','拿掉這個圖層的所有效果（動畫、遮罩不動）','layer',a=>{const l=cmdLayer(a||{});let n=0;AE_FXK.forEach(k=>{if(l[k]){delete l[k];n++;}});if(!n)throw new Error('這個圖層沒有效果');C._lbl='拿掉所有效果';return n;});
(function(){const K=window.rabyCompact;if(!K)return;
  Object.assign(K.icons,{tAnc:'<circle cx="10" cy="10" r="3.2"/><path d="M10 2.500v5M10 12.500v5M2.500 10h5M12.500 10h5"/>',tSel:'M6 3.5l9 7-4.2.6 2.4 4.4-1.9 1-2.3-4.5L6 15z',sRect:'M3.5 5.500h13v9h-13z',sEll:'M10 4.500c3.600 0 6.500 2.500 6.500 5.500s-2.900 5.500-6.500 5.500S3.500 13 3.500 10 6.400 4.500 10 4.500z',sPoly:'M10 3.500l6.200 4.500-2.400 7.300H6.200L3.800 8z',sStar:'M10 3l2.100 4.700 5 .5-3.800 3.400 1.100 5L10 14l-4.400 2.600 1.100-5L2.900 8.200l5-.5z',sLine:'M4 15.500L16 4.500',tPen:'M4 16l1.200-4.500L12.500 4l3.500 3.500-7.500 7.300zM11 5.500L14.500 9',tTxt:'M4.500 6V4.500h11V6M10 4.500v11M7.800 15.500h4.400',mRect:'<path d="M3.500 4.500h13v11h-13z"/><path fill="currentColor" d="M7 7.500h6v5H7z"/>',mEll:'<path d="M3.500 4.500h13v11h-13z"/><circle fill="currentColor" cx="10" cy="10" r="3"/>',mPen:'<path d="M3.500 4.500h13v11h-13z"/><path fill="currentColor" d="M6.500 12.500L9 7l4.500 2-1.500 4z"/>',tPin:'M7.500 3.500h5M8.300 3.500v4.700L6 10.700h8l-2.300-2.500V3.500M10 10.700V17',
    media:'M3.5 5h9v10h-9zM12.500 8.500l4-2v7l-4-2zM8 7.500v5M5.500 10h5',addL:'M3.500 7L10 3.500 16.500 7 10 10.500zM3.500 11l4 2.200M14 11.500v5.500M11.200 14.300h5.600',play:'<path fill="currentColor" d="M6.500 4.500v11l9-5.500z"/>',stop:'<path fill="currentColor" d="M6 5h2.800v10H6zM11.200 5H14v10h-2.800z"/>',toS:'M5.500 5v10M14.500 5.500L8.500 10l6 4.500z',toE:'M14.500 5v10M5.500 5.500l6 4.500-6 4.500z',stB:'M13 5.500L7 10l6 4.500z',stF:'M7 5.500l6 4.500-6 4.500z',mark:'M6 4h8v8l-4 4-4-4z',cam:'M3.500 6.500h3l1.200-2h4.600l1.200 2h3v9h-13zM10 8.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z',graph:'M3.500 3.500v13h13M5.500 14c4.500 0 4-8.500 10-8.500',shy:'M4 9.500a6 6 0 0112 0M3 9.500h14M7.500 13h.01M12.500 13h.01',eyeX:'M2.800 10S5.400 5.400 10 5.400 17.200 10 17.200 10 14.600 14.600 10 14.600 2.800 10 2.800 10zM4 16L16 4',solo:'<circle cx="10" cy="10" r="5.500"/><circle cx="10" cy="10" r="1.800" fill="currentColor"/>',tag:'<path fill="currentColor" d="M5 5h10v10H5z"/>',audio:'M4 8v4h3l4 3.500v-11L7 8zM13.500 7.500a3.500 3.500 0 010 5',nul:'M4 4h12v12H4zM10 7v6M7 10h6',part:'M6 6h.01M13 5h.01M10 10h.01M5 13h.01M14.500 12h.01M9 15.500h.01',watch:'M10 5.500a5.500 5.500 0 100 11 5.500 5.500 0 000-11zM10 8.500V11l1.700 1.200M8.500 3.200h3'});
  const X=i=>document.getElementById(i),G=(t,c,x)=>{const b=el(t,c||'',x);if(t==='button')b.type='button';return b;},top=$('#top'),app=$('#app'),stage=$('#stage'),PP=$('#props');
  const box=G('div');box.id='menuBox';document.body.append(box);
  const err=e=>toast((e&&e.message)||String(e)),base=t=>(t||'').split('（')[0].trim();
  const secs=()=>[...PP.children].filter(e=>e.classList.contains('aeS')),nameOf=e=>{const h=e.firstElementChild;return base(h&&(h._full||h.textContent));};
  const SHOW=new Set(),EXP=new Set(),known=n=>AE_SEC.find(q=>n.startsWith(q[0]));
  const A={exp:EXP,
    sec:t=>secs().find(e=>nameOf(e).startsWith(t))||null,
    find:q=>q[0]==='#'?PP.querySelector(q):[...PP.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(q))||null,
    show:t=>{const l=sel();if(!l)return toast('先點一個圖層');if(document.body.classList.contains('noPanels'))A.panels(false);SHOW.add(l.id+'|'+t);buildProps();const h=K.open(PP,t);if(!h)return toast('這種圖層沒有「'+t+'」');h.scrollIntoView({block:'nearest'});const e=h.parentNode,b=PP.getBoundingClientRect(),r=e.getBoundingClientRect();if(r.bottom>b.bottom)PP.scrollTop+=Math.min(r.bottom-b.bottom+8,r.top-b.top-8);},
    pick:(t,i,v)=>{const e=A.sec(t),s=e&&e.querySelectorAll('select')[i];if(!s)return;s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));if(t==='動畫預設集'){const b=X('apApply');if(b)b.click();return;}if(sel()&&sel().type!=='camera')setTimeout(()=>{if(sel())A.show(t);},0);},
    align:h=>{const n=aeMulti.ids().length;try{const r=aeMulti.align(h,{to:n>1?'':'comp'});C._lbl='對齊 '+r.moved+' 個圖層';commit();if(r.skipped)toast(r.skipped+' 個圖層這個時間看不到，沒有動');}catch(e){err(e);}},
    comp:()=>{if(document.body.classList.contains('noPanels'))A.panels(false);C.sel=null;aeMulti.M.clear();refresh();const i=PP.querySelector('input[type=number]');if(i){i.focus();i.select();}},
    panels:v=>{document.body.classList.toggle('noPanels',v);dispatchEvent(new Event('resize'));requestAnimationFrame(()=>buildTL());},
    ai:()=>{const on=top.classList.toggle('aiOn');if(on)$('#aiCmd').focus();if(window.rabyTopFit)rabyTopFit();},
    adds:()=>{const b=(n,i,k)=>({n,k,f:()=>X(i).click()}),s=(n,k)=>({n,f:()=>addShape(k)});return[b('文字','bText'),{...s('矩形','rect')},s('橢圓','ellipse'),s('多邊形','poly'),s('星形','star'),s('線','line'),'-',b('數字跳動','bCounter'),b('特效粒子','bPart'),b('會動的背景','bGen'),b('鏡頭光暈','bFlare'),b('聲音頻譜','bSpec'),'-',b('調整圖層','bAdjL'),b('鏡頭','bCam'),b('控制圖層（讓好幾層一起動）','bNull')];},
    reveal:()=>{const ids=aeMulti.ids(),L=(ids.length?C.layers.filter(l=>ids.includes(l.id)):C.layers).filter(hasK);if(!L.length)return toast('還沒有關鍵影格：在右邊按碼表開始');const off=L.every(l=>EXP.has(l.id));L.forEach(l=>off?EXP.delete(l.id):EXP.add(l.id));window.__aeTL=1;buildTL();}};
  const t0=()=>R(Math.min(C.t,C.dur-1)),hasK=l=>Object.values(l.kf||{}).some(a=>a&&a.length);
  function addShape(kind,o){act('layer.addShape',{kind,...(kind==='line'?{w:40}:kind==='rect'?{}:{w:24,h:24*C.w/C.h}),start:t0(),...o});}
  /* ---- 工具列 ---- */
  const TOOLS=[['sel','選取','tSel','V'],['rect','矩形','sRect','Q'],['ellipse','橢圓','sEll'],['poly','多邊形','sPoly'],['star','星形','sStar'],['line','線','sLine'],['pen','鋼筆','tPen','G'],['text','文字','tTxt','T'],['mrect','矩形遮罩','mRect'],['mell','橢圓遮罩','mEll'],['mpen','鋼筆遮罩','mPen'],['pin','操控點','tPin'],['anc','中心點','tAnc','Y']],SH=['rect','ellipse','poly','star','line'];
  const TIP={sel:'點圖層選取，拖曳移動',rect:'在畫面上拖出形狀',ellipse:'在畫面上拖出形狀',poly:'在畫面上拖出形狀',star:'在畫面上拖出形狀',line:'在畫面上拖一條線',pen:'點＝直角，拖＝曲線，點第一點封閉',text:'點一下打字，拖出框會自動換行',mrect:'在選到的圖層上拖出要露出的範圍',mell:'在選到的圖層上拖出要露出的範圍',mpen:'在選到的圖層上點出範圍，點第一點完成',pin:'點圖層加釘子，拖釘子彎曲',anc:'拖到要繞著轉的地方（圖層不會跑掉），會吸到角和邊'};
  const bar=G('div');bar.id='bar';top.after(bar);const T=G('div');T.id='aeTools';TOOLS.forEach(([t,n,ic,k])=>{const b=G('button');b.dataset.t=t;b.title=n+(k?'（'+k+'）':'')+'：'+TIP[t];b.setAttribute('aria-label',n);b.innerHTML=K.svg(ic,19);b.append(G('span','',n));if(k)b.append(G('span','kb',k));T.append(b);});
  let cur='sel';const penOn=()=>X('bPen').classList.contains('on'),pinBtn=()=>PP.querySelector('#aePin'),pinOn=()=>!!window.__aePinOn;
  const now=()=>penOn()?'pen':pinOn()?'pin':cur;A.now=now;const hint=G('span');hint.id='toolTip';
  const syncT=()=>{const n=now();T.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.t===n));tl.sync();hint.textContent=n==='sel'?'':TIP[n];cv.style.cursor=n==='sel'?'':'crosshair';};
  function stopModes(k){if(k!=='pen'&&penOn())X('bPen').click();if(k!=='pin'&&pinOn()){const b=pinBtn();if(b)b.click();}if(/^m/.test(cur)&&cur!==k)document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true,detail:1}));}
  A.tool=t=>{if(C.playing)pause();if(X('welcome').style.display!=='none'){C.noWelcome=true;refresh();}
    if(/^(m|pin|anc)/.test(t)){const l=sel();if(!l||l.type==='audio'||l.type==='camera'||l.nul){stopModes('');cur='sel';syncT();return toast('先點一個圖層，再用這個工具');}}
    stopModes(t);cur=t;
    if(t==='pen'){if(!penOn())X('bPen').click();cur='sel';}
    else if(t==='pin'){if(!pinOn()){A.show('操控點');const b=pinBtn();if(b)b.click();}cur='sel';}
    else if(/^m/.test(t)){const s=A.sec('遮罩'),b=s&&[...s.querySelectorAll('button')].find(b=>b.textContent.includes({mrect:'矩形',mell:'橢圓',mpen:'鋼筆'}[t]));if(b)b.click();}
    syncT();};
  bar.append(T);const tl=K.tools({box:T,side:'down',current:now,set:t=>A.tool(t),groups:[['sel'],SH,['pen'],['text'],['mrect','mell','mpen'],['pin','anc']]});
  T.addEventListener('click',e=>{const b=e.target.closest('button');if(b)A.tool(b.dataset.t);});
  const ib=(t,ic,tip,f)=>{const b=G('button','',t);b.title=tip;K.icon(b,ic);if(f)b.onclick=f;return b;},sp=()=>G('span','sep');
  const im=ib('放進素材','media','放進素材（Ctrl+I）：照片、影片、音樂',()=>X('bImg').click());
  const add=G('button','aeAdd');add.innerHTML=K.svg('add',16);add.append('圖層');add.title='加圖層：文字、形狀、特效粒子、鏡頭…';const addP=K.mkPop();add.addEventListener('click',()=>{addP.textContent='';A.adds().forEach(it=>{if(it==='-')return addP.append(G('hr'));const b=G('button','',it.n);b.onclick=it.f;addP.append(b);});},true);K.opener(add,addP);
  const ali=G('span','aeAl');[['left','靠左','aL'],['center','左右置中','aC'],['right','靠右','aR'],['top','靠上','aT'],['middle','上下置中','aM'],['bottom','靠下','aB']].forEach(([h,n,ic])=>{const b=ib(n,ic,n+'：選一個圖層＝對齊畫面，選好幾個＝互相對齊',()=>A.align(h));b.dataset.al2=h;ali.append(b);});
  bar.append(sp(),im,add,sp(),hint,G('span','grow'),ali);
  /* 在畫面上拖出形狀、點一下打字 */
  const ptc=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100];};
  addEventListener('pointerdown',e=>{if(e.target!==cv||e.button||exporting||!(SH.includes(cur)||cur==='text'))return;if(penOn()||pinOn())return;e.preventDefault();e.stopImmediatePropagation();const kind=cur,a=ptc(e),x0=e.clientX,y0=e.clientY,g=G('div','aeDraw '+kind);document.body.append(g);let b=a,mv=false,ev0=e;
    const rect=v=>{let dx=v.clientX-x0,dy=v.clientY-y0;if(kind==='line'){if(v.shiftKey){const L=Math.hypot(dx,dy),q=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4;dx=Math.cos(q)*L;dy=Math.sin(q)*L;}return{dx,dy};}if(v.shiftKey){const m=Math.max(Math.abs(dx),Math.abs(dy));dx=Math.sign(dx||1)*m;dy=Math.sign(dy||1)*m;}return v.altKey?{x:x0-Math.abs(dx),y:y0-Math.abs(dy),w:2*Math.abs(dx),h:2*Math.abs(dy)}:{x:Math.min(x0,x0+dx),y:Math.min(y0,y0+dy),w:Math.abs(dx),h:Math.abs(dy)};};
    const m=v=>{ev0=v;b=ptc(v);if(!mv&&Math.hypot(v.clientX-x0,v.clientY-y0)<4)return;mv=true;const q=rect(v);if(kind==='line')g.style.cssText=`left:${x0}px;top:${y0}px;width:${Math.hypot(q.dx,q.dy)}px;transform:rotate(${Math.atan2(q.dy,q.dx)}rad)`;else g.style.cssText=`left:${q.x}px;top:${q.y}px;width:${q.w}px;height:${q.h}px`;};
    const end=()=>{removeEventListener('pointermove',m,true);removeEventListener('pointerup',up,true);removeEventListener('keydown',esc,true);g.remove();};
    const esc=v=>{if(v.key==='Escape'){v.preventDefault();v.stopImmediatePropagation();end();cur='sel';syncT();}};
    const up=()=>{end();cur='sel';const r=cv.getBoundingClientRect(),q=rect(ev0),pc=(px,py)=>[R((px-r.left)/r.width*100),R((py-r.top)/r.height*100)];
      if(kind==='text'){const c=mv&&q.w>30?pc(q.x+q.w/2,q.y+q.h/2):a;act('layer.addText',{text:'輸入文字',x:R(c[0]),y:R(c[1]),start:t0()});if(mv&&q.w>30){try{runCmd('text.paragraph',{width:R(q.w/r.width*100)});C._lbl='新增段落文字';commit();}catch(er){err(er);}}const ta=$('#pText');if(ta)setTimeout(()=>{const t=$('#pText');t.focus();t.select();},0);}
      else if(!mv)addShape(kind,{x:R(a[0]),y:R(a[1])});
      else if(kind==='line'){const c=pc(x0+q.dx/2,y0+q.dy/2);addShape('line',{x:c[0],y:c[1],w:R(Math.hypot(q.dx,q.dy)/r.width*100),rot:R(Math.atan2(q.dy,q.dx)*180/Math.PI)});}
      else{const c=pc(q.x+q.w/2,q.y+q.h/2);addShape(kind,{x:c[0],y:c[1],w:Math.max(.5,R(q.w/r.width*100)),h:Math.max(.5,R(q.h/r.height*100))});}
      syncT();};
    addEventListener('pointermove',m,true);addEventListener('pointerup',up,true);addEventListener('keydown',esc,true);},true);
  /* ---- 上方 ---- */
  const mb=aeMenus(K,$('#bUndo'),A),g=G('span','grow');g.style.alignSelf='stretch';mb.buttons[mb.buttons.length-1].after(g);K.icon($('#bUndo'),'undo');K.icon($('#bRedo'),'redo');
  g.after($('#aiCmd'),$('#aiCmdGo'),$('#bUndo'),$('#bRedo'),$('#bTpl'),$('#bExport'));const nm=(i,t)=>{X(i).childNodes[0].textContent=t;};nm('bTpl','範本');nm('bExport','匯出');nm('aiCmdGo','執行');$('#bTpl').title='範本，或用一句話做動畫';$('#bTpl').classList.remove('pri');$('#bExport').classList.add('pri');$('#aiCmd').placeholder='例如：標題改成彈出，全部慢一點';['bTpl','bExport','bUndo','bRedo'].forEach(i=>X(i).dataset.keep='1');
  top.querySelectorAll('.sep').forEach(s=>s.remove());box.append($('#sSize'));
  const MB=['bText','bRect','bEll','bPen','bImg','bPart','bCam','bNull','bCounter','bAdjL','bGen','bFlare','bSpec','bTf','bAI','bHist'],stow=()=>MB.forEach(i=>{const e=X(i);if(e&&e.parentNode!==box)box.append(e);});stow();let tk=0;addEventListener('load',()=>setTimeout(()=>{const h=X('bHist');if(h)h.title='步驟記錄：點一下回到之前任何一步';},300));new MutationObserver(()=>{if(!tk&&MB.some(i=>{const e=X(i);return e&&e.parentNode===top;}))tk=setTimeout(()=>{tk=0;stow();},0);}).observe(top,{childList:true});
  /* ---- 播放列 ---- */
  {const B=$('#tlBar'),L=G('div','xL'),M=G('div','xC'),Q=G('div','xR'),press=k=>{if(document.activeElement&&document.activeElement!==document.body)document.activeElement.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:k.length===1?'Key'+k.toUpperCase():k,bubbles:true,cancelable:true}));};
    const old=(i,t,ic,tip)=>{const b=X(i);b.textContent=t;b.title=tip;K.icon(b,ic);b.title=tip;return b;};const pl=$('#bPlay');pl.classList.remove('pri');pl.classList.add('icB');pl.style.minWidth='';pl.title='播放／暫停（空白鍵）';
    const pic=()=>{if(pl.firstElementChild&&pl.firstElementChild.tagName==='svg')return;const p=pl.textContent.trim().startsWith('暫停');pl.setAttribute('aria-label',p?'暫停':'播放');pl.innerHTML=K.svg(p?'stop':'play',20);};new MutationObserver(pic).observe(pl,{childList:true});pic();
    L.append($('#tc'));M.append(ib('加標記','mark','加標記（M）',()=>press('m')),old('bStart','到開頭','toS','到開頭（Home）'),ib('前一格','stB','前一格（←）',()=>press('ArrowLeft')),pl,ib('後一格','stF','後一格（→）',()=>press('ArrowRight')),ib('到結尾','toE','到結尾（End）',()=>press('End')),old('bShot','截圖','cam','截圖（Ctrl+Alt+S）：把目前畫面存成 PNG'));
    const sb=X('bShy');Q.append(old('bGraph','圖表','graph','圖表編輯器（Shift+F3）：看數值曲線、拖關鍵影格'));if(sb){Q.append(sb);const si=()=>{if(sb.firstElementChild&&sb.firstElementChild.tagName==='svg')return;sb.classList.add('icB');sb.title='藏起害羞圖層：時間軸不顯示標了害羞的圖層，畫面照畫';sb.setAttribute('aria-label','藏起害羞圖層');sb.innerHTML=K.svg('shy');};new MutationObserver(si).observe(sb,{childList:true});si();const us=()=>sb.classList.toggle('dim',!C.layers.some(l=>l.shy));const _r=refresh;refresh=function(){const r=_r.apply(this,arguments);us();return r;};us();}
    B.textContent='';B.append(L,M,Q);}
  /* ---- 時間軸：圖示開關、展開關鍵影格、拖上緣改高度 ---- */
  const IC={hid:l=>l.hid?'eyeX':'eye',solo:()=>'solo',lock:()=>'lock',shy:()=>'shy',lab:()=>'tag'},TI=l=>l.type==='camera'?'cam':l.nul?'nul':l.adj?'adjust':l.pc?'folder':l.type==='audio'||l.spec?'audio':l.vid?'media':l.type==='particles'?'part':l.type==='image'?(l.gen?'fx':'img'):l.type==='text'?'type':l.flr?'fx':'shape';
  /* 圖層多的時候每次重畫幾百個圖示：同一個圖示只解析一次，之後用複製的 */
  const ICN={},icn=(n,s)=>{const k=n+s;if(!ICN[k]){const t=document.createElement('template');t.innerHTML=K.svg(n,s);ICN[k]=t.content.firstElementChild;}return ICN[k].cloneNode(true);};
  const PN=()=>Object.fromEntries([...PROPS.map(p=>[p[0],p[1]]),['ls','字距'],['ts','描繪起點'],['te','描繪終點'],['inr','星形內圈'],['tpo','沿路徑位移']]);
  const _bt=buildTL;buildTL=function(){const r=_bt.apply(this,arguments);try{const TK=$('#tracks'),p=pps(),names=PN();document.body.classList.toggle('tlEmpty',!C.layers.length);
      TK.querySelectorAll('.trow').forEach(row=>{const l=C.layers.find(x=>x.id===+row.dataset.lid),nmE=row.querySelector('.lbl');if(!l||!nmE)return;
        row.querySelectorAll('.sw button').forEach(b=>{const k=b.dataset.sw;if(IC[k])b.replaceChildren(icn(IC[k](l),14));});
        const tx=G('span','nm');[...nmE.childNodes].filter(n=>n.nodeType===3).forEach(n=>tx.append(n));const ex=G('i','ex');if(hasK(l)){ex.textContent=EXP.has(l.id)?'▾':'▸';ex.title='看每個屬性的關鍵影格（U）';ex.onclick=e=>{e.stopPropagation();EXP.has(l.id)?EXP.delete(l.id):EXP.add(l.id);buildTL();};}const ic=G('span','ti '+l.type);ic.append(icn(TI(l),15));nmE.prepend(ex,ic,tx);
        if(!EXP.has(l.id)||!hasK(l))return;let at=row;Object.keys(l.kf).filter(k=>l.kf[k]&&l.kf[k].length).forEach(k=>{const s=G('div','trow sub'),lb=G('div','lbl');const kn=names[k]||window.aeKfName&&aeKfName(l,k)||k,vs=v=>typeof v==='string'?v:String(Math.round(v*10)/10);const vb=G('b','v'),pv=()=>{const v=val(l,k,C.t);if(typeof v==='string'){vb.classList.add('kc');vb.style.background=v;vb.title=v;}else vb.textContent=vs(v);};pv();lb.append(G('span','nm',kn),vb);lb.title=kn;lb.onclick=()=>{C.sel=l.id;refresh();};upTL.push(pv);s.append(lb);
          const ln=G('div','sbar'),q=l.kf[k];ln.style.left=(LBL+q[0].t*p)+'px';ln.style.width=((q[q.length-1].t-q[0].t)*p)+'px';s.append(ln);
          q.forEach(f=>{const d=G('b','kf');d.dataset.k=k;d.style.left=(LBL+f.t*p)+'px';d.title=kn+' '+vs(f.v)+'（'+f.t+' 秒）：拖曳改時間，點兩下刪除';
            d.onpointerdown=e=>{e.stopPropagation();const x0=e.clientX;let nt=f.t,m=false;const mv=v=>{if(!m&&Math.abs(v.clientX-x0)<3)return;m=true;nt=clamp(Math.round((f.t+(v.clientX-x0)/p)*C.fps)/C.fps,0,C.dur);d.style.left=(LBL+nt*p)+'px';},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);C.sel=l.id;if(m){try{runCmd('key.move',{layer:l.id,prop:k,t:f.t,to:nt});C._lbl='移動關鍵影格';commit();}catch(er){err(er);buildTL();}}else{C.t=f.t;const n=performance.now();if(lastD&&lastD.k===k&&lastD.t===f.t&&n-lastD.n<450){l.kf[k]=l.kf[k].filter(z=>z.t!==f.t);if(!l.kf[k].length){if(!k.includes('.'))l[k]=f.v;delete l.kf[k];}lastD=null;C._lbl='刪除關鍵影格';commit();return;}lastD={k,t:f.t,n};refresh();}};addEventListener('pointermove',mv);addEventListener('pointerup',up);};s.append(d);});
          at.after(s);at=s;});});}catch(e){console.warn(e);}return r;};
  let upTL=[],lastD=null;{const _b=buildTL;buildTL=function(){upTL=[];const K=$('#tracks'),y=K.scrollTop,r=_b.apply(this,arguments);if(y&&K.scrollTop!==y)K.scrollTop=y;/* 重畫後停在原來捲到的地方 */return r;};const _s=syncProps;syncProps=function(){const r=_s.apply(this,arguments);upTL.forEach(f=>f());return r;};}
  {const h=G('div','tlGrip');h.title='拖曳改時間軸高度';$('#tlWrap').prepend(h);const put=v=>{v=clamp(Math.round(v),130,Math.max(160,innerHeight-320));app.style.setProperty('--tlh',v+'px');return v;};let v0=+localStorage.getItem('raby_ae_tlh')||0;if(v0)put(v0);h.onpointerdown=e=>{e.preventDefault();const y=e.clientY,s=$('#tlWrap').offsetHeight;let v=s;const mv=q=>{v=put(s+y-q.clientY);},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);localStorage.setItem('raby_ae_tlh',v);};addEventListener('pointermove',mv);addEventListener('pointerup',up);};}
  /* ---- 屬性面板 ---- */
  let folds={};try{folds=JSON.parse(localStorage.getItem('raby_ae_folds')||'{}');}catch(e){}
  const lab=r=>{const q=r.classList.contains('srow')&&r.querySelector(':scope>label');return q?q.textContent.trim():'';},rows=e=>[...e.children].filter(x=>x.classList.contains('srow')),row1=(e,n)=>rows(e).find(r=>lab(r)===n);
  const RP=K.mkPop(true);RP.classList.add('cmpNumP');
  /* 數字欄＋▾ 拉滑桿（按碼表那幾列：數字會跟著播放頭變，所以用原本的數字欄） */
  function pair(r){const n=r.querySelector('input[type=number]'),s=r.querySelector('input[type=range]');if(!n||!s)return;const w=G('span','cmpNum'),b=G('button','','▾');b.title='拉滑桿';n.before(w);w.append(n,b);s.remove();b.addEventListener('click',()=>{if(RP._for!==b)K.closePop();RP.textContent='';RP.append(s);RP._for=b;s.value=n.value;},true);K.opener(b,RP);return w;}
  const nums=(r,u)=>{if(r)r.querySelectorAll('input[type=range]').forEach(i=>K.num(i,null,{unit:u||''}));return r;};
  function fold(key,title,els,force){els=els.filter(Boolean);if(!els.length)return;const b=G('button','cmpAdvB'),set=v=>{els.forEach(e=>e.classList.toggle('fHide',!v));b.textContent=(v?'▾ ':'▸ ')+title;b.dataset.open=v?'1':'';};b.dataset.fold=key;const p=els[0].parentNode;p.append(b,...els);b.onclick=()=>{const v=!b.dataset.open;folds[key]=v;try{localStorage.setItem('raby_ae_folds',JSON.stringify(folds));}catch(e){}set(v);};set(!!folds[key]||!!force);}
  /* 舊模組的段落一層包一層（都是插在某個標題前面），攤平成一段一個 div.aeS */
  function flatten(){const out=[],loose=[],head=[];
    const walk=(box,root)=>{let s=null;[...box.children].forEach(k=>{if(k.tagName==='H4'){s=G('div','aeS');s.append(k);if(!root)[...box.classList].forEach(c=>s.classList.add(c));out.push(s);}else if(k.classList.contains('msBox')){k.classList.add('aeS');out.push(k);}else if(k.querySelector('h4'))walk(k,false);else if(s)s.append(k);else(root?head:loose).push(k);});};
    walk(PP,true);PP.textContent='';return{out,loose,head};}
  const ORDER=['已選','預合成（','*','影片','段落','鋼筆形狀','外框線','位置與變化','現成動畫','逐字動畫','擦出','出現時間'];
  let lastSel=null;
  function tidy(){const l=sel();
    PP.querySelectorAll('.penBox>b:first-child').forEach(b=>{const h=G('h4','',b.textContent);b.replaceWith(h);});
    const{out,loose,head}=flatten();
    if(!l){const s=out[0];if(s){const sz=$('#sSize').cloneNode(true);sz.id='pSize';sz.value=$('#sSize').value;sz.onchange=()=>{$('#sSize').value=sz.value;$('#sSize').dispatchEvent(new Event('change'));};const r=row('畫面',sz);s.firstElementChild.after(r);s.firstElementChild.className='ptl0';}PP.append(...head,...out);return;}
    /* 名稱列 */
    const content=out.find(s=>!s.classList.contains('msBox')&&s.firstElementChild.textContent===l.name)||out.find(s=>/^聲音：/.test(s.firstElementChild.textContent));
    out.forEach(s=>{const h=s.firstElementChild,t=h.textContent;if(t==='遮罩（用上面那層）')h.textContent='用上面那層當遮罩';if(/^效果（投影/.test(t))h.textContent='投影、光暈、混合模式';});
    const t=G('div','ptl'),ic=G('span','ti '+l.type);ic.innerHTML=K.svg(TI(l),17);const nmS=G('span','nm',l.name);nmS.dataset.rid='L'+l.id;nmS.title='點兩下改名字';nmS.ondblclick=()=>{if(window.rabyRename)rabyRename(nmS,l.name,v=>{v=String(v||'').trim();if(v){l.name=v.slice(0,30);C._lbl='改名字';commit();}});};t.append(ic,nmS);
    const at=s=>out.find(q=>q.firstElementChild&&q.firstElementChild.textContent.startsWith(s));
    if(content){const h=content.firstElementChild;h.textContent=l.type==='text'?'文字內容':l.nul?'控制圖層':l.type==='shape'?(l.flr?'光源':'形狀'):l.type==='particles'?'粒子':l.type==='audio'?'聲音':l.type==='camera'?'鏡頭位置':'畫面';
      rows(content).forEach(r=>{const n=lab(r);if(n==='字級'){nums(r);const f=row1(content,'字型'),c=content.querySelector('#pText');r.firstElementChild.textContent='大小';if(f){const wt=r.querySelector('select');f.insertBefore(wt,f.children[2]||null);c&&c.after(f);}}else if(n==='顏色'&&l.type==='text')nums(r);else if(/^(寬|高|圓角|數量|大小|範圍寬|範圍高)$/.test(n))nums(r);});
      out.forEach(s=>s.querySelectorAll('.srow>label').forEach(q=>{const v={'素材從第幾秒開始':'從第幾秒','跟哪支影片':'哪支影片'}[q.textContent.trim()];if(v){q.title=q.textContent;q.textContent=v;}}));
      const w=row1(content,'寬'),hh=row1(content,'高');if(w&&hh){w.firstElementChild.textContent='大小';w.title='寬、高（畫面的 %）';[...hh.children].slice(1).forEach(x=>w.append(x));hh.remove();}
      }
    /* 位置與變化 */
    const pv=at('位置與變化');if(pv){const g=n=>row1(pv,n),x=g('左右位置'),y=g('上下位置');rows(pv).forEach(r=>{if(r.querySelector('.sw')){pair(r);const s=r.querySelector('button.sw');s.innerHTML=K.svg('watch',15);s.classList.add('wt');r.prepend(s);}});
      if(x&&y){const sx=x.querySelector('.wt'),sy=y.querySelector('.wt'),both=['x','y'],isOn=()=>both.some(k=>l.kf[k]&&l.kf[k].length);sy.remove();sx.title='位置動畫：開啟後，在不同時間移動圖層就會自動產生動畫';sx.onclick=()=>{if(isOn())both.forEach(k=>{if(l.kf[k]&&l.kf[k].length){l[k]=val(l,k,C.t);delete l.kf[k];}});else both.forEach(k=>{l.kf[k]=[{t:R(C.t),v:l[k],e:'inout'}];});commit();};upd.push(()=>sx.classList.toggle('on',isOn()));x.querySelector('label').textContent='位置';x.title='左右、上下（畫面的 %），也可以直接在畫面上拖';x.append(y.querySelector('.cmpNum'));y.remove();}
      [['不透明','不透明'],['大小','大小'],['旋轉','旋轉']].forEach(([n])=>{const r=g(n);if(r)r.append(G('span','u',n==='旋轉'?'°':'%'));});
      const ea=g('變化方式');if(ea){ea.firstElementChild.textContent='快慢';ea.title='套用在播放頭這一格的關鍵影格';ea.querySelectorAll('.hint').forEach(h=>h.remove());if(!hasK(l))ea.classList.add('cmpX');}
      const sp0=g('字距');if(sp0&&content&&l.type==='text'){sp0.classList.add('kfr');content.append(sp0);}
      const aG=pv.querySelector('.ancRow');if(aG){aG.classList.remove('cmpX');const af=['中心點左右','中心點上下'].map(g).filter(Boolean);af.forEach(r=>r.append(G('span','u','%')));fold('anc','中心點',[aG,...af],!!(l.ax||l.ay||['ax','ay'].some(k=>l.kf[k]&&l.kf[k].length)));}
      const fl=['上下翻轉','左右翻轉','前後距離'].map(g).filter(Boolean),mbR=loose.find(e=>/動態模糊/.test(e.textContent));if(mbR){mbR.querySelector('label:not(:first-child)').lastChild.textContent=' 動態模糊';pv.append(mbR);}
      const used=l.rx||l.ry||l.z||l.mb||['rx','ry','z'].some(k=>l.kf[k]&&l.kf[k].length);fold('pos','3D 翻轉、動態模糊',[...fl,mbR],used);}
    loose.forEach(e=>{if(!e.isConnected&&!/動態模糊/.test(e.textContent))head.push(e);});
    const tm=at('出現時間');if(tm)rows(tm).forEach(r=>{if(/^複製/.test(r.textContent))r.classList.add('cmpX');});if(l.type==='audio'&&content)rows(content).forEach(r=>{if(r.textContent.trim()==='刪除')r.classList.add('cmpX');});
    if(content&&![...content.children].slice(1).some(e=>!e.classList.contains('hint')&&!e.classList.contains('cmpX')))content.classList.add('cmpX');
    const ms=out.find(s=>s.classList.contains('msBox'));if(ms){ms.style.cssText='';[...ms.querySelectorAll('.srow')].forEach(r=>{if([...r.querySelectorAll('[data-ms]')].some(b=>/^(left|top)$/.test(b.dataset.ms)))r.classList.add('cmpX');});}
    /* 說明文字統一成 hint，收進標題旁的 i */
    out.forEach(s=>[...s.children].forEach(e=>{if(e.tagName==='DIV'&&!e.children.length&&/mut/.test(e.getAttribute('style')||''))e.classList.add('hint');if(e.tagName==='SPAN'||e.tagName==='LABEL')e.classList.add('inl');}));
    const rank=s=>{if(s===content)return ORDER.indexOf('*');const n=s.firstElementChild.textContent,i=ORDER.findIndex(o=>n.startsWith(o));if(i>=0)return i;const k=AE_SEC.findIndex(q=>base(n).startsWith(q[0]));return k<0?1.5:20+k;};
    out.map((s,i)=>[rank(s),i,s]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).forEach(q=>PP.append(q[2]));PP.prepend(t,...head);head.forEach(h=>h.style.order=-1);t.style.order=-2;
    const live=n=>{const q=known(n);return!q||!!q[1](l)||SHOW.has(l.id+'|'+q[0])||[...SHOW].some(k=>k.startsWith(l.id+'|')&&n.startsWith(k.split('|')[1]));};
    const MAIN=['文字內容','形狀','光源','粒子','聲音','畫面','控制圖層','鏡頭位置','影片','已選','位置與變化','現成動畫','逐字動畫','擦出'];
    /* 這種圖層自己的設定（調整圖層、光暈、會動的背景、頻譜…）排最前面，一般的「畫面」收著 */
    const own=secs().map(nameOf).filter(n=>!known(n)&&n!=='出現時間'&&!MAIN.includes(n)&&!/^(已選|逐字|擦出)/.test(n)),mainN=MAIN.filter(m=>!(own.length&&/^(畫面|光源)$/.test(m))).concat(own,l.pc?['預合成']:[],l.kind==='path'?['鋼筆形狀']:[],l.cnt?['數字跳動']:[]);
    K.sections(PP,{key:'raby_ae_secs',kind:()=>l.type,main:()=>mainN,more:[],hide:n=>!live(n),moreName:'用不到的段落'});
    if(l.type!=='camera'&&l.type!=='audio'&&!l.nul){const b=G('button','aeFxB');b.innerHTML=K.svg('add',15);b.append('加效果');b.style.order=140;b.title='投影、光暈、模糊、故障、光芒…（上方「效果」選單也有預設可以直接套）';b.addEventListener('click',()=>{fxP.textContent='';const grp=[['外觀',['投影','顏色效果','漸層填色','綠幕','遮罩','用上面那層']],['特效',['速度感模糊','扭曲','故障效果','光芒','殘影','馬賽克','拼貼','路徑變形','重複排列']],['文字',['文字底框','路徑文字','數字跳動','亂碼解碼']],['動起來',['運動路徑','抖動','跟著音樂動','逐格感','跟著別的圖層','表達式']]];
        grp.forEach(([gn,L])=>{const it=L.map(n=>[n,A.sec(n)]).filter(q=>q[1]);if(!it.length)return;const c=G('div','col');c.append(G('b','',gn));it.forEach(([n,e])=>{const x=G('button','',nameOf(e));if(known(nameOf(e))&&known(nameOf(e))[1](l))x.classList.add('has');x.onclick=()=>A.show(n);c.append(x);});fxP.append(c);});},true);K.opener(b,fxP,'up2');PP.append(b);}
  }
  const fxP=K.mkPop();fxP.classList.add('aeFxP');
  const _bp=buildProps;buildProps=function(){const s0=PP.scrollTop,r=_bp.apply(this,arguments);try{const l=sel();window.__aePinOn=!!(PP.querySelector('#aePin')&&PP.querySelector('#aePin').classList.contains('pri'));tidy();if(l&&l.id===lastSel)PP.scrollTop=s0;lastSel=l?l.id:null;syncProps();syncT();}catch(e){console.error(e);}return r;};
  /* 標題上左右拖＝改數字（像專業動畫軟體的藍色數字） */
  PP.addEventListener('pointerdown',e=>{const lb=e.target.closest('.srow>label');if(!lb||e.button||e.target.closest('input'))return;const i=lb.parentNode.querySelector('.cmpNum input');if(!i)return;e.preventDefault();const own=i.type==='number',v0=parseFloat(i.value)||0,st=own?(/位置/.test(lb.textContent)?.1:.5):Math.max(.1,.2);let m=false,x0=e.clientX;const mv=q=>{const d=q.clientX-x0;if(!m&&Math.abs(d)<3)return;m=true;document.body.style.cursor='ew-resize';i.value=R(v0+d*st*(q.shiftKey?5:1));if(own)i.dispatchEvent(new Event('input',{bubbles:true}));},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);document.body.style.cursor='';if(m)i.dispatchEvent(new Event('change',{bubbles:true}));};addEventListener('pointermove',mv);addEventListener('pointerup',up);});
  /* ---- 歡迎畫面 ---- */
  {const w=$('#welcome .wbox');w.querySelectorAll('.hint').forEach(h=>h.remove());w.querySelector('.wsub').textContent='或選一個範本，套了再改';$('#wBlank').textContent='從空白開始';const m=G('button','','放進照片、影片、音樂…');m.onclick=()=>X('bImg').click();$('#wBlank').parentNode.prepend(m);}
  /* ---- 快捷鍵 ---- */
  window.RABY_BTNKEYS=(window.RABY_BTNKEYS||[]).filter(k=>!['#bText','#bRect','#bEll','#aiCmdGo','#bStart','#bPlay'].includes(k[0]));
  addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)&&!/^(range|checkbox|color)$/.test(ae.type))||document.querySelector('dialog[open]')||exporting||e.ctrlKey||e.metaKey||e.altKey)return;const k=rabyKey(e),eat=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(e.key==='Escape'&&cur!=='sel'){const m=/^m/.test(cur);cur='sel';draw();syncT();if(!m)eat();return;}
    if(e.shiftKey&&k!=='q')return;
    if(e.key==='Tab'){eat();A.panels();}else if(k==='/'){eat();if(!top.classList.contains('aiOn'))A.ai();else $('#aiCmd').focus();}
    else if(k==='v'){eat();A.tool('sel');}else if(k==='t'){eat();A.tool('text');}else if(k==='g'){eat();A.tool('pen');}else if(k==='y'){eat();A.tool(cur==='anc'?'sel':'anc');}else if(k==='q'){eat();const i=SH.indexOf(cur);A.tool(i<0?(SH.find(t=>T.querySelector(`[data-t=${t}]:not(.cmpOff)`))||'rect'):SH[(i+1)%SH.length]);}
    else if(k==='u'){eat();A.reveal();}
    else if(k==='p'||k==='s'||k==='r'){if(!sel())return;eat();A.show('位置與變化');const r=rows(A.sec('位置與變化')||PP).find(q=>q.querySelector('label').textContent==={p:'位置',s:'大小',r:'旋轉'}[k]),i=r&&r.querySelector('.cmpNum input');/* v639：只把那一列亮起來，不把游標放進數字框（不然空白鍵、J K 這些快捷鍵全部失效） */if(r){r.scrollIntoView({block:'nearest'});r.style.transition='background .6s';r.style.background='rgba(255,255,255,.14)';setTimeout(()=>{r.style.background='';},700);}else if(i)i.scrollIntoView({block:'nearest'});}},true);
  $('#aiCmd').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();top.classList.remove('aiOn');$('#aiCmd').blur();}});
  {const c=commit;commit=function(){const r=c.apply(this,arguments);if(/^m/.test(cur)){cur='sel';}syncT();return r;};}
  X('bPen').addEventListener('click',()=>setTimeout(syncT,0));new MutationObserver(syncT).observe(X('bPen'),{attributes:true,attributeFilter:['class']});
  {const L=window.RABY_KEYS||[],set=(k,a)=>{const i=L.findIndex(q=>q[0]===k);i>=0?L[i]=a:L.unshift(a);};set('T',['T','文字工具：點一下打字，拖出框會自動換行']);set('Q',['Q','形狀工具：在畫面上拖出來（再按一次換下一種）']);L.splice(0,0,['V','選取工具']);L.splice(3,0,['G','鋼筆工具'],['Y','中心點工具：拖到要繞著轉、放大的那一點（再按一次回選取）'],['P／S／R','改位置／大小／旋轉'],['U','展開有關鍵影格的屬性']);const j=L.findIndex(q=>q[0]==='不能一樣的');if(j>=0)L[j][1]='T 是文字工具（專業動畫軟體的 T 是不透明度、Ctrl+T 才是文字，但 Ctrl+T 被瀏覽器佔用）';set('/',['/','打字叫 AI 改']);L.push(['Tab','藏起／打開右邊的屬性面板']);}
  document.body.classList.add('cmpUI');syncT();refresh();if(window.rabyTopFit)rabyTopFit();dispatchEvent(new Event('resize'));window.aeCompact=A;
})();
/* v427 預覽順暢：編輯時照「畫面上真的看得到的大小」畫（1080×1920 的畫布在螢幕上只有三分之一大，以前每一格都畫滿 1080×1920），
   停著、東西沒變就不重畫；播放或拖曳跟不上時再暫時降一級（停下來馬上回到清楚）。匯出、截圖一律完整大小。
   做法：draw() 期間把 C.w／C.h 和 cv 一起換成縮小的尺寸（window.__aeK＝倍率），畫完還原、圖層的 _bb 換回原尺寸。
   所以圖層的畫法一律用 C.w／C.h 算大小，不可以寫死像素；存在外面的畫布座標要乘 __aeK。
   要讀 cv 的像素：先呼叫 aeFullFrame()（完整大小、沒有選取框），或設 aePreview.full=true。 */
(function(){
  const A={full:false,auto:true,k:1,drop:0};window.aePreview=A;const stage=cv.parentElement,STEP=[.2,.25,.33,.5,.67,.8,1];
  let depth=0,dirty=true,busy=0,lastAt=0,last=null,gap=0,slow=0,fast=0,uiDrawn=false,box=null,cost=0,pend=false;
  const _draw=draw;
  const place=()=>{if(!box){const r=stage.getBoundingClientRect();box=[Math.max(20,r.width-28),Math.max(20,r.height-28)];}const s=Math.min(1,box[0]/C.w,box[1]/C.h),w=Math.max(1,Math.round(C.w*s))+'px',h=Math.max(1,Math.round(C.h*s))+'px';if(cv.style.width!==w)cv.style.width=w;if(cv.style.height!==h)cv.style.height=h;return s;};
  new ResizeObserver(()=>{box=null;dirty=true;}).observe(stage);
  const want=()=>{const s=place();if(A.full||exporting)return 1;const need=Math.min(1,s*(window.devicePixelRatio||1));let i=STEP.findIndex(v=>v>=need-.02);if(i<0)i=STEP.length-1;return STEP[Math.max(0,i-A.drop)];};
  function sized(k,fn){const W=C.w,H=C.h,w=k===1?W:Math.max(2,Math.round(W*k)),h=k===1?H:Math.max(2,Math.round(H*k));if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
    if(k===1){window.__aeK=1;return fn();}
    C.w=w;C.h=h;window.__aeK=w/W;const u=W/w,v=H/h;try{return fn();}finally{C.w=W;C.h=H;window.__aeK=1;for(const l of C.layers)if(l._bb){const b=l._bb;l._bb={...b,x:b.x*u,y:b.y*v,w:b.w*u,h:b.h*u};}}}
  draw=function(){if(depth)return _draw.apply(this,arguments);/* 預合成在畫的時候會再叫一次 */
    depth++;try{A.k=want();return sized(A.k,()=>_draw.apply(this,arguments));}finally{depth--;uiDrawn=true;dirty=true;}};
  window.aeFullFrame=()=>{const f=A.full,e=exporting;A.full=true;exporting=exporting||{cancel:false,fast:true};try{draw();}finally{A.full=f;exporting=e;dirty=true;}return cv;};
  const act=()=>{busy=performance.now()+400;};for(const t of['pointerdown','pointermove','pointerup','wheel','keydown','keyup','input','change','click','drop'])addEventListener(t,act,{capture:true,passive:true});
  /* 停著時有沒有東西變了（復原記錄、時間、選取、影片畫面、字型…） */
  const same=()=>{const v=aeAll().map(l=>l.vid?l.vid.readyState+(l.vid.seeking?'s':'')+l.vid.currentTime:'').join(),k=[hist[hi],C.layers,C.layers.length,C.t,C.sel,C.w,C.h,C.bg,C.bg2,document.fonts.status,v],r=last&&k.every((x,i)=>x===last[i]);last=k;return r;};
  let prev=0;
  window.aeLoopDraw=function(now){gap=prev?now-prev:16;prev=now;if(pend){cost=gap;pend=false;}
    if(exporting){draw();return;}
    const moving=C.playing||now<busy;
    /* 跟不上（連續幾格超過 40 毫秒）就降一級，停下來 0.3 秒後恢復 */
    if(moving&&A.auto){if(gap>40&&gap<4000){slow++;fast=0;if(slow>=3&&A.drop<3){A.drop++;slow=0;}}else if(gap<20){slow=0;if(C.playing&&A.drop&&++fast>240){A.drop--;fast=0;}}}
    else if(!moving){slow=fast=0;if(A.drop){A.drop=0;dirty=true;}}
    const s=same();if(uiDrawn&&s&&!C.playing){uiDrawn=false;return;}
    if(C.playing||now<busy||dirty||!s||now-lastAt>Math.max(300,cost*15)){draw();uiDrawn=false;dirty=false;lastAt=now;pend=true;}};
})();

/* v468 效果的數值、顏色也能做動畫：關鍵影格放在原本的 l.kf，名字用「路徑」（例 'fx.sh.dist'、'masks.0.feather'、'color'、'size'），
   所以時間軸菱形、拖曳、圖表、曲線、複製貼上、復原、存檔全部沿用。值可以是數字或 #rrggbb。
   畫之前 sync() 把播放頭那一刻的值寫回圖層（一律換新物件，不改舊的），所以每個效果自己的畫法都不用改。
   commit 前：值跟剛才寫回去的不一樣＝使用者改了 → 在播放頭記一格；存進復原記錄的一律是第一格的值（不然移動播放頭也會變成一步）。
   碼表是自動長出來的：probe() 把每條滑桿、色格試撥一下，看圖層哪個值跟著變，就知道它管哪個路徑（試撥時畫圖、commit 先停掉，撥完還原）。新做的效果段落不用另外接。 */
(function(){
  const K=window.rabyCompact,NAT=k=>PROPS.some(p=>p[0]===k)||/^(ls|ts|te|inr|tpo)$/.test(k);
  const HEX=/^#[0-9a-f]{6}$/i,isP=k=>!NAT(k);
  const SKIP=/^(id|in|out|vin|mdur|spd|inDur|outDur|uid|par|n|sides|kf|kn|ex|pc|img|vid|aud|tr|pp|stk|pin|parRef|tr|ta|scr|cnt|sweep|weight|rdl|mbShutter|_.*|[a-z]file)(\.|$)|\.(pts|fin|fout|start|dur|st|rep|rate|rel|lo|hi|seed|k|p|src|kf|rv)(\.|$)|^(wg\.f|echo\.n|spec\.n|gen\.(sp|oc|n)|dst\.sp|pfx\.sp|glt\.sp|sty\.s[xy]|tbx\.ad)$/;
  const get=(l,p)=>{let o=l;for(const k of p.split('.')){if(o==null)return undefined;o=o[k];}return o;};
  const put=(l,p,v)=>{const a=p.split('.');const go=(o,i)=>{const c=Array.isArray(o)?o.slice():{...o};c[a[i]]=i===a.length-1?v:go(o[a[i]],i+1);return c;};if(a.length===1)l[p]=v;else if(l[a[0]]!=null)l[a[0]]=go(l[a[0]],1);};
  const paths=l=>Object.keys(l.kf||{}).filter(k=>isP(k)&&l.kf[k]&&l.kf[k].length);
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),mix=(a,b,u)=>{const p=rgb(a),q=rgb(b);return'#'+p.map((v,i)=>Math.max(0,Math.min(255,Math.round(v+(q[i]-v)*u))).toString(16).padStart(2,'0')).join('');};
  const _v=val;val=function(l,k,t){if(!isP(k))return _v.apply(this,arguments);const a=l.kf&&l.kf[k];if(!a||!a.length)return get(l,k);if(typeof a[0].v!=='string')return _v.apply(this,arguments);
    if(t<=a[0].t)return a[0].v;for(let i=0;i<a.length-1;i++){const p=a[i],q=a[i+1];if(t<q.t)return mix(p.v,q.v,ez(p.e||'inout',(t-p.t)/(q.t-p.t)));}return a[a.length-1].v;};
  const near=(a,t)=>a.findIndex(x=>Math.abs(x.t-t)<.5/C.fps);
  function key(l,p,v,t,e){const a=(l.kf[p]||[]).slice(),i=near(a,t);if(i>=0)a[i]={...a[i],v,e:e||a[i].e};else a.push({t:R(t),v,e:e||'inout'});a.sort((x,y)=>x.t-y.t);l.kf[p]=a;}
  const SY=new WeakMap();
  function sync(l){const ps=paths(l);if(!ps.length)return;let sg=C.t+'';for(const p of ps)for(const k of l.kf[p])sg+='|'+k.t+','+k.v+','+k.e;const s=SY.get(l);if(s&&s.sg===sg)return;const v={};for(const p of ps){if(get(l,p)===undefined)continue;v[p]=val(l,p,C.t);if(get(l,p)!==v[p])put(l,p,v[p]);}SY.set(l,{sg,v});}
  const all=()=>{for(const l of C.layers)if(l.kf)sync(l);};
  const _d=draw;draw=function(){all();return _d.apply(this,arguments);};
  /* 遮罩刪掉一個：後面的關鍵影格跟著往前搬 */
  function shiftMasks(l,old){if(!old||!old.masks||!paths(l).some(p=>/^masks\./.test(p)))return;const now=(l.masks||[]).map(m=>m.pts),kf={...l.kf},was=paths(l).filter(p=>/^masks\./.test(p)).map(p=>[p,l.kf[p]]);if(now.length===old.masks.length)return;was.forEach(([p])=>delete kf[p]);
    was.forEach(([p,a])=>{const q=p.split('.'),j=now.indexOf((old.masks[+q[1]]||{}).pts);if(j>=0){q[1]=j;kf[q.join('.')]=a;}});l.kf=kf;SY.delete(l);sync(l);}
  const _c=commit;commit=function(){const H=hist[hi],om=H?new Map(H.layers.map(x=>[x.id,x])):new Map();
    for(const l of C.layers){if(!paths(l).length)continue;shiftMasks(l,om.get(l.id));const s=SY.get(l);
      for(const p of paths(l)){const v=get(l,p);if(v===undefined){delete l.kf[p];continue;}if(typeof v!==typeof l.kf[p][0].v)continue;if(s&&s.v[p]!==undefined&&s.v[p]!==v)key(l,p,v,C.t);}
      for(const p of paths(l))put(l,p,l.kf[p][0].v);SY.delete(l);}
    const r=_c.apply(this,arguments);all();return r;};
  /* 名字 */
  const base={color:'顏色',fill:'填色',size:'字級',w:'寬',h:'高',radius:'圓角',strokeW:'描邊粗細',stroke:'描邊顏色',sw:'外框線粗',sc:'外框線色',count:'粒子數量',psize:'粒子大小',rn:'重複幾個',rdx:'重複左右間隔',rdy:'重複上下間隔',rrot:'重複每個轉',rsc:'重複每個縮放'},SEEN={},GRP=[['fx.sh.','投影'],['fx.gl.','光暈'],['fx.cc.','調色']];
  const nice=(p,n)=>base[p]||(g=>g?g[1]+' '+n.split(' ').pop():n)(GRP.find(g=>p.startsWith(g[0])));
  window.aeKfName=(l,k)=>isP(k)?(l&&l.kn&&l.kn[k])||base[k]||SEEN[k]||k:null;
  const ONLY={count:'particles',psize:'particles',size:'text',color:'text',stroke:'text',strokeW:'text',radius:'shape',h:'shape',sw:'shape',sc:'shape',fill:'shape particles'};
  const good=(l,p)=>{const v=get(l,p);return isP(p)&&!(ONLY[p]&&!ONLY[p].includes(l.type)&&!(l.type==='image'&&p==='h'))&&!SKIP.test(p)&&(typeof v==='number'||typeof v==='string'&&HEX.test(v));};
  const leaves=(l,f)=>{const go=(o,p,d)=>{for(const k in o){const q=p?p+'.'+k:k,v=o[k];if(SKIP.test(q)||!p&&NAT(k))continue;if(typeof v==='number'||typeof v==='string')f(q,v);else if(v&&typeof v==='object'&&d<4&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype))go(v,q,d+1);}};go(l,'',0);};
  const snap=l=>{const m=new Map();leaves(l,(p,v)=>m.set(p,v));return m;};
  /* 試撥時不要真的畫、存 */
  function quiet(l,fn){const keep={...l},f=[draw,commit,refresh,buildProps,buildTL,syncProps,toast],no=()=>{};draw=commit=refresh=buildProps=buildTL=syncProps=no;try{toast=no;}catch(e){}
    try{return fn();}finally{[draw,commit,refresh,buildProps,buildTL,syncProps]=f;try{toast=f[6];}catch(e){}for(const k in l)if(!(k in keep))delete l[k];Object.assign(l,keep);}}
  const fire=(i,v)=>{i.value=v;i.dispatchEvent(new Event('input'));};
  function probe(l,i){return quiet(l,()=>{const a=snap(l),v0=i.value,num=i.type==='range';let v1;if(num){const lo=+i.min,hi=+i.max,d=(hi-lo)*.13||1;v1=+v0+d<=hi?+v0+d:+v0-d;}else v1=v0.toLowerCase()==='#123456'?'#654321':'#123456';
    let b;try{fire(i,v1);v1=i.value;b=snap(l);fire(i,v0);}catch(e){try{i.value=v0;}catch(x){}return null;}
    const ch=[...b].filter(([p,v])=>a.get(p)!==v);if(!ch.length)return null;const h=num?ch.find(q=>q[1]===+v1)||ch.find(q=>typeof q[1]==='number'):ch.find(q=>HEX.test(q[1]));if(!h)return null;const p=h[0];
    if(!num)return{i,p,to:v=>v,from:v=>v};const r0=a.get(p),k=typeof r0==='number'&&+v1!==+v0?(h[1]-r0)/(+v1-+v0):1;if(!isFinite(k)||!k)return null;const c=h[1]-k*+v1;return{i,p,to:v=>(v-c)/k,from:s=>+(k*s+c).toFixed(5)};});}
  const kname=(e,q)=>e.L.length===1?e.n:base[q.p]||e.n+' '+(e.L.indexOf(q)+1);
  let NUM=[],ROWS=[];
  if(K&&K.num){const n0=K.num;K.num=function(r){const w=n0.apply(this,arguments);r.__w=w;NUM.push(r);return w;};}
  const on=(l,e)=>e.L.some(q=>l.kf[q.p]&&l.kf[q.p].length);
  function show(l){for(const e of ROWS){if(!on(l,e))continue;quiet(l,()=>{for(const q of e.L){const v=get(l,q.p);if(v===undefined||document.activeElement===q.i&&q.i.type!=='range'&&q.i.type!=='color')continue;const s=q.to(v);if(q.i.type==='range'?Math.abs(+q.i.value-s)>1e-6:q.i.value!==s)try{fire(q.i,s);}catch(x){}}});}}
  function toggle(l,e,o){sync(l);if(on(l,e)&&!o){for(const q of e.L){delete l.kf[q.p];if(l.kn&&l.kn[q.p]){l.kn={...l.kn};delete l.kn[q.p];}}C._lbl='拿掉「'+e.n+'」動畫';}
    else{for(const q of e.L){if(get(l,q.p)===undefined)put(l,q.p,q.from(q.i.type==='range'?+q.i.value:q.i.value));l.kn={...(l.kn||{}),[q.p]:kname(e,q)};key(l,q.p,get(l,q.p),C.t);}C._lbl='「'+e.n+'」開始做動畫';}SY.delete(l);commit();}
  function deco(){const l=sel(),P=$('#props');ROWS=[];if(!l||!P)return;const m=new Map();
    for(const i of [...P.querySelectorAll('input[type=range],input[type=color]'),...NUM]){const at=i.__w||i;if(!at.isConnected||!P.contains(at))continue;const r=at.closest('.srow')||at.parentElement;if(!r||r.querySelector(':scope>.wt,:scope>button.sw')||m.get(r)&&m.get(r).some(q=>q.i===i))continue;const q=probe(l,i);if(q)(m.get(r)||m.set(r,[]).get(r)).push(q);}
    for(const[r,L]of m){const lb=r.querySelector('label'),sec=r.closest('.aeS'),h=sec&&sec.firstElementChild,t=(lb&&lb.textContent.trim())||[...r.childNodes].filter(n=>n.nodeType===3||n.nodeName==='SPAN'&&!n.classList.contains('cmpNum')).map(n=>n.textContent.trim()).filter(Boolean)[0]||'數值';const e={L,n:t.replace(/[：:]$/,''),r};
      const s=(h?[...h.childNodes].filter(n=>n.nodeType===3||n.nodeName==='SPAN'&&n.textContent.length>1).map(n=>n.textContent).join('').replace(/（.*$/,'').trim():'');if(s&&!/文字內容|形狀$|畫面$/.test(s)&&!e.n.includes(s))e.n=s.slice(0,8)+' '+e.n;if(L.length===1)e.n=nice(L[0].p,e.n);L.forEach(q=>{SEEN[q.p]=kname(e,q);});ROWS.push(e);
      const b=el('button','wt fxk');b.type='button';if(K)b.innerHTML=K.svg('watch',15);else b.textContent='⏱';b.title='「'+e.n+'」做動畫：開啟後，在不同時間改這個數值就會自己變過去；再按一次＝拿掉';b.setAttribute('aria-label',b.title);b.classList.toggle('on',on(l,e));b.onclick=v=>{v.preventDefault();v.stopPropagation();toggle(l,e);};r.classList.add('hasFxk');r.prepend(b);}
    show(l);}
  const _b=buildProps;buildProps=function(){NUM=[];all();const r=_b.apply(this,arguments);try{deco();}catch(e){console.error(e);}return r;};
  const _s=syncProps;syncProps=function(){all();const r=_s.apply(this,arguments);const l=sel();if(l&&ROWS.length&&paths(l).length)show(l);return r;};
  /* 指令 */
  const KS=CMDS['key.set'],r0=KS.run;KS.params=KS.params.replace('prop（','prop（效果的數值用路徑，例 fx.sh.dist、color，可用的看 key.props；');
  KS.run=a=>{const p=String(a.prop||'');if(NAT(p))return r0(a);const l=cmdLayer(a);if(!good(l,p))throw new Error('這個圖層沒有可以做動畫的「'+p+'」（用 key.props 看有哪些；效果要先加上去）');const c=typeof get(l,p)==='string';let v=a.value;if(c){if(!HEX.test(v))throw new Error('顏色要寫成 #rrggbb');}else{v=+v;if(!isFinite(v))throw new Error('value 要是數字');}
    sync(l);key(l,p,v,num(a.t,0,C.dur,0),pick(a.ease,EASE,'inout'));SY.delete(l);sync(l);return{keys:l.kf[p].length};};
  const KC=CMDS['key.clear'],c0=KC.run;KC.run=a=>{if(NAT(a.prop))return c0(a);const l=cmdLayer(a);if(!l.kf[a.prop])return;sync(l);delete l.kf[a.prop];SY.delete(l);};
  reg('key.props','列出一個圖層現在可以做動畫的效果數值和顏色','layer',a=>{const l=cmdLayer(a),o=[];leaves(l,(p,v)=>{if(good(l,p))o.push({prop:p,value:v,keys:(l.kf[p]||[]).length});});return o;});
})();

/* v448 面板浮動、拉大小、存工作區（shared/dock.js） */
if(window.rabyDock)rabyDock.init({tool:'ae',flex:0,col:1,panels:[['props','#props','屬性',{h:560}]],cls:[['body','noPanels']],toast,reg});
/* v476 帶透明背景的影片（shared/alphavid.js）：MOV（每格 PNG，給剪輯軟體）、WebM（VP9 透明，給網頁和本套剪輯）。
   範圍＝工作區域或整段；聲音照 __aeMix。視窗共用 v235 的「每秒張數、大小」那列。 */
(function(){
  const A=window.aeAlphaExport,ef=$('#eFmt');if(!A||!window.rabyAlpha)return;
  const b4=ef.querySelector('option[value=pngseq]'),add=(t,v)=>ef.insertBefore(new Option(t,v),b4);add('透明背景影片 MOV（給剪輯軟體，畫質最好）','amov');add('透明背景影片 WebM（檔案小，網頁和本套剪輯能用）','awebm');
  async function run(o){o=o||{};if(!C.layers.length)throw new Error('畫面上還沒有東西');const kind=o.format==='webm'?'webm':'mov',fps=Math.max(1,Math.min(60,+o.fps||C.fps||30)),scale=Math.max(.1,Math.min(1,+o.scale||1));
    const a=Math.max(0,o.from!=null?+o.from:(C.wa?C.wa.a:0)),b=Math.min(C.dur,o.to!=null?+o.to:(C.wa?C.wa.b:C.dur));if(!(b>a))throw new Error('範圍不對');const n=Math.max(1,Math.round((b-a)*fps));
    if(typeof pause==='function')pause();const sel0=C.sel,t0=C.t;let audio=null;if(window.__aeMix&&aeAll().some(l=>l.aud||l.vid)){const m=await window.__aeMix(b);if(m){const f=Math.round(a*m.sampleRate),L=Math.max(1,m.length-f);audio=new AudioBuffer({length:L,numberOfChannels:m.numberOfChannels,sampleRate:m.sampleRate});for(let c=0;c<m.numberOfChannels;c++)audio.copyToChannel(m.getChannelData(c).subarray(f,f+L),c);}}
    C.sel=null;refresh();const ex={cancel:false,fast:true,seq:true};exporting=ex;$('#expMask').style.display='grid';const bar=$('#expBar').firstElementChild;let blob;const name=A.clean(o.name);
    try{const p={w:Math.round(C.w*scale/2)*2,h:Math.round(C.h*scale/2)*2,fps,n,audio,onP:k=>bar.style.width=k*100+'%'};
      p.frame=async i=>{if(ex.cancel)throw new Error('cancel');if(i%8===7)await new Promise(r=>setTimeout(r,0));const t=a+i/fps;if(window.__aePrep)await window.__aePrep(t);const c=A.frame(t,true,1);if(c.width===p.w&&c.height===p.h)return c;const q=run.c||(run.c=document.createElement('canvas'));q.width=p.w;q.height=p.h;const x=q.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,p.w,p.h);return q;};
      blob=await rabyAlpha[kind](p);}
    finally{exporting=null;$('#expMask').style.display='none';C.t=t0;C.sel=sel0;draw();refresh();}
    const fn=name+'-透明.'+kind;window.__aeLast={blob,name:fn};if(!o.noDownload)download(blob,name+'-透明-'+stamp()+'.'+kind);toast('已匯出透明背景的影片（'+(blob.size/1048576).toFixed(1)+' MB）。放到剪輯軟體上面那條軌道，就會疊在影片上');return{format:kind,frames:n,fps,seconds:+(n/fps).toFixed(3),bytes:blob.size,audio:!!audio};}
  const _se=startExport;startExport=async function(){const v=ef.value;if(v!=='amov'&&v!=='awebm')return _se.apply(this,arguments);$('#dExp').close();try{await run({format:v.slice(1),fps:+$('#eSeqFps').value,scale:+$('#eSeqSc').value});}catch(e){toast(e.message==='cancel'?'已取消匯出':e.message);}};
  reg('export.alphaVideo','匯出透明背景的影片','format（mov／webm）, fps, from, to, scale, name, noDownload',a=>run(a));
  window.aeAlphaVideo=run;
})();
/* v519 選了好幾個圖層：屬性面板改一個設定＝全部一起改（shared/multiedit.js）。
   位置用相對移動；大小、旋轉、不透明、進出場、效果給全部；字型、顏色、外框這種只給同一種圖層；有關鍵影格的欄位不動。 */
(function(){
  const COM=/^(x|y|ax|ay|scale|rot|op|rx|ry|z|anIn|inDur|anOut|outDur|loop|fx|bm|mb|wg|dst|glt|rbl|sty|pxf|ray|cfx|echo|sweep|wpF|wpN|pst|boil|rn|rdx|rdy|rrot|rsc|rdl)$/;
  const kf=(l,k)=>Object.keys(l.kf||{}).some(p=>p===k||p.startsWith(k+'.'));
  window.aeMultiEdit=rabyMultiEdit({key:'raby_ae_multiedit',box:()=>$('#props'),main:()=>sel(),others:()=>aeMulti.ids().filter(i=>i!==C.sel).map(i=>C.layers.find(l=>l.id===i)).filter(l=>l&&!l.lock),prev:id=>hist[hi]&&hist[hi].layers.find(l=>l.id===id),
    skip:/^(id|type|name|text|cpin|in|out|img|vid|aud|vfile|mdur|vin|spd|rev|tr|trS|slow|kf|kn|ex|par|parRef|masks|matte|pin|pp|pkf|pc|adj|gen|spec|flr|cam|ap|fz|key|trk|tpl|cnt|scr|stk|ta|tp|tpo|ar|nul|hid|solo|lock|shy|lab|mps|ao|tbx|pfx)$/,
    ok(k,c,t){if(kf(c,k)||kf(t,k))return false;return COM.test(k)||c.type===t.type&&(c.type!=='shape'||k!=='kind');},
    put(t,k,v,old){if(!/^[xy]$/.test(k)||typeof v!=='number')return false;t[k]=(+t[k]||0)+v-(+old||0);return true;}});
  const _c=commit;commit=function(){let n=0;try{n=aeMultiEdit.before(C._lbl);}catch(e){console.warn(e);}const r=_c.apply(this,arguments);if(n){try{draw();}catch(e){}}return r;};
})();

/* v639 補上 After Effects 常用快捷鍵（都呼叫已經有的指令，畫面按鈕、AI 用的是同一套）：
   Ctrl+Alt+Shift+T 新文字圖層、Ctrl+Alt+Y 調整圖層、Ctrl+Alt+Shift+Y 控制圖層（空物件）、
   Ctrl+] ／ Ctrl+[ 圖層上移／下移、Ctrl+Shift+] ／ [ 移到最上／最下、
   I ／ O 跳到選到圖層的開始／結束、Shift+PageUp／PageDown 一次 10 格 */
addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;if(document.querySelector('dialog[open]')||(typeof exporting!=='undefined'&&exporting))return;
  const k=rabyKey(e),mod=e.ctrlKey||e.metaKey,run=(id,a,msg)=>{e.preventDefault();e.stopImmediatePropagation();try{act(id,a||{});if(msg)toast(msg);}catch(er){toast(er.message);}};
  if(mod&&e.altKey&&e.shiftKey&&k==='t')return run('layer.addText',{text:'文字'},'已加文字圖層（點兩下畫面改字）');
  if(mod&&e.altKey&&!e.shiftKey&&k==='y')return run('layer.addAdjust',{},'已加調整圖層');
  if(mod&&e.altKey&&e.shiftKey&&k==='y')return run('layer.addNull',{},'已加控制圖層（拿來當父圖層）');
  if(mod&&!e.altKey&&(k===']'||k==='['||e.code==='BracketRight'||e.code==='BracketLeft')){const up=k===']'||e.code==='BracketRight';return run('layer.order',{to:e.shiftKey?(up?'top':'bottom'):(up?'up':'down')});}
  if(!mod&&!e.altKey&&!e.shiftKey&&(k==='i'||k==='o')){const l=sel();if(!l)return;e.preventDefault();e.stopImmediatePropagation();pause();C.t=Math.max(0,Math.min(C.dur,k==='i'?l.in:Math.max(l.in,l.out-1/C.fps)));syncProps();return;}
  if(e.shiftKey&&!mod&&(e.key==='PageDown'||e.key==='PageUp')){e.preventDefault();e.stopImmediatePropagation();pause();C.t=Math.max(0,Math.min(C.dur,C.t+(e.key==='PageUp'?-10:10)/C.fps));syncProps();}},true);
if(window.RABY_KEYS)RABY_KEYS.push(['Ctrl+Alt+Shift+T','新文字圖層'],['Ctrl+Alt+Y／Ctrl+Alt+Shift+Y','調整圖層／控制圖層（空物件）'],['Ctrl+] ／ Ctrl+[','圖層上移／下移（加 Shift＝到最上／最下）'],['I／O','跳到選到圖層的開始／結束'],['Shift+PageUp／PageDown','一次前後 10 格']);
/* v641：方向鍵跟 After Effects 一樣：有選圖層時移動圖層 1 像素（Shift 10 像素）；Ctrl+← → 前後一格（沒選圖層時方向鍵照舊換格） */
addEventListener('keydown',e=>{const ae=document.activeElement;if(ae&&(/INPUT|TEXTAREA|SELECT/.test(ae.tagName)&&ae.type!=='range'&&ae.type!=='checkbox'||ae.isContentEditable))return;if(document.querySelector('dialog[open]')||(typeof exporting!=='undefined'&&exporting)||e.altKey)return;
  const K=e.key;if(!/^Arrow(Left|Right|Up|Down)$/.test(K))return;const mod=e.ctrlKey||e.metaKey;
  if(mod&&(K==='ArrowLeft'||K==='ArrowRight')){e.preventDefault();e.stopImmediatePropagation();pause();C.t=Math.max(0,Math.min(C.dur,C.t+(K==='ArrowLeft'?-1:1)*(e.shiftKey?10:1)/C.fps));syncProps();return;}
  if(mod)return;const l=sel();if(!l||l.lock)return;e.preventDefault();e.stopImmediatePropagation();
  const px=e.shiftKey?10:1,dx=K==='ArrowLeft'?-px:K==='ArrowRight'?px:0,dy=K==='ArrowUp'?-px:K==='ArrowDown'?px:0,x=+val(l,'x',C.t)||0,y=+val(l,'y',C.t)||0;
  try{act('layer.set',{x:Math.round((x+dx*100/C.w)*1000)/1000,y:Math.round((y+dy*100/C.h)*1000)/1000});}catch(er){toast(er.message);}},true);
if(window.RABY_KEYS)RABY_KEYS.push(['方向鍵','有選圖層時移動 1 像素（Shift 10 像素）；沒選時前後一格'],['Ctrl+← →','前後一格（Shift 10 格）']);
