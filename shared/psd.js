/* 芮比 PSD 讀取器：零套件，只用瀏覽器內建（DataView、DecompressionStream、canvas）。
   window.rabyPsd.parse(arrayBuffer) → Promise<{w,h,mode,depth,layers:[{kind:'pixel'|'adjust'|'group',name,gid,…}],merged,notes:[]}>
   只讀；寫檔在 psdsave.js。能讀：RGB／灰階／CMYK（簡單換算），8 或 16 位元，無壓縮／RLE／ZIP／ZIP+預測，
   圖層位置、透明度、混合模式、顯示隱藏、剪裁遮色片、圖層遮罩、群組。
   調整圖層（RGB 檔）：亮度對比、色階、曲線、曝光度、色相飽和度（全部）、黑白、負片、色調分離、臨界值、色版混合器、選取顏色、漸層對應，純色填滿圖層會變成圖片圖層。
   群組照原本的層次（小群組也留著）。
   不能讀：其他調整圖層（自然飽和度、色彩平衡…）、圖層樣式（陰影、外框…）、文字可編輯（只讀到已經畫好的像素）、智慧型物件內容（只讀預覽像素）、
   向量遮色片、Lab／索引色／32 位元／1 位元。這些會寫進 notes，讓畫面照實告訴使用者。 */
(function(){
'use strict';
const BM={'norm':'source-over','pass':'source-over','mul ':'multiply','scrn':'screen','over':'overlay','dark':'darken','lite':'lighten','div ':'color-dodge','idiv':'color-burn','hLit':'hard-light','sLit':'soft-light','diff':'difference','smud':'exclusion','lddg':'lighter','lLit':'linear-light','hue ':'hue','sat ':'saturation','colr':'color','lum ':'luminosity'};
const ADJ={brit:1,levl:1,curv:1,expA:1,hue2:1,blnc:1,blwh:1,phfl:1,mixr:1,clrL:1,nvrt:1,post:1,thrs:1,grdm:1,selc:1,vibA:1,SoCo:1,GdFl:1,PtFl:1};

function cv(w,h){const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);return c;}
async function inflate(u8){
  if(typeof DecompressionStream==='undefined')throw new Error('這個瀏覽器不支援讀取壓縮的 PSD，請改用新版 Chrome');
  const ds=new DecompressionStream('deflate'),w=ds.writable.getWriter();
  w.write(u8).catch(()=>{});w.close().catch(()=>{});
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());}
function unpack(src,p,end,out,o,len){
  const stop=o+len;
  while(p<end&&o<stop){let n=src[p++];if(n>127)n-=256;
    if(n>=0){let c=n+1;while(c--&&o<stop)out[o++]=src[p++];}
    else if(n!==-128){const v=src[p++];let c=1-n;while(c--&&o<stop)out[o++]=v;}}}
function undoPred(raw,w,h,bpp){
  if(bpp===1){for(let y=0;y<h;y++){const b=y*w;for(let x=1;x<w;x++)raw[b+x]=(raw[b+x]+raw[b+x-1])&255;}}
  else{for(let y=0;y<h;y++){const b=y*w*2;for(let x=1;x<w;x++){const i=b+x*2,pr=b+(x-1)*2;const v=(((raw[i]<<8)|raw[i+1])+((raw[pr]<<8)|raw[pr+1]))&65535;raw[i]=v>>8;raw[i+1]=v&255;}}}}
/* 讀一個頻道，回傳 w*h 個 0~255 的值 */
async function readChannel(u8,pos,end,w,h,depth,psb){
  if(w<=0||h<=0)return new Uint8Array(0);
  if(depth!==8&&depth!==16)throw new Error('不支援 '+depth+' 位元的 PSD');
  const bpp=depth/8,rb=w*bpp,comp=(u8[pos]<<8)|u8[pos+1];pos+=2;let raw;
  if(comp===0){raw=u8.subarray(pos,pos+rb*h);}
  else if(comp===1){
    const cs=psb?4:2,counts=new Array(h);let p=pos;
    for(let y=0;y<h;y++){counts[y]=cs===2?((u8[p]<<8)|u8[p+1]):(u8[p]*16777216+(u8[p+1]<<16)+(u8[p+2]<<8)+u8[p+3]);p+=cs;}
    raw=new Uint8Array(rb*h);
    for(let y=0;y<h;y++){unpack(u8,p,p+counts[y],raw,y*rb,rb);p+=counts[y];}}
  else if(comp===2||comp===3){raw=await inflate(u8.subarray(pos,end));if(raw.length<rb*h){const t=new Uint8Array(rb*h);t.set(raw);raw=t;}if(comp===3)undoPred(raw,w,h,bpp);}
  else throw new Error('不認得的壓縮方式 '+comp);
  if(raw.length<rb*h){const t=new Uint8Array(rb*h);t.set(raw);raw=t;}
  if(bpp===1)return raw.subarray(0,w*h);
  const out=new Uint8Array(w*h);for(let i=0;i<out.length;i++)out[i]=raw[i*2];return out;}

