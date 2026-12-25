/* 芮比 PSD 讀取器：零套件，只用瀏覽器內建（DataView、DecompressionStream、canvas）。
   window.rabyPsd.parse(arrayBuffer) → Promise<{w,h,ppi,mode,depth,guides,paths,sels,layers:[{kind:'pixel'|'adjust'|'group',name,gid,…}],merged,notes:[]}>
   只讀；寫檔在 psdsave.js，文字、向量、樣式的細節在 psdx.js。能讀：RGB／灰階／CMYK／Lab／索引色／雙色調／點陣，8、16、32 位元，無壓縮／RLE／ZIP／ZIP+預測，
   圖層位置、透明度、填滿、混合模式、顯示隱藏、剪裁遮色片、圖層遮罩、向量遮色片、群組（含群組遮罩）。
   還能改的東西（v478）：文字圖層 L.text、純色形狀 L.shape、圖層樣式 L.fx、智慧型物件的原檔 L.smart、參考線、路徑、存起來的選取範圍（Alpha 色版）。
   調整圖層（RGB 檔）：看 readAdj()。自然飽和度、色彩平衡、相片濾鏡是大概的（算法跟 Photoshop 不同），會寫進 notes。
   讀不到的一定寫進 notes，讓畫面照實告訴使用者。 */
(function(){
'use strict';
const BM={'norm':'source-over','pass':'source-over','mul ':'multiply','scrn':'screen','over':'overlay','dark':'darken','lite':'lighten','div ':'color-dodge','idiv':'color-burn','hLit':'hard-light','sLit':'soft-light','diff':'difference','smud':'exclusion','lddg':'lighter','lLit':'linear-light','diss':'dissolve','lbrn':'linear-burn','vLit':'vivid-light','pLit':'pin-light','hMix':'hard-mix','dkCl':'darker-color','lgCl':'lighter-color','fsub':'subtract','fdiv':'divide','hue ':'hue','sat ':'saturation','colr':'color','lum ':'luminosity'};
const X=window.rabyPsdX;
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
/* 32 位元的預測：每一列先拆成四個位元組平面再相減 */
function undoPred32(raw,w,h){const o=new Uint8Array(w*h*4),rb=w*4;for(let y=0;y<h;y++){const b=y*rb;for(let x=1;x<rb;x++)raw[b+x]=(raw[b+x]+raw[b+x-1])&255;for(let x=0;x<w;x++)for(let k=0;k<4;k++)o[b+x*4+k]=raw[b+x+w*k];}return o;}
/* 32 位元是線性光的小數；lin＝false（透明度、遮罩）直接乘 255 */
function f32to8(raw,n,lin){const d=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),o=new Uint8ClampedArray(n);for(let i=0;i<n;i++){const v=Math.max(0,Math.min(1,d.getFloat32(i*4)||0));o[i]=255*(lin===false?v:v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055);}return new Uint8Array(o.buffer);}
/* 讀一個頻道，回傳 w*h 個 0~255 的值 */
async function readChannel(u8,pos,end,w,h,depth,psb,lin){
  if(w<=0||h<=0)return new Uint8Array(0);
  if(depth!==8&&depth!==16&&depth!==32)throw new Error('不支援 '+depth+' 位元的 PSD');
  const bpp=depth/8,rb=w*bpp,comp=(u8[pos]<<8)|u8[pos+1];pos+=2;let raw;
  if(comp===0){raw=u8.subarray(pos,pos+rb*h);}
  else if(comp===1){
    const cs=psb?4:2,counts=new Array(h);let p=pos;
    for(let y=0;y<h;y++){counts[y]=cs===2?((u8[p]<<8)|u8[p+1]):(u8[p]*16777216+(u8[p+1]<<16)+(u8[p+2]<<8)+u8[p+3]);p+=cs;}
    raw=new Uint8Array(rb*h);
    for(let y=0;y<h;y++){unpack(u8,p,p+counts[y],raw,y*rb,rb);p+=counts[y];}}
  else if(comp===2||comp===3){raw=await inflate(u8.subarray(pos,end));if(raw.length<rb*h){const t=new Uint8Array(rb*h);t.set(raw);raw=t;}if(comp===3){if(bpp===4)raw=undoPred32(raw,w,h);else undoPred(raw,w,h,bpp);}}
  else throw new Error('不認得的壓縮方式 '+comp);
  if(raw.length<rb*h){const t=new Uint8Array(rb*h);t.set(raw);raw=t;}
  if(bpp===1)return raw.subarray(0,w*h);
  if(bpp===4)return f32to8(raw,w*h,lin);
  const out=new Uint8Array(w*h);for(let i=0;i<out.length;i++)out[i]=raw[i*2];return out;}

function u16(d,p){return d.getUint16(p);}
function str4(u8,p){return String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);}
function utf16(d,p,n){let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(d.getUint16(p+i*2));return s.replace(/\0+$/,'');}

