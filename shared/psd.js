/* 芮比 PSD 讀取器：零套件，只用瀏覽器內建（DataView、DecompressionStream、canvas）。
   window.rabyPsd.parse(arrayBuffer) → Promise<{w,h,mode,depth,layers:[{name,left,top,w,h,opacity,blend,visible,clip,canvas,mask}],merged,notes:[]}>
   只讀，不寫。能讀：RGB／灰階／CMYK（簡單換算），8 或 16 位元，無壓縮／RLE／ZIP／ZIP+預測，
   圖層位置、透明度、混合模式、顯示隱藏、剪裁遮色片、圖層遮罩、群組（攤平，保留顯示隱藏）。
   不能讀：調整圖層、圖層樣式（陰影、外框…）、文字可編輯（只讀到已經畫好的像素）、智慧型物件內容（只讀預覽像素）、
   向量遮色片、Lab／索引色／32 位元／1 位元。這些會寫進 notes，讓畫面照實告訴使用者。 */
(function(){
'use strict';
const BM={'norm':'source-over','pass':'source-over','mul ':'multiply','scrn':'screen','over':'overlay','dark':'darken','lite':'lighten','div ':'color-dodge','idiv':'color-burn','hLit':'hard-light','sLit':'soft-light','diff':'difference','smud':'exclusion','hue ':'hue','sat ':'saturation','colr':'color','lum ':'luminosity'};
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
        const brLen=d.getUint32(p);p+=4+brLen;
        const nl=u8[p];let nm='';for(let k=0;k<nl;k++)nm+=String.fromCharCode(u8[p+1+k]);
        try{nm=new TextDecoder('utf-8',{fatal:true}).decode(u8.subarray(p+1,p+1+nl));}catch(e){}
        r.name=nm;p+=1+nl;p+=(4-((1+nl)%4))%4;
        r.sect=0;r.fx=false;r.text=false;r.adj=false;r.smart=false;
        while(p+12<=exEnd){
          const sg=str4(u8,p);if(sg!=='8BIM'&&sg!=='8B64')break;
          const key=str4(u8,p+4);let bl=d.getUint32(p+8);let q=p+12;
          if(key==='luni'&&bl>=4){const n=d.getUint32(q);if(n>0&&n<=bl/2)r.name=utf16(d,q+4,n);}
          else if(key==='lsct'&&bl>=4)r.sect=d.getUint32(q);
          else if(key==='lfx2'||key==='lrFX')r.fx=true;
          else if(key==='TySh'||key==='tySh')r.text=true;
          else if(ADJ[key])r.adj=true;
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
        else if(r.sect===1||r.sect===2){const g=stack.pop();if(g){g.visible=!(r.flags&2);g.name=r.name;g.opacity=r.opacity;g.blend=r.key;}r.header=true;}
        else r.group=stack[stack.length-1]||null;
      }
      /* 讀每層的像素 */
      let cp=p,skipBig=0;
      for(const r of recs){
        const w=r.right-r.left,h=r.bottom-r.top;
        const chans={};let ok=true;
        for(const c of r.ch){
          const cstart=cp,cend=cp+c.len;cp=cend;
          if(r.divider||r.header||w<=0||h<=0||c.len<2)continue;
          if(c.id===-2||c.id===-3){
            if(c.id===-3)continue;
            const m=r.mask;if(!m)continue;const mw=m.right-m.left,mh=m.bottom-m.top;if(mw<=0||mh<=0)continue;
            try{chans.m=await readChannel(u8,cstart,cend,mw,mh,depth,psb);}catch(e){notes.push('圖層「'+r.name+'」的遮罩讀不出來：'+e.message);}
            continue;}
          if(w*h>64e6){ok=false;continue;}
          try{const v=await readChannel(u8,cstart,cend,w,h,depth,psb);if(c.id===-1)chans.a=v;else chans[c.id]=v;}catch(e){ok=false;notes.push('圖層「'+r.name+'」的像素讀不出來：'+e.message);}
        }
        r.data=ok?chans:null;
      }
      let blendLost=0,groupLost=0,fxN=0,textN=0,adjN=0,smartN=0,maskOff=0,empty=0,big=0;
      for(const r of recs){
        if(r.divider||r.header)continue;
        if(r.adj){adjN++;continue;}
        const w=r.right-r.left,h=r.bottom-r.top;
        if(w<=0||h<=0){empty++;continue;}
        if(!r.data){big++;continue;}
        const rgba=toRGBA(r.data,w,h,mode);
        const canvas=canvasOf(rgba,w,h);
        let mask=null;
        if(r.data.m&&r.mask){
          if(r.mask.flags&2){maskOff++;}
          else{const m=r.mask,mw=m.right-m.left,mh=m.bottom-m.top;mask=cv(w,h);const mx=mask.getContext('2d');
            mx.fillStyle='rgba(255,255,255,'+(m.def/255)+')';mx.fillRect(0,0,w,h);
            const mr=new Uint8ClampedArray(mw*mh*4);for(let i=0,j=0;i<mw*mh;i++,j+=4){mr[j]=mr[j+1]=mr[j+2]=255;mr[j+3]=r.data.m[i];}
            mx.clearRect(m.left-r.left,m.top-r.top,mw,mh);
            const mc=canvasOf(mr,mw,mh);mx.drawImage(mc,m.left-r.left,m.top-r.top);}}
        let vis=!(r.flags&2),pre='';
        for(let g=r.group;g;g=g.parent){if(!g.visible)vis=false;if(g.opacity<255||(g.blend&&g.blend!=='pass'&&g.blend!=='norm'))groupLost++;}
        {const names=[];for(let g=r.group;g;g=g.parent)names.unshift(g.name);pre=names.filter(Boolean).join(' / ');}
        const bm=BM[r.key];if(!bm)blendLost++;
        if(r.fx)fxN++;if(r.text)textN++;if(r.smart)smartN++;
        layers.push({name:(pre?pre+' / ':'')+(r.name||('圖層 '+(r.idx+1))),left:r.left,top:r.top,w,h,opacity:r.opacity/255,blend:bm||'source-over',visible:vis,clip:r.clipping===1,canvas,mask});
      }
      if(adjN)notes.push(adjN+' 個調整圖層沒有讀進來（只讀得到像素圖層），顏色會跟 Photoshop 不一樣');
      if(fxN)notes.push(fxN+' 個圖層的樣式（陰影、外框、光暈…）沒有讀進來');
      if(textN)notes.push(textN+' 個文字圖層變成圖片了（看得到字，但不能再改字）');
      if(smartN)notes.push(smartN+' 個智慧型物件只讀到預覽圖，不能回去改原檔');
      if(blendLost)notes.push(blendLost+' 個圖層的混合模式這裡沒有，改成「正常」');
      if(groupLost)notes.push('群組的透明度或混合模式沒有套用（只保留群組顯示／隱藏）');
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