function u16(d,p){return d.getUint16(p);}
function str4(u8,p){return String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);}
function utf16(d,p,n){let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(d.getUint16(p+i*2));return s.replace(/\0+$/,'');}

/* 把頻道合成 RGBA。mode：1 灰階、3 RGB、4 CMYK */
function toRGBA(ch,w,h,mode){
  const n=w*h,o=new Uint8ClampedArray(n*4),a=ch.a;
  if(mode===3){const R=ch[0],G=ch[1],B=ch[2];for(let i=0,j=0;i<n;i++,j+=4){o[j]=R?R[i]:0;o[j+1]=G?G[i]:0;o[j+2]=B?B[i]:0;o[j+3]=a?a[i]:255;}}
  else if(mode===1){const K=ch[0];for(let i=0,j=0;i<n;i++,j+=4){const v=K?K[i]:0;o[j]=o[j+1]=o[j+2]=v;o[j+3]=a?a[i]:255;}}
  else if(mode===4){const C=ch[0],M=ch[1],Y=ch[2],K=ch[3];for(let i=0,j=0;i<n;i++,j+=4){const k=K?K[i]:255;o[j]=(C?C[i]:255)*k/255;o[j+1]=(M?M[i]:255)*k/255;o[j+2]=(Y?Y[i]:255)*k/255;o[j+3]=a?a[i]:255;}}
  return o;}
function canvasOf(rgba,w,h){const c=cv(w,h);c.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);return c;}

/* ---------- 調整圖層的設定 ---------- */
const ADJNAME={brit:'亮度／對比',levl:'色階',curv:'曲線',expA:'曝光度',hue2:'色相／飽和度',blnc:'色彩平衡',blwh:'黑白',phfl:'相片濾鏡',mixr:'色版混合器',clrL:'顏色查詢',nvrt:'負片',post:'色調分離',thrs:'臨界值',grdm:'漸層對應',selc:'選取顏色',vibA:'自然飽和度',SoCo:'純色填滿',GdFl:'漸層填滿',PtFl:'圖樣填滿'};
/* Photoshop 的「描述」格式（key → 值），只讀調整圖層用得到的型別 */
function readDesc(dv,u8,p){
  const id=()=>{const n=dv.getUint32(p);p+=4;const t=n===0?4:n;let s='';for(let i=0;i<t;i++)s+=String.fromCharCode(u8[p+i]);p+=t;return s;};
  const ustr=()=>{const n=dv.getUint32(p);p+=4;let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(dv.getUint16(p+i*2));p+=n*2;return s.replace(/\0+$/,'');};
  const val=(t)=>{
    if(t==='long'){const v=dv.getInt32(p);p+=4;return v;}
    if(t==='doub'){const v=dv.getFloat64(p);p+=8;return v;}
    if(t==='UntF'||t==='UnFl'){p+=4;const v=dv.getFloat64(p);p+=8;return v;}
    if(t==='bool'){return !!u8[p++];}
    if(t==='enum'){id();return id();}
    if(t==='TEXT')return ustr();
    if(t==='Objc'||t==='GlbO')return obj();
    if(t==='VlLs'){const n=dv.getUint32(p);p+=4;const a=[];for(let i=0;i<n;i++){const tt=String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);p+=4;a.push(val(tt));}return a;}
    if(t==='comp'){p+=8;return 0;}
    if(t==='type'||t==='GlbC'){ustr();return id();}
    if(t==='tdta'||t==='alis'){const n=dv.getUint32(p);p+=4+n;return null;}
    throw new Error('desc '+t);};
  const obj=()=>{ustr();id();const n=dv.getUint32(p);p+=4;const o={};for(let i=0;i<n;i++){const k=id();const t=String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);p+=4;o[k]=val(t);}return o;};
  return obj();}
