/* RiDEA 芮點：Safari（Mac、iPhone、iPad）沒有 canvas 的 ctx.filter，這裡自己補上。
   有內建的瀏覽器（Chrome、Edge、Firefox）不會動到；測試時設 window.RABY_FORCE_CF=true 可以強制用這套。
   做法：設了 filter 之後的 drawImage／fillText／strokeText／fillRect／strokeRect／fill(路徑)／stroke(路徑)，
   先畫到暫存畫布（只取會畫到的範圍＋模糊需要的邊），自己算濾鏡，再照原本的透明度、混合模式貼回去。
   支援：blur、brightness、contrast、saturate、grayscale、sepia、invert、opacity、hue-rotate、drop-shadow，
   以及 url(#id) 的 SVG 濾鏡：feColorMatrix、feComponentTransfer、feGaussianBlur、feOffset、feFlood、feComposite、
   feMerge、feBlend（normal／multiply／screen）、feConvolveMatrix、feMorphology。其他的照原樣畫（不加濾鏡）。 */
(function(){
  const C2=window.CanvasRenderingContext2D;if(!C2)return;
  function native(){try{const c=document.createElement('canvas');c.width=c.height=9;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,9,9);
      const s=document.createElement('canvas');s.width=s.height=1;const sx=s.getContext('2d');sx.fillStyle='#fff';sx.fillRect(0,0,1,1);
      x.filter='blur(2px)';x.drawImage(s,4,4);return x.getImageData(2,4,1,1).data[0]>0;}catch(e){return false;}}
  if(!window.RABY_FORCE_CF&&native())return;
  const protos=[C2.prototype];if(window.OffscreenCanvasRenderingContext2D)protos.push(OffscreenCanvasRenderingContext2D.prototype);
  const F=new WeakMap(),STK=new WeakMap(),warned=new Set();
  const warn=m=>{if(warned.has(m))return;warned.add(m);try{console.warn('[canvas 濾鏡] '+m);}catch(_){}};
  /* ---- 解析 filter 字串 ---- */
  const CACHE=new Map();
  function len(s){s=String(s||'0').trim();const v=parseFloat(s);return isFinite(v)?v:0;}
  function amt(s,d){s=String(s||'').trim();if(!s)return d;const v=parseFloat(s);if(!isFinite(v))return d;return /%$/.test(s)?v/100:v;}
  function ang(s){s=String(s||'0').trim();const v=parseFloat(s)||0;return /rad$/.test(s)?v*180/Math.PI:/turn$/.test(s)?v*360:/grad$/.test(s)?v*.9:v;}
  function parse(str){if(CACHE.has(str))return CACHE.get(str);const out=[];const re=/([a-z-]+)\(((?:[^()]|\([^()]*\))*)\)/gi;let m;
    while((m=re.exec(str))){const f=m[1].toLowerCase(),a=m[2].trim();
      if(f==='blur')out.push({k:'blur',s:len(a)});
      else if(f==='drop-shadow'){const col=(a.match(/(rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8}|[a-z]+)\s*$/i)||[])[0];const nums=a.replace(col||'','').trim().split(/\s+/).map(len);out.push({k:'shadow',dx:nums[0]||0,dy:nums[1]||0,s:nums[2]||0,c:col||'rgba(0,0,0,1)'});}
      else if(f==='url'){out.push({k:'url',id:a.replace(/^['"]|['"]$/g,'').replace(/^.*#/,'')});}
      else if(f==='hue-rotate')out.push({k:'m',m:hueM(ang(a))});
      else if(f==='brightness'){const v=amt(a,1);out.push({k:'lin',s:v,i:0});}
      else if(f==='contrast'){const v=amt(a,1);out.push({k:'lin',s:v,i:.5-.5*v});}
      else if(f==='saturate')out.push({k:'m',m:satM(amt(a,1))});
      else if(f==='grayscale'){const v=Math.min(1,amt(a,1));out.push({k:'m',m:grayM(v)});}
      else if(f==='sepia'){const v=Math.min(1,amt(a,1));out.push({k:'m',m:sepiaM(v)});}
      else if(f==='invert'){const v=Math.min(1,amt(a,1));out.push({k:'lin',s:1-2*v,i:v});}
      else if(f==='opacity')out.push({k:'op',v:Math.min(1,amt(a,1))});
      else warn('不支援的濾鏡：'+f);}
    if(CACHE.size>300)CACHE.clear();CACHE.set(str,out);return out;}
  /* 顏色矩陣（跟瀏覽器規格一樣的係數） */
  function satM(s){return[.213+.787*s,.715-.715*s,.072-.072*s,0,0, .213-.213*s,.715+.285*s,.072-.072*s,0,0, .213-.213*s,.715-.715*s,.072+.928*s,0,0, 0,0,0,1,0];}
  function hueM(d){const r=d*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return[.213+c*.787-s*.213,.715-c*.715-s*.715,.072-c*.072+s*.928,0,0, .213-c*.213+s*.143,.715+c*.285+s*.140,.072-c*.072-s*.283,0,0, .213-c*.213-s*.787,.715-c*.715+s*.715,.072+c*.928+s*.072,0,0, 0,0,0,1,0];}
  function grayM(a){const v=1-a;return[.2126+.7874*v,.7152-.7152*v,.0722-.0722*v,0,0, .2126-.2126*v,.7152+.2848*v,.0722-.0722*v,0,0, .2126-.2126*v,.7152-.7152*v,.0722+.9278*v,0,0, 0,0,0,1,0];}
  function sepiaM(a){const v=1-a;return[.393+.607*v,.769-.769*v,.189-.189*v,0,0, .349-.349*v,.686+.314*v,.168-.168*v,0,0, .272-.272*v,.534-.534*v,.131+.869*v,0,0, 0,0,0,1,0];}
  /* ---- 影像：Float32 非預乘 RGBA 0-1 ---- */
  function toF(id){const d=id.data,n=d.length,f=new Float32Array(n);for(let i=0;i<n;i++)f[i]=d[i]/255;return f;}
  function fromF(f,id){const d=id.data;for(let i=0;i<f.length;i++)d[i]=f[i]*255+.5;}
  function mat(f,m){for(let i=0;i<f.length;i+=4){const r=f[i],g=f[i+1],b=f[i+2],a=f[i+3];
      f[i]=m[0]*r+m[1]*g+m[2]*b+m[3]*a+m[4];f[i+1]=m[5]*r+m[6]*g+m[7]*b+m[8]*a+m[9];f[i+2]=m[10]*r+m[11]*g+m[12]*b+m[13]*a+m[14];f[i+3]=m[15]*r+m[16]*g+m[17]*b+m[18]*a+m[19];
      for(let k=0;k<4;k++){const v=f[i+k];f[i+k]=v<0?0:v>1?1:v;}}}
  function lin(f,s,c){for(let i=0;i<f.length;i+=4)for(let k=0;k<3;k++){const v=f[i+k]*s+c;f[i+k]=v<0?0:v>1?1:v;}}
  /* 高斯模糊：三次方塊模糊（在預乘的顏色上做，透明邊不會變黑） */
  function boxes(s){const n=3,wI=Math.floor(Math.sqrt(12*s*s/n+1));let wl=wI%2?wI:wI-1;const wu=wl+2,m=Math.round((12*s*s-n*wl*wl-4*n*wl-3*n)/(-4*wl-4));const o=[];for(let i=0;i<n;i++)o.push(i<m?wl:wu);return o;}
  /* 一排一排用累加值算，四個色版一起；範圍外當成透明 */
  function boxPass(S,D,W,H,r,horiz){const L=horiz?W:H,M=horiz?H:W,st=horiz?4:W*4,sm=horiz?W*4:4,inv=1/(2*r+1),R=r+1;
    for(let j=0;j<M;j++){const b=j*sm;let a0=0,a1=0,a2=0,a3=0;for(let k=0,e=Math.min(r,L-1);k<=e;k++){const q=b+k*st;a0+=S[q];a1+=S[q+1];a2+=S[q+2];a3+=S[q+3];}
      for(let k=0;k<L;k++){const q=b+k*st;D[q]=a0*inv;D[q+1]=a1*inv;D[q+2]=a2*inv;D[q+3]=a3*inv;if(k+R<L){const n=q+R*st;a0+=S[n];a1+=S[n+1];a2+=S[n+2];a3+=S[n+3];}if(k>=r){const n=q-r*st;a0-=S[n];a1-=S[n+1];a2-=S[n+2];a3-=S[n+3];}}}}
  function blurPM(f,W,H,sx,sy){let A=f,B=new Float32Array(f.length);if(sx>.2)for(const b of boxes(sx)){boxPass(A,B,W,H,(b-1)>>1,true);const t=A;A=B;B=t;}if(sy>.2)for(const b of boxes(sy)){boxPass(A,B,W,H,(b-1)>>1,false);const t=A;A=B;B=t;}return A;}
  function blurF(f,W,H,sx,sy){if(sy==null)sy=sx;if(sx<=.2&&sy<=.2)return;for(let i=0;i<f.length;i+=4){const a=f[i+3];f[i]*=a;f[i+1]*=a;f[i+2]*=a;}
    const o=blurPM(f,W,H,sx,sy);
    for(let i=0;i<f.length;i+=4){const a=o[i+3];if(a>1e-5){f[i]=Math.min(1,o[i]/a);f[i+1]=Math.min(1,o[i+1]/a);f[i+2]=Math.min(1,o[i+2]/a);f[i+3]=a;}else f[i]=f[i+1]=f[i+2]=f[i+3]=0;}}
  function shift(f,W,H,dx,dy){dx=Math.round(dx);dy=Math.round(dy);if(!dx&&!dy)return f;const o=new Float32Array(f.length);for(let y=0;y<H;y++){const sy=y-dy;if(sy<0||sy>=H)continue;for(let x=0;x<W;x++){const sx=x-dx;if(sx<0||sx>=W)continue;const a=(y*W+x)*4,b=(sy*W+sx)*4;o[a]=f[b];o[a+1]=f[b+1];o[a+2]=f[b+2];o[a+3]=f[b+3];}}return o;}
  function over(top,bot){/* top 疊在 bot 上（非預乘） */const o=new Float32Array(top.length);for(let i=0;i<top.length;i+=4){const ta=top[i+3],ba=bot[i+3],a=ta+ba*(1-ta);o[i+3]=a;if(a>1e-6)for(let k=0;k<3;k++)o[i+k]=(top[i+k]*ta+bot[i+k]*ba*(1-ta))/a;}return o;}
  const PC=document.createElement('canvas');PC.width=PC.height=1;const PX=PC.getContext('2d',{willReadFrequently:true});
  function rgba(c){PX.clearRect(0,0,1,1);PX.fillStyle='#000';PX.fillStyle=c;PX.fillRect(0,0,1,1);const d=PX.getImageData(0,0,1,1).data;return[d[0]/255,d[1]/255,d[2]/255,d[3]/255];}
  /* ---- SVG 濾鏡 ---- */
  const toLin=v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4),toS=v=>v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;
  function conv(f,fn){for(let i=0;i<f.length;i+=4){f[i]=fn(f[i]);f[i+1]=fn(f[i+1]);f[i+2]=fn(f[i+2]);}}
  function svgFilter(id,f,W,H){const fe=document.getElementById(id);if(!fe||fe.tagName.toLowerCase()!=='filter'){warn('找不到濾鏡 #'+id);return f;}
    const cifRoot=(fe.getAttribute('color-interpolation-filters')||(fe.style&&fe.style.colorInterpolationFilters)||'linearRGB').trim();
    const named=new Map();let last=f,lastLin=false;const src=f;
    const get=(name)=>{if(!name||name==='')return last;if(name==='SourceGraphic')return src;if(name==='SourceAlpha'){const o=new Float32Array(src.length);for(let i=3;i<src.length;i+=4)o[i]=src[i];return o;}return named.get(name)||last;};
    for(const p of fe.children){const tag=p.tagName.replace(/^.*:/,'');const cif=(p.getAttribute('color-interpolation-filters')||cifRoot).trim();const linear=cif==='linearRGB';
      const inp=k=>{const v=get(p.getAttribute(k));const o=new Float32Array(v);if(linear)conv(o,toLin);return o;};let out=null;
      if(tag==='feColorMatrix'){out=inp('in');const t=p.getAttribute('type')||'matrix',vs=(p.getAttribute('values')||'').trim().split(/[\s,]+/).filter(Boolean).map(Number);
        if(t==='saturate')mat(out,satM(vs.length?vs[0]:1));else if(t==='hueRotate')mat(out,hueM(vs.length?vs[0]:0));else if(t==='luminanceToAlpha'){for(let i=0;i<out.length;i+=4){out[i+3]=.2125*out[i]+.7154*out[i+1]+.0721*out[i+2];out[i]=out[i+1]=out[i+2]=0;}}
        else if(vs.length===20)mat(out,vs);}
      else if(tag==='feComponentTransfer'){out=inp('in');const fn={};for(const c of p.children){const n=c.tagName.replace(/^.*:/,'');const ch={feFuncR:0,feFuncG:1,feFuncB:2,feFuncA:3}[n];if(ch==null)continue;
          const t=c.getAttribute('type')||'identity',tv=(c.getAttribute('tableValues')||'').trim().split(/[\s,]+/).filter(Boolean).map(Number),sl=+(c.getAttribute('slope')??1),ic=+(c.getAttribute('intercept')??0),am=+(c.getAttribute('amplitude')??1),ex=+(c.getAttribute('exponent')??1),of=+(c.getAttribute('offset')??0);
          let g=null;if(t==='table'&&tv.length){const n1=tv.length-1;g=v=>{if(n1<1)return tv[0];const x=v*n1,k=Math.min(n1-1,Math.floor(x));return tv[k]+(x-k)*(tv[k+1]-tv[k]);};}
          else if(t==='discrete'&&tv.length){const n=tv.length;g=v=>tv[Math.min(n-1,Math.floor(v*n))];}else if(t==='linear')g=v=>sl*v+ic;else if(t==='gamma')g=v=>am*Math.pow(v,ex)+of;
          if(g){const L=new Float32Array(1024);for(let i=0;i<1024;i++){const v=g(i/1023);L[i]=v<0?0:v>1?1:v;}fn[ch]=L;}}
        /* 跟規格一樣在非預乘的值上做 */
        for(let i=0;i<out.length;i+=4)for(let k=0;k<4;k++){const L=fn[k];if(L)out[i+k]=L[Math.round(out[i+k]*1023)];}}
      else if(tag==='feGaussianBlur'){out=inp('in');const sd=(p.getAttribute('stdDeviation')||'0').trim().split(/[\s,]+/).map(Number);blurF(out,W,H,sd[0]||0,sd.length>1?sd[1]:sd[0]||0);}
      else if(tag==='feOffset'){out=shift(inp('in'),W,H,+(p.getAttribute('dx')||0),+(p.getAttribute('dy')||0));}
      else if(tag==='feFlood'){const c=rgba(p.getAttribute('flood-color')||(p.style&&p.style.floodColor)||'black'),op=+(p.getAttribute('flood-opacity')??1);out=new Float32Array(src.length);const cc=linear?[toLin(c[0]),toLin(c[1]),toLin(c[2])]:c;for(let i=0;i<out.length;i+=4){out[i]=cc[0];out[i+1]=cc[1];out[i+2]=cc[2];out[i+3]=c[3]*op;}}
      else if(tag==='feComposite'){const A=inp('in'),B=inp('in2'),o=p.getAttribute('operator')||'over';out=new Float32Array(A.length);const k=[1,2,3,4].map(i=>+(p.getAttribute('k'+i)||0));
        for(let i=0;i<A.length;i+=4){const aa=A[i+3],ba=B[i+3];let fa,fb;if(o==='over'){fa=1;fb=1-aa;}else if(o==='in'){fa=ba;fb=0;}else if(o==='out'){fa=1-ba;fb=0;}else if(o==='atop'){fa=ba;fb=1-aa;}else if(o==='xor'){fa=1-ba;fb=1-aa;}
          if(o==='arithmetic'){const pa=[A[i]*aa,A[i+1]*aa,A[i+2]*aa,aa],pb=[B[i]*ba,B[i+1]*ba,B[i+2]*ba,ba],r=[0,0,0,0];for(let c=0;c<4;c++){const v=k[0]*pa[c]*pb[c]+k[1]*pa[c]+k[2]*pb[c]+k[3];r[c]=v<0?0:v>1?1:v;}const a=r[3];out[i+3]=a;if(a>1e-6){out[i]=Math.min(1,r[0]/a);out[i+1]=Math.min(1,r[1]/a);out[i+2]=Math.min(1,r[2]/a);}continue;}
          const a=aa*fa+ba*fb;out[i+3]=a;if(a>1e-6)for(let c=0;c<3;c++)out[i+c]=(A[i+c]*aa*fa+B[i+c]*ba*fb)/a;}}
      else if(tag==='feMerge'){let acc=null;for(const n of p.children){const v=get(n.getAttribute('in'));const o=new Float32Array(v);if(linear)conv(o,toLin);acc=acc?over(o,acc):o;}out=acc||new Float32Array(src.length);}
      else if(tag==='feBlend'){const A=inp('in'),B=inp('in2'),md=p.getAttribute('mode')||'normal';out=new Float32Array(A.length);
        for(let i=0;i<A.length;i+=4){const aa=A[i+3],ba=B[i+3],a=aa+ba-aa*ba;out[i+3]=a;if(a<1e-6)continue;for(let c=0;c<3;c++){const cs=A[i+c],cb=B[i+c];const bl=md==='multiply'?cs*cb:md==='screen'?cs+cb-cs*cb:md==='darken'?Math.min(cs,cb):md==='lighten'?Math.max(cs,cb):cs;
            out[i+c]=((1-ba)*aa*cs+(1-aa)*ba*cb+aa*ba*bl)/a;}}}
      else if(tag==='feConvolveMatrix'){const A=inp('in'),od=+(p.getAttribute('order')||3),km=(p.getAttribute('kernelMatrix')||'').trim().split(/[\s,]+/).map(Number);let dv=+(p.getAttribute('divisor')||0);if(!dv)dv=km.reduce((a,b)=>a+b,0)||1;
        const bias=+(p.getAttribute('bias')||0),pa=p.getAttribute('preserveAlpha')==='true',h=od>>1;out=new Float32Array(A.length);
        const pm=new Float32Array(A.length);for(let i=0;i<A.length;i+=4){const a=A[i+3];pm[i]=A[i]*a;pm[i+1]=A[i+1]*a;pm[i+2]=A[i+2]*a;pm[i+3]=a;}
        for(let y=0;y<H;y++)for(let x=0;x<W;x++){const r=[0,0,0,0];for(let j=0;j<od;j++)for(let i=0;i<od;i++){const kv=km[(od-1-j)*od+(od-1-i)];if(!kv)continue;const sx=Math.min(W-1,Math.max(0,x-h+i)),sy=Math.min(H-1,Math.max(0,y-h+j)),q=(sy*W+sx)*4;
            if(pa){r[0]+=A[q]*kv;r[1]+=A[q+1]*kv;r[2]+=A[q+2]*kv;}else for(let c=0;c<4;c++)r[c]+=pm[q+c]*kv;}
          const o=(y*W+x)*4;if(pa){for(let c=0;c<3;c++){const v=r[c]/dv+bias;out[o+c]=v<0?0:v>1?1:v;}out[o+3]=A[o+3];}
          else{const a=Math.min(1,Math.max(0,r[3]/dv+bias));out[o+3]=a;for(let c=0;c<3;c++){const v=a>1e-6?(r[c]/dv+bias)/a:0;out[o+c]=v<0?0:v>1?1:v;}}}}
      else if(tag==='feMorphology'){const A=inp('in'),rr=(p.getAttribute('radius')||'0').trim().split(/[\s,]+/).map(Number),rx=Math.round(rr[0]||0),ry=Math.round(rr.length>1?rr[1]:rr[0]||0),dil=p.getAttribute('operator')==='dilate';
        out=new Float32Array(A);const tmp=new Float32Array(A.length);const run=(a,b,r,hz)=>{for(let y=0;y<H;y++)for(let x=0;x<W;x++){const o=(y*W+x)*4;for(let c=0;c<4;c++){let v=dil?0:1;for(let k=-r;k<=r;k++){const sx=hz?x+k:x,sy=hz?y:y+k;if(sx<0||sy<0||sx>=W||sy>=H){if(!dil)v=0;continue;}const s=a[(sy*W+sx)*4+c];v=dil?Math.max(v,s):Math.min(v,s);}b[o+c]=v;}}};
        if(rx){run(out,tmp,rx,true);out.set(tmp);}if(ry){run(out,tmp,ry,false);out.set(tmp);}}
      else{warn('SVG 濾鏡沒有做：'+tag);out=inp('in');}
      if(linear)conv(out,toS);last=out;const r=p.getAttribute('result');if(r)named.set(r,out);}
    return last;}
  /* 這串濾鏡會往外擴多少（模糊、陰影要多畫邊） */
  function padOf(list){let p=0;for(const f of list){if(f.k==='blur')p+=f.s*3;else if(f.k==='shadow')p+=f.s*3+Math.max(Math.abs(f.dx),Math.abs(f.dy));else if(f.k==='url'){const fe=document.getElementById(f.id);if(fe)for(const e of fe.querySelectorAll('*')){const n=e.tagName.replace(/^.*:/,'');if(n==='feGaussianBlur')p+=3*Math.max(...String(e.getAttribute('stdDeviation')||'0').split(/[\s,]+/).map(Number).map(x=>x||0));else if(n==='feOffset')p+=Math.max(Math.abs(+e.getAttribute('dx')||0),Math.abs(+e.getAttribute('dy')||0));else if(n==='feMorphology')p+=+(String(e.getAttribute('radius')||'0').split(/[\s,]+/)[0])||0;}}}return Math.ceil(p)+1;}
  function run(list,f,W,H){for(const x of list){
      if(x.k==='blur')blurF(f,W,H,x.s);
      else if(x.k==='lin')lin(f,x.s,x.i);
      else if(x.k==='m')mat(f,x.m);
      else if(x.k==='op'){for(let i=3;i<f.length;i+=4)f[i]*=x.v;}
      else if(x.k==='shadow'){const c=rgba(x.c);let s=new Float32Array(f.length);for(let i=0;i<f.length;i+=4){s[i]=c[0];s[i+1]=c[1];s[i+2]=c[2];s[i+3]=f[i+3]*c[3];}blurF(s,W,H,x.s);s=shift(s,W,H,x.dx,x.dy);f.set(over(f,s));}
      else if(x.k==='url'){const o=svgFilter(x.id,f,W,H);if(o!==f)f.set(o);}}}
  /* v427 快的做法（盡量讓瀏覽器自己的繪圖做）：
     陰影、光暈＝canvas 內建的 shadowBlur（Safari 有，顯示卡在做）；大範圍模糊＝先縮小再算再放大（模糊後本來就沒有細節，看不出差別）；
     顏色類（亮度、對比、飽和度、只有顏色矩陣和曲線的 SVG 濾鏡）＝直接在 8 位元像素上查表。其他複雜的 SVG 濾鏡才走 run()。 */
  const RAW={draw:C2.prototype.drawImage};/* 還沒換掉之前的原本 drawImage */
  const mkC=(w,h,rd)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d',rd?{willReadFrequently:true}:undefined)];};
  function blurC(t,W,H,s){if(s<=.2)return t;const f=s<4?1:Math.min(12,Math.max(1,Math.floor(s/2.5)));const w=Math.max(1,Math.ceil(W/f)),h=Math.max(1,Math.ceil(H/f));
    /* 一次最多縮一半，才不會有鋸齒 */let src=t,cw=W,ch=H,k=1;while(f/k>2){k*=2;const nw=Math.max(1,Math.ceil(W/k)),nh=Math.max(1,Math.ceil(H/k)),[c,x]=mkC(nw,nh);x.imageSmoothingQuality='high';RAW.draw.call(x,src,0,0,cw,ch,0,0,nw,nh);src=c;cw=nw;ch=nh;}
    const[c,x]=mkC(w,h,true);x.imageSmoothingQuality='high';RAW.draw.call(x,src,0,0,cw,ch,0,0,w,h);const id=x.getImageData(0,0,w,h),d=id.data,n=d.length,F0=new Float32Array(n);for(let i=0;i<n;i+=4){const a=d[i+3]/255;F0[i]=d[i]*a;F0[i+1]=d[i+1]*a;F0[i+2]=d[i+2]*a;F0[i+3]=d[i+3];}
    /* 縮放本身也會糊一點，扣掉 */const q=s/f,sg=f>1?Math.sqrt(Math.max(.05,q*q-.25)):q,O=blurPM(F0,w,h,sg*(w/(W/f)),sg*(h/(H/f)));for(let i=0;i<n;i+=4){const a=O[i+3];if(a>.01){const v=255/a;d[i]=O[i]*v;d[i+1]=O[i+1]*v;d[i+2]=O[i+2]*v;d[i+3]=a+.5;}else d[i]=d[i+1]=d[i+2]=d[i+3]=0;}
    x.putImageData(id,0,0);if(f===1)return c;const[o,ox]=mkC(W,H);ox.imageSmoothingEnabled=true;ox.imageSmoothingQuality='high';RAW.draw.call(ox,c,0,0,w,h,0,0,W,H);return o;}
  const MC=new Map();
  /* SVG 濾鏡如果只有顏色矩陣和曲線、一個接一個、sRGB，就變成 8 位元的步驟；不是就回 null */
  function simple(id){const fe=document.getElementById(id);if(!fe||fe.tagName.toLowerCase()!=='filter')return null;const root=(fe.getAttribute('color-interpolation-filters')||(fe.style&&fe.style.colorInterpolationFilters)||'linearRGB').trim(),key=root+fe.innerHTML;if(MC.has(key))return MC.get(key);
    const out=[];let ok=true,prev='SourceGraphic';for(const p of fe.children){const tag=p.tagName.replace(/^.*:/,''),cif=(p.getAttribute('color-interpolation-filters')||root).trim(),inn=p.getAttribute('in');if(cif!=='sRGB'||(inn&&inn!==prev)){ok=false;break;}prev=p.getAttribute('result')||'?';
      if(tag==='feColorMatrix'){const t=p.getAttribute('type')||'matrix',vs=(p.getAttribute('values')||'').trim().split(/[\s,]+/).filter(Boolean).map(Number);if(t==='saturate')out.push({k:'m',m:satM(vs.length?vs[0]:1)});else if(t==='hueRotate')out.push({k:'m',m:hueM(vs.length?vs[0]:0)});else if(t==='matrix'&&vs.length===20)out.push({k:'m',m:vs});else{ok=false;break;}}
      else if(tag==='feComponentTransfer'){const L=[null,null,null,null];for(const c of p.children){const ch={feFuncR:0,feFuncG:1,feFuncB:2,feFuncA:3}[c.tagName.replace(/^.*:/,'')];if(ch==null)continue;const t=c.getAttribute('type')||'identity';if(t==='identity')continue;const tv=(c.getAttribute('tableValues')||'').trim().split(/[\s,]+/).filter(Boolean).map(Number),sl=+(c.getAttribute('slope')??1),ic=+(c.getAttribute('intercept')??0),am=+(c.getAttribute('amplitude')??1),ex=+(c.getAttribute('exponent')??1),of=+(c.getAttribute('offset')??0);
          const g=t==='table'&&tv.length>1?v=>{const n=tv.length-1,x=v*n,k=Math.min(n-1,Math.floor(x));return tv[k]+(x-k)*(tv[k+1]-tv[k]);}:t==='discrete'&&tv.length?v=>tv[Math.min(tv.length-1,Math.floor(v*tv.length))]:t==='linear'?v=>sl*v+ic:t==='gamma'?v=>am*Math.pow(v,ex)+of:null;if(!g){ok=false;break;}
          const T=new Uint8ClampedArray(256);for(let i=0;i<256;i++)T[i]=g(i/255)*255;L[ch]=T;}if(!ok)break;out.push({k:'t',L});}
      else{ok=false;break;}}
    const v=ok&&out.length?out:null;if(MC.size>60)MC.clear();MC.set(key,v);return v;}
  function px8(ops,d){for(const o of ops){const n=d.length;if(o.k==='lin'){const T=new Uint8ClampedArray(256);for(let i=0;i<256;i++)T[i]=(i/255*o.s+o.i)*255;for(let i=0;i<n;i+=4){d[i]=T[d[i]];d[i+1]=T[d[i+1]];d[i+2]=T[d[i+2]];}}
      else if(o.k==='t'){const[A,B,C,E]=o.L;for(let i=0;i<n;i+=4){if(A)d[i]=A[d[i]];if(B)d[i+1]=B[d[i+1]];if(C)d[i+2]=C[d[i+2]];if(E)d[i+3]=E[d[i+3]];}}
      else{const m=o.m,m4=m[4]*255,m9=m[9]*255,m14=m[14]*255,m19=m[19]*255,al=m[15]||m[16]||m[17]||m[18]!==1||m19;for(let i=0;i<n;i+=4){const r=d[i],g=d[i+1],b=d[i+2],a=d[i+3];if(!a&&!al)continue;d[i]=m[0]*r+m[1]*g+m[2]*b+m[3]*a+m4;d[i+1]=m[5]*r+m[6]*g+m[7]*b+m[8]*a+m9;d[i+2]=m[10]*r+m[11]*g+m[12]*b+m[13]*a+m14;if(al)d[i+3]=m[15]*r+m[16]*g+m[17]*b+m[18]*a+m19;}}}}
  function quick(list,t,W,H){let cur=t,ops=[];const flush=()=>{if(!ops.length)return;let x=cur.getContext('2d',{willReadFrequently:true});const id=x.getImageData(0,0,W,H);px8(ops,id.data);x.setTransform(1,0,0,1,0,0);x.putImageData(id,0,0);ops=[];};
    for(const f of list){if(f.k==='lin'||f.k==='m')ops.push(f);
      else if(f.k==='op'){flush();const[c,x]=mkC(W,H);x.globalAlpha=f.v;RAW.draw.call(x,cur,0,0);cur=c;}
      else if(f.k==='blur'){flush();cur=blurC(cur,W,H,f.s);}
      else if(f.k==='shadow'){flush();const[c,x]=mkC(W,H);x.shadowColor=f.c;x.shadowBlur=f.s*2;x.shadowOffsetX=f.dx;x.shadowOffsetY=f.dy;RAW.draw.call(x,cur,0,0);cur=c;}
      else{const L=simple(f.id);if(L)ops.push(...L);else{flush();const x=cur.getContext('2d',{willReadFrequently:true}),id=x.getImageData(0,0,W,H),q=toF(id);run([f],q,W,H);fromF(q,id);x.setTransform(1,0,0,1,0,0);x.putImageData(id,0,0);}}}
    flush();return cur;}
  /* ---- 接上 canvas ---- */
  for(const P of protos){
    const o={drawImage:P.drawImage,save:P.save,restore:P.restore,fillText:P.fillText,strokeText:P.strokeText,fillRect:P.fillRect,strokeRect:P.strokeRect,fill:P.fill,stroke:P.stroke,reset:P.reset};
    Object.defineProperty(P,'filter',{configurable:true,enumerable:true,get(){return F.get(this)||'none';},set(v){v=String(v==null?'none':v).trim()||'none';F.set(this,v);}});
    P.save=function(){let s=STK.get(this);if(!s)STK.set(this,s=[]);s.push(F.get(this)||'none');return o.save.apply(this,arguments);};
    P.restore=function(){const s=STK.get(this);if(s&&s.length)F.set(this,s.pop());return o.restore.apply(this,arguments);};
    if(o.reset)P.reset=function(){F.set(this,'none');STK.set(this,[]);return o.reset.apply(this,arguments);};
    const active=ctx=>{const v=F.get(ctx);if(!v||v==='none')return null;const l=parse(v);return l.length?l:null;};
    /* 共用：把 draw(暫存ctx) 畫的東西加濾鏡貼回 ctx；box＝裝置座標的範圍（沒給＝整張） */
    function through(ctx,list,box,draw){const cv=ctx.canvas,CW=cv.width,CH=cv.height,pad=padOf(list);
      let x0=0,y0=0,x1=CW,y1=CH;if(box){x0=Math.floor(box[0])-pad;y0=Math.floor(box[1])-pad;x1=Math.ceil(box[2])+pad;y1=Math.ceil(box[3])+pad;}
      x0=Math.max(x0,-pad);y0=Math.max(y0,-pad);x1=Math.min(x1,CW+pad);y1=Math.min(y1,CH+pad);const W=x1-x0,H=y1-y0;if(W<=0||H<=0)return;
      if(W*H>4e7){warn('範圍太大，濾鏡先不套');draw(ctx);return;}
      const t=document.createElement('canvas');t.width=W;t.height=H;const tx=t.getContext('2d',list.every(q=>q.k==='shadow'||q.k==='op')?undefined:{willReadFrequently:true});
      const m=ctx.getTransform();tx.setTransform(m.a,m.b,m.c,m.d,m.e-x0,m.f-y0);
      for(const k of['fillStyle','strokeStyle','font','textAlign','textBaseline','direction','lineWidth','lineCap','lineJoin','miterLimit','lineDashOffset','imageSmoothingEnabled','imageSmoothingQuality','shadowColor','shadowBlur','shadowOffsetX','shadowOffsetY','letterSpacing','wordSpacing','fontKerning','fontStretch','fontVariantCaps','textRendering'])if(k in ctx){try{tx[k]=ctx[k];}catch(_){}}
      try{tx.setLineDash(ctx.getLineDash());}catch(_){}
      draw(tx);let t2=t;if(window.RABY_CF_SLOW){const id=tx.getImageData(0,0,W,H),f=toF(id);run(list,f,W,H);fromF(f,id);tx.putImageData(id,0,0);}else t2=quick(list,t,W,H);
      o.save.call(ctx);ctx.setTransform(1,0,0,1,0,0);F.set(ctx,'none');o.drawImage.call(ctx,t2,x0,y0);o.restore.call(ctx);}
    const devBox=(ctx,x,y,w,h)=>{const m=ctx.getTransform(),pts=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([a,b])=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f]);
      return[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];};
    P.drawImage=function(img){const list=active(this);if(!list)return o.drawImage.apply(this,arguments);const a=arguments;
      let dx,dy,dw,dh;const iw=img.naturalWidth||img.videoWidth||img.displayWidth||img.width,ih=img.naturalHeight||img.videoHeight||img.displayHeight||img.height;
      if(a.length<=3){dx=a[1];dy=a[2];dw=iw;dh=ih;}else if(a.length<=5){dx=a[1];dy=a[2];dw=a[3];dh=a[4];}else{dx=a[5];dy=a[6];dw=a[7];dh=a[8];}
      const sv=F.get(this);F.set(this,'none');try{through(this,list,devBox(this,dx,dy,dw,dh),tx=>o.drawImage.apply(tx,a));}finally{F.set(this,sv);}};
    const wrapFull=name=>{const fn=o[name];if(!fn)return;P[name]=function(){const list=active(this);if(!list)return fn.apply(this,arguments);
      if((name==='fill'||name==='stroke')&&!(arguments[0]&&typeof arguments[0]==='object')){warn('目前路徑的 '+name+'() 不能加濾鏡（請用 Path2D）');return fn.apply(this,arguments);}
      const a=arguments,sv=F.get(this);F.set(this,'none');try{const box=(name==='fillRect'||name==='strokeRect')?(()=>{const lw=name==='strokeRect'?this.lineWidth:0;return devBox(this,a[0]-lw,a[1]-lw,a[2]+2*lw,a[3]+2*lw);})():null;
        through(this,list,box,tx=>fn.apply(tx,a));}finally{F.set(this,sv);}};};
    ['fillText','strokeText','fillRect','strokeRect','fill','stroke'].forEach(wrapFull);
  }
  window.rabyCanvasFilter={polyfilled:true,parse,padOf};
})();
