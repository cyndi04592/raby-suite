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
    sharp:H.replace('void main','uniform float k;vec3 un(ivec2 p){vec4 s=at(p);return s.a>0.?s.rgb/s.a:vec3(0.);}\nvoid main')+
      `c+=k*(4.*c-un(p+ivec2(1,0))-un(p-ivec2(1,0))-un(p+ivec2(0,1))-un(p-ivec2(0,1)));o=vec4(clamp(c,0.,1.)*s.a,s.a);}`};
  function boot(){if(G)return G;const c=document.createElement('canvas'),gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});if(!gl)return G={bad:true};
    const e=gl.getExtension('WEBGL_debug_renderer_info'),r=e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):'',soft=/swiftshader|llvmpipe|software|basic render/i.test(r);
    c.addEventListener('webglcontextlost',v=>{v.preventDefault();G=null;});gl.bindVertexArray(gl.createVertexArray());gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);return G={c,gl,soft,P:{},max:gl.getParameter(gl.MAX_TEXTURE_SIZE)};}
  function prog(g,n){if(g.P[n])return g.P[n];const gl=g.gl,p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS[n]]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('vidfx '+n);
    const L={};return g.P[n]={p,u:k=>k in L?L[k]:(L[k]=gl.getUniformLocation(p,k))};}
  function run(n,src,w,h,set){if(window.RABY_NO_GPU)return null;const g=boot();if(g.bad||(n==='key'&&g.soft&&!window.RABY_FORCE_GPU))return null;w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));if(Math.max(w,h)>g.max)return null;const gl=g.gl;
    try{const P=prog(g,n);gl.useProgram(P.p);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);if(g.c.width!==w||g.c.height!==h){g.c.width=w;g.c.height=h;}gl.viewport(0,0,w,h);gl.uniform2i(P.u('sz'),w,h);set(gl,P.u);gl.drawArrays(gl.TRIANGLES,0,3);
      if(gl.isContextLost()||gl.getError())throw new Error('vidfx');return g.c;}catch(e){if(G)G.bad=true;return null;}}
  window.rabyVidFx={
    key(src,w,h,K){const[r,g,b]=K.col,cb=-.168736*r-.331264*g+.5*b,cr=.5*r-.418688*g-.081312*b,kc=Math.hypot(cb,cr)||1,t0=(K.tol??40)/100*kc,t1=t0+Math.max(1,(K.soft??30)/100*kc);
      return run('key',src,w,h,(gl,u)=>{gl.uniform3f(u('K'),r,g,b);gl.uniform4f(u('q'),t0,t1,(K.spill??50)/100,0);gl.uniform1f(u('ch'),(K.choke??0)/100);gl.uniform1f(u('mask'),K.mask?1:0);});},
    sharp(src,w,h,a){return run('sharp',src,w,h,(gl,u)=>gl.uniform1f(u('k'),Math.round(a)/100*.9));}};
})();