function descOf(raw){const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);return readDesc(dv,raw,4);}
/* 回傳芮比 PS 的調整 {k,p}；純色填滿回傳 {fill}；不支援回傳 null。part：只讀到一部分時的說明 */
function readAdj(key,raw,cged){
  const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),i16=o=>dv.getInt16(o),u16=o=>dv.getUint16(o);
  if(key==='nvrt')return{k:'inv',p:{}};
  if(key==='post')return{k:'po',p:{n:u16(0)}};
  if(key==='thrs')return{k:'th',p:{v:u16(0)}};
  if(key==='brit'){let br=i16(0),ct=i16(2),legacy=true;
    if(cged){const o=descOf(cged);if(o.Brgh!=null)br=o.Brgh;if(o.Cntr!=null)ct=o.Cntr;legacy=!!o.useLegacy;}
    return{k:'bc',p:{br,ct,legacy}};}
  if(key==='expA')return{k:'ex',p:{ev:dv.getFloat32(2),of:dv.getFloat32(6),gm:dv.getFloat32(10)}};
  if(key==='levl'){const rec=i=>{const o=2+i*10;return[i16(o),i16(o+2),i16(o+4),i16(o+6),i16(o+8)];};
    const c=rec(0),chs=[rec(1),rec(2),rec(3)].map(x=>({bk:x[0],wh:x[1],ol:x[2],oh:x[3],ga:x[4]}));
    const plain=x=>x.bk===0&&x.wh===255&&x.ol===0&&x.oh===255&&x.ga===100;
    const p={bk:c[0],wh:c[1],ol:c[2],oh:c[3],ga:c[4]};if(!chs.every(plain))p.chs=chs;return{k:'lv',p};}
  if(key==='curv'){let o=0;const isMap=raw[o];o+=1;const ver=u16(o);o+=2;const cmap=dv.getUint32(o);o+=4;if(isMap)return null;
    const pts={};let chans=[];if(ver===1){for(let c=0;c<32;c++)if(cmap>>c&1)chans.push(c);}else chans=Array.from({length:cmap},(_,i)=>i);
    for(const ch of chans){const n=u16(o);o+=2;const a=[];for(let i=0;i<n;i++){a.push([u16(o+2),u16(o)]);o+=4;}pts[ch]=a;}
    if(o+10<=raw.length&&String.fromCharCode(raw[o],raw[o+1],raw[o+2],raw[o+3])==='Crv '){o+=6;const n=dv.getUint32(o);o+=4;for(const k in pts)delete pts[k];
      for(let j=0;j<n;j++){const ch=u16(o),m=u16(o+2);o+=4;const a=[];for(let i=0;i<m;i++){a.push([u16(o+2),u16(o)]);o+=4;}pts[ch]=a;}}
    for(const k in pts){const a=pts[k];if(a.length===2&&a[0][0]===0&&a[0][1]===0&&a[1][0]===255&&a[1][1]===255)delete pts[k];}
    const p={y0:0,y1:64,y2:128,y3:192,y4:255,pts};return{k:'cv',p};}
  if(key==='hue2'){const cz=raw[2],c=[i16(4),i16(6),i16(8)],m=[i16(10),i16(12),i16(14)];const bands=[];
    for(let b=0;b<6;b++){const o=16+b*14;if(o+14>raw.length)break;if(i16(o+8)||i16(o+10)||i16(o+12))bands.push([i16(o),i16(o+2),i16(o+4),i16(o+6),i16(o+8),i16(o+10),i16(o+12)]);}
    const r=cz?{k:'hs',p:{hue:((c[0]%360)+360)%360>180?((c[0]%360)+360)%360-360:((c[0]%360)+360)%360,sa:c[1],li:c[2],cz:true}}:{k:'hs',p:{hue:m[0],sa:m[1],li:m[2],cz:false}};
    if(bands.length&&!cz)r.p.bands=bands;return r;}
  if(key==='blwh'){const o=descOf(raw);const g=(k,d)=>o[k]!=null?o[k]:d;
    const r={k:'bw',p:{re:g('Rd  ',40),ye:g('Yllw',60),gr:g('Grn ',40),cy:g('Cyn ',60),bl:g('Bl  ',20),ma:g('Mgnt',80)}};
    if(o.useTint)r.part='的「色調」沒有套用（只變成黑白）';return r;}
  if(key==='mixr'){const m=u16(2),v=i=>i16(4+i*2),r={k:'cm',p:{rr:v(0),rg:v(1),rb:v(2),gr:v(5),gg:v(6),gb:v(7),br:v(10),bg:v(11),bb:v(12),mono:!!m}};if(v(4)||(!m&&(v(9)||v(14))))r.part='的「常數」沒有套用';return r;}
  if(key==='selc'){const v={};['re','ye','gr','cy','bl','ma','wh','ne','bk'].forEach((n,j)=>{v[n]=[0,1,2,3].map(c=>i16(12+j*8+c*2));});return{k:'sc',p:{abs:!!u16(2),v}};}
  if(key==='grdm'){const ver=u16(0);if(ver!==1&&ver!==3)return null;let o=4+(ver===3?4:0);o+=4+dv.getUint32(o)*2;const n=u16(o);o+=2;const st=[];for(let i=0;i<n;i++,o+=20){if(u16(o+8)!==0)return null;st.push([dv.getUint32(o)/4096,'#'+[10,12,14].map(c=>(u16(o+c)>>8).toString(16).padStart(2,'0')).join('')]);}
    if(st.length<2)return null;return{k:'gm',p:{st,rev:!!raw[2]}};}
  if(key==='SoCo'){const o=descOf(raw),c=o['Clr ']||{};const ch=v=>Math.max(0,Math.min(255,Math.round(v||0)));
    if(c['Rd  ']==null)return null;return{fill:'rgb('+ch(c['Rd  '])+','+ch(c['Grn '])+','+ch(c['Bl  '])+')'};}
  return null;}

