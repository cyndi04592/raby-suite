/* RiDEA 共用：影片每一格都要重算的效果用 WebGL 做（PR、AE 的綠幕去背，PR 的銳利化）。沒有真的顯示卡時銳利化也比瀏覽器內建的 SVG 濾鏡快很多，去背則回傳 null 讓呼叫的人用原本的算法。
   rabyVidFx.key(來源, 寬, 高, {col:[r,g,b], tol, soft, spill, choke, mask})、.sharp(來源, 寬, 高, 強度 0-100) → 共用的畫布（馬上畫走，下一次呼叫就會被蓋掉），不能用時回傳 null。
   公式跟 pr.js 的 keyFrame、ae.js 的 keyData、prCreative.shpUrl 一樣，改其中一邊要一起改。測試：window.RABY_NO_GPU=true 關掉，window.RABY_FORCE_GPU=true 沒有顯示卡也用。 */
(function(){
  let G=null;
  const VS='#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}';
  const H=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D t;uniform ivec2 sz;out vec4 o;
vec4 at(ivec2 p){return texture(t,(vec2(clamp(p,ivec2(0),sz-1))+.5)/vec2(sz));}
void main(){ivec2 p=ivec2(int(gl_FragCoord.x),sz.y-1-int(gl_FragCoord.y));vec4 s=at(p);vec3 c=s.a>0.?s.rgb/s.a:vec3(0.);`;
  const FS={
    key:H.replace('void main','uniform vec3 K;uniform vec4 q;uniform float ch,mask;/* q：t0、t1、去色邊、（沒用） */\nvec3 ycc(vec3 c){return vec3(dot(c,vec3(.299,.587,.114)),dot(c,vec3(-.168736,-.331264,.5)),dot(c,vec3(.5,-.418688,-.081312)));}\nvoid main')+
      `c=floor(c*255.+.5);vec3 k=ycc(K),y=ycc(c);vec2 u=k.yz/max(length(k.yz),1e-3);float d=length(y.yz-k.yz)+abs(y.x-k.x)*.25,a=clamp((d-q.x)/(q.y-q.x),0.,1.);a=a*a*(3.-2.*a);if(ch>0.)a=clamp((a-ch)/(1.-ch),0.,1.);
if(q.z>0.&&a>0.){float r=dot(y.yz,u);if(r>0.){vec2 z=y.yz-u*r*min(1.4,q.z*2.);c=clamp(vec3(y.x+1.402*z.y,y.x-.344136*z.x-.714136*z.y,y.x+1.772*z.x),0.,255.);}}
if(mask>.5){o=vec4(vec3(a),1.);return;}a*=s.a;o=vec4(c/255.*a,a);}`,
    /* 黑底、白底：越黑（白）越透明，顏色還原回去，疊在亮的畫面上也看得到。q：起點、加濃、白底、看遮罩 */
    luma:H.replace('void main','uniform vec4 q;\nvoid main')+
      `if(q.z>.5)c=1.-c;c=max(c-q.x,0.)/(1.-q.x)*q.y;float a=min(1.,max(c.r,max(c.g,c.b)));c=min(c,vec3(a));if(q.z>.5)c=vec3(a)-c;if(q.w>.5){o=vec4(vec3(a),1.);return;}o=vec4(c,a)*s.a;}`,
    sharp:H.replace('void main','uniform float k;vec3 un(ivec2 p){vec4 s=at(p);return s.a>0.?s.rgb/s.a:vec3(0.);}\nvoid main')+
      `c+=k*(4.*c-un(p+ivec2(1,0))-un(p-ivec2(1,0))-un(p+ivec2(0,1))-un(p-ivec2(0,1)));o=vec4(clamp(c,0.,1.)*s.a,s.a);}`};
  function boot(){if(G)return G;const c=document.createElement('canvas'),gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});if(!gl)return G={bad:true};
    const e=gl.getExtension('WEBGL_debug_renderer_info'),r=e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):'',soft=/swiftshader|llvmpipe|software|basic render/i.test(r);
    c.addEventListener('webglcontextlost',v=>{v.preventDefault();G=null;});gl.bindVertexArray(gl.createVertexArray());gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);return G={c,gl,soft,P:{},max:gl.getParameter(gl.MAX_TEXTURE_SIZE)};}
  function prog(g,n){if(g.P[n])return g.P[n];const gl=g.gl,p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS[n]]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('vidfx '+n);
    const L={};return g.P[n]={p,u:k=>k in L?L[k]:(L[k]=gl.getUniformLocation(p,k))};}
  function run(n,src,w,h,set){if(window.RABY_NO_GPU)return null;const g=boot();if(g.bad||((n==='key'||n==='luma')&&g.soft&&!window.RABY_FORCE_GPU))return null;w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));if(Math.max(w,h)>g.max)return null;const gl=g.gl;
    try{const P=prog(g,n);gl.useProgram(P.p);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);if(g.c.width!==w||g.c.height!==h){g.c.width=w;g.c.height=h;}gl.viewport(0,0,w,h);gl.uniform2i(P.u('sz'),w,h);set(gl,P.u);gl.drawArrays(gl.TRIANGLES,0,3);
      if(gl.isContextLost()||gl.getError())throw new Error('vidfx');return g.c;}catch(e){if(G)G.bad=true;return null;}}
  const lumaQ=K=>[Math.min(.9,(K.tol??8)/100*.6),1+(K.den??0)/50];
  window.rabyVidFx={
    key(src,w,h,K){const[r,g,b]=K.col,cb=-.168736*r-.331264*g+.5*b,cr=.5*r-.418688*g-.081312*b,kc=Math.hypot(cb,cr)||1,t0=(K.tol??40)/100*kc,t1=t0+Math.max(1,(K.soft??30)/100*kc);
      return run('key',src,w,h,(gl,u)=>{gl.uniform3f(u('K'),r,g,b);gl.uniform4f(u('q'),t0,t1,(K.spill??50)/100,0);gl.uniform1f(u('ch'),(K.choke??0)/100);gl.uniform1f(u('mask'),K.mask?1:0);});},
    luma(src,w,h,K){const q=lumaQ(K);return run('luma',src,w,h,(gl,u)=>gl.uniform4f(u('q'),q[0],q[1],K.bg==='white'?1:0,K.mask?1:0));},
    sharp(src,w,h,a){return run('sharp',src,w,h,(gl,u)=>gl.uniform1f(u('k'),Math.round(a)/100*.9));}};
  /* v529 特效素材（煙、火、粒子、光）常見的底色：黑底、白底、綠底、藍底。
     detect([畫布…]，檔名)→'black'|'white'|'green'|'blue'|'alpha'|''：看畫面四邊是不是一片同樣的顏色，要好幾格都是才算（電影黑邊、夜景不算）；檔名有 smoke、fire、煙、火這類字時放寬。
     lumaData(像素,幾點,設定)＝沒有顯示卡時的算法，公式跟上面 luma 一樣。 */
  const NAME=/smoke|fire|flame|fog|mist|dust|ember|spark|rain|snow|particle|explosion|lens ?flare|light ?leak|bokeh|overlay|vfx|glitter|confetti|煙|火|霧|灰塵|雨|雪|粒子|爆炸|光斑|漏光|特效/i;
  const small=src=>{const sw=src.videoWidth||src.naturalWidth||src.width,sh=src.videoHeight||src.naturalHeight||src.height;if(!sw||!sh)return null;const c=document.createElement('canvas'),k=Math.min(1,120/Math.max(sw,sh));c.width=Math.max(12,Math.round(sw*k));c.height=Math.max(12,Math.round(sh*k));c.getContext('2d',{willReadFrequently:true}).drawImage(src,0,0,c.width,c.height);return c;};
  function look(c){const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data,e=Math.max(1,Math.round(Math.min(w,h)*.06)),S=[0,1,2,3].map(()=>({n:0,k:0,w:0,a:0}));let n=0,k=0,wh=0,lit=0,ink=0,dk=0;const G=[],B=[];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,r=d[i],g=d[i+1],b=d[i+2],a=d[i+3],M=Math.max(r,g,b),m=Math.min(r,g,b),K=a>200&&M<16,W=a>200&&m>238;n++;if(K)k++;if(W)wh++;if(M>70)lit++;if(m<200)ink++;if(M<30)dk++;
      const side=[y<e,y>=h-e,x<e,x>=w-e];if(!side.some(Boolean))continue;side.forEach((q,j)=>{if(q){S[j].n++;if(K)S[j].k++;if(W)S[j].w++;if(a<12)S[j].a++;}});if(g>70&&g>r*1.35&&g>b*1.15)G.push([r,g,b]);if(b>80&&b>r*1.4&&b>g*1.15)B.push([r,g,b]);}
    const tot=S.reduce((q,s)=>q+s.n,0),f=key=>{const v=S.map(s=>s[key]/s.n).sort((a,b)=>b-a);return v[0]>.8&&v[2]>.5&&(v[0]+v[1]+v[2]+v[3])/4>.6;},flat=A=>{if(A.length<tot*.85)return false;const m=[0,1,2].map(j=>A.reduce((q,p)=>q+p[j],0)/A.length);return Math.sqrt(A.reduce((q,p)=>q+(p[0]-m[0])**2+(p[1]-m[1])**2+(p[2]-m[2])**2,0)/A.length)<26;};
    return{black:f('k'),white:f('w'),alpha:f('a'),green:flat(G),blue:flat(B),all:k/n>.997?'k':wh/n>.997?'w':'',lit:lit/n,ink:ink/n,dk:dk/n,sat:0};}
  function detect(frames,name){const L=frames.map(small).filter(Boolean).map(look);if(!L.length)return'';if(L.every(q=>q.alpha))return'alpha';if(L.every(q=>q.green))return'green';if(L.every(q=>q.blue))return'blue';
    if(L.every(q=>q.black||q.all==='k')&&L.some(q=>q.lit>.001))return'black';if(L.every(q=>q.white||q.all==='w')&&L.some(q=>q.ink>.001))return'white';
    if(NAME.test(name||'')&&L.length>1&&L.every(q=>q.dk>.12)&&L.reduce((q,p)=>q+p.dk,0)/L.length>.25&&L.some(q=>q.lit>.001))return'black';return'';}
  /* 大照片：在背景縮成小張再看，畫面不會停 */
  async function still(im,name){const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;if(w*h>2e6&&im.src&&/^(data|blob):/.test(im.src)&&self.createImageBitmap)try{const k=120/Math.max(w,h),q=await createImageBitmap(await(await fetch(im.src)).blob(),{imageOrientation:'from-image',resizeWidth:Math.max(12,Math.round(w*k)),resizeHeight:Math.max(12,Math.round(h*k)),resizeQuality:'medium'});try{return detect([q],name);}finally{q.close();}}catch(e){}return detect([im],name);}
  /* 影片：平均取 5 格 */
  async function scan(url,name){const v=document.createElement('video');v.muted=true;v.preload='auto';v.playsInline=true;v.src=url;const wait=(ev,ms)=>new Promise(r=>{v.addEventListener(ev,r,{once:true});v.addEventListener('error',r,{once:true});setTimeout(r,ms);});
    try{if(v.readyState<2)await wait('loadeddata',6000);if(!v.videoWidth)return'';const D=v.duration||1,F=[];for(const q of[.06,.28,.5,.72,.92]){const p=wait('seeked',2500);v.currentTime=D*q;await p;F.push(small(v));}return detect(F,name);}finally{v.removeAttribute('src');v.load();}}
  function lumaData(d,n,K){const[t,g]=lumaQ(K),W=K.bg==='white',mask=K.mask||K.view==='mask';for(let i=0;i<n*4;i+=4){let r=d[i]/255,q=d[i+1]/255,b=d[i+2]/255;if(W){r=1-r;q=1-q;b=1-b;}const f=g/(1-t);r=Math.max(0,r-t)*f;q=Math.max(0,q-t)*f;b=Math.max(0,b-t)*f;const a=Math.min(1,Math.max(r,q,b));
      if(mask){d[i]=d[i+1]=d[i+2]=a*255;d[i+3]=255;continue;}if(a>0){r=Math.min(r,a)/a;q=Math.min(q,a)/a;b=Math.min(b,a)/a;if(W){r=1-r;q=1-q;b=1-b;}d[i]=r*255;d[i+1]=q*255;d[i+2]=b*255;}d[i+3]*=a;}}
  const BG={black:'黑底',white:'白底',green:'綠底',blue:'藍底',alpha:'本來就透明'};
  /* 疊上去時要不要自動去底：照片的黑底、白底不自動（商品照的淺色地方會變透明），除非檔名看得出是特效；藍底會跟天空搞混，也不自動 */
  const auto=(bg,photo,name)=>bg==='green'||(bg==='black'||bg==='white')&&(!photo||NAME.test(name||''));
  window.rabyFxBg={still,detect,scan,lumaData,auto,NAME:BG};
})();