/* 把頻道合成 RGBA。mode：1 灰階（8 雙色調當灰階）、2 索引色（pal＝色盤）、3 RGB、4 CMYK、9 Lab */
function toRGBA(ch,w,h,mode,pal){
  const n=w*h,o=new Uint8ClampedArray(n*4),a=ch.a;
  if(mode===3){const R=ch[0],G=ch[1],B=ch[2];for(let i=0,j=0;i<n;i++,j+=4){o[j]=R?R[i]:0;o[j+1]=G?G[i]:0;o[j+2]=B?B[i]:0;o[j+3]=a?a[i]:255;}}
  else if(mode===2){const I=ch[0];for(let i=0,j=0;i<n;i++,j+=4){const k=I?I[i]:0;o[j]=pal[k];o[j+1]=pal[k+256];o[j+2]=pal[k+512];o[j+3]=k===pal.tr?0:a?a[i]:255;}}
  else if(mode===9){const L=ch[0],A=ch[1],B=ch[2],M=new Map();for(let i=0,j=0;i<n;i++,j+=4){const q=(L[i]<<16)|(A[i]<<8)|B[i];let v=M.get(q);if(v===undefined){const c=X.lab(L[i]/2.55,A[i]-128,B[i]-128);v=(Math.round(c[0])<<16)|(Math.round(c[1])<<8)|Math.round(c[2]);if(M.size<3e5)M.set(q,v);}o[j]=v>>16;o[j+1]=v>>8&255;o[j+2]=v&255;o[j+3]=a?a[i]:255;}}
  else if(mode===1||mode===8){const K=ch[0];for(let i=0,j=0;i<n;i++,j+=4){const v=K?K[i]:0;o[j]=o[j+1]=o[j+2]=v;o[j+3]=a?a[i]:255;}}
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
    if(t==='tdta'||t==='alis'){const n=dv.getUint32(p);p+=4+n;return t==='tdta'?u8.subarray(p-n,p):null;}
    if(t==='ObAr'){p+=4;ustr();id();const n=dv.getUint32(p);p+=4;const o={};for(let i=0;i<n;i++){const k=id();p+=8;const m=dv.getUint32(p);p+=4;const a=[];for(let j=0;j<m;j++){a.push(dv.getFloat64(p));p+=8;}o[k]=a;}return o;}
    if(t==='obj '){const n=dv.getUint32(p);p+=4;for(let i=0;i<n;i++){const k=String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);p+=4;if(k==='prop'){ustr();id();id();}else if(k==='Clss'){ustr();id();}else if(k==='Enmr'){ustr();id();id();id();}else if(k==='rele'){ustr();id();p+=4;}else if(k==='name'){ustr();id();ustr();}else p+=4;}return null;}
    throw new Error('desc '+t);};
  const obj=()=>{ustr();id();const n=dv.getUint32(p);p+=4;const o={};for(let i=0;i<n;i++){const k=id();const t=String.fromCharCode(u8[p],u8[p+1],u8[p+2],u8[p+3]);p+=4;o[k]=val(t);}return o;};
  const r=obj();readDesc.end=p;return r;}
function descOf(raw,at){const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);return readDesc(dv,raw,at==null?4:at);}
const deskX=(u,p)=>{const o=readDesc(new DataView(u.buffer,u.byteOffset,u.byteLength),u,p);deskX.end=readDesc.end;return o;};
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
  if(key==='vibA'){const o=descOf(raw);return{k:'vib',p:{vib:o.vibrance||0,sat:o.Strt||0},about:1};}
  if(key==='blnc'){const v=i=>i16(i*2);return{k:'cb',p:{sr:v(0),sg:v(1),sb:v(2),mr:v(3),mg:v(4),mb:v(5),hr:v(6),hg:v(7),hb:v(8),pl:!!raw[18]},about:1};}
  if(key==='phfl'){const ver=u16(0);let c,o;if(ver===3){const f=k=>dv.getInt32(2+k*4)/32768;const XX=f(0),Y=f(1),Z=f(2),g=v=>255*(v<=.0031308?12.92*v:1.055*Math.pow(Math.max(0,v),1/2.4)-.055);c=[g(3.1338561*XX-1.6168667*Y-.4906146*Z),g(-.9787684*XX+1.9161415*Y+.033454*Z),g(.0719453*XX-.2289914*Y+1.4052427*Z)];o=14;}
    else{const sp=u16(2),v=i=>i16(4+i*2);if(sp===0)c=[u16(4)/257,u16(6)/257,u16(8)/257];else if(sp===7)c=X.lab(v(0)/100,v(1)/100,v(2)/100);else return null;o=12;}
    const h='#'+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');return{k:'pf',p:{col:h,den:dv.getUint32(o),pl:!!raw[o+4]},about:1};}
  return null;}

