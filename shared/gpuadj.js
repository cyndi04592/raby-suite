/* RiDEA 共用：用顯示卡（WebGL2）算逐點的調色，2400 萬像素的照片從半秒多變成幾乎馬上好。
   rabyGpuAdj.run(src, spec) → 新的 2D 畫布（跟 src 同尺寸）；這台電腦不能用、圖太小（用一般算法就很快）或出錯時回傳 null，呼叫的人要自己用原本的算法。
   spec：{m:模式, lut:Uint8Array(256×3，各色對照表) , u:{uniform 名稱:數值或陣列}}，模式的公式在 BODY，跟 ps.js adjustCanvas() 的算法逐條對應（差 1 以內），改其中一邊要一起改。
   貼圖一定要宣告 highp（precision highp sampler2D），不然 Safari 只用低精度讀，減少雜訊會算錯。也有濾鏡（FILT、減少雜訊 DN）：spec.tex 是另外一兩張一樣大的圖（例如模糊過的）。結果切成 4096×4096 以下的塊畫；閒置 20 秒把顯示卡記憶體放掉。沒有真的顯示卡（用軟體模擬）時不用，反而比較慢。
   測試：window.RABY_NO_GPU=true 關掉，網頁一打開就設 window.RABY_FORCE_GPU=true 可以強制用軟體模擬的跑。 */
