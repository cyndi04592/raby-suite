/* 芮比 LUT 色彩檔（.cube 3D LUT）：讀檔、存在這台電腦（localStorage raby-lr-luts，LR 和 PR 共用）、用 WebGL 套到圖片／影片畫面上
   rabyLut.parse(text) → {n,rgb,odd}；rabyLut.add(name,text) → {id,name,n}；rabyLut.list()；rabyLut.get(id)；rabyLut.remove(id)；
   rabyLut.apply(src,w,h,id,amt) → 處理好的 canvas（套不上就回傳 null）；id 也可以是 {n,rgb,key} 直接給資料 */
(function(){
  const KEY='raby-lr-luts',M=new Map();
  const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);};
  const unb64=t=>{const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};
  const cl=v=>v<0?0:v>1?1:v;
  function parse(txt){let n=0,mn=[0,0,0],mx=[1,1,1];const vals=[];
    for(const line of String(txt).split(/\r?\n/)){const t=line.trim();if(!t||t[0]==='#')continue;
      if(/^LUT_1D_SIZE/i.test(t))throw new Error('這是 1D LUT，目前只支援 3D LUT（.cube 裡寫 LUT_3D_SIZE 的）');
      if(/^LUT_3D_SIZE/i.test(t)){n=parseInt(t.split(/\s+/)[1]);continue;}
      if(/^DOMAIN_MIN/i.test(t)){mn=t.split(/\s+/).slice(1).map(Number);continue;}if(/^DOMAIN_MAX/i.test(t)){mx=t.split(/\s+/).slice(1).map(Number);continue;}
      if(/^[A-Z_]/i.test(t))continue;const q=t.split(/\s+/).map(Number);if(q.length>=3&&q.every(isFinite))vals.push(q[0],q[1],q[2]);}
    if(!(n>=2&&n<=65))throw new Error('讀不到 LUT 大小（LUT_3D_SIZE），或大小超過 65');if(vals.length<n*n*n*3)throw new Error('LUT 資料不完整');
    const rgb=new Uint8Array(n*n*n*3);for(let i=0;i<rgb.length;i++){const c=i%3;rgb[i]=Math.round(cl((vals[i]-mn[c])/((mx[c]-mn[c])||1))*255);}return{n,rgb,odd:mn.some(v=>v!==0)||mx.some(v=>v!==1)};}
  function load(){M.clear();let o={};try{o=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}for(const[id,v]of Object.entries(o)){try{M.set(id,{id,name:v.name,n:v.n,rgb:unb64(v.d)});}catch(e){}}}
  function persist(){const o={};for(const[id,v]of M)o[id]={name:v.name,n:v.n,d:b64(v.rgb)};try{localStorage.setItem(KEY,JSON.stringify(o));return true;}catch(e){return false;}}
  function add(name,txt){load();const r=parse(txt);name=String(name||'LUT').replace(/\.cube$/i,'').slice(0,40);let id='l'+Date.now().toString(36)+Math.floor(Math.random()*99);const same=[...M.values()].find(v=>v.name===name);if(same)id=same.id;
    M.set(id,{id,name,n:r.n,rgb:r.rgb});const ok=persist();return{id,name,n:r.n,odd:r.odd,saved:ok};}
  load();addEventListener('storage',e=>{if(e.key===KEY)load();});
  /* WebGL 套用 */
  let G=null;
  function gl0(){if(G)return G;const c=document.createElement('canvas'),gl=c.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false});if(!gl)return G={fail:true};
    const VS='attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;uv.y=1.-uv.y;gl_Position=vec4(p,0.,1.);}';
    const FS='precision highp float;varying vec2 uv;uniform sampler2D t,l3;uniform float n,amt;vec3 lut3(vec3 c){float b=c.b*(n-1.),b0=floor(b),b1=min(b0+1.,n-1.),f=b-b0;vec2 xy=vec2((c.r*(n-1.)+.5)/(n*n),(c.g*(n-1.)+.5)/n);return mix(texture2D(l3,xy+vec2(b0/n,0.)).rgb,texture2D(l3,xy+vec2(b1/n,0.)).rgb,f);}'+
      'void main(){vec4 s=texture2D(t,uv);vec3 c=s.a>0.?s.rgb:s.rgb;gl_FragColor=vec4(mix(c,lut3(clamp(c,0.,1.)),amt),s.a);}';
    const sh=(ty,src)=>{const s=gl.createShader(ty);gl.shaderSource(s,src);gl.compileShader(s);return s;};const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return G={fail:true};gl.useProgram(pr);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    const mkT=u=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t);[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));return t;};
    mkT(1);mkT(0);const U=k=>gl.getUniformLocation(pr,k);gl.uniform1i(U('t'),0);gl.uniform1i(U('l3'),1);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    return G={c,gl,U,key:''};}
  function px(v){const n=v.n,o=new Uint8Array(n*n*n*4);for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){const i=(r+g*n+b*n*n)*3,k=(g*n*n+b*n+r)*4;o[k]=v.rgb[i];o[k+1]=v.rgb[i+1];o[k+2]=v.rgb[i+2];o[k+3]=255;}return o;}
  function apply(src,w,h,id,amt){const v=typeof id==='object'?id:M.get(id);if(v&&typeof id==='object')id=v.key||'obj';if(!v||!w||!h)return null;const g=gl0();if(g.fail)return null;const gl=g.gl;w=Math.round(w);h=Math.round(h);
    if(g.c.width!==w||g.c.height!==h){g.c.width=w;g.c.height=h;gl.viewport(0,0,w,h);}
    if(g.key!==id){g.key=id;gl.activeTexture(gl.TEXTURE1);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,v.n*v.n,v.n,0,gl.RGBA,gl.UNSIGNED_BYTE,v.v4||(v.v4=px(v)));}
    gl.activeTexture(gl.TEXTURE0);try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);}catch(e){return null;}
    gl.uniform1f(g.U('n'),v.n);gl.uniform1f(g.U('amt'),amt==null?1:amt);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return g.c;}
  window.rabyLut={parse,add,apply,list:()=>{load();return[...M.values()].map(v=>({id:v.id,name:v.name,n:v.n}));},get:id=>M.get(id),remove:id=>{load();M.delete(id);persist();},reload:load};
})();