/* 文字圖層：版本、矩陣、文字描述、變形描述 */
function readText(u8,d,q){const m=[0,1,2,3,4,5].map(i=>d.getFloat64(q+2+i*8)),dv=new DataView(u8.buffer,u8.byteOffset);const o=readDesc(dv,u8,q+56),t=X.text(o,m);let w=null;try{w=readDesc(dv,u8,readDesc.end+6);}catch(e){}{const s=w&&w.warpStyle;t.warp=s&&s!=='warpNone'?{k:X.WP[s]||'',b:+w.warpValue||0,h:+w.warpPerspective||0,v:+w.warpPerspectiveOther||0,o:w.warpRotate==='Vrtc'?1:0}:null;}return t;}
/* 影像資源：解析度、參考線、全域光源、存起來的路徑、Alpha 色版名稱 */
function readResources(u8,d,p,end,W,H){const r={guides:[],paths:[],names:[],light:{a:120,h:30}};
  while(p+12<=end&&str4(u8,p)==='8BIM'){const id=u16(d,p+4),nl=u8[p+6];let nm='';for(let i=0;i<nl;i++)nm+=String.fromCharCode(u8[p+7+i]);p+=7+nl+(nl%2?0:1);const n=d.getUint32(p);p+=4;const b=u8.subarray(p,p+n);
    try{
      if(id===1005)r.ppi=d.getUint32(p)/65536;
      else if(id===1032){const c=d.getUint32(p+12);for(let i=0;i<c;i++){const v=d.getInt32(p+16+i*5)/32;r.guides.push({o:u8[p+20+i*5]?'h':'v',p:v});}}
      else if(id===1037)r.light.a=d.getInt32(p);else if(id===1049)r.light.h=d.getInt32(p);
      else if(id===1047)r.trans=u16(d,p);
      else if(id===1045){let q=p;while(q+4<=p+n){const c=d.getUint32(q);r.names.push(utf16(d,q+4,c));q+=4+c*2;}}
      else if(id===1053){r.ids=n/4;}
      else if(id===1025||id>=2000&&id<=2997){try{nm=new TextDecoder('utf-8',{fatal:true}).decode(u8.subarray(p-4-nl-(nl%2?0:1),p-4-(nl%2?0:1)));}catch(e){}const P=X.path(b,W,H,0);if(P.subs.length)r.paths.push({name:id===1025?'工作路徑':nm||'路徑',subs:P.subs});}
    }catch(e){}
    p+=n+n%2;}
  return r;}
/* 智慧型物件的原檔：檔名、內容照編號記著 */
function readLinked(u8,d,p,end,M){while(p+16<end){const n=Number(d.getBigUint64(p)),e=p+8+n;let q=p+8;const type=str4(u8,q);q+=8;const il=u8[q];let id='';for(let i=0;i<il;i++)id+=String.fromCharCode(u8[q+1+i]);q+=1+il;const c=d.getUint32(q);const name=utf16(d,q+4,c);q+=4+c*2;q+=8;const len=Number(d.getBigUint64(q));q+=8;const has=u8[q++];if(has){readDesc(new DataView(u8.buffer,u8.byteOffset),u8,q+4);q=readDesc.end;}
    if(type==='liFD'&&q+len<=end)M[id]={name,bytes:u8.subarray(q,q+len)};p=e+(4-e%4)%4;if(!(n>0))break;}}