(function(){
  const TILE=4096,MIN=3e5;let G=null,bad=false,idle=0;
  const HEAD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D t;uniform sampler2D T;uniform int H;uniform ivec2 off,sz;out vec4 o;
vec3 lut(vec3 c){return vec3(texelFetch(T,ivec2(int(c.r),0),0).r,texelFetch(T,ivec2(int(c.g),0),0).g,texelFetch(T,ivec2(int(c.b),0),0).b)*255.;}
float mx3(vec3 c){return max(c.r,max(c.g,c.b));}float mn3(vec3 c){return min(c.r,min(c.g,c.b));}
const vec3 LW=vec3(.299,.587,.114);
`;
  const MAIN=`
void main(){vec4 s=texelFetch(t,off+ivec2(int(gl_FragCoord.x),H-1-int(gl_FragCoord.y)),0);if(s.a==0.){o=vec4(0.);return;}
vec3 c=floor((s.a<1.?min(s.rgb/s.a,1.):s.rgb)*255.+.5);c=clamp(floor(f(c)+.5),0.,255.)/255.;o=vec4(c*s.a,s.a);}`;
  /* 濾鏡（要看旁邊的點、要兩三張圖一起算）：g(p) 自己取樣，回傳沒有預乘的 0-255 */
  const MAING=`
void main(){vec4 c=g(off+ivec2(int(gl_FragCoord.x),H-1-int(gl_FragCoord.y)));c=clamp(floor(c+.5),0.,255.)/255.;o=vec4(c.rgb*c.a,c.a);}`;
  const GH=`uniform sampler2D A,B;vec4 un(vec4 s){return s.a<=0.?vec4(0.):vec4(floor((s.a<1.?min(s.rgb/s.a,1.):s.rgb)*255.+.5),floor(s.a*255.+.5));}
vec4 px(ivec2 p){return un(texelFetch(t,p,0));}vec4 pc(ivec2 p){return px(clamp(p,ivec2(0),sz-1));}
vec4 bil(vec2 q){q=clamp(q-.5,vec2(0.),vec2(sz)-1.001);vec2 i=floor(q),f=q-i;ivec2 p=ivec2(i);return mix(mix(px(p),px(p+ivec2(1,0)),f.x),mix(px(p+ivec2(0,1)),px(p+ivec2(1,1)),f.x),f.y);}
`;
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
    sola:`uniform float th;vec3 f(vec3 c){return dot(c,LW)>th?255.-c:c;}`,
    th:`uniform float v;vec3 f(vec3 c){return vec3(floor(dot(c,vec3(.3,.59,.11))+.5)>=v?255.:0.);}`};
  /* 中間值：把 0-255 分三輪縮小範圍（8 段、再 8 段、再 4 個值），每輪數鄰點有幾個不超過分界；三輪比兩輪、四輪快（RTX 5060 Ti 量的）（跟 ps.js 的 medianOf 完全一樣） */
  const MED=[3,3,2],med=()=>{let lo=8;return`uniform int r;vec4 g(ivec2 p){vec4 c=px(p);ivec2 a=max(p-r,ivec2(0)),b=min(p+r,sz-1);float h=floor(float((b.x-a.x+1)*(b.y-a.y+1))*.5);vec3 m=vec3(0.),v;
${MED.map(k=>{lo-=k;const n=(1<<k)-1,w=1<<lo,L=[...Array(n).keys()];return`{vec3 ${L.map(i=>`c${i}=vec3(0.)`).join(',')};for(int y=a.y;y<=b.y;y++)for(int x=a.x;x<=b.x;x++){v=px(ivec2(x,y)).rgb-m;${L.map(i=>`c${i}+=step(v,vec3(${i*w+w-1}.5));`).join('')}}m+=${w}.*(${L.map(i=>`step(c${i},vec3(h))`).join('+')});}`;}).join('\n')}
return vec4(m,c.a);}`;};
  const FILT={
    median:med(),
    /* 動態（k 0，v＝位移）、放射（1，v＝中心、放大量）、旋轉模糊（2，v＝中心、角度）：把 n 張移動過的圖平均（預乘透明度） */
    mean:`uniform int n,k;uniform vec3 v;vec4 bp(vec2 q){q=clamp(q-.5,vec2(0.),vec2(sz)-1.);vec2 i=floor(q),f=q-i;ivec2 p=ivec2(i),e=min(p+1,sz-1);return mix(mix(texelFetch(t,p,0),texelFetch(t,ivec2(e.x,p.y),0),f.x),mix(texelFetch(t,ivec2(p.x,e.y),0),texelFetch(t,e,0),f.x),f.y);}
vec4 g(ivec2 p){vec2 q=vec2(p)+.5,d=q-v.xy;vec4 s=vec4(0.);for(int i=0;i<n;i++){float h=float(i)/float(n-1);if(k==0)s+=bp(q-v.xy*(h-.5));else if(k==1)s+=bp(v.xy+d/(1.+v.z*h));else{float a=(h-.5)*v.z,c=cos(a),w=sin(a);s+=bp(v.xy+vec2(d.x*c+d.y*w,d.y*c-d.x*w));}}s/=float(n);return s.a>0.?vec4(s.rgb/s.a*255.,s.a*255.):vec4(0.);}`,
    /* 移軸、光圈模糊：A＝輕模糊、B＝重模糊，照離清楚範圍多遠混合（ps.js 的 weight） */
    tilt:`uniform vec3 cc,cs;uniform vec4 q;uniform float ir;vec4 g(ivec2 p){vec2 d=vec2(p)+.5-cc.xy;float u=d.x*cs.x+d.y*cs.y,v=d.y*cs.x-d.x*cs.y,h=clamp(((ir>.5?length(vec2(u/q.z,v/q.w)):abs(v))-q.x)/q.y,0.,1.);h=h*h*(3.-2.*h);vec4 c=px(p);if(h<=0.)return c;vec4 a=un(texelFetch(A,p,0));return h<.5?mix(c,a,h*2.):mix(a,un(texelFetch(B,p,0)),h*2.-1.);}`,
    emboss:`uniform vec3 d;uniform float amt,kp;vec4 g(ivec2 p){ivec2 e=ivec2(d.xy);vec4 c=px(p);float h=(dot(pc(p+e).rgb,LW)-dot(pc(p-e).rgb,LW))*amt*.5;return vec4(kp>.5?c.rgb+h:vec3(128.+h),c.a);}`,
    /* 扭曲／透視：輸出點 → 原圖 0-1 的投影變換 */
    warp:`uniform vec3 M0,M1,M2;vec4 g(ivec2 p){vec3 X=vec3(vec2(p)+.5,1.);float w=dot(M2,X);vec2 q=vec2(dot(M0,X),dot(M1,X))/w;if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec4(0.);q=q*vec2(sz)-.5;vec2 i=floor(q),f=q-i;ivec2 a=ivec2(i);return mix(mix(pc(a),pc(a+ivec2(1,0)),f.x),mix(pc(a+ivec2(0,1)),pc(a+ivec2(1,1)),f.x),f.y);}`,
    /* 網點：A＝縮成「一格兩點」的小圖；md 0 四色、1 黑白、2 原色圓點 */
    halftone:`uniform float s,blk;uniform int md;uniform vec3 cs[4];vec3 at(vec2 q){ivec2 z=textureSize(A,0);vec4 c=un(texelFetch(A,clamp(ivec2(floor(q*vec2(z)/vec2(sz))),ivec2(0),z-1),0));return mix(vec3(255.),c.rgb,c.a/255.);}
vec4 ck(vec3 q){vec3 c=q/255.;float k=1.-mx3(c);return k>=.999?vec4(0.,0.,0.,1.):vec4((1.-c-k)/(1.-k),k);}
vec4 g(ivec2 p){vec2 S=vec2(sz),q=vec2(p)+.5,d=q-S*.5;float R=length(S)*.5+s,m=floor(2.*R/s);vec3 o=vec3(md==2&&blk>.5?0.:255.);
for(int k=0;k<(md==0?4:1);k++){vec2 c=cs[k].xy,b=floor((vec2(d.x*c.x+d.y*c.y,d.y*c.x-d.x*c.y)+R)/s+.5);float cv=0.;
for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 n=b+vec2(i,j);if(n.x<0.||n.y<0.||n.x>m||n.y>m)continue;n=n*s-R;vec2 P=S*.5+vec2(n.x*c.x-n.y*c.y,n.x*c.y+n.y*c.x);if(P.x<-s||P.y<-s||P.x>S.x+s||P.y>S.y+s)continue;vec3 a=at(P);float L=dot(a,LW)/255.,D=length(q-P);
if(md==2){float h=blk>.5?L:1.-L*.85;o=mix(o,floor(a),clamp(max(.3,s*.5*sqrt(max(.05,h))*1.1)+.5-D,0.,1.));}
else{float h=md==1?1.-L:k==3?ck(a).a*.9:ck(a)[k];if(h>.01)cv=max(cv,clamp(min(s*.75,s*sqrt(h/3.14159265)*1.05)+.5-D,0.,1.));}}
if(md!=2)o*=mix(vec3(1.),md==1?vec3(0.):k==0?vec3(0.,174.,239.)/255.:k==1?vec3(236.,0.,140.)/255.:k==2?vec3(255.,242.,0.)/255.:vec3(35.,31.,32.)/255.,cv);}
return vec4(o,px(p).a);}`,
    /* 一次調好光線顏色：FT 第 0-2 列＝曝光和白平衡後的三色對照、第 3 列＝色調曲線（1025 格）；A 的紅綠藍＝清晰度、紋理、霧的大範圍平均。跟 ps.js 的 rawFilter 對應 */
    raw:`uniform sampler2D FT;uniform float nt,cs,cl,tx,dz,vb,st;const vec3 W7=vec3(.2126,.7152,.0722);float ft(float i,int y){return texelFetch(FT,ivec2(int(i),y),0).r;}
vec4 g(ivec2 p){vec4 z=px(p);vec3 c=vec3(ft(z.r,0),ft(z.g,1),ft(z.b,2));
if(nt>.5){float L=dot(c,W7),l=ft(clamp(floor(L*1024.),0.,1024.),3),k=L>.002?l/L:1.;if(l>=L||L<.002)c=l+(c-L)*(1.+(min(k,4.)-1.)*.35)*cs;else{c*=k;float m=(c.r+c.g+c.b)/3.;c=m+(c-m)*cs;}}
if(cl!=0.||tx!=0.||dz!=0.){vec3 a=un(texelFetch(A,p,0)).rgb/255.;float L=dot(c,W7),w=1.-(2.*L-1.)*(2.*L-1.)*.7;c+=(L-a.r)*cl*.9*w*step(1e-6,abs(cl))+(L-a.g)*tx*1.1;
if(dz!=0.){float h=min(.92,a.b*abs(dz)*.85);if(dz>0.){c=(c-h)/(1.-h);float m=(c.r+c.g+c.b)/3.;c=m+(c-m)*(1.+dz*.25);}else c=c*(1.-h)+h;}}
if(vb!=0.||st!=0.){float L=dot(c,W7),a=mx3(c),s=a>0.?(a-mn3(c))/a:0.,k=max(0.,1.+st+(vb>0.?vb*(1.-s)*(c.r>c.g&&c.g>c.b&&c.r-c.b>.06?.5:1.)*1.2:vb*.9));c=L+(c-L)*k;}
return vec4(c*255.+.5,z.a);}`,
    /* 鏡頭模糊：直接把圓盤裡的點加起來（ps.js 的 lens 光圈最大只到 10，更大的先縮小），亮點先放大；跟 ps.js 的 lensOf 對應 */
    lens:`uniform int ri;uniform float span[21];uniform float gain,th,area;vec4 g(ivec2 p){vec3 s=vec3(0.);float n=0.;ivec2 e=sz-1;for(int d=-ri;d<=ri;d++){int w=int(span[d+ri]),y=clamp(p.y+d,0,e.y);for(int x=-w;x<=w;x++){vec4 c=un(texelFetch(t,ivec2(clamp(p.x+x,0,e.x),y),0));float a=c.a/255.,l=dot(c.rgb,LW);s+=c.rgb*(a*(l>th?1.+gain*min(1.,(l-th)/max(1.,255.-th)*2.):1.));n+=a;}}return n>0.?vec4(min(s/n,vec3(255.)),n/area*255.):vec4(0.);}`,
    /* A＝模糊過的圖 */
    sharp:`uniform float amt,th,hp;vec4 g(ivec2 p){vec4 c=px(p);vec3 d=c.rgb-un(texelFetch(A,p,0)).rgb;if(hp>.5)return vec4(128.+d,c.a);return vec4(c.rgb+d*amt*vec3(greaterThanEqual(abs(d),vec3(th))),c.a);}`,
    edge:`uniform float amt;float L(ivec2 p){return dot(pc(p).rgb,LW);}vec4 g(ivec2 p){float a=L(p+ivec2(-1,-1)),b=L(p+ivec2(0,-1)),c=L(p+ivec2(1,-1)),d=L(p+ivec2(-1,0)),e=L(p+ivec2(1,0)),f=L(p+ivec2(-1,1)),h=L(p+ivec2(0,1)),i=L(p+ivec2(1,1));return vec4(vec3(255.-min(255.,length(vec2(c+2.*e+i-a-2.*d-f,f+2.*h+i-a-2.*b-c))*amt/2.)),px(p).a);}`,
    twirl:`uniform float rr,a;vec4 g(ivec2 p){vec2 q=vec2(p)+.5,c=vec2(sz)*.5,d=q-c;float l=length(d);if(l>=rr)return px(p);float t=1.-l/rr,h=a*t*t;return bil(c+vec2(d.x*cos(h)-d.y*sin(h),d.x*sin(h)+d.y*cos(h)));}`,
    sphere:`uniform float rr,k;vec4 g(ivec2 p){vec2 q=vec2(p)+.5,c=vec2(sz)*.5,d=q-c;float l=length(d);if(l>=rr||l==0.)return px(p);float n=pow(l/rr,k>=0.?1.+k*1.2:1./(1.-k*1.2));return bil(c+d/l*n*rr);}`,
    wave:`uniform float amp,len,hx,vy;vec4 g(ivec2 p){vec2 q=vec2(p)+.5;return bil(q+vec2(hx*sin(fract(q.y/len)*6.283185307)*amp,vy*sin(fract(q.x/len)*6.283185307)*amp));}`,
    polar:`uniform float inv;vec4 g(ivec2 p){vec2 q=vec2(p)+.5,S=vec2(sz),c=S*.5;float m=min(S.x,S.y),R=m*.5;if(inv>.5){float h=q.x/S.x*6.283185307-1.570796327,r=(1.-q.y/S.y)*R;return bil(c+vec2(cos(h),sin(h))*r*S/m);}vec2 d=(q-c)/(S*.5);float h=atan(d.y,d.x)+1.570796327;if(h<0.)h+=6.283185307;return bil(vec2(h/6.283185307*S.x,(1.-min(1.,length(d)))*S.y));}`,
    /* 鏡頭校正：跟 ps.js 的 lensMap／lcor 對應 */
    lcor:`uniform float k,a,b,ca,sa,s,vg,mid,clr;uniform vec3 cs;vec4 g(ivec2 p){vec2 S=vec2(sz),c=S*.5,P=vec2(p)+.5;float Rn=length(c);vec2 u=(P-c)/Rn/s;u=vec2(u.x*ca-u.y*sa,u.x*sa+u.y*ca);u/=1.+a*u.y+b*u.x;float m=1.-k*dot(u,u);vec4 r=vec4(0.);
for(int i=0;i<3;i++){vec2 q=c+u*m*cs[i]*Rn;vec2 f=q-.5;if(clr>.5&&(f.x<-.5||f.y<-.5||f.x>S.x-.5||f.y>S.y-.5))continue;vec4 v=bil(q);r[i]=v[i];if(i==1)r.a=v.a;}
if(vg!=0.){float d=length(P-c)/Rn,t=clamp((d-mid*.7)/(1.02-mid*.7),0.,1.),w=t*t*(3.-2.*t);r.rgb=vg>0.?r.rgb+(255.-r.rgb)*vg*w*.75:r.rgb*(1.+vg*w*.75);}return r;}`,
    /* 陰影／亮部：A＝附近平均 */
    shl:`uniform float S,Hh,C,Md;vec4 g(ivec2 p){vec4 c=px(p);float L=dot(c.rgb,LW)/255.,b=dot(un(texelFetch(A,p,0)).rgb,LW)/255.,M=L,ws=1.-smoothstep(.05,.6,b),wh=smoothstep(.45,.95,b);if(S>0.&&ws>0.)M=pow(M,1./(1.+S*2.2*ws));if(Hh>0.&&wh>0.)M=1.-pow(max(0.,1.-M),1./(1.+Hh*1.6*wh));if(Md!=0.)M=clamp(M+(M-b)*Md*.8*(1.-abs(2.*b-1.)),0.,1.);
float k=L>.004?min(4.,M/L):1.,q=max(0.,(1.+(k-1.)*.3)*(1.+C*min(1.,abs(M-L)*3.)));return vec4(M*255.+(c.rgb-L*255.)*q,c.a);}`,
    /* 自然修膚：A＝斑點大小的模糊、B＝4 倍大的模糊 */
    skin:`uniform float k,only;vec4 g(ivec2 p){vec4 c=px(p);vec3 b1=un(texelFetch(A,p,0)).rgb,b2=un(texelFetch(B,p,0)).rgb;float m=1.;if(only>.5){float cb=128.-.168736*b2.r-.331264*b2.g+.5*b2.b,cr=128.+.5*b2.r-.418688*b2.g-.081312*b2.b;m=smoothstep(72.,84.,cb)*(1.-smoothstep(124.,136.,cb))*smoothstep(128.,138.,cr)*(1.-smoothstep(172.,184.,cr));}float w=k*m;if(w<=0.)return c;vec3 d=b1-b2;float l=dot(d,LW);return vec4(c.rgb-l*w*(l<0.?.85:.45)-(d-l)*min(1.,w*1.15),c.a);}`,
    /* 配合顏色：Lab 平均和範圍對齊 */
    mcol:`uniform vec3 m0,mt,kk;uniform float ci,fade;float fl(float v){return v<=.04045?v/12.92:pow((v+.055)/1.055,2.4);}float ff(float t){return t>.008856?pow(t,1./3.):7.787*t+16./116.;}float iv(float t){float q=t*t*t;return q>.008856?q:(t-16./116.)/7.787;}float ts(float v){v=v<=.0031308?v*12.92:1.055*pow(v,1./2.4)-.055;return clamp(v,0.,1.)*255.+.5;}
vec4 g(ivec2 p){vec4 c=px(p);if(c.a==0.)return c;vec3 l=vec3(fl(c.r/255.),fl(c.g/255.),fl(c.b/255.));float x=ff((l.r*.4124+l.g*.3576+l.b*.1805)/.95047),y=ff(l.r*.2126+l.g*.7152+l.b*.0722),z=ff((l.r*.0193+l.g*.1192+l.b*.9505)/1.08883);vec3 q=vec3(116.*y-16.,500.*(x-y),200.*(y-z));q=mt+(q-m0)*kk;q.x=clamp(q.x,0.,100.);q.yz*=ci;
y=(q.x+16.)/116.;x=iv(y+q.y/500.)*.95047;z=iv(y-q.z/200.)*1.08883;y=iv(y);vec3 r=vec3(ts(3.2406*x-1.5372*y-.4986*z),ts(-.9689*x+1.8758*y+.0415*z),ts(.0557*x-.204*y+1.057*z));return vec4(mix(r,c.rgb,fade),c.a);}`};
  /* 減少雜訊（導向濾波，跟 ps.js 的 denoise 對應）：四趟，切成小塊做，中間結果用浮點數貼圖。r＝半徑、eps＝門檻（0-255 的平方） */
  const DN=[`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D t;uniform ivec2 org,sz;uniform int r;layout(location=0) out vec4 a;layout(location=1) out vec4 b;
void main(){ivec2 p=org+ivec2(gl_FragCoord.xy);a=b=vec4(0.);if(p.y<0||p.y>=sz.y)return;float n=0.;for(int i=-r;i<=r;i++){int x=p.x+i;if(x<0||x>=sz.x)continue;vec4 s=texelFetch(t,ivec2(x,p.y),0);vec3 c=s.a<=0.?vec3(0.):floor(min(s.rgb/s.a,1.)*255.+.5);a.rgb+=c;b.rgb+=c*c;n+=1.;}a.w=n;}`,
  `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D A,B;uniform ivec2 org,sz;uniform int r;uniform float eps;layout(location=0) out vec4 a;layout(location=1) out vec4 b;
void main(){ivec2 f=ivec2(gl_FragCoord.xy),q=textureSize(A,0);vec3 m=vec3(0.),v=vec3(0.);float n=0.;for(int i=-r;i<=r;i++){int y=f.y+i;if(y<0||y>=q.y)continue;vec4 s=texelFetch(A,ivec2(f.x,y),0);m+=s.rgb;n+=s.w;v+=texelFetch(B,ivec2(f.x,y),0).rgb;}if(n==0.){a=b=vec4(0.);return;}m/=n;v=max(v/n-m*m,0.);vec3 k=v/(v+eps);a=vec4(k,0.);b=vec4(m-k*m,0.);}`,
  `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D A,B;uniform ivec2 org,sz;uniform int r;layout(location=0) out vec4 a;layout(location=1) out vec4 b;
void main(){ivec2 f=ivec2(gl_FragCoord.xy),q=textureSize(A,0);a=b=vec4(0.);float n=0.;int py=org.y+f.y;if(py<0||py>=sz.y)return;for(int i=-r;i<=r;i++){int x=f.x+i,X=org.x+x;if(x<0||x>=q.x||X<0||X>=sz.x)continue;a.rgb+=texelFetch(A,ivec2(x,f.y),0).rgb;b.rgb+=texelFetch(B,ivec2(x,f.y),0).rgb;n+=1.;}a.w=n;}`,
  `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D t,A,B;uniform ivec2 org,sz,off;uniform int r,H;uniform float keep;out vec4 o;
void main(){ivec2 p=off+ivec2(int(gl_FragCoord.x),H-1-int(gl_FragCoord.y)),f=p-org,q=textureSize(A,0);if(p.x>=sz.x||p.y>=sz.y){o=vec4(0.);return;}vec3 a=vec3(0.),b=vec3(0.);float n=0.;for(int i=-r;i<=r;i++){int y=f.y+i;if(y<0||y>=q.y)continue;vec4 s=texelFetch(A,ivec2(f.x,y),0);a+=s.rgb;n+=s.w;b+=texelFetch(B,ivec2(f.x,y),0).rgb;}
vec4 s=texelFetch(t,p,0);vec3 c=s.a<=0.?vec3(0.):floor(min(s.rgb/s.a,1.)*255.+.5);vec3 v=(a*c+b)/n;v=clamp(floor(v+(c-v)*keep+.5),0.,255.)/255.;o=vec4(v*s.a,s.a);}`];
  function boot(){if(G||bad)return G;const c=document.createElement('canvas');c.width=c.height=1;let gl=null;try{gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});}catch(e){}if(!gl){bad=true;return null;}
    {const e=gl.getExtension('WEBGL_debug_renderer_info'),r=e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):'';if(!window.RABY_FORCE_GPU&&/swiftshader|llvmpipe|software|basic render/i.test(r)){bad=true;return null;}}
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();G=null;},false);
    const vs=gl.createShader(gl.VERTEX_SHADER);gl.shaderSource(vs,'#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}');gl.compileShader(vs);
    gl.bindVertexArray(gl.createVertexArray());const tex=n=>{const x=gl.createTexture();gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,x);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);return x;};const TX=[];for(let i=4;i>=0;i--)TX[i]=tex(i);
    return G={c,gl,vs,P:{},reTex:()=>{for(const i of[4,3]){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,TX[i]);}},tmax:gl.getParameter(gl.MAX_TEXTURE_SIZE),flt:!!gl.getExtension('EXT_color_buffer_float')};}
  function prog(g,m){if(g.P[m])return g.P[m];const gl=g.gl,fs=gl.createShader(gl.FRAGMENT_SHADER),p=gl.createProgram();gl.shaderSource(fs,typeof m==='number'?DN[m]:(FILT[m]?HEAD+GH+FILT[m]+MAING:HEAD+BODY[m]+MAIN));gl.compileShader(fs);gl.attachShader(p,g.vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('gpuadj '+m+': '+gl.getShaderInfoLog(fs));
    const U={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i),k=a.name.replace(/\[0\]$/,'');U[k]={l:gl.getUniformLocation(p,a.name),t:a.type};}return g.P[m]={p,U};}
  function setU(gl,u,v){const a=Array.isArray(v)?v.flat():[+v];if(u.t===gl.FLOAT)gl.uniform1fv(u.l,a);else if(u.t===gl.FLOAT_VEC3)gl.uniform3fv(u.l,a);else if(u.t===gl.FLOAT_VEC4)gl.uniform4fv(u.l,a);else gl.uniform1i(u.l,a[0]);}
  const upTex=(gl,n,im)=>{gl.activeTexture(gl.TEXTURE0+n);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,im);};
  function run(src,spec){const W=src.width,H=src.height;if(!spec||window.RABY_NO_GPU||bad||W*H<MIN||!(BODY[spec.m]||FILT[spec.m]||spec.m==='denoise'))return null;const g=boot();if(!g||g.gl.isContextLost()||Math.max(W,H)>g.tmax)return null;const gl=g.gl;
    try{const[OW,OH]=spec.out||[W,H],o=document.createElement('canvas');o.width=OW;o.height=OH;const x=o.getContext('2d'),TL=spec.m==='median'?Math.max(256,Math.min(TILE,Math.floor(Math.sqrt(2e9/((2*spec.u.r+1)**2*MED.length))))):spec.m==='lens'?2048:spec.m==='mean'?Math.max(512,Math.min(TILE,Math.floor(Math.sqrt(1.5e9/(spec.u.n*4))))):spec.m==='halftone'?2048:TILE,/* 範圍越大一次畫越小塊，慢的顯示卡才不會卡住 */tw=Math.min(TL,OW),th=Math.min(TL,OH);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.BLEND);upTex(gl,0,src);if(gl.getError())throw new Error('gpuadj：顯示卡記憶體不夠');
      if(spec.m==='denoise'){if(!g.flt)return null;dn(g,o,x,spec.u);}
      else{const P=prog(g,spec.m);gl.useProgram(P.p);
        if(spec.lut){const a=new Uint8Array(1024);for(let i=0;i<256;i++){a[i*4]=spec.lut[i*3];a[i*4+1]=spec.lut[i*3+1];a[i*4+2]=spec.lut[i*3+2];a[i*4+3]=255;}gl.activeTexture(gl.TEXTURE1);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,a);}
        if(spec.tab){gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,21,21,0,gl.RED,gl.FLOAT,Float32Array.from(spec.tab));}
        if(spec.ftab){const a=new Float32Array(1025*4);spec.wtab.forEach((w,i)=>a.set(w,i*1025));a.set(spec.ftab,3*1025);gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,1025,4,0,gl.RED,gl.FLOAT,a);}
        (spec.tex||[]).forEach((c,i)=>upTex(gl,3+i,c));
        const U=P.U,one=(k,v)=>{if(U[k]&&(U[k].t===gl.SAMPLER_2D||U[k].t===gl.INT))gl.uniform1i(U[k].l,v);};one('t',0);one('T',1);one('SG',2);one('FT',2);one('A',3);one('B',4);if(U.sz)gl.uniform2i(U.sz.l,W,H);for(const k in spec.u||{})if(U[k])setU(gl,U[k],spec.u[k]);
        size(g,tw,th);gl.viewport(0,0,tw,th);one('H',th);
        for(let y=0;y<OH;y+=th)for(let q=0;q<OW;q+=tw){if(U.off)gl.uniform2i(U.off.l,q,y);gl.drawArrays(gl.TRIANGLES,0,3);x.drawImage(g.c,q,y);}}
      if(gl.isContextLost()||gl.getError())throw new Error('gpuadj：顯示卡出錯');
      clearTimeout(idle);idle=setTimeout(rest,20000);return o;
    }catch(e){console.warn(e.message);if(!/記憶體|出錯/.test(e.message)||++fails>2)bad=true;rest();return null;}}
  function size(g,w,h){if(g.c.width!==w||g.c.height!==h){g.c.width=w;g.c.height=h;}if(g.gl.drawingBufferWidth!==w||g.gl.drawingBufferHeight!==h)throw new Error('gpuadj：顯示卡記憶體不夠');}
  function dn(g,o,x,u){const gl=g.gl,W=o.width,H=o.height,r=u.r,pad=2*r,T=1024,fw=Math.min(T,W),fh=Math.min(T,H),w=fw+pad*2,h=fh+pad*2;
    const tx=[0,1,2,3].map(()=>{const t=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return t;});
    const fb=[0,2].map(i=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);for(const k of[0,1])gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,gl.TEXTURE_2D,tx[i+k],0);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);return f;});
    try{if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('gpuadj：顯示卡記憶體不夠');gl.bindFramebuffer(gl.FRAMEBUFFER,null);size(g,fw,fh);
      const step=(i,from,to,q,y)=>{const P=prog(g,i),U=P.U;gl.useProgram(P.p);gl.bindFramebuffer(gl.FRAMEBUFFER,to<0?null:fb[to]);gl.viewport(0,0,to<0?fw:w,to<0?fh:h);if(from>=0)for(const k of[0,1]){gl.activeTexture(gl.TEXTURE3+k);gl.bindTexture(gl.TEXTURE_2D,tx[from*2+k]);}else for(const k of[0,1]){gl.activeTexture(gl.TEXTURE3+k);gl.bindTexture(gl.TEXTURE_2D,null);}
        const I=(k,v)=>{if(U[k])gl.uniform1i(U[k].l,v);};I('t',0);I('A',3);I('B',4);I('r',r);I('H',fh);if(U.eps)gl.uniform1f(U.eps.l,u.eps);if(U.keep)gl.uniform1f(U.keep.l,u.keep);if(U.org)gl.uniform2i(U.org.l,q-pad,y-pad);if(U.sz)gl.uniform2i(U.sz.l,W,H);if(U.off)gl.uniform2i(U.off.l,q,y);gl.drawArrays(gl.TRIANGLES,0,3);};
      for(let y=0;y<H;y+=fh)for(let q=0;q<W;q+=fw){step(0,-1,0,q,y);step(1,0,1,q,y);step(2,1,0,q,y);step(3,0,-1,q,y);x.drawImage(g.c,q,y);}
    }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);fb.forEach(f=>gl.deleteFramebuffer(f));tx.forEach(t=>gl.deleteTexture(t));g.reTex();}}
  let fails=0;
  function rest(){if(!G)return;const gl=G.gl;try{for(const i of[0,3,4]){gl.activeTexture(gl.TEXTURE0+i);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);}}catch(e){}G.c.width=G.c.height=1;}
  window.rabyGpuAdj={run,ok:()=>!!boot(),info(){const g=boot();if(!g)return null;const e=g.gl.getExtension('WEBGL_debug_renderer_info');return e?g.gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'webgl2';}};
})();
