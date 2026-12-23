/* RiDEA 共用：用顯示卡（WebGL2）算逐點的調色，2400 萬像素的照片從半秒多變成幾乎馬上好。
   rabyGpuAdj.run(src, spec) → 新的 2D 畫布（跟 src 同尺寸）；這台電腦不能用、圖太小（用一般算法就很快）或出錯時回傳 null，呼叫的人要自己用原本的算法。
   spec：{m:模式, lut:Uint8Array(256×3，各色對照表) , u:{uniform 名稱:數值或陣列}}，模式的公式在 BODY，跟 ps.js adjustCanvas() 的算法逐條對應（差 1 以內），改其中一邊要一起改。
   大圖切成 4096×4096 以下的塊，所以不受顯示卡貼圖上限影響；閒置 20 秒把顯示卡記憶體放掉。沒有真的顯示卡（用軟體模擬）時不用，反而比較慢。
   測試：window.RABY_NO_GPU=true 關掉，網頁一打開就設 window.RABY_FORCE_GPU=true 可以強制用軟體模擬的跑。 */
(function(){
  const TILE=4096,MIN=3e5;let G=null,bad=false,idle=0;
  const HEAD=`#version 300 es
precision highp float;precision highp int;uniform sampler2D t;uniform sampler2D T;uniform int H;out vec4 o;
vec3 lut(vec3 c){return vec3(texelFetch(T,ivec2(int(c.r),0),0).r,texelFetch(T,ivec2(int(c.g),0),0).g,texelFetch(T,ivec2(int(c.b),0),0).b)*255.;}
float mx3(vec3 c){return max(c.r,max(c.g,c.b));}float mn3(vec3 c){return min(c.r,min(c.g,c.b));}
const vec3 LW=vec3(.299,.587,.114);
`;
  const MAIN=`
void main(){vec4 s=texelFetch(t,ivec2(int(gl_FragCoord.x),H-1-int(gl_FragCoord.y)),0);if(s.a==0.){o=vec4(0.);return;}
vec3 c=floor((s.a<1.?min(s.rgb/s.a,1.):s.rgb)*255.+.5);c=clamp(floor(f(c)+.5),0.,255.)/255.;o=vec4(c*s.a,s.a);}`;
  const HSL=`vec3 toHsl(vec3 c){float a=mx3(c),b=mn3(c),l=(a+b)*.5,d=a-b;if(d<1e-6)return vec3(0.,0.,l);float s=l>.5?d/(2.-a-b):d/(a+b);float h=a==c.r?(c.g-c.b)/d+(c.g<c.b?6.:0.):a==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.;return vec3(h/6.,s,l);}
float hk(float p,float q,float x){x=fract(x);return x<1./6.?p+(q-p)*6.*x:x<.5?q:x<2./3.?p+(q-p)*(2./3.-x)*6.:p;}
vec3 toRgb(float h,float s,float l){if(s==0.)return vec3(l);float q=l<.5?l*(1.+s):l+s-l*s,p=2.*l-q;return vec3(hk(p,q,h+1./3.),hk(p,q,h),hk(p,q,h-1./3.));}
float lt(float v,float L){return L>0.?v*(1.-L)+L:L<0.?v*(1.+L):v;}
float sat(float v,float k){return clamp(k>0.?v/(1.-k+.01):v*(1.+k),0.,1.);}
`;
  const BODY={
    lut:`vec3 f(vec3 c){return lut(c);}`,
    /* 先照亮度（四捨五入）查表換成顏色 */
    map:`uniform vec3 w;vec3 f(vec3 c){int i=int(min(255.,floor(dot(c,w)+.5)));return texelFetch(T,ivec2(i,0),0).rgb*255.;}`,
    vib:`uniform float v,sa;vec3 f(vec3 c){float a=mx3(c),st=(a-mn3(c))/255.,L=dot(c,LW),sk=(c.r>c.g&&c.g>c.b&&st<.6)?.5:1.,k=(1.+v*(v>0.?(1.-st)*sk:1.))*(1.+sa);return L+(c-L)*k;}`,
    cb:`uniform vec3 S,M,I;uniform float pl;vec3 f(vec3 c){float L=dot(c,LW)/255.,ws=clamp(1.-L*2.2,0.,1.),wh=clamp(L*2.2-1.2,0.,1.),wm=clamp(1.-abs(L-.5)*2.2,0.,1.);vec3 r=c+(S*ws+M*wm+I*wh)*1.1;if(pl>.5)r+=dot(c,LW)-dot(r,LW);return r;}`,
    pf:`uniform vec3 col;uniform float k,pl;vec3 f(vec3 c){vec3 r=c*(1.-k)+c*col/255.*k*1.6;if(pl>.5){float b=dot(r,LW);if(b>0.)r*=dot(c,LW)/b;}return r;}`,
    sc:`uniform vec4 V[9];uniform float ab;vec3 f(vec3 c0){vec3 c=c0/255.;float a=mx3(c),n=mn3(c),d=c.r+c.g+c.b-a-n;float W[9];W[0]=c.r==a&&c.r>d?a-d:0.;W[1]=c.b==n&&c.b<d?d-n:0.;W[2]=c.g==a&&c.g>d?a-d:0.;W[3]=c.r==n&&c.r<d?d-n:0.;W[4]=c.b==a&&c.b>d?a-d:0.;W[5]=c.g==n&&c.g<d?d-n:0.;W[6]=n>.5?(n-.5)*2.:0.;W[7]=max(0.,1.-(abs(a-.5)+abs(n-.5)));W[8]=a<.5?(.5-a)*2.:0.;
vec3 I0=1.-c,I=I0;for(int k=0;k<9;k++){vec3 s=V[k].xyz+V[k].w;I+=ab>.5?W[k]*s*mix(vec3(1.),1.-I0,vec3(greaterThan(s,vec3(0.)))):W[k]*s*I0;}return(1.-I)*255.;}`,
    cm:`uniform vec3 R,Q,B;uniform float mono;vec3 f(vec3 c){float r=dot(c,R)/100.;return mono>.5?vec3(r):vec3(r,dot(c,Q)/100.,dot(c,B)/100.);}`,
    hs:HSL+`uniform float hu,sa,li;vec3 f(vec3 c){c/=255.;c=vec3(lt(c.r,li),lt(c.g,li),lt(c.b,li));vec3 h=toHsl(c);return toRgb(h.x+hu,sat(h.y,sa),h.z)*255.+.5;}`,
    hc:HSL+`uniform float hu,sa,li;vec3 f(vec3 c){float l=toHsl(c/255.).z;return toRgb(fract(hu),clamp(sa,0.,1.),clamp(lt(l,li),0.,1.))*255.+.5;}`,
    /* 只調某個顏色：BA＝四個角度（度）、BB＝色相／飽和度／明暗 */
    hb:HSL+`uniform float hu,sa,li;uniform int nb;uniform vec4 BA[16];uniform vec4 BB[16];uniform highp sampler2D SG;
float bw(float h,vec4 q){float c=fract(h-q.x/360.),a=fract((q.y-q.x)/360.),b=fract((q.z-q.x)/360.),d=fract((q.w-q.x)/360.);if(c>=a&&c<=b)return 1.;if(c<a)return a>1e-6?c/a:0.;if(c<=d)return d-b>1e-6?(d-c)/(d-b):0.;return 0.;}
float sg(int a,int b){return texelFetch(SG,ivec2(b,a),0).r/100.;}
float smx(float x,float y){float fx=(clamp(x,-1.,1.)+1.)*10.,fy=(clamp(y,-1.,1.)+1.)*10.;int i=min(19,int(fx)),j=min(19,int(fy));float u=fx-float(i),v=fy-float(j);return sg(i,j)*(1.-u)*(1.-v)+sg(i+1,j)*u*(1.-v)+sg(i,j+1)*(1.-u)*v+sg(i+1,j+1)*u*v;}
vec3 f(vec3 c){c/=255.;c=vec3(lt(c.r,li),lt(c.g,li),lt(c.b,li));vec3 z=toHsl(c);float h=z.x,s=z.y,l=z.z,bh=0.,bs=0.,bl=0.;
for(int k=0;k<nb;k++){float w=bw(h,BA[k]);if(w==0.)continue;bh+=BB[k].x/360.*w;bl=clamp(bl+BB[k].z/100.*w,-1.,1.);float sv=BB[k].y/100.;bs=smx(bs,sv>0.?sv*(1.-(w>=1.?0.:pow(1.-w,1.5/(1.-sv*sv*sv*sv+.05)))):sv*w);}
if(bl!=0.){float V=l+s*min(l,1.-l),SV=V>0.?2.*(1.-l/V):0.;if(bl>=0.)SV*=1.-bl;else{V=clamp(V*(1.+bl*SV),0.,1.);float dv=1./(SV+1e-3);SV=clamp(1.+(dv-1.)/(abs(bl)-dv+1e-3),0.,1.);}l=V*(1.-SV/2.);s=(l>0.&&l<1.)?(V-l)/min(l,1.-l):0.;}
return toRgb(h+hu+bh,sat(sat(s,sa),bs),l)*255.+.5;}`,
    bw:`uniform float K[6];vec3 f(vec3 c){float a=mx3(c),n=mn3(c),p=a-n,v=n;if(p>0.){float h=a==c.r?mod((c.g-c.b)/p,6.):a==c.g?(c.b-c.r)/p+2.:(c.r-c.g)/p+4.;float k=floor(h),g=h-k;int i=int(k)%6;v=n+p*(K[i]*(1.-g)+K[(i+1)%6]*g);}return vec3(v);}`,
    add:`uniform vec3 d;vec3 f(vec3 c){return c+d;}`,
    th:`uniform float v;vec3 f(vec3 c){return vec3(floor(dot(c,vec3(.3,.59,.11))+.5)>=v?255.:0.);}`};
  function boot(){if(G||bad)return G;const c=document.createElement('canvas');c.width=c.height=1;let gl=null;try{gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});}catch(e){}if(!gl){bad=true;return null;}
    {const e=gl.getExtension('WEBGL_debug_renderer_info'),r=e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):'';if(!window.RABY_FORCE_GPU&&/swiftshader|llvmpipe|software|basic render/i.test(r)){bad=true;return null;}}
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();G=null;},false);
    const vs=gl.createShader(gl.VERTEX_SHADER);gl.shaderSource(vs,'#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}');gl.compileShader(vs);
    gl.bindVertexArray(gl.createVertexArray());const tex=n=>{const x=gl.createTexture();gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,x);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return x;};tex(2);tex(1);tex(0);
    return G={c,gl,vs,P:{},max:Math.min(TILE,gl.getParameter(gl.MAX_TEXTURE_SIZE))};}
  function prog(g,m){if(g.P[m])return g.P[m];const gl=g.gl,fs=gl.createShader(gl.FRAGMENT_SHADER),p=gl.createProgram();gl.shaderSource(fs,HEAD+BODY[m]+MAIN);gl.compileShader(fs);gl.attachShader(p,g.vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('gpuadj '+m+': '+gl.getShaderInfoLog(fs));
    const U={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i),k=a.name.replace(/\[0\]$/,'');U[k]={l:gl.getUniformLocation(p,a.name),t:a.type};}return g.P[m]={p,U};}
  function setU(gl,u,v){const a=Array.isArray(v)?v.flat():[+v];if(u.t===gl.FLOAT)gl.uniform1fv(u.l,a);else if(u.t===gl.FLOAT_VEC3)gl.uniform3fv(u.l,a);else if(u.t===gl.FLOAT_VEC4)gl.uniform4fv(u.l,a);else gl.uniform1i(u.l,a[0]);}
  function run(src,spec){const W=src.width,H=src.height;if(!spec||window.RABY_NO_GPU||bad||W*H<MIN||!BODY[spec.m])return null;const g=boot();if(!g||g.gl.isContextLost())return null;const gl=g.gl;
    try{const P=prog(g,spec.m);gl.useProgram(P.p);
      if(spec.lut){const a=new Uint8Array(1024);for(let i=0;i<256;i++){a[i*4]=spec.lut[i*3];a[i*4+1]=spec.lut[i*3+1];a[i*4+2]=spec.lut[i*3+2];a[i*4+3]=255;}gl.activeTexture(gl.TEXTURE1);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,a);}
      if(spec.tab){gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,21,21,0,gl.RED,gl.FLOAT,Float32Array.from(spec.tab));}
      if(P.U.t)gl.uniform1i(P.U.t.l,0);if(P.U.T)gl.uniform1i(P.U.T.l,1);if(P.U.SG)gl.uniform1i(P.U.SG.l,2);for(const k in spec.u||{})if(P.U[k])setU(gl,P.U[k],spec.u[k]);
      const o=document.createElement('canvas');o.width=W;o.height=H;const x=o.getContext('2d'),S=g.max,tw=Math.min(S,W),th=Math.min(S,H);if(g.c.width!==tw||g.c.height!==th){g.c.width=tw;g.c.height=th;if(gl.drawingBufferWidth!==tw||gl.drawingBufferHeight!==th)throw new Error('gpuadj：顯示卡記憶體不夠');}
      gl.viewport(0,0,tw,th);gl.disable(gl.BLEND);gl.activeTexture(gl.TEXTURE0);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);let tc=null;const whole=W<=S&&H<=S;if(!whole){tc=document.createElement('canvas');tc.width=tw;tc.height=th;}
      for(let y=0;y<H;y+=th)for(let q=0;q<W;q+=tw){let im=src;if(tc){const c=tc.getContext('2d');c.globalCompositeOperation='copy';c.drawImage(src,-q,-y);im=tc;}
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.uniform1i(P.U.H.l,th);gl.drawArrays(gl.TRIANGLES,0,3);x.drawImage(g.c,q,y);}
      if(gl.isContextLost()||gl.getError())throw new Error('gpuadj：顯示卡出錯');
      clearTimeout(idle);idle=setTimeout(rest,20000);return o;
    }catch(e){console.warn(e.message);if(!/記憶體|出錯/.test(e.message)||++fails>2)bad=true;rest();return null;}}
  let fails=0;
  function rest(){if(!G)return;const gl=G.gl;try{gl.activeTexture(gl.TEXTURE0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);}catch(e){}G.c.width=G.c.height=1;}
  window.rabyGpuAdj={run,ok:()=>!!boot(),info(){const g=boot();if(!g)return null;const e=g.gl.getExtension('WEBGL_debug_renderer_info');return e?g.gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'webgl2';}};
})();