async function parse(buf){
  const u8=new Uint8Array(buf),d=new DataView(buf),notes=[];
  if(u8.length<30||str4(u8,0)!=='8BPS')throw new Error('這不是 PSD 檔（開頭不對）');
  const ver=u16(d,4);if(ver!==1&&ver!==2)throw new Error('不認得的 PSD 版本');
  const psb=ver===2,nch=u16(d,12),H=d.getUint32(14),W=d.getUint32(18),depth=u16(d,22),mode=u16(d,24);
  if(!(mode===1||mode===3||mode===4)){const nm={0:'點陣圖',2:'索引色',7:'多色調',8:'雙色調',9:'Lab'}[mode]||('模式 '+mode);throw new Error('這個 PSD 是「'+nm+'」色彩模式，目前只能讀 RGB、灰階、CMYK。請在 Photoshop 先轉成 RGB 再存');}
  if(depth!==8&&depth!==16)throw new Error('這個 PSD 是 '+depth+' 位元，目前只能讀 8 或 16 位元');
  if(W*H>150e6)throw new Error('畫布太大（'+W+'×'+H+'），瀏覽器吃不下');
  let p=26;
  p+=4+d.getUint32(p);                   /* 色彩模式資料 */
  p+=4+d.getUint32(p);                   /* 影像資源 */
  const lmLen=psb?Number(d.getBigUint64(p)):d.getUint32(p);p+=psb?8:4;
  const lmEnd=p+lmLen;
  const layers=[];let mergedAlpha=false;
  if(lmLen>0){
    const liLen=psb?Number(d.getBigUint64(p)):d.getUint32(p);p+=psb?8:4;
    const liEnd=p+liLen;
    if(liLen>0){
      let cnt=d.getInt16(p);p+=2;if(cnt<0){cnt=-cnt;mergedAlpha=true;}
      const recs=[],stack=[];let idx=0;
      for(let i=0;i<cnt;i++){
        const r={top:d.getInt32(p),left:d.getInt32(p+4),bottom:d.getInt32(p+8),right:d.getInt32(p+12)};p+=16;
        const nc=u16(d,p);p+=2;r.ch=[];
        for(let c=0;c<nc;c++){const id=d.getInt16(p);p+=2;const len=psb?Number(d.getBigUint64(p)):d.getUint32(p);p+=psb?8:4;r.ch.push({id,len});}
        if(str4(u8,p)!=='8BIM')throw new Error('PSD 圖層資料壞掉（第 '+(i+1)+' 層）');
        r.key=str4(u8,p+4);r.opacity=u8[p+8];r.clipping=u8[p+9];r.flags=u8[p+10];p+=12;
        const exLen=d.getUint32(p);p+=4;const exEnd=p+exLen;
        const mLen=d.getUint32(p);p+=4;
        if(mLen>=18){r.mask={top:d.getInt32(p),left:d.getInt32(p+4),bottom:d.getInt32(p+8),right:d.getInt32(p+12),def:u8[p+16],flags:u8[p+17]};}
        p+=mLen;
        const brLen=d.getUint32(p);if(brLen>=8){const g=u8.subarray(p+4,p+12);if(g[0]||g[1]||g[2]<255||g[3]<255||g[4]||g[5]||g[6]<255||g[7]<255)r.rng=Array.from(g);}p+=4+brLen;
        const nl=u8[p];let nm='';for(let k=0;k<nl;k++)nm+=String.fromCharCode(u8[p+1+k]);
        try{nm=new TextDecoder('utf-8',{fatal:true}).decode(u8.subarray(p+1,p+1+nl));}catch(e){}
        r.name=nm;p+=1+nl;p+=(4-((1+nl)%4))%4;
        r.sect=0;r.fx=false;r.text=false;r.adj=false;r.smart=false;
        while(p+12<=exEnd){
          const sg=str4(u8,p);if(sg!=='8BIM'&&sg!=='8B64')break;
          const key=str4(u8,p+4);let bl=d.getUint32(p+8);let q=p+12;
          if(key==='luni'&&bl>=4){const n=d.getUint32(q);if(n>0&&n<=bl/2)r.name=utf16(d,q+4,n);}
          else if(key==='lsct'&&bl>=4){r.sect=d.getUint32(q);if(bl>=12&&str4(u8,q+4)==='8BIM')r.sectBlend=str4(u8,q+8);}
          else if(key==='iOpa'&&bl>=1)r.fill=u8[q];
          else if(key==='lfx2'||key==='lrFX')r.fx=true;
          else if(key==='TySh'||key==='tySh')r.text=true;
          else if(key==='CgEd')r.cged=u8.subarray(q,q+bl);
          else if(ADJ[key]){r.adj=true;r.adjKey=key;r.adjRaw=u8.subarray(q,q+bl);}
          else if(key==='SoLd'||key==='PlLd'||key==='plLd'||key==='lnkD'||key==='lnk2')r.smart=true;
          q+=bl;
          /* 長度會補到偶數或 4 的倍數，兩種都試 */
          if(q<exEnd&&str4(u8,q)!=='8BIM'&&str4(u8,q)!=='8B64'){let t=q;for(let k=1;k<=3;k++){if(str4(u8,q+k)==='8BIM'||str4(u8,q+k)==='8B64'){t=q+k;break;}}q=t;}
          p=q;
        }
        p=exEnd;
        r.idx=idx++;recs.push(r);
      }
      /* 群組：記錄是由下往上，3＝群組底，1／2＝群組頭 */
      const groups=[];
      for(const r of recs){
        if(r.sect===3){const g={parent:stack[stack.length-1]||null,visible:true,name:'',opacity:255,blend:'pass'};stack.push(g);groups.push(g);r.divider=true;}
        else if(r.sect===1||r.sect===2){const g=stack.pop();if(g){g.visible=!(r.flags&2);g.name=r.name;g.opacity=r.opacity;g.blend=r.sectBlend||r.key;g.hdr=r;}r.header=true;}
        else r.group=stack[stack.length-1]||null;
      }
      /* 讀每層的像素 */
      let cp=p,skipBig=0;
      for(const r of recs){
        const w=r.right-r.left,h=r.bottom-r.top;
        const chans={};let ok=true;
        for(const c of r.ch){
          const cstart=cp,cend=cp+c.len;cp=cend;
          if(r.divider||r.header||c.len<2)continue;
          if(c.id===-2||c.id===-3){
            if(c.id===-3)continue;
            const m=r.mask;if(!m)continue;const mw=m.right-m.left,mh=m.bottom-m.top;if(mw<=0||mh<=0)continue;
            try{chans.m=await readChannel(u8,cstart,cend,mw,mh,depth,psb);}catch(e){notes.push('圖層「'+r.name+'」的遮罩讀不出來：'+e.message);}
            continue;}
          if(w<=0||h<=0)continue;
          if(w*h>64e6){ok=false;continue;}
          try{const v=await readChannel(u8,cstart,cend,w,h,depth,psb);if(c.id===-1)chans.a=v;else chans[c.id]=v;}catch(e){ok=false;notes.push('圖層「'+r.name+'」的像素讀不出來：'+e.message);}
        }
        r.data=ok?chans:null;
      }
      let blendLost=0,fxN=0,textN=0,adjN=0,smartN=0,maskOff=0,empty=0,big=0;const adjLost={},adjPart=[];
      let gseq=0;const keyOf=g=>g?(g.key||(g.key='g'+(++gseq))):null;
      /* 遮罩：回傳跟畫布同尺寸（或圖層同尺寸）的畫布，不透明＝顯示 */
      const maskCanvas=(r,ox,oy,w,h)=>{if(!r.data||!r.data.m||!r.mask)return null;if(r.mask.flags&2){maskOff++;return null;}
        const m=r.mask,mw=m.right-m.left,mh=m.bottom-m.top,mask=cv(w,h),mx=mask.getContext('2d');
        mx.fillStyle='rgba(255,255,255,'+(m.def/255)+')';mx.fillRect(0,0,w,h);
        const mr=new Uint8ClampedArray(mw*mh*4);for(let i=0,j=0;i<mw*mh;i++,j+=4){mr[j]=mr[j+1]=mr[j+2]=255;mr[j+3]=r.data.m[i];}
        mx.clearRect(m.left-ox,m.top-oy,mw,mh);mx.drawImage(canvasOf(mr,mw,mh),m.left-ox,m.top-oy);return mask;};
      for(const r of recs){
        if(r.divider)continue;
        if(r.header){/* 群組照原本的層次（v460 起小群組也留著） */
          const g=groups.find(x=>x.hdr===r);if(!g)continue;
          const bm=g.blend==='pass'?'source-over':(BM[g.blend]||'source-over');if(g.blend!=='pass'&&!BM[g.blend])blendLost++;
          layers.push({kind:'group',key:keyOf(g),gid:keyOf(g.parent),name:g.name||'群組',opacity:g.opacity/255,blend:bm,visible:g.visible,iso:g.blend!=='pass'});continue;}
        const nm=r.name||('圖層 '+(r.idx+1)),base={name:nm,opacity:r.opacity/255*(r.fill==null?1:r.fill/255),visible:!(r.flags&2),clip:r.clipping===1,gid:keyOf(r.group)};
        if(r.adj){
          let a=null;try{a=mode===3?readAdj(r.adjKey,r.adjRaw,r.cged):null;}catch(e){a=null;}
          if(!a){adjN++;const n=ADJNAME[r.adjKey]||r.adjKey;adjLost[n]=(adjLost[n]||0)+1;continue;}
          if(a.part)adjPart.push('「'+nm+'」'+a.part);
          const amask=maskCanvas(r,0,0,W,H);
          if(a.fill){/* 純色填滿圖層 → 畫成整張圖片圖層 */
            const c=cv(W,H),x=c.getContext('2d');x.fillStyle=a.fill;x.fillRect(0,0,W,H);
            layers.push({kind:'pixel',...base,left:0,top:0,w:W,h:H,blend:BM[r.key]||'source-over',canvas:c,mask:amask});continue;}
          if(r.key!=='norm'&&r.key!=='pass')blendLost++;
          layers.push({kind:'adjust',...base,adj:{k:a.k,p:a.p},amask});continue;}
        const w=r.right-r.left,h=r.bottom-r.top;
        if(w<=0||h<=0){empty++;continue;}
        if(!r.data){big++;continue;}
        const canvas=canvasOf(toRGBA(r.data,w,h,mode),w,h);
        const mask=maskCanvas(r,r.left,r.top,w,h);
        const bm=BM[r.key];if(!bm)blendLost++;
        if(r.fx)fxN++;if(r.text)textN++;if(r.smart)smartN++;
        /* 混合範圍（如果混合）：拆開的滑桿取中間，寬度當柔和 */
        const g=r.rng,bif=g?{tl:(g[0]+g[1])/2,th:(g[2]+g[3])/2,ul:(g[4]+g[5])/2,uh:(g[6]+g[7])/2,soft:Math.max(g[1]-g[0],g[3]-g[2],g[5]-g[4],g[7]-g[6])/2.55}:null;
        layers.push({kind:'pixel',...base,left:r.left,top:r.top,w,h,blend:bm||'source-over',canvas,mask,bif});
      }
      /* 沒有成員的群組不要留 */
      for(let more=true;more;){more=false;const used=new Set(layers.map(l=>l.gid));for(let i=layers.length-1;i>=0;i--)if(layers[i].kind==='group'&&!used.has(layers[i].key)){layers.splice(i,1);more=true;}}
      if(adjN)notes.push(adjN+' 個調整圖層沒有讀進來（'+(mode!==3?'目前只有 RGB 檔能讀調整圖層：':'')+Object.entries(adjLost).map(([k,v])=>k+(v>1?' ×'+v:'')).join('、')+'），顏色會跟 Photoshop 不一樣');
      adjPart.slice(0,4).forEach(x=>notes.push(x));if(adjPart.length>4)notes.push('還有 '+(adjPart.length-4)+' 個調整圖層只讀到一部分設定');
      if(fxN)notes.push(fxN+' 個圖層的樣式（陰影、外框、光暈…）沒有讀進來');
      if(textN)notes.push(textN+' 個文字圖層變成圖片了（看得到字，但不能再改字）');
      if(smartN)notes.push(smartN+' 個智慧型物件只讀到預覽圖，不能回去改原檔');
      if(blendLost)notes.push(blendLost+' 個圖層的混合模式這裡沒有，改成「正常」');
      if(maskOff)notes.push(maskOff+' 個圖層遮罩在 PSD 裡是停用的，已略過');
      if(big)notes.push(big+' 個圖層太大或壞掉，已略過');
    }
  }
  /* 合併後的完整影像（沒有圖層，或當預覽用） */
  let merged=null;
  try{
    const ip=lmEnd;
    const bpp=depth/8,rb=W*bpp,comp=(u8[ip]<<8)|u8[ip+1];let q=ip+2;
    const total=nch*H;let raw;
    if(comp===0)raw=u8.subarray(q,q+rb*total);
    else if(comp===1){const cs=psb?4:2,counts=new Array(total);for(let i=0;i<total;i++){counts[i]=cs===2?((u8[q]<<8)|u8[q+1]):d.getUint32(q);q+=cs;}
      raw=new Uint8Array(rb*total);for(let i=0;i<total;i++){unpack(u8,q,q+counts[i],raw,i*rb,rb);q+=counts[i];}}
    else if(comp===2||comp===3){raw=await inflate(u8.subarray(q));if(comp===3){for(let c=0;c<nch;c++)undoPred(raw.subarray(c*rb*H,(c+1)*rb*H),W,H,bpp);}}
    if(raw){
      const need=mode===1?1:mode===3?3:4;
      if(raw.length>=rb*H*Math.min(nch,need)&&nch>=need){
        const ch={};for(let c=0;c<need;c++){const s=raw.subarray(c*rb*H,(c+1)*rb*H);if(bpp===1)ch[c]=s;else{const o=new Uint8Array(W*H);for(let i=0;i<o.length;i++)o[i]=s[i*2];ch[c]=o;}}
        merged=canvasOf(toRGBA(ch,W,H,mode),W,H);}}
  }catch(e){}
  if(!layers.length&&!merged)throw new Error('這個 PSD 裡讀不到任何圖層或影像');
  if(!layers.length&&merged)notes.push('這個 PSD 裡沒有圖層，只有合併後的一張圖，所以只能當一張圖打開');
  return{w:W,h:H,mode,depth,layers,merged,notes};
}
window.rabyPsd={parse};
})();
