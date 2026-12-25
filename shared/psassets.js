/* 讀網路下載的素材檔（v502，零套件，格式照公開說明自己寫）：rabyAsset.parse(File) → Promise<{brushes,grads,pats,shapes,styles,colors,skip:[讀不到的說明]}>
   .abr 筆刷（第 1、2、6～10 版）、.grd 漸層、.pat 圖樣（Photoshop、GIMP）、.csh 自訂形狀、.asl 圖層樣式、.aco／.ase／.act／.gpl 色票、.gbr（GIMP 筆刷）
     brushes [{name,w,h,a 濃淡 Uint8Array（圓形筆刷沒有）,size,hard,sp 間距%,ang,rnd,sj,aj,sc,cnt,oj,flow,cj,pr}]（欄位跟 psBrushDyn 一樣）
     grads [{name,st:[[位置0-1,#色碼,不透明0-1]…]}]、pats [{id,name,w,h,cv}]、shapes [{name,w,h,subs}]、styles [{name,look:{sh,ol,fx,lost},pats}]、colors [{name,hex}]
   色票只要 color.js；其他的需要 psdx.js、psd.js。 */
(function(){
'use strict';
const EXT=/\.(abr|grd|pat|csh|asl|aco|ase|act|gpl|gbr)$/i,is=f=>!!f&&EXT.test(f.name||''),isColor=f=>!!f&&/\.(aco|ase|act|gpl)$/i.test(f.name||'');
const hx=v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0'),rgb=(r,g,b)=>'#'+hx(r)+hx(g)+hx(b);
function R(u,p){const d=new DataView(u.buffer,u.byteOffset,u.byteLength);const o={p:p||0,n:u.length,u,d,u8:()=>u[o.p++],u16:()=>{o.p+=2;return d.getUint16(o.p-2);},i16:()=>{o.p+=2;return d.getInt16(o.p-2);},u32:()=>{o.p+=4;return d.getUint32(o.p-4);},i32:()=>{o.p+=4;return d.getInt32(o.p-4);},f32:()=>{o.p+=4;return d.getFloat32(o.p-4);},
    s:n=>{let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(u[o.p+i]);o.p+=n;return s;},uni:c=>{if(c==null)c=o.u32();if(c>4000||o.p+c*2>u.length)throw new Error('檔案不完整');let s='';for(let i=0;i<c;i++){const k=d.getUint16(o.p+i*2);if(k)s+=String.fromCharCode(k);}o.p+=c*2;return s;},pas:()=>o.s(o.u8()),utf:n=>{const t=new TextDecoder().decode(u.subarray(o.p,o.p+n)).replace(/\0.*$/s,'');o.p+=n;return t;}};return o;}
const bad=t=>{throw new Error(t);},desc=(u,p)=>rabyPsd.desc(u,p);
const lab=(L,a,b)=>rgb(...labRgb(L,a,b));
function labRgb(L,a,b){const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200,f=t=>t>6/29?t*t*t:(t-4/29)*108/841,X=.9642*f(fx),Y=f(fy),Z=.8249*f(fz),g=v=>255*(v<=.0031308?12.92*Math.max(0,v):1.055*Math.pow(v,1/2.4)-.055);return[g(3.1338561*X-1.6168667*Y-.4906146*Z),g(-.9787684*X+1.9161415*Y+.033454*Z),g(.0719453*X-.2289914*Y+1.4052427*Z)];}
const hsb=(h,s,v)=>{const f=k=>{const q=(k+h/60)%6;return 255*(v-v*s*Math.max(0,Math.min(q,4-q,1)));};return rgb(f(5),f(3),f(1));};
const cmyk=(c,m,y,k)=>rgb(255*(1-c)*(1-k),255*(1-m)*(1-k),255*(1-y)*(1-k));
/* ---------- 色票 ---------- */
function aco(u){const r=R(u),out=[];const list=v=>{const n=r.u16(),L=[];for(let i=0;i<n&&r.p+10<=r.n;i++){const sp=r.u16(),a=r.u16(),b=r.u16(),c=r.u16(),e=r.u16(),s=x=>x>32767?x-65536:x;let nm='';if(v===2)nm=r.uni();
      const h=sp===0?rgb(a/257,b/257,c/257):sp===1?hsb(a/65535*360,b/65535,c/65535):sp===2?cmyk(1-a/65535,1-b/65535,1-c/65535,1-e/65535):sp===7?lab(a/100,s(b)/100,s(c)/100):sp===8?(g=>rgb(g,g,g))(255*(1-Math.min(1,a/10000))):null;if(h)L.push({name:nm.trim(),hex:h});}return L;};
  let v=r.u16();if(v!==1&&v!==2)bad('這不是色票檔');let L=list(v);if(v===1&&r.p+4<=r.n&&r.u16()===2){try{const q=list(2);if(q.length)L=q;}catch(e){}}return L.map((c,i)=>({name:c.name||c.hex.toUpperCase(),hex:c.hex}));}
function ase(u){const r=R(u),out=[];if(r.s(4)!=='ASEF')bad('這不是色票檔（.ase 也有一種是像素動畫，那種不行）');r.p+=4;const n=r.u32();let g='';for(let i=0;i<n&&r.p+6<=r.n;i++){const t=r.u16(),len=r.u32(),e=r.p+len;if(t===0xc001)g=r.uni(r.u16());else if(t===0xc002)g='';else if(t===1){const nm=r.uni(r.u16()).trim(),m=r.s(4),f=()=>r.f32()||0;let h=null;if(m==='RGB ')h=rgb(f()*255,f()*255,f()*255);else if(m==='CMYK')h=cmyk(f(),f(),f(),f());else if(m==='Gray'){const k=f()*255;h=rgb(k,k,k);}else if(m==='LAB '){let L=f();if(L<=1.001)L*=100;h=lab(L,f(),f());}
      if(h)out.push({name:nm||h.toUpperCase(),hex:h,group:g});}r.p=e;}return out;}
function act(u){let n=256;if(u.length===772){n=u[768]<<8|u[769];if(!n||n>256)n=256;}else if(u.length!==768)bad('這不是色盤檔');const out=[],S=new Set();for(let i=0;i<n;i++){const h=rgb(u[i*3],u[i*3+1],u[i*3+2]);if(!S.has(h)){S.add(h);out.push({name:h.toUpperCase(),hex:h});}}return out;}
function gpl(u){const t=new TextDecoder().decode(u);if(!/^GIMP Palette/.test(t))bad('這不是色票檔');return t.split(/\r?\n/).map(l=>/^\s*(\d+)\s+(\d+)\s+(\d+)\s*(.*)$/.exec(l)).filter(Boolean).map(m=>{const h=rgb(+m[1],+m[2],+m[3]);return{name:(m[4]||'').trim()||h.toUpperCase(),hex:h};});}
/* ---------- 筆刷 ---------- */
function bitmap(r,end){const y=r.i32(),x=r.i32(),h=r.i32()-y,w=r.i32()-x,dep=r.u16(),cp=r.u8();if(!(w>0&&h>0)||w>10000||h>10000||(dep!==8&&dep!==16)||cp>1)bad('筆尖資料不對');const bp=dep/8,rb=w*bp,raw=new Uint8Array(rb*h);
  if(cp===0){if(r.p+raw.length>r.n)bad('檔案不完整');raw.set(r.u.subarray(r.p,r.p+raw.length));}else{const L=[];for(let i=0;i<h;i++)L.push(r.u16());let s=r.p;const u=r.u;for(let q=0;q<h;q++){let i=s,j=q*rb;const e=Math.min(s+L[q],r.n),J=j+rb;s+=L[q];while(i<e&&j<J){const v=u[i++];if(v<128)for(let k=0;k<=v&&j<J;k++)raw[j++]=u[i++];else if(v>128){const g=u[i++];for(let k=257-v;k>0&&j<J;k--)raw[j++]=g;}}}}
  if(bp===1)return{w,h,a:raw};const a=new Uint8Array(w*h);let mx=0;for(let i=0;i<a.length;i++)mx=Math.max(mx,raw[i*2]<<8|raw[i*2+1]);const k=mx>32768?255/65535:255/32768;for(let i=0;i<a.length;i++)a[i]=(raw[i*2]<<8|raw[i*2+1])*k;return{w,h,a};}
function abr(u,skip){const r=R(u),v=r.u16(),out=[],pats=[];let lost=0;
  if(v===1||v===2){const n=r.u16();for(let i=0;i<n&&r.p+6<=r.n;i++){const t=r.u16(),len=r.u32(),end=r.p+len;try{r.p+=4;const sp=r.u16();if(t===1){const D=r.u16(),rd=r.u16(),an=r.i16(),hd=r.u16();out.push({name:'圓形 '+D,size:D,hard:hd/100,sp:sp||25,ang:-an,rnd:rd});}
        else if(t===2){const nm=v===2?r.uni():'';r.p+=9;const b=bitmap(r,end);out.push({name:nm||'筆刷 '+(i+1),...b,size:Math.max(b.w,b.h),sp:sp||25});}}catch(e){lost++;}r.p=end;}}
  else if(v>=6&&v<=10){const mv=r.u16(),S=new Map(),D=[];while(r.p+12<=r.n){if(r.s(4)!=='8BIM')break;const t=r.s(4),len=r.u32(),end=Math.min(r.n,r.p+len);try{
        if(t==='samp')while(r.p+4<=end){let n=r.u32();n+=(4-n%4)%4;const e=Math.min(end,r.p+n);try{const id=r.pas();r.p+=mv===1?10:264;S.set(id,bitmap(r,e));}catch(x){lost++;}r.p=e;}
        else if(t==='desc'){const o=desc(u,r.p+4);D.push(...(o.Brsh||[]));}
        else if(t==='patt')pats.push(...rabyPsdX.patterns(u.subarray(r.p,end)));}catch(x){}r.p=end+(4-end%4)%4;}
    const MX={Mltp:'mul',Sbtr:'sub',blendSubtraction:'sub',Drkn:'dark',Ovrl:'over',CDdg:'dodge',CBrn:'burn',linearBurn:'lburn',hardMix:'hard',Hght:'height',linearHeight:'height'},pc=(x,z)=>x==null?z:+x,J=(q,z)=>q?pc(q.jitter,z||0):0,used=new Set();let tex=0,dual=0,odd=0;
    for(const b of D){const q=b.Brsh||{},o={name:String(b['Nm  ']||q['Nm  ']||'').trim(),size:pc(q.Dmtr,30),ang:-pc(q.Angl,0),rnd:pc(q.Rndn,100),sp:q.Intr===false?10:Math.max(1,pc(q.Spcn,25))};const sid=q.sampledData&&String(q.sampledData).replace(/\0/g,'');
      if(sid){const s=S.get(sid);if(!s){lost++;continue;}used.add(sid);Object.assign(o,s);}else if(q.Hrdn!=null)o.hard=q.Hrdn/100;else{odd++;continue;}
      if(b.useTipDynamics){o.sj=J(b.szVr);o.aj=J(b.angleDynamics)*1.8;o.pr=b.szVr&&b.szVr.bVTy===2?'size':'none';if(b.angleDynamics&&(b.angleDynamics.bVTy===6||b.angleDynamics.bVTy===5))o.dir=true;}else o.pr='none';
      if(b.useScatter){o.sc=J(b.scatterDynamics)/2;o.cnt=Math.max(1,Math.min(16,pc(b['Cnt '],1)));}
      if(b.usePaintDynamics){o.oj=Math.max(J(b.opVr),J(b.prVr));if(o.pr==='none'&&[b.opVr,b.prVr].some(z=>z&&z.bVTy===2))o.pr='op';}
      if(b.useColorDynamics)o.cj=J(b.clVr);const to=b.toolOptions;if(to&&to.brushPreset!==false&&to.flow!=null&&to.flow<100)o.flow=Math.max(1,to.flow);if(b.useTexture&&b.Txtr){o.tex={id:String(b.Txtr.Idnt||'').replace(/\0/g,''),sc:pc(b.textureScale,100),d:pc(b.textureDepth,100),m:MX[b.textureBlendMode]||'mul',inv:!!b.InvT,br:pc(b.textureBrightness,0),ct:pc(b.textureContrast,0)};if(!pats.some(p=>p.id===o.tex.id)){delete o.tex;tex++;}}
      const z=b.dualBrush;if(z&&z.useDualBrush){const e=z.Brsh||{},s2=e.sampledData&&S.get(String(e.sampledData).replace(/\0/g,''));if(s2||e.Hrdn!=null)o.dual={...(s2||{hard:e.Hrdn/100}),s:pc(e.Dmtr,30)/Math.max(1,o.size)*100,sp:Math.max(1,pc(z.Spcn,pc(e.Spcn,25))),ang:-pc(e.Angl,0),rnd:pc(e.Rndn,100),sc:z.useScatter?J(z.scatterDynamics)/2:0,cnt:Math.max(1,Math.min(16,pc(z['Cnt '],1))),aj:0,m:MX[z.BlnM]||'mul'};else dual++;}
      if(!o.name)o.name=o.a?'筆刷 '+(out.length+1):'圓形 '+Math.round(o.size);out.push(o);}
    /* 沒有說明的筆尖也收 */let k=0;for(const[id,s]of S)if(!used.has(id)&&!D.some(b=>b.dualBrush&&b.dualBrush.Brsh&&String(b.dualBrush.Brsh.sampledData||'').replace(/\0/g,'')===id))out.push({name:'筆尖 '+(++k),...s,size:Math.max(s.w,s.h),sp:25});
    if(tex)skip.push(tex+' 個筆刷的紋理圖不在檔案裡，畫出來沒有那層紋理');if(dual)skip.push(dual+' 個雙重筆刷的第二個筆尖帶不進來');if(odd)skip.push(odd+' 個毛刷、噴槍筆尖帶不進來');}
  else bad('讀不懂這一版的筆刷檔（第 '+v+' 版）');
  if(lost)skip.push(lost+' 個筆刷資料壞掉，沒有帶進來');if(!out.length)bad('這個檔案裡沒有找到筆刷');return{brushes:out,pats};}
function gbr(u){const r=R(u),hd=r.u32(),v=r.u32(),w=r.u32(),h=r.u32(),bp=r.u32();if(r.s(4)!=='GIMP'||!(w>0&&h>0)||w*h>36e6)bad('這不是筆刷檔');const sp=r.u32(),nm=r.utf(hd-28),a=new Uint8Array(w*h);for(let i=0;i<a.length;i++)a[i]=bp===4?u[hd+i*4+3]:u[hd+i];return[{name:nm||'筆刷',w,h,a,size:Math.max(w,h),sp:sp||25}];}
/* ---------- 漸層、圖樣、形狀、樣式 ---------- */
function grd(u,skip){const r=R(u);if(r.s(4)!=='8BGR')bad('這不是漸層檔');const v=r.u16();if(v!==5)bad('這是很舊的漸層檔（第 '+v+' 版），請先用新一點的軟體另存一次');const o=desc(u,r.p+4),out=[];let ns=0;for(const q of o.GrdL||[]){const g=q.Grad||q;if(!g.Clrs||!g.Clrs.length){ns++;continue;}g.Clrs.forEach(c=>{if(c['Clr ']==null)c['Clr ']={'Rd  ':c.Type==='BckC'?255:0,'Grn ':c.Type==='BckC'?255:0,'Bl  ':c.Type==='BckC'?255:0};});const st=rabyPsdX.stops(g);if(st)out.push({name:String(g['Nm  ']||'漸層').replace(/^.*=/,'').trim()||'漸層',st});}
  if(ns)skip.push(ns+' 個雜訊漸層帶不進來');return out;}
function pat(u){const r=R(u);if(r.s(4)!=='8BPT'){r.p=0;const hd=r.u32();r.u32();const w=r.u32(),h=r.u32(),bp=r.u32();if(r.s(4)!=='GPAT'||!(w>0&&h>0)||w*h>36e6)bad('這不是圖樣檔');const nm=r.utf(hd-24),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),I=x.createImageData(w,h);for(let i=0;i<w*h;i++){const s=hd+i*bp,k=bp<3;I.data[i*4]=u[s];I.data[i*4+1]=u[s+(k?0:1)];I.data[i*4+2]=u[s+(k?0:2)];I.data[i*4+3]=bp===4?u[s+3]:bp===2?u[s+1]:255;}x.putImageData(I,0,0);return[{id:'g'+w+'x'+h+'-'+nm,name:nm||'圖樣',w,h,cv:c}];}
  if(r.u16()!==1)bad('讀不懂這一版的圖樣檔');const n=r.u32(),out=[];for(let i=0;i<n&&r.p+20<r.n;i++){/* 每個圖樣前面沒有長度，先算出它到哪裡 */const s=r.p;if(r.u32()!==1)break;const mode=r.u32();r.p+=4;r.uni();r.pas();if(mode===2){r.p+=768;if(r.d.getUint32(r.p)!==3)r.p+=4;}if(r.u32()!==3)break;const e=r.u32()+r.p,b=new Uint8Array(4+e-s+4);new DataView(b.buffer).setUint32(0,e-s);b.set(u.subarray(s,e),4);out.push(...rabyPsdX.patterns(b));r.p=e;}
  if(!out.length)bad('這個檔案裡沒有讀得到的圖樣');return out;}
function csh(u){const r=R(u);if(r.s(4)!=='cush')bad('這不是形狀檔');if(r.u32()!==2)bad('讀不懂這一版的形狀檔');const n=r.u32(),out=[];for(let i=0;i<n&&r.p+8<r.n;i++){const nm=r.uni();r.p+=(4-r.p%4)%4;if(r.u32()!==1)break;const len=r.u32(),e=r.p+len;r.pas();const y0=r.i32(),x0=r.i32(),y1=r.i32(),x1=r.i32(),w=x1-x0,h=y1-y0;if(w>0&&h>0){const P=rabyPsdX.path(u.subarray(r.p,e),w,h,r.d.getUint32(r.p)===3?null:0);if(P.subs.length)out.push({name:nm||'形狀 '+(i+1),w,h,subs:P.subs});}r.p=e;}
  if(!out.length)bad('這個檔案裡沒有讀得到的形狀');return out;}
function asl(u,skip){const r=R(u);r.u16();if(r.s(4)!=='8BSL')bad('這不是圖層樣式檔');r.u16();const pl=r.u32(),pats=pl?rabyPsdX.patterns(u.subarray(r.p,r.p+pl)):[];r.p+=pl;const n=r.u32(),out=[],P=new Map(pats.map(p=>[p.id,p])),lost=new Set();for(let i=0;i<n&&r.p+8<r.n;i++){const len=r.u32(),e=r.p+len;try{const a=desc(u,r.p+4),b=desc(u,rabyPsd.desc.end+4),fx=b.Lefx||b;const L=rabyPsdX.effects(fx,{a:120,h:30},{pat:id=>P.get(id)});L.lost.forEach(t=>lost.add(t));const nm=String(a['Nm  ']||'樣式').replace(/^.*=/,'').trim(),bo=b.blendOptions;if(bo&&bo.fillOpacity!=null)L.fill=bo.fillOpacity/100;
      if(L.sh||L.ol||Object.keys(L.fx).length)out.push({name:nm||'樣式 '+(i+1),look:L,pats:L.fx.po?[L.fx.po.pat.slice(1)]:[]});}catch(x){}/* 有的檔案補到 4 的倍數、有的沒有：看下一個是不是描述的開頭（16） */r.p=e;for(let k=0;k<4;k++)if(e+k+8<=r.n&&r.d.getUint32(e+k+4)===16){r.p=e+k;break;}}
  if(lost.size)skip.push('樣式裡有些設定這裡沒有：'+[...lost].slice(0,4).join('、'));if(!out.length)bad('這個檔案裡沒有讀得到的樣式');return{styles:out,pats};}
async function parse(f){const u=new Uint8Array(await f.arrayBuffer()),x=(/\.([^.]+)$/.exec(f.name)||[])[1].toLowerCase(),o={name:f.name.replace(/\.[^.]+$/,''),brushes:[],grads:[],pats:[],shapes:[],styles:[],colors:[],skip:[]};if(u.length<20)bad('檔案是空的');
  try{if(x==='abr')Object.assign(o,abr(u,o.skip));else if(x==='gbr')o.brushes=gbr(u);else if(x==='grd')o.grads=grd(u,o.skip);else if(x==='pat')o.pats=pat(u);else if(x==='csh')o.shapes=csh(u);else if(x==='asl')Object.assign(o,asl(u,o.skip));else if(x==='aco')o.colors=aco(u);else if(x==='ase')o.colors=ase(u);else if(x==='act')o.colors=act(u);else if(x==='gpl')o.colors=gpl(u);else bad('不認得這種檔案');}
  catch(e){throw e instanceof RangeError?new Error('檔案不完整或壞掉了'):e;}return o;}
window.rabyAsset={parse,is,isColor,EXT};
})();