async function parse(buf){
  const u8=new Uint8Array(buf),d=new DataView(buf),notes=[];
  if(u8.length<30||str4(u8,0)!=='8BPS')throw new Error('這不是 PSD 檔（開頭不對）');
  const ver=u16(d,4);if(ver!==1&&ver!==2)throw new Error('不認得的 PSD 版本');
  const psb=ver===2,nch=u16(d,12),H=d.getUint32(14),W=d.getUint32(18),depth=u16(d,22),mode=u16(d,24);
  if(![0,1,2,3,4,8,9].includes(mode))throw new Error('這個 PSD 是「多色版」色彩模式，目前讀不到。請在 Photoshop 先轉成 RGB 再存');
  if(depth!==8&&depth!==16&&depth!==32&&!(mode===0&&depth===1))throw new Error('這個 PSD 是 '+depth+' 位元，目前讀不到');
  X.LIN.on=depth===32;
  if(W*H>150e6)throw new Error('畫布太大（'+W+'×'+H+'），瀏覽器吃不下');
  let p=26;
  const pal=u8.subarray(30,30+768);
  p+=4+d.getUint32(p);                   /* 色彩模式資料 */
  const res=readResources(u8,d,p+4,p+4+d.getUint32(p),W,H);if(mode===2&&res.trans!=null)pal.tr=res.trans;
  p+=4+d.getUint32(p);                   /* 影像資源 */
  const lmLen=psb?Number(d.getBigUint64(p)):d.getUint32(p);p+=psb?8:4;
  const lmEnd=p+lmLen;
  let layErr=null;const layers=[],pats=new Map(),pat=id=>pats.get(id);let mergedAlpha=false;const linked={};
  if(lmLen>0){
    let liLen=psb?Number(d.getBigUint64(p)):d.getUint32(p);p+=psb?8:4;
    /* 後面的附加區塊：16／32 位元檔的圖層放在 Lr16／Lr32，智慧型物件的原檔放在 lnk2 */
    {let q=p+liLen;const li=p;if(q+4<=lmEnd)q+=4+d.getUint32(q);while(q+12<=lmEnd){const sg=str4(u8,q);if(sg!=='8BIM'&&sg!=='8B64'){q++;continue;}const key=str4(u8,q+4),big=psb&&/^(LMsk|Lr16|Lr32|Layr|Mt16|Mt32|Mtrn|Alph|FMsk|lnk2|lnkE|FEid|FXid|PxSD|cinf)$/.test(key),n=big?Number(d.getBigUint64(q+8)):d.getUint32(q+8);q+=big?16:12;
        if((key==='Lr16'||key==='Lr32'||key==='Layr')&&!liLen){p=q;liLen=n;}else if(/^Pat[t23]$/.test(key)){try{X.patterns(u8.subarray(q,q+n)).forEach(o=>pats.set(o.id,o));}catch(e){}}else if(/^lnk/.test(key)){try{readLinked(u8,d,q,q+n,linked);}catch(e){}}q+=n;}
      if(!liLen)p=li;}
    if(liLen>0)try{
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
        if(mLen>=18){r.mask={top:d.getInt32(p),left:d.getInt32(p+4),bottom:d.getInt32(p+8),right:d.getInt32(p+12),def:u8[p+16],flags:u8[p+17]};let q=p+18;
          /* 有向量遮色片時，-2 是兩個遮罩合起來的樣子，真正自己畫的遮罩在 -3 */if(mLen>=36){r.mask3={flags:u8[q]&~8,def:u8[q+1],top:d.getInt32(q+2),left:d.getInt32(q+6),bottom:d.getInt32(q+10),right:d.getInt32(q+14)};q+=18;}
          /* 遮罩的濃度、羽化 */if(r.mask.flags&16&&q<p+mLen){const b=u8[q++],o={};if(b&1)o.ud=u8[q++]/255;if(b&2){o.uf=d.getFloat64(q);q+=8;}if(b&4)o.vd=u8[q++]/255;if(b&8){o.vf=d.getFloat64(q);q+=8;}r.mpar=o;}
          if(r.mask3&&r.ch.some(c=>c.id===-3))r.mask=r.mask3;else r.mask3=null;}
        p+=mLen;
        const brLen=d.getUint32(p);if(brLen>=8){const g=u8.subarray(p+4,p+12);if(g[0]||g[1]||g[2]<255||g[3]<255||g[4]||g[5]||g[6]<255||g[7]<255)r.rng=Array.from(g);}p+=4+brLen;
        const nl=u8[p];let nm='';for(let k=0;k<nl;k++)nm+=String.fromCharCode(u8[p+1+k]);
        try{nm=new TextDecoder('utf-8',{fatal:true}).decode(u8.subarray(p+1,p+1+nl));}catch(e){}
        r.name=nm;p+=1+nl;p+=(4-((1+nl)%4))%4;
        r.sect=0;r.fx=null;r.text=false;r.adj=false;r.smart=false;
        while(p+12<=exEnd){
          const sg=str4(u8,p);if(sg!=='8BIM'&&sg!=='8B64')break;
          const key=str4(u8,p+4);let bl=d.getUint32(p+8);let q=p+12;
          if(key==='luni'&&bl>=4){const n=d.getUint32(q);if(n>0&&n<=bl/2)r.name=utf16(d,q+4,n);}
          else if((key==='artb'||key==='artd')&&bl>30){try{const o=descOf(u8.subarray(q,q+bl)),R=o.artboardRect;if(R){const t=o.artboardBackgroundType,c=o['Clr '];r.ab={x:Math.round(R.Left),y:Math.round(R['Top ']),w:Math.round(R.Rght-R.Left),h:Math.round(R.Btom-R['Top ']),bg:t===3?null:t===2?'#000000':t===4&&c?X.color(c):'#ffffff'};if(!(r.ab.w>0&&r.ab.h>0))r.ab=null;}}catch(e){}}
          else if(key==='lsct'&&bl>=4){r.sect=d.getUint32(q);if(bl>=12&&str4(u8,q+4)==='8BIM')r.sectBlend=str4(u8,q+8);}
          else if(key==='iOpa'&&bl>=1)r.fill=u8[q];
          else if(key==='lfx2'||key==='lmfx'){try{const o=descOf(u8.subarray(q,q+bl),8);if(key==='lmfx'||!r.fx)r.fx=o;}catch(e){r.fxBad=true;}}
          else if(key==='TySh'){r.text=true;try{r.ty=readText(u8,d,q);r.ty.raw=u8.slice(q,q+bl);}catch(e){}}
          else if(key==='tySh')r.text=true;
          else if(key==='vmsk'||key==='vsms')r.vm=X.path(u8.subarray(q,q+bl),W,H);
          else if(key==='vstk'){try{r.stk=descOf(u8.subarray(q,q+bl));}catch(e){}}
          else if(key==='vscg'){try{r.vscg=str4(u8,q);r.vsD=descOf(u8.subarray(q+4,q+bl));}catch(e){}}
          else if(key==='vogk'){try{r.org=descOf(u8.subarray(q,q+bl),8);}catch(e){}}
          else if(key==='lyvr'||key==='lspf'){if(key==='lspf')r.lock=d.getUint32(q);}
          else if(key==='clbl')r.clbl=u8[q];
          else if(key==='CgEd')r.cged=u8.subarray(q,q+bl);
          else if(ADJ[key]){r.adj=true;r.adjKey=key;r.adjRaw=u8.subarray(q,q+bl);}
          else if(key==='SoLd'||key==='SoLE'){r.smart=true;try{r.sold=descOf(u8.subarray(q,q+bl),12);}catch(e){}}
          else if(key==='PlLd'||key==='plLd')r.smart=true;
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
          if(r.divider||c.len<2||r.header&&c.id!==-2)continue;
          if(c.id===-2||c.id===-3){
            if((c.id===-3)!==!!r.mask3)continue;
            const m=r.mask;if(!m)continue;const mw=m.right-m.left,mh=m.bottom-m.top;if(mw<=0||mh<=0)continue;
            try{chans.m=await readChannel(u8,cstart,cend,mw,mh,depth,psb,false);}catch(e){notes.push('圖層「'+r.name+'」的遮罩讀不出來：'+e.message);}
            continue;}
          if(w<=0||h<=0)continue;
          if(w*h>64e6){ok=false;continue;}
          try{const v=await readChannel(u8,cstart,cend,w,h,depth,psb,c.id!==-1);if(c.id===-1)chans.a=v;else chans[c.id]=v;}catch(e){ok=false;notes.push('圖層「'+r.name+'」的像素讀不出來：'+e.message);}
        }
        r.data=ok?chans:null;
      }
      let blendLost=0,textN=0,adjN=0,smartN=0,maskOff=0,empty=0,big=0,about=[],shapeN=0;const adjLost={},adjPart=[],fxLost={};
      let gseq=0;const keyOf=g=>g?(g.key||(g.key='g'+(++gseq))):null;
      /* 遮罩：回傳跟畫布同尺寸（或圖層同尺寸）的畫布，不透明＝顯示 */
      const soften=(m,f,k)=>{if(!(f>.1)&&(k==null||k>=1))return m;const o=cv(m.width,m.height),x=o.getContext('2d');if(f>.1)x.filter=`blur(${f}px)`;x.drawImage(m,0,0);x.filter='none';if(k!=null&&k<1){/* 濃度：藏起來的地方露出一點 */const a=x.getImageData(0,0,o.width,o.height),q=a.data;for(let i=0;i<q.length;i+=4){q[i]=q[i+1]=q[i+2]=255;q[i+3]=255-(255-q[i+3])*k;}x.putImageData(a,0,0);}return o;};
      const maskCanvas=(r,ox,oy,w,h,off)=>{let k=pixMask(r,ox,oy,w,h,off);
        /* 向量遮色片：照路徑畫成一般遮罩，跟圖層遮罩一起作用 */
        const v=!(k&&r.mask.flags&8)&&r.vm;if(v&&!v.off&&(v.subs.length||v.inv)){const m=soften(X.mask(v,W,H,ox,oy,w,h),r.mpar&&r.mpar.vf,r.mpar&&r.mpar.vd);if(!k)return m;const x=k.getContext('2d');x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='destination-in';x.drawImage(m,0,0);}return k;};
      const isOff=r=>!!(r.mask&&r.mask.flags&2&&r.data&&r.data.m&&!(r.vm&&!r.vm.off)),pixMask=(r,ox,oy,w,h,off)=>{if(!r.data||!r.data.m||!r.mask)return null;if(r.mask.flags&2&&!(off&&isOff(r))){maskOff++;return null;}
        const m=r.mask,mw=m.right-m.left,mh=m.bottom-m.top,mask=cv(w,h),mx=mask.getContext('2d');
        mx.fillStyle='rgba(255,255,255,'+((r.mask.flags&4?255-m.def:m.def)/255)+')';mx.fillRect(0,0,w,h);
        const iv=r.mask.flags&4?255:0,mr=new Uint8ClampedArray(mw*mh*4);for(let i=0,j=0;i<mw*mh;i++,j+=4){mr[j]=mr[j+1]=mr[j+2]=255;mr[j+3]=r.data.m[i]^iv;}
        mx.clearRect(m.left-ox,m.top-oy,mw,mh);mx.drawImage(canvasOf(mr,mw,mh),m.left-ox,m.top-oy);return soften(mask,r.mpar&&r.mpar.uf,r.mpar&&r.mpar.ud);};
      const fxFor=(r,L)=>{if(!r.fx){return;}let f;try{f=X.effects(r.fx,res.light,{pat,left:r.left,top:r.top});}catch(e){fxLost['樣式']=(fxLost['樣式']||0)+1;return;}f.lost.forEach(n=>fxLost[n]=(fxLost[n]||0)+1);if(f.sh||f.ol||Object.keys(f.fx).length)L.fx=f;};
      /* 填滿圖層和形狀：能用一個顏色＋一條路徑表示的變成可以改的形狀，其他畫成圖片 */
      const fillLayer=(r,a,base,maskOf)=>{const v=r.vm&&!r.vm.off?r.vm:null,bm=BM[r.key]||'source-over';let col=a&&a.fill||null,fillOn=true,st=null;
        if(r.stk){const q=r.stk;if(q.fillEnabled===false)fillOn=false;if(q.strokeEnabled){const c=q.strokeStyleContent||{};st={w:q.strokeStyleLineWidth||0,color:X.color(c['Clr ']),op:(q.strokeStyleOpacity==null?100:q.strokeStyleOpacity)/100,al:q.strokeStyleLineAlignment,dash:(q.strokeStyleLineDashSet||[]).length>0,solid:!!c['Clr ']};}}
        if(col&&v&&v.subs.length&&!(r.mpar&&(r.mpar.vf>.1||r.mpar.vd<1))&&!v.fill0&&!v.off&&!v.inv&&(X.simple(v,W,H)||(v.ops=true)&&!(st&&st.w))&&!(st&&st.w&&(!st.solid||st.op<.99||st.dash||st.w>2&&st.al!=='strokeStyleAlignCenter'&&!X.basic(v.subs))))return{kind:'shape',...base,blend:bm,maskOff:!!(r.mask&&r.mask.flags&2),umask:r.mask&&r.data&&r.data.m&&!(r.mask.flags&8)?pixMask({...r,vm:null},0,0,W,H,true):null,shape:{/* 填色的路徑沒封閉也照樣填滿 */subs:fillOn&&!(st&&st.w)?v.subs.map(s=>s.c?s:{...s,c:true,p:s.p.map((q,i,a)=>({...q,...(i?{}:{i:null}),...(i===a.length-1?{o:null}:{})}))}):v.subs,ops:!!v.ops,fill:col,fillOn,stroke:st,org:r.org}};
        let c=null;if(col){c=cv(W,H);const x=c.getContext('2d');x.fillStyle=col;x.fillRect(0,0,W,H);}
        else if(r.adjKey==='GdFl'){let o=null;try{o=descOf(r.adjRaw);}catch(e){}if(!o)return null;let b=null;if(v&&v.subs.length&&o.Algn!==false){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;v.subs.forEach(s=>s.p.forEach(q=>{x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);}));b={x:x0,y:y0,w:x1-x0,h:y1-y0};}else if(o.Algn!==false&&r.mask&&!r.mask.def&&r.data&&r.data.m&&!(r.mask.flags&6)){/* 照遮罩露出來的範圍 */const m=r.mask,w=m.right-m.left,h=m.bottom-m.top,M=r.data.m;let x0=w,y0=h,x1=-1,y1=-1;for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++)if(M[i]>127){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;y1=y;}if(x1>=0)b={x:m.left+x0,y:m.top+y0,w:x1-x0+1,h:y1-y0+1};}c=X.gradient(o,W,H,b);}
        else if(r.adjKey==='PtFl'){let o=null;try{o=descOf(r.adjRaw);}catch(e){}const q=o&&o.Ptrn&&pat(String(o.Ptrn.Idnt||'').replace(/\0/g,'')),f=o&&o.phase||{};if(q)c=X.tile(q,(o['Scl ']==null?100:o['Scl '])/100,W,H,f.Hrzn||0,f.Vrtc||0,+o.Angl||0);}
        if(!c)return null;const m=maskOf(r,0,0,W,H);
        if(!fillOn)c.getContext('2d').clearRect(0,0,W,H);
        if(m){const x=c.getContext('2d');x.globalCompositeOperation='destination-in';x.drawImage(m,0,0);x.globalCompositeOperation='source-over';}
        if(st&&v&&st.w){const x=c.getContext('2d'),t=cv(W,H),y=t.getContext('2d');y.beginPath();X.trace(y,v.subs);y.lineWidth=st.w*(st.al==='strokeStyleAlignCenter'?1:2);y.strokeStyle=st.color;y.stroke();if(st.al!=='strokeStyleAlignCenter'){y.globalCompositeOperation=st.al==='strokeStyleAlignInside'?'destination-in':'destination-out';y.drawImage(X.mask(v,W,H),0,0);}x.globalAlpha=st.op;x.drawImage(t,0,0);}
        return{kind:'pixel',...base,left:0,top:0,w:W,h:H,blend:bm,canvas:c,mask:null};};
      recs.forEach((r,i)=>{const n=recs[i+1];if(!(n&&n.clipping===1))r.clbl=1;});/* 沒有剪裁在上面的，這個設定沒差 */
      for(const r of recs){
        if(r.divider)continue;
        if(r.header){/* 群組照原本的層次（v460 起小群組也留著） */
          const g=groups.find(x=>x.hdr===r);if(!g)continue;
          const bm=g.blend==='pass'?'source-over':(BM[g.blend]||'source-over');if(g.blend!=='pass'&&!BM[g.blend])blendLost++;
          layers.push({kind:'group',key:keyOf(g),gid:keyOf(g.parent),name:g.name||'群組',opacity:g.opacity/255,blend:bm,visible:g.visible,iso:g.blend!=='pass',clip:r.clipping===1,...(r.ab?{ab:r.ab}:{}),amask:maskCanvas(r,0,0,W,H,true),maskOff:isOff(r)});continue;}
        const nm=r.name||('圖層 '+(r.idx+1)),base={name:nm,opacity:r.opacity/255,fill:r.fill==null?1:r.fill/255,lock:r.lock||0,visible:!(r.flags&2),clip:r.clipping===1,sep:r.clbl===0,gid:keyOf(r.group)};
        if(r.adj){
          let a=null;try{a=r.adjKey==='SoCo'?{fill:X.color(descOf(r.adjRaw)['Clr '])}:mode===3?readAdj(r.adjKey,r.adjRaw,r.cged):null;}catch(e){a=null;}
          const fillKey=r.adjKey==='SoCo'||r.adjKey==='GdFl'||r.adjKey==='PtFl',L=fillKey?fillLayer(r,a,base,maskCanvas):null;
          if(L){if(L.shape)shapeN++;fxFor(r,L);if(!BM[r.key])blendLost++;layers.push(L);continue;}
          if(fillKey&&r.right>r.left&&r.data&&(r.data[0]||r.data.a)&&!r.vm)r.adj=false;/* 圖樣填滿：用檔案裡存的像素 */
          else if(!a){adjN++;const n=ADJNAME[r.adjKey]||r.adjKey;adjLost[n]=(adjLost[n]||0)+1;continue;}}
        if(r.adj){let a=null;try{a=readAdj(r.adjKey,r.adjRaw,r.cged);}catch(e){}
          if(a.part)adjPart.push('「'+nm+'」'+a.part);if(a.about)about.push(ADJNAME[r.adjKey]);
          const amask=maskCanvas(r,0,0,W,H,true);base.opacity*=base.fill;
          if(!BM[r.key])blendLost++;
          layers.push({kind:'adjust',...base,blend:BM[r.key]||'source-over',adj:{k:a.k,p:a.p},amask,maskOff:isOff(r)});continue;}
        const w=r.right-r.left,h=r.bottom-r.top;
        if((w<=0||h<=0)&&r.ty&&r.ty.text){layers.push({kind:'pixel',...base,blend:BM[r.key]||'source-over',text:r.ty});fxFor(r,layers[layers.length-1]);continue;}
        if(w<=0||h<=0){empty++;continue;}
        if(!r.data){big++;continue;}
        const canvas=canvasOf(toRGBA(r.data,w,h,mode,pal),w,h);
        const mask=maskCanvas(r,r.left,r.top,w,h,true);
        const bm=BM[r.key];if(!bm)blendLost++;
        /* 混合範圍（如果混合）：拆開的滑桿取中間，寬度當柔和 */
        const g=r.rng,bif=g?{tl:(g[0]+g[1])/2,th:(g[2]+g[3])/2,ul:(g[4]+g[5])/2,uh:(g[6]+g[7])/2,soft:Math.max(g[1]-g[0],g[3]-g[2],g[5]-g[4],g[7]-g[6])/2.55}:null;
        layers.push({kind:'pixel',...base,left:r.left,top:r.top,w,h,blend:bm||'source-over',canvas,mask,maskOff:isOff(r),bif});
        const L=layers[layers.length-1];fxFor(r,L);if(r.ty){L.text=r.ty;if(mask)L.umask=maskCanvas(r,0,0,W,H,true);}else if(r.text)textN++;
        if(r.smart){const q=r.sold,f=q&&linked[q.Idnt];if(f&&q.Trnf&&q.Trnf.length===8){const s=q['Sz  ']||{},n=v=>v&&typeof v==='object'?v.value:v;L.smart={name:f.name,bytes:f.bytes,quad:q.Trnf.slice(),w:n(s.Wdth),h:n(s.Hght),ppi:n(q.Rslt)};}else smartN++;}
      }
      /* 沒有成員的群組不要留 */
      for(let more=true;more;){more=false;const used=new Set(layers.map(l=>l.gid));for(let i=layers.length-1;i>=0;i--)if(layers[i].kind==='group'&&!layers[i].ab&&!used.has(layers[i].key)){layers.splice(i,1);more=true;}}
      if(adjN)notes.push(adjN+' 個調整圖層沒有讀進來（'+(mode!==3?'目前只有 RGB 檔能讀調整圖層：':'')+Object.entries(adjLost).map(([k,v])=>k+(v>1?' ×'+v:'')).join('、')+'），顏色會跟 Photoshop 不一樣');
      adjPart.slice(0,4).forEach(x=>notes.push(x));if(adjPart.length>4)notes.push('還有 '+(adjPart.length-4)+' 個調整圖層只讀到一部分設定');
      if(about.length)notes.push('「'+[...new Set(about)].join('、')+'」有讀進來，但算法跟 Photoshop 不同，顏色只是接近');
      const fl=Object.entries(fxLost);if(fl.length)notes.push('這些圖層樣式這裡沒有，沒帶進來：'+fl.slice(0,8).map(([k,v])=>k+(v>1?' ×'+v:'')).join('、'));
      if(textN)notes.push(textN+' 個很舊格式的文字圖層變成圖片了（看得到字，但不能再改字）');
      if(smartN)notes.push(smartN+' 個智慧型物件的原檔在別的地方，只讀到預覽圖');
      if(blendLost)notes.push(blendLost+' 個圖層的混合模式這裡沒有，改成「正常」');
      if(maskOff)notes.push(maskOff+' 個圖層遮罩在 PSD 裡是停用的，已略過');
      if(big)notes.push(big+' 個圖層太大或壞掉，已略過');
    }catch(e){/* 圖層那一區壞了：還有合併圖就先打開合併圖 */layers.length=0;layErr=e;}
  }
  /* 合併後的完整影像（沒有圖層，或當預覽用） */
  let merged=null;const sels=[];
  try{
    const ip=lmEnd;
    const bpp=depth/8,rb=depth===1?(W+7)>>3:W*bpp,comp=(u8[ip]<<8)|u8[ip+1];let q=ip+2;
    const total=nch*H;let raw;
    if(comp===0)raw=u8.subarray(q,q+rb*total);
    else if(comp===1){const cs=psb?4:2,counts=new Array(total);for(let i=0;i<total;i++){counts[i]=cs===2?((u8[q]<<8)|u8[q+1]):d.getUint32(q);q+=cs;}
      raw=new Uint8Array(rb*total);for(let i=0;i<total;i++){unpack(u8,q,q+counts[i],raw,i*rb,rb);q+=counts[i];}}
    else if(comp===2||comp===3){raw=await inflate(u8.subarray(q));if(comp===3){for(let c=0;c<nch;c++)undoPred(raw.subarray(c*rb*H,(c+1)*rb*H),W,H,bpp);}}
    if(raw){
      const need=mode===3||mode===9?3:mode===4?4:1,one=c=>{const s=raw.subarray(c*rb*H,(c+1)*rb*H);if(bpp===1)return s;if(depth===32)return f32to8(s,W*H,c<need);const o=new Uint8Array(W*H);if(depth===1){for(let y=0;y<H;y++)for(let x=0;x<W;x++)o[y*W+x]=s[y*rb+(x>>3)]>>(7-(x&7))&1?0:255;}else for(let i=0;i<o.length;i++)o[i]=s[i*2];return o;};
      if(raw.length>=rb*H*Math.min(nch,need)&&nch>=need){
        const ch={};for(let c=0;c<need;c++)ch[c]=one(c);
        merged=canvasOf(toRGBA(ch,W,H,mode===0?1:mode,pal),W,H);
        /* 多出來的色版：第一個可能是整張的透明度，其他是使用者存的選取範圍 */
        const extra=nch-need-(mergedAlpha?1:0);for(let i=0;i<extra&&i<20;i++){const c=need+(mergedAlpha?1:0)+i;if(raw.length<rb*H*(c+1))break;const m=one(c),o=new Uint8ClampedArray(W*H*4);for(let k=0,j=0;k<m.length;k++,j+=4){o[j]=o[j+1]=o[j+2]=255;o[j+3]=m[k];}sels.push({name:res.names[mergedAlpha?i+1:i]||res.names[i]||'Alpha '+(i+1),cv:canvasOf(o,W,H)});}
      }}
  }catch(e){}
  if(!layers.length&&!merged)throw new Error(layErr?'這個 PSD 的內容壞掉了，讀不出來':'這個 PSD 裡讀不到任何圖層或影像');
  if(layErr)notes.push('這個檔的圖層資料壞掉了，只救得回合起來的一張圖');
  else if(!layers.length&&merged)notes.push('這個 PSD 裡沒有圖層，只有合併後的一張圖，所以只能當一張圖打開');
  if(depth>8)notes.push('原檔是 '+depth+' 位元，這裡用 8 位元編輯'+(depth===32?'（很亮的部分會切掉）':''));
  return{w:W,h:H,ppi:res.ppi,guides:res.guides,paths:res.paths,sels,mode,depth,layers,merged,notes,patterns:[...pats.values()].filter(q=>q.used)};
}
window.rabyPsd=Object.assign(window.rabyPsd||{},{parse,desc:deskX});
})();
